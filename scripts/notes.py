"""Heading parsing and file search adapted from the adjacent CN exercise site."""
from __future__ import annotations
from pathlib import Path
import re
HEADING_RE = re.compile(r"^(#{1,6})\s+(.+?)\s*#*\s*$")
FENCE_RE = re.compile(r"^\s*(?:```|~~~)")
def heading_slug(title: str) -> str:
    """生成与 Markdown / Obsidian 锚点一致的小节 slug。"""
    cleaned = re.sub(r"`([^`]+)`", r"\1", title)
    cleaned = re.sub(r"\[([^\]]+)\]\([^)]*\)", r"\1", cleaned)
    cleaned = re.sub(r"[*_~]", "", cleaned)
    cleaned = cleaned.strip().lower()
    cleaned = re.sub(r"[^\w\u4e00-\u9fff\s-]", "", cleaned)
    cleaned = re.sub(r"\s+", "-", cleaned)
    cleaned = re.sub(r"-{2,}", "-", cleaned).strip("-")
    return cleaned or "section"


def parse_headings(content: str) -> list[dict]:
    """解析 Markdown 中的标题列表（忽略围栏代码块内的 # 注释）。"""
    headings: list[dict] = []
    slug_counts: dict[str, int] = {}
    in_fence = False
    for idx, raw_line in enumerate(content.splitlines(), start=1):
        if FENCE_RE.match(raw_line):
            in_fence = not in_fence
            continue
        if in_fence:
            continue
        match = HEADING_RE.match(raw_line)
        if not match:
            continue
        level = len(match.group(1))
        title = match.group(2).strip()
        base = heading_slug(title)
        seen = slug_counts.get(base, 0)
        slug_counts[base] = seen + 1
        slug = base if seen == 0 else f"{base}-{seen}"
        headings.append(
            {
                "level": level,
                "title": title,
                "slug": slug,
                "line": idx,
            }
        )
    return headings


def extract_section(
    content: str,
    *,
    line: int | None = None,
    title: str | None = None,
    max_chars: int = 8000,
) -> dict | None:
    """按标题名或行号提取 Markdown 中的单个小节内容。"""
    lines = content.splitlines()
    headings = parse_headings(content)
    target_idx: int | None = None

    if title:
        norm_target = title.strip().lower()
        target_slug = heading_slug(title)
        for i, h in enumerate(headings):
            if h["title"].strip().lower() == norm_target or h["slug"] == target_slug:
                target_idx = i
                break
        if target_idx is None:
            for i, h in enumerate(headings):
                if norm_target in h["title"].strip().lower():
                    target_idx = i
                    break

    if target_idx is None and line is not None and line > 0:
        best_i: int | None = None
        best_dist = 10**9
        for i, h in enumerate(headings):
            dist = abs(h["line"] - line)
            if dist < best_dist:
                best_dist = dist
                best_i = i
        if best_i is not None and best_dist <= 25:
            target_idx = best_i

    if target_idx is not None:
        h = headings[target_idx]
        start_line = h["line"] - 1
        end_line = len(lines)
        for next_h in headings[target_idx + 1 :]:
            if next_h["level"] <= h["level"]:
                end_line = next_h["line"] - 1
                break
        snippet = "\n".join(lines[start_line:end_line]).strip()
        truncated = len(snippet) > max_chars
        if truncated:
            snippet = snippet[:max_chars].rstrip() + "\n..."
        return {
            "title": h["title"],
            "slug": h["slug"],
            "line": h["line"],
            "level": h["level"],
            "markdown": snippet,
            "truncated": truncated,
        }

    if line is not None and 1 <= line <= len(lines):
        start_line = max(0, line - 1)
        end_line = min(len(lines), start_line + 80)
        snippet = "\n".join(lines[start_line:end_line]).strip()
        truncated = len(snippet) > max_chars
        if truncated:
            snippet = snippet[:max_chars].rstrip() + "\n..."
        return {
            "title": title or f"第 {line} 行",
            "slug": heading_slug(title or f"line-{line}"),
            "line": line,
            "level": 2,
            "markdown": snippet,
            "truncated": truncated,
        }

    return None

