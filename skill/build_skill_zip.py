#!/usr/bin/env python3
"""把 skill/cat-on-duty 打成可上架 WorkBuddy 技能市场的 zip。

设计约束（都踩过）：
- 根层必须是 cat-on-duty/ 目录，不能把 SKILL.md 裸放在 zip 根
- 不能带 __MACOSX / .DS_Store / _icon.png（市场不接受随包图标，图标走 iconUrl）
- 必须注入 payload/（Windows 安装包），让技能自包含；否则国内用户从 raw.githubusercontent 拉 4.5MB 大概率超时
- 脚本一律 LF，防 macOS 上 bad interpreter

用法：
    python skill/build_skill_zip.py
    python skill/build_skill_zip.py --no-payload    # 打瘦包（依赖在线下载）
"""

from __future__ import annotations

import argparse
import re
import shutil
import sys
import tempfile
import zipfile
from pathlib import Path

SKILL_NAME = "cat-on-duty"
SKILL_DIR = Path(__file__).resolve().parent / SKILL_NAME
OUT_ZIP = Path(__file__).resolve().parent / f"{SKILL_NAME}.zip"
PAYLOAD_SRC = (
    Path(__file__).resolve().parent.parent
    / "windows"
    / "release"
    / "CatOnDuty-v5.2.2-win-x64.zip"
)

REQUIRED_FIELDS = (
    "name",
    "display_name",
    "display_name_en",
    "description",
    "description_zh",
    "description_en",
    "version",
    "author",
)

EXCLUDE_NAMES = {".DS_Store", "_icon.png", "Thumbs.db", "desktop.ini"}
EXCLUDE_DIRS = {"__MACOSX", "__pycache__", ".git"}


def fail(msg: str) -> int:
    print("ERROR: " + msg, file=sys.stderr)
    return 1


def check_frontmatter() -> list[str]:
    """校验 SKILL.md 的 YAML 头必填项。市场侧缺一项就拒，本地先拦。"""
    text = (SKILL_DIR / "SKILL.md").read_text(encoding="utf-8")
    m = re.match(r"^---\r?\n(.*?)\r?\n---\r?\n", text, re.S)
    if not m:
        return ["SKILL.md 缺少 --- 包裹的 frontmatter"]

    head = m.group(1)
    problems = []
    for f in REQUIRED_FIELDS:
        if not re.search(rf"^{re.escape(f)}\s*:\s*\S", head, re.M):
            problems.append(f"frontmatter 缺必填字段：{f}")

    # YAML 冒号炸弹：未加引号的值里出现 ": " 会被解析器截断
    for line in head.splitlines():
        if not line.strip() or line.lstrip().startswith("#"):
            continue
        if line.startswith((" ", "\t", "-")):
            continue
        _, _, val = line.partition(":")
        v = val.strip()
        if v and ": " in v and not (v.startswith('"') or v.startswith("'")):
            problems.append(f"YAML 风险（值内含「: 」且未加引号）：{line[:60]}")
    return problems


def iter_files(root: Path):
    for p in sorted(root.rglob("*")):
        rel = p.relative_to(root)
        if any(part in EXCLUDE_DIRS for part in rel.parts):
            continue
        if p.name in EXCLUDE_NAMES:
            continue
        if p.is_file():
            yield p, rel


def main() -> int:
    ap = argparse.ArgumentParser(description="打包 Cat on Duty 技能")
    ap.add_argument("--no-payload", action="store_true", help="不注入 Windows 安装包")
    ap.add_argument("--out", help="输出路径")
    a = ap.parse_args()

    out = Path(a.out).resolve() if a.out else OUT_ZIP

    problems = check_frontmatter()
    if problems:
        for p in problems:
            print("  ✗ " + p, file=sys.stderr)
        return fail("frontmatter 校验未通过")

    if not a.no_payload and not PAYLOAD_SRC.is_file():
        return fail(f"找不到安装包：{PAYLOAD_SRC}")

    with tempfile.TemporaryDirectory(prefix="cofd-skill-") as tmp:
        stage = Path(tmp) / SKILL_NAME
        stage.mkdir(parents=True)

        count = 0
        for src, rel in iter_files(SKILL_DIR):
            dst = stage / rel
            dst.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(src, dst)
            count += 1

        if not a.no_payload:
            payload_dir = stage / "payload"
            payload_dir.mkdir()
            shutil.copy2(PAYLOAD_SRC, payload_dir / PAYLOAD_SRC.name)
            print(f"  注入安装包 {PAYLOAD_SRC.name} "
                  f"({PAYLOAD_SRC.stat().st_size:,} 字节)")

        out.parent.mkdir(parents=True, exist_ok=True)
        with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED, compresslevel=9) as z:
            for src, rel in iter_files(stage):
                z.write(src, f"{SKILL_NAME}/{rel.as_posix()}")

    with zipfile.ZipFile(out) as z:
        names = z.namelist()
    bad = [n for n in names if "__MACOSX" in n or n.endswith("_icon.png")]
    print(f"✔ {out}")
    print(f"  文件数 {len(names)}，大小 {out.stat().st_size:,} 字节，源文件 {count} 个")
    print(f"  含 SKILL.md: {'cat-on-duty/SKILL.md' in names}")
    print(f"  含 payload : {any(n.startswith('cat-on-duty/payload/') for n in names)}")
    if bad:
        return fail(f"包含市场不允许的文件：{bad}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
