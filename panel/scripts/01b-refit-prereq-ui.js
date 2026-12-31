/* ---------- 改装前置建筑锁定态面板渲染 ----------
 * 放在 panel/scripts/01-recruit-detail.js 之后加载：
 *   - 同时监听 ZB.detail 与 ZB.detailByName 拿到的最新 refits 前置状态
 *   - 在 #sh-sec-refit 渲染后为带前置建筑的选项补上锁定/已解锁徽标
 *   - 捕获阶段拦截已锁定按钮的点击并弹出缺少前置建筑提示
 */
(function () {
  var _lastRefitSlots = [];
  var _applying = false;

  function fmtReqItem(r) {
    if (!r) return '';
    return r.level > 1 ? (r.name + ' Lv.' + r.level) : r.name;
  }

  function applyRefitLocksDom() {
    if (_applying) return;
    var box = $('sh-sec-refit');
    if (!box || !Array.isArray(_lastRefitSlots) || !_lastRefitSlots.length) return;
    _applying = true;
    try {
      var btns = box.querySelectorAll('.refit-opt[data-rsi][data-roi]');
      for (var i = 0; i < btns.length; i += 1) {
        var btn = btns[i];
        var si = Number(btn.getAttribute('data-rsi'));
        var oi = Number(btn.getAttribute('data-roi'));
        var sl = _lastRefitSlots[si];
        var opt = sl && sl.options && sl.options[oi];
        if (!opt || !Array.isArray(opt.reqs) || !opt.reqs.length) continue;

        var miss = opt.locked
          ? (Array.isArray(opt.missingReqs) && opt.missingReqs.length ? opt.missingReqs : opt.reqs).map(fmtReqItem).join('、')
          : '';
        var reqNames = opt.reqs.map(fmtReqItem).join('、');
        var sig = (opt.locked ? ('L:' + miss) : ('U:' + reqNames));
        if (btn.getAttribute('data-req-sig') === sig && btn.querySelector('.refit-req-tag')) continue;

        var main = btn.querySelector('.refit-opt-main');
        var oldTag = btn.querySelector('.refit-req-tag');
        if (oldTag) oldTag.remove();

        var tag = document.createElement('span');
        if (opt.locked) {
          btn.classList.add('locked');
          btn.classList.remove('on');
          btn.setAttribute('aria-disabled', 'true');
          btn.setAttribute('data-refit-miss', miss);
          btn.setAttribute('title', '需先建成建筑「' + miss + '」方可解锁此改装');
          tag.className = 'refit-req-tag locked';
          tag.textContent = '🔒 需建成：' + miss;
        } else {
          btn.classList.remove('locked');
          btn.removeAttribute('aria-disabled');
          btn.removeAttribute('data-refit-miss');
          tag.className = 'refit-req-tag ok';
          tag.textContent = '✓ 已建成：' + reqNames;
        }
        btn.setAttribute('data-req-sig', sig);
        if (main) main.appendChild(tag);
      }
    } finally {
      _applying = false;
    }
  }

  function wrapDetailFn(fnName) {
    if (typeof ZB === 'undefined' || !ZB || typeof ZB[fnName] !== 'function') return;
    var orig = ZB[fnName];
    if (orig._refitPrereqWrapped) return;
    var wrapped = function () {
      var d = orig.apply(this, arguments);
      if (d && Array.isArray(d.refits)) _lastRefitSlots = d.refits;
      else if (d) _lastRefitSlots = [];
      setTimeout(applyRefitLocksDom, 0);
      return d;
    };
    wrapped._refitPrereqWrapped = true;
    ZB[fnName] = wrapped;
  }

  function hookDetailBridge() {
    wrapDetailFn('detail');
    wrapDetailFn('detailByName');
  }

  // 捕获阶段拦截锁定按钮点击，防止触发 01-recruit-detail.js 的选中逻辑
  document.addEventListener('click', function (e) {
    var btn = e.target && e.target.closest ? e.target.closest('.refit-opt.locked') : null;
    if (!btn) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    e.stopPropagation();
    var miss = btn.getAttribute('data-refit-miss') || '前置建筑';
    if (typeof toast === 'function') toast('需先建成建筑「' + miss + '」方可解锁此改装', 'warn');
  }, true);

  // 监听详情弹窗 DOM 变化，确保每次打开或切换改装预览都保持锁定样式同步
  var mo = new MutationObserver(function () {
    hookDetailBridge();
    applyRefitLocksDom();
  });
  if (document.body) {
    mo.observe(document.body, { childList: true, subtree: true });
  } else {
    document.addEventListener('DOMContentLoaded', function () {
      hookDetailBridge();
      if (document.body) mo.observe(document.body, { childList: true, subtree: true });
    });
  }
  hookDetailBridge();
})();
