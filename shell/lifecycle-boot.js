/* ====================== 版本免刷新热切换（Hot-Swap） ====================== */
const INSTANCE_KEY = '__ZB_INSTANCE__';
const INSTANCE_TOKEN = String(VERSION) + '@' + String(Date.now()) + ':' + Math.random().toString(36).slice(2, 8);
const _zbHotSwapInfo = { hotSwapped: false, previousVersion: '', wasFloatOpen: false };
let _zbTornDown = false;
let _zbResizeHandler = null;
let _zbResizeWin = null;

function _zbRemoveHostDom(W) {
  if (!W || !W.document) return false;
  const D = W.document;
  const ids = [
    typeof FAB_ID !== 'undefined' ? FAB_ID : 'zb-term-fab',
    typeof FAB_STYLE_ID !== 'undefined' ? FAB_STYLE_ID : 'zb-term-fab-style',
    typeof FLOAT_ID !== 'undefined' ? FLOAT_ID : 'zb-term-float',
    typeof FLOAT_STYLE_ID !== 'undefined' ? FLOAT_STYLE_ID : 'zb-term-float-style',
    typeof VISION_BAR_ID !== 'undefined' ? VISION_BAR_ID : 'zb-vision-bar',
    typeof VISION_BAR_STYLE_ID !== 'undefined' ? VISION_BAR_STYLE_ID : 'zb-vision-bar-style',
    typeof INPUT_SUGGEST_ID !== 'undefined' ? INPUT_SUGGEST_ID : 'zb-input-suggest',
    typeof INPUT_SUGGEST_STYLE_ID !== 'undefined' ? INPUT_SUGGEST_STYLE_ID : 'zb-input-suggest-style',
  ];
  let removedAny = false;
  for (let i = 0; i < ids.length; i += 1) {
    try {
      const el = D.getElementById(ids[i]);
      if (el && el.parentNode) {
        el.parentNode.removeChild(el);
        removedAny = true;
      }
    } catch (e) {}
  }
  try {
    const ta = D.getElementById('send_textarea');
    if (ta) {
      if (ta.__zbVisionBound) {
        try { delete ta.__zbVisionBound; } catch (e) { ta.__zbVisionBound = false; }
      }
      if (ta.__zbSuggestBound) {
        try { delete ta.__zbSuggestBound; } catch (e) { ta.__zbSuggestBound = false; }
      }
    }
  } catch (e) {}
  return removedAny;
}

function teardownSelf(reason) {
  if (_zbTornDown) return;
  _zbTornDown = true;
  try { if (typeof clearFabDockTimer === 'function') clearFabDockTimer(); } catch (e) {}
  try { if (typeof disposeAllScopes === 'function') disposeAllScopes(); } catch (e) {}
  try { if (typeof visionDispose === 'function') visionDispose(); } catch (e) {}
  try { if (typeof inputSuggestDispose === 'function') inputSuggestDispose(); } catch (e) {}
  try {
    if (_zbResizeWin && _zbResizeHandler) {
      _zbResizeWin.removeEventListener('resize', _zbResizeHandler);
    }
  } catch (e) {}
  _zbResizeWin = null;
  _zbResizeHandler = null;

  try {
    const W = stWin();
    if (!W) return;
    const cur = W[INSTANCE_KEY];
    // 只有当前仍是本实例掌权（或由新实例显式触发 hot-swap）时才清主页面 DOM，
    // 避免旧脚本延迟触发 unload 时误删新版本已经挂载的悬浮球与窗口
    if (reason === 'hot-swap' || !cur || cur.token === INSTANCE_TOKEN) {
      _zbRemoveHostDom(W);
      if (W[HANDOFF_KEY] === Engine) {
        try { delete W[HANDOFF_KEY]; } catch (e) { W[HANDOFF_KEY] = null; }
      }
      if (cur && cur.token === INSTANCE_TOKEN) {
        try { delete W[INSTANCE_KEY]; } catch (e) { W[INSTANCE_KEY] = null; }
      }
    }
  } catch (e) { swallow('noisy', '卸载旧版实例', e); }
}

