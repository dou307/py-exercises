"""Build and check the static Pages site without reading private exports."""
import json
from pathlib import Path
import re
import shutil
from tempfile import TemporaryDirectory

ROOT = Path(__file__).resolve().parents[1]
PATTERNS = (
    ('Windows 绝对路径', re.compile(r'(?<![a-z0-9])[a-z]:(?:\\|/(?!/))', re.I)),
    ('Unix 用户目录', re.compile(r'/(?:home|Users)/[^/\s"\'<>]+|/root/', re.I)),
    ('邮箱', re.compile(r'[\w.%+-]{1,64}@[\w.-]{1,253}\.[a-z]{2,63}', re.I)),
    ('GitHub 令牌', re.compile(r'(?:gh[pousr]_|github_pat_)[a-z0-9_]{8,}', re.I)),
    ('PTA 令牌', re.compile(
        r'''(?:pta[-_]?(?:session(?:id)?|token|access[-_]?token|auth)|pintia[-_]?(?:token|session))'''
        r'''["']?\s*[:=]\s*["']?[^\s"';,}]+|pta_[a-z0-9_-]{16,}''', re.I)),
)
JSON_STRING = re.compile(r'"(?:[^"\\]|\\.)*"')


def verify_dist_privacy(dist: Path) -> None:
    """Check all text, including vendor assets. Never echo sensitive contents."""
    for path in sorted(dist.rglob('*')):
        if not path.is_file():
            continue
        rel = path.relative_to(dist).as_posix()
        if any(pattern.search(rel) for _, pattern in PATTERNS):
            raise SystemExit('发布文件名含敏感信息（已脱敏）')
        if path.suffix == '.woff2' and path.read_bytes().startswith(b'wOF2'):
            continue
        try:
            text = path.read_text('utf-8-sig')
        except UnicodeDecodeError:
            raise SystemExit(f'{rel} 无法按 UTF-8 检查，停止发布') from None
        for number, line in enumerate(text.splitlines(), 1):
            if path.suffix.lower() == '.json':
                # Decode JSON escapes so `x:\n` in a Python snippet isn't a drive.
                line = JSON_STRING.sub(lambda m: '"' + json.loads(m[0]) + '"', line)
            for label, pattern in PATTERNS:
                if pattern.search(line):
                    raise SystemExit(f'{rel}:{number} 检测到{label}（内容已脱敏），停止发布')


def build_pages():
    out = ROOT / 'dist'
    if out.resolve() != out or out.is_symlink():
        raise SystemExit('拒绝覆盖重定向的发布目录')
    with TemporaryDirectory(dir=ROOT) as temp:
        stage = Path(temp) / 'dist'
        (stage / 'app').mkdir(parents=True)
        app = ROOT / 'app'
        for file in app.rglob('*'):
            rel = file.relative_to(app)
            if rel.parts[0] == 'vendor' or file.name == 'offline.js':
                continue
            if file.is_file() and file.suffix in {'.html', '.css', '.js'}:
                if not file.resolve().is_relative_to(app):
                    raise SystemExit('拒绝复制站点目录外的资源')
                target = stage / 'app' / rel
                target.parent.mkdir(parents=True, exist_ok=True)
                shutil.copyfile(file, target)
        shutil.copytree(ROOT / 'app/vendor/katex', stage / 'app/vendor/katex')
        (stage / 'data').mkdir()
        for name in ('questions.json', 'catalog.json'):
            shutil.copyfile(ROOT / 'data' / name, stage / 'data' / name)
        (stage / 'index.html').write_text(
            '<!doctype html><html lang="zh-CN"><meta charset="utf-8">'
            '<meta http-equiv="refresh" content="0;url=app/">'
            '<title>Python 练习站</title><a href="app/">进入 Python 练习站</a></html>',
            encoding='utf8')
        (stage / '.nojekyll').touch()
        verify_dist_privacy(stage)
        if out.exists():
            shutil.rmtree(out)
        stage.rename(out)
    return out


if __name__ == '__main__':
    result = build_pages()
    print(f'Pages 构建完成，dist 共 {sum(p.is_file() for p in result.rglob("*"))} 个文件，隐私扫描通过。')
