# 异世界招募终端（11140zms）

面向 SillyTavern「酒馆助手」的模块化角色/载具招募、经济系统、编制军团与改造终端插件。

## 快速构建

项目采用零外部依赖的 Python 3 单步构建，直接输出可导入「酒馆助手」的 JSON 脚本：

```bash
# 生产构建（默认开启 CSS / HTML / JS 无损压缩与严格清单校验）
python3 build.py

# 开发构建（关闭压缩，保留注释与缩进，便于定位源码行号）
python3 build.py --dev

# 指定输出目录
python3 build.py -o out_dir
```

Windows 可直接双击 `build.bat`。构建产物位于 `dist/`：

- `dist/异世界招募终端.json`：直接导入「酒馆助手」脚本库
- `dist/zb-recruit-terminal.js`：合并后的单文件脚本
- `dist/panel.html`：独立面板 HTML（可用于浏览器本地预览与性能剖析）

## 目录结构

| 目录 / 文件 | 职责 |
| :--- | :--- |
| `core/` | 常量、账本状态、设置、诊断与回合调度（`turn-runner.js`） |
| `catalog/` | 世界书读取、单位/形制/改装/皮肤解析、索引构建与拼音检索 |
| `engine/` | 引擎查询 API、购物车、账本、军团、借贷与分类操作 |
| `domains/` | 业务域逻辑（股市/合约、集团、改造终端/工坊、折扣券、时光快照、AI 同步、模块化改装等） |
| `shell/` | 悬浮球、悬浮窗同源桥接（`floating-window.js`）、生命周期与提示词注入 |
| `panel/views/` | 面板 HTML 视图切片（改造终端采用原生 `<template>` 懒挂载） |
| `panel/styles/` | 模块化样式表（统一字阶 Token、渲染隔离边界、极简线性图标） |
| `panel/scripts/` | 面板交互脚本（按功能域拆分，核心列表采用根容器事件委托） |
| `themes.js` | 4 套主题 Token（曜石鎏金 / 宣纸青瓷 / 像素绽放 / 奶油手账），全部通过 WCAG AA 对比度校验 |
| `parts.json` / `panel-parts.json` | 引擎与面板构建清单（`build.py` 默认严格校验未登记文件） |

## 性能与可读性优化记录（`perf/ui-readability-100x`）

基于 `feat/ui-complete-reset` (`8fada8f6`) 从第一性原理完成架构减负与可读性重构，全部实测指标如下：

| 指标 | 优化前 (`8fada8f6`) | 优化后 (`perf/ui-readability-100x`) | 变化 |
| :--- | ---: | ---: | :--- |
| 首屏初始静态 DOM 节点 | 1,870 | **992** | **-47.0%**（改造终端 `05-gaia.html` 改 `<template>` 懒挂载） |
| 面板 `MutationObserver` 实例 | 5（含全 `body` 监听） | **0** | **-100%**（改为显式导航同步 + 纯事件委托） |
| 全局 `pointermove` 卡片追光 | 1（高频重排/重绘） | **0** | **-100%** |
| CSS 微字号（`<= 11.5px`）声明 | 328 处 | **0 处** | **-100%**（全站底线抬至 `12px`，正文 `13.5px`） |
| 4 套主题 WCAG AA（`>= 4.5:1`）不达标色 | 10 处 | **0 处** | **100% 达标** |
| CSS `backdrop-filter` 合成层 | 29 处 | **1 处** | **-96.6%**（仅保留浮层遮罩） |
| CSS 渲染隔离（`contain` / `content-visibility`） | 0 / 0 | **已全量启用** | 卡片/列表/页签独立布局与绘制边界 |
| 构建产物 `异世界招募终端.json` | 2,388,291 B | **1,962,806 B** | **-425.5 KB (-17.8%)** |
| 独立面板 `panel.html` | 1,131,003 B | **943,429 B** | **-187.6 KB (-16.6%)** |

### 核心改动清单

1. **可读性重构（P0-1）**
   - `panel/styles/12-perf-readability.css` + `build.py` 样式构建转换：建立 `--fs-xs (12px)` / `--fs-sm (13.5px)` / `--fs-md (15px)` / `--fs-lg (18px)` 四阶字号体系，清零全部 `<= 11.5px` 微字号，为价格/余额/战力等数值启用 `font-variant-numeric: tabular-nums`。
   - `themes.js` 对比度校准：确保 `obsidian`、`porcelain`、`pixel-bloom`、`butter-hatch` 4 套主题在 `panel` 与 `panel2` 背景上的文字与语义色均满足 WCAG AA（`>= 4.5:1`）。
   - 移除装饰性全大写英文头（如 `VISUAL THEME`、`CREDITS`、`IDENTITY`、`APPEARANCE`、`PARAMETERS`、`ROSTER`、`LEGIONS`），统一为简洁中文直读标签。
2. **重型页签 `<template>` 懒挂载（P0-2）**
   - 将占比最大且边界完全独立的 `05-gaia.html`（885 个静态节点）包裹为原生 `<template id="tpl-p-gaia">`，其余页签及全局遮罩层（`#mask` / `#lgm`）保持首屏常驻。
   - 在 `panel/scripts/00b-perf-lazy.js` 实现 `ensurePaneMounted(paneId)`，首次切入改造终端时再克隆挂载 DOM 并按需执行对应绑定器，首屏静态 DOM 直接减少 **47.0%**。
3. **被动 DOM 开销清零与 CSS 隔离（P0-3）**
   - 重写 `panel/scripts/19-ui-moments.js`：移除全树 `MutationObserver`、全局 `pointermove` 追光、星芒/纸飞机粒子与冗余加载器，改为由 `showPane()` 显式同步导航指示条，保留长按确认（纯事件委托）、滑块浮标、翘板开关与档位滑块。
   - 为 `.pane`、`.card`、`.rcard`、`.srow`、`.lgcard`、`.wk-card` 添加 `contain: layout style paint` 与 `content-visibility: auto`，收敛 `backdrop-filter` 至 1 处。
4. **高频渲染与切聊天短路（P1-1 & P2-1）**
   - `panel/scripts/06-roster.js`：编制列表改为根容器单点事件委托，消除每次渲染重复执行 6 次 `querySelectorAll` 绑事件。
   - `panel/scripts/05-stock-classic.js`：`stkPatchPrices()` 增加蜡烛签名与持仓 HTML 缓存，未变化的行跳过 SVG 与 DOM 重建。
   - `domains/cwb-perf-guard.js`：为 `customWbSyncDomain()` 增加内存级内容指纹 `_cwbLastSyncSig`，切聊天状态无变更时 O(1) 短路，跳过世界书读写与合并队列。
   - `build.py`：内置零依赖 CSS / HTML / 状态机 JS 无损压缩（`--dev` 可关闭），并通过 `node --check` 与 Node VM 启动自检。