/* 启动前先送走上一任实例，支持酒馆助手里关旧开新/覆盖重载免刷新无缝切换 */
(function initHotSwapHandoff() {
  try {
    const W = stWin();
    if (!W || !W.document) return;
    const prev = W[INSTANCE_KEY];
    const floatEl = W.document.getElementById(typeof FLOAT_ID !== 'undefined' ? FLOAT_ID : 'zb-term-float');
    const wasOpen = !!(floatEl && !floatEl.classList.contains('zb-hidden'));
    const prevVer = (prev && prev.version)
      || (W[HANDOFF_KEY] && W[HANDOFF_KEY].version)
      || '';

    let hadPrev = false;
    if (prev && typeof prev.teardown === 'function') {
      hadPrev = true;
      try { prev.teardown('hot-swap'); } catch (e) { swallow('noisy', '热卸载上一版', e); }
    }
    // 兜底清理：兼容从尚未接入热卸载机制的旧版本首次热升级
    if (_zbRemoveHostDom(W)) hadPrev = true;

    _zbHotSwapInfo.hotSwapped = hadPrev;
    _zbHotSwapInfo.previousVersion = prevVer;
    _zbHotSwapInfo.wasFloatOpen = wasOpen;

    W[INSTANCE_KEY] = {
      version: VERSION,
      build: typeof BUILD_ID !== 'undefined' ? BUILD_ID : '',
      token: INSTANCE_TOKEN,
      mountedAt: Date.now(),
      teardown: teardownSelf,
    };

    if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
      const onBye = function () { teardownSelf('unload'); };
      window.addEventListener('pagehide', onBye);
      window.addEventListener('unload', onBye);
    }
  } catch (e) { swallow('noisy', '初始化热切换交接', e); }
})();

/* ====================== 脚本按钮（仅作兜底） ====================== */
/* 主入口是悬浮球，输入框上方那个「招募终端」按钮默认隐藏。
   只有同源访问被拒、悬浮球挂不上时，才把它翻出来当退路。 */
const BTN_NAME = '招募终端';

function revealScriptButton() {
  try {
    if (typeof replaceScriptButtons === 'function') {
      replaceScriptButtons([{ name: BTN_NAME, visible: true }]);
    } else if (typeof appendInexistentScriptButtons === 'function') {
      appendInexistentScriptButtons([{ name: BTN_NAME, visible: true }]);
    }
    console.warn('[招募书助手] 悬浮球不可用，已启用输入框上方的脚本按钮');
  } catch(e){ swallow('noisy', '脚本按钮与事件', e); }
}

try {
  const evt = typeof getButtonEvent === 'function' ? getButtonEvent(BTN_NAME) : null;
  if (evt) {
    eventOn(evt, async () => {
      if (_zbTornDown) return;
      try {
        await openTerminal();
      } catch (e) {
        console.error(e);
        toastr.error('打开失败：' + (e && e.message ? e.message : e));
      }
    });
  }
} catch(e){ swallow('noisy', '打开终端', e); }

/* 切换聊天后账本是另一份，悬浮窗里的界面必须重读变量，
   否则会拿上一个聊天的余额和编制继续用。 */
try {
  eventOn(tavern_events.CHAT_CHANGED, () => {
    if (_zbTornDown) return;
    try { if (typeof invalidateVarCache === 'function') invalidateVarCache('chat'); } catch(e){}
    try {
      if (typeof customWbAutoMount === 'function') {
        customWbAutoMount().catch(function (e) { swallow('noisy', '自动挂载个人定制世界书', e); });
      }
    } catch(e){ swallow('noisy', '自动挂载个人定制世界书', e); }
    try { if (Engine.augment && Engine.augment.syncSoon) Engine.augment.syncSoon({}); }
    catch(e){ swallow('noisy', '同步义体开关', e); }
    try { if (Engine.pillar && Engine.pillar.syncSoon) Engine.pillar.syncSoon({}); }
    catch(e){ swallow('noisy', '同步天柱开关', e); }
    try { if (Engine.mingqi && Engine.mingqi.syncSoon) Engine.mingqi.syncSoon({}); }
    catch(e){ swallow('noisy', '同步名器开关', e); }
    try { if (Engine.crest && Engine.crest.syncSoon) Engine.crest.syncSoon({}); }
    catch(e){ swallow('noisy', '同步淫纹开关', e); }
    try { if (Engine.units && Engine.units.syncSoon) Engine.units.syncSoon({}); }
    catch(e){ swallow('noisy', '同步自定义单位开关', e); }
    try { if (Engine.play && Engine.play.syncSoon) Engine.play.syncSoon({}); }
    catch(e){ swallow('noisy', '同步玩法开关', e); }
    try { if (Engine.outfit && Engine.outfit.syncSoon) Engine.outfit.syncSoon({}); }
    catch(e){ swallow('noisy', '同步外观开关', e); }
    try { if (Engine.gaia && Engine.gaia.wbSyncSoon) Engine.gaia.wbSyncSoon({}); }
    catch(e){ swallow('noisy', '同步星球世界书', e); }
    try { if (Engine.recruitWb && Engine.recruitWb.syncSoon) Engine.recruitWb.syncSoon({}); }
    catch(e){ swallow('noisy', '同步招募世界书开关', e); }
    try {
      if (typeof cpOnChatChanged === 'function') cpOnChatChanged('branch');
      else {
        if (typeof cpCheckRewind === 'function') cpCheckRewind('branch');
        if (typeof cpEnsureBaseline === 'function') cpEnsureBaseline();
      }
    } catch (e) { swallow('noisy', '分支快照检测', e); }
    try {
      const W = stWin();
      if (!W) return;
      const host = W.document.getElementById(FLOAT_ID);
      if (host && !host.classList.contains('zb-hidden')) softRefreshFloat(host);
      syncFab();
    } catch(e){ swallow('noisy', '取宿主上下文', e); }
  });
} catch(e){ swallow('noisy', '取宿主上下文', e); }

