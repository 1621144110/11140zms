#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""异世界招募终端 · 一键构建脚本

用法：
  python build.py              # 默认严格校验清单并输出到 dist/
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
import uuid
from pathlib import Path

SCRIPT_NAME = "异世界招募终端"
SCRIPT_ID = str(uuid.uuid5(uuid.NAMESPACE_URL, "1621144110/11140zms/zb-recruit-terminal"))
SCRIPT_INFO = "异世界招募终端（双旗舰主题：曜石鎏金 / 宣纸青瓷）"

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
}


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
        p = src / rel
        text = read_text(p)
        if forbid_end_script and re.search(r"</script", text, re.IGNORECASE):
            raise ValueError(f"{label} 片段 {rel} 包含非法 </script> 标签，会导致内联脚本截断")
        chunks.append(text.rstrip("\n"))
    return "\n".join(chunks)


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


def build_panel_html(src: Path, panel_manifest: dict) -> str:
    tpl_path = src / "panel.html"
    if not tpl_path.is_file():
        raise FileNotFoundError(f"缺少面板模板文件: {tpl_path}")

    tpl = read_text(tpl_path)

    panel_css = join_files(src, panel_manifest.get("styles", []), "styles")
    panel_views = join_files(src, panel_manifest.get("views", []), "views")
    panel_js = join_files(src, panel_manifest.get("scripts", []), "scripts", forbid_end_script=True)

    themes_js = read_text(src / "themes.js")
    if re.search(r"</script", themes_js, re.IGNORECASE):
        raise ValueError("themes.js 包含非法 </script> 标签")

    styles_js_path = src / "styles.js"
    styles_js = read_text(styles_js_path) if styles_js_path.is_file() else ""
    if re.search(r"</script", styles_js, re.IGNORECASE):
        raise ValueError("styles.js 包含非法 </script> 标签")

    out = replace_required(tpl, "/*__ZB_PANEL_CSS__*/", panel_css, "panel.html")
    out = replace_required(out, "<!--__ZB_PANEL_HTML__-->", panel_views, "panel.html")
    out = replace_required(out, "/*__ZB_THEMES__*/", themes_js, "panel.html")
    out = replace_required(out, "/*__ZB_STYLES__*/", styles_js, "panel.html")
    out = replace_required(out, "/*__ZB_PANEL_JS__*/", panel_js, "panel.html")
    return out


def build_engine_js(src: Path, engine_manifest: dict, panel_html: str) -> str:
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


def build_tavern_helper_json(engine_js: str) -> str:
    payload = {
        "type": "script",
        "id": SCRIPT_ID,
        "name": SCRIPT_NAME,
        "content": engine_js,
        "info": SCRIPT_INFO,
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
    args = parser.parse_args()

    root = Path(__file__).resolve().parent
    src = find_src_dir(root)
    out_dir = Path(args.out)
    if not out_dir.is_absolute():
        out_dir = root / out_dir

    strict = not args.no_strict
    panel_manifest = load_manifest(src / "panel-parts.json")
    engine_manifest = load_manifest(src / "parts.json")

    check_panel_manifest(src, panel_manifest, strict=strict)
    check_engine_manifest(src, engine_manifest, strict=strict)

    panel_html = build_panel_html(src, panel_manifest)
    engine_js = build_engine_js(src, engine_manifest, panel_html)
    helper_json = build_tavern_helper_json(engine_js)

    out_dir.mkdir(parents=True, exist_ok=True)
    panel_out = out_dir / "panel.html"
    js_out = out_dir / "zb-recruit-terminal.js"
    json_out = out_dir / f"{SCRIPT_NAME}.json"

    write_text(panel_out, panel_html)
    write_text(js_out, engine_js)
    write_text(json_out, helper_json)

    print("构建成功！输出文件：")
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
