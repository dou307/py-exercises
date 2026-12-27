"""Build the local bank from two pinned, read-only exports."""
import hashlib
import json
from collections import Counter
from pathlib import Path
import re
import textwrap
from solutions import FIX, SOLUTIONS, EXTRA
from runner import PLACEHOLDER

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / 'data'
NAMES = '预练习 第二周练习 阶段测一理论 阶段测一实验34班 阶段测一实验 第四周练习 第六周练习 阶段测二理论 阶段测二实验 第七周练习 练习8 阶段测三理论 阶段测三实验 Bonus 练习9 练习10 浙大版'.split()
CHAPTERS = ['Python 入门','基本数据类型与表达式','流程控制与分支、循环','序列：字符串、列表与元组','字典与集合','函数、模块与递归','文件与异常处理','面向对象编程']
NOTES = ['1-Python入门','2-基本数据类型与表达式','3-流程控制与分支|3.1-流程控制与循环','4-复合数据类型（一）','5-复合数据类型（二）','6-函数与模块','7-文件与异常处理','8-面向对象编程']
CODE = {'PROGRAMMING','CODE_COMPLETION'}
FENCE = re.compile(r'(?ms)^[ \t]*```[ \t]*([^\n`]*)\n(.*?)^[ \t]*```[ \t]*$')
TITLE = {'0.48':'计算 a + b × c','0.49':'平方差','0.50':'输出 Welcome!','1.22':'计算矩形面积','1.23':'数字转换为中文','1.24':'字母表镜像替换','3.0':'文具店结算','3.2':'忽略大小写替换单词','5.20':'手机号脱敏'}
TIPS = {
'3.0':'题面要求抹零。历史满分代码的 .0f 会把 79.9 四舍五入为 80，与第一组样例冲突。这里按样例截去小数部分。',
'3.2':'先在统一大小写的副本中找整个单词，再用原串切片拼接。Python 没有 i++，字符串也不能按下标修改。',
'12.0':'按首次出现顺序遍历字典的键值对，每行输出小写字母和次数。只打印键会漏掉次数。',
'15.9':'先按 # 截断，再转小写并提取单词，截取前 15 位后计数。排序键用负频次和单词，取前十分之一。',
'15.10':'字典保存运算函数，按运算符取出后再调用，除法先检查分母。',
'13.0':'以学号为键保存成绩。排序元组中各分数取负，学号保留正值，使同分时按学号升序。',
'14.21':'从 1 开始，用上一项乘以 −x² 再除以下两个连续整数，绝对值小于 eps 的项不累加。',
'14.22':'每一行独立求和并除以该行长度，按行返回列表，格式化交给裁判。',
'14.23':'第 i 项对应 x 的 i 次幂，按下标遍历系数并累加。',
'14.24':'从两个 1 开始迭代，超过右端点时停止，区间端点都计入。',
'6.22':'找当前行离上下边界的较短距离，由它确定星号个数。两侧空格都要保留。',
'16.84':'字典存已经看过的数字和下标，先查补数再写入当前值，避免使用同一位置两次。',
}
TAG_RULES = [('字符串','字符|单词|回文|文本|缩写词|字母|手机号'),('列表','列表|身高|矩阵|数组|成绩'),('字典统计','统计|字典表示|次数最多|工龄'),('多关键字排序','词频统计|多条件排序'),('集合','集合|投票|去重|两个数组'),('求和','和|求π|求e|求误差'),('切片','逆序|脱敏|替换|回文'),('循环','近似|数列|素数|斐波那契|Fibonacci|阶乘|水仙花|菱形|猴子'),('分支','判断|实根|分段|阶梯|收费|取款|方程|三角形'),('排序','排序|最[大小]|工龄|合并'),('递归','嵌套|元组|加权|指定层|排列'),('字典','字典|两数之和|星期|词频|成绩|统计英文'),('格式化','保留|输出图形|水箱|结算|温度'),('矩阵','矩阵|鞍点|二维'),('进制','转换函数'),('输入输出','输入|输出|计算')]


