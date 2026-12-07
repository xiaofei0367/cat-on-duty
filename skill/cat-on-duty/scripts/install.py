#!/usr/bin/env python3
"""Cat on Duty 安装器（Windows）。

用法:
    python install.py --zip <发布包.zip>
    python install.py --dir <已解压目录>
    python install.py --zip <zip> --autostart
    python install.py --uninstall [--purge]

安装位置固定 %LOCALAPPDATA%\\CatOnDuty\\，不写注册表以外的系统位置。
"""

from __future__ import annotations

import argparse
import os
import shutil
import subprocess
import sys
import tempfile
import zipfile
from pathlib import Path

APP = "CatOnDuty"
INSTALL_DIR = Path(os.environ.get("LOCALAPPDATA", Path.home() / "AppData" / "Local")) / APP
EXE = INSTALL_DIR / "CatOnDuty.exe"
CONFIG_DIR = Path(os.environ.get("APPDATA", Path.home() / "AppData" / "Roaming")) / APP
SHORTCUT_NAME = "Cat on Duty.url"
RUN_KEY = r"Software\Microsoft\Windows\CurrentVersion\Run"

# --- 发布包获取 ---
REPO = "xiaofei0367/cat-on-duty"
BRANCH = "main"
PAYLOAD_NAME = "CatOnDuty-v5.3.5-win-x64.zip"
PAYLOAD_REL = "windows/release/" + PAYLOAD_NAME
MIN_PAYLOAD_BYTES = 1_000_000

# 技能包内置副本优先，其次 GitHub Release 直链，再兜底 jsDelivr CDN 与 GitHub 原始地址
SOURCES = (
    "https://github.com/xiaofei0367/cat-on-duty/releases/download/v5.3.5/CatOnDuty-v5.3.5-win-x64.zip",
    "https://cdn.jsdelivr.net/gh/{repo}@{branch}/{rel}",
    "https://raw.githubusercontent.com/{repo}/{branch}/{rel}",
)


def log(msg: str) -> None:
    print(msg, flush=True)


def fail(msg: str) -> int:
    print("ERROR: " + msg, file=sys.stderr, flush=True)
    return 1


def desktop_dir() -> Path:
    """读注册表拿真实桌面路径（可能被 OneDrive 重定向）。"""
    try:
        import winreg

        with winreg.OpenKey(
            winreg.HKEY_CURRENT_USER,
            r"Software\Microsoft\Windows\CurrentVersion\Explorer\Shell Folders",
        ) as k:
            p = winreg.QueryValueEx(k, "Desktop")[0]
            if os.path.isdir(p):
                return Path(p)
    except Exception:
        pass
    return Path.home() / "Desktop"


def bundled_payload() -> Path | None:
    """技能包内置的安装包（内置负载目录，随技能一起分发）。"""
    skill_root = Path(__file__).resolve().parent.parent
    for cand in (
        skill_root / "payload" / PAYLOAD_NAME,
        skill_root / "payload" / "CatOnDuty-win-x64.zip",
    ):
        if cand.is_file():
            return cand
    return None


def download_payload(dest: Path, url_override: str | None = None) -> Path:
    """从公开源拉安装包。全部失败就抛异常，绝不静默降级到「装作装好了」。"""
    import urllib.request

    urls = (
        [url_override]
        if url_override
        else [tpl.format(repo=REPO, branch=BRANCH, rel=PAYLOAD_REL) for tpl in SOURCES]
    )
    last = None
    for u in urls:
        log("下载 %s" % u)
        try:
            req = urllib.request.Request(u, headers={"User-Agent": "cat-on-duty-installer"})
            with urllib.request.urlopen(req, timeout=60) as r, open(dest, "wb") as f:
                shutil.copyfileobj(r, f)
            size = dest.stat().st_size
            if size < MIN_PAYLOAD_BYTES:
                raise IOError("只拿到 %d 字节，疑似被代理拦截" % size)
            log("✔ 下载完成，%d 字节" % size)
            return dest
        except Exception as e:
            last = e
            log("  ✗ 失败：%s" % e)
            dest.unlink(missing_ok=True)
    raise RuntimeError("所有下载源均失败，最后错误：%s" % last)


def locate_payload(root: Path) -> Path:
    """在解压根里找到含 CatOnDuty.exe 的那一层（防 zip 多套一层目录）。"""
    if (root / "CatOnDuty.exe").exists():
        return root
    for child in sorted(root.iterdir()):
        if child.is_dir() and (child / "CatOnDuty.exe").exists():
            return child
    raise FileNotFoundError("在 %s 下没找到 CatOnDuty.exe" % root)


