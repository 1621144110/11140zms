/* ════════════════════════════════════════════════════════════════
   主题注册表
   ----------------------------------------------------------------
   · 每个主题只声明「与默认视觉不同」的 token，其余继承 src/panel.html
     里 :root 的战术绿默认值。所以 tokens 为空 = 内置默认主题。
   · token 名 n 直接对应 CSS 变量 --n。值是 6 位 hex 时额外派生
     --n-rgb（供 rgba(var(--x-rgb), α) 调透明度用）。
   · extra 是主题专属 CSS，只在面板里生效，不会被注入酒馆主页面。
   · 本文件是生成物，手改会在下次生成时被整个覆盖。条目来源两类，
     入口都在 tools/acu2zb.py：
       手写主题 —— 脚本里的 BUILTIN 与 TROPIC 常量（TROPIC 目前是
                   No.41 渐变化出的 tropicnight / tropicday 两套）；
       ACU 移植 —— 由脚本从 ACU 数据库主题换算，from 字段
                   记录来源文件与版本，便于回溯。
   · 白名单在脚本的 KEEP_ACU 里：现在留 7 套（内置 tactical + 2 套 ACU + 手写 vice / jiangzi / berrycream / minepink），
     其余源 json 仍在源目录里躺着，加回白名单重跑本脚本即可恢复。
   · 本文件只管「配色」。界面风格（液态玻璃 / 丝绒哑光）是正交的另一套，
     在 src/styles.js，别混进来。
     改配色请改那个脚本再重新生成，别在这里动手。
   ════════════════════════════════════════════════════════════════ */

