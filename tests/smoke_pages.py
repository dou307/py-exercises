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
AUDIT = '--audit' in sys.argv
SHOTS = ROOT / 'work/ui-audit'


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

    page = browser.new_page(viewport={'width': 1440, 'height': 960}, color_scheme='light')
    def check_width(name):
        width, viewport = page.evaluate('[document.documentElement.scrollWidth,innerWidth]')
        assert width <= viewport, (name, width, viewport)

    def capture(name, full=False):
        page.mouse.move(1, 1)
        page.evaluate('document.fonts.ready')
        check_width(name)
        if AUDIT:
            page.screenshot(path=SHOTS / (name + '.png'), full_page=full, animations='disabled')

    def theme(value):
        for _ in range(3):
            if page.locator('html').get_attribute('data-theme') == value:
                return
            page.click('#theme')
        raise AssertionError(value)

    def go(path, selector):
        page.goto(PAGES + 'app/#/' + path)
        page.wait_for_selector(selector)
        check_width(path)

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
    page.wait_for_selector('.sidebar .violet small')
    capture('01-home-light-1440')
    theme('dark')
    capture('02-home-dark-1440')
    theme('light')
    page.click('#sidebarCollapseBtn')
    assert not page.is_visible('#sidebar')
    page.keyboard.press('[')
    page.click('#sidebar a[href="#/chapter/4"]')
    page.wait_for_selector('#begin')
    assert page.locator('#list .entry').count() == 119
    page.fill('#filterText', 'Python')
    assert 0 < page.locator('#list .entry').count() < 119
    page.fill('#filterText', '')
    theory = next(q for q in bank if q['key'] == '7.27')
    page.click(f'#list a[href="#/q/{theory["id"]}"]')
    page.wait_for_selector('#matrix .current')
    page.click('#fold')
    assert not page.is_visible('#matrix')
    page.click('#directory')
    page.click('#note')
    page.wait_for_selector('#tool .md-heading')
    page.keyboard.press('2')
    page.keyboard.press('Enter')
    page.wait_for_selector('#feedback .right')
    capture('03-theory-light-1440')
    grip = page.locator('#resize').bounding_box()
    page.mouse.move(grip['x'] + 4, grip['y'] + 40)
    page.mouse.down()
    page.mouse.move(1040, grip['y'] + 40)
    page.mouse.up()
    assert page.evaluate("JSON.parse(localStorage['pystudy:ui']).width") == 400
    page.mouse.down()
    page.mouse.move(1100, grip['y'] + 40)
    page.mouse.up()
    page.click('#ai')
    page.wait_for_selector('#prompt')
    page.keyboard.press('Control+k')
    page.fill('#commandInput', '求嵌套列表的平均值')
    page.wait_for_selector('#results button')
    page.keyboard.press('Enter')
    page.wait_for_selector('#code')
    assert page.url.endswith('#/q/' + question['id'])
    assert not page.is_visible('#drawer')
    page.fill('#code', question['referenceSolution'])
    page.click('#run')
    page.wait_for_selector('#result .right')
    page.click('#judge')
    page.wait_for_selector('#result h3.right')
    capture('04-ide-light-1440')
    theme('dark')
    capture('05-ide-dark-1440')
    theme('light')
    page.click('#directory')
    page.wait_for_selector('#matrix .current')
    page.click('#close')
    page.click('#ai')
    page.wait_for_selector('#ask')
    def sse(route):
        content = route.request.post_data_json['messages'][-1]['content']
        assert question['referenceSolution'] in content and '"verdict":"AC"' in content
        route.fulfill(content_type='text/event-stream', headers={'Access-Control-Allow-Origin': serve.PRODUCTION_ORIGIN},
                      body='data: {"choices":[{"delta":{"content":"**示例**"}}]}\r\n\r\ndata: [DONE]\r\n\r\ndata: invalid\n')
    page.route(LOCAL + '/api/ai/chat/completions', sse)
    page.click('#tool .preset:nth-child(2)')
    page.wait_for_selector('#reply strong')
    assert page.is_enabled('#ask')
    # P2-01: truncated SSE without [DONE] must show interruption warning
    page.unroute(LOCAL + '/api/ai/chat/completions')
    page.route(LOCAL + '/api/ai/chat/completions', lambda route: route.fulfill(
        content_type='text/event-stream',
        headers={'Access-Control-Allow-Origin': serve.PRODUCTION_ORIGIN},
        body='data: {"choices":[{"delta":{"content":"半截回答"}}]}\r\n\r\n'))
    page.click('#tool .preset:nth-child(1)')
    page.wait_for_selector('#reply .warn')
    assert '提前中断' in page.inner_text('#reply')
    page.unroute(LOCAL + '/api/ai/chat/completions')
    page.click('#close')
    go('notes', '.noteCard')
    page.locator('.noteCard').filter(has_text='复合数据类型（一）').first.click()
    page.wait_for_selector('#outline a.active')
    page.locator('#outline a').nth(1).click()
    page.wait_for_function("location.hash.endsWith('/'+encodeURIComponent(document.querySelectorAll('#outline a')[1].dataset.id))")
    image = page.locator('#article img').first
    # Obsidian can place a lazy image inside a folded callout.
    for summary in image.locator('xpath=ancestor::details[not(@open)]/summary').all():
        summary.click()
    image.evaluate("el=>el.scrollIntoView({block:'center',behavior:'instant'})")
    page.wait_for_function("document.querySelector('#article img')?.naturalWidth > 0")
    assert image.get_attribute('referrerpolicy') == 'origin'
    if AUDIT:
        assert image.evaluate('el=>el.naturalWidth') > 1
    image.evaluate("el=>el.scrollIntoView({block:'center',behavior:'instant'})")
    capture('06-notes-light-1440')
    image.click()
    page.wait_for_function("document.querySelector('dialog img')?.naturalWidth > 0")
    page.keyboard.press('Escape')
    go('', '.hero')
    page.keyboard.press('Control+k')
    page.fill('#commandInput', '函数')
    page.wait_for_selector('#results button')
    page.wait_for_function("document.querySelector('#results').textContent.includes('本地笔记')")
    capture('07-cmd-palette-1440')
    page.keyboard.press('Escape')
    page.set_viewport_size({'width': 390, 'height': 844})
    capture('08-home-mobile-390')
    page.click('#navToggle')
    page.click('#sidebar a[href="#/chapter/6"]')
    page.wait_for_selector('#begin')
    go('q/' + question['id'], '#code')
    capture('09-ide-mobile-390', full=True)
    page.click('#railToggle')
    page.wait_for_selector('#matrix .current')
    page.click('.mobileTabs [data-tab="2"]')
    page.wait_for_selector('#prompt')
    page.click('.mobileTabs [data-tab="1"]')
    page.wait_for_selector('#tool .md-heading')
    page.click('#close')
    for width in [390, 1440]:
        page.set_viewport_size({'width': width, 'height': 900})
        for color in ['dark', 'light']:
            theme(color)
            for path, selector in [('', '.hero'), ('plan', '.planRow'), ('chapter/1', '#begin'),
                                   ('source/book', '#tags'), ('source/cc98_2324_final', '#paper'),
                                   ('wrong/history', '.entry'), ('settings', '#goal'),
                                   ('stats', '.heat'), ('exam', '#custom'), ('q/' + theory['id'], '.option'),
                                   ('q/' + question['id'], '#code'), ('notes', '#search')]:
                go(path, selector)
            assert page.locator('.noteCard').count() > 0
    # Mid-session disconnect while online: search, code run, AI drawer, and lab exam all degrade cleanly.
    page.route(LOCAL + '/api/**', lambda route: route.abort())
    page.fill('#search input', '示例')
    page.click('#search button')
    page.wait_for_function("document.querySelector('.serviceCard')?.textContent.includes('未检测到本机服务')")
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
    assert graded == 366
    page.goto(PAGES + 'app/#/exam')
    page.click('#theory')
    page.wait_for_selector('.option')
    assert not page.is_visible('#ai') and not page.is_visible('#note')
    # P1-02: exam lock blocks stats, notes, exam/result, out-of-exam questions, and palette note search
    ids = page.evaluate("JSON.parse(localStorage['pystudy:exam']).ids")
    other = next(q['id'] for q in bank if q['id'] not in ids)
    for blocked in ('stats', 'notes', 'exam/result', 'wrong/history', 'q/' + other):
        page.goto(PAGES + 'app/#/' + blocked)
        page.wait_for_function("ids => ids.some(id => location.hash === '#/q/' + id)", arg=ids)
    page.keyboard.press('Control+k')
    page.fill('#commandInput', '函数')
    page.wait_for_selector('#results')
    assert '本地笔记' not in page.inner_text('#results')
    page.keyboard.press('Escape')
    by_id = {q['id']: q for q in bank}
    for i, qid in enumerate(ids):
        q = by_id[qid]
        page.wait_for_function("id => location.hash === '#/q/'+id && document.querySelector('#matrix .current')?.hash===location.hash", arg=qid)
        if q.get('blanksCount'):
            for j, value in enumerate(q['answer']):
                page.locator('.blank').nth(j).fill(value)
        else:
            page.locator('.option').nth(int(q['answer'] == 'FALSE') if q['type']=='TRUE_OR_FALSE' else ord(q['answer'])-65).click()
        if i + 1 < len(ids):
            page.click('#next')
    assert page.inner_text('#resume') == '已答 35/35'
    # P1-03: rollback frees space in reverse before restoring larger previous value when days fails
    page.evaluate("""async (ids) => {
        const {state} = await import('./core.js');
        for (const id of ids) delete state.records[id];
        localStorage.setItem('pystudy:records', JSON.stringify(state.records));
        const padded = (localStorage.getItem('pystudy:history') || '[]') + ' '.repeat(9000);
        localStorage.setItem('pystudy:history', padded);
        window.__paddedHistory = padded;
        window.__origRecords = localStorage.getItem('pystudy:records');
    }""", ids)
    before_attempts = page.evaluate("Object.values(JSON.parse(localStorage['pystudy:records']||'{}')).reduce((s,r)=>s+(r.attempts||0),0)")
    before_history = page.evaluate("JSON.parse(localStorage['pystudy:history']||'[]').length")
    page.evaluate("""() => {
        const origSet = Storage.prototype.setItem;
        const origRem = Storage.prototype.removeItem;
        window.__origSetItem = origSet;
        window.__origRemoveItem = origRem;
        window.__recordsWrittenDelta = 0;
        let used = 0;
        for (const k of Object.keys(localStorage)) used += k.length + (localStorage.getItem(k)||'').length;
        const limit = used + 10;
        Storage.prototype.removeItem = function(k) {
            const cur = this.getItem(k);
            if (cur !== null) used -= k.length + cur.length;
            return origRem.call(this, k);
        };
        Storage.prototype.setItem = function(k, v) {
            const s = String(v);
            const cur = this.getItem(k);
            const next = used - (cur === null ? 0 : k.length + cur.length) + k.length + s.length;
            if (k === 'pystudy:days' || k === 'pystudy:exam' || next > limit) {
                throw new DOMException('quota', 'QuotaExceededError');
            }
            if (k === 'pystudy:records' && s.length > window.__origRecords.length) {
                window.__recordsWrittenDelta = s.length - window.__origRecords.length;
            }
            origSet.call(this, k, s);
            used = next;
        };
    }""")
    page.click('#finish')
    page.wait_for_selector('#retrySave')
    assert page.evaluate("window.__recordsWrittenDelta > 1000")
    assert page.evaluate("localStorage.getItem('pystudy:history') === window.__paddedHistory")
    assert page.evaluate("localStorage.getItem('pystudy:records') === window.__origRecords")
    page.evaluate("() => { Storage.prototype.setItem = window.__origSetItem; Storage.prototype.removeItem = window.__origRemoveItem; }")
    page.reload()
    page.wait_for_selector('#finish')
    page.click('#finish')
    page.wait_for_selector('main .entry')
    assert '70 / 70' in page.inner_text('main')
    after_attempts = page.evaluate("Object.values(JSON.parse(localStorage['pystudy:records'])).reduce((s,r)=>s+(r.attempts||0),0)")
    assert after_attempts == before_attempts + 35
    assert page.evaluate("ids => ids.every(id => JSON.parse(localStorage['pystudy:records'])[id]?.attempts === 1)", ids)
    assert page.evaluate("JSON.parse(localStorage['pystudy:history']).length") == before_history + 1
    # P1-02 (open palette closed on exam start) + P1-01 (async judge race during finishExam awards AC)
    page.unroute(LOCAL + '/api/status')
    page.goto(PAGES + 'app/#/notes')
    page.reload()
    page.wait_for_selector('.noteCard')
    page.locator('.noteCard').first.click()
    page.wait_for_selector('[data-size="2"]')
    page.click('[data-size="2"]')
    assert page.evaluate("JSON.parse(localStorage['pystudy:ui']).font") == 2
    page.keyboard.press('Control+k')
    page.fill('#commandInput', '函数')
    page.wait_for_function("document.querySelector('#results').textContent.includes('本地笔记')")
    page.goto(PAGES + 'app/#/exam/lab/start')
    page.wait_for_selector('#code')
    assert not page.evaluate("document.querySelector('#palette').open")
    lab_ids = page.evaluate("JSON.parse(localStorage['pystudy:exam']).ids")
    lab_q = by_id[lab_ids[0]]
    page.fill('#code', lab_q['referenceSolution'])
    def slow_judge(route):
        import time as _t
        _t.sleep(0.5)
        route.continue_()
    page.route(LOCAL + '/api/python/judge', slow_judge)
    page.click('#judge')
    page.click('#finish')
    page.wait_for_selector('main .entry')
    assert '10 / 30' in page.inner_text('main')
    page.unroute(LOCAL + '/api/python/judge')
    # P1-04: malformed backup rejected (including duplicate detail ids) + font:2 round-trip + corrupted string ui boot
    go('settings', '#goal')
    page.fill('#goal', '32')
    page.click('#goalForm button')
    dup_id = bank[0]['id']
    for bad_payload in (
        {'pystudy:ui': {'width': {'toString': 0}}},
        {'pystudy:learned': {'1': 'false'}},
        {'pystudy:exam': {'name': 'bad', 'end': 1, 'points': 0, 'ids': [], 'answers': {}, 'drafts': {}}},
        {'pystudy:history': [{'name': 'dup', 'date': 1, 'score': 2, 'total': 4, 'details': [{'id': dup_id, 'ok': True}, {'id': dup_id, 'ok': False}]}]},
    ):
        page.set_input_files('#backup', {'name': 'bad.json', 'mimeType': 'application/json', 'buffer': json.dumps(bad_payload).encode('utf8')})
        page.wait_for_function("document.querySelector('#toast')?.textContent.includes('导入失败')")
    assert page.evaluate("JSON.parse(localStorage['pystudy:dailyGoal'])") == 32
    page.evaluate("localStorage.setItem('unrelated', 'present')")
    with page.expect_download() as download:
        page.click('#exportData')
    backup = download.value.path().read_bytes()
    data = json.loads(backup)
    assert 'unrelated' not in data
    assert data['pystudy:ui']['font'] == 2
    assert data['pystudy:dailyGoal'] == 32 and data['pystudy:history'][0]['score'] == 10
    assert data['pystudy:draft:'+question['id']] == question['referenceSolution']
    page.click('#clearData')
    page.wait_for_function("!localStorage['pystudy:records'] && document.querySelector('#goal')?.value==='20'")
    page.set_input_files('#backup', {'name': 'backup.json', 'mimeType': 'application/json', 'buffer': backup})
    page.wait_for_function("document.querySelector('#goal')?.value==='32'")
    assert page.evaluate("localStorage['unrelated']==='present' && JSON.parse(localStorage['pystudy:history'])[0].score===10 && JSON.parse(localStorage['pystudy:ui']).font===2")
    # Corrupted string root ui still boots cleanly
    page.evaluate("localStorage.setItem('pystudy:ui', '\"bad\"')")
    page.goto(PAGES + 'app/#/')
    page.reload()
    page.wait_for_selector('.hero')
    assert not errors, errors
    print('PASS Pages 子路径、三栏、快捷键、命令面板、双色双宽度、本机探测、自测、判题 AC、AI SSE、笔记图片与预览、TOC、本机同源、断连自评、草稿、265 道理论题及理论交卷 70/70')


if __name__ == '__main__':
    dist = build_pages()
    with TemporaryDirectory(dir=ROOT) as temp, patch.object(runner, 'WORK', Path(temp)):
        root = Path(temp)
        catalog = json.loads((dist / 'data/catalog.json').read_text('utf8'))
        for c in catalog['chapters']:
            for name in c['notes']:
                (root / name).write_text('# 示例\n## 函数\n![[a.png]]', 'utf8')
        (root / 'a.png').write_bytes(base64.b64decode(
            'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII='))
        with serve.server(serve.DEFAULT_NOTES if AUDIT else root) as server, patch.dict(os.environ, TMP=temp, TEMP=temp):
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
