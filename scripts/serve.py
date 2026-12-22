"""Loopback service for the local UI and one trusted Pages origin."""
import argparse
import http.client
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
import mimetypes
import os
from pathlib import Path
import socket
import threading
import time
from urllib.parse import urlsplit, unquote, parse_qs

from notes import _safe_resolve_under, _iter_safe_markdown_files, parse_headings, search_notes, extract_section
from runner import execute, judge

ROOT = Path(__file__).resolve().parents[1]
HOST, PORT = '127.0.0.1', 8767
PRODUCTION_ORIGIN = 'https://dou307.github.io'
LOCAL_HOSTS = {f'localhost:{PORT}', f'{HOST}:{PORT}'}
ASSET_PATH = '/api/notes/asset'
DEFAULT_NOTES = ROOT.parents[2]/'Obsidian'/'1大三秋冬'/'python'
MODEL = 'auto/gpt-6-luna'
SLOTS = threading.BoundedSemaphore(3)
ASSETS = {'.png','.jpg','.jpeg','.gif','.webp','.bmp','.ico','.avif'}


class Handler(BaseHTTPRequestHandler):
    def setup(self):
        super().setup()
        self.connection.settimeout(15)

    def log_message(self, *args):
        pass

    def end_headers(self):
        # Set only after the entire access check, including the image referrer.
        if getattr(self, '_cors', False):
            self.send_header('Access-Control-Allow-Origin', PRODUCTION_ORIGIN)
            self.send_header('Vary', 'Origin')
            self.send_header('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
            self.send_header('Access-Control-Allow-Headers', 'Content-Type')
            self.send_header('Access-Control-Allow-Private-Network', 'true')
        self.send_header('X-Content-Type-Options','nosniff')
        self.send_header('Cross-Origin-Resource-Policy','cross-origin' if getattr(self,'_asset',False) else 'same-origin')
        self.send_header('Referrer-Policy','same-origin')
        self.send_header('X-Frame-Options','DENY')
        self.send_header('Cache-Control','no-store')
        self.send_header('Content-Security-Policy',"default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'")
        super().end_headers()

    def _drain_body(self, limit=524288):
        if self.command != 'POST':
            return True
        try:
            remaining = int(self.headers.get('Content-Length', '0'))
        except ValueError:
            return False
        if remaining <= 0:
            return True
        if remaining > limit:
            return False
        try:
            self.connection.settimeout(2)
            while remaining > 0:
                chunk = self.rfile.read(min(16384, remaining))
                if not chunk:
                    break
                remaining -= len(chunk)
            return remaining == 0
        except OSError:
            return False
        finally:
            try:
                self.connection.settimeout(15)
            except OSError:
                pass

    def _graceful_close(self):
        try:
            self.connection.shutdown(socket.SHUT_WR)
        except OSError:
            return
        deadline = time.monotonic() + 0.8
        drained = 0
        try:
            self.connection.settimeout(0.2)
            while drained < 2 * 1024 * 1024 and time.monotonic() < deadline:
                chunk = self.connection.recv(16384)
                if not chunk:
                    break
                drained += len(chunk)
        except OSError:
            pass

    def send(self, status, payload, mime='application/json; charset=utf-8', close=False):
        if not isinstance(payload,bytes):
            payload=json.dumps(payload,ensure_ascii=False).encode('utf8')
        if close:
            self.close_connection = True
        self.send_response(status)
        self.send_header('Content-Type',mime)
        self.send_header('Content-Length',str(len(payload)))
        if close:
            self.send_header('Connection','close')
        self.end_headers()
        if self.command!='HEAD':
            self.wfile.write(payload)
            self.wfile.flush()

    def fail(self, status=404, reason='资源不存在', drain=False):
        drained = self._drain_body() if drain else True
        self.send(status,dict(error=reason),close=drain)
        if drain and not drained:
            self._graceful_close()

    def _check_api_access(self):
        self._cors = self._asset = False
        h=self.headers
        post=self.command=='POST'
        preflight=self.command=='OPTIONS'
        host=h.get('Host','')
        local='http://'+host
        origin=h.get('Origin')
        ref=h.get('Referer')
        site=h.get('Sec-Fetch-Site','same-origin')
        path=unquote(urlsplit(self.path).path)
        asset=path==ASSET_PATH and self.command in ('GET','HEAD')
        # A plain <img> can omit Origin. Never extend this exception to JSON or POST.
        remote_image=asset and origin is None and (ref or '').startswith(PRODUCTION_ORIGIN+'/')
        remote=origin==PRODUCTION_ORIGIN or remote_image
        expected=PRODUCTION_ORIGIN if remote else local
        allowed_sites={'same-origin'}
        if remote:
            allowed_sites.add('cross-site')
        if not post and not preflight:
            allowed_sites.add('none')
        singleton=('Host','Origin','Sec-Fetch-Site','Content-Type','Content-Length','Referer')
        if (host not in LOCAL_HOSTS or any(len(h.get_all(k,[]))>1 for k in singleton)
            or (origin is None and (post or preflight))
            or (origin is not None and origin!=expected)
            or (remote and not path.startswith('/api/'))
            or site not in allowed_sites
            or ((asset or ref is not None) and not (ref or '').startswith(expected+'/'))):
            self.fail(403,'请求来源未获允许',drain=post)
            return False
        self._cors=origin==PRODUCTION_ORIGIN
        if post and h.get_content_type()!='application/json':
            self.fail(415,'仅接受 application/json',drain=True)
            return False
        return True

    def do_OPTIONS(self):
        if self._check_api_access():
            self.send_response(204)
            self.end_headers()

    def do_HEAD(self):
        self.do_GET()

    def do_GET(self):
        if not self._check_api_access():
            return
        url=urlsplit(self.path)
        path=unquote(url.path)
        if path in ('/','/app'):
            self.send_response(302)
            self.send_header('Location','/app/')
            return self.end_headers()
        if path=='/api/status':
            return self.send(200,dict(service='py-exercises',python=True))
        if path.startswith('/api/notes/'):
            return self.notes(path[11:],{k:v[0] for k,v in parse_qs(url.query).items()})
        if path=='/app/':
            path+='index.html'
        if not path.startswith(('/app/','/data/')):
            return self.fail()
        prefix,_,rel=path[1:].partition('/')
        file=_safe_resolve_under(ROOT/prefix,rel)
        if not file:
            return self.fail()
        return self.file(file)

    def file(self,file):
        mime={'.js':'text/javascript','.css':'text/css','.json':'application/json','.html':'text/html; charset=utf-8'}.get(file.suffix) or mimetypes.guess_type(str(file))[0] or 'application/octet-stream'
        self.send(200,file.read_bytes(),mime)

    def notes(self,op,args):
        root=self.server.notes_dir
        files=dict(_iter_safe_markdown_files(root))
        if op=='status':
            return self.send(200,dict(available=root.is_dir(),count=len(files)))
        if op=='list':
            return self.send(200,dict(files=[dict(name=k) for k in files]))
        if op=='search':
            return self.send(200,dict(results=search_notes(root,args.get('q','')[:160])))
        if op=='asset':
            rel=args.get('path','').replace('\\','/')
            file=_safe_resolve_under(root,rel)
            if not file and rel and not rel.startswith('/'):
                parts=[p for p in rel.split('/') if p]
                if not any(p in ('.','..') or ':' in p for p in parts):
                    if len(parts)==1:
                        file=_safe_resolve_under(root,'images/'+parts[0])
                    elif 'images' in parts:
                        idx=parts.index('images')
                        file=_safe_resolve_under(root,'/'.join(parts[idx:]))
            if file and file.suffix.lower() in ASSETS:
                self._asset=True
                return self.file(file)
        if op in ('file','section'):
            name=args.get('name' if op=='file' else 'file','')
            if name not in files or files[name].suffix.lower()!='.md':
                return self.fail()
            content=files[name].read_text('utf-8-sig')
            if op=='section':
                section=extract_section(content,title=args.get('title',''))
                if not section:
                    return self.fail()
                return self.send(200,dict(file=name,**section))
            return self.send(200,dict(name=name,markdown=content,headings=parse_headings(content)))
        self.fail()

    def do_POST(self):
        if not self._check_api_access():
            return
        try:
            size=int(self.headers.get('Content-Length','0'))
            if not 0<size<=262144 or 'Transfer-Encoding' in self.headers:
                return self.fail(413,'请求体长度无效或超过 256 KiB',drain=True)
            data=json.loads(self.rfile.read(size).decode('utf8'))
            if not isinstance(data,dict):
                raise ValueError()
            if self.path=='/api/ai/chat/completions':
                return self.chat(data)
            if self.path not in ('/api/python/run','/api/python/judge'):
                return self.fail()
            if not all(isinstance(data.get(k,''),str) for k in ('code','stdin','judgeTemplate','mode','questionId')) or 'code' not in data:
                raise ValueError()
            if not SLOTS.acquire(False):
                return self.fail(429,'正在执行其他提交，请稍后再试')
            try:
                if self.path.endswith('/judge'):
                    q=self.server.bank.get(data.get('questionId'))
                    if not q:
                        return self.fail(404,'未找到可判题的程序题')
                    result=judge(q,data['code'])
                else:
                    result=execute(data['code'],data.get('stdin',''),data.get('judgeTemplate',''),data.get('mode',''))
                return self.send(200,result)
            finally:
                SLOTS.release()
        except (ValueError,RecursionError):
            self.fail(400,'请求格式或裁判模板无效')
        except (BrokenPipeError, ConnectionResetError, TimeoutError):
            return
        except OSError:
            self.fail(500,'本机执行器启动失败')

    def chat(self,data):
        messages=data.get('messages')
        if not isinstance(messages,list) or not messages or not all(isinstance(m,dict) and m.get('role') in ('system','user','assistant') and isinstance(m.get('content'),str) for m in messages):
            raise ValueError()
        payload=json.dumps(dict(model=MODEL,stream=True,messages=[dict(role=m['role'],content=m['content']) for m in messages])).encode()
        conn=http.client.HTTPConnection('127.0.0.1',3425,timeout=90)
        sent=False
        try:
            conn.request('POST','/v1/chat/completions',payload,{'Content-Type':'application/json','Accept':'text/event-stream'})
            upstream=conn.getresponse()
            if upstream.status!=200:
                return self.fail(502,f'本机助教服务返回 {upstream.status}')
            self.send_response(200)
            self.send_header('Content-Type','text/event-stream; charset=utf-8')
            self.end_headers()
            sent=True
            while chunk:=upstream.read1(8192):
                self.wfile.write(chunk)
                self.wfile.flush()
        except (OSError,http.client.HTTPException):
            if not sent:
                self.fail(502,'请检查本机 3425 端口的助教服务')
        finally:
            conn.close()


def server(notes_dir=DEFAULT_NOTES):
    bank=json.loads((ROOT/'data/questions.json').read_text('utf8'))
    httpd=ThreadingHTTPServer((HOST,PORT),Handler)
    httpd.notes_dir=Path(notes_dir).resolve()
    httpd.bank={q['id']:q for q in bank if q.get('testCases')}
    return httpd


if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('--notes-dir',default=os.getenv('PY_NOTES_DIR') or DEFAULT_NOTES)
    with server(parser.parse_args().notes_dir) as httpd:
        print(f'Python 练习站 http://{HOST}:{PORT}/app/',flush=True)
        try:
            httpd.serve_forever()
        except KeyboardInterrupt:
            pass
