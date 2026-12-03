/* ====================== 宿主适配层 ======================
   本脚本同时活在两种形态里：
     · 酒馆助手注入的楼层脚本（iframe 内，与酒馆主页面同源）
     · 悬浮窗面板（srcdoc iframe 内，靠 initializeGlobal 交接拿到引擎）
   两种形态能摸到的宿主对象不一样，所以「怎么找到酒馆」这件事必须只写一份。
   凡是要碰 SillyTavern 全局、window.parent、宿主 iframe 的地方，先过这里。

   这一层只做「找到」和「判断在不在」，不缓存会话级对象：
   世界书随时可能被用户切换，缓存的 ctx 会指向上一本书。 */

/**
 * 脚本自身运行在酒馆助手的一个隐藏 iframe 里，这个 iframe 与酒馆主页面同源。
 * 因此可以把界面直接挂到主页面 body 上，做成真正的悬浮窗，
 * 而不是往聊天里插一条消息让渲染器去开楼层 iframe。
 * 万一同源访问被浏览器策略拒绝，返回 null，调用方退回楼层方案。
 */
function stWin() {
  try {
    const w = window.parent;
    if (w && w !== window && w.document && w.document.body) return w;
  } catch(e){ swallow('noisy', 'const w = window.parent; i', e); }
  return null;
}

/* 拿酒馆主页面那一侧的 getContext()：脚本跑在酒馆助手的 iframe 里，
   直接摸 SillyTavern 有时拿得到、有时得走 window.parent。 */
function stContext() {
  try {
    if (typeof SillyTavern !== 'undefined' && SillyTavern && typeof SillyTavern.getContext === 'function') {
      const c = SillyTavern.getContext();
      if (c) return c;
    }
  } catch(e){ swallow('noisy', '取宿主上下文', e); }
  try {
    const W = stWin();
    if (W && W.SillyTavern && typeof W.SillyTavern.getContext === 'function') {
      return W.SillyTavern.getContext();
    }
  } catch(e){ swallow('noisy', '取宿主上下文', e); }
  return null;
}
