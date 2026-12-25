"""Executable checks against the pinned export, always in isolated scratch directories."""
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import json
import re
import textwrap
from runner import execute, judge

# Non-fenced expressions and completion tasks. Check behavior of the selected options.
CHECKS = {
'0.41':"assert [format(158,'b'),format(158,'o'),format(0xA8,'o')] == answer",
'0.42':"assert format(0x1FF+1,'X') == answer[0]",
'0.43':"print('Welcome!')",'1.6':'assert 0.1+0.2!=0.3','1.8':'assert True+10==11','1.9':'assert int(3.9)==3',
'2.5':'assert 10**1000+1 > 10**1000 and (2**512)**2 == 2**1024',
'2.7':'assert 9//2==4','2.20':'assert (1+2j).imag==2.0','2.23':"assert type('3/11/2018'.split('/')) is list",
'2.28':'print(f"The price is ${100:.2f}")','5.0':'assert (not True == False)','5.6':"a,*b,c='1234';assert b==['2','3']",'5.7':'assert 3>2>1',
'7.0':"assert bool('False')",'7.3':'print(3 + 2.0)','7.4':'assert 3>2<4','7.24':"assert 'Algorithm'[::-2]=='mtrgA'",
'9.4':'assert [12,-5,-22,-10,-26,35,0,49,3,-21][1::2]==[-5,-10,35,49,-21]',
'9.5':'assert [1,2,3][0:100]==[1,2,3]','9.7':"assert '12 '*3!=' '.join(['12']*3)",
'9.8':'assert [1,2,[3]]+[4,5]==[1,2,[3],4,5]','9.9':'assert [4,5]*3==[4,5,4,5,4,5]',
'9.20':'print(max((3,5,1,7,4)))','9.21':"print(list('abcd'))",'9.22':'print([1,2,3,4,5,4,3,2,1][:-1])',
'9.30':'print(sum((1,3,5,7,9))/len((1,3,5,7,9)))','10.1':'assert len(set([0,4,5,6,0,7,8]))==6',
'10.2':'assert type({}) is dict','11.0':"dict={[1,2,3]:'user'}",'11.8':'assert len({1,2,1})==2','11.10':"assert 'hello'[1:10]=='ello'",
'11.15':'''momthdays=dict(Jan=31,Feb=28,Mar=31,Apr=30)
assert momthdays['Jan']==31 and len(momthdays)==4''',
'11.18':'a=[2,3,5,7,11,13];print(a[1],a[-1],a[1:4])','11.19':'assert [1,2]*3==[1,2,1,2,1,2] and (1,2)*2==(1,2,1,2)',
'11.20':"print(sorted('world'))",'11.21':'a=[1,2];a.append([3,4]);print(a)','11.22':'print([n if n%2 else -n for n in range(1,5)])',
'11.27':'print({i:i*i for i in range(1,4)})','14.2':'assert list(zip([1,2,3],[4,5]))==[(1,4),(2,5)]',
'14.3':'n=4;assert not all([n%k for k in range(2,n)])','14.4':'print(type(lambda:3))',
'15.3':'''file=open('example.txt','w')
try:
    try:
        file.read()
    finally:
        file.close()
except OSError:
    assert file.closed
else:
    raise AssertionError''',
'15.5':'''import zipfile
with zipfile.ZipFile('sample.docx','w') as z:
    z.writestr('word/document.xml','<document/>')
assert zipfile.is_zipfile('sample.docx') and open('sample.docx','rb').read(2)==b'PK' ''',
'15.6':"try: open('test.txt','r')\nexcept FileNotFoundError: pass\nelse: raise AssertionError",
'15.7':"with open('out','w') as f: f.writelines(['a','b'])\nassert open('out').read()=='ab'"}
EXPECT = {'0.43':'Welcome!','0.44':'++hello++','0.45':'110592','0.46':'78.5','1.20':'r = 0.00','2.28':'The price is $100.00',
'5.1':'B','5.2':'负数','6.7':' ****\n* ***\n** **\n*** *\n**** ','6.11':'=>>>>\n<= >>>\n<<=>>\n<<<= >\n<<<<='.replace(' ',''),
'6.13':'55','6.17':'4','7.3':'5.0','7.6':'成年','7.7':'45','7.15':'0\n1\n2\n3\n4','7.17':'1221是回文','9.6':'no','9.11':"<class 'int'>",
'10.5':'张秀华','10.6':'True','10.7':'2','10.8':'shape','11.3':'triangle','11.33':'种类数：3，browse 出现 2 次',
'14.19':'25\n32','14.20':'3','15.1':'13','15.4':'文件行数: 2',
'cc98-th-040':'1\n1#1\n1#2#1\n1#3#3#1\n1#4#6#4#1','cc98-th-041':'1010','cc98-th-042':'Bob 5\nAlice 3',
'cc98-th-057':'True\nFalse\nFalse','cc98-th-058':'a 2\nb 1\nc 1'}
ERRORS = {'11.2':'TypeError','14.7':'UnboundLocalError','11.0':'TypeError'}
PREFIX = {'5.11':'x,y=3,4','6.12':'x,y=1,2','15.2':r"open('data.txt','w').write('a\nb')",'15.4':r"open('data.txt','w').write('a\nb')",'15.8':"open('cj.txt','w').write('中文')",'cc98-th-042':r"open('vote.txt','w',encoding='utf-8').write('Alice 3\nBob 5\n')"}
SUFFIX = {'1.13':'assert c==6 and type(c)==int','5.13':'print(y)','6.3':'assert (x,y)==(20,10)','6.12':'assert max==2','6.14':"assert nums=='123'",'7.5':'print(result)',
'9.10':'assert my_list==[1,5,3]','9.12':'assert a[0]==5','9.14':'assert items==[1,2,3,[4,5]]','9.15':'assert data==[1,5,2,3]',
'11.23':'print(t)','11.26':'print(d)','15.0':r"assert open('list.txt').read()=='苹果\n香蕉\n橙子\n'",'15.2':r"assert lines==['a\n','b']",'15.8':"assert open('cjback.txt').read()=='中文'"}
STDIN={'1.17':'25','1.20':'3\n2\n3','5.15':'8\n-3','6.17':'20\n12','7.17':'a1b22a1','11.33':'browse purchase browse cart','cc98-th-041':'10'}