var ZB_THEMES = [
  {
    id: 'tactical',
    name: '战术绿',
    en: 'Tactical',
    scheme: 'dark',
    note: '内置默认：冷枪铁灰装甲底衬 + P43 荧光磷绿 HUD + 军标琥珀告警，锐利小圆角与战术刻度网格',
    tokens: {
      // ── 底色（冷枪铁灰装甲，压低绿相饱和度避免同色泥潭） ──
      bg: "#0b0e0d",
      bg2: "#111614",
      bg3: "#0e1211",
      panel: "#161c1a",
      panel2: "#1e2623",
      sunk: "#070908",
      hover: "#25302c",
      'glow-bg': "#132119",
      shade: "#050706",
      // ── 描边 ─────────────────────────────────
      line: "#28332f",
      line2: "#384742",
      line3: "#1c2421",
      'sf-line': "#2a3531",
      'sf-line2': "#3b4a45",
      // ── 文字（中性钛白字阶，避免被底色染绿） ──
      txt: "#dde4e0",
      txt2: "#96a39d",
      dim: "#63706a",
      'txt-hi': "#f2f7f4",
      'on-acc': "#071209",
      // ── 强调与冷点缀 ──────────────────────────
      acc: "#5ce656",
      acc2: "#7c968b",
      'acc-bd': "#2a6e28",
      cool: "#6ad6c9",
      warn: "#ebb035",
      'warn-fg': "#f4d799",
      // ── 形状 ─────────────────────────────────
      radius: "6px",
      'radius-md': "4px",
      'radius-sm': "3px",
      // ── 区域 · 画布与顶栏/导航/指标/卡片/控件 ──────────────
      'canvas-bg': "#0b0e0d",
      'canvas-bg2': "#070908",
      'canvas-glow': "#5ce656",
      'canvas-glow2': "#406b5c",
      'canvas-glow3': "#22362f",
      'canvas-glow-a': "0.10",
      'canvas-glow2-a': "0.08",
      'canvas-glow3-a': "0.06",
      'canvas-grid': "#5ce656",
      'canvas-grid-a': "0.06",
      'matte-grid-op': "0.42",
      'shell-bg': "#131816",
      'shell-bg2': "#0a0d0c",
      'shell-bd': "#2a3531",
      'shell-line': "#5ce656",
      'hd-bg': "#101513",
      'hd-bg2': "#171f1c",
      'hd-bg2-a': "0.70",
      'hd-bd': "#28332f",
      'hd-acc': "#5ce656",
      'hd-acc2': "#7c968b",
      'hd-glow-a': "0.08",
      'hd-glow2-a': "0.05",
      'hd-txt': "#eef4f1",
      'rail-bg': "#090c0b",
      'rail-bd': "#222b28",
      'rail-acc': "#5ce656",
      'rail-act-bg': "rgba(92,230,86,.13)",
      'rail-act-txt': "#7ff07a",
      'tab-bg': "#121816",
      'tab-bg-a': "0.78",
      'tab-bd': "#2c3834",
      'tab-acc': "#5ce656",
      'tab-act-txt': "#7ff07a",
      'tab-badge-bg': "#5ce656",
      'tab-badge-txt': "#071209",
      'stat-bg': "#121715",
      'stat-bg2': "#0e1210",
      'stat-bd': "#28332f",
      'stat-lbl': "#87948e",
      'stat-num': "#7ef279",
      'card-bg': "#161c1a",
      'card-bg2': "#111614",
      'card-hover': "#1f2825",
      'card-bd': "#2a3632",
      'card-acc': "#5ce656",
      'card-acc2': "#ebb035",
      'ctl-bg': "#080b0a",
      'ctl-btn-bg': "#1c2421",
      'ctl-btn-a': "0.86",
      'ctl-btn-txt': "#dce4e0",
      'ctl-btn-hover-bg': "#26332e",
      'ctl-btn-hover-txt': "#7ef279",
      'ctl-bd': "#32403b",
      'ctl-focus': "#5ce656",
      'ctl-acc': "#5ce656",
      'pri-bg': "#4fd149",
      'pri-bg2': "#38a83b",
      'pri-txt': "#051206",
      'pri-sheen': "0.10",
      'pop-bg': "#141a18",
      'pop-bg2': "#0c100f",
      'pop-bd': "#354740",
      'pop-acc': "#5ce656"
    }
  },

  {
    id: "vice",
    name: "罪城落日",
    en: "Vice Sunset",
    scheme: "dark",
    from: "hand-written / GTA6 sunset",
    note: "手写：罪城落日。低饱和午夜靛青底 + 火烈鸟粉主色 + 落日珊瑚橙副色 + 明柠金资金告警，海湾棕榈青专司大数字与线框轮廓（--cool），顶栏在双材质下均走粉→橙落日暖光；主按钮用粉→珊瑚橙渐变配深靛字",
    tokens: {
      // ── 底色 ─────────────────────────────────
      bg: "#090811",  // 页面底
      bg2: "#110f1d",  // 浮层底
      bg3: "#0e0c18",  // 次层底
      panel: "#171526",  // 卡片
      panel2: "#201d34",  // 卡片提亮
      sunk: "#06050b",  // 凹陷区（输入框/表头）
      hover: "#27233f",  // 悬停
      'glow-bg': "#261428",  // 顶部光晕
      shade: "#040307",  // 遮罩
      // ── 描边 ─────────────────────────────────
      line: "#2b2740",  // 描边
      line2: "#423859",  // 描边亮
      line3: "#201d30",  // 描边弱
      'sf-line': "#2e2a45",
      'sf-line2': "#423b5e",
      // ── 文字 ─────────────────────────────────
      txt: "#faf5f8",  // 正文
      txt2: "#c5b3c9",  // 次要文字
      dim: "#84708c",  // 弱化文字
      'txt-hi': "#fcfafb",  // 正文提亮
      'on-acc': "#33111b",  // 强调色上的字
      // ── 强调色 ─────────────────────────────────
      acc: "#ff5789",  // 主强调（青绿 #40e0d0 系）
      acc2: "#ff8a47",  // 次强调（橙 #ff8c00 系）
      'acc-bd': "#8c304b",  // 主强调压暗
      violet: "#b56bff",  // 紫（洋红 #ff0080 系）
      cool: "#34e5d8",  // 冷点缀
      // ── 语义色 ─────────────────────────────────
      warn: "#ffe066",  // 告警
      'warn-fg': "#fff0a8",  // 告警前景
      red: "#ff334b",  // 危险
      'red-bd': "#7a1c2a",  // 危险压暗
      'red-fg': "#ff8594",  // 危险前景
      ok: "#2ce6a8",  // 成功
      'ok-bd': "#166b50",  // 成功压暗
      'ok-fg': "#8ef5d1",  // 成功前景
      // ── 形状 ─────────────────────────────────
      radius: "11px",  // 大圆角
      'radius-md': "8px",  // 中圆角
      'radius-sm': "5px",  // 小圆角
      // ── 区域 · 画布与外壳 ─────────────────────────────────
      'canvas-bg': "#090811",  // 画布上底
      'canvas-bg2': "#0d0916",  // 画布下底
      'canvas-glow': "#ff5789",  // 画布左上光晕
      'canvas-glow2': "#ff8a47",  // 画布右上光晕
      'canvas-glow3': "#7b3fe4",  // 画布底部光晕
      'canvas-glow-a': "0.18",  // 画布左上光晕透明度
      'canvas-glow2-a': "0.14",  // 画布右上光晕透明度
      'canvas-glow3-a': "0.11",  // 画布底部光晕透明度
      'canvas-grid': "#ff5789",  // 画布网格
      'shell-bg': "#141222",  // 外壳上底
      'shell-bg2': "#0a0913",  // 外壳下底
      'shell-bd': "#332b4a",  // 外壳描边
      'shell-line': "#ff5789",  // 外壳顶光丝
      // ── 区域 · 顶栏 ─────────────────────────────────
      'hd-bg': "#1b0e24",  // 顶栏主底
      'hd-bg2': "#2d152a",  // 顶栏过渡底
      'hd-bg2-a': "0.80",  // 顶栏过渡底透明度
      'hd-bd': "#442a4b",  // 顶栏分隔线
      'hd-acc': "#ff5789",  // 顶栏主强调
      'hd-acc2': "#ff8a47",  // 顶栏副强调
      'hd-glow-a': "0.24",  // 顶栏主光晕透明度
      'hd-glow2-a': "0.22",  // 顶栏副光晕透明度
      'hd-txt': "#fff6fa",  // 顶栏标题字
      // ── 区域 · 导航轨 ─────────────────────────────────
      'rail-bg': "#0c0a16",  // 导航轨底
      'rail-bd': "#252138",  // 导航轨分隔
      'rail-acc': "#ff8a47",  // 导航轨激活
      'rail-act-bg': "#24172b",  // 导航轨选中底
      'rail-act-txt': "#ffb07a",  // 导航轨选中字
      // ── 区域 · 页签与开关 ─────────────────────────────────
      'tab-bg': "#141223",  // 页签胶囊底
      'tab-bg-a': "0.78",  // 页签底透明度
      'tab-bd': "#332c4d",  // 页签描边
      'tab-acc': "#ff5789",  // 页签激活色
      'tab-act-bg': "#2b172c",  // 页签选中实底
      'tab-act-txt': "#ff86ac",  // 页签选中字
      'tab-badge-bg': "#ff8a47",  // 页签亮徽标底
      'tab-badge-txt': "#1a0918",  // 页签亮徽标字
      'tab-act-badge-bg': "#ff8a47",
      'tab-act-badge-txt': "#1a0918",
      // ── 区域 · 指标条 ─────────────────────────────────
      'stat-bg': "#131121",  // 指标条上底
      'stat-bg2': "#0e0c19",  // 指标条下底
      'stat-bd': "#2c2742",  // 指标条边框
      'stat-num': "#34e5d8",  // 指标大数字
      // ── 区域 · 卡片与工作台 ─────────────────────────────────
      'card-bg': "#171526",  // 卡片上底
      'card-bg2': "#100e1c",  // 卡片下底
      'card-hover': "#221e38",  // 卡片悬停底
      'card-bd': "#2e2946",  // 卡片描边
      'card-acc': "#ff5789",  // 卡片主强调
      'card-acc2': "#ff8a47",  // 卡片副强调
      // ── 区域 · 控件与按钮 ─────────────────────────────────
      'ctl-bg': "#0c0a15",  // 输入控件底
      'ctl-btn-bg': "#211d36",  // 普通按钮底
      'ctl-btn-a': "0.90",  // 按钮透明度
      'ctl-btn-txt': "#f3eef8",  // 普通按钮字
      'ctl-btn-hover-bg': "#30284d",  // 按钮悬停底
      'ctl-btn-hover-txt': "#ff86ac",  // 按钮悬停字
      'ctl-bd': "#3b3358",  // 控件描边
      'ctl-focus': "#ff5789",  // 输入聚焦框
      'ctl-acc': "#ff5789",  // 控件交互高亮
      'pri-bg': "#ff5789",  // 主按钮底色
      'pri-bg2': "#ff8a47",  // 主按钮渐变尾
      'pri-txt': "#1a0918",  // 主按钮字色
      // ── 区域 · 浮层与弹窗 ─────────────────────────────────
      'pop-bg': "#171426",  // 浮层上底
      'pop-bg2': "#0e0c18",  // 浮层下底
      'pop-bd': "#54325e",  // 浮层高光框
      'pop-acc': "#ff5789",  // 浮层/提示强调
    }
    , extra: ['.brand b{text-shadow:0 0 10px rgba(255,87,137,.45)}'].join('')
  },

  {
    id: "jiangzi",
    name: "绛紫",
    en: "Jiangzi Claret",
    scheme: "dark",
    from: "hand-written / \u7edb\u7d2b\u914d\u8272\u5361",
    note: "手写：绛紫（#8E354A）宫廷织绣玉块撞色版（取色自 绛紫.png）。深绛紫画布与漆器卡片、竹月（#BCE5D6）实色玉块配深绛紫字落在左导航选中格与二级页签激活、黛青（#425066）沉入非激活页签/指标嵌底/输入控件与次级按钮、鹅黄（#F2D26B）点亮顶栏金丝/主按钮/卡片竖标与未选中页签徽标，月白（#D6ECF0）专司指标大数字与线框轮廓",
    tokens: {
      // ── 底色 ─────────────────────────────────
      bg: "#240d15",  // 页面底
      bg2: "#36141f",  // 浮层底
      bg3: "#30121b",  // 次层底
      panel: "#451a27",  // 卡片
      panel2: "#542031",  // 卡片提亮
      sunk: "#1b0a10",  // 凹陷区（输入框/表头）
      hover: "#612539",  // 悬停
      'glow-bg': "#8e354a",  // 顶部光晕
      shade: "#0e0508",  // 遮罩
      // ── 描边 ─────────────────────────────────
      line: "#683244",  // 描边
      line2: "#425066",  // 描边亮
      line3: "#522332",  // 描边弱
      'sf-line': "#59333f",
      'sf-line2': "#425066",
      // ── 文字 ─────────────────────────────────
      txt: "#f5ecee",  // 正文
      txt2: "#cbd6de",  // 次要文字
      dim: "#93a1b2",  // 弱化文字
      'txt-hi': "#faf5f6",  // 正文提亮
      'on-acc': "#240d15",  // 强调色上的字
      // ── 强调色 ─────────────────────────────────
      acc: "#f2d26b",  // 主强调（青绿 #40e0d0 系）
      acc2: "#bce5d6",  // 次强调（橙 #ff8c00 系）
      'acc-bd': "#85743b",  // 主强调压暗
      violet: "#c2647c",  // 紫（洋红 #ff0080 系）
      cool: "#d6ecf0",  // 冷点缀
      // ── 语义色 ─────────────────────────────────
      warn: "#f2d26b",  // 告警
      'warn-fg': "#f7e29f",  // 告警前景
      red: "#ff6e7f",  // 危险
      'red-bd': "#873945",  // 危险压暗
      'red-fg': "#ff9aa5",  // 危险前景
      ok: "#bce5d6",  // 成功
      'ok-bd': "#686e6c",  // 成功压暗
      'ok-fg': "#d0ede2",  // 成功前景
      // ── 形状 ─────────────────────────────────
      radius: "8px",  // 大圆角
      'radius-md': "6px",  // 中圆角
      'radius-sm': "4px",  // 小圆角
      // ── 区域 · 画布与外壳 ─────────────────────────────────
      'canvas-bg': "#240d15",  // 画布上底
      'canvas-bg2': "#190a10",  // 画布下底
      'canvas-glow': "#8e354a",  // 画布左上光晕
      'canvas-glow2': "#d4af50",  // 画布右上光晕
      'canvas-glow3': "#425066",  // 画布底部光晕
      'canvas-grid': "#f2d26b",  // 画布网格
      'shell-bg': "#451a27",  // 外壳上底
      'shell-bg2': "#210c14",  // 外壳下底
      'shell-bd': "#7a3448",  // 外壳描边
      'shell-line': "#f2d26b",  // 外壳顶光丝
      // ── 区域 · 顶栏 ─────────────────────────────────
      'hd-bg': "#591e30",  // 顶栏主底
      'hd-bg2': "#36121e",  // 顶栏过渡底
      'hd-bg2-a': "0.75",  // 顶栏过渡底透明度
      'hd-bd': "#8e354a",  // 顶栏分隔线
      'hd-acc': "#f2d26b",  // 顶栏主强调
      'hd-acc2': "#bce5d6",  // 顶栏副强调
      'hd-glow-a': "0.10",  // 顶栏主光晕透明度
      'hd-glow2-a': "0.14",  // 顶栏副光晕透明度
      'hd-txt': "#fbf3e4",  // 顶栏标题字
      // ── 区域 · 导航轨 ─────────────────────────────────
      'rail-bg': "#1e0b12",  // 导航轨底
      'rail-bd': "#4d2332",  // 导航轨分隔
      'rail-acc': "#bce5d6",  // 导航轨激活
      'rail-act-bg': "#bce5d6",  // 导航轨选中底
      'rail-act-txt': "#210c14",  // 导航轨选中字
      'rail-act-bar': "#f2d26b",
      'rail-act-bd': "#bce5d6",
      'rail-act-sheen': "0",
      'rail-txt': "#cbd6de",  // 导航轨文字
      // ── 区域 · 页签与开关 ─────────────────────────────────
      'tab-bg': "#313d50",  // 页签胶囊底
      'tab-bg-a': "0.92",  // 页签底透明度
      'tab-bd': "#425066",  // 页签描边
      'tab-txt': "#d9e3ec",  // 页签常态字
      'tab-hover-bg': "#3f4e66",
      'tab-acc': "#bce5d6",  // 页签激活色
      'tab-act-bg': "#bce5d6",  // 页签选中实底
      'tab-act-txt': "#210c14",  // 页签选中字
      'tab-act-bd': "#bce5d6",
      'tab-act-sheen': "0",
      'tab-act-rim': "0.28",
      'tab-on-txt': "#240d15",  // 页签徽标反色
      'tab-badge-bg': "#e5c158",  // 页签亮徽标底
      'tab-badge-txt': "#240d15",  // 页签亮徽标字
      'tab-badge-bd': "#e5c158",
      'tab-act-badge-bg': "#8e354a",
      'tab-act-badge-txt': "#fbf3e4",
      'tab-act-badge-bd': "#6b2235",
      'tab-badge-idle-bg': "#263040",  // 页签空徽标底
      'tab-badge-idle-txt': "#d6ecf0",  // 页签空徽标字
      // ── 区域 · 页头与分节 ─────────────────────────────────
      'ph-acc': "#f2d26b",  // 页头/分节强调
      'ph-txt': "#fbf3e4",  // 页头主标题
      'ph-sub': "#c4cfd9",  // 页头副说明
      'ph-bd': "#6b3042",  // 页头分割线
      // ── 区域 · 指标条 ─────────────────────────────────
      'stat-bg': "#303b4d",  // 指标条上底
      'stat-bg2': "#262f3e",  // 指标条下底
      'stat-bd': "#425066",  // 指标条边框
      'stat-lbl': "#c7d3df",  // 指标标签色
      'stat-num': "#d6ecf0",  // 指标大数字
      // ── 区域 · 卡片与工作台 ─────────────────────────────────
      'card-bg': "#4b1d2c",  // 卡片上底
      'card-bg2': "#33131e",  // 卡片下底
      'card-hover': "#5e2437",  // 卡片悬停底
      'card-bd': "#753347",  // 卡片描边
      'card-acc': "#f2d26b",  // 卡片主强调
      'card-acc2': "#bce5d6",  // 卡片副强调
      'card-glass-a': "0.84",
      'card-glass-a2': "0.70",
      // ── 区域 · 控件与按钮 ─────────────────────────────────
      'ctl-bg': "#262f3e",  // 输入控件底
      'ctl-hover-bg': "#323d4f",
      'ctl-btn-bg': "#344156",  // 普通按钮底
      'ctl-btn-a': "0.92",  // 按钮透明度
      'ctl-btn-txt': "#ebf3f5",  // 普通按钮字
      'ctl-btn-hover-bg': "#425066",  // 按钮悬停底
      'ctl-btn-hover-txt': "#bce5d6",  // 按钮悬停字
      'ctl-bd': "#425066",  // 控件描边
      'ctl-focus': "#bce5d6",  // 输入聚焦框
      'ctl-acc': "#bce5d6",  // 控件交互高亮
      'pri-bg': "#e5c158",  // 主按钮底色
      'pri-bg2': "#c49532",  // 主按钮渐变尾
      'pri-txt': "#240d15",  // 主按钮字色
      'pri-sheen': "0.08",
      'chip-acc': "#bce5d6",  // 主标签色
      'chip-acc2': "#f2d26b",  // 副标签色
      // ── 区域 · 浮层与弹窗 ─────────────────────────────────
      'pop-bg': "#3f1724",  // 浮层上底
      'pop-bg2': "#220c14",  // 浮层下底
      'pop-bd': "#f2d26b",  // 浮层高光框
      'pop-acc': "#bce5d6",  // 浮层/提示强调
      // ── 区域 · 线框与星图 ─────────────────────────────────
      'viz-line': "#d6ecf0",  // 线框主轮廓
      'viz-sub': "#bce5d6",  // 线框肋线/头像框
      'viz-acc': "#f2d26b",  // 星图/线框激活
      'viz-vio': "#8e354a",  // 星图氛围光
    }
    , extra: ['.brand b{text-shadow:0 0 12px rgba(var(--hd-acc-rgb,242,210,107),.42)}'].join('')
  },

  {
    id: "berrycream",
    name: "莓奶松茶",
    en: "Berry Milk & Pine",
    scheme: "light",
    from: "hand-written / AAA.jpg",
    note: "手写：取色自 AAA.jpg。暖象牙奶霜底衬（#FDF7F2 / #FFF6F1）+ 深松茶绿百褶裙左轨与指标条（#2C4945 / #2E4D48）+ 草莓牛奶粉针织左轨选中块与次级按钮（#FBD2DA / #FAE6EC）+ 莓果玫瑰蝴蝶结主按钮与卡片悬停（#BF4265）+ 奶金发丝与薄荷发梢点缀（#FCE5CC / #6D9981）",
    tokens: {
      // ── 底色 ─────────────────────────────────
      bg: "#fdf7f2",  // 页面底
      bg2: "#fef6f1",  // 浮层底
      bg3: "#fef7f2",  // 次层底
      panel: "#fff6f1",  // 卡片
      panel2: "#faf0f3",  // 卡片提亮
      sunk: "#f4e7ea",  // 凹陷区（输入框/表头）
      hover: "#fceef2",  // 悬停
      'glow-bg': "#fbd2da",  // 顶部光晕
      shade: "#24181b",  // 遮罩
      // ── 描边 ─────────────────────────────────
      line: "#ead6dc",  // 描边
      line2: "#d8bcc4",  // 描边亮
      line3: "#f1e2e6",  // 描边弱
      'sf-line': "#e5ccd3",
      'sf-line2': "#d5b5be",
      // ── 文字 ─────────────────────────────────
      txt: "#2a2023",  // 正文
      txt2: "#5a484d",  // 次要文字
      dim: "#755f65",  // 弱化文字
      'txt-hi': "#171012",  // 正文提亮
      'on-acc': "#fffdfb",  // 强调色上的字
      ink: "#2a2023",  // 中性正文阶
      'ink-hi': "#171012",  // 中性正文提亮
      ink2: "#5a484d",  // 中性次级文字
      ink3: "#755f65",  // 中性弱化文字
      // ── 强调色 ─────────────────────────────────
      acc: "#34664b",  // 主强调（青绿 #40e0d0 系）
      acc2: "#bf4265",  // 次强调（橙 #ff8c00 系）
      'acc-bd': "#1d3829",  // 主强调压暗
      violet: "#8c4f9b",  // 紫（洋红 #ff0080 系）
      cool: "#2c4945",  // 冷点缀
      // ── 语义色 ─────────────────────────────────
      warn: "#9e5d09",  // 告警
      'warn-fg': "#734205",  // 告警前景
      red: "#c4323f",  // 危险
      'red-bd': "#e39ea1",  // 危险压暗
      'red-fg': "#97202b",  // 危险前景
      ok: "#267a54",  // 成功
      'ok-bd': "#9cbfab",  // 成功压暗
      'ok-fg': "#1b5a3e",  // 成功前景
      'mkt-up': "#c93648",  // 行情上涨色
      'mkt-dn': "#1d7e55",  // 行情下跌色
      // ── 形状 ─────────────────────────────────
      radius: "16px",  // 大圆角
      'radius-md': "12px",  // 中圆角
      'radius-sm': "8px",  // 小圆角
      // ── 区域 · 画布与外壳 ─────────────────────────────────
      'canvas-bg': "#fdf8f4",  // 画布上底
      'canvas-bg2': "#f5ebe5",  // 画布下底
      'canvas-glow': "#fbd2da",  // 画布左上光晕
      'canvas-glow2': "#d8eadb",  // 画布右上光晕
      'canvas-glow3': "#fce5cc",  // 画布底部光晕
      'canvas-glow-a': "0.52",  // 画布左上光晕透明度
      'canvas-glow2-a': "0.45",  // 画布右上光晕透明度
      'canvas-glow3-a': "0.42",  // 画布底部光晕透明度
      'canvas-grid': "#8eb093",  // 画布网格
      'matte-grid-op': "0.10",
      'shell-bg': "#fffdfb",  // 外壳上底
      'shell-bg2': "#f8efe8",  // 外壳下底
      'shell-bd': "#e4c4cc",  // 外壳描边
      'shell-line': "#bf4265",  // 外壳顶光丝
      // ── 区域 · 顶栏 ─────────────────────────────────
      'hd-bg': "#fcf0f3",  // 顶栏主底
      'hd-bg2': "#faf2e8",  // 顶栏过渡底
      'hd-bg2-a': "0.78",  // 顶栏过渡底透明度
      'hd-bd': "#e3bcc6",  // 顶栏分隔线
      'hd-acc': "#bf4265",  // 顶栏主强调
      'hd-acc2': "#34664b",  // 顶栏副强调
      'hd-glow-a': "0.08",  // 顶栏主光晕透明度
      'hd-glow2-a': "0.10",  // 顶栏副光晕透明度
      'hd-txt': "#221b1d",  // 顶栏标题字
      // ── 区域 · 导航轨 ─────────────────────────────────
      'rail-bg': "#2c4945",  // 导航轨底
      'rail-bd': "#3d635d",  // 导航轨分隔
      'rail-acc': "#bf4265",  // 导航轨激活
      'rail-act-bg': "#fbd2da",  // 导航轨选中底
      'rail-act-txt': "#2c161d",  // 导航轨选中字
      'rail-act-bar': "#bf4265",
      'rail-act-bd': "#f3b5c2",
      'rail-act-sheen': "0.06",
      'rail-sheen': "0.04",
      'rail-txt': "#d4e3de",  // 导航轨文字
      'rail-hover-txt': "#fff7f9",  // 导航轨悬停字
      // ── 区域 · 页签与开关 ─────────────────────────────────
      'tab-bg': "#f6e4ea",  // 页签胶囊底
      'tab-bg-a': "0.95",  // 页签底透明度
      'tab-bd': "#dfb8c2",  // 页签描边
      'tab-txt': "#4a373c",  // 页签常态字
      'tab-hover-bg': "#f9dce5",
      'tab-acc': "#2c4945",  // 页签激活色
      'tab-act-bg': "#2c4945",  // 页签选中实底
      'tab-act-txt': "#fffdfb",  // 页签选中字
      'tab-act-bd': "#2c4945",
      'tab-act-sheen': "0.04",
      'tab-on-txt': "#fffdfb",  // 页签徽标反色
      'tab-badge-bg': "#bf4265",  // 页签亮徽标底
      'tab-badge-txt': "#fffdfb",  // 页签亮徽标字
      'tab-act-badge-bg': "#fbd2da",
      'tab-act-badge-txt': "#2c4945",
      'tab-act-badge-bd': "#fbd2da",
      'tab-badge-idle-bg': "#ecd6dc",  // 页签空徽标底
      'tab-badge-idle-txt': "#5d484d",  // 页签空徽标字
      // ── 区域 · 页头与分节 ─────────────────────────────────
      'ph-acc': "#bf4265",  // 页头/分节强调
      'ph-txt': "#22181a",  // 页头主标题
      'ph-sub': "#665257",  // 页头副说明
      'ph-bd': "#e4c4cc",  // 页头分割线
      // ── 区域 · 指标条 ─────────────────────────────────
      'stat-bg': "#2e4d48",  // 指标条上底
      'stat-bg2': "#253e3a",  // 指标条下底
      'stat-bd': "#3e655e",  // 指标条边框
      'stat-lbl': "#b6cfc8",  // 指标标签色
      'stat-num': "#fce5cc",  // 指标大数字
      'stat-hover': "#375c56",  // 指标悬停上底
      'stat-hover2': "#2d4c47",  // 指标悬停下底
      'stat-hover-bg': "#375c56",  // 指标悬停纯底
      'stat-hover-lbl': "#e0efe9",  // 指标悬停标签色
      'stat-hover-num': "#fbd2da",  // 指标悬停数字色
      // ── 区域 · 卡片与工作台 ─────────────────────────────────
      'card-bg': "#ffffff",  // 卡片上底
      'card-bg2': "#fdf4f6",  // 卡片下底
      'card-hover': "#fff1f5",  // 卡片悬停底
      'card-bd': "#ebd0d8",  // 卡片描边
      'card-acc': "#bf4265",  // 卡片主强调
      'card-acc2': "#34664b",  // 卡片副强调
      // ── 区域 · 控件与按钮 ─────────────────────────────────
      'ctl-bg': "#fffdfb",  // 输入控件底
      'ctl-hover-bg': "#fff5f7",
      'ctl-btn-bg': "#fae6ec",  // 普通按钮底
      'ctl-btn-a': "0.96",  // 按钮透明度
      'ctl-btn-txt': "#332226",  // 普通按钮字
      'ctl-btn-hover-bg': "#f6d0dc",  // 按钮悬停底
      'ctl-btn-hover-txt': "#211417",  // 按钮悬停字
      'ctl-bd': "#dfc1c9",  // 控件描边
      'ctl-focus': "#bf4265",  // 输入聚焦框
      'ctl-acc': "#bf4265",  // 控件交互高亮
      'pri-bg': "#bf4265",  // 主按钮底色
      'pri-bg2': "#d95b7e",  // 主按钮渐变尾
      'pri-txt': "#fffdfb",  // 主按钮字色
      'chip-acc': "#2d5b42",  // 主标签色
      'chip-acc2': "#b83f61",  // 副标签色
      // ── 区域 · 浮层与弹窗 ─────────────────────────────────
      'pop-bg': "#fffdfb",  // 浮层上底
      'pop-bg2': "#faf0f3",  // 浮层下底
      'pop-bd': "#d99eb0",  // 浮层高光框
      'pop-acc': "#bf4265",  // 浮层/提示强调
      // ── 区域 · 线框与星图 ─────────────────────────────────
      'viz-line': "#34664b",  // 线框主轮廓
      'viz-sub': "#8eb093",  // 线框肋线/头像框
      'viz-acc': "#c98f3b",  // 星图/线框激活
      'viz-vio': "#bf4265",  // 星图氛围光
    }
    , extra: ['html[data-theme="berrycream"] .card::before,html[data-theme="berrycream"] .rcard::before{background:linear-gradient(180deg,#e07997 0%,#bf4265 100%)}','html[data-theme="berrycream"] .card:hover::before,html[data-theme="berrycream"] .rcard:hover::before{background:linear-gradient(180deg,#d93b6b 0%,#9e2d4f 100%);box-shadow:0 0 10px rgba(191,66,101,.42)}','html[data-theme="berrycream"] .term::after{background:linear-gradient(90deg,transparent,#bf4265,#6d9981,transparent)}','html[data-theme="berrycream"] .brand b{text-shadow:none}','html[data-theme="berrycream"] .statbar b{text-shadow:none}'].join('')
  },

  {
    id: "minepink",
    name: "量产地雷",
    en: "Mine Pink",
    scheme: "light",
    from: "hand-written / Jirai Kei & Ryousangata Light",
    note: "手写：冷调浅色地雷系。冷樱花白瓷衬衫底（#FDF7FA / #FFFFFF）+ 烟熏紫灰蕾丝左轨与指标条（#E6D6E4 / #EDE0EC）+ 哥特黑紫蕾丝左轨选中块/二级选中胶囊与悬停指标块（#2B1826 配甜樱粉字 #FF9EC7）+ 甜粉针织次级按钮（#FBE0EC）+ 毒甜莓粉→病娇紫水晶蝴蝶结主按钮（#D93B7A → #8B52C7）",
    tokens: {
      // ── 底色 ─────────────────────────────────
      bg: "#fdf7fa",  // 页面底
      bg2: "#faf0f6",  // 浮层底
      bg3: "#fbf3f8",  // 次层底
      panel: "#fff8fc",  // 卡片
      panel2: "#f7eaf3",  // 卡片提亮
      sunk: "#f0dfeb",  // 凹陷区（输入框/表头）
      hover: "#fce8f2",  // 悬停
      'glow-bg': "#fbd0e4",  // 顶部光晕
      shade: "#21141e",  // 遮罩
      // ── 描边 ─────────────────────────────────
      line: "#e8d2e1",  // 描边
      line2: "#d6b6cc",  // 描边亮
      line3: "#f0e0eb",  // 描边弱
      'sf-line': "#e3c8da",
      'sf-line2': "#d1b0c7",
      // ── 文字 ─────────────────────────────────
      txt: "#241620",  // 正文
      txt2: "#594152",  // 次要文字
      dim: "#7a5f72",  // 弱化文字
      'txt-hi': "#140b12",  // 正文提亮
      'on-acc': "#fffafd",  // 强调色上的字
      ink: "#241620",  // 中性正文阶
      'ink-hi': "#140b12",  // 中性正文提亮
      ink2: "#594152",  // 中性次级文字
      ink3: "#7a5f72",  // 中性弱化文字
      // ── 强调色 ─────────────────────────────────
      acc: "#d93b7a",  // 主强调（青绿 #40e0d0 系）
      acc2: "#8b52c7",  // 次强调（橙 #ff8c00 系）
      'acc-bd': "#5e1936",  // 主强调压暗
      violet: "#8b52c7",  // 紫（洋红 #ff0080 系）
      cool: "#3b2038",  // 冷点缀
      // ── 语义色 ─────────────────────────────────
      warn: "#b85d14",  // 告警
      'warn-fg': "#823f08",  // 告警前景
      red: "#d42c4e",  // 危险
      'red-bd': "#eb9eae",  // 危险压暗
      'red-fg': "#a11b36",  // 危险前景
      ok: "#28856b",  // 成功
      'ok-bd': "#9ec9bc",  // 成功压暗
      'ok-fg': "#1b614d",  // 成功前景
      'mkt-up': "#d42c4e",  // 行情上涨色
      'mkt-dn': "#218568",  // 行情下跌色
      // ── 形状 ─────────────────────────────────
      radius: "14px",  // 大圆角
      'radius-md': "10px",  // 中圆角
      'radius-sm': "7px",  // 小圆角
      // ── 区域 · 画布与外壳 ─────────────────────────────────
      'canvas-bg': "#fdf8fb",  // 画布上底
      'canvas-bg2': "#f3e6f0",  // 画布下底
      'canvas-glow': "#fbd0e4",  // 画布左上光晕
      'canvas-glow2': "#e2d0f8",  // 画布右上光晕
      'canvas-glow3': "#f5c2df",  // 画布底部光晕
      'canvas-glow-a': "0.52",  // 画布左上光晕透明度
      'canvas-glow2-a': "0.48",  // 画布右上光晕透明度
      'canvas-glow3-a': "0.35",  // 画布底部光晕透明度
      'canvas-grid': "#b88ead",  // 画布网格
      'matte-grid-op': "0.12",
      'shell-bg': "#fffafd",  // 外壳上底
      'shell-bg2': "#f7ecf4",  // 外壳下底
      'shell-bd': "#e2c2d6",  // 外壳描边
      'shell-line': "#d93b7a",  // 外壳顶光丝
      // ── 区域 · 顶栏 ─────────────────────────────────
      'hd-bg': "#fce2ee",  // 顶栏主底
      'hd-bg2': "#eadcf8",  // 顶栏过渡底
      'hd-bg2-a': "0.80",  // 顶栏过渡底透明度
      'hd-bd': "#e0bcd2",  // 顶栏分隔线
      'hd-acc': "#d93b7a",  // 顶栏主强调
      'hd-acc2': "#8b52c7",  // 顶栏副强调
      'hd-glow-a': "0.10",  // 顶栏主光晕透明度
      'hd-glow2-a': "0.12",  // 顶栏副光晕透明度
      'hd-txt': "#21141e",  // 顶栏标题字
      // ── 区域 · 导航轨 ─────────────────────────────────
      'rail-bg': "#e6d6e4",  // 导航轨底
      'rail-bd': "#cfb2cb",  // 导航轨分隔
      'rail-acc': "#d93b7a",  // 导航轨激活
      'rail-act-bg': "#2b1826",  // 导航轨选中底
      'rail-act-txt': "#ff9ec7",  // 导航轨选中字
      'rail-act-bar': "#ff5c9e",
      'rail-act-bd': "#2b1826",
      'rail-act-sheen': "0",
      'rail-act-rim': "0.10",
      'rail-sheen': "0.10",
      'rail-txt': "#4d3147",  // 导航轨文字
      'rail-hover-txt': "#21101d",  // 导航轨悬停字
      // ── 区域 · 页签与开关 ─────────────────────────────────
      'tab-bg': "#f3e3ef",  // 页签胶囊底
      'tab-bg-a': "0.95",  // 页签底透明度
      'tab-bd': "#d8b7cf",  // 页签描边
      'tab-txt': "#4d3546",  // 页签常态字
      'tab-hover-bg': "#f7d9eb",
      'tab-acc': "#d93b7a",  // 页签激活色
      'tab-act-bg': "#2b1826",  // 页签选中实底
      'tab-act-txt': "#ff9ec7",  // 页签选中字
      'tab-act-bd': "#2b1826",
      'tab-act-sheen': "0",
      'tab-act-rim': "0.12",
      'tab-on-txt': "#fffafd",  // 页签徽标反色
      'tab-badge-bg': "#d93b7a",  // 页签亮徽标底
      'tab-badge-txt': "#fffafd",  // 页签亮徽标字
      'tab-act-badge-bg': "#ff8ec2",
      'tab-act-badge-txt': "#24101f",
      'tab-act-badge-bd': "#ff8ec2",
      'tab-badge-idle-bg': "#ead4e3",  // 页签空徽标底
      'tab-badge-idle-txt': "#5e4557",  // 页签空徽标字
      // ── 区域 · 页头与分节 ─────────────────────────────────
      'ph-acc': "#d93b7a",  // 页头/分节强调
      'ph-txt': "#21141e",  // 页头主标题
      'ph-sub': "#694f61",  // 页头副说明
      'ph-bd': "#e2c2d6",  // 页头分割线
      // ── 区域 · 指标条 ─────────────────────────────────
      'stat-bg': "#ede0ec",  // 指标条上底
      'stat-bg2': "#e3d3e2",  // 指标条下底
      'stat-bd': "#cfb2cb",  // 指标条边框
      'stat-lbl': "#593e53",  // 指标标签色
      'stat-num': "#2b1826",  // 指标大数字
      'stat-hover': "#2b1826",  // 指标悬停上底
      'stat-hover2': "#21111d",  // 指标悬停下底
      'stat-hover-bg': "#2b1826",  // 指标悬停纯底
      'stat-hover-lbl': "#e0c2d8",  // 指标悬停标签色
      'stat-hover-num': "#ff9ec7",  // 指标悬停数字色
      // ── 区域 · 卡片与工作台 ─────────────────────────────────
      'card-bg': "#ffffff",  // 卡片上底
      'card-bg2': "#faf0f6",  // 卡片下底
      'card-hover': "#fff2f8",  // 卡片悬停底
      'card-bd': "#e4c5d8",  // 卡片描边
      'card-acc': "#d93b7a",  // 卡片主强调
      'card-acc2': "#8b52c7",  // 卡片副强调
      // ── 区域 · 控件与按钮 ─────────────────────────────────
      'ctl-bg': "#fffafd",  // 输入控件底
      'ctl-hover-bg': "#fff4f9",
      'ctl-btn-bg': "#fbe0ec",  // 普通按钮底
      'ctl-btn-a': "0.96",  // 按钮透明度
      'ctl-btn-txt': "#2e1b29",  // 普通按钮字
      'ctl-btn-hover-bg': "#f7c6dc",  // 按钮悬停底
      'ctl-btn-hover-txt': "#170c14",  // 按钮悬停字
      'ctl-bd': "#ddbccc",  // 控件描边
      'ctl-focus': "#d93b7a",  // 输入聚焦框
      'ctl-acc': "#d93b7a",  // 控件交互高亮
      'pri-bg': "#d93b7a",  // 主按钮底色
      'pri-bg2': "#8b52c7",  // 主按钮渐变尾
      'pri-txt': "#fffafd",  // 主按钮字色
      'chip-acc': "#c42f6b",  // 主标签色
      'chip-acc2': "#7c42b8",  // 副标签色
      // ── 区域 · 浮层与弹窗 ─────────────────────────────────
      'pop-bg': "#fffafd",  // 浮层上底
      'pop-bg2': "#f8ecf4",  // 浮层下底
      'pop-bd': "#c996b8",  // 浮层高光框
      'pop-acc': "#d93b7a",  // 浮层/提示强调
      // ── 区域 · 线框与星图 ─────────────────────────────────
      'viz-line': "#d93b7a",  // 线框主轮廓
      'viz-sub': "#b078c9",  // 线框肋线/头像框
      'viz-acc': "#8b52c7",  // 星图/线框激活
      'viz-vio': "#2b1826",  // 星图氛围光
    }
    , extra: ['html[data-theme="minepink"] .card::before,html[data-theme="minepink"] .rcard::before{background:linear-gradient(180deg,#d93b7a 0%,#8b52c7 100%)}','html[data-theme="minepink"] .card:hover::before,html[data-theme="minepink"] .rcard:hover::before{background:linear-gradient(180deg,#ff5c9e 0%,#9d6be8 100%);box-shadow:0 0 10px rgba(217,59,122,.55)}','html[data-theme="minepink"] .term::after{background:linear-gradient(90deg,transparent,#d93b7a,#8b52c7,transparent)}','html[data-theme="minepink"] .brand b{text-shadow:none}','html[data-theme="minepink"] .statbar b{text-shadow:none}'].join('')
  },

  {
    id: "cyber",
    name: "赛博霓虹",
    en: "Cyber",
    scheme: "dark",
    from: "acu-db-theme-dice-cyber.json / 1.0.0",
    note: "从骰子系统主题「赛博霓虹 (Cyber)」移植的数据库本体主题。",
    tokens: {
      // ── 底色 ─────────────────────────────────
      bg: "#060810",  // acu-bg-0 页面底
      bg2: "#0b0f1c",  // acu-bg-3
      bg3: "#090c17",  // acu-bg-2
      panel: "#101628",  // acu-bg-1 卡片
      panel2: "#172038",  // bg-1 提亮 6%
      sunk: "#03050a",  // 凹陷区（输入框/表头）
      hover: "#1d2745",  // acu-bg-2
      'glow-bg': "#101c33",  // acu-bg-3
      shade: "#020306",  // 遮罩
      // ── 描边 ─────────────────────────────────
      line: "#23304d",  // acu-border
      line2: "#265861",  // acu-border-2
      line3: "#182138",  // acu-bg-3
      'sf-line': "#24314a",
      'sf-line2': "#314666",
      // ── 文字 ─────────────────────────────────
      txt: "#f1f5f9",  // acu-text-1
      txt2: "#a4b0c8",  // acu-text-2
      dim: "#6b7896",  // acu-text-3
      'txt-hi': "#f7fafc",  // text-1 提亮
      'on-acc': "#041c24",  // 强调色上的字
      // ── 强调色 ─────────────────────────────────
      acc: "#18e6d5",  // acu-accent
      acc2: "#ff2e88",  // acu-accent-2
      'acc-bd': "#0d7e75",  // accent 压暗
      violet: "#9d6bff",  // acu-accent-2
      // ── 语义色 ─────────────────────────────────
      warn: "#fcee0a",  // acu-warning
      'warn-fg': "#fff799",
      red: "#ff4769",  // acu-danger
      'red-bd': "#782436",
      'red-fg': "#ff8fa3",
      ok: "#2de39f",  // acu-success
      'ok-bd': "#146648",
      'ok-fg': "#7df2c6",
      // ── 形状 ─────────────────────────────────
      radius: "6px",  // acu-radius-lg
      'radius-md': "4px",  // acu-radius-md
      'radius-sm': "3px",  // acu-radius-sm
      shadow: "0 0 15px rgba(0,255,204,0.15), 0 0 0 1px rgba(0, 255, 204, 0.14)",  // acu-shadow + 描边
      // ── 区域 · 画布与外壳 ─────────────────────────────────
      'canvas-bg': "#060810",
      'canvas-bg2': "#04060c",
      'canvas-glow': "#18e6d5",
      'canvas-glow2': "#ff2e88",
      'canvas-glow3': "#3b28cc",
      'canvas-glow-a': "0.16",
      'canvas-glow2-a': "0.14",
      'canvas-glow3-a': "0.10",
      'canvas-grid': "#18e6d5",
      'canvas-grid-a': "0.065",
      'matte-grid-op': "0.48",
      'shell-bg': "#0e1424",
      'shell-bg2': "#060810",
      'shell-bd': "#204057",
      'shell-line': "#18e6d5",
      'matte-shell-bd': "rgba(24,230,213,.30)",
      // ── 区域 · 顶栏 ─────────────────────────────────
      'hd-bg': "#0a0f1d",
      'hd-bg2': "#161028",
      'hd-bg2-a': "0.78",
      'hd-bd': "#223b52",
      'hd-acc': "#18e6d5",
      'hd-acc2': "#ff2e88",
      'hd-glow-a': "0.16",
      'hd-glow2-a': "0.16",
      'hd-txt': "#f5fbff",
      'matte-hd-bd': "rgba(255,46,136,.32)",
      // ── 区域 · 导航轨 ─────────────────────────────────
      'rail-bg': "#070a14",
      'rail-bd': "#242142",
      'rail-acc': "#ff2e88",
      'rail-act-bg': "rgba(255,46,136,.15)",
      'rail-act-txt': "#ff66aa",
      'rail-act-bar': "#ff2e88",
      'matte-rail-bd': "rgba(255,46,136,.24)",
      // ── 区域 · 页签与开关 ─────────────────────────────────
      'tab-bg': "#0e1526",
      'tab-bg-a': "0.78",
      'tab-bd': "#223b52",
      'tab-acc': "#18e6d5",
      'tab-act-bg': "rgba(24,230,213,.16)",
      'tab-act-txt': "#5cf5e8",
      'tab-act-bd': "rgba(24,230,213,.55)",
      'tab-badge-bg': "#ff2e88",
      'tab-badge-txt': "#fff4f9",
      // ── 区域 · 指标条 ─────────────────────────────────
      'stat-bg': "#0d1323",
      'stat-bg2': "#090e1a",
      'stat-bd': "#1e374d",
      'stat-num': "#18e6d5",
      // ── 区域 · 卡片与工作台 ─────────────────────────────────
      'card-bg': "#101628",
      'card-bg2': "#0b101e",
      'card-hover': "#18223d",
      'card-bd': "#1e3a4d",
      'card-acc': "#18e6d5",
      'card-acc2': "#ff2e88",
      'matte-card-bd': "rgba(24,230,213,.28)",
      // ── 区域 · 控件与按钮 ─────────────────────────────────
      'ctl-bg': "#05070e",
      'ctl-btn-bg': "#141c33",
      'ctl-btn-a': "0.88",
      'ctl-btn-txt': "#e5eef7",
      'ctl-btn-hover-bg': "#21284a",
      'ctl-btn-hover-txt': "#18e6d5",
      'ctl-bd': "#233c54",
      'ctl-focus': "#18e6d5",
      'ctl-acc': "#18e6d5",
      'matte-ctl-bd': "rgba(24,230,213,.22)",
      'pri-bg': "#ff2e88",
      'pri-bg2': "#9d35ff",
      'pri-txt': "#ffffff",
      'pri-sheen': "0.12",
      // ── 区域 · 浮层与弹窗 ─────────────────────────────────
      'pop-bg': "#0f1526",
      'pop-bg2': "#070a12",
      'pop-bd': "#18e6d5",
      'pop-acc': "#18e6d5",
      'matte-pop-bd': "rgba(24,230,213,.42)"
    }
    , extra: ['html[data-theme="cyber"] .card::before,html[data-theme="cyber"] .rcard::before{background:linear-gradient(180deg,#18e6d5 0%,#ff2e88 100%)}','html[data-theme="cyber"] .term::after{background:linear-gradient(90deg,transparent,#18e6d5,#ff2e88,transparent)}','html[data-theme="cyber"] .btn.pri{border-color:rgba(24,230,213,.38)}'].join('')
  },

  {
    id: "educational",
    name: "学习资料",
    en: "Educational",
    scheme: "dark",
    from: "acu-db-theme-dice-educational.json / 1.0.0",
    note: "从骰子系统主题「学习资料 (Educational)」移植的数据库本体主题。",
    tokens: {
      // ── 底色 ─────────────────────────────────
      bg: "#080808",  // acu-bg-0 页面底
      bg2: "#111111",  // acu-bg-3
      bg3: "#0d0d0d",  // acu-bg-2
      panel: "#161616",  // acu-bg-1 卡片
      panel2: "#202020",  // bg-1 提亮 6%
      sunk: "#040404",  // 凹陷区（输入框/表头）
      hover: "#282828",  // acu-bg-2
      'glow-bg': "#261908",  // acu-bg-3
      shade: "#030303",  // 遮罩
      // ── 描边 ─────────────────────────────────
      line: "#282828",  // acu-border
      line2: "#383838",  // acu-border-2
      line3: "#1e1e1e",  // acu-bg-3
      'sf-line': "#2a2a2a",
      'sf-line2': "#3b3b3b",
      // ── 文字 ─────────────────────────────────
      txt: "#f2f2f2",  // acu-text-1
      txt2: "#b3b3b3",  // acu-text-2
      dim: "#757575",  // acu-text-3
      'txt-hi': "#ffffff",  // text-1 提亮
      'on-acc': "#140b00",  // 强调色上的字
      ink: "#f2f2f2",
      'ink-hi': "#ffffff",
      ink2: "#b3b3b3",
      ink3: "#757575",
      // ── 强调色 ─────────────────────────────────
      acc: "#ff9000",  // acu-accent
      acc2: "#f2f2f2",  // acu-accent-2
      'acc-bd': "#8c4f00",  // accent 压暗
      violet: "#b48eff",  // acu-accent-2
      cool: "#ffffff",
      // ── 语义色 ─────────────────────────────────
      warn: "#f5c842",  // acu-warning
      'warn-fg': "#ffe28a",
      red: "#f25555",  // acu-danger
      'red-bd': "#712b2b",
      'red-fg': "#f68888",
      ok: "#34c78a",  // acu-success
      'ok-bd': "#1c5e42",
      'ok-fg': "#71d8ad",
      // ── 形状 ─────────────────────────────────
      radius: "8px",  // acu-radius-lg
      'radius-md': "6px",  // acu-radius-md
      'radius-sm': "4px",  // acu-radius-sm
      shadow: "0 8px 32px rgba(0,0,0,0.6), 0 0 0 1px rgba(255, 153, 0, 0.14)",  // acu-shadow + 描边
      // ── 区域 · 画布与外壳 ─────────────────────────────────
      'canvas-bg': "#070707",
      'canvas-bg2': "#030303",
      'canvas-glow': "#ff9000",
      'canvas-glow2': "#d8d8d8",
      'canvas-glow3': "#ff9000",
      'canvas-glow-a': "0.12",
      'canvas-glow2-a': "0.05",
      'canvas-glow3-a': "0.05",
      'canvas-grid': "#a0a0a0",
      'canvas-grid-a': "0.045",
      'shell-bg': "#131313",
      'shell-bg2': "#090909",
      'shell-bd': "#2c2c2c",
      'shell-line': "#ff9000",
      // ── 区域 · 顶栏 ─────────────────────────────────
      'hd-bg': "#0f0f0f",
      'hd-bg2': "#171717",
      'hd-bg2-a': "0.75",
      'hd-bd': "#2a2a2a",
      'hd-acc': "#ff9000",
      'hd-acc2': "#f2f2f2",
      'hd-glow-a': "0.10",
      'hd-glow2-a': "0.04",
      'hd-txt': "#ffffff",
      // ── 区域 · 导航轨 ─────────────────────────────────
      'rail-bg': "#0a0a0a",
      'rail-bd': "#242424",
      'rail-acc': "#ff9000",
      'rail-act-bg': "#241806",
      'rail-act-txt': "#ffa326",
      // ── 区域 · 页签与开关 ─────────────────────────────────
      'tab-bg': "#171717",
      'tab-bg-a': "0.90",
      'tab-bd': "#323232",
      'tab-txt': "#c4c4c4",
      'tab-hover-bg': "#242424",
      'tab-acc': "#ff9000",
      'tab-act-bg': "#ff9000",
      'tab-act-txt': "#0d0800",
      'tab-act-bd': "#ff9000",
      'tab-act-sheen': "0.02",
      'tab-act-rim': "0.16",
      'tab-on-txt': "#0d0800",
      'tab-badge-bg': "#ff9000",
      'tab-badge-txt': "#0d0800",
      'tab-badge-bd': "#ff9000",
      'tab-act-badge-bg': "#111111",
      'tab-act-badge-txt': "#ff9000",
      'tab-act-badge-bd': "#111111",
      'tab-badge-idle-bg': "#222222",
      'tab-badge-idle-txt': "#9e9e9e",
      // ── 区域 · 指标条 ─────────────────────────────────
      'stat-bg': "#131313",
      'stat-bg2': "#0d0d0d",
      'stat-bd': "#2a2a2a",
      'stat-lbl': "#8e8e8e",
      'stat-num': "#ffffff",
      // ── 区域 · 卡片与工作台 ─────────────────────────────────
      'card-bg': "#161616",
      'card-bg2': "#111111",
      'card-hover': "#1f1f1f",
      'card-bd': "#2a2a2a",
      'card-acc': "#ff9000",
      'card-acc2': "#f2f2f2",
      // ── 区域 · 控件与按钮 ─────────────────────────────────
      'ctl-bg': "#0b0b0b",
      'ctl-btn-bg': "#1f1f1f",
      'ctl-btn-a': "0.92",
      'ctl-btn-txt': "#f2f2f2",
      'ctl-btn-hover-bg': "#2b2b2b",
      'ctl-btn-hover-txt': "#ff9000",
      'ctl-bd': "#363636",
      'ctl-focus': "#ff9000",
      'ctl-acc': "#ff9000",
      'pri-bg': "#ff9000",
      'pri-bg2': "#ffa826",
      'pri-txt': "#0d0800",
      'pri-sheen': "0.06",
      // ── 区域 · 浮层与弹窗 ─────────────────────────────────
      'pop-bg': "#161616",
      'pop-bg2': "#0d0d0d",
      'pop-bd': "#3e3e3e",
      'pop-acc': "#ff9000"
    }
  }
];

