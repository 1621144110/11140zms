/* ==========================================================================
   UI Moments · 交互微动效增强层 (adapted from guanmo-ai/ui-moments, MIT License)
   渐进增强：不侵入现有业务事件，与曜石鎏金 / 宣纸青瓷双主题实时联动
   ========================================================================== */
(function () {
  'use strict';

  var REDUCED = false;
  try {
    REDUCED = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  } catch (e) {}

  /* ---------- 1. 墨滴双主题一键开关 (Ink Switch) ---------- */
  function initInkSwitch() {
    var thmBox = document.querySelector('.hd .thm');
    if (!thmBox || document.getElementById('umInkTheme')) return;

    var sw = document.createElement('button');
    sw.type = 'button';
    sw.id = 'umInkTheme';
    sw.className = 'um-ink';
    sw.setAttribute('role', 'switch');
    sw.setAttribute('aria-label', '快速切换曜石鎏金与宣纸青瓷主题');
    sw.setAttribute('title', '一键切换深浅主题（曜石鎏金 ↔ 宣纸青瓷）');
    sw.innerHTML = '<span class="um-ink-fill" aria-hidden="true"></span>'
      + '<span class="um-ink-knob" aria-hidden="true"></span>';

    thmBox.parentNode.insertBefore(sw, thmBox.nextSibling);

    function syncInk() {
      var cur = document.documentElement.getAttribute('data-theme') || 'obsidian';
      var isLight = cur === 'porcelain';
      sw.setAttribute('aria-checked', isLight ? 'true' : 'false');
    }

    sw.addEventListener('click', function () {
      var cur = document.documentElement.getAttribute('data-theme') || 'obsidian';
      var next = (cur === 'porcelain') ? 'obsidian' : 'porcelain';
      if (typeof applyTheme === 'function') {
        applyTheme(next, true);
      } else {
        document.documentElement.setAttribute('data-theme', next);
      }
      syncInk();
    });

    try {
      var mo = new MutationObserver(syncInk);
      mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    } catch (e) {}

    syncInk();
  }

  /* ---------- 2. 翻页滑块标签 (Leaf Tabs) ---------- */
  function syncSubgLeaf(subg, animate) {
    if (!subg) return;
    var leaf = subg.querySelector('.um-tab-leaf');
    if (!leaf) {
      leaf = document.createElement('span');
      leaf.className = 'um-tab-leaf';
      leaf.setAttribute('aria-hidden', 'true');
      subg.insertBefore(leaf, subg.firstChild);
    }
    var active = subg.querySelector('.tab[aria-selected="true"]') || subg.querySelector('.tab.on');
    if (!active) {
      leaf.classList.remove('ready');
      return;
    }
    var x = active.offsetLeft;
    var w = active.offsetWidth;
    if (w <= 0) return;

    leaf.style.setProperty('--um-tx', x + 'px');
    leaf.style.setProperty('--um-tw', w + 'px');
    leaf.classList.add('ready');

    if (animate && !REDUCED) {
      leaf.classList.remove('flipping');
      void leaf.offsetWidth;
      leaf.classList.add('flipping');
    }
  }

  function initLeafTabs() {
    var subnav = document.querySelector('.subnav');
    if (!subnav) return;

    function syncAll(animate) {
      var groups = subnav.querySelectorAll('.subg');
      for (var i = 0; i < groups.length; i++) {
        if (groups[i].classList.contains('on')) {
          syncSubgLeaf(groups[i], animate);
        }
      }
    }

    subnav.addEventListener('click', function (ev) {
      var tab = ev.target && ev.target.closest ? ev.target.closest('.tab') : null;
      if (!tab) return;
      requestAnimationFrame(function () {
        syncAll(true);
      });
    });

    var cts = document.getElementById('cts');
    if (cts) {
      cts.addEventListener('click', function () {
        requestAnimationFrame(function () {
          syncAll(false);
        });
      });
    }

    window.addEventListener('resize', function () {
      syncAll(false);
    });

    try {
      var mo = new MutationObserver(function () {
        requestAnimationFrame(function () { syncAll(false); });
      });
      mo.observe(subnav, { attributes: true, subtree: true, attributeFilter: ['class', 'aria-selected'] });
    } catch (e) {}

    requestAnimationFrame(function () { syncAll(false); });
  }

  /* ---------- 3. 长按确认防误触 (Hold to Confirm) ---------- */
  var HOLD_MS = 520;
  var DANGER_TEXT_RE = /(清空|重置|遣散|彻底删除|全部删除|一键平仓|强制平仓)/;
  var SAFE_TEXT_RE = /(取消|关闭|返回|×|✕)/;

  function isHoldTarget(btn) {
    if (!btn || btn.disabled) return false;
    if (btn.getAttribute('data-um-hold') === 'off') return false;
    if (btn.getAttribute('data-um-hold') === 'on') return true;
    if (!btn.classList.contains('btn')) return false;
    var text = (btn.textContent || '').trim();
    if (SAFE_TEXT_RE.test(text)) return false;
    if ((btn.classList.contains('red') || btn.classList.contains('danger')) && DANGER_TEXT_RE.test(text)) {
      return true;
    }
    return false;
  }

  function showHoldTip(btn, msg) {
    var old = document.querySelector('.um-hold-tip');
    if (old && old.parentNode) old.parentNode.removeChild(old);
    var rect = btn.getBoundingClientRect();
    var tip = document.createElement('div');
    tip.className = 'um-hold-tip';
    tip.textContent = msg;
    tip.style.left = Math.round(rect.left + rect.width / 2) + 'px';
    tip.style.top = Math.max(28, Math.round(rect.top - 8)) + 'px';
    document.body.appendChild(tip);
    setTimeout(function () {
      if (tip.parentNode) tip.parentNode.removeChild(tip);
    }, 1100);
  }

  function initHoldConfirm() {
    var active = null;

    function markHoldButtons() {
      var btns = document.querySelectorAll('.btn.red, .btn.danger, [data-um-hold="on"]');
      for (var i = 0; i < btns.length; i++) {
        if (isHoldTarget(btns[i])) {
          btns[i].classList.add('um-hold');
          if (!btns[i].getAttribute('data-um-titled')) {
            var oldTitle = btns[i].getAttribute('title') || '';
            btns[i].setAttribute('title', oldTitle ? (oldTitle + '（长按确认）') : '长按 0.5 秒确认执行');
            btns[i].setAttribute('data-um-titled', '1');
          }
        }
      }
    }

    function cancelHold(showHint) {
      if (!active) return;
      var cur = active;
      active = null;
      if (cur.raf) cancelAnimationFrame(cur.raf);
      cur.btn.classList.remove('um-holding');
      cur.btn.style.setProperty('--um-hold-p', '0');
      if (showHint && !cur.completed) {
        showHoldTip(cur.btn, '长按确认以防误触');
      }
    }

    document.addEventListener('pointerdown', function (ev) {
      if (ev.button !== 0 && ev.pointerType === 'mouse') return;
      var btn = ev.target && ev.target.closest ? ev.target.closest('button') : null;
      if (!isHoldTarget(btn)) return;
      if (btn.getAttribute('data-um-pass') === '1') return;

      btn.classList.add('um-hold', 'um-holding');
      var start = performance.now();
      var state = { btn: btn, start: start, raf: 0, completed: false };
      active = state;

      function tick(now) {
        if (active !== state) return;
        var p = Math.min(1, (now - state.start) / HOLD_MS);
        btn.style.setProperty('--um-hold-p', p.toFixed(3));
        if (p >= 1) {
          state.completed = true;
          active = null;
          btn.classList.remove('um-holding');
          btn.style.setProperty('--um-hold-p', '0');
          btn.classList.add('um-hold-done');
          setTimeout(function () { btn.classList.remove('um-hold-done'); }, 360);
          spawnBurst(btn);
          btn.setAttribute('data-um-pass', '1');
          try { btn.click(); } finally { btn.removeAttribute('data-um-pass'); }
          return;
        }
        state.raf = requestAnimationFrame(tick);
      }
      state.raf = requestAnimationFrame(tick);
    }, true);

    document.addEventListener('pointerup', function () { cancelHold(true); }, true);
    document.addEventListener('pointercancel', function () { cancelHold(false); }, true);

    document.addEventListener('click', function (ev) {
      var btn = ev.target && ev.target.closest ? ev.target.closest('button') : null;
      if (!isHoldTarget(btn)) return;
      if (btn.getAttribute('data-um-pass') === '1') return;
      // 拦截未通过长按的误点
      ev.preventDefault();
      ev.stopImmediatePropagation();
      showHoldTip(btn, '请长按 0.5 秒确认');
    }, true);

    try {
      var mo = new MutationObserver(markHoldButtons);
      mo.observe(document.body, { childList: true, subtree: true });
    } catch (e) {}
    markHoldButtons();
  }

  /* ---------- 4. 星芒粒子爆发 (Like Burst) ---------- */
  function spawnBurst(el) {
    if (REDUCED || !el || !el.getBoundingClientRect) return;
    var r = el.getBoundingClientRect();
    var host = document.createElement('span');
    host.className = 'um-burst-host';
    host.style.left = Math.round(r.left + r.width / 2) + 'px';
    host.style.top = Math.round(r.top + r.height / 2) + 'px';

    var ring = document.createElement('span');
    ring.className = 'um-burst-ring';
    host.appendChild(ring);

    var colors = ['var(--acc)', 'var(--warn)', 'var(--acc2)', 'var(--cool)'];
    var count = 8;
    for (var i = 0; i < count; i++) {
      var ang = (Math.PI * 2 * i) / count + (i % 2 ? 0.14 : -0.1);
      var dist = 24 + (i % 3) * 8;
      var dot = document.createElement('span');
      dot.className = 'um-burst-dot';
      dot.style.setProperty('--um-dx', Math.round(Math.cos(ang) * dist) + 'px');
      dot.style.setProperty('--um-dy', Math.round(Math.sin(ang) * dist) + 'px');
      dot.style.setProperty('--um-c', colors[i % colors.length]);
      host.appendChild(dot);
    }

    document.body.appendChild(host);
    setTimeout(function () {
      if (host.parentNode) host.parentNode.removeChild(host);
    }, 620);
  }

  function initActionBursts() {
    document.addEventListener('click', function (ev) {
      var btn = ev.target && ev.target.closest ? ev.target.closest('button') : null;
      if (!btn || btn.disabled) return;

      // 幸运抽奖 / 主结算按钮星芒反馈
      if (btn.id === 'btn-lucky' || btn.classList.contains('lucky')) {
        spawnBurst(btn);
        return;
      }

      // 复制类按钮态变反馈
      var t = (btn.textContent || '').trim();
      if (/复制/.test(t) && btn.classList.contains('btn')) {
        btn.classList.add('um-copied');
        clearTimeout(btn.__umCopyT);
        btn.__umCopyT = setTimeout(function () {
          btn.classList.remove('um-copied');
        }, 1200);
      }
    });
  }

  /* ---------- 5. 对外工具接口（原创加载动效渲染器） ---------- */
  window.ZBMoments = {
    burst: spawnBurst,
    loaderHtml: function (kind, size) {
      var px = Number(size) || 36;
      if (kind === 'signal') {
        return '<span class="um-signal-return" style="--size:' + px + 'px" aria-hidden="true">'
          + '<span class="route route-out"></span>'
          + '<span class="route route-back"></span>'
          + '<span class="terminal terminal-start"></span>'
          + '<span class="terminal terminal-end"></span>'
          + '<span class="signal"></span>'
          + '</span>';
      }
      return '<span class="um-paper-fold" style="--size:' + px + 'px" aria-hidden="true">'
        + '<span class="leaf leaf-back"></span>'
        + '<span class="leaf leaf-middle"></span>'
        + '<span class="leaf leaf-front"></span>'
        + '</span>';
    },
  };

  function bootMoments() {
    initInkSwitch();
    initLeafTabs();
    initHoldConfirm();
    initActionBursts();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bootMoments);
  } else {
    bootMoments();
  }
})();
