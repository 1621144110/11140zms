/* ==========================================================================
   P0-2 重型页签 <template> 懒挂载调度层（00b-perf-lazy.js）
   --------------------------------------------------------------------------
   将改造终端 p-gaia（885 个静态 DOM 节点，占全站 47.3%）延迟到首次切入时
   再克隆实例化并执行一次性绑定。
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