def verify(payload: Path) -> list[str]:
    problems = []
    exe = payload / "CatOnDuty.exe"
    if not exe.exists():
        problems.append("缺 CatOnDuty.exe")
    elif exe.stat().st_size < 100 * 1024:
        problems.append("CatOnDuty.exe 只有 %d 字节，疑似未嵌图标或被截断" % exe.stat().st_size)

    index = payload / "dist" / "index.html"
    if not index.exists():
        problems.append("缺 dist/index.html（前端未打包）")

    sprites = list((payload / "dist" / "sprites").glob("*.png"))
    if len(sprites) < 11:
        problems.append("dist/sprites 下只有 %d 张 png，应为 11 张" % len(sprites))

    if not (payload / "WebView2Loader.dll").exists() and not (
        payload / "runtimes" / "win-x64" / "native" / "WebView2Loader.dll"
    ).exists():
        problems.append("缺 WebView2Loader.dll（单文件发布的典型症状）")

    return problems


def _has_dotnet_desktop(major: int) -> bool:
    """framework-dependent 发布要求本机有 .NET Desktop Runtime。"""
    for env in ("ProgramFiles", "ProgramFiles(x86)"):
        base = os.environ.get(env)
        if not base:
            continue
        d = Path(base) / "dotnet" / "shared" / "Microsoft.WindowsDesktop.App"
        if not d.is_dir():
            continue
        for v in d.iterdir():
            try:
                if int(str(v.name).split(".")[0]) >= major:
                    return True
            except (ValueError, IndexError):
                continue
    return False


def _webview2_version() -> str | None:
    import winreg

    guid = "{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}"
    paths = (
        "SOFTWARE\\WOW6432Node\\Microsoft\\EdgeUpdate\\Clients\\" + guid,
        "SOFTWARE\\Microsoft\\EdgeUpdate\\Clients\\" + guid,
    )
    for p in paths:
        for hive in (winreg.HKEY_LOCAL_MACHINE, winreg.HKEY_CURRENT_USER):
            try:
                with winreg.OpenKey(hive, p) as k:
                    return winreg.QueryValueEx(k, "pv")[0]
            except OSError:
                continue
    return None


def preflight() -> list[str]:
    """装前硬检查：这两个缺任一，装完双击就是闪退或白屏，不如当场说清楚。"""
    problems = []
    if not _has_dotnet_desktop(8):
        problems.append(
            "缺 .NET 8 Desktop Runtime。到 https://dotnet.microsoft.com/download/dotnet/8.0 "
            "下载「.NET Desktop Runtime 8.x」x64 安装后重跑；本程序是 framework-dependent 发布，不自带运行时"
        )
    if _webview2_version() is None:
        problems.append(
            "缺 Microsoft Edge WebView2 Runtime。Win11 自带、Win10 常缺；"
            "到 https://developer.microsoft.com/microsoft-edge/webview2/ 下载 Evergreen Bootstrapper"
        )
    return problems


def install_from(src: Path, autostart: bool, no_shortcut: bool, skip_preflight: bool = False) -> int:
    tmp = None
    try:
        if src.is_file() and src.suffix.lower() == ".zip":
            tmp = tempfile.mkdtemp(prefix="catonduty-")
            log("解压 %s ..." % src)
            with zipfile.ZipFile(src) as z:
                z.extractall(tmp)
            payload = locate_payload(Path(tmp))
        elif src.is_dir():
            payload = locate_payload(src)
        else:
            return fail("--zip/--dir 需要 .zip 文件或目录：%s" % src)

        problems = verify(payload)
        if problems:
            for p in problems:
                log("  ✗ " + p)
            return fail("发布包不完整，已中止（未改动现有安装）")

        if not skip_preflight:
            missing = preflight()
            if missing:
                for p in missing:
                    log("  ✗ " + p)
                log("  确认真机已具备但检测误判时，可加 --skip-preflight 跳过本检查")
                return fail("前置依赖未满足，已中止（未改动现有安装）")
            log("✔ .NET 8 Desktop Runtime 与 WebView2 已就绪")

        # 先杀进程，否则文件被占用
        subprocess.run(["taskkill", "/F", "/IM", "CatOnDuty.exe"],
                       capture_output=True, shell=False)

        if INSTALL_DIR.exists():
            log("清理旧安装 %s ..." % INSTALL_DIR)
            shutil.rmtree(INSTALL_DIR, ignore_errors=True)
        INSTALL_DIR.parent.mkdir(parents=True, exist_ok=True)
        shutil.copytree(payload, INSTALL_DIR)
        log("✔ 已安装到 %s" % INSTALL_DIR)

        if not no_shortcut:
            try:
                p = make_shortcut()
                log("✔ 桌面入口 %s" % p)
            except Exception as e:  # 快捷方式失败不应阻断安装
                log("! 桌面入口创建失败（程序仍可用）：%s" % e)

        if autostart:
            set_autostart(True)
            log("✔ 已写入开机自启 HKCU\\%s\\%s" % (RUN_KEY, APP))

        log("")
        return run_selftest()
    finally:
        if tmp:
            shutil.rmtree(tmp, ignore_errors=True)


