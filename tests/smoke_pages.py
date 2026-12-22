"""Optional Chrome smoke test. Serve Pages from dist in memory and use real loopback HTTP."""
import base64
import json
import os
from pathlib import Path
import sys
from tempfile import TemporaryDirectory
import threading
from unittest.mock import patch
from urllib.parse import urlsplit

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'scripts'))
import runner
import serve
from build_pages import build_pages

PAGES = serve.PRODUCTION_ORIGIN + '/py-exercises/'
LOCAL = 'http://127.0.0.1:8767'


def check(browser, dist):
    bank = json.loads((dist / 'data/questions.json').read_text('utf8'))
    question = next(q for q in bank if q['key'] == '14.22')
    errors = []

    def static(route):
        url = route.request.url
        if url.startswith(LOCAL + '/'):
            return route.continue_()
        if not url.startswith(PAGES):
            return route.abort()
        rel = urlsplit(url).path.removeprefix('/py-exercises/')
        path = (dist / rel).resolve()
        if not path.is_relative_to(dist):
            return route.abort()
        if path.is_dir():
            path /= 'index.html'
        if not path.is_file():
            errors.append(rel)
            return route.abort()
        route.fulfill(path=path)

    page = browser.new_page()
    page.context.grant_permissions(['local-network-access'], origin=serve.PRODUCTION_ORIGIN)
    page.set_default_timeout(7000)
    page.route('**/*', static)
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.on('dialog', lambda dialog: dialog.accept())
    page.goto(PAGES)
    page.wait_for_selector('.chapter')
    assert page.url == PAGES + 'app/'
    mode = "async () => { const {state} = await import('./core.js'); return [state.online,state.apiBase] }"
    assert page.evaluate(mode) == [True, LOCAL]
    page.goto(PAGES + 'app/#/q/' + question['id'])
    page.fill('#code', question['referenceSolution'])
    page.click('#run')
    page.wait_for_selector('#result .right')
    page.click('#judge')
    page.wait_for_selector('#result h3.right')
    page.goto(PAGES + 'app/#/notes')
    page.wait_for_function("document.querySelector('#article img')?.naturalWidth === 1")
    page.click('#article img')
    page.wait_for_function("document.querySelector('dialog img')?.naturalWidth === 1")
    page.keyboard.press('Escape')
    # Mid-session disconnect while online: search, code run, AI drawer, and lab exam all degrade cleanly.
    page.route(LOCAL + '/api/**', lambda route: route.abort())
    page.fill('#search input', '示例')
    page.click('#search button')
    page.wait_for_function("document.querySelector('#article')?.textContent.includes('未检测到本机服务')")
    assert page.evaluate(mode) == [False, '']
    page.unroute(LOCAL + '/api/**')
    page.goto(PAGES + 'app/#/q/' + question['id'])
    page.reload()
    page.wait_for_selector('#run')
    assert page.evaluate(mode) == [True, LOCAL]
    page.route(LOCAL + '/api/**', lambda route: route.abort())
    page.click('#run')
    page.wait_for_selector('#pass')
    assert page.evaluate(mode) == [False, '']
    page.click('#ai')
    assert '未检测到本机服务' in page.inner_text('#tool')
    page.click('#close')
    page.goto(PAGES + 'app/#/exam')
    page.click('#lab')
    page.wait_for_function("document.querySelector('#toast')?.textContent.includes('未检测到本机服务')")
    assert page.url.endswith('#/exam')
    page.unroute(LOCAL + '/api/**')
    page.goto(LOCAL + '/app/')
    page.wait_for_selector('.chapter')
    assert page.evaluate(mode) == [True, '']
    page.route(LOCAL + '/api/status', lambda route: route.abort())
    page.goto(PAGES + 'app/#/q/' + question['id'])
    page.wait_for_selector('#pass')
    assert page.evaluate(mode) == [False, '']
    assert page.input_value('#code') == question['referenceSolution']
    page.click('#pass')
    page.click('#ai')
    assert '未检测到本机服务' in page.inner_text('#tool')
    page.click('#close')
    graded = page.evaluate("""async () => {
        const {state,coding} = await import('./core.js');
        const {question} = await import('./question.js');
        let graded=0;
        for(const q of state.bank.filter(q=>!coding(q))){
            question(q);
            if(Array.isArray(q.answer)){
                document.querySelectorAll('.blank').forEach((el,i)=>{
                    el.value=q.answer[i];
                    el.dispatchEvent(new Event('input'));
                });
            }else{
                const index=q.type==='TRUE_OR_FALSE'?Number(q.answer==='FALSE'):q.answer.charCodeAt(0)-65;
                document.querySelectorAll('.option')[index].click();
            }
            document.querySelector('#submit').click();
            if(!document.querySelector('#feedback .right'))throw Error(q.key);
            graded++;
        }
        return graded;
    }""")
    assert graded == 265
    page.goto(PAGES + 'app/#/exam')
    page.click('#theory')
    page.wait_for_selector('.option')
    page.evaluate("""async () => {
        const {state} = await import('./core.js');
        for(const id of state.exam.ids)state.exam.answers[id]=state.byId[id].answer;
    }""")
    page.click('#finish')
    page.wait_for_selector('main .entry')
    assert '70 / 70' in page.inner_text('main')
    assert not errors, errors
    print('PASS Pages 子路径、本机探测、自测、判题、笔记图片与预览、本机同源、断连自评、草稿、265 道理论题及理论交卷')


if __name__ == '__main__':
    dist = build_pages()
    with TemporaryDirectory(dir=ROOT) as temp, patch.object(runner, 'WORK', Path(temp)):
        root = Path(temp)
        (root / 'index.md').write_text('# 示例\n![[a.png]]', 'utf8')
        (root / 'a.png').write_bytes(base64.b64decode(
            'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII='))
        with serve.server(root) as server, patch.dict(os.environ, TMP=temp, TEMP=temp):
            worker = threading.Thread(target=server.serve_forever, daemon=True)
            worker.start()
            try:
                with sync_playwright() as p:
                    browser = p.chromium.launch(channel='chrome', headless=True)
                    try:
                        check(browser, dist)
                    finally:
                        browser.close()
            finally:
                server.shutdown()
                worker.join(2)
