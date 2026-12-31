/* ====================== 界面投放 ====================== */
const PANEL_HTML = __ZB_PANEL_HTML__;
const FLOAT_ID = 'zb-term-float';
const FLOAT_STYLE_ID = 'zb-term-float-style';
const FAB_ID = 'zb-term-fab';
const FAB_STYLE_ID = 'zb-term-fab-style';
const FAB_SIZE = 48;
const FAB_DOCK_W = 20;
const FAB_DOCK_H = 56;
const FAB_EDGE_GAP = 32;
const FAB_DOCK_DELAY = 1000;
const HANDOFF_KEY = '__ZB_ENGINE_HANDOFF__';

/* ---------- iframe 消息桥（协议 v1） ----------
   外壳（本文件，跑在酒馆主页面）与面板（跑在 srcdoc iframe 里）之间只有两条消息：
   面板推状态上来给标题栏那三个「显示屏」，外壳推命令下去开关主题/风格菜单。

   以前两侧只认一个 __zb 字段，目标源一律 '*'——东西是能跑，但任何拿到 iframe
   引用的脚本都能往里灌命令，外壳也分不清这条状态到底是不是自家面板发的。
   这里按「不信任任何消息」重写：信道名、协议版本、每会话一个随机令牌、
   类型白名单、负载形状逐项核对，来源方必须是自家那个 iframe。
   同源 srcdoc 本来就不该有外来消息，这道校验是为了让「不该有」变成「进不来」，
   不是为了修一个已经发生的漏洞。 */
const BRIDGE_CHANNEL = 'zb-assistant';
const BRIDGE_VERSION = 1;
/* 类型只有两类：面板→外壳的 state，外壳→面板的 cmd。 */
const BRIDGE_STATE = 'state';
const BRIDGE_FULL = 'full';        // 面板 → 外壳：Esc 要退出「铺满视口」的全屏
const BRIDGE_CMD = 'cmd';
/* 面板能执行的命令白名单。不在这张表里的一律丢弃。 */
const BRIDGE_CMDS = ['theme', 'style', 'state', 'ready', 'softRefresh'];

/* 每会话一个随机令牌：令牌只经 srcdoc 的 prelude 交给面板自己，
   宿主页面里别的脚本拿不到，于是「知道信道名」也不足以伪造消息。 */
function bridgeToken() {
  try {
    const c = window.crypto || window.msCrypto;
    const a = new Uint32Array(4);
    c.getRandomValues(a);
    return Array.prototype.map.call(a, function (x) {
      return ('00000000' + x.toString(16)).slice(-8);
    }).join('');
  } catch (e) {
    return 'zb' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
  }
}

/* 令牌懒生成：浮窗第一次开出来时才算，省得每个会话白算一次。 */
let BRIDGE_TOKEN = '';
function bridgeTokenOnce() {
  if (!BRIDGE_TOKEN) BRIDGE_TOKEN = bridgeToken();
  return BRIDGE_TOKEN;
}

/* 目标源：同源时用真实 origin 收紧投递范围，拿不到才退回 '*'（这时令牌仍在兜底）。
   判据只放行 http(s)。原因是 file:// 打开时 Chrome 的 location.origin 给的是
   字符串 "file://"——它既不空也不等于 "null"，却同样不是合法的 postMessage 目标源，
   浏览器会静默丢弃整条消息（不抛异常、不进控制台），表现就是标题栏上那两个
   主题/风格芯片点了完全没反应（v3.6.3 修的正是这个）。 */