/* 需要派生 -rgb 的判断：只有纯色 hex 才有通道值 */
var ZB_THEME_HEX = /^#[0-9a-f]{6}$/i;

function zbHexToRgb(hex) {
  var h = String(hex).replace('#', '');
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)].join(',');
}

/**
 * 生成一个主题的 token 覆盖样式。
 * scope 传 ':root'（面板）或 '#zb-term-float'（悬浮窗外壳）。
 * 只输出 token 覆盖，不含 extra —— extra 是面板专属，注入主页面会污染酒馆样式。
 */
function zbThemeTokens(theme, scope) {
  var t = theme || {};
  var tokens = t.tokens || {};
  var out = [];
  for (var k in tokens) {
    if (!Object.prototype.hasOwnProperty.call(tokens, k)) continue;
    var v = tokens[k];
    if (k === 'radius' || k === 'radius-md' || k === 'radius-sm') out.push('--th-' + k + ':' + v);
    out.push('--' + k + ':' + v);
    if (ZB_THEME_HEX.test(v)) out.push('--' + k + '-rgb:' + zbHexToRgb(v));
  }
  if (!out.length) return '';
  return (scope || ':root') + '{' + out.join(';') + '}';
}

function zbThemeById(id) {
  for (var i = 0; i < ZB_THEMES.length; i++) {
    var t = ZB_THEMES[i];
    if (t && t.id === id) return t;
  }
  return ZB_THEMES[0] || { id: 'tactical', name: '战术绿', tokens: {} };
}

