"""List or restore questions excluded from the current question bank."""
import argparse
import json
from pathlib import Path
import subprocess
import sys


ROOT = Path(__file__).resolve().parents[2]
ARCHIVE = Path(__file__).with_name('excluded_questions.json')
TARGET = ROOT / 'scripts' / 'cc98_bank.json'


def read_archive():
    archive = json.loads(ARCHIVE.read_text(encoding='utf8'))
    if archive.get('targetFile') != 'scripts/cc98_bank.json':
        raise SystemExit('归档目标文件不是 scripts/cc98_bank.json')
    if archive.get('section') != 'theory':
        raise SystemExit('归档数组不是 theory')
    return archive


def list_questions(archive):
    for item in archive['items']:
        question = item['question']
        print(
            f"{item['id']}\t{question['title']}\t"
            f"原索引 {item['theoryIndex']}\t前驱 {item['afterId'] or '（开头）'}\t"
            f"下线 {item['excludedAt']}\t{item['rule']}"
        )


def write_json(path, value):
    path.write_text(json.dumps(value, ensure_ascii=False, indent=2) + '\n', encoding='utf8')


def restore_questions(archive, requested):
    bank = json.loads(TARGET.read_text(encoding='utf8'))
    theory = bank['theory']
    existing = {item['id'] for item in theory}
    selected = archive['items'] if requested == 'all' else [
        item for item in archive['items'] if item['id'] == requested
    ]
    if not selected:
        raise SystemExit(f'未找到归档题目 {requested}')
    restored = []
    skipped = []
    for item in sorted(selected, key=lambda value: value['theoryIndex']):
        qid = item['id']
        if qid in existing:
            skipped.append(qid)
            continue
        after_id = item['afterId']
        if after_id is None:
            insert_at = 0
        else:
            positions = [index for index, question in enumerate(theory) if question['id'] == after_id]
            if not positions:
                raise SystemExit(f'{qid} 的前驱 {after_id} 不在当前 theory 中，拒绝恢复')
            insert_at = positions[0] + 1
        theory.insert(insert_at, item['question'])
        existing.add(qid)
        restored.append(qid)
    if restored:
        write_json(TARGET, bank)
    for qid in restored:
        print(f'已恢复 {qid}')
    for qid in skipped:
        print(f'已存在，跳过 {qid}')
    print('提示：若恢复后总题数变为 501，需同步更新 scripts/build_dataset.py 与 tests/test_site.py 的数量断言。')
    return restored


def rebuild():
    for script in ('scripts/build_dataset.py', 'scripts/build_pages.py'):
        subprocess.run([sys.executable, '-X', 'utf8', script], cwd=ROOT, check=True)
    data = ROOT / 'data' / 'questions.json'
    if data.is_file() and len(json.loads(data.read_text(encoding='utf8'))) == 501:
        print('当前生成题库已恢复为 501 题，请同步更新 scripts/build_dataset.py 与 tests/test_site.py 的数量断言。')


def main():
    parser = argparse.ArgumentParser(description='列出或恢复超纲题归档')
    group = parser.add_mutually_exclusive_group(required=True)
    group.add_argument('--list', action='store_true', help='只读列出已归档题目')
    group.add_argument('--restore', metavar='ID_OR_ALL', help='恢复指定题目或全部题目')
    parser.add_argument('--rebuild', action='store_true', help='恢复后重建题库和 Pages')
    args = parser.parse_args()
    archive = read_archive()
    if args.list:
        list_questions(archive)
        return
    restore_questions(archive, args.restore)
    if args.rebuild:
        rebuild()


if __name__ == '__main__':
    main()