CUSTOM_TAGS = {
    '16.24':'字符串,校验位','16.45':'循环,幂运算','16.48':'素数,循环','16.53':'分支,循环',
    '16.59':'嵌套循环,枚举','16.68':'嵌套循环,格式化','16.74':'因数,循环','16.87':'列表,配对',
    '16.20':'分支,格式化','16.51':'平均值,计数','16.58':'字符串,计数','16.2':'函数接口,计数',
    '16.50':'循环,递推','16.33':'字符串,排序','16.65':'矩阵,循环','16.66':'矩阵,最值',
    '16.67':'矩阵,最值','16.71':'矩阵,求和,最值','16.83':'矩阵,最值','16.93':'递归,全排列',
    '16.32':'字符串,计数','16.84':'字典,查找','13.0':'字典,多关键字排序',
    '12.0':'字典统计,字符串','15.9':'字典统计,多关键字排序,字符串','3.2':'字符串,切片',
    '14.21':'函数接口,求和,递推','14.22':'函数接口,列表,平均值','14.23':'函数接口,求和,列表',
    '14.24':'函数接口,递推,列表','16.10':'分支,格式化','16.47':'循环,递推',
}
for line in Path(__file__).with_name('coding_tips.txt').read_text('utf8').splitlines():
    key, tags, tip = line.split(' ',2)
    CUSTOM_TAGS[key] = tags
    TIPS[key] = tip

BOOK49 = json.loads(Path(__file__).with_name('book49.json').read_text('utf8'))
SOLUTIONS.update(BOOK49['solutions'])
EXTRA.update({k: tuple(v) for k, v in BOOK49['extra'].items()})
TIPS.update(BOOK49['tips'])
CUSTOM_TAGS.update(BOOK49['tags'])
BOOK49_DESC_FIXES = BOOK49.get('description_fixes', {})


def read_export(name, digest):
    raw = (ROOT.parent/'work'/'pta'/name).read_bytes()
    if hashlib.sha256(raw).hexdigest() != digest:
        raise ValueError(f'{name} 已变化，请复核按原卷位置标注的题解再更新指纹。')
    return json.loads(raw)


def samples(content):
    # Some blocks have only in/out tags, others only a numbered heading.
    cases, pending, end = [], None, 0
    for m in FENCE.finditer(content):
        lang = m[1].strip().lower()
        headings = re.findall(r'(输入|输出)样例',content[end:m.start()])
        end = m.end()
        if lang not in ('in','out'):
            if not headings:
                continue
            lang = 'in' if headings[-1]=='输入' else 'out'
        text = m[2].strip('\n')
        if lang=='in':
            assert pending is None, content[:60]
            pending = text
        else:
            assert pending is not None, content[:60]
            cases.append(dict(name=f'样例 {len(cases)+1}',input=pending,expectedOutput=text,source='sample'))
            pending = None
    assert cases and pending is None,content[:100]
    return cases


def function_data(content):
    interface, after = content.split('### 裁判测试程序样例',1)
    block = list(FENCE.finditer(interface))[-1][2]
    sigs = re.findall(r'(?m)^\s*([a-zA-Z_]\w*)\(([^)]*)\)',block)
    starter = '\n'.join('def '+name+'('+', '.join(x.strip() for x in args.split(','))+'):\n    pass\n' for name,args in sigs)
    judge = after.split('### 输入样例')[0].replace('```','')
    judge = '# 请在这里填写答案\n'+judge[PLACEHOLDER.search(judge).end():].strip()+'\n'
    assert sigs and sigs[-1][0] in judge, judge
    compile(PLACEHOLDER.sub(lambda _:starter,judge),'judge','exec')
    return dict(judgeTemplate=judge,starterCode=starter)


def theory_data(q,p,key,notes):
    chapter,tag,why = notes.pop(key)
    answer = p['myAnswer'] if p['answerVerified'] else FIX[key]
    q.update(chapterId=int(chapter),tags=[tag],explanation=why,answer=answer,choices=p['choices'],
             answerSource='pta_accepted' if p['answerVerified'] else 'verified_by_python')
    if p['blanks']:
        text = p['content']
        pool = dict(re.findall(r'(?m)^[ \t]*([A-H])[.．][ \t]*(.+?)\s*$',text))
        q.update(blanksCount=len(p['blanks']),blankChoices=pool)
        assert len(answer)==len(p['blanks']) and (not pool or len(pool)==8), key
        for n,blank in reversed(list(enumerate(p['blanks'],1))):
            i = blank['index']
            text = text[:i]+f'【{n}】'+text[i:]
        if key=='1.20':
            text = re.sub(r'!\[.*?\]\(.*?\)',r' $r=\\sin((a(x-1)-b)/3)$ （据已通过的表达式还原）', text)
        q['description'] = text
    if key in {'9.32','11.16','14.10','14.15'}:
        title,code = q['description'].split('\n',1)
        q['description'] = title+'\n```python\n'+textwrap.dedent(code).strip()+'\n```'


