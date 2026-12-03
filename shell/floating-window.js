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
const BRIDGE_CMDS = ['theme', 'style', 'state', 'ready'];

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
  // 外壳只用 token，具体取值由主题注入到 #zb-term-float 上（见 applyShellTheme）。
  // 每个 var() 都留了兜底值，支持区域槽位（--shell-* / --hd-* / --pop-*）并向后兼容基础 token。
  '#zb-term-float{position:fixed;z-index:2147483000;display:flex;flex-direction:column;',
  'background:linear-gradient(180deg,var(--shell-bg,var(--panel,#0d1720)),var(--shell-bg2,var(--bg,#070c11)));',
  'border:1px solid var(--shell-bd,var(--line2,#223741));border-radius:var(--radius,12px);',
  'overflow:hidden;box-shadow:0 30px 80px -30px #000,0 0 0 1px rgba(var(--shell-line-rgb,var(--acc-rgb,62,224,200)),.10);',
  'color:var(--txt,#c6d7e0);min-width:380px;min-height:260px;',
  'font-family:var(--font-ui,"Inter","Segoe UI","PingFang SC","Hiragino Sans GB","Microsoft YaHei","Noto Sans SC",system-ui,sans-serif);-webkit-font-smoothing:antialiased}',

  /* 标题栏：默认走 token 合成顶栏渐变与强调光晕；液态玻璃保留微环境光，哑光切回纯平实色 */
  '#zb-term-float .zb-f-bar{position:relative;display:flex;align-items:center;gap:8px;',
  'padding:0 8px 0 12px;height:38px;flex:0 0 auto;cursor:move;user-select:none;',
  'background-color:var(--hd-bg,transparent);',
  'background-image:linear-gradient(120deg,rgba(var(--hd-acc-rgb,var(--acc-rgb,62,224,200)),var(--hd-glow-a,.09)) 0%,rgba(var(--hd-bg2-rgb,var(--hd-bg-rgb,var(--bg-rgb,7,12,17))),var(--hd-bg2-a,0)) 58%,rgba(var(--hd-acc2-rgb,var(--hd-acc-rgb,var(--acc-rgb,62,224,200))),var(--hd-glow2-a,.02)) 100%)}',
  '#zb-term-float[data-scheme="light"] .zb-f-bar{background-image:linear-gradient(120deg,rgba(var(--hd-bg-rgb,251,228,234),.94) 0%,rgba(var(--hd-bg2-rgb,247,232,214),.90) 62%,rgba(var(--hd-acc2-rgb,181,209,184),.22) 100%)}',
  '#zb-term-float .zb-f-bar::after{content:"";position:absolute;left:12px;right:12px;bottom:0;height:1px;',
  'background:linear-gradient(90deg,var(--hd-acc,var(--acc,#3ee0c8)),rgba(var(--hd-acc-rgb,var(--acc-rgb,62,224,200)),0) 72%);opacity:.45}',
  '#zb-term-float .zb-f-dot{width:7px;height:7px;border-radius:50%;background:var(--hd-acc,var(--acc,#3ee0c8));',
  'box-shadow:0 0 0 3px rgba(var(--hd-acc-rgb,var(--acc-rgb,62,224,200)),.14),0 0 10px var(--hd-acc,var(--acc,#3ee0c8));',
  'animation:zb-f-pulse 2.6s ease-in-out infinite}',
  '@keyframes zb-f-pulse{0%,100%{opacity:1;transform:scale(1)}50%{opacity:.45;transform:scale(.86)}}',
  '#zb-term-float .zb-f-title{font-size:10.5px;letter-spacing:.2em;color:var(--hd-txt,var(--txt-hi,#eaf7f5));',
  'font-weight:700;white-space:nowrap;text-shadow:0 0 16px rgba(var(--hd-acc-rgb,var(--acc-rgb,62,224,200)),.4)}',
  /* 四个窗口按钮绝对居中：左边是标题、右边是三件套，两边宽度不相等，
     用 flex 居中永远会偏，只能脱出文档流自己定位。 */
  '#zb-term-float .zb-f-btns{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);',
  'display:flex;align-items:center;gap:3px;z-index:2}',
  '#zb-term-float .zb-f-tools{margin-left:auto;display:flex;align-items:center;gap:6px;position:relative;z-index:2}',
  '#zb-term-float .zb-f-chip{display:flex;align-items:center;gap:5px;height:26px;padding:0 9px;',
  'border:1px solid var(--ctl-bd,var(--line2,#223741));border-radius:999px;background:rgba(var(--ctl-bg-rgb,var(--sunk-rgb,8,18,26)),.6);',
  'color:var(--txt2,#82a0af);font-family:inherit;font-size:9.5px;letter-spacing:.06em;line-height:1;',
  'cursor:pointer;white-space:nowrap;transition:color .15s,border-color .15s,background .15s}',
  '#zb-term-float .zb-f-chip:hover{color:var(--hd-acc,var(--acc,#3ee0c8));',
  'border-color:rgba(var(--hd-acc-rgb,var(--acc-rgb,62,224,200)),.5);background:rgba(var(--hd-acc-rgb,var(--acc-rgb,62,224,200)),.10)}',
  '#zb-term-float .zb-f-chip i{font-style:normal;color:var(--hd-acc,var(--acc,#3ee0c8));font-size:8px}',
  '#zb-term-float .zb-f-cash{display:flex;align-items:center;gap:6px;height:26px;padding:0 9px;',
  'border:1px solid rgba(var(--warn-rgb,196,158,80),.28);border-radius:999px;',
  'background:linear-gradient(180deg,rgba(var(--warn-rgb,196,158,80),.10),rgba(var(--warn-rgb,196,158,80),.03))}',
  '#zb-term-float .zb-f-cash span{font-size:8px;letter-spacing:.18em;color:var(--warn-fg,#cbb47a);opacity:.75}',
  '#zb-term-float .zb-f-cash b{font-family:var(--font-num,"JetBrains Mono","Cascadia Mono",Consolas,monospace);font-size:12px;font-weight:700;',
  'color:var(--warn,#f0c060);font-variant-numeric:tabular-nums}',
  '#zb-term-float .zb-f-cash.warn{border-color:rgba(255,84,104,.45);background:rgba(255,84,104,.10)}',
  '#zb-term-float .zb-f-cash.warn b{color:#ff5468}',
  /* 窄窗：先砍字再砍标签。窗口下限 380px，左右两摊加上居中那四个按钮塞不下。 */
  '#zb-term-float.zb-f-narrow .zb-f-chip-t{display:none}',
  '#zb-term-float.zb-f-narrow .zb-f-chip{padding:0 7px}',
  '#zb-term-float.zb-f-narrow .zb-f-cash span{display:none}',
  '#zb-term-float.zb-f-narrow .zb-f-title{font-size:9.5px;letter-spacing:.1em}',
  '#zb-term-float.zb-f-tiny .zb-f-dot,#zb-term-float.zb-f-tiny .zb-f-title{display:none}',
  '#zb-term-float.zb-f-tiny .zb-f-bar{padding-left:8px}',
  '#zb-term-float .zb-f-sp{flex:1}',
  '#zb-term-float .zb-f-btn{display:grid;place-items:center;background:transparent;',
  'border:1px solid transparent;color:var(--txt2,#82a0af);width:24px;height:24px;line-height:1;',
  'font-size:12px;cursor:pointer;border-radius:calc(var(--radius-sm,6px) - 1px);',
  'font-family:inherit;padding:0;transition:color .15s,background .15s,border-color .15s}',
  '#zb-term-float .zb-f-btn:hover{color:var(--hd-acc,var(--acc,#3ee0c8));border-color:rgba(var(--hd-acc-rgb,var(--acc-rgb,62,224,200)),.45);',
  'background:rgba(var(--hd-acc-rgb,var(--acc-rgb,62,224,200)),.12)}',
  '#zb-term-float .zb-f-btn:last-of-type:hover{color:#ff5468;border-color:rgba(255,84,104,.5);',
  'background:rgba(255,84,104,.14)}',

  '#zb-term-float .zb-f-body{flex:1;min-height:0;position:relative}',
  '#zb-term-float .zb-f-frame{display:block;width:100%;height:100%;border:0;background:var(--canvas-bg,var(--bg,#070c11))}',
  '#zb-term-float .zb-f-grip{position:absolute;right:0;bottom:0;width:18px;height:18px;cursor:nwse-resize;',
  'background-image:repeating-linear-gradient(135deg,transparent 0 3px,var(--line3,#1b2d37) 3px 4px);',
  'background-position:bottom right;opacity:.55;transition:opacity .15s}',
  '#zb-term-float .zb-f-grip:hover{opacity:1}',
  '#zb-term-float.zb-min{min-height:0}',
  '#zb-term-float.zb-dragging,#zb-term-float.zb-dragging *{user-select:none!important}',
  '#zb-term-float.zb-dragging .zb-f-frame{pointer-events:none}',
  '#zb-term-float.zb-min .zb-f-body,#zb-term-float.zb-min .zb-f-grip{display:none}',
  '#zb-term-float.zb-hidden{display:none}',
  /* 全屏（v3.11.0）：原生 Fullscreen API 不可用时退成「铺满视口」，两条路共用同一个按钮与同一个开关状态。 */
  '#zb-term-float.zb-full{position:fixed!important;left:0!important;top:0!important;',
  'width:100vw!important;height:100vh!important;max-width:none!important;max-height:none!important;',
  'border-radius:0!important}',
  '#zb-term-float.zb-full .zb-f-grip{display:none}',
  '#zb-term-float.zb-full .zb-f-bar{cursor:default}',
  '#zb-term-float .zb-f-btn.on{color:var(--hd-acc,var(--acc,#3ee0c8));border-color:rgba(var(--hd-acc-rgb,var(--acc-rgb,62,224,200)),.5);',
  'background:rgba(var(--hd-acc-rgb,var(--acc-rgb,62,224,200)),.14)}',
  '#zb-term-float .zb-f-toast{position:absolute;left:50%;bottom:14px;transform:translateX(-50%);',
  'display:flex;align-items:center;gap:8px;background:var(--pop-bg2,var(--sunk,#08121a));',
  'border:1px solid var(--ctl-bd,var(--line2,#223741));color:var(--txt,#c6d7e0);border-radius:999px;',
  'font-size:11px;padding:5px 13px;z-index:9;pointer-events:none;opacity:0;letter-spacing:.03em;',
  'box-shadow:0 14px 30px -18px #000;transition:opacity .2s}',
  '#zb-term-float .zb-f-toast::before{content:"";width:5px;height:5px;border-radius:50%;',
  'background:var(--pop-acc,var(--acc,#3ee0c8));box-shadow:0 0 8px var(--pop-acc,var(--acc,#3ee0c8))}',
  '#zb-term-float .zb-f-toast.on{opacity:1}',

  /* ---------- 液态玻璃：外壳 ----------
     面板 iframe 里 body 是透明的，真正能起雾的只有这一层：只有宿主页面
     上的元素才够得着页面后面的东西。磨砂版把底色抬到接近不透明（.90）：
     透光但不透视，同时把 --canvas-glow* 三路画布光晕铺上来，悬浮态也能看见主题环境光。
     颜色 token 由主题注入（作用域已被换成 #zb-term-float）。 */
  '#zb-term-float[data-style="liquid"]{',
  '--radius:calc(var(--th-radius,8px) * 1.1);--radius-md:calc(var(--th-radius-md,6px) * 1.1);--radius-sm:calc(var(--th-radius-sm,4px) * 1.1);',
  'background:linear-gradient(158deg,rgba(255,255,255,.065),rgba(255,255,255,.018) 40%,rgba(255,255,255,.01) 70%,rgba(255,255,255,.035)),',
  'radial-gradient(760px 420px at 10% -8%,rgba(var(--canvas-glow-rgb,var(--acc-rgb,92,230,86)),var(--canvas-glow-a,.18)),transparent 70%),',
  'radial-gradient(680px 360px at 94% 2%,rgba(var(--canvas-glow2-rgb,var(--acc2-rgb,124,150,139)),var(--canvas-glow2-a,.14)),transparent 72%),',
  'radial-gradient(900px 520px at 50% 112%,rgba(var(--canvas-glow3-rgb,var(--canvas-glow-rgb,var(--acc-rgb,92,230,86))),var(--canvas-glow3-a,.10)),transparent 74%),',
  'linear-gradient(180deg,rgba(var(--shell-bg-rgb,var(--panel-rgb,22,28,26)),.88),rgba(var(--shell-bg2-rgb,var(--bg-rgb,11,14,13)),.92));',
  'border:1px solid color-mix(in oklab,var(--shell-bd,rgba(255,255,255,.16)) 72%,rgba(255,255,255,.12));border-radius:var(--radius,12px);',
  '-webkit-backdrop-filter:blur(34px) saturate(125%);backdrop-filter:blur(34px) saturate(125%);',
  'box-shadow:0 34px 90px -26px rgba(0,0,0,.8),inset 0 1px 0 rgba(255,255,255,.24),',
  'inset 0 -1px 0 rgba(255,255,255,.08),0 0 0 1px rgba(var(--shell-line-rgb,var(--acc-rgb,92,230,86)),.10)}',
  '#zb-term-float[data-style="liquid"] .zb-f-bar{',
  'background-color:rgba(var(--hd-bg-rgb,var(--bg-rgb,11,14,13)),.66);',
  'background-image:linear-gradient(120deg,rgba(var(--hd-acc-rgb,var(--acc-rgb,92,230,86)),var(--hd-glow-a,.12)),rgba(var(--hd-bg2-rgb,var(--hd-bg-rgb,var(--bg-rgb,11,14,13))),var(--hd-bg2-a,.35)) 56%,rgba(var(--hd-acc2-rgb,var(--hd-acc-rgb,var(--acc-rgb,92,230,86))),var(--hd-glow2-a,.10)));',
  'border-radius:var(--radius,12px) var(--radius,12px) 0 0}',
  '#zb-term-float[data-style="liquid"] .zb-f-bar::after{background:linear-gradient(90deg,rgba(var(--hd-acc-rgb,255,255,255),.35),rgba(255,255,255,0) 72%)}',
  '#zb-term-float[data-style="liquid"] .zb-f-btn{border-radius:999px}',
  '#zb-term-float[data-style="liquid"] .zb-f-chip{',
  'background:rgba(255,255,255,.07);border-color:rgba(255,255,255,.16)}',
  '#zb-term-float[data-style="liquid"] .zb-f-cash{',
  'background:linear-gradient(180deg,rgba(255,255,255,.08),rgba(255,255,255,.02));',
  'border-color:rgba(255,255,255,.16)}',
  /* iframe 必须透明，否则外壳的模糊被一块不透明的画布盖住，玻璃就白做了 */
  '#zb-term-float[data-style="liquid"] .zb-f-frame{background:transparent}',
  '#zb-term-float[data-style="liquid"] .zb-f-grip{border-radius:0 0 var(--radius,12px) 0;opacity:.4}',
  '#zb-term-float[data-style="liquid"] .zb-f-toast{',
  'border:1px solid rgba(255,255,255,.16);',
  'background:linear-gradient(180deg,rgba(255,255,255,.07),rgba(255,255,255,.02)),rgba(var(--pop-bg2-rgb,var(--sunk-rgb,7,9,8)),.94);',
  '-webkit-backdrop-filter:blur(18px);backdrop-filter:blur(18px)}',

  /* ---------- 丝绒哑光：外壳 ---------- */
  '#zb-term-float[data-style="matte"]{',
  '--radius:calc(var(--th-radius,8px) * 0.9);--radius-md:calc(var(--th-radius-md,6px) * 0.9);--radius-sm:calc(var(--th-radius-sm,4px) * 0.9);',
  'background:radial-gradient(760px 420px at 10% -8%,rgba(var(--canvas-glow-rgb,var(--acc-rgb,92,230,86)),calc(var(--canvas-glow-a,.14) * 0.48)),transparent 70%),',
  'radial-gradient(680px 360px at 94% 2%,rgba(var(--canvas-glow2-rgb,var(--acc2-rgb,124,150,139)),calc(var(--canvas-glow2-a,.10) * 0.42)),transparent 72%),',
  'linear-gradient(180deg,var(--shell-bg,var(--panel,#161c1a)),var(--shell-bg2,var(--bg,#0b0e0d)));',
  'border:1px solid var(--matte-shell-bd,color-mix(in oklab,var(--shell-bd,rgba(255,255,255,.12)) 55%,transparent));border-radius:var(--radius,10px);',
  'box-shadow:0 32px 84px -24px rgba(0,0,0,.94)}',
  '#zb-term-float[data-style="matte"] .zb-f-bar{background-color:var(--hd-bg,var(--bg,#0b0e0d));background-image:linear-gradient(120deg,rgba(var(--hd-acc-rgb,var(--acc-rgb,92,230,86)),calc(var(--hd-glow-a,.08) * 0.65)) 0%,rgba(var(--hd-bg2-rgb,var(--hd-bg-rgb,var(--bg-rgb,11,14,13))),var(--hd-bg2-a,.85)) 56%,rgba(var(--hd-acc2-rgb,var(--hd-acc-rgb,var(--acc-rgb,92,230,86))),calc(var(--hd-glow2-a,.04) * 0.65)) 100%);border-radius:var(--radius,10px) var(--radius,10px) 0 0}',
  '#zb-term-float[data-style="matte"] .zb-f-bar::after{opacity:.18}',
  '#zb-term-float[data-style="matte"] .zb-f-title{text-shadow:none}',
  '#zb-term-float[data-style="matte"] .zb-f-chip{background:var(--ctl-bg,var(--panel,#161c1a));color:var(--ink2,var(--txt2,#96a39d));border-color:transparent}',
  '#zb-term-float[data-style="matte"] .zb-f-chip:hover{background:var(--card-hover,var(--panel2,#1e2623));color:var(--hd-acc,var(--acc,#5ce656));border-color:transparent}',
  '#zb-term-float[data-style="matte"] .zb-f-cash{background:rgba(var(--warn-rgb,235,176,53),.09);border-color:transparent}',
  '#zb-term-float[data-style="matte"] .zb-f-grip{border-radius:0 0 var(--radius,10px) 0}',
  '#zb-term-float[data-style="matte"] .zb-f-toast{background:var(--pop-bg,var(--panel2,#1e2623));border:1px solid var(--matte-pop-bd,color-mix(in oklab,var(--pop-bd,rgba(255,255,255,.12)) 55%,transparent))}',

  /* ---------- 浅色主题外壳适配（data-scheme="light"） ---------- */
  '#zb-term-float[data-scheme="light"]{box-shadow:0 24px 64px -26px rgba(var(--shade-rgb,36,24,27),.36),0 0 0 1px rgba(var(--shell-line-rgb,var(--acc-rgb,191,66,101)),.14)}',
  '#zb-term-float[data-scheme="light"] .zb-f-title{text-shadow:none}',
  '#zb-term-float[data-scheme="light"] .zb-f-chip{background:rgba(var(--ctl-bg-rgb,255,253,251),.86);border-color:var(--ctl-bd,#dfc1c9);color:var(--txt2,#5a484d)}',
  '#zb-term-float[data-scheme="light"] .zb-f-btn{color:var(--txt2,#5a484d)}',
  '#zb-term-float[data-scheme="light"][data-style="liquid"]{',
  'background:linear-gradient(158deg,rgba(255,255,255,.52),rgba(255,255,255,.16) 44%,rgba(var(--shell-bg2-rgb,248,239,232),.36)),',
  'radial-gradient(760px 420px at 10% -8%,rgba(var(--canvas-glow-rgb,var(--acc-rgb,191,66,101)),var(--canvas-glow-a,.38)),transparent 70%),',
  'radial-gradient(680px 360px at 94% 2%,rgba(var(--canvas-glow2-rgb,var(--acc2-rgb,52,102,75)),var(--canvas-glow2-a,.32)),transparent 72%),',
  'radial-gradient(900px 520px at 50% 112%,rgba(var(--canvas-glow3-rgb,var(--canvas-glow-rgb,var(--acc-rgb,252,229,204))),var(--canvas-glow3-a,.26)),transparent 74%),',
  'rgba(var(--shell-bg-rgb,255,253,251),.84);',
  'border-color:rgba(var(--shell-bd-rgb,228,196,204),.72);',
  'box-shadow:0 28px 72px -26px rgba(var(--shade-rgb,36,24,27),.32),inset 0 1px 0 rgba(255,255,255,.92),0 0 0 1px rgba(var(--shell-line-rgb,var(--acc-rgb,191,66,101)),.12)}',
  '#zb-term-float[data-scheme="light"][data-style="liquid"] .zb-f-bar{background-color:rgba(var(--hd-bg-rgb,251,228,234),.82);background-image:linear-gradient(120deg,rgba(var(--hd-bg-rgb,251,228,234),.52),rgba(var(--hd-bg2-rgb,247,232,214),var(--hd-bg2-a,.60)) 58%,rgba(var(--hd-acc2-rgb,var(--hd-acc-rgb,52,102,75)),var(--hd-glow2-a,.12)))}',
  '#zb-term-float[data-scheme="light"][data-style="liquid"] .zb-f-chip{background:rgba(255,255,255,.78);border-color:rgba(var(--ctl-bd-rgb,223,193,201),.75)}',
  '#zb-term-float[data-scheme="light"][data-style="liquid"] .zb-f-cash{background:rgba(255,255,255,.75);border-color:rgba(var(--warn-rgb,158,93,9),.32)}',
  '#zb-term-float[data-scheme="light"][data-style="liquid"] .zb-f-toast{background:rgba(var(--pop-bg-rgb,255,253,251),.95);border-color:rgba(var(--pop-bd-rgb,214,90,123),.28)}',
  '#zb-term-float[data-scheme="light"][data-style="matte"]{border-color:var(--matte-shell-bd,color-mix(in oklab,var(--shell-bd,rgba(var(--shade-rgb,36,24,27),.14)) 60%,transparent));box-shadow:0 24px 64px -24px rgba(var(--shade-rgb,36,24,27),.28)}',
  '#zb-term-float[data-scheme="light"][data-style="matte"] .zb-f-toast{border-color:var(--matte-pop-bd,color-mix(in oklab,var(--pop-bd,rgba(var(--shade-rgb,36,24,27),.14)) 55%,transparent))}',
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
      if (S.theme) host.setAttribute('data-theme', S.theme);
      host.setAttribute('data-scheme', S.themeScheme === 'light' ? 'light' : 'dark');
    }
  } catch(e){ swallow('invariant', '读写设置', e); }
}

