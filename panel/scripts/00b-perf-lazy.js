/* ==========================================================================
   P0-2 重型页签 <template> 懒挂载调度层（00b-perf-lazy.js）
   --------------------------------------------------------------------------
   将 p-gaia / p-check / p-battle / p-sync（合计 1,162 个静态 DOM 节点）
   延迟到首次切入对应页签时再克隆实例化并执行一次性绑定。
   ========================================================================== */
var _zbMountedPanes = {};

function ensurePaneMounted(paneId) {
  if (!paneId || _zbMountedPanes[paneId]) return true;
  if ($(paneId)) { _zbMountedPanes[paneId] = true; return true; }
  var tpl = $('tpl-' + paneId);
  if (!tpl || !tpl.content) return false;
  var frag = tpl.content.cloneNode(true);
  tpl.parentNode.insertBefore(frag, tpl);
  tpl.parentNode.removeChild(tpl);
  _zbMountedPanes[paneId] = true;
  try {
    if (paneId === 'p-gaia') {
      if (typeof bindGaia === 'function') bindGaia();
      if (typeof bindAug === 'function') bindAug();
      if (typeof bindGun === 'function') bindGun();
      if (typeof bindUnits === 'function') bindUnits();
      if (typeof bindPillar === 'function') bindPillar();
      if (typeof bindCrest === 'function') bindCrest();
      if (typeof bindMingqi === 'function') bindMingqi();
      if (typeof window.__zbMountOutfitDom === 'function') window.__zbMountOutfitDom();
      if (window.ZBMoments && window.ZBMoments.mountRockers) window.ZBMoments.mountRockers();
    } else if (paneId === 'p-check') {
      if (typeof bindWbPick === 'function') bindWbPick();
      if (typeof bindClass === 'function') bindClass();
      if (typeof bindBrief === 'function') bindBrief();
      if (typeof renderCheckIdle === 'function') renderCheckIdle();
    } else if (paneId === 'p-battle') {
      if (typeof bindBattle === 'function') bindBattle();
    } else if (paneId === 'p-sync') {
      if (typeof bindAi === 'function') bindAi();
      if (typeof bindCheckpoints === 'function') bindCheckpoints();
      if (typeof bindAiPrompts === 'function') bindAiPrompts();
    }
  } catch (e) {
    swallow('noisy', '懒挂载页签初始化:' + paneId, e);
  }
  return true;
}

(function wrapLazyNavigation() {
  if (typeof showPane === 'function') {
    var _origShowPane = showPane;
    showPane = function (paneId, opt) {
      ensurePaneMounted(paneId);
      var r = _origShowPane(paneId, opt);
      if (window.ZBMoments && window.ZBMoments.syncNav) window.ZBMoments.syncNav(true);
      return r;
    };
  }
  if (typeof startPanes === 'function') {
    var _origStartPanes = startPanes;
    startPanes = function () {
      try {
        var o = uiLoad();
        if (o && o.pane) ensurePaneMounted(String(o.pane));
      } catch (e) { /* ignore */ }
      return _origStartPanes();
    };
  }
})();