function bridgeTargetOrigin() {
  try {
    const W = stWin();
    const o = W && W.location ? W.location.origin : '';
    if (typeof o === 'string' && /^https?:\/\//i.test(o)) return o;
  } catch(e){ swallow('noisy', '取宿主上下文', e); }
  return '*';
}

/* 面板 iframe 的 srcdoc。插在 <head> 最前面，保证早于面板自身的脚本执行：
   1) 打上悬浮态标记，让 CSS 切到满高 + 内部滚动布局
   2) 把 waitGlobalInitialized 指向主页面上的引擎交接对象
   3) 把本会话的消息桥令牌交到面板手里（令牌只从这里进去，宿主页面拿不到） */
function panelSrcDoc(token) {
  const prelude = '<scr' + 'ipt>(function(){'
    + 'try{document.documentElement.className+=" zb-float";}catch(e){}'
    + 'window.__ZB_FLOAT__=true;'
    + 'window.__ZB_BRIDGE__={channel:' + JSON.stringify(BRIDGE_CHANNEL)
    + ',version:' + BRIDGE_VERSION
    + ',token:' + JSON.stringify(String(token || '')) + '};'
    + 'window.waitGlobalInitialized=function(){'
    + 'return Promise.resolve(window.parent[' + JSON.stringify(HANDOFF_KEY) + ']);'
    + '};'
    + '})();</scr' + 'ipt>';
  if (/<head(\s[^>]*)?>/i.test(PANEL_HTML)) {
    return PANEL_HTML.replace(/<head(\s[^>]*)?>/i, m => m + prelude);
  }
  return prelude + PANEL_HTML;
}

const FLOAT_CSS = [
  // 外壳完全重置：极简双主题（曜石鎏金 / 宣纸青瓷），无材质层叠加。
  '#zb-term-float{position:fixed;z-index:2147483000;display:flex;flex-direction:column;',
  'background:linear-gradient(180deg,var(--shell-bg,var(--panel,#151821)),var(--shell-bg2,var(--bg,#0b0c10)));',
  'border:1px solid var(--shell-bd,var(--line2,#343b4c));border-radius:var(--radius,10px);',
  'overflow:hidden;box-shadow:0 30px 76px -28px rgba(var(--shade-rgb,4,5,7),.92),0 0 0 1px rgba(var(--shell-line-rgb,var(--acc-rgb,226,185,116)),.08),inset 0 1px 0 rgba(255,255,255,.05);',
  'color:var(--txt,#e6e9f0);min-width:380px;min-height:260px;',
  'font-family:var(--font-ui,"Inter","SF Pro Text","Segoe UI","PingFang SC","Hiragino Sans GB","Microsoft YaHei","Noto Sans SC",system-ui,sans-serif);-webkit-font-smoothing:antialiased}',

  '#zb-term-float .zb-f-bar{position:relative;display:flex;align-items:center;gap:8px;',
  'padding:0 10px 0 14px;height:40px;flex:0 0 auto;cursor:move;user-select:none;',
  'background-color:var(--hd-bg,var(--bg2,#11131a));',
  'background-image:linear-gradient(120deg,rgba(var(--hd-acc-rgb,var(--acc-rgb,226,185,116)),var(--hd-glow-a,.07)) 0%,rgba(var(--hd-bg2-rgb,var(--hd-bg-rgb,var(--bg2-rgb,17,19,26))),var(--hd-bg2-a,.50)) 56%,rgba(var(--hd-acc2-rgb,var(--acc2-rgb,143,163,191)),var(--hd-glow2-a,.03)) 100%)}',
  '#zb-term-float .zb-f-bar::after{content:"";position:absolute;left:14px;right:14px;bottom:0;height:1px;',
  'background:linear-gradient(90deg,var(--hd-acc,var(--acc,#e2b974)),rgba(var(--hd-acc-rgb,var(--acc-rgb,226,185,116)),0) 70%);opacity:.35}',
  '#zb-term-float .zb-f-dot{width:7px;height:7px;border-radius:50%;background:var(--hd-acc,var(--acc,#e2b974));',
  'box-shadow:0 0 0 3px rgba(var(--hd-acc-rgb,var(--acc-rgb,226,185,116)),.16);',
  'animation:zb-f-pulse 3s ease-in-out infinite}',
  '@keyframes zb-f-pulse{0%,100%{opacity:1;transform:scale(1)}50%{opacity:.5;transform:scale(.88)}}',
  '#zb-term-float .zb-f-title{font-size:11px;letter-spacing:.18em;color:var(--hd-txt,var(--txt-hi,#f7f9fc));',
  'font-weight:700;white-space:nowrap}',
  '#zb-term-float .zb-f-ver{font-family:var(--font-num,ui-monospace,Consolas,monospace);font-size:10px;line-height:1;'
  + 'padding:2px 6px;border-radius:999px;border:1px solid rgba(var(--hd-acc-rgb,var(--acc-rgb,226,185,116)),.32);'
  + 'background:rgba(var(--hd-acc-rgb,var(--acc-rgb,226,185,116)),.10);color:var(--hd-acc,var(--acc,#e2b974));'
  + 'letter-spacing:.04em;white-space:nowrap;opacity:.92}',
  '#zb-term-float .zb-f-btns{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);',
  'display:flex;align-items:center;gap:4px;z-index:2}',
  '#zb-term-float .zb-f-tools{margin-left:auto;display:flex;align-items:center;gap:6px;position:relative;z-index:2}',
  '#zb-term-float .zb-f-chip{display:flex;align-items:center;gap:5px;height:26px;padding:0 10px;',
  'border:1px solid var(--ctl-bd,var(--line2,#343b4c));border-radius:999px;background:rgba(var(--ctl-bg-rgb,var(--sunk-rgb,8,9,13)),.72);',
  'color:var(--txt2,#98a1b3);font-family:inherit;font-size:11px;letter-spacing:.04em;line-height:1;',
  'cursor:pointer;white-space:nowrap;transition:color .15s,border-color .15s,background .15s}',
  '#zb-term-float .zb-f-chip:hover{color:var(--hd-acc,var(--acc,#e2b974));',
  'border-color:rgba(var(--hd-acc-rgb,var(--acc-rgb,226,185,116)),.5);background:rgba(var(--hd-acc-rgb,var(--acc-rgb,226,185,116)),.10)}',
  '#zb-term-float .zb-f-chip i{font-style:normal;color:var(--hd-acc,var(--acc,#e2b974));font-size:8px}',
  '#zb-term-float .zb-f-cash{display:flex;align-items:center;gap:6px;height:26px;padding:0 10px;',
  'border:1px solid rgba(var(--warn-rgb,240,184,92),.30);border-radius:999px;',
  'background:linear-gradient(180deg,rgba(var(--warn-rgb,240,184,92),.10),rgba(var(--warn-rgb,240,184,92),.03))}',
  '#zb-term-float .zb-f-cash span{font-size:10px;letter-spacing:.14em;color:var(--warn-fg,#f6dfb0);opacity:.85}',
  '#zb-term-float .zb-f-cash b{font-family:var(--font-num,"JetBrains Mono","Cascadia Mono",Consolas,monospace);font-size:12px;font-weight:700;',
  'color:var(--warn,#f0b85c);font-variant-numeric:tabular-nums}',
  '#zb-term-float .zb-f-cash.warn{border-color:rgba(var(--red-rgb,232,99,111),.45);background:rgba(var(--red-rgb,232,99,111),.10)}',
  '#zb-term-float .zb-f-cash.warn b{color:var(--red,#e8636f)}',
  '#zb-term-float.zb-f-narrow .zb-f-chip-t{display:none}',
  '#zb-term-float.zb-f-narrow .zb-f-chip{padding:0 7px}',
  '#zb-term-float.zb-f-narrow .zb-f-cash span{display:none}',
  '#zb-term-float.zb-f-narrow .zb-f-title{font-size:9.5px;letter-spacing:.1em}',
  '#zb-term-float.zb-f-tiny .zb-f-dot,#zb-term-float.zb-f-tiny .zb-f-title,#zb-term-float.zb-f-tiny .zb-f-ver{display:none}',
  '#zb-term-float.zb-f-tiny .zb-f-bar{padding-left:8px}',
  '#zb-term-float .zb-f-sp{flex:1}',
  '#zb-term-float .zb-f-btn{display:grid;place-items:center;background:transparent;',
  'border:1px solid transparent;color:var(--txt2,#98a1b3);width:24px;height:24px;line-height:1;',
  'font-size:12px;cursor:pointer;border-radius:var(--radius-sm,6px);',
  'font-family:inherit;padding:0;transition:color .15s,background .15s,border-color .15s}',
  '#zb-term-float .zb-f-btn svg{width:13.5px;height:13.5px;display:block;fill:none;stroke:currentColor;stroke-width:1.85;stroke-linecap:round;stroke-linejoin:round;pointer-events:none}',
  '#zb-term-float .zb-f-btn:hover{color:var(--hd-acc,var(--acc,#e2b974));border-color:rgba(var(--hd-acc-rgb,var(--acc-rgb,226,185,116)),.42);',
  'background:rgba(var(--hd-acc-rgb,var(--acc-rgb,226,185,116)),.10)}',
  '#zb-term-float .zb-f-btn:last-of-type:hover{color:var(--red,#e8636f);border-color:rgba(var(--red-rgb,232,99,111),.48);',
  'background:rgba(var(--red-rgb,232,99,111),.12)}',

  '#zb-term-float .zb-f-body{flex:1;min-height:0;position:relative}',
  '#zb-term-float .zb-f-frame{display:block;width:100%;height:100%;border:0;background:var(--canvas-bg,var(--bg,#0b0c10))}',
  '#zb-term-float .zb-f-grip{position:absolute;right:0;bottom:0;width:18px;height:18px;cursor:nwse-resize;',
  'background-image:repeating-linear-gradient(135deg,transparent 0 3px,var(--line2,#343b4c) 3px 4px);',
  'background-position:bottom right;opacity:.5;transition:opacity .15s}',
  '#zb-term-float .zb-f-grip:hover{opacity:1}',
  '#zb-term-float.zb-min{min-height:0}',
  '#zb-term-float.zb-dragging,#zb-term-float.zb-dragging *{user-select:none!important}',
  '#zb-term-float.zb-dragging .zb-f-frame{pointer-events:none}',
  '#zb-term-float.zb-min .zb-f-body,#zb-term-float.zb-min .zb-f-grip{display:none}',
  '#zb-term-float.zb-hidden{display:none}',
  '#zb-term-float.zb-full{position:fixed!important;left:0!important;top:0!important;',
  'width:100vw!important;height:100vh!important;max-width:none!important;max-height:none!important;',
  'border-radius:0!important}',
  '#zb-term-float.zb-full .zb-f-grip{display:none}',
  '#zb-term-float.zb-full .zb-f-bar{cursor:default}',
  '#zb-term-float .zb-f-btn.on{color:var(--hd-acc,var(--acc,#e2b974));border-color:rgba(var(--hd-acc-rgb,var(--acc-rgb,226,185,116)),.48);',
  'background:rgba(var(--hd-acc-rgb,var(--acc-rgb,226,185,116)),.14)}',
  '#zb-term-float .zb-f-toast{position:absolute;left:50%;bottom:14px;transform:translateX(-50%);',
  'display:flex;align-items:center;gap:8px;background:var(--pop-bg,var(--panel,#151821));',
  'border:1px solid var(--pop-bd,var(--line2,#343b4c));color:var(--txt,#e6e9f0);border-radius:999px;',
  'font-size:11px;padding:5px 13px;z-index:9;pointer-events:none;opacity:0;letter-spacing:.03em;',
  'box-shadow:0 14px 30px -18px rgba(var(--shade-rgb,4,5,7),.9);transition:opacity .2s}',
  '#zb-term-float .zb-f-toast::before{content:"";width:5px;height:5px;border-radius:50%;',
  'background:var(--pop-acc,var(--acc,#e2b974))}',
  '#zb-term-float .zb-f-toast.on{opacity:1}',

  '#zb-term-float :where(.zb-f-btn,.zb-f-chip):focus-visible{outline:2px solid var(--hd-acc,var(--acc,#e2b974));outline-offset:2px}',
  '#zb-term-float.zb-theme-switching,#zb-term-float.zb-theme-switching *{transition:none!important}',
  /* 浅色主题外壳适配（宣纸青瓷） */
  '#zb-term-float[data-scheme="light"]{box-shadow:0 24px 60px -24px rgba(var(--shade-rgb,43,41,36),.26),0 0 0 1px rgba(var(--shell-line-rgb,var(--acc-rgb,41,120,102)),.10)}',
  '#zb-term-float[data-scheme="light"] .zb-f-bar{background-image:linear-gradient(120deg,rgba(var(--hd-bg-rgb,247,244,236),.96) 0%,rgba(var(--hd-bg2-rgb,239,234,224),.92) 60%,rgba(var(--hd-acc-rgb,41,120,102),.07) 100%)}',
  '#zb-term-float[data-scheme="light"] .zb-f-chip{background:rgba(var(--ctl-bg-rgb,255,255,255),.90);border-color:var(--ctl-bd,#cfc7b7);color:var(--txt2,#55615d)}',
  '#zb-term-float[data-scheme="light"] .zb-f-btn{color:var(--txt2,#55615d)}',
  /* Pixel Bloom 主题外壳适配 */
  '#zb-term-float[data-theme="pixel-bloom"]{border-color:#2d3c47;border-radius:22px;box-shadow:0 28px 64px -20px rgba(14,17,20,.65),0 0 0 1px rgba(255,168,216,.24)}',
  '#zb-term-float[data-theme="pixel-bloom"] .zb-f-bar{background-color:#18222a;background-image:linear-gradient(90deg,rgba(255,168,216,.14) 0%,rgba(24,34,42,.96) 45%,rgba(159,243,230,.12) 100%)}',
  '#zb-term-float[data-theme="pixel-bloom"] .zb-f-bar::after{background:linear-gradient(90deg,#ffa8d8,#9ff3e6);opacity:.65}',
  /* Butter Hatch 奶油手账主题外壳适配 */
  '#zb-term-float[data-theme="butter-hatch"]{border:1.5px solid #D9D2BD;border-radius:20px;background:#F0EAD8;box-shadow:0 14px 28px rgba(56,51,44,.18),0 2px 4px rgba(56,51,44,.08)}',
  '#zb-term-float[data-theme="butter-hatch"] .zb-f-bar{background:#F0EAD8;background-image:none;border-bottom:1.5px solid #222322}',
  '#zb-term-float[data-theme="butter-hatch"] .zb-f-bar::after{display:none}',
  '#zb-term-float[data-theme="butter-hatch"] .zb-f-dot{background:#218871;box-shadow:2px 1.5px 0 #F8E098}',
  '#zb-term-float[data-theme="butter-hatch"] .zb-f-title{font-family:Georgia,"Songti SC","Noto Serif SC",serif;font-weight:700;color:#222322;letter-spacing:.04em}',
  '#zb-term-float[data-theme="butter-hatch"] .zb-f-btn{background:#FDFCF7;border:1.5px solid #222322;border-radius:50%;color:#222322}',
  '#zb-term-float[data-theme="butter-hatch"] .zb-f-btn:hover{background:#F8E098;color:#222322;border-color:#222322}',
  '#zb-term-float[data-theme="butter-hatch"] .zb-f-chip{background:#FDFCF7;border:1.5px solid #222322;border-radius:999px;color:#222322;font-family:Georgia,"Songti SC","Noto Serif SC",serif;font-weight:700}',
  '#zb-term-float[data-theme="butter-hatch"] .zb-f-chip:hover{background:#F8E098;color:#222322}',
  '#zb-term-float[data-theme="butter-hatch"] .zb-f-cash{background:#FDFCF7;border:1.5px solid #222322;border-radius:999px}',
  '#zb-term-float[data-theme="butter-hatch"] .zb-f-cash b{font-family:Georgia,"Songti SC","Noto Serif SC",serif;color:#222322}',
  '@media (pointer: coarse){#zb-term-float .zb-f-btns{gap:6px}#zb-term-float .zb-f-btn{width:34px;height:34px}#zb-term-float .zb-f-btn svg{width:15px;height:15px}#zb-term-float .zb-f-grip{width:28px;height:28px}}',
  '@media (prefers-reduced-motion: reduce){#zb-term-float .zb-f-toast{transition:none}}',
].join('');

function ensureFloatStyle(W) {
  const D = W.document;
  if (D.getElementById(FLOAT_STYLE_ID)) return;
  const s = D.createElement('style');
  s.id = FLOAT_STYLE_ID;
  s.textContent = FLOAT_CSS;
  (D.head || D.documentElement).appendChild(s);
}

const FLOAT_THEME_STYLE_ID = 'zb-term-float-theme';

/* 主题 token 由面板算好（它是调色板的唯一来源），这里只负责把它
   换个作用域贴到外壳上：:root → #zb-term-float，免得 body/.term 之类
   的选择器漏进酒馆主页面。 */
function ensureShellThemeStyle(W) {
  const D = W.document;
  let s = D.getElementById(FLOAT_THEME_STYLE_ID);
  if (!s) {
    s = D.createElement('style');
    s.id = FLOAT_THEME_STYLE_ID;
    (D.head || D.documentElement).appendChild(s);
  }
  return s;
}

function applyShellTheme(W) {
  if (!W || !W.document) return;
  try {
    const S = readSettings();
    const raw = S.themeCss || '';
    // 外壳（悬浮窗）与悬浮球各用一份，选择器不能混，否则球的样式会串到窗口上
    const css = raw
      ? raw.replace(/:root/g, '#' + FLOAT_ID) + raw.replace(/:root/g, '#' + FAB_ID)
      : '';
    ensureShellThemeStyle(W).textContent = css;
    const host = W.document.getElementById(FLOAT_ID);
    if (host) {
      const prevTheme = host.getAttribute('data-theme');
      const switching = !!(prevTheme && S.theme && prevTheme !== S.theme);
      if (switching) host.classList.add('zb-theme-switching');
      if (S.theme) host.setAttribute('data-theme', S.theme);
      host.setAttribute('data-scheme', S.themeScheme === 'light' ? 'light' : 'dark');
      if (switching) {
        void host.offsetHeight;
        W.requestAnimationFrame(function () { host.classList.remove('zb-theme-switching'); });
      }
    }
  } catch(e){ swallow('invariant', '读写设置', e); }
}


/* 默认窗口尺寸：16:9 大宽屏（v3.19.0）。
   原来是写死的 760×760 方窗，在 3440×1440 这类宽屏上开局只占中间一小块，
   面板里的宽表格、六格导航全被挤成竖条。现在按视口高度定高、宽度取 16:9，
   再夹回可视区：3440×1440 上开局约 2304×1296。 */
const WIN_ASPECT = 16 / 9;
/* 几何版本：老存档里的 S.win 是 760×760 时代的方窗，迁移一次就作废，
   否则老用户永远看不到新的默认值。用户自己拖过之后按新版本号记下来。 */
const GEOM_REV = 2;
function defaultGeom(W) {
  const vw = W.innerWidth || 1200;
  const vh = W.innerHeight || 900;
  const h = clamp(Math.round(vh * 0.9), 240, vh - 12);
  const w = clamp(Math.round(h * WIN_ASPECT), 360, vw - 8);
  return { w: w, h: h };
}

function clampGeom(W, g) {
  const vw = W.innerWidth || 1200;
  const vh = W.innerHeight || 900;
  const d = defaultGeom(W);
  const w = clamp(g.w || d.w, 360, vw - 8);
  const h = clamp(g.h || d.h, 240, vh - 12);
  // 允许窗口有一部分探出屏幕，但至少留 140px 在可视区里，
  // 否则在窄屏上 w 接近 vw 时左右可移动范围只剩几像素，拖起来像「拖不动」。
  const keepX = Math.min(140, w);
  const keepY = Math.min(160, h);
  const x = clamp(g.x == null ? Math.round((vw - w) / 2) : g.x, keepX - w, vw - keepX);
  const y = clamp(g.y == null ? 56 : g.y, 0, vh - keepY);
  return { x: x, y: y, w: w, h: h };
}

/* 标题栏在窄窗里塞不下：左边标题、中间四个按钮、右边三件套，
  380px 的下限宽度里三摊必须让一摊。判据是窗口实际宽度，不是屏幕宽度——
  用户把窗口拖窄了，屏幕还是宽的。 */
function syncBarFit(host) {
  try {
    const w = parseInt(host.style.width, 10) || host.getBoundingClientRect().width || 760;
    host.classList.toggle('zb-f-narrow', w < 560);
    host.classList.toggle('zb-f-tiny', w < 420);
  } catch(e){ swallow('noisy', 'const w = parseInt(host.st', e); }
}

function applyGeom(host, g) {
  host.style.left = g.x + 'px';
  host.style.top = g.y + 'px';
  host.style.width = g.w + 'px';
  host.style.height = (host.classList.contains('zb-min') ? '' : g.h + 'px');
  syncBarFit(host);
}

function loadGeom(W) {
  const S = readSettings();
  const saved = S.win || {};
  const keep = saved.geomRev === GEOM_REV ? saved : null;
  return clampGeom(W, Object.assign(defaultGeom(W), keep || {}));
}

function saveGeom(host) {
  // 折叠态高度是空的，这时候存下去会把用户调好的高度覆盖成 0
  if (host.classList.contains('zb-min')) return;
  try {
    const S = readSettings();
    S.win = {
      x: parseInt(host.style.left, 10) || 0,
      y: parseInt(host.style.top, 10) || 0,
      w: parseInt(host.style.width, 10) || 760,
      h: parseInt(host.style.height, 10) || 760,
      geomRev: GEOM_REV,
    };
    writeSettings(S);
  } catch(e){ swallow('invariant', '读写设置', e); }
}

/* 拖拽时的「事件盾」：铺一层覆盖全屏的透明层，把指针从面板 iframe 手里抢回来。
   拖拽最经典的坏法是——鼠标一滑进 iframe，父页面就再也收不到 mousemove，
   松手时的 mouseup 也丢在 iframe 里，窗口就「粘」在半路，之后再点也乱。
   指针捕获能解决大部分情况，这层盾是给不支持捕获的环境兜底。
   层级压在悬浮窗之下、悬浮球之上，不能挡住窗口自己的按钮。 */
function dragShield(W, on) {
  const D = W.document;
  const old = D.getElementById('zb-drag-shield');
  if (!on) {
    if (old && old.parentNode) old.parentNode.removeChild(old);
    return;
  }
  if (old) return;
  const el = D.createElement('div');
  el.id = 'zb-drag-shield';
  el.style.cssText = 'position:fixed;left:0;top:0;right:0;bottom:0;'
    + 'z-index:2147482998;background:transparent;cursor:move';
  (D.body || D.documentElement).appendChild(el);
}

/* 拖动与缩放共用一套指针逻辑，坐标按主页面视口计算。
   优先走 pointer 事件 + 指针捕获：起手后无论指针飘到哪（包括 iframe 上方），
   事件都会回到 handle 上，不会丢。同时并行挂一套 mouse 监听做退路，
   两套事件指的是同一次移动，重复应用同样的位移是无害的。 */
function bindDrag(W, host, handle, mode) {
  handle.addEventListener('pointerdown', function (ev) {
    if (ev.button !== 0 && ev.pointerType === 'mouse') return;
    // 按在标题栏按钮上时不要开始拖动，否则点按会被拖拽吞掉
    if (ev.target && ev.target.closest && ev.target.closest('.zb-f-btn,.zb-f-chip,.zb-f-tools')) return;

    const r = host.getBoundingClientRect();
    const start = { mx: ev.clientX, my: ev.clientY, x: r.left, y: r.top, w: r.width, h: r.height };
    let moved = false;
    let done = false;

    ev.preventDefault();
    try { handle.setPointerCapture(ev.pointerId); } catch(e){ swallow('cap', '指针捕获', e); }
    dragShield(W, true);
    host.classList.add('zb-dragging');

    const move = function (e) {
      const dx = e.clientX - start.mx;
      const dy = e.clientY - start.my;
      if (!moved && Math.abs(dx) + Math.abs(dy) > 2) moved = true;
      if (mode === 'drag') {
        const g = clampGeom(W, { x: start.x + dx, y: start.y + dy, w: start.w, h: start.h });
        host.style.left = g.x + 'px';
        host.style.top = g.y + 'px';
      } else {
        const g = clampGeom(W, { x: start.x, y: start.y, w: start.w + dx, h: start.h + dy });
        host.style.width = g.w + 'px';
        host.style.height = g.h + 'px';
        syncBarFit(host);
      }
    };

    const up = function () {
      if (done) return;
      done = true;
      handle.removeEventListener('pointermove', move);
      handle.removeEventListener('pointerup', up);
      handle.removeEventListener('pointercancel', up);
      handle.removeEventListener('lostpointercapture', up);
      W.removeEventListener('mousemove', move);
      W.removeEventListener('mouseup', up);
      try { handle.releasePointerCapture(ev.pointerId); } catch(e){ swallow('cap', '指针捕获', e); }
      dragShield(W, false);
      host.classList.remove('zb-dragging');
      if (moved) saveGeom(host);
    };

    handle.addEventListener('pointermove', move);
    handle.addEventListener('pointerup', up);
    handle.addEventListener('pointercancel', up);
    handle.addEventListener('lostpointercapture', up);
    // 退路：pointer 事件没来（老浏览器 / 某些触屏）时，mouse 事件也能收尾
    W.addEventListener('mousemove', move);
    W.addEventListener('mouseup', up);
  });
}

/* 外壳标题栏上的三件套是「显示屏」：真值在 iframe 里的面板手上。
   面板推上来就照着改字，点下去就把命令推回面板去开菜单。 */
function barApplyState(host, d) {
  const pick = (sel) => host.querySelector(sel);
  const set = (sel, text) => {
    const el = pick(sel);
    if (el) el.textContent = text;
  };
  if (d.theme) {
    set('.zb-f-chip[data-chip="theme"] .zb-f-chip-t', d.theme.name || '主题');
    if (d.theme.id) host.setAttribute('data-theme', d.theme.id);
    if (d.theme.scheme) {
      const isLight = d.theme.scheme === 'light';
      host.setAttribute('data-scheme', isLight ? 'light' : 'dark');
    }
  }
  if (typeof d.money === 'string') set('.zb-f-cash b', d.money);
  const cash = pick('.zb-f-cash');
  if (cash) cash.classList.toggle('warn', !!d.warn);
}

/* 外壳 → 面板：只有开关主题/风格菜单这一类命令，走协议 v1。
   目标源优先用同源 origin，拿不到才退回 '*'（令牌兜底）。 */
function barCommand(host, cmd, extra) {
  try {
    if (BRIDGE_CMDS.indexOf(cmd) < 0) return;   // 白名单外的命令不下发
    const frame = host.querySelector('.zb-f-frame');
    if (!frame || !frame.contentWindow) return;
    frame.contentWindow.postMessage({
      channel: BRIDGE_CHANNEL,
      version: BRIDGE_VERSION,
      token: bridgeTokenOnce(),
      type: BRIDGE_CMD,
      payload: Object.assign({ cmd: cmd }, extra || {})
    }, bridgeTargetOrigin());
  } catch(e){ swallow('noisy', '标题栏联动', e); }
}

/* 一条消息能不能信的完整判据，单独拎出来，好写好读也好测：
   来源方、信道名、协议版本、令牌、类型，五项全过才继续。 */
function bridgeAccept(ev, frame, wantType) {
  const d = ev && ev.data;
  if (!d || typeof d !== 'object') return null;
  if (frame && frame.contentWindow && ev.source !== frame.contentWindow) return null;
  if (d.channel !== BRIDGE_CHANNEL) return null;
  if (d.version !== BRIDGE_VERSION) return null;
  if (d.token !== bridgeTokenOnce()) return null;
  if (d.type !== wantType) return null;
  if (!d.payload || typeof d.payload !== 'object') return null;
  return d.payload;
}

/* ---------- 全屏（v3.11.0） ----------
   先试浏览器原生全屏：它自带 Esc 退出，焦点在面板 iframe 里也照样有效。
   被外层 iframe 的权限策略挡下（或浏览器不支持）时退成「铺满视口」的 .zb-full，
   这条路的 Esc 由标题栏与面板回推的消息一起兜。 */
function floatFullDoc(host) {
  try { return host.ownerDocument; } catch (e) { return null; }
}

const KL_F_ICONS = {
  reload: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3.2117 13.9407C3.071 13.3034 3 12.6527 3 12C3 7.0294 7.0294 3 12 3C14.4831 3 16.8559 4.0259 18.5568 5.8349M19.7143 3L19.2707 6.105C19.2317 6.3784 18.9784 6.5683 18.705 6.5293L15.6 6.0857M20.7883 10.0593C20.929 10.6966 21 11.3473 21 12C21 16.9706 16.9706 21 12 21C9.5169 21 7.1441 19.9741 5.4432 18.1651M4.2857 21L4.7293 17.895C4.7683 17.6216 5.0216 17.4317 5.295 17.4707L8.4 17.9143"/></svg>',
  recenter: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18 12C18 15.3137 15.3137 18 12 18C8.6863 18 6 15.3137 6 12C6 8.6863 8.6863 6 12 6C15.3137 6 18 8.6863 18 12ZM12 2L12 6M12 22L12 18M2 12L6 12M22 12L18 12"/><path d="M13.5 12C13.5 12.8284 12.8284 13.5 12 13.5C11.1716 13.5 10.5 12.8284 10.5 12C10.5 11.1716 11.1716 10.5 12 10.5C12.8284 10.5 13.5 11.1716 13.5 12Z" fill="currentColor" stroke="none"/></svg>',
  maximize: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 9L3 3.5C3 3.2239 3.2239 3 3.5 3L9 3M9 9L3.6 3.6M21 9L21 3.5C21 3.2239 20.7761 3 20.5 3L15 3M15 9L20.4 3.6M21 15L21 20.5C21 20.7761 20.7761 21 20.5 21L15 21M15 15L20.4 20.4M3 15L3 20.5C3 20.7761 3.2239 21 3.5 21L9 21M9 15L3.6 20.4"/></svg>',
  minimize: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 3L9 8.5C9 8.7761 8.7761 9 8.5 9L3 9M3 3L8.4 8.4M15 3L15 8.5C15 8.7761 15.2239 9 15.5 9L21 9M21 3L15.6 8.4M15 21L15 15.5C15 15.2239 15.2239 15 15.5 15L21 15M21 21L15.6 15.6M9 21L9 15.5C9 15.2239 8.7761 15 8.5 15L3 15M3 21L8.4 15.6"/></svg>',
  minus: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12H19"/></svg>',
  square: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3H18C19.6569 3 21 4.34315 21 6V18C21 19.6569 19.6569 21 18 21H6C4.34315 21 3 19.6569 3 18V6C3 4.34315 4.34315 3 6 3Z"/></svg>',
  close: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7L17 17M17 7L7 17"/></svg>',
};

function floatIsFull(host) {
  const D = floatFullDoc(host);
  try { if (D && D.fullscreenElement === host) return true; } catch (e) { swallow('noisy', '读全屏状态', e); }
  return host.classList.contains('zb-full');
}

/* 按钮是「显示屏」：字形与 title 都跟着真实状态走，不靠点了什么去猜。 */
function floatSyncFull(host) {
  const btn = host.querySelector('[data-act="full"]');
  if (!btn) return;
  const on = floatIsFull(host);
  btn.classList.toggle('on', on);
  btn.innerHTML = on ? KL_F_ICONS.minimize : KL_F_ICONS.maximize;
  btn.setAttribute('title', on ? '退出全屏（Esc）' : '全屏（Esc）');
  btn.setAttribute('aria-label', on ? '退出全屏' : '全屏');
  btn.setAttribute('aria-pressed', on ? 'true' : 'false');
}

function floatSetFull(host, want) {
  const D = floatFullDoc(host);
  const done = function () { floatSyncFull(host); syncFab(); };
  const fallback = function () { host.classList.add('zb-full'); done(); };

  if (want) {
    // 折叠着全屏只剩一条标题栏，先展开
    if (host.classList.contains('zb-min')) {
      host.classList.remove('zb-min');
      const mb = host.querySelector('[data-act="min"]');
      if (mb) mb.innerHTML = KL_F_ICONS.minus;
      try { applyGeom(host, loadGeom(stWin())); } catch (e) { swallow('noisy', '展开窗口', e); }
    }
    try {
      if (typeof host.requestFullscreen === 'function') {
        const p = host.requestFullscreen({ navigationUI: 'hide' });
        if (p && typeof p.then === 'function') p.then(done).catch(fallback);
        else done();                       // 老实现不返回 Promise，成功与否看 fullscreenchange
      } else {
        fallback();                        // 没有 API：铺满视口
      }
    } catch (e) { fallback(); }            // 同步抛错（权限策略挡下）：同上
    return;
  }

  try {
    if (D && D.fullscreenElement && typeof D.exitFullscreen === 'function') D.exitFullscreen();
  } catch (e) { swallow('noisy', '退出全屏', e); }
  host.classList.remove('zb-full');
  done();
}

/* 全屏开关（标题栏按钮、面板推来的 toggle）：v4.1.0 起由按钮和消息驱动；
   v4.2.0 起 Esc 只退不进，所以这条路的「进全屏」只挂在按钮上。
   原生全屏的 Esc 由浏览器自己吃掉，不会再走一遍 keydown，两条路本不该撞车；
   但「浏览器退出全屏」与「面板推来的 toggle」可能落在同一帧上，所以刚发生过
   fullscreenchange 的一小段时间里不再接受切换请求，免得一路全屏又自己跳回去。 */
const FULL_SWITCH_GAP = 350;
let fullSwitchedAt = 0;
function floatToggleFull(host) {
  if (Date.now() - fullSwitchedAt < FULL_SWITCH_GAP) return;
  floatSetFull(host, !floatIsFull(host));
}

/* 标题栏按钮：挂在主页面 document 的捕获阶段。
   普通冒泡监听有可能被宿主页面里别的东西截走，捕获阶段先拿到最稳。 */
function bindBarButtons(W, host) {
  /* 原来靠 host.__zbBtnBound 这个布尔位防重绑。问题是标记长在节点上：
     宿主一旦重建节点，标记跟着旧节点一起消失，而 window/document 上的监听
     还活着，于是重开一次就多叠一层。现在交给作用域记账——节点换代时整批拆掉。 */
  const scope = floatScope(host);
  if (!scope.once('bar')) return;

  scope.listen(W.document, 'click', function (ev) {
    const t = ev.target;
    const chip = t && t.closest ? t.closest('.zb-f-chip') : null;
    if (chip && host.contains(chip)) {
      barCommand(host, chip.getAttribute('data-chip'));
      ev.stopPropagation();
      return;
    }
    if (!host.classList.contains('zb-hidden')) barCommand(host, 'state', { closeMenus: true });
    const btn = t && t.closest ? t.closest('.zb-f-btn') : null;
    if (!btn || !host.contains(btn)) return;
    const act = btn.getAttribute('data-act');
    if (act === 'close') { host.classList.add('zb-hidden'); syncFab(); ev.stopPropagation(); return; }
    if (act === 'min') {
      const wasMin = host.classList.contains('zb-min');
      if (!wasMin) saveGeom(host);          // 先把当前几何存住
      host.classList.toggle('zb-min', !wasMin);
      btn.innerHTML = wasMin ? KL_F_ICONS.minus : KL_F_ICONS.square;
      btn.setAttribute('aria-label', wasMin ? '折叠' : '展开');
      if (wasMin) applyGeom(host, loadGeom(W));
      else host.style.height = '';
      syncFab();
      ev.stopPropagation();
      return;
    }
    if (act === 'full') { floatSetFull(host, !floatIsFull(host)); ev.stopPropagation(); return; }
    if (act === 'reload') { reloadFloat(host); ev.stopPropagation(); return; }
    if (act === 'recenter') {
      const g = loadGeom(W);
      applyGeom(host, clampGeom(W, { x: null, y: 56, w: g.w, h: g.h }));
      saveGeom(host);
      ev.stopPropagation();
      return;
    }
  }, true);

  // Esc 只负责退出（v4.2.0）：全屏时按一下退出来，非全屏按什么都不做。
  // 早先它还兼作「进入全屏」，手一抖就把窗口铺满，改成单向之后只能靠标题栏按钮进去。
  scope.listen(W.document, 'keydown', function (ev) {
    if (ev.key !== 'Escape' && ev.keyCode !== 27) return;
    if (host.classList.contains('zb-hidden')) return;
    if (!floatIsFull(host)) return;
    floatSetFull(host, false);
  }, true);

  // 原生全屏的进出（包括浏览器自己吃掉的 Esc）都要同步到按钮上
  const fullDoc = floatFullDoc(host);
  const onFullChange = function () { fullSwitchedAt = Date.now(); floatSyncFull(host); syncFab(); };
  scope.listen(fullDoc, 'fullscreenchange', onFullChange, true);
  scope.listen(fullDoc, 'webkitfullscreenchange', onFullChange, true);

  // 面板推上来的三件套真值。只认自家 iframe 发的、带对信道与令牌的 state 消息。
  scope.listen(W, 'message', function (ev) {
    const frame = host.querySelector('.zb-f-frame');
    // 面板里的 Esc 到不了外壳所在的文档（按键不跨 iframe 冒泡），
    // 「铺满视口」那条路的退出由面板回推一条消息，这里只认带令牌的这一条。
    const f2 = bridgeAccept(ev, frame, BRIDGE_FULL);
    if (f2) {
      if (f2.act === 'exit') floatSetFull(host, false);
      else if (f2.act === 'toggle') floatToggleFull(host);
      return;
    }
    const p = bridgeAccept(ev, frame, BRIDGE_STATE);
    if (!p) return;
    barApplyState(host, p);
  });

  // 标题栏双击 = 回默认位置
  scope.listen(host.querySelector('.zb-f-bar'), 'dblclick', function () {
    const g = loadGeom(W);
    applyGeom(host, clampGeom(W, { x: null, y: 56, w: g.w, h: g.h }));
    saveGeom(host);
  });
}

function bindFloat(W, host) {
  bindDrag(W, host, host.querySelector('.zb-f-bar'), 'drag');
  bindDrag(W, host, host.querySelector('.zb-f-grip'), 'resize');
  bindBarButtons(W, host);
  /* 宽度可能从四个地方变：拖角、归位、换显示器后被 clampGeom 夹、宿主页面缩放。
     与其在每条路上各记一次，不如盯住盒子本身。
     原来 observer 存在 host.__zbFitRO 上，跟着节点生死；现在归作用域管，
     dispose 时 disconnect 自动执行，不用再靠节点上的布尔位判断「建过没有」。 */
  try {
    const scope = floatScope(host);
    if (scope.once('fit') && W.ResizeObserver) {
      const ro = new W.ResizeObserver(function () { syncBarFit(host); });
      ro.observe(host);
      scope.observe(ro);
    }
  } catch(e){ swallow('noisy', '刷新界面', e); }
  syncBarFit(host);
}

function ensureFloat(W) {
  ensureFloatStyle(W);
  applyShellTheme(W);
  const D = W.document;
  let host = D.getElementById(FLOAT_ID);
  // 已存在就直接用；但如果是上一个版本留下的旧节点（没有事件绑定），
  // 在这里补绑一次，免得「窗口在、点了没反应」。
  if (host) { bindFloat(W, host); return host; }

  host = D.createElement('div');
  host.id = FLOAT_ID;
  host.innerHTML =
    '<div class="zb-f-bar">'
    + '<i class="zb-f-dot"></i>'
    + '<span class="zb-f-title">招募终端</span>'
    + '<span class="zb-f-ver" title="' + String(VERSION) + (typeof BUILD_ID !== 'undefined' && BUILD_ID ? ' (' + BUILD_ID + ')' : '') + '">' + String(VERSION) + '</span>'
    + '<div class="zb-f-btns">'
    + '<button class="zb-f-btn" type="button" data-act="reload" title="重新载入界面" aria-label="重新载入界面">' + KL_F_ICONS.reload + '</button>'
    + '<button class="zb-f-btn" type="button" data-act="recenter" title="回到默认位置" aria-label="回到默认位置">' + KL_F_ICONS.recenter + '</button>'
    + '<button class="zb-f-btn" type="button" data-act="full" title="全屏（Esc）" aria-label="全屏" aria-pressed="false">' + KL_F_ICONS.maximize + '</button>'
    + '<button class="zb-f-btn" type="button" data-act="min" title="折叠" aria-label="折叠">' + KL_F_ICONS.minus + '</button>'
    + '<button class="zb-f-btn" type="button" data-act="close" title="关闭" aria-label="关闭">' + KL_F_ICONS.close + '</button>'
    + '</div>'
    + '<div class="zb-f-tools">'
    + '<button class="zb-f-chip" type="button" data-chip="theme" aria-label="切换视觉主题" title="切换视觉主题"><i>&#9670;</i>'
    + '<span class="zb-f-chip-t">曜石鎏金</span></button>'
    + '<span class="zb-f-cash"><span>CREDITS</span><b>--</b></span>'
    + '</div>'
    + '</div>'
    + '<div class="zb-f-body"><iframe class="zb-f-frame" title="招募终端"></iframe></div>'
    + '<div class="zb-f-grip" title="拖动缩放"></div>'
    + '<div class="zb-f-toast" role="status" aria-live="polite" aria-atomic="true"></div>';

  D.body.appendChild(host);

  const frame = host.querySelector('.zb-f-frame');
  frame.addEventListener('load', function () {
    // 面板脚本随时可能因为换聊天而需要重读变量，这里只做一次性的引擎交接
    try { W[HANDOFF_KEY] = Engine; } catch(e){ swallow('noisy', 'W[HANDOFF_KEY] = Engine;', e); }
  });
  frame.setAttribute('srcdoc', panelSrcDoc(bridgeTokenOnce()));
  applyGeom(host, loadGeom(W));
  syncBarFit(host);

  bindFloat(W, host);

  return host;
}

function reloadFloat(host) {
  applyShellTheme(stWin());
  try {
    const frame = host.querySelector('.zb-f-frame');
    // 重新载入保留同一枚令牌：面板还是同一个面板，只是重开一次
    frame.setAttribute('srcdoc', panelSrcDoc(bridgeTokenOnce()));
  } catch(e){ swallow('noisy', '改宿主节点', e); }
}

/* 原地软刷新：切聊天或收起后再打开时，若面板 iframe 已就绪则直接发消息重读当前聊天变量并重绘当前页签，
   省去销毁并重新解析 892 KB srcdoc 的数百毫秒卡顿；手动点「重新载入」按钮仍走硬重载 reloadFloat。 */
function softRefreshFloat(host) {
  applyShellTheme(stWin());
  try {
    const frame = host && host.querySelector('.zb-f-frame');
    const win = frame && frame.contentWindow;
    if (win && win.zbPanelReady) {
      const W = stWin();
      if (W) { try { W[HANDOFF_KEY] = Engine; } catch (e) {} }
      barCommand(host, 'softRefresh');
      return;
    }
  } catch (e) { /* 跨源或未就绪时退回硬重载 */ }
  reloadFloat(host);
}

function syncFloatCash() {
  try {
    const W = stWin();
    const host = W && W.document ? W.document.getElementById(FLOAT_ID) : null;
    if (!host) return;
    const L = readLedger();
    const money = Number(L && L.money) || 0;
    const cashEl = host.querySelector('.zb-f-cash b');
    if (cashEl) cashEl.textContent = fmtMoney(money);
    const box = host.querySelector('.zb-f-cash');
    if (box) box.classList.toggle('warn', money <= 0);
  } catch (e) { swallow('noisy', '同步顶栏余额', e); }
}

function syncFloatOnRefresh() {
  syncFloatCash();
  try {
    const W = stWin();
    const host = W && W.document ? W.document.getElementById(FLOAT_ID) : null;
    if (!host || host.classList.contains('zb-hidden') || host.classList.contains('zb-min')) return;
    const frame = host.querySelector('.zb-f-frame');
    const win = frame && frame.contentWindow;
    if (win && win.zbPanelReady) {
      if (W) { try { W[HANDOFF_KEY] = Engine; } catch (e) {} }
      barCommand(host, 'softRefresh');
    }
  } catch (e) { swallow('noisy', '推送面板刷新', e); }
}

function floatIsOpen(W) {
  const host = W.document.getElementById(FLOAT_ID);
  return !!(host && !host.classList.contains('zb-hidden') && !host.classList.contains('zb-min'));
}

/* ---------- 悬浮球 ---------- */
/* 输入框上方那排脚本按钮占位置、还得先滚动到输入区才能点到，
   所以入口做成一个固定悬浮球：随时可见、可拖、位置记得住。 */
/* 悬浮球图标：一个「循环 + 箭头」的圆环线稿，内联成 SVG，填色走一条主题渐变，
   换主题时自己跟着调色板走。原来那张 96x96 的 PNG 是写死颜色的，主题一换就打架。 */
const FAB_NEST_HTML = '<span class="zb-fab-nest" aria-hidden="true">'
  + '<span class="zb-fab-box zb-fab-b1"></span>'
  + '<span class="zb-fab-box zb-fab-b2"></span>'
  + '<span class="zb-fab-box zb-fab-b3"></span>'
  + '<span class="zb-fab-core"></span>'
  + '</span>';
const FAB_CSS = [
  '#zb-term-fab{position:fixed;z-index:2147482990;width:48px;height:48px;border-radius:14px;box-sizing:border-box;',
  'display:flex;align-items:center;justify-content:center;cursor:pointer;user-select:none;touch-action:none;',
  'background:linear-gradient(180deg,rgba(var(--panel-rgb,21,24,33),.94),rgba(var(--sunk-rgb,8,9,13),.96));',
  'border:1px solid rgba(var(--acc-rgb,226,185,116),.46);color:var(--acc,#e2b974);',
  'box-shadow:0 10px 26px -10px rgba(0,0,0,.62),0 0 0 1px rgba(var(--acc-rgb,226,185,116),.14),inset 0 1px 0 rgba(255,255,255,.08);',
  'font-family:var(--font-ui,inherit);transition:left .24s cubic-bezier(.2,.9,.3,1),top .24s cubic-bezier(.2,.9,.3,1),width .22s ease,height .22s ease,border-radius .22s ease,transform .16s cubic-bezier(.2,.9,.3,1),box-shadow .22s,border-color .22s}',
  '#zb-term-fab:hover{transform:translateY(-1px) scale(1.05);border-color:rgba(var(--acc-rgb,226,185,116),.78);',
  'box-shadow:0 12px 30px -10px rgba(0,0,0,.68),0 0 18px -2px rgba(var(--acc-rgb,226,185,116),.42),inset 0 1px 0 rgba(255,255,255,.12)}',
  '#zb-term-fab:active{transform:scale(.95)}',
  '#zb-term-fab:focus-visible{outline:2px solid var(--acc,#e2b974);outline-offset:3px}',
  '#zb-term-fab.zb-dragging{cursor:grabbing;transition:none;box-shadow:0 14px 32px -10px rgba(0,0,0,.72)}',
  '#zb-term-fab.zb-peek::before{content:"";position:absolute;top:-4px;bottom:-4px;left:-10px;right:-10px}',
  '#zb-term-fab .zb-fab-tab{display:none;position:absolute;inset:0;pointer-events:none;border-radius:inherit;',
  'background:linear-gradient(180deg,var(--panel,#151821),var(--sunk,#08090d));',
  'border:1px solid rgba(var(--acc-rgb,226,185,116),.40);',
  'box-shadow:0 8px 24px -8px rgba(0,0,0,.68),0 0 10px rgba(var(--acc-rgb,226,185,116),.16)}',
  '#zb-term-fab .zb-fab-rib{position:absolute;left:50%;top:11px;bottom:11px;width:3px;transform:translateX(-50%);border-radius:99px;',
  'background:linear-gradient(180deg,var(--acc,#e2b974),var(--acc2,#8fa3bf));',
  'box-shadow:0 0 8px rgba(var(--acc-rgb,226,185,116),.65)}',
  '#zb-term-fab.zb-dock{width:20px;height:56px;background:none;border:0;box-shadow:none;filter:drop-shadow(0 4px 12px rgba(0,0,0,.52))}',
  '#zb-term-fab.zb-dock:hover{transform:none;filter:drop-shadow(0 6px 16px rgba(0,0,0,.62))}',
  '#zb-term-fab.zb-dock.zb-dock-left{border-radius:0 10px 10px 0}',
  '#zb-term-fab.zb-dock.zb-dock-right{border-radius:10px 0 0 10px}',
  '#zb-term-fab.zb-dock .zb-fab-tab{display:block}',
  '#zb-term-fab.zb-dock.zb-dock-left .zb-fab-tab{border-left:0}',
  '#zb-term-fab.zb-dock.zb-dock-right .zb-fab-tab{border-right:0}',
  '#zb-term-fab .zb-fab-ico{width:34px;height:34px;flex:none;pointer-events:none;display:grid;place-items:center;color:inherit;position:relative}',
  '#zb-term-fab .zb-fab-nest{position:relative;display:block;width:32px;height:32px;--fab-p:2.2s}',
  '#zb-term-fab .zb-fab-box{position:absolute;inset:0;margin:auto;width:82%;aspect-ratio:1;box-sizing:border-box;',
  'border:1.8px solid currentColor;border-radius:16%;animation:zb-fab-nest var(--fab-p) cubic-bezier(.3,.6,.4,1) infinite}',
  '#zb-term-fab .zb-fab-b2{animation-delay:calc(var(--fab-p) * -.33)}',
  '#zb-term-fab .zb-fab-b3{animation-delay:calc(var(--fab-p) * -.66)}',
  '#zb-term-fab .zb-fab-core{position:absolute;inset:0;margin:auto;width:4.5px;height:4.5px;border-radius:1.5px;background:currentColor;opacity:.85}',
  '#zb-term-fab:hover .zb-fab-nest,#zb-term-fab.zb-on .zb-fab-nest{--fab-p:1.6s}',
  '@keyframes zb-fab-nest{0%{transform:scale(.18) rotate(0deg);opacity:0}22%{opacity:1}100%{transform:scale(1) rotate(90deg);opacity:0}}',
  '@media (prefers-reduced-motion:reduce){',
  '#zb-term-fab{transition:none}',
  '#zb-term-fab .zb-fab-box{animation:none;opacity:1}',
  '#zb-term-fab .zb-fab-b1{transform:scale(.96)}',
  '#zb-term-fab .zb-fab-b2{transform:scale(.64);opacity:.72}',
  '#zb-term-fab .zb-fab-b3{transform:scale(.34);opacity:.48}}',
  '#zb-term-fab.zb-on{border-color:rgba(var(--acc-rgb,226,185,116),.86);',
  'box-shadow:0 10px 26px -10px rgba(0,0,0,.64),0 0 20px rgba(var(--acc-rgb,226,185,116),.48)}',
  '#zb-term-fab.zb-dock .zb-fab-ico{display:none}',
  '#zb-term-fab .zb-fab-badge{position:absolute;right:-6px;top:-6px;min-width:18px;height:18px;padding:0 4px;',
  'box-sizing:border-box;border-radius:999px;background:var(--acc,#e2b974);color:var(--on-acc,#141008);',
  'border:1px solid rgba(0,0,0,.3);font-size:9.5px;font-weight:700;line-height:16px;text-align:center;display:none;',
  'box-shadow:0 0 12px rgba(var(--acc-rgb,226,185,116),.7)}',
  '#zb-term-fab.zb-dock .zb-fab-badge{min-width:15px;height:15px;padding:0 3px;font-size:8.5px;line-height:13px;top:-4px;z-index:2}',
  '#zb-term-fab.zb-dock.zb-dock-right .zb-fab-badge{right:auto;left:-5px}',
  '#zb-term-fab.zb-dock.zb-dock-left .zb-fab-badge{right:-5px}',
  '#zb-term-fab.zb-has .zb-fab-badge{display:block}',
  '#zb-term-fab .zb-fab-tip{position:absolute;right:calc(100% + 12px);top:50%;transform:translateY(-50%);',
  'white-space:nowrap;background:var(--pop-bg,var(--panel,#151821));border:1px solid var(--pop-bd,var(--line2,#343b4c));',
  'color:var(--txt,#e6e9f0);font-size:11px;padding:4px 11px;border-radius:999px;',
  'opacity:0;pointer-events:none;transition:opacity .16s;letter-spacing:.05em;',
  'box-shadow:0 14px 30px -18px rgba(0,0,0,.85)}',
  '#zb-term-fab:hover .zb-fab-tip{opacity:1}',
  '#zb-term-fab.zb-flip .zb-fab-tip{right:auto;left:calc(100% + 12px)}',
].join('');

function ensureFabStyle(W) {
  const D = W.document;
  if (D.getElementById(FAB_STYLE_ID)) return;
  const s = D.createElement('style');
  s.id = FAB_STYLE_ID;
  s.textContent = FAB_CSS;
  (D.head || D.documentElement).appendChild(s);
}

function fabDefault(W) {
  const vw = W.innerWidth || 1200;
  const vh = W.innerHeight || 900;
  // 默认贴在右下，避开下方输入栏
  return { x: vw - FAB_SIZE - 18, y: vh - FAB_SIZE - 96 };
}

function clampFab(W, p) {
  const vw = W.innerWidth || 1200;
  const vh = W.innerHeight || 900;
  return {
    x: clamp(Math.round(p.x), 6, vw - FAB_SIZE - 6),
    y: clamp(Math.round(p.y), 6, vh - FAB_SIZE - 6),
  };
}

let FAB_DOCK_T = 0;
let FAB_HOVERED = false;
let FAB_DRAGGING = false;
let FAB_BALL_POS = null;

function fabEdgeSide(W, p) {
  const vw = W.innerWidth || 1200;
  const x = Number(p && p.x);
  if (!isFinite(x)) return '';
  const dLeft = x;
  const dRight = vw - (x + FAB_SIZE);
  if (dLeft <= FAB_EDGE_GAP && dLeft <= dRight) return 'left';
  if (dRight <= FAB_EDGE_GAP) return 'right';
  return '';
}

function clearFabDockTimer() {
  if (FAB_DOCK_T) {
    try { clearTimeout(FAB_DOCK_T); } catch (e) { swallow('cap', '清除浮窗停靠定时器', e); }
    FAB_DOCK_T = 0;
  }
}

function dockFab(W, el, side) {
  if (!W || !el || !side) return;
  const vw = W.innerWidth || 1200;
  const vh = W.innerHeight || 900;
  const base = clampFab(W, FAB_BALL_POS || loadFabPos(W));
  const top = clamp(Math.round(base.y - (FAB_DOCK_H - FAB_SIZE) / 2), 6, vh - FAB_DOCK_H - 6);
  const left = side === 'left' ? 0 : Math.max(0, vw - FAB_DOCK_W);
  el.classList.remove('zb-peek');
  el.classList.add('zb-dock');
  el.classList.toggle('zb-dock-left', side === 'left');
  el.classList.toggle('zb-dock-right', side === 'right');
  el.classList.toggle('zb-flip', side === 'left');
  el.style.left = left + 'px';
  el.style.top = top + 'px';
}

function undockFab(W, el, opt) {
  if (!W || !el) return;
  const o = opt || {};
  const wasDocked = el.classList.contains('zb-dock');
  const side = el.classList.contains('zb-dock-left') ? 'left' : (el.classList.contains('zb-dock-right') ? 'right' : '');
  el.classList.remove('zb-dock', 'zb-dock-left', 'zb-dock-right');
  el.classList.toggle('zb-peek', !!(o.peek && (wasDocked || side)));
  const p = clampFab(W, FAB_BALL_POS || loadFabPos(W));
  let x = p.x;
  if (o.peek && side === 'left') x = Math.min(x, 6);
  else if (o.peek && side === 'right') x = Math.max(x, (W.innerWidth || 1200) - FAB_SIZE - 6);
  el.style.left = x + 'px';
  el.style.top = p.y + 'px';
  el.classList.toggle('zb-flip', x + FAB_SIZE / 2 < (W.innerWidth || 1200) / 2);
}

function scheduleFabDock(W, el) {
  clearFabDockTimer();
  if (!W || !el) return;
  if (FAB_DRAGGING || FAB_HOVERED || floatIsOpen(W)) return;
  const p = clampFab(W, FAB_BALL_POS || loadFabPos(W));
  const side = fabEdgeSide(W, p);
  if (!side) {
    if (el.classList.contains('zb-dock')) undockFab(W, el);
    return;
  }
  FAB_DOCK_T = setTimeout(function () {
    FAB_DOCK_T = 0;
    try {
      const curW = stWin();
      if (!curW || !curW.document) return;
      const curEl = curW.document.getElementById(FAB_ID);
      if (!curEl || FAB_DRAGGING || FAB_HOVERED || floatIsOpen(curW)) return;
      const curPos = clampFab(curW, FAB_BALL_POS || loadFabPos(curW));
      const curSide = fabEdgeSide(curW, curPos);
      if (curSide) dockFab(curW, curEl, curSide);
    } catch (e) { swallow('noisy', '悬浮球靠边收纳', e); }
  }, FAB_DOCK_DELAY);
}

function loadFabPos(W) {
  const S = readSettings();
  return clampFab(W, Object.assign(fabDefault(W), S.fab || {}));
}

function placeFab(W, el, p) {
  const clamped = clampFab(W, p);
  FAB_BALL_POS = clamped;
  el.classList.remove('zb-dock', 'zb-dock-left', 'zb-dock-right', 'zb-peek');
  el.style.left = clamped.x + 'px';
  el.style.top = clamped.y + 'px';
  // 球在屏幕左半边时提示放右边，免得跑出视口
  el.classList.toggle('zb-flip', clamped.x + FAB_SIZE / 2 < (W.innerWidth || 1200) / 2);
}

function saveFabPos(W, el) {
  try {
    const S = readSettings();
    const p = FAB_BALL_POS || clampFab(W, { x: parseInt(el.style.left, 10) || 0, y: parseInt(el.style.top, 10) || 0 });
    S.fab = { x: p.x, y: p.y };
    writeSettings(S);
  } catch(e){ swallow('invariant', '读写设置', e); }
}

/* 拖动与点击共用一次按下：移动超过 5px 算拖，否则算点。
   和窗口拖拽用同一套 pointer + mouse 双通道，up 只会真正执行一次。
   常驻的两个监听（按下、右键归位、悬停展球）走作用域；拖动过程中的移动/抬起是
   一次性的，up 里自己就拆干净了，不占作用域的账。 */
function bindFab(W, el) {
  const scope = fabScope(el);
  if (!scope.once('fab')) return;

  scope.listen(el, 'pointerenter', function (ev) {
    if (ev && ev.pointerType === 'touch') return;
    FAB_HOVERED = true;
    clearFabDockTimer();
    if (el.classList.contains('zb-dock')) undockFab(W, el, { peek: true });
  });
  scope.listen(el, 'pointerleave', function (ev) {
    if (ev && ev.pointerType === 'touch') return;
    FAB_HOVERED = false;
    if (!FAB_DRAGGING) {
      if (el.classList.contains('zb-peek')) undockFab(W, el);
      scheduleFabDock(W, el);
    }
  });

  scope.listen(el, 'pointerdown', function (ev) {
    if (ev.button !== 0 && ev.pointerType === 'mouse') return;
    ev.preventDefault();
    clearFabDockTimer();
    const wasDocked = el.classList.contains('zb-dock');
    const r = el.getBoundingClientRect();
    const startPos = wasDocked
      ? clampFab(W, { x: r.left + r.width / 2 - FAB_SIZE / 2, y: r.top + r.height / 2 - FAB_SIZE / 2 })
      : clampFab(W, { x: r.left, y: r.top });
    const st = { mx: ev.clientX, my: ev.clientY, x: startPos.x, y: startPos.y, dragging: false, done: false };
    try { el.setPointerCapture(ev.pointerId); } catch(e){ swallow('cap', '指针捕获', e); }

    const move = function (e) {
      const dx = e.clientX - st.mx;
      const dy = e.clientY - st.my;
      if (!st.dragging && Math.abs(dx) + Math.abs(dy) > 5) {
        st.dragging = true;
        FAB_DRAGGING = true;
        el.classList.add('zb-dragging');
      }
      if (!st.dragging) return;
      placeFab(W, el, clampFab(W, { x: st.x + dx, y: st.y + dy }));
    };
    const up = function () {
      if (st.done) return;
      st.done = true;
      FAB_DRAGGING = false;
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerup', up);
      el.removeEventListener('pointercancel', up);
      el.removeEventListener('lostpointercapture', up);
      W.removeEventListener('mousemove', move);
      W.removeEventListener('mouseup', up);
      try { el.releasePointerCapture(ev.pointerId); } catch(e){ swallow('cap', '指针捕获', e); }
      el.classList.remove('zb-dragging');
      if (st.dragging) {
        saveFabPos(W, el);
        scheduleFabDock(W, el);
        return;
      }
      if (ev.pointerType === 'touch') FAB_HOVERED = false;
      openTerminal().then(syncFab).catch(function (e) {
        console.error(e);
        toastr.error('打开失败：' + (e && e.message ? e.message : e));
      });
    };
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    el.addEventListener('lostpointercapture', up);
    W.addEventListener('mousemove', move);
    W.addEventListener('mouseup', up);
  });
  // 键盘无障碍：聚焦悬浮球后按 Enter / Space 打开或收起终端
  scope.listen(el, 'keydown', function (ev) {
    if (ev.key !== 'Enter' && ev.key !== ' ') return;
    ev.preventDefault();
    openTerminal().then(syncFab).catch(function (e) {
      console.error(e);
      toastr.error('打开失败：' + (e && e.message ? e.message : e));
    });
  });
  // 被拖到屏幕外（换了显示器/改缩放）时，右键一键归位
  scope.listen(el, 'contextmenu', function (ev) {
    ev.preventDefault();
    clearFabDockTimer();
    placeFab(W, el, fabDefault(W));
    saveFabPos(W, el);
    scheduleFabDock(W, el);
  });
}

/* 徽标 = 已召唤且未死亡的单位种类数（同单位不同形制计不同种类）；有编制才显示 */
function syncFab() {
  try {
    const W = stWin();
    if (!W || !W.document) return;
    const el = W.document.getElementById(FAB_ID);
    if (!el) return;
    const open = floatIsOpen(W);
    el.classList.toggle('zb-on', open);
    if (open) {
      clearFabDockTimer();
      if (el.classList.contains('zb-dock')) undockFab(W, el);
    } else {
      scheduleFabDock(W, el);
    }
    let n = 0;
    try { const lq = (Engine.ledgerQuick ? Engine.ledgerQuick() : Engine.ledger()) || {}; n = (lq.kindCount != null ? lq.kindCount : lq.count) || 0; } catch (e) { n = 0; }
    el.classList.toggle('zb-has', n > 0);
    const badge = el.querySelector('.zb-fab-badge');
    if (badge) badge.textContent = n > 99 ? '99+' : String(n);
    const tip = el.querySelector('.zb-fab-tip');
    if (tip) tip.textContent = (open ? '收起招募终端' : '招募终端') + ' ' + String(VERSION);
    el.setAttribute('aria-label', open ? '收起招募终端' : '打开招募终端');
  } catch(e){ swallow('noisy', 'n = (Engine.ledger() || {}', e); }
}

/* 返回 false 表示这个环境挂不上悬浮球（同源被拒），调用方应退回脚本按钮 */
function ensureFab(W) {
  if (!W || !W.document || !W.document.body) return false;
  try {
    const D = W.document;
    ensureFabStyle(W);
    applyShellTheme(W);
    let el = D.getElementById(FAB_ID);
    if (el) { syncFab(); return true; }

    el = D.createElement('div');
    el.id = FAB_ID;
    el.setAttribute('role', 'button');
    el.setAttribute('tabindex', '0');
    el.setAttribute('aria-label', '打开招募终端');
    el.innerHTML = '<span class="zb-fab-tab" aria-hidden="true"><i class="zb-fab-rib"></i></span>'
      + '<span class="zb-fab-ico">' + FAB_NEST_HTML + '</span>'
      + '<span class="zb-fab-badge">0</span>'
      + '<span class="zb-fab-tip">招募终端</span>';
    D.body.appendChild(el);
    placeFab(W, el, loadFabPos(W));
    bindFab(W, el);
    syncFab();
    return true;
  } catch (e) {
    console.warn('[招募书助手] 悬浮球挂载失败，退回脚本按钮：', e);
    return false;
  }
}

async function openTerminal() {
  const W = stWin();

  // 同源访问被拒时退回楼层方案，功能一致，只是不悬浮
  if (!W) { await openTerminalInChat(); return; }

  const st = await Engine.ready();
  if (!st.ok) {
    toastr.warning('世界书暂未就绪，终端以只读诊断模式打开');
  }

  // 交接对象挂在主页面 window 上，面板 iframe 通过 window.parent 取用
  try { W[HANDOFF_KEY] = Engine; } catch(e){ swallow('noisy', 'W[HANDOFF_KEY] = Engine;', e); }

  const alive = W.document.getElementById(FLOAT_ID);
  if (alive && floatIsOpen(W)) {
    alive.classList.add('zb-hidden');
    syncFab();
    return;
  }

  const host = ensureFloat(W);
  if (!host) { await openTerminalInChat(); return; }

  const wasHidden = host.classList.contains('zb-hidden');
  host.classList.remove('zb-hidden');
  if (host.classList.contains('zb-min')) {
    host.classList.remove('zb-min');
    // 折叠按钮的字形要跟着复位，否则展开后还显示「□」
    const minBtn = host.querySelector('[data-act="min"]');
    if (minBtn) minBtn.innerHTML = KL_F_ICONS.minus;
  }
  applyGeom(host, loadGeom(W));

  // 折叠过或首次显示时，优先原地软刷新（<5ms），避免整页重建 892KB iframe
  if (wasHidden) softRefreshFloat(host);

  try { host.scrollIntoView({ block: 'nearest' }); } catch(e){ swallow('cap', '恢复焦点与选区', e); }
  syncFab();
}

/* ---------- 回退：楼层内嵌界面 ---------- */
function buildPanelMessage() {
  return MARK_TERMINAL + '\n```html\n' + PANEL_HTML + '\n```';
}

async function openTerminalInChat() {
  const st = await Engine.ready();
  if (!st.ok) {
    toastr.warning('世界书暂未就绪，终端以只读诊断模式打开');
  }

  let found = -1;
  try {
    let hi = Number(getLastMessageId());
    while (isFinite(hi) && hi >= 0 && found < 0) {
      const lo = Math.max(0, hi - 39);
      const msgs = getChatMessages(lo + '-' + hi, { include_swipes: false }) || [];
      for (let i = msgs.length - 1; i >= 0; i -= 1) {
        const m = msgs[i];
        if (m && m.message && m.message.indexOf(MARK_TERMINAL) >= 0) { found = m.message_id; break; }
      }
      hi = lo - 1;
    }
  } catch(e){ swallow('noisy', '读聊天记录', e); }

  if (found >= 0) {
    await setChatMessages([{ message_id: found, message: buildPanelMessage() }], { refresh: 'affected' });
    try {
      const el = document.querySelector('.mes[mesid="' + found + '"]');
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    } catch(e){ swallow('cap', '恢复焦点与选区', e); }
    toastr.info('招募终端已刷新');
    return;
  }

  await createChatMessages(
    [{ role: 'system', message: buildPanelMessage(), is_hidden: false }],
    { insert_before: 'end' }
  );
  toastr.success('招募终端已就位');
}