/* 窗口大小变了，球和窗口都可能跑到视口外，夹回来 */
try {
  const W0 = stWin();
  if (W0) {
    _zbResizeWin = W0;
    _zbResizeHandler = function () {
      if (_zbTornDown) return;
      try {
        const el = W0.document.getElementById(FAB_ID);
        if (el) { placeFab(W0, el, loadFabPos(W0)); syncFab(); }
        const host = W0.document.getElementById(FLOAT_ID);
        if (host) applyGeom(host, loadGeom(W0));
      } catch(e){ swallow('noisy', '摆放浮窗', e); }
    };
    W0.addEventListener('resize', _zbResizeHandler);
  }
} catch(e){ swallow('noisy', '摆放浮窗', e); }

Engine.gaia = gaiaApi;  // 改造终端挂在引擎定义之后
Engine.customWb = customWbApi;
Engine.augment = augApi;
Engine.gun = gunApi;
Engine.pillar = pillarApi;
Engine.crest = crestApi;
Engine.mingqi = mingqiApi;
Engine.play = playApi;
Engine.outfit = outfitApi;
Engine.units = unitsApi;
Engine.fx = fxApi;
Engine.presence = presenceApi;
Engine.coupons = couponsApi;
Engine.checkpoints = checkpointsApi;

/* ====================== 生命周期 ====================== */
$(async () => {
  if (_zbTornDown) return;
  // 先把新版引擎交接对象挂到主页面，确保任意后续面板读取到的都是当前版本
  try {
    const W = stWin();
    if (W) W[HANDOFF_KEY] = Engine;
  } catch (e) {}

  // 悬浮球先挂上：它不依赖世界书，索引没就绪也该能点开看诊断
  ensureFab(stWin()) || revealScriptButton();
  try { if (typeof visionMount === 'function') visionMount(); } catch (e) {}
  try { if (typeof inputSuggestMount === 'function') inputSuggestMount(); } catch (e) {}

  // 热切换前如果悬浮窗正开着，自动用新版本面板原地重开，实现无感切版
  if (_zbHotSwapInfo.hotSwapped) {
    const prevV = _zbHotSwapInfo.previousVersion;
    const msg = (prevV && prevV !== VERSION)
      ? ('已免刷新切换招募终端：' + prevV + ' → ' + VERSION)
      : ('已免刷新热重载招募终端 ' + VERSION);
    try { if (typeof toastr !== 'undefined' && toastr.success) toastr.success(msg); } catch (e) {}
    console.info('[招募书助手 ' + VERSION + (typeof BUILD_ID !== 'undefined' && BUILD_ID ? ' ' + BUILD_ID : '') + '] ' + msg);
    if (_zbHotSwapInfo.wasFloatOpen) {
      try { await openTerminal(); } catch (e) { swallow('noisy', '热切换重开浮窗', e); }
    }
  }

  const st = await Engine.ready();
  if (_zbTornDown) return;
  try { if (typeof cpEnsureBaseline === 'function') cpEnsureBaseline(); } catch (e) { swallow('noisy', '建立时光快照基线', e); }
  const verTag = VERSION + (typeof BUILD_ID !== 'undefined' && BUILD_ID ? ' · ' + BUILD_ID : '');
  if (st.ok) {
    console.info('[招募书助手 ' + verTag + '] 索引就绪：' + st.meta.unitCount + ' 条单位 / '
      + st.meta.familyCount + ' 个家族 / ' + st.meta.works.length + ' 部作品；世界书：' + st.meta.worldbook);
  } else {
    console.warn('[招募书助手 ' + verTag + '] 索引未就绪：' + st.error);
  }

  try {
    if (typeof customWbAutoMount === 'function') {
      const cwb = await customWbAutoMount();
      if (cwb && cwb.ok && !cwb.skipped) {
        console.info('[招募书助手 ' + verTag + '] 个人定制共用世界书已自动挂载：' + (cwb.books || []).join('、'));
      }
    }
  } catch (e) { swallow('noisy', '自动挂载个人定制世界书', e); }
});

// 脚本自身变量不可用时，用聊天变量兜底
