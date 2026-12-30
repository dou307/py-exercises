import ast
import http.client
import io
import json
import sys
import threading
import unittest
from collections import Counter
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch
from urllib.parse import quote

ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/'scripts'))
import serve
import runner
from build_pages import build_pages, verify_dist_privacy
from build_dataset import build, CODE
from verify_bank import verify

BANK=json.loads((ROOT/'data/questions.json').read_text('utf8'))
CAT=json.loads((ROOT/'data/catalog.json').read_text('utf8'))
ARCHIVE=json.loads((ROOT/'archive/excluded-out-of-scope/excluded_questions.json').read_text('utf8'))
KEYS={q['key']:q for q in BANK}
ORIGIN='http://127.0.0.1:8767'
EXPORT=ROOT.parent/'work/pta/course_sets.json'
PAGES='https://dou307.github.io'
REMOTE={'Origin':PAGES,'Sec-Fetch-Site':'cross-site','Referer':PAGES+'/py-exercises/app/'}
ASSET='/api/notes/asset?path=images/a.png'


def setUpModule():
    scratch=TemporaryDirectory(dir=ROOT)
    unittest.addModuleCleanup(scratch.cleanup)
    work=patch.object(runner,'WORK',Path(scratch.name))
    work.start()
    unittest.addModuleCleanup(work.stop)


