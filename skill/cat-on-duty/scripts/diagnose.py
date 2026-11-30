#!/usr/bin/env python3
"""Cat on Duty 诊断器（Windows）。

    python diagnose.py          # 人读报告
    python diagnose.py --json   # 机器可读

只读，不改任何东西。用来判断「猫为什么不动 / 为什么看不见」。
"""

from __future__ import annotations

import argparse
import ctypes
import json
import os
import subprocess
import sys
from ctypes import wintypes
from pathlib import Path

APP = "CatOnDuty"
INSTALL_DIR = Path(os.environ.get("LOCALAPPDATA", Path.home() / "AppData" / "Local")) / APP
EXE = INSTALL_DIR / "CatOnDuty.exe"
ROAMING = Path(os.environ.get("APPDATA", Path.home() / "AppData" / "Roaming")) / APP
TAIL_BYTES = 65536


# ---------- 进程与窗口 ----------

def pids_of(name: str) -> list[int]:
    out = subprocess.run(["tasklist", "/FI", "IMAGENAME eq %s.exe" % name,
                          "/FO", "CSV", "/NH"],
                         capture_output=True, encoding="gbk", errors="ignore").stdout or ""
    pids = []
    for line in out.splitlines():
        parts = line.split(",")
        if len(parts) > 1 and name.lower() in parts[0].lower():
            try:
                pids.append(int(parts[1].strip('"')))
            except ValueError:
                pass
    return pids


def windows_of(pids: set[int]) -> list[dict]:
    u = ctypes.windll.user32
    u.SetProcessDPIAware()
    found: list[dict] = []
    WNDENUMPROC = ctypes.WINFUNCTYPE(wintypes.BOOL, wintypes.HWND, wintypes.LPARAM)

    def cb(hwnd, _):
        pid = wintypes.DWORD()
        u.GetWindowThreadProcessId(hwnd, ctypes.byref(pid))
        if pid.value in pids:
            r = wintypes.RECT()
            u.GetWindowRect(hwnd, ctypes.byref(r))
            cls = ctypes.create_unicode_buffer(256)
            u.GetClassNameW(hwnd, cls, 256)
            found.append({
                "hwnd": hex(hwnd),
                "class": cls.value,
                "rect": [r.left, r.top, r.right, r.bottom],
                "width": r.right - r.left,
                "height": r.bottom - r.top,
                "visible": bool(u.IsWindowVisible(hwnd)),
            })
        return True

    u.EnumWindows(WNDENUMPROC(cb), 0)
    return found


# ---------- 会话日志 ----------

def probe_jsonl() -> dict:
    """复刻外壳 SignalMonitor 的判态：尾部 64KB、倒序、取最后一条可解析记录。"""
    root = Path(os.environ["USERPROFILE"]) / ".workbuddy" / "projects"
    result = {"root": str(root), "exists": root.is_dir(), "fileCount": 0,
              "latest": None, "tailType": "none", "validLines": 0, "reason": None}
    if not root.is_dir():
        result["reason"] = "projects 目录不存在，Agent 可能从未在本机跑过"
        return result

    files = list(root.glob("*/*.jsonl"))
    result["fileCount"] = len(files)
    if not files:
        result["reason"] = "没有任何 jsonl 会话文件"
        return result

    latest = max(files, key=lambda p: p.stat().st_mtime)
    result["latest"] = str(latest)
    result["sizeBytes"] = latest.stat().st_size
    result["ageSeconds"] = round((__import__("time").time() - latest.stat().st_mtime), 1)

    try:
        size = latest.stat().st_size
        with open(latest, "rb") as f:
            n = min(size, TAIL_BYTES)
            f.seek(size - n)
            tail = f.read()
    except OSError as e:
        result["reason"] = "读日志失败：%s" % e
        return result

    lines = [ln.strip() for ln in tail.split(b"\n") if ln.strip()]
    result["nonEmptyLines"] = len(lines)

    for raw in reversed(lines):
        try:
            obj = json.loads(raw)
        except Exception:
            continue  # 64KB 切口常把首行截断，属正常
        if not isinstance(obj, dict):
            continue
        result["validLines"] += 1
        t = obj.get("type")
        if t in ("function_call", "function_call_result"):
            result["tailType"] = "toolRunning"
            break
        if t == "message":
            result["tailType"] = "justSent" if obj.get("role") == "user" else "msgDone"
            break
    return result


# ---------- 环境 ----------

def webview2_installed() -> dict:
    import winreg

    keys = [
        (winreg.HKEY_LOCAL_MACHINE,
         r"SOFTWARE\WOW6432Node\Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}"),
        (winreg.HKEY_LOCAL_MACHINE,
         r"SOFTWARE\Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}"),
        (winreg.HKEY_CURRENT_USER,
         r"SOFTWARE\Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}"),
    ]
    for hive, path in keys:
        try:
            with winreg.OpenKey(hive, path) as k:
                return {"installed": True, "version": winreg.QueryValueEx(k, "pv")[0]}
        except OSError:
            continue
    return {"installed": False, "version": None}


def file_tail(p: Path, n: int = 12) -> list[str]:
    if not p.exists():
        return []
    try:
        lines = p.read_text(encoding="utf-8", errors="replace").splitlines()
    except OSError:
        return []
    return lines[-n:]