/* 把界面风格 id 打到悬浮窗外壳与悬浮球上。
   风格 CSS 在 FLOAT_CSS / FAB_CSS 里以 [data-style="..."] 属性选择器生效，
   面板 iframe 内部用的是同一套 id，两边的玻璃才对得上。 */
function applyShellStyle(W) {
  if (!W || !W.document) return;
  let id = 'liquid';
  try { id = readSettings().style || 'liquid'; } catch(e){ swallow('invariant', '读写设置', e); }
  try {
    const host = W.document.getElementById(FLOAT_ID);
    if (host) host.setAttribute('data-style', id);
    const fab = W.document.getElementById(FAB_ID);
    if (fab) fab.setAttribute('data-style', id);
  } catch(e){ swallow('noisy', '摆放浮窗', e); }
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
  const h = Math.max(240, Math.min(Math.round(vh * 0.9), vh - 12));
  const w = Math.max(360, Math.min(Math.round(h * WIN_ASPECT), vw - 8));
  return { w: w, h: h };
}

function clampGeom(W, g) {
  const vw = W.innerWidth || 1200;
  const vh = W.innerHeight || 900;
  const d = defaultGeom(W);
  const w = Math.max(360, Math.min(g.w || d.w, vw - 8));
  const h = Math.max(240, Math.min(g.h || d.h, vh - 12));
  // 允许窗口有一部分探出屏幕，但至少留 140px 在可视区里，
  // 否则在窄屏上 w 接近 vw 时左右可移动范围只剩几像素，拖起来像「拖不动」。
  const keepX = Math.min(140, w);
  const keepY = Math.min(160, h);
  const x = Math.max(keepX - w, Math.min(g.x == null ? Math.round((vw - w) / 2) : g.x, vw - keepX));
  const y = Math.max(0, Math.min(g.y == null ? 56 : g.y, vh - keepY));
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
    if (d.theme.scheme) host.setAttribute('data-scheme', d.theme.scheme === 'light' ? 'light' : 'dark');
  }
  if (d.style) {
    set('.zb-f-chip[data-chip="style"] .zb-f-chip-t', d.style.name || '风格');
    if (d.style.id) {
      host.setAttribute('data-style', d.style.id);
      const fab = host.ownerDocument.getElementById(FAB_ID);
      if (fab) fab.setAttribute('data-style', d.style.id);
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
  btn.innerHTML = on ? '&#10529;' : '&#10530;';
  btn.setAttribute('title', on ? '退出全屏（Esc）' : '全屏（Esc）');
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
      if (mb) mb.innerHTML = '&#8211;';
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
      btn.innerHTML = wasMin ? '&#8211;' : '&#9633;';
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
  applyShellStyle(W);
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
    + '<div class="zb-f-btns">'
    + '<button class="zb-f-btn" data-act="reload" title="重新载入界面">&#8635;</button>'
    + '<button class="zb-f-btn" data-act="recenter" title="回到默认位置">&#9974;</button>'
    + '<button class="zb-f-btn" data-act="full" title="全屏（Esc）" aria-pressed="false">&#10530;</button>'
    + '<button class="zb-f-btn" data-act="min" title="折叠">&#8211;</button>'
    + '<button class="zb-f-btn" data-act="close" title="关闭">&#10005;</button>'
    + '</div>'
    + '<div class="zb-f-tools">'
    + '<button class="zb-f-chip" data-chip="theme" title="切换视觉主题"><i>&#9670;</i>'
    + '<span class="zb-f-chip-t">战术绿</span></button>'
    + '<button class="zb-f-chip" data-chip="style" title="切换界面风格"><i>&#9672;</i>'
    + '<span class="zb-f-chip-t">液态玻璃</span></button>'
    + '<span class="zb-f-cash"><span>CREDITS</span><b>--</b></span>'
    + '</div>'
    + '</div>'
    + '<div class="zb-f-body"><iframe class="zb-f-frame" title="招募终端"></iframe></div>'
    + '<div class="zb-f-grip" title="拖动缩放"></div>'
    + '<div class="zb-f-toast"></div>';

  D.body.appendChild(host);
  // 节点刚建出来，属性只能现在打（applyShellStyle 同时照顾外壳与悬浮球）
  applyShellStyle(W);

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
  applyShellStyle(stWin());
  try {
    const frame = host.querySelector('.zb-f-frame');
    // 重新载入保留同一枚令牌：面板还是同一个面板，只是重开一次
    frame.setAttribute('srcdoc', panelSrcDoc(bridgeTokenOnce()));
  } catch(e){ swallow('noisy', '改宿主节点', e); }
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
const FAB_ICON_SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="100%" height="100%" aria-hidden="true">'
  + '<defs><linearGradient id="zb-fab-grad" class="zb-fab-grad" x1="0" y1="0" x2="1" y2="1">'
  + '<stop class="zb-g1" offset="0"/><stop class="zb-g2" offset=".38"/>'
  + '<stop class="zb-g3" offset=".72"/><stop class="zb-g4" offset="1"/>'
  + '</linearGradient></defs>'
  + '<path fill="url(#zb-fab-grad) #3ee0c8" d="' + 'M12 4c4.41 0 8 3.59 8 8s-3.59 8-8 8s-8-3.59-8-8s3.59-8 8-8m.06 9.34v2.14a3.46 3.46 0 0 1-2.54-1.01c-1.12-1.12-1.3-2.8-.59-4.13l-1.1-1.1c-1.28 1.94-1.07 4.59.64 6.29A4.95 4.95 0 0 0 12 17h.06v2l2.83-2.83zm3.48-4.88c-.99-.99-2.3-1.46-3.6-1.45V5L9.11 7.83l2.83 2.83V8.51H12c.9 0 1.79.34 2.48 1.02c1.12 1.12 1.3 2.8.59 4.13l1.1 1.1a5.03 5.03 0 0 0-.63-6.3' + '" opacity=".3"/>'
  + '<path fill="url(#zb-fab-grad) #3ee0c8" d="' + 'M12 4c4.41 0 8 3.59 8 8s-3.59 8-8 8s-8-3.59-8-8s3.59-8 8-8m0-2C6.48 2 2 6.48 2 12s4.48 10 10 10s10-4.48 10-10S17.52 2 12 2m.06 11.34v2.14a3.46 3.46 0 0 1-2.54-1.01c-1.12-1.12-1.3-2.8-.59-4.13l-1.1-1.1c-1.28 1.94-1.07 4.59.64 6.29A4.95 4.95 0 0 0 12 17h.06v2l2.83-2.83zm3.48-4.88c-.99-.99-2.3-1.46-3.6-1.45V5L9.11 7.83l2.83 2.83V8.51H12c.9 0 1.79.34 2.48 1.02c1.12 1.12 1.3 2.8.59 4.13l1.1 1.1a5.03 5.03 0 0 0-.63-6.3' + '"/>'
  + '</svg>';
const FAB_CSS = [
  /* 无底盘：整颗球就是那圈循环箭头本身。
     上一版是「深色圆盘 + 描边 + 内圈 + 外呼吸环」四层同心圆把 28px 的图标围在中间，
     远看像一颗黑色纽扣。现在四层全拆掉（底色 / 边框 / 内圈伪元素 / 外呼吸环都不再画），
     只留图标发光——图标自己就是按钮的形状。
     颜色走 --acc：主题一换，整颗球跟着换色，不存在「盘面跟主题偏色」的问题了。 */
  '#zb-term-fab{position:fixed;z-index:2147482990;width:48px;height:48px;border-radius:50%;box-sizing:border-box;',
  'display:flex;align-items:center;justify-content:center;cursor:pointer;user-select:none;touch-action:none;',
  'background:none;border:0;color:var(--acc,#3ee0c8);',
  // 阴影只做「浮起」的暗示，不带任何实心圆：0 0 0 1px 那圈实线也去掉，否则又成了一层描边。
  'filter:drop-shadow(0 4px 10px rgba(0,0,0,.55)) drop-shadow(0 0 10px rgba(var(--acc-rgb,62,224,200),.45));',
  'font-family:var(--font-ui,inherit);transition:left .24s cubic-bezier(.2,.9,.3,1),top .24s cubic-bezier(.2,.9,.3,1),width .22s ease,height .22s ease,border-radius .22s ease,transform .16s cubic-bezier(.2,.9,.3,1),filter .22s}',
  '#zb-term-fab:hover{transform:translateY(-1px) scale(1.05);',
  'filter:drop-shadow(0 6px 14px rgba(0,0,0,.6)) drop-shadow(0 0 16px rgba(var(--acc-rgb,62,224,200),.85))}',
  '#zb-term-fab:active{transform:scale(.94)}',
  '#zb-term-fab.zb-dragging{cursor:grabbing;transition:none;filter:drop-shadow(0 4px 10px rgba(0,0,0,.6))}',
  '#zb-term-fab.zb-peek::before{content:"";position:absolute;top:-4px;bottom:-4px;left:-10px;right:-10px}',
  '#zb-term-fab .zb-fab-tab{display:none;position:absolute;inset:0;pointer-events:none;border-radius:inherit;',
  'background:linear-gradient(180deg,rgba(var(--panel-rgb,13,23,32),.94),rgba(var(--sunk-rgb,8,18,26),.96));',
  'border:1px solid rgba(var(--acc-rgb,62,224,200),.42);',
  'box-shadow:0 8px 24px -8px rgba(0,0,0,.72),0 0 12px rgba(var(--acc-rgb,62,224,200),.18)}',
  '#zb-term-fab .zb-fab-rib{position:absolute;left:50%;top:11px;bottom:11px;width:3px;transform:translateX(-50%);border-radius:99px;',
  'background:linear-gradient(180deg,var(--acc,#3ee0c8),var(--acc2,#159f96));',
  'box-shadow:0 0 8px rgba(var(--acc-rgb,62,224,200),.75)}',
  '#zb-term-fab.zb-dock{width:20px;height:56px;filter:drop-shadow(0 4px 12px rgba(0,0,0,.55))}',
  '#zb-term-fab.zb-dock:hover{transform:none;filter:drop-shadow(0 6px 16px rgba(0,0,0,.65))}',
  '#zb-term-fab.zb-dock.zb-dock-left{border-radius:0 10px 10px 0}',
  '#zb-term-fab.zb-dock.zb-dock-right{border-radius:10px 0 0 10px}',
  '#zb-term-fab.zb-dock .zb-fab-tab{display:block}',
  '#zb-term-fab.zb-dock.zb-dock-left .zb-fab-tab{border-left:0}',
  '#zb-term-fab.zb-dock.zb-dock-right .zb-fab-tab{border-right:0}',
  /* 图标撑满整颗球：48px 的容器塞 120% 的 svg。
     多出来的 20% 不是为了溢出，是为了抵消图形自己的留白——SVG 的 viewBox 是 0 0 24 24，
     而圆环只画在 2→22 之间（直径 20/24），直接设 100% 时四边各差 4px，球边上永远空一圈。
     放大 1.2 倍之后圆环外沿正好落到 48px 的边线上，才是真的要的「撑满」。 */
  '#zb-term-fab .zb-fab-ico{width:120%;height:120%;flex:none;pointer-events:none;display:flex;',
  'align-items:center;justify-content:center;color:inherit;opacity:.94;transition:opacity .18s}',
  '#zb-term-fab .zb-fab-ico svg{width:100%;height:100%;display:block;overflow:visible}',
  '#zb-term-fab:hover .zb-fab-ico,#zb-term-fab.zb-on .zb-fab-ico{opacity:1}',
  /* 图标顺时针自转：静止的「循环箭头」像一块死图，转起来才像在跑。
     基础转速很慢（9 秒一圈），余光能看见、盯着看又不闹。
     hover 与展开态再叠一层同向自转（6 秒一圈），两层合成约 3.6 秒一圈——
     所以是两段「同方向、不同周期」的动画叠出快慢，而不是发包时去改 duration：
     改 duration 会让浏览器按「已过时间 ÷ 新时长」重算进度，图标会原地闪一下角度。
     外层那层平时是 paused：暂停把当前角度原地冻住，进出都没有跳变。
     reduced-motion 下整段关掉，晕动敏感的用户看到的是一枚静止图标。 */
  '#zb-term-fab .zb-fab-ico{animation:zb-fab-spin 9s linear infinite}',
  '#zb-term-fab .zb-fab-ico svg{animation:zb-fab-spin 6s linear infinite;animation-play-state:paused}',
  '#zb-term-fab:hover .zb-fab-ico svg,#zb-term-fab.zb-on .zb-fab-ico svg{animation-play-state:running}',
  '@keyframes zb-fab-spin{from{transform:rotate(0deg)}to{transform:rotate(360deg)}}',
  /* 渐变流动：球里那圈箭头填的是一条主题渐变，四个 stop 沿调色板依次滚动。
     四个 stop 共用一条 keyframes、只错开负延迟（0 / -1.75 / -3.5 / -5.25 秒 = 1/4 周期的整数倍），
     颜色于是绕着圈跑，而不是四个点同时明灭。
     负延迟让 t=0 时动画色恰好等于各自的静态 stop-color：挂载那一刻、以及 reduced-motion
     关掉动画之后，颜色都不会跳一下。
     7 秒一轮，比自转的 9 秒快一档：渐变在流、图标在转，两个周期错开才不会看成一整块在晃。
     四站取 --acc-bd（压暗强调色）/ --acc / --acc2 / --violet：三套主题的三档强调色是同一个色，
     少了那站压暗色，渐变就退化成纯色了。 */
  '#zb-term-fab .zb-fab-grad stop{animation:zb-fab-flow 7s linear infinite}',
  '#zb-term-fab .zb-fab-grad .zb-g1{stop-color:var(--acc-bd,#1d4f4f);animation-delay:0s}',
  '#zb-term-fab .zb-fab-grad .zb-g2{stop-color:var(--acc,#3ee0c8);animation-delay:-1.75s}',
  '#zb-term-fab .zb-fab-grad .zb-g3{stop-color:var(--acc2,#159f96);animation-delay:-3.5s}',
  '#zb-term-fab .zb-fab-grad .zb-g4{stop-color:var(--violet,#a78bfa);animation-delay:-5.25s}',
  '@keyframes zb-fab-flow{0%{stop-color:var(--acc-bd,#1d4f4f)}25%{stop-color:var(--acc,#3ee0c8)}',
  '50%{stop-color:var(--acc2,#159f96)}75%{stop-color:var(--violet,#a78bfa)}',
  '100%{stop-color:var(--acc-bd,#1d4f4f)}}',
  '@media (prefers-reduced-motion:reduce){#zb-term-fab .zb-fab-ico,',
  '#zb-term-fab .zb-fab-ico svg,',
  '#zb-term-fab .zb-fab-grad stop{animation:none}}',
  '@media (prefers-reduced-motion:reduce){#zb-term-fab{transition:none}}',
  /* 展开态原来靠外圈呼吸环提示，环没了，改由图标自己发亮：
     光晕扩大一档，等于「这颗球现在是亮的」，不额外加任何形状。 */
  '#zb-term-fab.zb-on{filter:drop-shadow(0 4px 10px rgba(0,0,0,.55))',
  ' drop-shadow(0 0 18px rgba(var(--acc-rgb,62,224,200),.9))}',
  '#zb-term-fab.zb-dock .zb-fab-ico{display:none}',
  '#zb-term-fab .zb-fab-badge{position:absolute;right:-6px;top:-6px;min-width:18px;height:18px;padding:0 4px;',
  'box-sizing:border-box;border-radius:999px;background:var(--acc,#3ee0c8);color:var(--on-acc,#06110f);',
  'border:1px solid rgba(0,0,0,.35);font-size:9.5px;font-weight:700;line-height:16px;text-align:center;display:none;',
  'box-shadow:0 0 14px rgba(var(--acc-rgb,62,224,200),.8)}',
  '#zb-term-fab.zb-dock .zb-fab-badge{min-width:15px;height:15px;padding:0 3px;font-size:8.5px;line-height:13px;top:-4px;z-index:2}',
  '#zb-term-fab.zb-dock.zb-dock-right .zb-fab-badge{right:auto;left:-5px}',
  '#zb-term-fab.zb-dock.zb-dock-left .zb-fab-badge{right:-5px}',
  '#zb-term-fab.zb-has .zb-fab-badge{display:block}',
  '#zb-term-fab .zb-fab-tip{position:absolute;right:calc(100% + 12px);top:50%;transform:translateY(-50%);',
  'white-space:nowrap;background:var(--sunk,#08121a);border:1px solid var(--line2,#223741);',
  'color:var(--txt,#c6d7e0);font-size:11px;padding:4px 11px;border-radius:999px;',
  'opacity:0;pointer-events:none;transition:opacity .16s;letter-spacing:.05em;',
  'box-shadow:0 14px 30px -18px #000}',
  '#zb-term-fab:hover .zb-fab-tip{opacity:1}',
  // 球靠到左半屏时提示改到右边，免得跑出视口
  '#zb-term-fab.zb-flip .zb-fab-tip{right:auto;left:calc(100% + 12px)}',
  /* ---------- 液态玻璃：悬浮球 ----------
     上一版这里给球铺了一层玻璃底（渐变 + 近不透明底色 + blur + 白边），
     无底盘之后那层玻璃自己也成了「一圈黑」的来源，同样撤掉。
     材质风格现在只作用于提示气泡——球本身只剩图标，没有任何底色可谈。 */
  '#zb-term-fab[data-style="liquid"]{background:none;border:0;box-shadow:none;',
  '-webkit-backdrop-filter:none;backdrop-filter:none}',
  '#zb-term-fab[data-style="liquid"]:hover{background:none;border:0;box-shadow:none}',
  '#zb-term-fab[data-style="liquid"] .zb-fab-tip{',
  'border:1px solid rgba(255,255,255,.16);',
  'background:linear-gradient(180deg,rgba(255,255,255,.07),rgba(255,255,255,.02)),rgba(var(--sunk-rgb,8,18,26),.93);',
  '-webkit-backdrop-filter:blur(18px);backdrop-filter:blur(18px)}',
  '#zb-term-fab.zb-dock[data-style="liquid"] .zb-fab-tab{',
  'background:linear-gradient(160deg,rgba(255,255,255,.12),rgba(255,255,255,.03)),rgba(var(--sunk-rgb,8,18,26),.82);',
  'border-color:rgba(255,255,255,.22);',
  '-webkit-backdrop-filter:blur(18px) saturate(130%);backdrop-filter:blur(18px) saturate(130%);',
  'box-shadow:0 10px 26px -8px rgba(0,0,0,.72),inset 0 1px 0 rgba(255,255,255,.22)}',
  '#zb-term-fab[data-style="matte"] .zb-fab-tip{',
  'border:1px solid rgba(255,255,255,.06);background:var(--panel2,#16221f)}',
  '#zb-term-fab.zb-dock[data-style="matte"] .zb-fab-tab{',
  'background:var(--panel2,#16221f);border-color:rgba(255,255,255,.08)}',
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
    x: Math.max(6, Math.min(Math.round(p.x), vw - FAB_SIZE - 6)),
    y: Math.max(6, Math.min(Math.round(p.y), vh - FAB_SIZE - 6)),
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
    try { clearTimeout(FAB_DOCK_T); } catch (e) {}
    FAB_DOCK_T = 0;
  }
}

function dockFab(W, el, side) {
  if (!W || !el || !side) return;
  const vw = W.innerWidth || 1200;
  const vh = W.innerHeight || 900;
  const base = clampFab(W, FAB_BALL_POS || loadFabPos(W));
  const top = Math.max(6, Math.min(Math.round(base.y - (FAB_DOCK_H - FAB_SIZE) / 2), vh - FAB_DOCK_H - 6));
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
    W.addEventListener('mousemove', move);
    W.addEventListener('mouseup', up);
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

/* 徽标 = 在役单位数；有编制才显示，避免空账本挂个 0 太吵 */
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
    try { n = (Engine.ledger() || {}).count || 0; } catch (e) { n = 0; }
    el.classList.toggle('zb-has', n > 0);
    const badge = el.querySelector('.zb-fab-badge');
    if (badge) badge.textContent = n > 99 ? '99+' : String(n);
    const tip = el.querySelector('.zb-fab-tip');
    if (tip) tip.textContent = open ? '收起招募终端' : '招募终端';
  } catch(e){ swallow('noisy', 'n = (Engine.ledger() || {}', e); }
}