class BankTests(unittest.TestCase):
    def test_integrity(self):
        if EXPORT.is_file():
            self.assertEqual(build(),(BANK,CAT))
        self.assertEqual(len(BANK),500)
        self.assertEqual(len({q['id'] for q in BANK}),500)
        self.assertEqual(set(q['chapterId'] for q in BANK),set(range(1,9)))
        self.assertEqual(Counter(q['type'] for q in BANK),{'TRUE_OR_FALSE':144,'MULTIPLE_CHOICE':145,'FILL_IN_THE_BLANK':61,'FILL_IN_THE_BLANK_FOR_PROGRAMMING':16,'PROGRAMMING':126,'CODE_COMPLETION':8})
        self.assertFalse(any(q['chapterId'] in (7,8) and q['type'] in CODE for q in BANK))
        self.assertNotIn('cc98-th-062',{q['id'] for q in BANK})
        archived=next(item for item in ARCHIVE['items'] if item['id']=='cc98-th-062')
        self.assertEqual(archived['question']['id'],'cc98-th-062')
        self.assertEqual(archived['question']['title'],'方法重写')
        self.assertEqual(archived['theoryIndex'],61)
        self.assertEqual(archived['afterId'],'cc98-th-061')
        self.assertEqual(archived['question']['chapterId'],8)
        self.assertEqual(ARCHIVE['targetFile'],'scripts/cc98_bank.json')
        notices=[q.get('examNotice') for q in BANK if 'examNotice' in q]
        self.assertEqual(len(notices),22)
        self.assertTrue(all(isinstance(notice,str) and notice for notice in notices))
        for q in BANK:
            self.assertTrue(q['tags'] and q['sources'] and q['description'].strip())
            self.assertNotIn('\ufffd',str(q))
            if q['type'] not in CODE:
                self.assertTrue(q['answer'] and q['explanation'])
                if 'blanksCount' in q:
                    self.assertEqual(q['blanksCount'],len(q['answer']))
                    for i in range(q['blanksCount']):self.assertIn(f'【{i+1}】',q['description'])
                if q['choices']:self.assertIn(q['answer'],'ABCD')
        self.assertEqual({q['key'] for q in BANK if q.get('blankChoices')},{'7.17','11.33','14.20','15.8','sr-s4-t30','sr-s4-t31','sr-s4-t32','sr-s4-t33','sr-s4-t34'})

    def test_source_views(self):
        sources=CAT['sources'];self.assertEqual(len(sources),25)
        term_sources=[s for s in sources if s['id'].startswith('s') and s['id'][1:].isdigit()]
        book_source=next(s for s in sources if s['id']=='book')
        cc98_sources=[s for s in sources if s['id'].startswith('cc98_')]
        self.assertEqual((len(term_sources),len(cc98_sources)),(16,8))
        by_source={s['id']:s for s in sources}
        self.assertEqual((len(by_source['cc98_sr_s4_theory']['entries']),len(by_source['cc98_exp_sr_s4']['entries'])),(42,5))
        course=[e['id'] for s in term_sources for e in s['entries']]
        book={e['id'] for e in book_source['entries']}
        cc98={e['id'] for s in cc98_sources for e in s['entries']}
        self.assertEqual((len(course),len(set(course)),len(book),len(set(course)&book),len(cc98)),(327,304,95,16,125))
        self.assertEqual(set(course)|book|cc98,{q['id'] for q in BANK})
        self.assertNotEqual(KEYS['9.36']['id'],KEYS['16.43']['id'])
        self.assertEqual(len(KEYS['9.34']['testCases']),3)
        if EXPORT.is_file():
            raw=json.loads(EXPORT.read_text('utf8'))
            for s,orig in zip(term_sources,raw['sets'],strict=True):
                for e,p in zip(s['entries'],orig['problems'],strict=True):
                    q=next(q for q in BANK if q['id']==e['id'])
                    if p['answerVerified'] and p['problemType'] not in CODE:
                        self.assertEqual(q['answer'],p['myAnswer'],p['label'])

    def test_history(self):
        self.assertEqual(sum(q['userHistoryWrong'] for q in BANK),7)
        self.assertEqual(sum(q['userHistoryStruggled'] for q in BANK),11)
        self.assertTrue(KEYS['6.20']['userHistoryStruggled'])
        for q in BANK:
            if q['userHistoryWrong']:
                self.assertTrue(q['history']['reason'] and q['history']['wrongAnswer'])
            if q['userHistoryWrong'] or q['key'].startswith('15.'):
                self.assertEqual(q['answerSource'],'verified_by_python')
        self.assertEqual(KEYS['7.17']['answer'],['B','F','G'])
        self.assertEqual(KEYS['15.8']['answer'],['A','B','E'])

    def test_case_contract(self):
        for q in BANK:
            if q['type'] not in CODE:continue
            cases=q['testCases'];self.assertGreater(len(cases),0)
            self.assertTrue(any(t['source']=='sample' for t in cases))
            self.assertEqual(len({c['name'] for c in cases}),len(cases))
            for t in cases:
                for k in ('name','input','expectedOutput','source'):
                    self.assertIsInstance(t[k],str);self.assertNotIn('```',t[k]);self.assertNotIn('\r',t[k])
            self.assertTrue(q['referenceSolution']);self.assertTrue(any(t['source']=='boundary' for t in cases))
            tree=ast.parse(q['referenceSolution'])
            for node in ast.walk(tree):
                if isinstance(node,ast.Import):
                    for a in node.names:self.assertIn(a.name,('math','random'),q['key'])
                elif isinstance(node,ast.ImportFrom):
                    self.assertIn(node.module,('math','random'),q['key'])
                elif isinstance(node,(ast.NamedExpr,ast.ClassDef,ast.Try,ast.With,ast.Yield,ast.YieldFrom,ast.Starred)):
                    self.fail((q['key'],type(node).__name__))
            if q['type']=='CODE_COMPLETION':
                self.assertIn('def ',q['starterCode']);self.assertEqual(len(runner.PLACEHOLDER.findall(q['judgeTemplate'])),1)
                compile(q['starterCode'],'template','exec')
        self.assertTrue(KEYS['14.22']['testCases'][0]['expectedOutput'].endswith(' '))
        self.assertTrue(KEYS['16.39']['testCases'][0]['input'].startswith(' '))
        self.assertIn('print(acronym(phrase))',KEYS['16.5']['judgeTemplate'])

    def test_all_references_and_theory(self):
        self.assertEqual(verify(BANK),(179,313))

    def test_diff(self):
        for a,b,term in [('x\r\n','x',''),('x\n\n','x','换行'),('YES','yes','大小写'),('1.0','1','小数位'),('x','input:x','提示语'),('x','x ','空格')]:
            if term:self.assertIn(term,runner.difference(a,b))
            else:self.assertEqual('',runner.difference(a,b))