def make_shortcut() -> Path:
    """.url 纯文本快捷方式，绕开 WScript.Shell 的 COM。

    强制先删后建：资源管理器缓存的是「快捷方式路径 + 时间戳」，
    原地覆盖不会刷新图标。
    """
    d = desktop_dir()
    if not d.is_dir():
        raise FileNotFoundError("桌面目录不存在：%s" % d)

    ico = INSTALL_DIR / "dist" / "icons" / "cat-on-duty.ico"
    icon = str(ico) if ico.exists() else str(EXE)
    lines = [
        "[InternetShortcut]",
        "URL=file:///" + str(EXE).replace("\\", "/"),
        "IconFile=" + icon,
        "IconIndex=0",
    ]
    p = d / SHORTCUT_NAME
    if p.exists():
        p.unlink()
    with open(p, "w", encoding="mbcs", newline="\r\n") as f:
        f.write("\n".join(lines) + "\n")
    return p


def set_autostart(on: bool) -> None:
    import winreg

    with winreg.OpenKey(winreg.HKEY_CURRENT_USER, RUN_KEY, 0, winreg.KEY_SET_VALUE) as k:
        if on:
            winreg.SetValueEx(k, APP, 0, winreg.REG_SZ, '"%s"' % EXE)
        else:
            try:
                winreg.DeleteValue(k, APP)
            except FileNotFoundError:
                pass


def run_selftest() -> int:
    if not EXE.exists():
        return fail("安装后仍找不到 %s" % EXE)
    log("跑一轮信号自检 ...")
    try:
        r = subprocess.run([str(EXE), "--selftest"], capture_output=True,
                           text=True, encoding="utf-8", errors="replace", timeout=60)
    except subprocess.TimeoutExpired:
        return fail("--selftest 超过 60 秒未返回，进程可能卡住")
    out = (r.stdout or "").strip()
    log(out or "(无输出)")
    if r.returncode != 0:
        return fail("--selftest 退出码 %d，见 %%LOCALAPPDATA%%\\CatOnDuty\\crash.log" % r.returncode)
    for key in ("processCount", "tailType", "tokenDelta"):
        if key not in out:
            return fail("自检输出缺字段 %s，信号链路可能没接上" % key)
    log("")
    log("安装完成。双击桌面「Cat on Duty」启动；右键挂件可切玩具/倍率/主题。")
    return 0


def uninstall(purge: bool) -> int:
    subprocess.run(["taskkill", "/F", "/IM", "CatOnDuty.exe"], capture_output=True)
    p = desktop_dir() / SHORTCUT_NAME
    if p.exists():
        p.unlink()
        log("✔ 已删桌面入口")
    try:
        set_autostart(False)
        log("✔ 已清开机自启")
    except Exception:
        pass
    if INSTALL_DIR.exists():
        shutil.rmtree(INSTALL_DIR, ignore_errors=True)
        log("✔ 已删 %s" % INSTALL_DIR)
    if purge and CONFIG_DIR.exists():
        shutil.rmtree(CONFIG_DIR, ignore_errors=True)
        log("✔ 已删配置 %s" % CONFIG_DIR)
    return 0


def main() -> int:
    if os.name != "nt":
        return fail("本脚本只支持 Windows")

    ap = argparse.ArgumentParser(description="Cat on Duty 安装器")
    ap.add_argument("--zip", help="发布包 zip 路径（不传则用技能包内置副本，再不行自动下载）")
    ap.add_argument("--dir", help="已解压的目录")
    ap.add_argument("--source-url", help="自定义下载地址，覆盖内置源列表")
    ap.add_argument("--autostart", action="store_true", help="写入开机自启")
    ap.add_argument("--no-shortcut", action="store_true", help="不建桌面入口")
    ap.add_argument("--uninstall", action="store_true", help="卸载")
    ap.add_argument("--purge", action="store_true", help="卸载时连配置一起删")
    ap.add_argument("--skip-preflight", action="store_true",
                    help="跳过 .NET 8 / WebView2 前置检查（确认已装但检测误判时用）")
    a = ap.parse_args()

    if a.uninstall:
        return uninstall(a.purge)

    src = a.zip or a.dir
    dl_tmp = None
    try:
        if src:
            sp = Path(src).expanduser()
            if not sp.exists():
                return fail("路径不存在：%s" % sp)
        else:
            sp = bundled_payload()
            if sp is not None:
                log("使用技能包内置安装包 %s" % sp)
            else:
                dl_tmp = Path(tempfile.mkdtemp(prefix="catonduty-dl-"))
                sp = download_payload(dl_tmp / PAYLOAD_NAME, a.source_url)
        return install_from(sp, a.autostart, a.no_shortcut, a.skip_preflight)
    except RuntimeError as e:
        return fail(str(e))
    finally:
        if dl_tmp is not None:
            shutil.rmtree(dl_tmp, ignore_errors=True)


if __name__ == "__main__":
    sys.exit(main())
