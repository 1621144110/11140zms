/* ════════════════════════════════════════════════════════════════
   主题注册表 · 三主题旗舰版（ZB_THEMES）
   ----------------------------------------------------------------
   · 3 套精选主题（2 深 + 1 浅）：
       1. obsidian    — 曜石鎏金（默认深色：火山曜石 + 香槟鎏金）
       2. porcelain   — 宣纸青瓷（清雅浅色：未漂白和纸 + 宋瓷青釉）
       3. pixel-bloom — 像素绽放（潮玩波普：粉薄荷像素抖动外框 + 深石板大圆角暗核）
   · 材质系统已完全取消，所有层次、描边与光影均由基础视觉系统统一承载。
   · token 名直接对应 CSS 变量 --<name>；6 位 hex 自动派生 --<name>-rgb。
   ════════════════════════════════════════════════════════════════ */

var ZB_THEME_COMMON_CSS = [
  '.sk-up,.sk-spark svg.sp-up,.idx-v.up,.fx-pos .c b.up,.fx-wallet b.up{color:var(--mkt-up);text-shadow:none}',
  '.sk-dn,.sk-spark svg.sp-dn,.idx-v.dn,.fx-pos .c b.dn,.fx-wallet b.dn{color:var(--mkt-dn);text-shadow:none}',
  '.idx-pct.up{color:var(--mkt-up);background:rgba(var(--mkt-up-rgb),.10);border-color:rgba(var(--mkt-up-rgb),.32)}',
  '.idx-pct.dn{color:var(--mkt-dn);background:rgba(var(--mkt-dn-rgb),.10);border-color:rgba(var(--mkt-dn-rgb),.32)}',
  '.idx-ft .ad i.bu{background:var(--mkt-up)}',
  '.idx-ft .ad i.bd{background:var(--mkt-dn)}',
  '.fx-act .btn.fx-short,.fx-act .btn.fx-short:hover{color:var(--on-acc)}',
  '.stk-macro .mc.war .mbar i{background:var(--red)}',
  '.stk-macro .mc.mag .mbar i{background:var(--cool)}',
  '.stk-macro .mc.gre .mbar i{background:var(--violet)}',
  '.stk-macro .mc.har .mbar i{background:var(--ok)}'
].join('\n');

var ZB_PB_DITHER = 'url("data:image/svg+xml,%3Csvg%20xmlns=%22http://www.w3.org/2000/svg%22%20width=%22216%22%20height=%22432%22%20viewBox=%220%200%2012%2024%22%20shape-rendering=%22crispEdges%22%3E%3Crect%20width=%2212%22%20height=%2224%22%20fill=%22%23FFA8D8%22/%3E%3Cpath%20fill=%22%239FF3E6%22%20d=%22M5%205h1v1h-1zM11%205h1v1h-1zM0%206h1v1h-1zM2%206h1v1h-1zM4%206h1v1h-1zM8%206h1v1h-1zM1%207h1v1h-1zM3%207h1v1h-1zM5%207h1v1h-1zM7%207h1v1h-1zM9%207h1v1h-1zM11%207h1v1h-1zM0%208h1v1h-1zM2%208h1v1h-1zM4%208h1v1h-1zM6%208h1v1h-1zM8%208h1v1h-1zM10%208h1v1h-1zM1%209h1v1h-1zM3%209h1v1h-1zM5%209h1v1h-1zM7%209h1v1h-1zM9%209h1v1h-1zM11%209h1v1h-1zM0%2010h1v1h-1zM2%2010h1v1h-1zM4%2010h1v1h-1zM6%2010h1v1h-1zM8%2010h1v1h-1zM10%2010h1v1h-1zM1%2011h1v1h-1zM3%2011h1v1h-1zM5%2011h1v1h-1zM7%2011h1v1h-1zM9%2011h1v1h-1zM11%2011h1v1h-1zM0%2012h1v1h-1zM2%2012h1v1h-1zM4%2012h1v1h-1zM6%2012h1v1h-1zM8%2012h1v1h-1zM10%2012h1v1h-1zM1%2013h1v1h-1zM3%2013h1v1h-1zM5%2013h1v1h-1zM7%2013h1v1h-1zM9%2013h1v1h-1zM11%2013h1v1h-1zM0%2014h1v1h-1zM2%2014h1v1h-1zM4%2014h1v1h-1zM6%2014h1v1h-1zM8%2014h1v1h-1zM10%2014h2v1h-2zM0%2015h6v1h-6zM7%2015h5v1h-5zM0%2016h12v8h-12z%22/%3E%3C/svg%3E")';

