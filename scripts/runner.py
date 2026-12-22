"""One trusted local submission per interpreter. Not an OS security boundary."""
import ast
import os
from pathlib import Path
import re
import signal
import subprocess
import sys
import tempfile
import threading
import time

WORK = Path(__file__).resolve().parents[1] / 'work'
LIMIT = 65536
PLACEHOLDER = re.compile(r'(?m)^[ \t]*(?:/\*\s*请在这里填写答案\s*\*/|#\s*请在这里填写答案)[ \t]*\r?$')


def windows_job(process):
    # Start the submission only after assigning the waiting interpreter to a job.
    import ctypes as c
    from ctypes import wintypes as w
    dll = c.WinDLL('kernel32', use_last_error=True)
    def bind(name, result, *args):
        fn = getattr(dll, name)
        fn.restype, fn.argtypes = result, args
        return fn
    create = bind('CreateJobObjectW', w.HANDLE, w.LPVOID, w.LPCWSTR)
    close = bind('CloseHandle', w.BOOL, w.HANDLE)
    assign = bind('AssignProcessToJobObject', w.BOOL, w.HANDLE, w.HANDLE)
    configure = bind('SetInformationJobObject', w.BOOL, w.HANDLE, c.c_int, w.LPVOID, w.DWORD)
    class Limits(c.Structure):
        _fields_ = [('times', c.c_int64 * 2), ('flags', w.DWORD), ('working', c.c_size_t * 2),
                    ('active', w.DWORD), ('affinity', c.c_size_t), ('priority', w.DWORD), ('schedule', w.DWORD)]
    class Extended(c.Structure):
        _fields_ = [('basic', Limits), ('io', c.c_uint64 * 6), ('process_memory', c.c_size_t),
                    ('other', c.c_size_t * 3)]
    limits = Extended()
    limits.basic.flags = 0x2000 | 0x100 | 8  # kill on close, process memory, active processes
    limits.basic.active = 1
    limits.process_memory = 384 * 1024**2
    handle = create(None, None)
    if not handle or not configure(handle, 9, c.byref(limits), c.sizeof(limits)) or not assign(handle, int(process._handle)):
        err = c.WinError(c.get_last_error())
        if handle:
            close(handle)
        raise err
    return lambda: close(handle)


def warnings_for(code):
    try:
        tree = ast.parse(code)
    except (SyntaxError, ValueError, RecursionError):
        return []
    stack = [tree]
    while stack:
        node = stack.pop()
        if isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef)):
            for dec in node.decorator_list:
                if isinstance(dec, ast.Name) and dec.id in {'input', 'print'}:
                    return ['PTA 函数题只需提交函数定义，顶层 input/print 会导致裁判报错。']
                stack.append(dec)
            stack.extend(node.args.defaults)
            stack.extend(d for d in node.args.kw_defaults if d is not None)
            continue
        if isinstance(node, ast.Lambda):
            stack.extend(node.args.defaults)
            stack.extend(d for d in node.args.kw_defaults if d is not None)
            continue
        if isinstance(node, ast.Call) and isinstance(node.func, ast.Name) and node.func.id in {'input', 'print'}:
            return ['PTA 函数题只需提交函数定义，顶层 input/print 会导致裁判报错。']
        stack.extend(ast.iter_child_nodes(node))
    return []