/* 返回 false 表示这个环境挂不上悬浮球（同源被拒），调用方应退回脚本按钮 */
function ensureFab(W) {
  if (!W || !W.document || !W.document.body) return false;
  try {
    const D = W.document;
    ensureFabStyle(W);
    applyShellTheme(W);
    applyShellStyle(W);
    let el = D.getElementById(FAB_ID);
    if (el) { syncFab(); return true; }

    el = D.createElement('div');
    el.id = FAB_ID;
    el.innerHTML = '<span class="zb-fab-tab" aria-hidden="true"><i class="zb-fab-rib"></i></span>'
      + '<span class="zb-fab-ico">' + FAB_ICON_SVG + '</span>'
      + '<span class="zb-fab-badge">0</span>'
      + '<span class="zb-fab-tip">招募终端</span>';
    D.body.appendChild(el);
    applyShellStyle(W);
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
    if (minBtn) minBtn.innerHTML = '&#8211;';
  }
  applyGeom(host, loadGeom(W));

  // 折叠过或首次显示时，重新载入一次界面，保证读到的是当前聊天的账本
  if (wasHidden) reloadFloat(host);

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
    const msgs = getChatMessages('0-' + getLastMessageId());
    for (const m of msgs) {
      if (m.message && m.message.indexOf(MARK_TERMINAL) >= 0) found = m.message_id;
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