/* 手工定过色的三套：菜单球直接显示这三个色。
   它们的底衬是特意压暗的，下面的推算法会再掺强调色把它提亮，就不是这个色了。 */
var ZB_SWATCH = {
    tactical: ['#161c1a', '#7c968b', '#5ce656'],
    cyber: ['#101628', '#ff2e88', '#18e6d5'],
    educational: ['#161616', '#f2f2f2', '#ff9000'],
    minepink: ['#fff8fc', '#8b52c7', '#d93b7a'],
    vice: ['#171526', '#ff8a47', '#ff5789'],
    jiangzi: ['#451a27', '#bce5d6', '#f2d26b'],
    berrycream: ['#fff6f1', '#bf4265', '#34664b']
  };

/* 主题选择器上显示的三个色块：底衬 / 副色 / 主色。
   以前取的是 bg 与 panel，可六套里五套的这两个值都贴着纯黑——cyber 是
   #0a0a0a 与 #000000，educational、terminal 干脆两个 #000000——画出来是两个
   看不出差别的黑洞，一排看下来只有第三个球有信息量，所以整排颜色显得不对劲。
   现在底衬 = panel 掺 26% 自己的强调色：既保住深色底的印象，又让每套主题的
   底一眼分得开；副色从主题真的在用的颜色里挑，挑不到就退到内置默认。 */