def autostart_entry() -> str | None:
    import winreg

    try:
        with winreg.OpenKey(winreg.HKEY_CURRENT_USER,
                            r"Software\Microsoft\Windows\CurrentVersion\Run") as k:
            return winreg.QueryValueEx(k, APP)[0]
    except OSError:
        return None


def collect() -> dict:
    pids = pids_of(APP)
    win = windows_of(set(pids)) if pids else []
    # 只有宽高都够大的才算挂件主窗，排除 WebView2 的宿主/托盘隐藏窗
    main = [w for w in win if w["width"] > 50 and w["height"] > 30 and w["visible"]]

    report = {
        "platform": sys.platform,
        "installDir": str(INSTALL_DIR),
        "installed": EXE.exists(),
        "exeBytes": EXE.stat().st_size if EXE.exists() else 0,
        "distIndex": (INSTALL_DIR / "dist" / "index.html").exists(),
        "spriteCount": len(list((INSTALL_DIR / "dist" / "sprites").glob("*.png"))),
        "webview2": webview2_installed(),
        "pids": pids,
        "processCount": len(pids),
        "windows": win,
        "mainWindowVisible": bool(main),
        "mainWindowRect": main[0]["rect"] if main else None,
        "autostart": autostart_entry(),
        "jsonl": probe_jsonl(),
        "runtimeLogTail": file_tail(INSTALL_DIR / "runtime.log"),
        "crashLogTail": file_tail(INSTALL_DIR / "crash.log", 20),
        "crashLogAge": None,
    }
    crash = INSTALL_DIR / "crash.log"
    if crash.exists():
        import time
        report["crashLogAge"] = round(time.time() - crash.stat().st_mtime, 1)

    # 结论
    verdicts = []
    if not report["installed"]:
        verdicts.append("未安装：%s 不存在" % EXE)
    else:
        if not report["distIndex"]:
            verdicts.append("dist/index.html 缺失，前端不会被加载")
        if report["spriteCount"] < 11:
            verdicts.append("精灵图只有 %d 张（应 11 张）" % report["spriteCount"])
        if not report["webview2"]["installed"]:
            verdicts.append("未装 WebView2 运行时，窗口会是空白")
        if report["processCount"] == 0:
            verdicts.append("进程没在跑")
        elif not report["mainWindowVisible"]:
            verdicts.append("进程在跑但没有可见主窗（典型症状：透明窗口 + WebView2 子窗不绘制）")
        if report["crashLogAge"] is not None and report["crashLogAge"] < 600:
            verdicts.append("crash.log 在 10 分钟内有更新，刚崩过，看 crashLogTail")
    if not report["jsonl"]["exists"]:
        verdicts.append("读不到会话日志，猫会一直趴睡")
    elif report["jsonl"]["tailType"] == "none":
        verdicts.append("jsonl 尾部没有可识别的记录，判态会落到 fail-closed（偏忙）")

    report["verdicts"] = verdicts
    return report


def render(r: dict) -> None:
    def yn(b):
        return "✔" if b else "✘"

    print("Cat on Duty 诊断")
    print("=" * 52)
    print("%s 安装目录 %s (%d 字节)" % (yn(r["installed"]), r["installDir"], r["exeBytes"]))
    print("%s dist/index.html    %s 精灵图 %d 张" % (yn(r["distIndex"]), yn(r["distIndex"]), r["spriteCount"]))
    wv = r["webview2"]
    print("%s WebView2  %s" % (yn(wv["installed"]), wv["version"] or "未检测到"))
    print("%s 进程 %d 个  %s" % (yn(r["processCount"] > 0), r["processCount"], r["pids"] or ""))
    print("%s 主窗口可见  rect=%s" % (yn(r["mainWindowVisible"]), r["mainWindowRect"]))
    print("  全部窗口：%s" % json.dumps(r["windows"], ensure_ascii=False))
    print("  开机自启：%s" % (r["autostart"] or "未设置"))

    j = r["jsonl"]
    print("-" * 52)
    print("会话日志 %s  文件 %d 个" % (yn(j["exists"]), j["fileCount"]))
    if j["latest"]:
        print("  最新：%s" % j["latest"])
        print("  大小 %s 字节，%.1f 秒前写入" % (j.get("sizeBytes"), j.get("ageSeconds") or -1))
        print("  判态：%s（有效行 %d）" % (j["tailType"], j["validLines"]))
    if j.get("reason"):
        print("  原因：%s" % j["reason"])

    print("-" * 52)
    if r["runtimeLogTail"]:
        print("runtime.log 尾部：")
        for ln in r["runtimeLogTail"]:
            print("  " + ln)
    if r["crashLogTail"]:
        print("crash.log 尾部（%.0f 秒前更新）：" % (r["crashLogAge"] or -1))
        for ln in r["crashLogTail"]:
            print("  " + ln)

    print("=" * 52)
    if r["verdicts"]:
        print("结论：")
        for v in r["verdicts"]:
            print("  ! " + v)
    else:
        print("结论：各项均正常。若猫仍不动，看 jsonl 判态是否符合预期。")


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--json", action="store_true")
    a = ap.parse_args()
    if os.name != "nt":
        print("本脚本只支持 Windows", file=sys.stderr)
        return 1
    r = collect()
    if a.json:
        print(json.dumps(r, ensure_ascii=False, indent=2))
    else:
        render(r)
    return 0


if __name__ == "__main__":
    sys.exit(main())
