#!/usr/bin/env python3
"""按 docs/SYNC-BASELINE.json 校验工作区文件是否与基线一致。

用途：给没有 .git 的环境（如在线开发空间）做「我是不是真的同步到位了」的自检。
用法（在仓库根目录执行）：

    python3 docs/verify_sync.py

退出码 0 = 全部一致；1 = 有缺失或被改动。
"""
import hashlib
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
MANIFEST = Path(__file__).resolve().parent / "SYNC-BASELINE.json"


def digest(path: Path) -> str:
    """与生成基线时同一规则：先把 CRLF 归一成 LF 再算 sha256。"""
    return hashlib.sha256(path.read_bytes().replace(b"\r\n", b"\n")).hexdigest()


def main() -> int:
    man = json.loads(MANIFEST.read_text(encoding="utf-8"))
    files = man["files"]

    missing, changed = [], []
    for rel, want in files.items():
        p = ROOT / rel
        if not p.exists():
            missing.append(rel)
        elif digest(p) != want:
            changed.append(rel)

    print("基线提交 : %s" % man["baseline_commit"])
    print("应有文件 : %d" % man["file_count"])
    print()

    if not missing and not changed:
        print("✔ 全部一致，与基线完全吻合。")
        return 0

    if missing:
        print("✘ 缺失 %d 个：" % len(missing))
        for f in missing:
            print("   - " + f)
    if changed:
        print("✘ 内容被改动 %d 个：" % len(changed))
        for f in changed:
            print("   ~ " + f)
    print()
    print("若这些改动是本地新做的、且有意为之：改完记得同步回 main 并更新基线。")
    print("若不是你改的：说明有人覆盖过，请按 origin/main 重新取这几个文件。")
    return 1


if __name__ == "__main__":
    sys.exit(main())