var ZB_THEMES = [
  /* ── 1. 曜石鎏金（默认深色） ───────────────────────────────── */
  {
    id: 'obsidian',
    name: '曜石鎏金',
    en: 'Obsidian & Champagne',
    scheme: 'dark',
    note: '火山曜石深底 + 香槟鎏金主调 + 钛白字阶与冷铂金辅助，精密仪器质感',
    tokens: {
      // 底色阶梯
      'font-display': '"SF Pro Display","Segoe UI Variable Display","PingFang SC","Noto Sans SC",system-ui,sans-serif',
      bg: '#0b0c10',
      bg2: '#11131a',
      bg3: '#0d0f14',
      panel: '#151821',
      panel2: '#1d212d',
      sunk: '#08090d',
      hover: '#252a38',
      'glow-bg': '#1f1b13',
      shade: '#040507',
      // 描边阶梯
      line: '#252a36',
      line2: '#343b4c',
      line3: '#1b1f29',
      'sf-line': '#252a36',
      'sf-line2': '#363e50',
      // 文字阶梯（中性钛白）
      txt: '#e6e9f0',
      txt2: '#98a1b3',
      dim: '#838ea3',
      ph: '#525b6e',
      'txt-hi': '#f7f9fc',
      'on-acc': '#141008',
      // 强调与语义色
      acc: '#e2b974',
      acc2: '#8fa3bf',
      'acc-bd': '#7a5f32',
      cool: '#7cc7d9',
      warn: '#f0b85c',
      'warn-fg': '#f6dfb0',
      red: '#e8636f',
      'red-bd': '#5c222b',
      'red-fg': '#f5a3ab',
      'red-fg3': '#85303c',
      ok: '#52c79a',
      'ok-bd': '#1f5944',
      'ok-fg': '#a4e8cc',
      'mkt-up': '#e86875',
      'mkt-dn': '#4bc498',
      violet: '#a896e8',
      // 形状
      radius: '10px',
      'radius-md': '8px',
      'radius-sm': '6px',
      // 区域槽位
      'canvas-bg': '#0b0c10',
      'canvas-bg2': '#08090d',
      'canvas-glow': '#e2b974',
      'canvas-glow-a': '0.11',
      'canvas-glow2': '#7cc7d9',
      'canvas-glow2-a': '0.08',
      'canvas-glow3': '#a896e8',
      'canvas-glow3-a': '0.05',
      'canvas-grid': '#e2b974',
      'canvas-grid-a': '0.028',
      'shell-bg': '#141720',
      'shell-bg2': '#0c0e13',
      'shell-bd': '#2b3140',
      'shell-line': '#e2b974',
      'hd-bg': '#10121a',
      'hd-bg2': '#151822',
      'hd-bg2-a': '0.55',
      'hd-bd': '#252a36',
      'hd-txt': '#f7f9fc',
      'hd-acc': '#e2b974',
      'hd-acc2': '#8fa3bf',
      'hd-glow-a': '0.07',
      'hd-glow2-a': '0.03',
      'rail-bg': '#0c0e13',
      'rail-bd': '#222733',
      'rail-txt': '#8c96a8',
      'rail-acc': '#e2b974',
      'rail-hover-txt': '#f7f9fc',
      'rail-act-txt': '#f5d493',
      'tab-bg': '#12151e',
      'tab-bg-a': '0.80',
      'tab-bd': '#2a303f',
      'tab-txt': '#98a1b3',
      'tab-acc': '#e2b974',
      'tab-act-txt': '#f5d493',
      'tab-badge-bg': '#e2b974',
      'tab-badge-txt': '#141008',
      'stat-bg': '#181c26',
      'stat-bg2': '#11141c',
      'stat-bd': '#282e3c',
      'stat-lbl': '#7c8699',
      'stat-num': '#e2b974',
      'card-bg': '#151821',
      'card-hover': '#1d2230',
      'card-bd': '#272d3b',
      'ctl-bg': '#0e1017',
      'ctl-bd': '#2d3444',
      'ctl-acc': '#e2b974',
      'ctl-focus': '#e2b974',
      'ctl-btn-bg': '#1b1f2b',
      'ctl-btn-a': '0.84',
      'ctl-btn-txt': '#e6e9f0',
      'pri-bg': '#e2b974',
      'pri-bg2': '#cfa052',
      'pri-txt': '#141008',
      'pop-bg': '#171b25',
      'pop-bg2': '#10131b',
      'pop-bd': '#343c4e',
      'pop-acc': '#e2b974',
      'viz-bg': '#0d0f15',
      'viz-acc': '#e2b974',
      'viz-acc2': '#7cc7d9'
    },
    extra: ZB_THEME_COMMON_CSS
  },

  /* ── 2. 宣纸青瓷（清雅浅色） ───────────────────────────────── */
  {
    id: 'porcelain',
    name: '宣纸青瓷',
    en: 'Porcelain & Celadon',
    scheme: 'light',
    note: '未漂白和纸暖白 + 宋瓷青釉主调 + 柿红点缀与墨石字阶，清雅通透',
    tokens: {
      'font-display': '"Songti SC","Noto Serif SC","STSong","SimSun",Georgia,serif',
      bg: '#f4f1ea',
      bg2: '#faf8f3',
      bg3: '#ede8de',
      panel: '#fcfbf8',
      panel2: '#f1ede4',
      sunk: '#eae4d8',
      hover: '#e6e0d3',
      'glow-bg': '#e5f0ec',
      shade: '#2b2924',
      line: '#ddd6c8',
      line2: '#ccc3b2',
      line3: '#e7e1d5',
      'sf-line': '#ddd6c8',
      'sf-line2': '#c9bfae',
      txt: '#232927',
      txt2: '#55615d',
      dim: '#5a6661',
      ph: '#939d98',
      'txt-hi': '#121715',
      'on-acc': '#ffffff',
      acc: '#297866',
      acc2: '#bf5e39',
      'acc-bd': '#1d574a',
      cool: '#366f8c',
      warn: '#8f5c14',
      'warn-fg': '#7a4e10',
      red: '#c9404b',
      'red-bd': '#e8b5b9',
      'red-fg': '#a62d37',
      'red-fg3': '#d98c92',
      ok: '#287d5b',
      'ok-bd': '#a8d9c5',
      'ok-fg': '#1d6146',
      'mkt-up': '#c9404b',
      'mkt-dn': '#247d5a',
      violet: '#6e58ad',
      radius: '10px',
      'radius-md': '8px',
      'radius-sm': '6px',
      'canvas-bg': '#f4f1ea',
      'canvas-bg2': '#ebe6db',
      'canvas-glow': '#297866',
      'canvas-glow-a': '0.09',
      'canvas-glow2': '#bf5e39',
      'canvas-glow2-a': '0.07',
      'canvas-glow3': '#366f8c',
      'canvas-glow3-a': '0.05',
      'canvas-grid': '#297866',
      'canvas-grid-a': '0.032',
      'shell-bg': '#fcfbf8',
      'shell-bg2': '#f3efe7',
      'shell-bd': '#d6cebe',
      'shell-line': '#297866',
      'hd-bg': '#f7f4ec',
      'hd-bg2': '#efeae0',
      'hd-bg2-a': '0.85',
      'hd-bd': '#dbd3c4',
      'hd-txt': '#121715',
      'hd-acc': '#297866',
      'hd-acc2': '#bf5e39',
      'hd-glow-a': '0.06',
      'hd-glow2-a': '0.04',
      'rail-bg': '#efeae0',
      'rail-bd': '#dcd4c6',
      'rail-txt': '#586460',
      'rail-acc': '#297866',
      'rail-hover-txt': '#121715',
      'rail-act-txt': '#1d5e4f',
      'tab-bg': '#ffffff',
      'tab-bg-a': '0.90',
      'tab-bd': '#d6cebe',
      'tab-txt': '#55615d',
      'tab-acc': '#297866',
      'tab-act-txt': '#1d5e4f',
      'tab-badge-bg': '#297866',
      'tab-badge-txt': '#ffffff',
      'stat-bg': '#ffffff',
      'stat-bg2': '#f5f2ea',
      'stat-bd': '#dad2c3',
      'stat-lbl': '#6d7873',
      'stat-num': '#297866',
      'card-bg': '#ffffff',
      'card-hover': '#f7f4ec',
      'card-bd': '#ded7c9',
      'ctl-bg': '#ffffff',
      'ctl-bd': '#cfc7b7',
      'ctl-acc': '#297866',
      'ctl-focus': '#297866',
      'ctl-btn-bg': '#ffffff',
      'ctl-btn-a': '0.96',
      'ctl-btn-txt': '#232927',
      'pri-bg': '#297866',
      'pri-bg2': '#1f6152',
      'pri-txt': '#ffffff',
      'pop-bg': '#ffffff',
      'pop-bg2': '#f7f4ec',
      'pop-bd': '#ccc3b2',
      'pop-acc': '#297866',
      'viz-bg': '#f7f4ec',
      'viz-acc': '#297866',
      'viz-acc2': '#bf5e39'
    },
    extra: ZB_THEME_COMMON_CSS + '\n' + [
      'html[data-scheme="light"]{color-scheme:light;--ink:var(--txt);--ink-hi:var(--txt-hi);--ink2:var(--txt2);--ink3:var(--dim)}',
      'html[data-scheme="light"] select,html[data-scheme="light"] input[type="checkbox"],html[data-scheme="light"] input[type="radio"]{color-scheme:light}',
      'html[data-scheme="light"] .brand b,html[data-scheme="light"] .cash b,html[data-scheme="light"] .statbar b{text-shadow:none}',
      'html[data-scheme="light"] .chip.acc2{color:var(--acc2);background:rgba(var(--acc2-rgb),.10);border-color:rgba(var(--acc2-rgb),.32)}',
      'html[data-scheme="light"] .term{box-shadow:0 24px 60px -28px rgba(var(--shade-rgb),.22),0 0 0 1px rgba(var(--acc-rgb),.08)}'
    ].join('\n')
  },

  /* ── 3. 像素绽放（潮玩波普：粉薄荷像素抖动外框 + 深石板暗核） ── */
  {
    id: 'pixel-bloom',
    name: '像素绽放',
    en: 'Pixel Bloom',
    scheme: 'dark',
    note: '粉薄荷棋盘格像素抖动外框 + 深石板大圆角暗卡 + 泡泡糖粉与薄荷青点缀',
    tokens: {
      'font-display': '"SF Pro Rounded","PingFang SC","Hiragino Sans GB","Noto Sans SC",ui-rounded,system-ui,sans-serif',
      bg: '#141c22',
      bg2: '#1a242c',
      bg3: '#11181d',
      panel: '#1e2a33',
      panel2: '#26343f',
      sunk: '#12191f',
      hover: '#2e3e4b',
      'glow-bg': '#24202c',
      shade: '#070a0d',
      line: '#2d3c47',
      line2: '#3d4f5c',
      line3: '#222f39',
      'sf-line': '#2d3c47',
      'sf-line2': '#3e505e',
      txt: '#f2f5f7',
      txt2: '#a7b3bc',
      dim: '#8897a3',
      ph: '#6e7c87',
      'txt-hi': '#ffffff',
      'on-acc': '#0e1114',
      acc: '#ffa8d8',
      acc2: '#9ff3e6',
      'acc-bd': '#8c4e73',
      cool: '#9ff3e6',
      warn: '#f5c469',
      'warn-fg': '#fbe4b4',
      red: '#ff7a9c',
      'red-bd': '#6e2a42',
      'red-fg': '#ffb8ca',
      'red-fg3': '#9e405d',
      ok: '#6be6c7',
      'ok-bd': '#1f6655',
      'ok-fg': '#b8f7e7',
      'mkt-up': '#ff7ba8',
      'mkt-dn': '#6debd2',
      violet: '#c4a8ff',
      radius: '20px',
      'radius-md': '14px',
      'radius-sm': '10px',
      'canvas-bg': '#ffa8d8',
      'canvas-bg2': '#9ff3e6',
      'canvas-glow': '#ffa8d8',
      'canvas-glow-a': '0',
      'canvas-glow2': '#9ff3e6',
      'canvas-glow2-a': '0',
      'canvas-glow3': '#ffa8d8',
      'canvas-glow3-a': '0',
      'canvas-grid': '#ffa8d8',
      'canvas-grid-a': '0',
      'shell-bg': '#1e2a33',
      'shell-bg2': '#172128',
      'shell-bd': '#2d3c47',
      'shell-line': '#ffa8d8',
      'hd-bg': '#18222a',
      'hd-bg2': '#1e2a33',
      'hd-bg2-a': '0.92',
      'hd-bd': '#2d3c47',
      'hd-txt': '#f2f5f7',
      'hd-acc': '#ffa8d8',
      'hd-acc2': '#9ff3e6',
      'hd-glow-a': '0.06',
      'hd-glow2-a': '0.04',
      'rail-bg': '#162027',
      'rail-bd': '#283640',
      'rail-txt': '#8c9ba6',
      'rail-acc': '#ffa8d8',
      'rail-hover-txt': '#ffffff',
      'rail-act-txt': '#ffa8d8',
      'tab-bg': '#26343f',
      'tab-bg-a': '0.88',
      'tab-bd': '#384a57',
      'tab-txt': '#a7b3bc',
      'tab-acc': '#ffa8d8',
      'tab-act-txt': '#ffa8d8',
      'tab-badge-bg': '#9ff3e6',
      'tab-badge-txt': '#0e1114',
      'stat-bg': '#26343f',
      'stat-bg2': '#1e2a33',
      'stat-bd': '#354654',
      'stat-lbl': '#8897a3',
      'stat-num': '#ffa8d8',
      'card-bg': '#23303a',
      'card-hover': '#2b3b47',
      'card-bd': '#334552',
      'ctl-bg': '#1a252d',
      'ctl-bd': '#354754',
      'ctl-acc': '#ffa8d8',
      'ctl-focus': '#ffa8d8',
      'ctl-btn-bg': '#26343f',
      'ctl-btn-a': '0.92',
      'ctl-btn-txt': '#f2f5f7',
      'pri-bg': '#0e1114',
      'pri-bg2': '#1a2128',
      'pri-txt': '#ffffff',
      'pop-bg': '#1e2a33',
      'pop-bg2': '#162027',
      'pop-bd': '#3b4e5c',
      'pop-acc': '#ffa8d8',
      'viz-bg': '#141c22',
      'viz-acc': '#ffa8d8',
      'viz-acc2': '#9ff3e6'
    },
    extra: ZB_THEME_COMMON_CSS + '\n' + [
      'html[data-theme="pixel-bloom"] body{background-color:#9ff3e6;background-image:' + ZB_PB_DITHER + ';background-size:216px 432px;background-repeat:repeat-x;background-position:top left}',
      'html[data-theme="pixel-bloom"] body::before{display:none}',
      'html[data-theme="pixel-bloom"] .term{border:none;border-radius:24px;background:#1e2a33;box-shadow:0 20px 44px -12px rgba(14,17,20,.46);overflow:hidden}',
      'html[data-theme="pixel-bloom"] .term::after{display:none}',
      'html.zb-float[data-theme="pixel-bloom"] body{padding:10px !important;background-color:#9ff3e6 !important;background-image:' + ZB_PB_DITHER + ' !important;background-size:216px 432px !important;background-repeat:repeat-x !important;background-position:top left !important}',
      'html.zb-float[data-theme="pixel-bloom"] .term{border:none !important;border-radius:20px !important;background:#1e2a33 !important;box-shadow:0 12px 28px -8px rgba(14,17,20,.42) !important;overflow:hidden}',
      '@media (max-width:599px){html.zb-float[data-theme="pixel-bloom"] body{padding:6px !important}html.zb-float[data-theme="pixel-bloom"] .term{border-radius:16px !important}}',
      'html[data-theme="pixel-bloom"] .btn.pri{border-radius:999px;background:#0e1114;border-color:#0e1114;color:#ffffff;font-weight:700}',
      'html[data-theme="pixel-bloom"] .btn.pri:hover{background:#1b2229;border-color:#ffa8d8;box-shadow:0 0 0 2px rgba(255,168,216,.28)}',
      'html[data-theme="pixel-bloom"] .ctr[aria-selected="true"]{border-radius:14px;box-shadow:inset 0 0 0 1.5px var(--acc);background:rgba(255,168,216,.14)}',
      'html[data-theme="pixel-bloom"] .tab[aria-selected="true"]{border-color:#ffa8d8;background:rgba(255,168,216,.16);color:#ffa8d8}',
      'html[data-theme="pixel-bloom"] .tbadge,html[data-theme="pixel-bloom"] .nbadge{background:#9ff3e6;color:#0e1114;border-color:transparent;font-weight:700}'
    ].join('\n')
  }
];