def _iter_safe_markdown_files(notes_dir: Path) -> list[tuple[str, Path]]:
    """统一安全枚举笔记目录直接子级 Markdown 文件，过滤符号链接逃逸与非文件项。"""
    safe: list[tuple[str, Path]] = []
    try:
        entries = sorted(notes_dir.iterdir(), key=lambda p: p.name)
    except OSError:
        return safe
    for entry in entries:
        if not entry.name.lower().endswith(".md"):
            continue
        resolved = _safe_resolve_under(notes_dir, entry.name)
        if resolved and resolved.suffix.lower()=='.md' and resolved.is_file():
            safe.append((entry.name, resolved))
    return safe


def _markdown_plain_snippet(line: str) -> str:
    text = re.sub(r"!\[\[[^\]]+\]\]", "[图]", line)
    text = re.sub(r"\[([^\]]+)\]\([^)]*\)", r"\1", text)
    text = re.sub(r"[#*_`>~]", "", text)
    text = re.sub(r"</?u>", "", text)
    return re.sub(r"\s+", " ", text).strip()


def search_notes(notes_dir: Path, query: str, limit: int = 30) -> list[dict]:
    """在本地 Markdown 笔记中执行多关键词 AND 检索。"""
    terms = [t.lower() for t in query.strip().split() if t.strip()]
    if not terms:
        return []

    hits: list[dict] = []
    for display_name, path in _iter_safe_markdown_files(notes_dir):
        try:
            content = path.read_text(encoding="utf-8")
        except (OSError,UnicodeError):
            continue
        lines = content.splitlines()
        in_fence = False
        stem = Path(display_name).stem
        current_heading = stem
        current_slug = heading_slug(stem)
        current_heading_line = 1
        slug_counts: dict[str, int] = {}

        sections: list[dict] = [
            {
                "heading": current_heading,
                "slug": current_slug,
                "heading_line": 1,
                "lines": [],
            }
        ]

        for line_no, raw_line in enumerate(lines, start=1):
            if FENCE_RE.match(raw_line):
                in_fence = not in_fence
                continue
            if not in_fence:
                m = HEADING_RE.match(raw_line)
                if m:
                    h_title = m.group(2).strip()
                    base = heading_slug(h_title)
                    seen = slug_counts.get(base, 0)
                    slug_counts[base] = seen + 1
                    h_slug = base if seen == 0 else f"{base}-{seen}"
                    current_heading = h_title
                    current_slug = h_slug
                    current_heading_line = line_no
                    sections.append(
                        {
                            "heading": current_heading,
                            "slug": current_slug,
                            "heading_line": current_heading_line,
                            "lines": [],
                        }
                    )
                    continue
            sections[-1]["lines"].append((line_no, raw_line))

        for sec in sections:
            heading_lower = sec["heading"].lower()
            file_lower = display_name.lower()
            body_text = "\n".join(text for _, text in sec["lines"])
            haystack = f"{file_lower}\n{heading_lower}\n{body_text.lower()}"
            if not all(term in haystack for term in terms):
                continue

            score = 0
            for term in terms:
                if term in heading_lower:
                    score += 30
                elif term in file_lower:
                    score += 12
                score += min(10, body_text.lower().count(term) * 3)

            matched_line = sec["heading_line"]
            snippet = ""
            for line_no, raw_line in sec["lines"]:
                low = raw_line.lower()
                if any(term in low for term in terms):
                    plain = _markdown_plain_snippet(raw_line)
                    if plain:
                        matched_line = line_no
                        snippet = plain[:180]
                        break
            if not snippet:
                for line_no, raw_line in sec["lines"]:
                    plain = _markdown_plain_snippet(raw_line)
                    if plain:
                        snippet = plain[:180]
                        break

            hits.append(
                {
                    "file": display_name,
                    "heading": sec["heading"],
                    "slug": sec["slug"],
                    "line": matched_line,
                    "headingLine": sec["heading_line"],
                    "snippet": snippet,
                    "score": score,
                }
            )

    hits.sort(key=lambda item: (-item["score"], item["file"], item["line"]))
    return hits[: max(1, min(limit, 80))]




def _safe_resolve_under(base, rel_path):
    if not rel_path or any(c in rel_path for c in '\x00:\\'):
        return None
    parts = rel_path.split('/')
    if any(not part or part.startswith('.') or part.rstrip(' .')!=part for part in parts):
        return None
    try:
        root = base.resolve(strict=True)
        file = root.joinpath(*parts).resolve(strict=True)
        if file.is_relative_to(root) and file.is_file():
            return file
    except (OSError, ValueError, RuntimeError):
        pass
    return None