_SR_HINTS = json.loads(Path(__file__).with_name('sr_stage4_bank.json').read_text('utf8')).get('verify_hints', {})
for _name, _target in (('CHECKS', CHECKS), ('EXPECT', EXPECT), ('ERRORS', ERRORS), ('PREFIX', PREFIX), ('SUFFIX', SUFFIX), ('STDIN', STDIN)):
    _target.update(_SR_HINTS.get(_name, {}))


def check(q):
    k=q['key']
    if q.get('referenceSolution'):
        result=judge(q,q['referenceSolution'])
        assert result['verdict']=='AC',(k,[r for r in result['results'] if r['status']!='AC'])
        return (0,result['total'])
    if 'answer' not in q:
        return (0,0)
    code=CHECKS.get(k)
    a=q['answer']
    if not code:
        m=re.search(r'```[^\n]*\n(.*?)```',q['description'],re.S)
        if not m:
            return (0,0)
        code=textwrap.dedent(m[1].replace('\xa0',' ')).strip()
        if q.get('blankChoices'):
            code=re.sub(r'_+\((\d+)\)_+',lambda m: q['blankChoices'][a[int(m[1])-1]].strip(),code.replace('if____','if ____'))
        elif isinstance(a,list):
            for i,value in enumerate(a,1):
                code=code.replace(f'【{i}】',value)
        elif '___' in code:
            code=re.sub('_+',lambda _:q['choices'][ord(a)-65].strip('`'),code)
        if k in ('9.26','9.27','9.28','9.29'):
            code=f'print({code})'
        if k=='7.16':  # finite trace of the non-terminating program
            code=code.replace('while x != 10:', 'while x != 10 and x < 300:')+'\nassert x==300'
    code=f'answer={a!r}\n'+PREFIX.get(k,'')+'\n'+code+'\n'+SUFFIX.get(k,'')
    r=execute(code,STDIN.get(k,''))
    if k in ERRORS:
        assert ERRORS[k]+':' in r['stderr'],(k,r)
        return 1,0
    assert r['ok'],(k,code,r['stderr'])
    out=r['stdout'].split('：')[-1] if k in ('1.17','5.15','7.17') else r['stdout']
    expected=EXPECT.get(k)
    if k=='7.16':
        assert out.split()==[str(n) for n in range(3,301,3)]
    elif k=='6.6':
        assert len(out.splitlines())==15
    elif expected is None and out and isinstance(a,list):
        expected=a[0]
    elif expected is None and out and q['choices']:
        expected=q['choices'][ord(a)-65].strip('`')
    if expected is not None:
        assert out.strip()==expected.strip(),(k,out,expected)
    return 1,0


def verify(questions):
    with ThreadPoolExecutor(max_workers=5) as pool:
        results=list(pool.map(check,questions))
    totals=tuple(map(sum,zip(*results)))
    print('实跑客观题、参考解测试点',totals)
    return totals


if __name__=='__main__':
    verify(json.loads((Path(__file__).resolve().parents[1]/'data/questions.json').read_text('utf8')))
