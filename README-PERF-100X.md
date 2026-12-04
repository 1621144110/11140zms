# 11140zms (feat/ui-complete-reset) 性能优化文件覆盖包

解压本压缩包到你的本地 `11140zms` 仓库根目录（与 `parts.json`、`panel-parts.json`、`build.py` 同级），直接覆盖同名文件即可。

## 包含的 11 个修改文件

1. `core/util.js` — 250ms 写穿变量包缓存 + `batchVars()` + `CHAT_CHANGED` 自动失效 + `structuredClone` + 快路径 `extractImages()`
2. `core/ledger.js` — `setVar()` 同步缓存与事务批量写
3. `catalog/parser.js` — 模块级预编译正则
4. `catalog/index.js` — `Intl.Collator('zh')` + `byFamilyKey` O(1) Map + 预排序池 + `byWorkBase` 倒排索引 + 拼音缓存
5. `catalog/search.js` — 零排序 O(1)/O(N) 分页检索
6. `engine/query.js` — `detail()` / `familyByKey()` / `meta()` / `families()` 全 O(1) 索引化
7. `shell/fx-terminal.js` — `fxRead()` 走缓存、`fxRecTick()` 原地追加、`fxCloseAll()` 单次 `batchVars` 落盘
8. `shell/prompt-injection.js` — `briefRosterPart()` 直接复用 `Engine.index().byName`、`readCartDone()` 走 `getVar`
9. `panel/scripts/01-recruit-detail.js` — `#list` 与 `#pager` 事件委托
10. `panel/scripts/19-ui-moments.js` — 单 rAF 批处理 `addedNodes` 观察器 + 缓存 Rect 的 rAF 微光 + 零强制回流
11. `panel/styles/05-ui-moments.css` — 收窄 `.btn.um-copied` transition + 按需 `will-change`

## 使用方式

```bash
# 1. 在你的 11140zms 仓库根目录解压覆盖（切到 feat/ui-complete-reset 分支）
unzip -o 11140zms-perf-100x-files.zip -d .

# 2. 用 git diff 核对改动（特别确认 shell/fx-terminal.js 与你本地 PR #2 是否有差异）
git diff --stat

# 3. 跑严格构建验证
python build.py
```
