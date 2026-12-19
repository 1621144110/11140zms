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
    try { if (typeof invalidateVarCache === 'function') invalidateVarCache('chat'); } catch(e){}
    try {
      if (typeof customWbAutoMount === 'function') {
        customWbAutoMount().catch(function (e) { swallow('noisy', '自动挂载个人定制世界书', e); });
      }
    } catch(e){ swallow('noisy', '自动挂载个人定制世界书', e); }
    /* 名器书是全局的、勾选是聊天的，换聊天得先按新聊天重写一遍：
       新聊天一件没勾，于是书里就是「全关 + 蓝灯」；回到有勾选的聊天，条目自动跟着亮。
       这段得放在取宿主上下文之前——那边拿不到窗口会直接 return，落它后面就轮不到了。 */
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
    W0.addEventListener('resize', function () {
      try {
        const el = W0.document.getElementById(FAB_ID);
        if (el) { placeFab(W0, el, loadFabPos(W0)); syncFab(); }
        const host = W0.document.getElementById(FLOAT_ID);
        if (host) applyGeom(host, loadGeom(W0));
      } catch(e){ swallow('noisy', '摆放浮窗', e); }
    });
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
  // 悬浮球先挂上：它不依赖世界书，索引没就绪也该能点开看诊断
  ensureFab(stWin()) || revealScriptButton();

  const st = await Engine.ready();
  try { if (typeof cpEnsureBaseline === 'function') cpEnsureBaseline(); } catch (e) { swallow('noisy', '建立时光快照基线', e); }
  if (st.ok) {
    console.info('[招募书助手 ' + VERSION + '] 索引就绪：' + st.meta.unitCount + ' 条单位 / '
      + st.meta.familyCount + ' 个家族 / ' + st.meta.works.length + ' 部作品；世界书：' + st.meta.worldbook);
  } else {
    console.warn('[招募书助手 ' + VERSION + '] 索引未就绪：' + st.error);
  }

  try {
    if (typeof customWbAutoMount === 'function') {
      const cwb = await customWbAutoMount();
      if (cwb && cwb.ok && !cwb.skipped) {
        console.info('[招募书助手 ' + VERSION + '] 个人定制共用世界书已自动挂载：' + (cwb.books || []).join('、'));
      }
    }
  } catch (e) { swallow('noisy', '自动挂载个人定制世界书', e); }
});

// 脚本自身变量不可用时，用聊天变量兜底