function zbSwatchRgb(hex) {
  var h = String(hex).replace('#', '');
  if (h.length === 3) {
    h = h.charAt(0) + h.charAt(0) + h.charAt(1) + h.charAt(1) + h.charAt(2) + h.charAt(2);
  }
  return [parseInt(h.slice(0, 2), 16) || 0, parseInt(h.slice(2, 4), 16) || 0,
    parseInt(h.slice(4, 6), 16) || 0];
}

/* 两色混合：w=0 出 a，w=1 出 b */
function zbSwatchMix(a, b, w) {
  var x = zbSwatchRgb(a), y = zbSwatchRgb(b), out = [];
  for (var i = 0; i < 3; i++) {
    out.push(('0' + Math.round(x[i] + (y[i] - x[i]) * w).toString(16)).slice(-2));
  }
  return '#' + out.join('');
}

/* 两色的 RGB 直线距离，只用来判断这两个球看起来是不是同一个颜色 */
function zbSwatchDist(a, b) {
  var x = zbSwatchRgb(a), y = zbSwatchRgb(b), s = 0;
  for (var i = 0; i < 3; i++) s += (x[i] - y[i]) * (x[i] - y[i]);
  return Math.round(Math.sqrt(s));
}

function zbSwatchMax(hex) {
  var c = zbSwatchRgb(hex);
  return Math.max(c[0], c[1], c[2]);
}