/* ---------- 令牌编译与查表 helpers ---------- */
var ZB_THEME_HEX = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i;

function zbHexToRgb(hex) {
  var h = String(hex || '').replace('#', '');
  if (h.length === 3) {
    h = h.charAt(0) + h.charAt(0) + h.charAt(1) + h.charAt(1) + h.charAt(2) + h.charAt(2);
  }
  return [
    parseInt(h.slice(0, 2), 16) || 0,
    parseInt(h.slice(2, 4), 16) || 0,
    parseInt(h.slice(4, 6), 16) || 0
  ].join(',');
}

function zbThemeTokens(theme, scope) {
  var tk = (theme && theme.tokens) || {};
  var out = [];
  for (var k in tk) {
    if (!Object.prototype.hasOwnProperty.call(tk, k)) continue;
    var v = tk[k];
    if (v === undefined || v === null || v === '') continue;
    v = String(v);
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
  return ZB_THEMES[0] || { id: 'obsidian', name: '曜石鎏金', scheme: 'dark', tokens: {} };
}

var ZB_SWATCH = {
  obsidian:      ['#151821', '#8fa3bf', '#e2b974'],
  porcelain:     ['#f4f1ea', '#bf5e39', '#297866'],
  'pixel-bloom': ['#ffa8d8', '#9ff3e6', '#1e2a33']
};

function zbThemeSwatch(theme) {
  var fixed = theme && ZB_SWATCH[theme.id];
  if (fixed) return fixed.slice();
  var k = (theme && theme.tokens) || {};
  return [k.panel || '#151821', k.acc2 || '#8fa3bf', k.acc || '#e2b974'];
}
