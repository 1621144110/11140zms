#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""异世界招募终端 · 一键构建脚本

用法：
  python build.py              # 默认严格校验清单 + 性能/可读性编译优化 + 无损压缩，输出到 dist/
  python build.py --dev        # 开发模式：关闭无损压缩，保留原始注释与缩进
  python build.py --no-strict  # 跳过未登记文件检查
  python build.py -o out_dir   # 指定输出目录

支持两种源码布局（自动识别）：
  1. 仓库根目录直接存放 parts.json / panel-parts.json / panel.html / engine.js
  2. 脚本位于项目根目录，源码位于 src/ 子目录

产物（默认写入 dist/）：
  - dist/异世界招募终端.json    可直接导入 SillyTavern「酒馆助手」脚本库
  - dist/zb-recruit-terminal.js 合并后的单文件脚本（也可手动粘贴进脚本编辑器）
  - dist/panel.html             拼装后的独立面板 HTML（便于浏览器本地预览/排错）
"""

from __future__ import annotations

import argparse
import json
import re
import sys
import subprocess
import uuid
from datetime import datetime, timezone
from pathlib import Path

SCRIPT_NAME = "异世界招募终端"
SCRIPT_ID = str(uuid.uuid5(uuid.NAMESPACE_URL, "1621144110/11140zms/zb-recruit-terminal"))
SCRIPT_INFO = "异世界招募终端（四主题 · 性能与可读性重构版）"

PANEL_SCAN_DIRS = {
    "styles": ("panel/styles", {".css"}),
    "views": ("panel/views", {".html"}),
    "scripts": ("panel/scripts", {".js"}),
}
ENGINE_SCAN_DIRS = ("core", "catalog", "domains", "shell", "engine")

RUNTIME_ZB_TOKENS = {
    "__ZB_FLOAT__",
    "__ZB_BRIDGE__",
    "__ZB_ENGINE_HANDOFF__",
    "__ZB_INSTANCE__",
}

LAZY_VIEW_TEMPLATES = {
    "panel/views/05-gaia.html": "tpl-p-gaia",
}

OVERLAY_SEL_RE = re.compile(r"(sh-bg|dlg-bg|pop|modal|overlay|backdrop|toast)", re.I)

WCAG_THEME_PATCHES = [
    ("ph: '#525b6e',", "ph: '#838da3',"),
    ("ph: '#939d98',", "ph: '#616d68',"),
    ("ok: '#287d5b',", "ok: '#1c6b4c',"),
    ("red: '#c9404b',", "red: '#b5313c',"),
    ("dim: '#8897a3',", "dim: '#98a8b5',"),
    ("ph: '#6e7c87',", "ph: '#8d9ca8',"),
    ("ph: '#ABA38C',", "ph: '#6b6452',"),
    ("'#218871'", "'#156b58'"),
    ("red: '#B4533C',", "red: '#9a3d28',"),
    ("warn: '#9A6B16',", "warn: '#7c530b',"),
]

DECORATIVE_LABEL_PATCHES = [
    ('<div class="ti-hd">VISUAL THEME</div>', '<div class="ti-hd">视觉主题</div>'),
    ('<span>CREDITS</span>', '<span>信用点</span>'),
    ('<span>保证金 · 多空双向 · MARGIN DESK</span>', '<span>保证金 · 多空双向</span>'),
    ('>NEW ORDER<', '>新建委托<'),
    ('>MAX<', '>全仓<'),
    ('<span>000 · UNNAMED</span>', '<span>000 · 未命名星球</span>'),
    ('<label>单体战力 POWER</label>', '<label>单体战力</label>'),
    ('<span class="t">ROSTER 编制单位<b id="rs-count">0</b></span>', '<span class="t">编制单位<b id="rs-count">0</b></span>'),
    ('<span class="t">LEGIONS 军团<b id="lg-count">0</b></span>', '<span class="t">军团<b id="lg-count">0</b></span>'),
]


def read_text(path: Path) -> str:
    return path.read_text(encoding="utf-8-sig").replace("\r\n", "\n").replace("\r", "\n")


def write_text(path: Path, text: str) -> None:
    with path.open("w", encoding="utf-8", newline="\n") as f:
        f.write(text)


def find_src_dir(root: Path) -> Path:
    if (root / "parts.json").is_file() and (root / "panel-parts.json").is_file():
        return root
    src = root / "src"
    if (src / "parts.json").is_file() and (src / "panel-parts.json").is_file():
        return src
    raise FileNotFoundError(
        f"未在 {root} 或 {src} 中找到 parts.json 与 panel-parts.json"
    )


def load_manifest(path: Path) -> dict:
    return json.loads(read_text(path))


def check_panel_manifest(src: Path, manifest: dict, strict: bool) -> None:
    for key, (rel_dir, exts) in PANEL_SCAN_DIRS.items():
        listed = manifest.get(key, [])
        listed_norm = [p.replace("\\", "/") for p in listed]
        for rel in listed_norm:
            if not (src / rel).is_file():
                raise FileNotFoundError(f"panel-parts.json[{key}] 中登记的文件不存在: {rel}")

        if strict:
            scan_root = src / rel_dir
            if scan_root.is_dir():
                actual = sorted(
                    p.relative_to(src).as_posix()
                    for p in scan_root.rglob("*")
                    if p.is_file() and p.suffix.lower() in exts
                )
                extra = [p for p in actual if p not in set(listed_norm)]
                if extra:
                    raise RuntimeError(
                        f"发现未在 panel-parts.json[{key}] 登记的文件:\n  - "
                        + "\n  - ".join(extra)
                        + "\n（如需跳过检查请加 --no-strict）"
                    )


def check_engine_manifest(src: Path, manifest: dict, strict: bool) -> None:
    all_listed: list[str] = []
    for key in ("parts", "engineParts", "tailParts"):
        items = manifest.get(key, [])
        for rel in items:
            norm = rel.replace("\\", "/")
            if not (src / norm).is_file():
                raise FileNotFoundError(f"parts.json[{key}] 中登记的文件不存在: {norm}")
            all_listed.append(norm)

    if strict:
        listed_set = set(all_listed)
        extra: list[str] = []
        for d in ENGINE_SCAN_DIRS:
            scan_root = src / d
            if not scan_root.is_dir():
                continue
            for p in sorted(scan_root.rglob("*.js")):
                rel = p.relative_to(src).as_posix()
                if rel not in listed_set:
                    extra.append(rel)
        if extra:
            raise RuntimeError(
                "发现未在 parts.json 登记的 .js 文件:\n  - "
                + "\n  - ".join(extra)
                + "\n（如需跳过检查请加 --no-strict）"
            )


def join_files(src: Path, rel_paths: list[str], label: str, forbid_end_script: bool = False) -> str:
    chunks: list[str] = []
    for rel in rel_paths:
        norm = rel.replace("\\", "/")
        p = src / norm
        text = read_text(p)
        if forbid_end_script and re.search(r"</script", text, re.IGNORECASE):
            raise ValueError(f"{label} 片段 {rel} 包含非法 </script> 标签，会导致内联脚本截断")
        if label == "views" and norm in LAZY_VIEW_TEMPLATES:
            tid = LAZY_VIEW_TEMPLATES[norm]
            if f'id="{tid}"' not in text:
                text = f'<template id="{tid}">\n{text.rstrip()}\n</template>'
        chunks.append(text.rstrip("\n"))
    return "\n".join(chunks)


def optimize_panel_css(css: str) -> str:
    """构建期可读性与合成层优化：抬升 <=11.5px 微字号、收敛非浮层 backdrop-filter。"""
    css = re.sub(r"font-size\s*:\s*(?:10(?:\.5)?|11)px\b", "font-size:12px", css)
    css = re.sub(r"font-size\s*:\s*11\.5px\b", "font-size:12.5px", css)

    def _strip_bf(m: re.Match[str]) -> str:
        sel, body = m.group(1), m.group(2)
        if OVERLAY_SEL_RE.search(sel):
            return m.group(0)
        body2 = re.sub(r"(?:-webkit-)?backdrop-filter\s*:[^;}\n]+;?", "", body)
        return sel + "{" + body2 + "}"

    css = re.sub(r"([^{}@/][^{}]*)\{([^{}]*backdrop-filter[^{}]*)\}", _strip_bf, css)
    return css


def optimize_themes_js(themes_js: str) -> str:
    """确保 4 套主题在 panel / panel2 背景上全部达到 WCAG AA (>=4.5:1) 对比度。"""
    for old, new in WCAG_THEME_PATCHES:
        themes_js = themes_js.replace(old, new)
    return themes_js


def optimize_panel_views(html: str) -> str:
    """清理纯装饰全大写英文头，统一中文直读标签。"""
    for old, new in DECORATIVE_LABEL_PATCHES:
        html = html.replace(old, new)
    return html


def optimize_panel_js(js: str) -> str:
    """构建期无侵入脚本优化：懒挂载守卫、详情中文标签、股市增量缓存、编制内联微字号抬升。"""
    # 1. 详情弹窗全大写英文装饰头改中文
    js = js.replace("<h4>IDENTITY</h4>", "<h4>基础档案</h4>")
    js = js.replace('<h4 class="img-hd">APPEARANCE', '<h4 class="img-hd">外观图鉴')
    js = js.replace("<h4>PARAMETERS</h4>", "<h4>属性参数</h4>")
    js = js.replace('<h4>KEYS <span class="dim">世界书触发词</span></h4>', "<h4>世界书触发词</h4>")
    js = js.replace("font-size:10px", "font-size:12px")

    # 2. 守卫懒挂载页签的启动期绑定（首次打开对应页签时由 00b-perf-lazy.js 触发）
    js = js.replace(
        "bindBattle();\nbindGaia();",
        "bindBattle();\nif($('p-gaia')){bindGaia();}",
    )
    js = js.replace(
        "bindAug(); bindGun(); bindUnits(); bindPillar(); bindCrest(); bindMingqi();",
        "if($('p-gaia')){bindAug();bindGun();bindUnits();bindPillar();bindCrest();bindMingqi();}",
    )
    js = js.replace(
        "  bindOutfit();\n\n  if($('gaia-test-mode')){\n    $('gaia-test-mode').addEventListener('change', function(){\n      setTimeout(function(){\n        try{ renderOutfit(); }catch(e){}\n      }, 0);\n    });\n  }",
        "  window.__zbMountOutfitDom = function(){\n    mountDom();\n    bindOutfit();\n    var gt = $('gaia-test-mode');\n    if(gt && !gt._ofBound){\n      gt._ofBound = true;\n      gt.addEventListener('change', function(){ setTimeout(function(){ try{ renderOutfit(); }catch(e){} }, 0); });\n    }\n  };\n  if($('p-gaia')) window.__zbMountOutfitDom();",
    )

    # 3. 股市 stkPatchPrices() 增量缓存：未变化行跳过 SVG 与持仓 HTML 重建
    js = js.replace(
        "    var spk = n.querySelector('.sk-spark');\n    var rowCs = stockCandles(it.code);\n    if(spk) spk.innerHTML = stockSpark(rowCs.length ? rowCs : it.candles, it.hist);",
        "    var spk = n.querySelector('.sk-spark');\n    if(spk){\n      var rowCs = stockCandles(it.code);\n      var srcCs = rowCs.length ? rowCs : it.candles;\n      var lastC = (srcCs && srcCs.length) ? srcCs[srcCs.length - 1] : null;\n      var spkSig = (srcCs ? srcCs.length : 0) + ':' + (lastC ? (lastC.c + ':' + lastC.h + ':' + lastC.l) : it.price);\n      if(spk._lastSig !== spkSig){ spk._lastSig = spkSig; spk.innerHTML = stockSpark(srcCs, it.hist); }\n    }",
    )
    js = js.replace(
        "    var metaOne = n.querySelector('.sk-meta.one');\n    if(metaOne){\n      var heldObj = stkRowHeldHtml(it, DR);\n      metaOne.innerHTML = heldObj.html;\n      metaOne.title = heldObj.title;\n    }",
        "    var metaOne = n.querySelector('.sk-meta.one');\n    if(metaOne){\n      var heldObj = stkRowHeldHtml(it, DR);\n      if(metaOne._lastHtml !== heldObj.html){ metaOne._lastHtml = heldObj.html; metaOne.innerHTML = heldObj.html; }\n      if(metaOne.title !== heldObj.title) metaOne.title = heldObj.title;\n    }",
    )
    return js


def minify_css(css: str) -> str:
    css = re.sub(r"/\*[\s\S]*?\*/", "", css)
    css = re.sub(r"\s+", " ", css)
    css = re.sub(r"\s*([{}:;,>~])\s*", r"\1", css)
    css = css.replace(";}", "}")
    return css.strip()


def minify_html(html: str) -> str:
    html = re.sub(r"<!--[\s\S]*?-->", "", html)
    lines = [ln.strip() for ln in html.splitlines() if ln.strip()]
    out = "\n".join(lines)
    out = re.sub(r">\s+<", "><", out)
    return out.strip()


def minify_js_safe(js: str) -> str:
    """保留换行的安全状态机压缩：去除字符串/正则/模板字面量外的注释与行首尾空白。"""
    out: list[str] = []
    n = len(js)
    i = 0
    prev_sig = ""
    regex_prev = set("=(,[!&|?:;{}~+-*%^<>\n")
    while i < n:
        ch = js[i]
        if ch in ("'", '"'):
            q = ch
            j = i + 1
            while j < n:
                c = js[j]
                if c == "\\":
                    j += 2
                    continue
                if c == q:
                    j += 1
                    break
                j += 1
            out.append(js[i:j])
            prev_sig = q
            i = j
            continue
        if ch == "`":
            j = i + 1
            while j < n:
                c = js[j]
                if c == "\\":
                    j += 2
                    continue
                if c == "`":
                    j += 1
                    break
                j += 1
            out.append(js[i:j])
            prev_sig = "`"
            i = j
            continue
        if ch == "/" and i + 1 < n:
            nxt = js[i + 1]
            if nxt == "/":
                j = js.find("\n", i + 2)
                if j == -1:
                    break
                i = j
                continue
            if nxt == "*":
                j = js.find("*/", i + 2)
                if j == -1:
                    break
                if "\n" in js[i:j]:
                    out.append("\n")
                    prev_sig = "\n"
                else:
                    out.append(" ")
                i = j + 2
                continue
            is_regex = prev_sig in regex_prev or prev_sig == ""
            if not is_regex:
                tail = "".join(out[-12:]).rstrip()
                if re.search(r"(?:^|[^\w$])(return|typeof|case|throw|in|of|else|do|void|delete|new)$", tail):
                    is_regex = True
            if is_regex:
                j = i + 1
                in_cls = False
                while j < n:
                    c = js[j]
                    if c == "\\":
                        j += 2
                        continue
                    if c == "[":
                        in_cls = True
                    elif c == "]":
                        in_cls = False
                    elif c == "/" and not in_cls:
                        j += 1
                        while j < n and js[j].isalpha():
                            j += 1
                        break
                    elif c == "\n":
                        j = i + 1
                        break
                    j += 1
                out.append(js[i:j])
                prev_sig = "/"
                i = j
                continue
        out.append(ch)
        if not ch.isspace():
            prev_sig = ch
        elif ch == "\n":
            prev_sig = "\n"
        i += 1
    cleaned = "".join(out)
    lines = [ln.strip() for ln in cleaned.splitlines() if ln.strip()]
    return "\n".join(lines)


def replace_required(template: str, token: str, value: str, template_name: str) -> str:
    if token not in template:
        raise ValueError(f"{template_name} 中缺少占位符: {token}")
    return template.replace(token, value, 1)


def to_js_string_literal(text: str) -> str:
    encoded = json.dumps(text, ensure_ascii=False)
    # 防止内联脚本或老旧 JS 解析器被 </script> 或行分隔符截断
    encoded = encoded.replace("\u2028", "\\u2028").replace("\u2029", "\\u2029")
    encoded = re.sub(r"</script", r"<\\/script", encoded, flags=re.IGNORECASE)
    return encoded



def git_short_sha(root: Path) -> str:
    try:
        out = subprocess.check_output(
            ["git", "rev-parse", "--short", "HEAD"],
            cwd=str(root),
            stderr=subprocess.DEVNULL,
            text=True,
        ).strip()
        return out if re.fullmatch(r"[0-9a-f]{4,12}", out) else ""
    except Exception:
        return ""


def bump_semver(ver: str, part: str) -> str:
    m = re.fullmatch(r"v?(\d+)\.(\d+)\.(\d+)", str(ver or "").strip())
    if not m:
        raise ValueError(f"无效版本号：{ver}（需要 X.Y.Z 格式）")
    maj, mn, pat = int(m.group(1)), int(m.group(2)), int(m.group(3))
    if part == "major":
        return f"{maj + 1}.0.0"
    if part == "minor":
        return f"{maj}.{mn + 1}.0"
    if part == "patch":
        return f"{maj}.{mn}.{pat + 1}"
    raise ValueError(f"不支持的升版类型：{part}")


def load_version_meta(root: Path, bump: str | None = None, set_ver: str | None = None) -> dict:
    vf = root / "version.json"
    if vf.is_file():
        meta = json.loads(read_text(vf))
    else:
        meta = {"version": "6.16.0", "channel": "stable", "notes": ""}
    ver = str(meta.get("version") or "6.16.0").lstrip("vV").strip()
    if set_ver:
        v_clean = set_ver.lstrip("vV").strip()
        if not re.fullmatch(r"\d+\.\d+\.\d+", v_clean):
            raise ValueError(f"--set-version 需要 X.Y.Z 格式，收到：{set_ver}")
        ver = v_clean
        meta["version"] = ver
        write_text(vf, json.dumps(meta, ensure_ascii=False, indent=2) + "\n")
    elif bump:
        ver = bump_semver(ver, bump)
        meta["version"] = ver
        write_text(vf, json.dumps(meta, ensure_ascii=False, indent=2) + "\n")

    now_utc = datetime.now(timezone.utc)
    stamp = now_utc.strftime("%Y%m%d-%H%M")
    sha = git_short_sha(root)
    build_id = f"{stamp}-{sha}" if sha else stamp
    return {
        "version": f"v{ver}",
        "raw": ver,
        "channel": str(meta.get("channel") or "stable"),
        "notes": str(meta.get("notes") or ""),
        "build": build_id,
        "builtAt": now_utc.strftime("%Y-%m-%dT%H:%M:%SZ"),
    }


def build_panel_html(src: Path, panel_manifest: dict, minify: bool = True) -> str:
    tpl_path = src / "panel.html"
    if not tpl_path.is_file():
        raise FileNotFoundError(f"缺少面板模板文件: {tpl_path}")

    tpl = read_text(tpl_path)

    panel_css = optimize_panel_css(join_files(src, panel_manifest.get("styles", []), "styles"))
    panel_views = optimize_panel_views(join_files(src, panel_manifest.get("views", []), "views"))
    panel_js = optimize_panel_js(join_files(src, panel_manifest.get("scripts", []), "scripts", forbid_end_script=True))

    themes_js = optimize_themes_js(read_text(src / "themes.js"))
    if re.search(r"</script", themes_js, re.IGNORECASE):
        raise ValueError("themes.js 包含非法 </script> 标签")

    if minify:
        panel_css = minify_css(panel_css)
        panel_views = minify_html(panel_views)
        themes_js = minify_js_safe(themes_js)
        panel_js = minify_js_safe(panel_js)

    out = replace_required(tpl, "/*__ZB_PANEL_CSS__*/", panel_css, "panel.html")
    out = replace_required(out, "<!--__ZB_PANEL_HTML__-->", panel_views, "panel.html")
    out = replace_required(out, "/*__ZB_THEMES__*/", themes_js, "panel.html")
    out = replace_required(out, "/*__ZB_PANEL_JS__*/", panel_js, "panel.html")
    return out


def build_engine_js(src: Path, engine_manifest: dict, panel_html: str, minify: bool = True, ver_meta: dict | None = None) -> str:
    parts_js = join_files(src, engine_manifest.get("parts", []), "parts")
    engine_parts_js = join_files(src, engine_manifest.get("engineParts", []), "engineParts")
    tail_parts_js = join_files(src, engine_manifest.get("tailParts", []), "tailParts")

    engine_tpl_path = src / "engine.js"
    if engine_tpl_path.is_file():
        out = read_text(engine_tpl_path)
        out = replace_required(out, "/*__ZB_PARTS__*/", parts_js, "engine.js")
        out = replace_required(out, "/*__ZB_ENGINE_PARTS__*/", engine_parts_js, "engine.js")
        out = replace_required(out, "/*__ZB_TAIL_PARTS__*/", tail_parts_js, "engine.js")
    else:
        print("[警告] 未找到 engine.js 模板，将按 parts -> engineParts -> tailParts 顺序直接拼接。")
        out = "\n".join([parts_js, engine_parts_js, tail_parts_js]) + "\n"

    if "__ZB_PANEL_HTML__" not in out:
        raise ValueError("拼装后的引擎代码中未找到 __ZB_PANEL_HTML__ 占位符")

    if minify:
        out = minify_js_safe(out)

    vm = ver_meta or {"version": "v6.16.0", "build": "dev", "builtAt": "", "channel": "stable", "notes": ""}
    out = out.replace("__ZB_VERSION__", to_js_string_literal(vm["version"]))
    out = out.replace("__ZB_BUILD_ID__", to_js_string_literal(vm["build"]))
    out = out.replace("__ZB_VERSION_INFO__", json.dumps(vm, ensure_ascii=False, separators=(",", ":")))
    out = out.replace("__ZB_PANEL_HTML__", to_js_string_literal(panel_html))

    # 检查是否存在未替换的构建占位符
    leftovers = sorted(
        {
            m.group(0)
            for m in re.finditer(r"__ZB_[A-Z0-9_]+__", out)
            if m.group(0) not in RUNTIME_ZB_TOKENS
        }
    )
    if leftovers:
        print(f"[警告] 产物中仍存在未替换的占位符: {', '.join(leftovers)}", file=sys.stderr)

    return out


def build_tavern_helper_json(engine_js: str, ver_meta: dict | None = None) -> str:
    info_str = SCRIPT_INFO
    if ver_meta:
        info_str = f"{SCRIPT_NAME} {ver_meta['version']} (build {ver_meta['build']}) · {SCRIPT_INFO}"
    payload = {
        "type": "script",
        "id": SCRIPT_ID,
        "name": SCRIPT_NAME,
        "content": engine_js,
        "info": info_str,
        "button": {
            "enabled": True,
            "buttons": [],
        },
        "data": {},
        "enabled": True,
    }
    return json.dumps(payload, ensure_ascii=False, indent=2) + "\n"


def main() -> int:
    parser = argparse.ArgumentParser(description="构建「异世界招募终端」酒馆助手脚本")
    parser.add_argument(
        "-o",
        "--out",
        default="dist",
        help="输出目录（默认：dist）",
    )
    parser.add_argument(
        "--no-strict",
        action="store_true",
        help="跳过未登记文件扫描检查",
    )
    parser.add_argument(
        "--dev",
        action="store_true",
        help="开发模式：关闭无损压缩，保留原始注释与缩进",
    )
    parser.add_argument(
        "--bump",
        choices=["patch", "minor", "major"],
        default=None,
        help="构建前自动递增 version.json 版本号（patch / minor / major）",
    )
    parser.add_argument(
        "--set-version",
        default=None,
        help="构建前直接写入指定版本号到 version.json（如 6.17.0）",
    )
    args = parser.parse_args()

    root = Path(__file__).resolve().parent
    src = find_src_dir(root)
    out_dir = Path(args.out)
    if not out_dir.is_absolute():
        out_dir = root / out_dir

    strict = not args.no_strict
    minify = not args.dev
    panel_manifest = load_manifest(src / "panel-parts.json")
    engine_manifest = load_manifest(src / "parts.json")

    check_panel_manifest(src, panel_manifest, strict=strict)
    check_engine_manifest(src, engine_manifest, strict=strict)

    ver_meta = load_version_meta(root, bump=args.bump, set_ver=args.set_version)
    panel_html = build_panel_html(src, panel_manifest, minify=minify)
    engine_js = build_engine_js(src, engine_manifest, panel_html, minify=minify, ver_meta=ver_meta)
    helper_json = build_tavern_helper_json(engine_js, ver_meta=ver_meta)

    out_dir.mkdir(parents=True, exist_ok=True)
    panel_out = out_dir / "panel.html"
    js_out = out_dir / "zb-recruit-terminal.js"
    json_out = out_dir / f"{SCRIPT_NAME}.json"

    write_text(panel_out, panel_html)
    write_text(js_out, engine_js)
    write_text(json_out, helper_json)

    print(f"构建成功！版本：{ver_meta['version']} (build {ver_meta['build']})  输出文件：")
    print(f"  1. {json_out} ({len(helper_json.encode('utf-8')):,} bytes)  ← 直接导入「酒馆助手」脚本库")
    print(f"  2. {js_out} ({len(engine_js.encode('utf-8')):,} bytes)  ← 单文件 JS 脚本")
    print(f"  3. {panel_out} ({len(panel_html.encode('utf-8')):,} bytes)  ← 独立面板 HTML")
    return 0


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except Exception as exc:
        print(f"[构建失败] {exc}", file=sys.stderr)
        raise SystemExit(1)
