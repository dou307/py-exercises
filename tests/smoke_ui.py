"""Optional live end-to-end test. Use a short-lived browser profile and the real local server."""
import json
import os
import sys
import threading
from pathlib import Path
from collections import Counter
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/'scripts'))
import serve
WORK=ROOT/'work'
WORK.mkdir(exist_ok=True)
os.environ['TMP']=os.environ['TEMP']=str(WORK)
BANK=json.loads((ROOT/'data/questions.json').read_text('utf8'))
Q={q['key']:q for q in BANK}
BYID={q['id']:q for q in BANK}
URL='http://127.0.0.1:8767/app/'


def run(p):
    errors=[]
    browser=p.chromium.launch(channel='chrome',headless=True)
    page=browser.new_page(viewport={'width':1400,'height':920})
    page.set_default_timeout(6000)
    page.on('pageerror',lambda err: errors.append(str(err)))
    page.on('dialog',lambda dialog:dialog.accept())
    def go(route,selector):
        page.goto(URL+'#/'+route);page.wait_for_selector(selector)
    def shot(name):
        page.screenshot(path=str(WORK/(name+'.png')))
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),name
    def question(key,selector):go('q/'+Q[key]['id'],selector)
    try:
        go('','.chapter');assert page.locator('.chapter').count()==8;shot('dashboard')
        diagnostics=page.evaluate('''async ()=>{
            const {state}=await import('./core.js');
            const {question}=await import('./question.js');
            const {paper}=await import('./exam.js');
            let problems=[];
            for(const q of state.bank){
                question(q);
                const count=s=>document.querySelectorAll(s).length;
                if(q.testCases ? count('#code')!==1||count('.sample')!==q.testCases.filter(c=>c.source==='sample').length :
                    q.blanksCount ? count('.blank')!==q.blanksCount : count('.option')!==(q.choices.length||2)) problems.push(q.key);
                if(count('main .katex-error'))problems.push('math '+q.key)
            }
            for(let i=0;i<100;i++){
                const items=paper('theory',state.bank);
                if(new Set(items.map(q=>q.id)).size!==35||new Set(items.map(q=>q.chapterId)).size!==8)problems.push('paper')
            }
            return problems
        }''')
        assert not diagnostics,diagnostics
        go('wrong','.entry');assert page.locator('.entry').count()==18
        question('0.0','.option');page.keyboard.press('f');page.click('#submit');page.wait_for_selector('.explain .right')
        question('7.17','[data-letter]');
        for k in 'BFG':page.click('[data-letter='+k+']')
        page.click('#submit');page.wait_for_selector('.explain .right')
        page.click('#star');page.click('#note');page.wait_for_selector('#drawer .md-heading');page.click('#close')
        go('source/book','#tags');assert page.locator('.entry').count()==95
        page.select_option('#bookChapter','6');assert page.locator('.entry').count()==14
        question('14.21','#code');page.click('#theme');shot('ide')
        page.fill('#code',Q['14.21']['referenceSolution']);page.press('#code','Control+Shift+Enter');page.wait_for_selector('#result .right')
        page.reload();page.wait_for_selector('#code');assert page.input_value('#code')==Q['14.21']['referenceSolution']
        page.fill('#code','if True:');page.press('#code','Enter');assert page.input_value('#code').endswith('\n    ')
        page.press('#code','Shift+Tab');assert page.input_value('#code')=='if True:\n'
        page.press('#code','Tab');assert page.input_value('#code').endswith('    ')
        page.fill('#code','print(1)');page.press('#code','Control+Enter');page.wait_for_selector('#result .warn')
        go('exam','#theory');page.click('#theory');page.wait_for_selector('.option')
        exam=page.evaluate("JSON.parse(localStorage['pystudy:exam'])");ids=exam['ids']
        assert len(set(ids))==35 and len({BYID[i]['chapterId'] for i in ids})==8
        assert sorted(Counter(BYID[i]['type'] for i in ids).values())==[2,6,12,15]
        page.keyboard.press(BYID[ids[0]]['answer'][0]);page.click('#finish');page.wait_for_selector('main .entry');assert '2 / 70' in page.inner_text('main')
        go('exam','#lab');page.click('#lab');page.wait_for_selector('#code');ids=page.evaluate("JSON.parse(localStorage['pystudy:exam']).ids")
        assert [BYID[i]['examGroup'] for i in ids]==['basic','sequence','mapping']
        page.fill('#code',BYID[ids[0]]['referenceSolution']);page.click('#judge');page.wait_for_selector('#result .right');page.click('#finish');page.wait_for_selector('main .entry');assert '10 / 30' in page.inner_text('main')
        go('exam','#custom');page.select_option('#from','book');page.fill('#count','2');page.click('#custom');page.wait_for_selector('#code')
        page.evaluate('''async ()=>{const {state}=await import('./core.js');state.exam.end=Date.now()-1000}''')
        page.wait_for_selector('main .entry');assert '0 / 4' in page.inner_text('main')
        go('notes','#article .md-heading');page.fill('#search input','循环');page.press('#search input','Enter');page.wait_for_selector('.searchHit');page.locator('.searchHit').first.click();page.wait_for_selector('#article .md-heading')
        page.set_viewport_size({'width':390,'height':844});shot('notes_mobile');question('14.22','#code');shot('ide_mobile');go('','.chapter');shot('home_mobile')
        page.goto((ROOT/'app/index.html').as_uri()+'#/q/'+Q['12.0']['id']);page.wait_for_selector('#pass');page.click('#pass');page.wait_for_selector('#toast')
        assert not errors,errors
        print('PASS dashboard, history, theory, blanks, notes, book, IDE, submissions, drafts, exams, search, mobile, file mode')
    finally:
        if errors:print(errors[:8])
        page.screenshot(path=str(WORK/'last.png'));browser.close()


if __name__=='__main__':
    with serve.server() as server:
        worker=threading.Thread(target=server.serve_forever,daemon=True);worker.start()
        try:
            with sync_playwright() as p:run(p)
        finally:
            server.shutdown();worker.join(2)