def coding_data(q,p,key,i):
    title = TITLE.get(key,q['title'])
    tags = [tag for tag,rx in TAG_RULES if re.search(rx,title)]
    if q['type']=='CODE_COMPLETION':
        tags.insert(0,'函数接口')
        q.update(function_data(p['content']))
    if key in CUSTOM_TAGS:
        tags = CUSTOM_TAGS[key].split(',')
    if i==16:
        chapter = int(p['label'][1])
    else:
        chapter = {'1.23':4,'1.24':4,'3.2':4,'5.20':4,'5.19':2,'15.9':5}.get(key,
                  {0:1,1:2,3:2,5:3,6:3,8:3,9:4,10:5,12:5,13:5,14:6,15:5}[i])
    ref = SOLUTIONS.get(key) or (p['myAnswer'] if p.get('answerVerified') else None)
    q.update(title=title,tags=tags or [['','输入输出','表达式','分支与循环','序列','字典','函数','文件'][chapter]],
             chapterId=chapter,testCases=samples(p['content']),starterCode=q.get('starterCode',''))
    if ref:
        q.update(referenceSolution=ref,answerSource='verified_by_python' if key in SOLUTIONS else 'pta_accepted',
                 explanation=TIPS[key])
        inp,out = EXTRA[key]
        q['testCases'].append(dict(name='边界测试' if inp else '无输入复测',input=inp,expectedOutput=out,source='boundary'))
    if key=='16.76':
        q['description'] = re.sub(r'!\[.*?\]\(.*?\)','示例图的出边为 O → A（2）、O → B（5）、O → C（4）。',p['content'])
    if key=='16.10':
        q['description'] = p['content'].replace('![公式](~/1)', BOOK49_DESC_FIXES.get('16.10', '分段函数定义：x=0 时 f(x)=0，x≠0 时 f(x)=1/x。'))
    if key in {'16.6','16.9','16.12','16.13','16.14','16.19'}:
        q['examGroup']='basic'
    if key in {'3.2','9.35','9.36','9.37','16.38','16.29','16.28'}:
        q['examGroup']='sequence'
    if key in {'13.0','15.9','16.84','16.85','16.76'}:
        q['examGroup']='mapping'


def core(s):
    return re.sub(r'[\s：:，,。]|[（(]提示：.*?[）)]','',s)