def execute(code, stdin='', template='', mode=''):
    warnings = warnings_for(code) if template or mode in ('function', 'CODE_COMPLETION') else []
    if template:
        if len(PLACEHOLDER.findall(template)) != 1:
            raise ValueError('裁判程序需要一个答案占位符')
        code = PLACEHOLDER.sub(lambda _: code + '\n', template)
    start = time.perf_counter()
    WORK.mkdir(exist_ok=True)
    buffers = [bytearray(), bytearray()]
    def drain(stream, buf):
        with stream:
            while block := stream.read(8192):
                if len(buf) <= LIMIT:
                    buf.extend(block[:LIMIT+1-len(buf)])
    with tempfile.TemporaryDirectory(dir=WORK, prefix='run-') as directory:
        Path(directory, 'main.py').write_text(code, encoding='utf8')
        env = {k: os.environ[k] for k in ('SystemRoot', 'WINDIR') if k in os.environ}
        env.update(PYTHONIOENCODING='utf-8', TMP=directory, TEMP=directory, TMPDIR=directory)
        # -I ignores PYTHON* variables. -X utf8 also enables UTF-8 on redirected Windows pipes.
        boot = "import sys,runpy;sys.stdin.buffer.read(1);runpy.run_path('main.py',run_name='__main__')"
        proc = subprocess.Popen([sys.executable, '-I', '-B', '-X', 'utf8', '-c', boot],
                                cwd=directory, env=env, stdin=subprocess.PIPE, stdout=subprocess.PIPE,
                                stderr=subprocess.PIPE, start_new_session=os.name != 'nt',
                                creationflags=getattr(subprocess, 'CREATE_NO_WINDOW', 0))
        def feed():
            try:
                with proc.stdin:
                    proc.stdin.write(b'!' + stdin.encode('utf8'))
            except BrokenPipeError:
                pass
        status = 'OK'
        release = None
        threads = []
        try:
            if os.name == 'nt':
                release = windows_job(proc)
            threads = [threading.Thread(target=drain, args=pair) for pair in zip((proc.stdout, proc.stderr), buffers)]
            threads.append(threading.Thread(target=feed))
            for thread in threads:
                thread.start()
            proc.wait(timeout=3)
        except subprocess.TimeoutExpired:
            status = 'TLE'
        finally:
            if release:
                release()
            elif os.name != 'nt':
                try:
                    os.killpg(proc.pid, signal.SIGKILL)
                except ProcessLookupError:
                    pass
            elif proc.poll() is None:
                proc.kill()
            proc.wait()
            for thread in threads:
                thread.join()
        out, err = [buf[:LIMIT].decode('utf8','replace').replace('\r\n','\n') for buf in buffers]
        truncated = len(buffers[0]) > LIMIT
        if truncated or len(buffers[1]) > LIMIT:
            warnings.append('输出超过 64 KiB，已截断。')
        if status != 'TLE' and proc.returncode:
            status = 'SYNTAX_ERROR' if re.search(r'(?m)^(SyntaxError|IndentationError|TabError):',err) else 'RE'
        return dict(ok=status == 'OK', status=status, stdout=out, stderr=err, exitCode=proc.returncode,
                    elapsedMs=round((time.perf_counter()-start)*1000), warnings=warnings, truncated=truncated)


def normalize(text):
    return text.replace('\r\n', '\n').removesuffix('\n')


def difference(expected, actual):
    a, b = normalize(expected), normalize(actual)
    if a == b:
        return ''
    if a.replace(' ', '') == b.replace(' ', ''):
        return '仅多/少空格，请检查分隔符与行尾空格。'
    if a.casefold() == b.casefold():
        return '大小写不同。'
    if ''.join(a.split()) == ''.join(b.split()):
        return '换行、制表符或其他空白字符不同。'
    if a and b.endswith(a):
        return '前面多输出了内容，请检查 input 提示语或调试输出。'
    if re.sub(r'\.(\d*?)0+\b',lambda m: '.'+m[1] if m[1] else '',a) == re.sub(r'\.(\d*?)0+\b',lambda m: '.'+m[1] if m[1] else '',b):
        return '小数位或末尾 .0 差异，请检查格式说明符。'
    if re.search(r'\d+\.\d+',a+b) and re.sub(r'\d+\.\d+', '#',a)==re.sub(r'\d+\.\d+', '#',b):
        return '小数值有差异，请检查小数位、舍入和计算精度。'
    i = next((i for i,(x,y) in enumerate(zip(a,b)) if x!=y), min(len(a),len(b)))
    return f'第 {a.count(chr(10), 0, i)+1} 行，第 {i-a.rfind(chr(10),0,i)} 列开始不同。'


def judge(q, code):
    rows, warnings = [], []
    for case in q['testCases']:
        res = execute(code, case['input'], q.get('judgeTemplate',''))
        warnings.extend(res['warnings'])
        expected, actual = case['expectedOutput'], res['stdout']
        hint = difference(expected,actual) if res['ok'] else res['stderr'] or '超过单点 3 秒限制。'
        if res['truncated'] and res['ok']:
            hint = '输出超过 64 KiB。'
        status = ('WA' if hint else 'AC') if res['ok'] else ('TLE' if res['status']=='TLE' else 'RE')
        rows.append(dict(name=case['name'], status=status, input=case['input'], expected=expected,
                         actual=actual,diffHint=hint,elapsedMs=res['elapsedMs']))
    verdict = next((r['status'] for r in rows if r['status']!='AC'),'AC')
    return dict(verdict=verdict,passed=sum(r['status']=='AC' for r in rows),total=len(rows),
                warnings=list(dict.fromkeys(warnings)),results=rows)