class PagesTests(unittest.TestCase):
    def test_recursive_frontend_and_versions(self):
        html=(ROOT/'app/index.html').read_text('utf8')
        imports=json.loads(html.split('<script type="importmap">')[1].split('</script>')[0])['imports']
        modules={f'./{p.name}' for p in (ROOT/'app').glob('*.js') if p.name not in ('boot.js','offline.js','floating-timer.js')}
        self.assertEqual(imports,{path:path+'?v=20261229-2' for path in modules})
        self.assertIn('offline.js?v=20261229-2',(ROOT/'app/boot.js').read_text('utf8'))
        self.assertIn(
            '<script defer src="floating-timer.js?v=20261230-1" data-subject="py" '
            'data-subject-short="Python" data-subject-color="#059669" data-site-name="Python 练习站" '
            'data-hub-url="https://garden.yuhaodou307.cv/finals/"></script>',
            html,
        )
        (ROOT/'work').mkdir(exist_ok=True)
        with TemporaryDirectory(dir=ROOT/'work') as tmp,patch('build_pages.ROOT',Path(tmp).resolve()):
            root=Path(tmp)
            for name in ('app/js/nested/example.js','app/js/offline.js','app/js/private.txt',
                         'app/vendor/katex/example.css','data/questions.json','data/catalog.json'):
                target=root/name
                target.parent.mkdir(parents=True,exist_ok=True)
                target.write_text('[]','utf8')
            app=build_pages()/'app'
            self.assertEqual({p.relative_to(app).as_posix() for p in app.rglob('*') if p.is_file()},
                             {'js/nested/example.js','vendor/katex/example.css'})

    def test_build_pages(self):
        dist=build_pages()
        self.assertEqual(dist,ROOT/'dist')
        self.assertEqual({p.name for p in dist.iterdir()},{'index.html','.nojekyll','app','data'})
        self.assertFalse((dist/'archive').exists())
        self.assertIn('0;url=app/',(dist/'index.html').read_text('utf8'))
        self.assertTrue((dist/'.nojekyll').is_file())
        self.assertFalse((dist/'app/offline.js').exists())
        for name in ('index.html','main.js','vendor/katex/katex.min.js','vendor/katex/katex.min.css'):
            self.assertTrue((dist/'app'/name).is_file())
        self.assertEqual({p.name for p in (dist/'data').iterdir()},{'questions.json','catalog.json'})
        for file in (dist/'data').iterdir():
            self.assertEqual(file.read_bytes(),(ROOT/'data'/file.name).read_bytes())
        verify_dist_privacy(dist)

    def test_privacy_rejects_and_redacts(self):
        with TemporaryDirectory(dir=ROOT) as tmp:
            folder=Path(tmp)
            file=folder/'fixture.unknown'
            for value in (r'Z:\private\file','X:/sample-user/private','/home/private/data','/Users/private',
                          'private@example.org','github_pat_private123','ghp_private123',
                          'PTASession=private123','"pta_token":"private123"'):
                with self.subTest(kind=value[:2]):
                    file.write_text('safe\n'+value,'utf8')
                    with self.assertRaises(SystemExit) as err:
                        verify_dist_privacy(folder)
                    self.assertIn('fixture.unknown:2',str(err.exception))
                    self.assertNotIn('private',str(err.exception))


class LiveTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp=TemporaryDirectory(dir=runner.WORK);root=Path(cls.tmp.name)
        (root/'note.md').write_text('# 测试\n内容\n## 小节\npython 循环\n## 其他\nend','utf8')
        (root/'images').mkdir();(root/'images/a.png').write_bytes(b'test')
        cls.server=serve.server(root);cls.thread=threading.Thread(target=cls.server.serve_forever,daemon=True);cls.thread.start()

    @classmethod
    def tearDownClass(cls):
        cls.server.shutdown();cls.server.server_close();cls.thread.join(2);cls.tmp.cleanup()

    def request(self,path,data=None,overrides=None,status=200,*,method=None,cors=False,asset=False):
        conn=http.client.HTTPConnection('127.0.0.1',8767,timeout=16)
        headers={'Origin':ORIGIN,'Content-Type':'application/json','Sec-Fetch-Site':'same-origin',**(overrides or {})}
        headers={k:v for k,v in headers.items() if v is not None}
        try:
            conn.request(method or ('POST' if data is not None else 'GET'),path,None if data is None else json.dumps(data),headers)
            r=conn.getresponse();body=r.read();self.assertEqual(r.status,status,(path,body[:150]))
            if cors:
                for name,value in {'Access-Control-Allow-Origin':PAGES,'Vary':'Origin',
                                   'Access-Control-Allow-Methods':'GET, POST, OPTIONS',
                                   'Access-Control-Allow-Headers':'Content-Type',
                                   'Access-Control-Allow-Private-Network':'true'}.items():
                    self.assertEqual(r.getheader(name),value,name)
            else:
                self.assertIsNone(r.getheader('Access-Control-Allow-Origin'))
            self.assertEqual(r.getheader('Cross-Origin-Resource-Policy'),'cross-origin' if asset else 'same-origin')
            return json.loads(body) if 'application/json' in r.getheader('Content-Type','') else body
        finally:conn.close()

    def test_static(self):
        self.request('/',status=302);self.assertIn(b'boot.js',self.request('/app/'))
        self.assertEqual(self.request('/data/questions.json'),BANK)
        for path in ('/scripts/serve.py','/app/../scripts/serve.py','/data/%2e%2e/scripts/serve.py','/work/','/app/vendor/'):
            self.request(path,status=404)

    def test_security(self):
        for override in ({'Origin':'null'},{'Origin':None},{'Origin':'http://localhost:8767'},{'Host':'example.org'},{'Sec-Fetch-Site':'cross-site'},{'Referer':'http://example.org/'},{'Host':'localhost:8766'}):
            self.request('/api/python/run',{'code':'pass'},override,403)
        self.request('/api/python/judge',{}, {'Content-Type':'text/plain'},415)
        self.request('/api/python/run',{'code':5},status=400)
        self.request('/api/python/run',{'code':'x'*262144},status=413)
        self.request('/api/python/run',{'code':'x'*524289},status=413)
        self.request('/api/ai/chat/completions',{}, {'Origin':'https://example.com'},403)
        self.request('/api/notes/list',overrides={'Host':'example.org'},status=403)
        self.request('/api/python/judge',{'questionId':'unknown','code':'pass'},status=404)

    def test_pages_access(self):
        path='/api/python/run'
        preflight={**REMOTE,'Access-Control-Request-Method':'POST','Access-Control-Request-Headers':'content-type',
                   'Access-Control-Request-Private-Network':'true','Content-Type':None}
        self.assertEqual(self.request(path,overrides=preflight,method='OPTIONS',status=204,cors=True),b'')
        for host in ('localhost:8767','127.0.0.1:8767'):
            self.request(path,overrides={'Host':host,'Origin':'http://'+host},method='OPTIONS',status=204)
            self.assertTrue(self.request('/api/status',overrides={**REMOTE,'Host':host},cors=True)['python'])
        self.assertEqual(self.request(path,{'code':'print(42)'},REMOTE,cors=True)['stdout'],'42\n')
        q=KEYS['0.50']
        self.assertEqual(self.request('/api/python/judge',{'code':q['referenceSolution'],'questionId':q['id']},REMOTE,cors=True)['verdict'],'AC')
        self.assertIn('内容',self.request('/api/notes/file?name=note.md',overrides=REMOTE,cors=True)['markdown'])
        self.request(path,{'code':None},REMOTE,400,cors=True)
        self.request(path,{},dict(REMOTE,**{'Content-Type':'text/plain'}),415,cors=True)
        self.request(path,{'code':'x'*524289},REMOTE,413,cors=True)
        self.request('/api/unknown',overrides=REMOTE,status=404,cors=True)
        with patch('serve.execute',side_effect=OSError()):
            self.request(path,{'code':'pass'},REMOTE,500,cors=True)

    def test_pages_rejections(self):
        for bad in ({'Origin':'https://evil.example'},{'Origin':PAGES+'.evil.example'},
                    {'Origin':None},{'Origin':ORIGIN},{'Host':'example.org'},{'Host':'localhost:8766'},
                    {'Referer':'https://evil.example/'},{'Sec-Fetch-Site':'same-site'}):
            headers={**REMOTE,**bad}
            self.request('/api/status',overrides=headers,status=403)
            self.request('/api/python/run',overrides=headers,status=403,method='OPTIONS')
            self.request('/api/python/run',{'code':'pass'},headers,403)
        self.request('/api/python/run',{'code':'x'*524289},{**REMOTE,'Origin':'https://evil.example'},403)

    def test_asset_origin(self):
        self.assertEqual(self.request(ASSET,overrides=REMOTE,cors=True,asset=True),b'test')
        for ref in (PAGES+'/',REMOTE['Referer']):
            self.assertEqual(self.request(ASSET,overrides={**REMOTE,'Origin':None,'Referer':ref},asset=True),b'test')
        for bad in ({'Origin':'https://evil.example'},{'Referer':None},{'Origin':None,'Referer':None},
                    {'Origin':None,'Referer':PAGES+'.evil.example/'},{'Referer':'https://evil.example/'}):
            self.request(ASSET,overrides={**REMOTE,**bad},status=403)
        self.request(ASSET,status=403)
        self.request('/api/notes/list',overrides={**REMOTE,'Origin':None},status=403)

    def test_run(self):
        api='/api/python/run'
        r=self.request(api,{'code':'import sys; assert sys.flags.isolated; print(input())','stdin':'中文'})
        self.assertTrue(r['ok']);self.assertEqual(r['stdout'],'中文\n')
        self.assertEqual(self.request(api,{'code':'if : pass'})['status'],'SYNTAX_ERROR')
        self.assertEqual(self.request(api,{'code':'1/0'})['status'],'RE')
        self.assertEqual(self.request(api,{'code':'def add(a,b):return a+b','judgeTemplate':'/* 请在这里填写答案 */\nprint(add(2,3))'})['stdout'],'5\n')

    def test_limits(self):
        r=self.request('/api/python/run',{'code':'import sys;print("a"*100000);print("x"*100000,file=sys.stderr)'})
        self.assertEqual((len(r['stdout']),len(r['stderr'])),(65536,65536));self.assertTrue(r['truncated'])
        r=self.request('/api/python/run',{'code':'while True: pass'});self.assertEqual(r['status'],'TLE');self.assertLess(r['elapsedMs'],6000)

    def test_judge(self):
        for key in ('12.0','14.21','14.22','15.9','sr-s4-c04'):
            q=KEYS[key];r=self.request('/api/python/judge',{'questionId':q['id'],'code':q['referenceSolution']})
            self.assertEqual(r['verdict'],'AC');self.assertEqual(r['passed'],len(q['testCases']))
        q=KEYS['0.50'];r=self.request('/api/python/judge',{'questionId':q['id'],'code':'print("Welcome! ")','testCases':[]})
        self.assertEqual(r['verdict'],'WA');self.assertIn('空格',r['results'][0]['diffHint'])
        q=KEYS['14.22'];r=self.request('/api/python/judge',{'questionId':q['id'],'code':'input()\n'+q['referenceSolution']})
        self.assertEqual(r['verdict'],'RE');self.assertIn('顶层',r['warnings'][0])
        self.assertTrue(runner.warnings_for('def f(x=input()):\n    return x'))
        self.assertTrue(runner.warnings_for('@print\ndef f():\n    return 1'))
        self.assertFalse(runner.warnings_for('def f(x):\n    print(x)\n    return x'))

    def test_notes(self):
        self.assertTrue(self.request('/api/notes/status')['available'])
        self.assertEqual(self.request('/api/notes/list')['files'],[{'name':'note.md'}])
        self.assertIn('内容',self.request('/api/notes/file?name=note.md')['markdown'])
        self.assertNotIn('其他',self.request('/api/notes/section?file=note.md&title='+quote('小节'))['markdown'])
        self.assertEqual(self.request('/api/notes/search?q=python')['results'][0]['heading'],'小节')
        ref={'Referer':ORIGIN+'/app/'}
        self.assertEqual(self.request(ASSET,overrides=ref,asset=True),b'test')
        self.assertEqual(self.request('/api/notes/asset?path='+quote('1大三秋冬/python/images/a.png'),overrides=ref,asset=True),b'test')
        for path in ('file?name=..%2fnote.md','asset?path=../images/a.png','asset?path=%2fimages/a.png','asset?path=note.md','asset?path=C%3A%5Ca.png','asset?path='+quote('../1大三秋冬/images/a.png')):
            self.request('/api/notes/'+path,overrides=ref,status=404)

    def test_proxy_sse(self):
        real=http.client.HTTPConnection;sent=[]
        class Upstream:
            def request(self,*args):sent.append(args)
            def close(self):pass
            def getresponse(self):
                stream=io.BytesIO(b'data: test\n\ndata: [DONE]\n\n');stream.status=200;return stream
        with patch('serve.http.client.HTTPConnection',side_effect=lambda host,port,**kw:Upstream() if port==3425 else real(host,port,**kw)):
            for headers in (None,REMOTE):
                body=self.request('/api/ai/chat/completions',{'messages':[{'role':'user','content':'test'}],'model':'other'},headers,cors=bool(headers))
                self.assertIn(b'[DONE]',body)
        self.assertEqual(json.loads(sent[0][2])['model'],serve.MODEL)


if __name__=='__main__':unittest.main(verbosity=2)