def build():
    course = read_export('course_sets.json','cceec27d9fa01d36859a5b3f21d480da8f6d4eab5738bd198e52688a0545b475')
    book = read_export('zju_textbook_coding.json','8796ae940c0691395c512b01b97b0ececc616d7e19b4c4f93916adc79b66785b')
    notes = {k:rest for k,*rest in (line.split(' ',3) for line in Path(__file__).with_name('theory.txt').read_text('utf8').splitlines())}
    by_id, sources, coding = {}, [], {}
    for i,s in enumerate(course['sets']+[book]):
        entries = []
        for j,p in enumerate(s['problems']):
            key = f'{i}.{j}'
            typ, desc = p['problemType'], p['content'].replace('\r\n','\n')
            qid = 'py-'+p.get('duplicateOf',p['problemSetProblemId'])
            # Compare the actual task before the format section. Same title alone is insufficient.
            signature = (typ, core(p['title']),core(desc.split('###')[0]))
            if i==16 and signature in coding:
                qid = coding[signature]
            if qid not in by_id:
                q = dict(id=qid,key=key,type=typ,title=p['title'].strip(),description=desc,sources=[],
                         userHistoryWrong=False,userHistoryStruggled=False)
                by_id[qid]=q
                if typ in CODE:
                    coding_data(q,p,key,i)
                    if i!=16:
                        coding[signature]=qid
                else:
                    theory_data(q,p,key,notes)
            q = by_id[qid]
            entry = dict(id=qid,label=p['label'],score=p['score'],originalId=p['problemSetProblemId'])
            if i==16:
                entry['chapterId']=int(p['label'][1])
                q['textbookChapterId']=entry['chapterId']
                if q['key']!=key:
                    if desc!=q['description']:
                        entry['description']=desc
                    for case in samples(desc):
                        if not any((t['input'],t['expectedOutput'])==(case['input'],case['expectedOutput']) for t in q['testCases']):
                            case['name']='浙大版 '+case['name']
                            q['testCases'].insert(-1,case)
            entries.append(entry)
            label = NAMES[i]+' '+p['label']
            q['sources'].append(label)
            if p.get('isWrong'):
                q.update(userHistoryWrong=bool(p['lostPoints']),userHistoryStruggled=not p['lostPoints'],
                         history=dict(source=label,failedAttempts=p['failedAttempts'],lostPoints=p['lostPoints']))
                if p['lostPoints']:
                    q['history'].update(wrongAnswer=p['myAnswer'],reason=q['explanation'])
        sources.append(dict(id='book' if i==16 else f's{i+1}',name=NAMES[i],fullName=s['setName'],entries=entries))
    for extra_name in ('cc98_bank.json', 'sr_stage4_bank.json'):
        extra = json.loads(Path(__file__).with_name(extra_name).read_text('utf8'))
        src_map = {s['id']: dict(id=s['id'], name=s['name'], fullName=s['fullName'], entries=[]) for s in extra['sources']}
        for item in extra['theory']:
            qid = item['id']
            assert qid not in by_id, qid
            sid = item['sourceId']
            src_obj = src_map[sid]
            label_text = f"{src_obj['name']} {item['sourceLabel']}"
            q = dict(
                id=qid, key=qid, type=item['type'], title=item['title'].strip(),
                description=item['description'].replace('\r\n', '\n'),
                sources=[label_text], userHistoryWrong=False, userHistoryStruggled=False,
                chapterId=int(item['chapterId']), tags=list(item['tags']),
                explanation=item['explanation'], answer=item['answer'],
                choices=list(item.get('choices', [])),
                answerSource=item.get('answerSource', 'cc98_verified'),
            )
            if item['type'] in ('FILL_IN_THE_BLANK', 'FILL_IN_THE_BLANK_FOR_PROGRAMMING'):
                q['blanksCount'] = int(item.get('blanksCount', len(item['answer'])))
                q['blankChoices'] = dict(item.get('blankChoices', {}))
            by_id[qid] = q
            src_obj['entries'].append(dict(id=qid, label=item['sourceLabel'], score=2, originalId=qid))
        for item in extra['coding']:
            qid = item['id']
            assert qid not in by_id, qid
            sid = item['sourceId']
            src_obj = src_map[sid]
            label_text = f"{src_obj['name']} {item['sourceLabel']}"
            q = dict(
                id=qid, key=qid, type=item['type'], title=item['title'].strip(),
                description=item['description'].replace('\r\n', '\n'),
                sources=[label_text], userHistoryWrong=False, userHistoryStruggled=False,
                chapterId=int(item['chapterId']), tags=list(item['tags']),
                testCases=item['testCases'], starterCode=item.get('starterCode', ''),
                referenceSolution=item['referenceSolution'],
                explanation=item['explanation'],
                answerSource=item.get('answerSource', 'verified_by_python'),
            )
            if item.get('judgeTemplate'):
                q['judgeTemplate'] = item['judgeTemplate']
            if item.get('examGroup'):
                q['examGroup'] = item['examGroup']
            by_id[qid] = q
            src_obj['entries'].append(dict(id=qid, label=item['sourceLabel'], score=10, originalId=qid))
        for ref in extra.get('refs', []):
            qid = ref['id']
            assert qid in by_id, qid
            sid = ref['sourceId']
            src_obj = src_map[sid]
            label_text = f"{src_obj['name']} {ref['sourceLabel']}"
            if label_text not in by_id[qid]['sources']:
                by_id[qid]['sources'].append(label_text)
            src_obj['entries'].append(dict(id=qid, label=ref['sourceLabel'], score=int(ref.get('score', 2)), originalId=qid))
        label_order = {'判断': 0, '单选': 1, '填空': 2, '选填': 3, '编程': 4}
        for s in extra['sources']:
            if extra.get('refs'):
                src_map[s['id']]['entries'].sort(key=lambda e: (
                    label_order.get(e['label'].split()[0], 9),
                    int(re.search(r'\d+', e['label']).group(0)) if re.search(r'\d+', e['label']) else 0,
                ))
            sources.append(src_map[s['id']])
    exam_notices = json.loads(Path(__file__).with_name('exam_notices.json').read_text('utf8'))
    for qid, notice in exam_notices.items():
        assert qid in by_id, qid
        by_id[qid]['examNotice'] = notice
    questions = list(by_id.values())
    assert not notes and len(questions)==500,len(questions)
    chapters = [dict(id=i+1,name=name,notes=[n+'.md' for n in NOTES[i].split('|')]) for i,name in enumerate(CHAPTERS)]
    return questions,dict(chapters=chapters,sources=sources)


if __name__=='__main__':
    questions,meta=build()
    from verify_bank import verify
    verify(questions)
    DATA.mkdir(exist_ok=True)
    for name,obj in [('questions',questions),('catalog',meta)]:
        (DATA/(name+'.json')).write_text(json.dumps(obj,ensure_ascii=False,indent=2)+'\n','utf8')
    print(len(questions),Counter(q['type'] for q in questions))
    from build_offline import pack
    pack()