function zbThemeSwatch(theme) {
  var fixed = theme && ZB_SWATCH[theme.id];
  if (fixed) return fixed.slice();
  var k = (theme && theme.tokens) || {};
  var acc = ZB_THEME_HEX.test(k.acc || '') ? k.acc : '#3ee0c8';
  var base = ZB_THEME_HEX.test(k.panel || '') ? k.panel
    : (ZB_THEME_HEX.test(k.bg || '') ? k.bg : '#0d1720');
  /* 底衬：掺 26% 强调色还压在最暗处（cyber 的 panel 就是纯黑），就再往强调色
     那边多掺一档，最多掺到 50%。这一条是为了保证底衬那个球不会又塌成黑点。 */
  var w = 0.26, tone = zbSwatchMix(base, acc, w);
  while (w < 0.5 && zbSwatchMax(tone) < 80) {
    w += 0.06;
    tone = zbSwatchMix(base, acc, w);
  }
  /* 副色候选按主题里真会出现在界面上的顺序排：第二强调 → 紫 → 警示（资金和价格
     就是这个色）→ 成功 → 次级文字。与主色差不到 72 的跳过，否则又是一个看不出
     区别的球；全都太近就退回内置默认的 acc2。 */
  var sec = '#159f96';
  var order = [k.acc2, k.violet, k.warn, k.ok, k.txt2];
  for (var i = 0; i < order.length; i++) {
    var c = order[i];
    if (c && ZB_THEME_HEX.test(c) && zbSwatchDist(c, acc) >= 72) { sec = c; break; }
  }
  return [tone, sec, acc];
}

