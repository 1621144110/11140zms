/* ==========================================================================
   轻量交互增强层（P0-3 性能重构版）
   --------------------------------------------------------------------------
   已彻底移除：
   · 5 个 DOM 观察器（含全树 childList 观察器）
   · 全局鼠标移动卡片追光与每帧布局测量
   · 星芒粒子、纸飞机及 7 套冗余加载器
   保留全部实用交互：
   · 顶栏页签/侧栏指示条（由 showPane 与 resize 显式触发）
   · 刻度滑块提示、危险操作长按确认（纯事件委托，零 DOM 改写）
   · 翘板开关（mountRockerSwitch）与皮肤循环档位滑块（initNotchSliders）
   · 单一极简 CSS 环形加载器（向后兼容 window.ZBMoments.loaderHtml）
   ========================================================================== */
(function () {
  'use strict';

  var REDUCED = false;
  try {
    REDUCED = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  } catch (e) { REDUCED = false; }

  /* ---------- 1. 顶栏与侧栏指示条（显式触发） ---------- */
  function syncSubgLeaf(subg, animate) {
    if (!subg) return;
    var active = subg.querySelector('.tab[aria-selected="true"]');
    var leaf = subg.querySelector(':scope > .um-tab-leaf');
    if (!active) {
      if (leaf) leaf.classList.remove('ready');
      subg.classList.remove('um-has-leaf');
      return;
    }
    if (!leaf) {
      leaf = document.createElement('span');
      leaf.className = 'um-tab-leaf';
      leaf.setAttribute('aria-hidden', 'true');
      subg.insertBefore(leaf, subg.firstChild);
    }
    var x = active.offsetLeft;
    var y = active.offsetTop;
    var w = active.offsetWidth;
    var h = active.offsetHeight;
    if (w <= 0 || h <= 0) return;
    subg.classList.add('um-has-leaf');
    var applyPos = function () {
      leaf.style.setProperty('--um-tx', x + 'px');
      leaf.style.setProperty('--um-ty', y + 'px');
      leaf.style.setProperty('--um-tw', w + 'px');
      leaf.style.setProperty('--um-th', h + 'px');
      leaf.classList.add('ready');
    };
    if (!animate || REDUCED) {
      var prevT = leaf.style.transition;
      leaf.style.transition = 'none';
      applyPos();
      void leaf.offsetWidth;
      leaf.style.transition = prevT || '';
    } else {
      applyPos();
    }
  }

  var _navRaf = 0;
  function syncNavIndicators(animate) {
    if (_navRaf) cancelAnimationFrame(_navRaf);
    _navRaf = requestAnimationFrame(function () {
      _navRaf = 0;
      var subnav = document.querySelector('.subnav');
      if (subnav) {
        var activeSubg = subnav.querySelector('.subg.on');
        if (activeSubg) syncSubgLeaf(activeSubg, !!animate);
      }
      var cts = document.getElementById('cts');
      if (cts) {
        var ind = cts.querySelector(':scope > .um-rail-ind');
        var act = cts.querySelector('.ctr[aria-selected="true"]');
        if (!act) {
          if (ind) ind.style.opacity = '0';
        } else {
          if (!ind) {
            ind = document.createElement('span');
            ind.className = 'um-rail-ind';
            ind.setAttribute('aria-hidden', 'true');
            cts.insertBefore(ind, cts.firstChild);
          }
          var h = act.offsetHeight;
          var y = act.offsetTop + Math.round((h - 22) / 2);
          if (h > 0) {
            ind.style.transform = 'translate3d(0, ' + y + 'px, 0)';
            ind.style.opacity = '1';
          }
        }
      }
    });
  }

  /* ---------- 2. 滑块实时数值浮标 ---------- */
  function initDetentSliders() {
    var tip = null;
    function showTip(rng) {
      if (!tip) {
        tip = document.createElement('div');
        tip.className = 'um-rng-tip';
        document.body.appendChild(tip);
      }
      var min = parseFloat(rng.min || '0');
      var max = parseFloat(rng.max || '100');
      var val = parseFloat(rng.value || '0');
      var pct = max > min ? (val - min) / (max - min) : 0;
      var r = rng.getBoundingClientRect();
      tip.textContent = rng.value;
      tip.style.left = Math.round(r.left + pct * r.width) + 'px';
      tip.style.top = Math.round(r.top - 8) + 'px';
      tip.classList.add('on');
    }
    function hideTip() {
      if (tip) tip.classList.remove('on');
    }
    document.addEventListener('input', function (ev) {
      if (ev.target && ev.target.type === 'range') showTip(ev.target);
    }, { passive: true });
    document.addEventListener('pointerdown', function (ev) {
      if (ev.target && ev.target.type === 'range') showTip(ev.target);
    }, { passive: true });
    document.addEventListener('pointerup', hideTip, { passive: true });
    document.addEventListener('pointercancel', hideTip, { passive: true });
  }

  /* ---------- 3. 危险按钮长按确认（纯事件委托，零 DOM 扫描） ---------- */
  var HOLD_TEXT_RE = /^(?:清空|重置|解散|全部遣散|清空待命|一键清空|彻底重置|清空账本)/;
  function isHoldTarget(btn) {
    if (!btn || btn.tagName !== 'BUTTON') return false;
    if (btn.disabled) return false;
    if (btn.hasAttribute('data-no-hold')) return false;
    if (btn.hasAttribute('data-hold')) return true;
    if (btn.classList.contains('dng') || btn.classList.contains('danger')) {
      var txt = (btn.textContent || '').trim();
      return HOLD_TEXT_RE.test(txt);
    }
    return false;
  }

  function initHoldConfirm() {
    var HOLD_MS = 520;
    var state = null;
    var allowPassBtn = null;
    var tipEl = null;
    var tipTimer = 0;

    function showHoldTip(btn, msg) {
      if (!tipEl) {
        tipEl = document.createElement('div');
        tipEl.className = 'um-hold-tip';
        document.body.appendChild(tipEl);
      }
      var rect = btn.getBoundingClientRect();
      tipEl.textContent = msg;
      tipEl.style.left = Math.round(rect.left + rect.width / 2) + 'px';
      tipEl.style.top = Math.round(rect.top - 8) + 'px';
      tipEl.classList.add('on');
      clearTimeout(tipTimer);
      tipTimer = setTimeout(function () { if (tipEl) tipEl.classList.remove('on'); }, 1100);
    }

    function cancelHold(showHint) {
      if (!state) return;
      var s = state;
      state = null;
      if (s.raf) cancelAnimationFrame(s.raf);
      s.btn.classList.remove('um-holding');
      s.btn.style.removeProperty('--um-hold-p');
      if (showHint && !s.done && (performance.now() - s.t0) < HOLD_MS) {
        showHoldTip(s.btn, '长按确认');
      }
    }

    document.addEventListener('pointerdown', function (ev) {
      if (ev.button !== 0 && ev.pointerType === 'mouse') return;
      var btn = ev.target && ev.target.closest ? ev.target.closest('button') : null;
      if (!isHoldTarget(btn)) return;
      if (!btn.classList.contains('um-hold')) btn.classList.add('um-hold');
      cancelHold(false);
      var s = { btn: btn, t0: performance.now(), raf: 0, done: false };
      state = s;
      btn.classList.add('um-holding');
      function tick(now) {
        if (state !== s) return;
        var p = Math.min(1, (now - s.t0) / HOLD_MS);
        btn.style.setProperty('--um-hold-p', p.toFixed(3));
        if (p >= 1) {
          s.done = true;
          cancelHold(false);
          allowPassBtn = btn;
          btn.click();
          setTimeout(function () { if (allowPassBtn === btn) allowPassBtn = null; }, 50);
          return;
        }
        s.raf = requestAnimationFrame(tick);
      }
      s.raf = requestAnimationFrame(tick);
    }, true);

    document.addEventListener('pointerup', function () { cancelHold(true); }, true);
    document.addEventListener('pointercancel', function () { cancelHold(false); }, true);
    document.addEventListener('click', function (ev) {
      var btn = ev.target && ev.target.closest ? ev.target.closest('button') : null;
      if (!isHoldTarget(btn)) return;
      if (allowPassBtn === btn) { allowPassBtn = null; return; }
      ev.preventDefault();
      ev.stopImmediatePropagation();
      showHoldTip(btn, '长按确认');
    }, true);
  }

  /* ---------- 4. 极简单一加载器（兼容原 loaderHtml API） ---------- */
  function loaderHtml(kind, size) {
    var px = Number(size) || 28;
    return '<span class="um-loader um-tide-ring" style="--size:' + px + 'px" aria-hidden="true">'
      + '<span class="track"></span><span class="arc"></span></span>';
  }

  /* ---------- 5. 翘板开关（Rocker Switch） ---------- */
  function mountRockerSwitch(wrapId, cbId) {
    var wrap = document.getElementById(wrapId);
    var cb = document.getElementById(cbId);
    if (!wrap || !cb || wrap.querySelector('.um-rocker')) return;

    wrap.classList.add('um-has-rocker');
    var rocker = document.createElement('span');
    rocker.className = 'um-rocker';
    rocker.setAttribute('aria-hidden', 'true');
    rocker.innerHTML =
      '<span class="um-rocker-face">'
      + '<svg class="on" viewBox="0 0 16 16"><path d="M8 3v10"/></svg>'
      + '<svg class="off" viewBox="0 0 16 16"><circle cx="8" cy="8" r="4.8"/></svg>'
      + '</span>';

    cb.insertAdjacentElement('afterend', rocker);
    function sync() { wrap.classList.toggle('on', !!cb.checked); }
    cb.addEventListener('change', sync);
    sync();
  }

  function initTestModeRocker() {
    mountRockerSwitch('gaia-test-wrap', 'gaia-test-mode');
    mountRockerSwitch('skin-cycle-wrap', 'skin-cycle-mode');
    mountRockerSwitch('skin-random-wrap', 'skin-random-mode');
  }

  /* ---------- 6. 档位滑块（Notch Slider · 皮肤循环回合间隔） ---------- */
  function syncNotchEl(notch) {
    if (!notch) return;
    var rng = notch.querySelector('input[type="range"]');
    if (!rng) return;
    var idx = Math.max(0, Math.floor(Number(rng.value) || 0));
    notch.style.setProperty('--v', String(idx));
    var rawStops = String(notch.getAttribute('data-stops') || '').split(',');
    var stopVal = rawStops[idx] != null ? rawStops[idx].trim() : String(idx);
    notch.setAttribute('data-off', stopVal === '0' ? '1' : '0');
    rng.setAttribute('aria-valuetext', stopVal === '0' ? '0 回合（关闭）' : ('每 ' + stopVal + ' 回合换装'));
    var labels = notch.querySelectorAll('.um-notch-labels span');
    for (var i = 0; i < labels.length; i++) {
      if (i === idx) labels[i].setAttribute('data-on', '');
      else labels[i].removeAttribute('data-on');
    }
  }

  function initNotchSliders() {
    var list = document.querySelectorAll('.um-notch');
    for (var i = 0; i < list.length; i++) {
      (function (notch) {
        if (notch.getAttribute('data-um-bound') === '1') return;
        notch.setAttribute('data-um-bound', '1');
        var rng = notch.querySelector('input[type="range"]');
        if (!rng) return;

        rng.addEventListener('input', function () { syncNotchEl(notch); });
        rng.addEventListener('change', function () { syncNotchEl(notch); });
        rng.addEventListener('pointerdown', function () { notch.setAttribute('data-drag', '1'); });
        var endDrag = function () { notch.removeAttribute('data-drag'); };
        rng.addEventListener('pointerup', endDrag);
        rng.addEventListener('pointercancel', endDrag);
        rng.addEventListener('blur', endDrag);

        var labels = notch.querySelectorAll('.um-notch-labels span[data-stop]');
        for (var j = 0; j < labels.length; j++) {
          (function (sp) {
            sp.addEventListener('click', function () {
              var next = String(sp.getAttribute('data-stop') || '0');
              if (rng.value === next) return;
              rng.value = next;
              syncNotchEl(notch);
              rng.dispatchEvent(new Event('input', { bubbles: true }));
              rng.dispatchEvent(new Event('change', { bubbles: true }));
            });
          })(labels[j]);
        }
        syncNotchEl(notch);
      })(list[i]);
    }
  }

  window.ZBMoments = {
    burst: function () {},
    plane: function () {},
    loaders: [{ id: 'tide-ring', name: '潮环' }],
    loaderHtml: loaderHtml,
    syncNotch: syncNotchEl,
    syncNav: syncNavIndicators,
    mountRockers: initTestModeRocker,
  };

  function bootMoments() {
    syncNavIndicators(false);
    window.addEventListener('resize', function () { syncNavIndicators(false); }, { passive: true });
    initDetentSliders();
    initHoldConfirm();
    initTestModeRocker();
    initNotchSliders();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bootMoments);
  } else {
    bootMoments();
  }
})();
