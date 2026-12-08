/* ==========================================================================
   UI Moments · 交互微动效与原创加载器增强层 (guanmo-ai/ui-moments, MIT License)
   12 项渐进增强交互控件 + 8 款原创纯 CSS 加载动效，完整适配双旗舰主题
   性能优化：单 rAF 批处理 addedNodes 观察器 + 缓存 Rect 的 rAF 微光 + 零同步回流
   ========================================================================== */
(function () {
  'use strict';

  var REDUCED = false;
  try {
    REDUCED = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  } catch (e) { swallow('cap', '读取动效减弱偏好', e); }

  function restartAnimClass(el, cls) {
    if (!el || REDUCED) return;
    el.classList.remove(cls);
    requestAnimationFrame(function () {
      if (el.isConnected) el.classList.add(cls);
    });
  }

  /* ---------- 1. 墨滴双主题开关（非悬浮模式放在主题胶囊左侧） ---------- */
  function initInkSwitch() {
    if (window.__ZB_FLOAT__) return;
    var thmBox = document.querySelector('.hd .thm');
    if (!thmBox || document.getElementById('umInkTheme')) return;

    var sw = document.createElement('button');
    sw.type = 'button';
    sw.id = 'umInkTheme';
    sw.className = 'um-ink';
    sw.setAttribute('role', 'switch');
    sw.setAttribute('aria-label', '一键切换深浅主题');
    sw.setAttribute('title', '一键切换深浅主题（浅色 ↔ 上次深色）');
    sw.innerHTML = '<span class="um-ink-fill" aria-hidden="true"></span>'
      + '<span class="um-ink-knob" aria-hidden="true"></span>';

    thmBox.parentNode.insertBefore(sw, thmBox);

    function syncInk() {
      var sch = document.documentElement.getAttribute('data-scheme');
      var cur = document.documentElement.getAttribute('data-theme') || 'obsidian';
      var isLight = sch ? (sch === 'light') : (cur === 'porcelain');
      sw.setAttribute('aria-checked', isLight ? 'true' : 'false');
    }

    sw.addEventListener('click', function () {
      if (typeof toggleLightDarkTheme === 'function') {
        toggleLightDarkTheme();
      } else {
        var cur = document.documentElement.getAttribute('data-theme') || 'obsidian';
        var next = (cur === 'porcelain') ? 'obsidian' : 'porcelain';
        if (typeof applyTheme === 'function') applyTheme(next, true);
        else document.documentElement.setAttribute('data-theme', next);
      }
      syncInk();
    });

    try {
      new MutationObserver(syncInk).observe(document.documentElement, {
        attributes: true,
        attributeFilter: ['data-theme', 'data-scheme'],
      });
    } catch (e) { swallow('cap', '监听主题切换', e); }

    syncInk();
  }

  /* ---------- 2. 翻页滑块标签 (Leaf Tabs — 单层胶囊，零重叠) ---------- */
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
      subg.classList.remove('um-has-leaf');
      return;
    }
    var x = active.offsetLeft;
    var y = active.offsetTop;
    var w = active.offsetWidth;
    var h = active.offsetHeight;
    if (w <= 0 || h <= 0) return;

    leaf.style.setProperty('--um-tx', x + 'px');
    leaf.style.setProperty('--um-ty', y + 'px');
    leaf.style.setProperty('--um-tw', w + 'px');
    leaf.style.setProperty('--um-th', h + 'px');
    leaf.classList.add('ready');
    subg.classList.add('um-has-leaf');

    if (animate && !REDUCED) {
      restartAnimClass(leaf, 'flipping');
    }
  }

  function initLeafTabs() {
    var subnav = document.querySelector('.subnav');
    if (!subnav) return;

    var rafId = 0;
    var wantAnimate = false;
    function scheduleSync(animate) {
      if (animate) wantAnimate = true;
      if (rafId) return;
      rafId = requestAnimationFrame(function () {
        var anim = wantAnimate;
        rafId = 0;
        wantAnimate = false;
        var groups = subnav.querySelectorAll('.subg');
        for (var i = 0; i < groups.length; i++) {
          if (groups[i].classList.contains('on')) syncSubgLeaf(groups[i], anim);
        }
      });
    }

    subnav.addEventListener('click', function (ev) {
      var tab = ev.target && ev.target.closest ? ev.target.closest('.tab') : null;
      if (!tab) return;
      scheduleSync(true);
    });

    var cts = document.getElementById('cts');
    if (cts) {
      cts.addEventListener('click', function () { scheduleSync(false); });
    }

    window.addEventListener('resize', function () { scheduleSync(false); }, { passive: true });

    try {
      new MutationObserver(function () { scheduleSync(false); })
        .observe(subnav, { attributes: true, subtree: true, attributeFilter: ['class', 'aria-selected'] });
    } catch (e) { swallow('cap', '监听二级导航变化', e); }

    scheduleSync(false);
  }

  /* ---------- 3. 左侧主导航磁吸光轨 (Magnetic Rail Indicator) ---------- */
  function initRailIndicator() {
    var cts = document.getElementById('cts');
    if (!cts) return;
    var ind = document.createElement('span');
    ind.className = 'um-rail-ind';
    ind.setAttribute('aria-hidden', 'true');
    cts.appendChild(ind);

    var rafId = 0;
    function scheduleRail() {
      if (rafId) return;
      rafId = requestAnimationFrame(function () {
        rafId = 0;
        var active = cts.querySelector('.ctr[aria-selected="true"]') || cts.querySelector('.ctr.on');
        if (!active || active.offsetHeight <= 0) {
          ind.classList.remove('ready');
          return;
        }
        var pad = Math.round(active.offsetHeight * 0.22);
        ind.style.setProperty('--um-ry', (active.offsetTop + pad) + 'px');
        ind.style.setProperty('--um-rh', Math.max(14, active.offsetHeight - pad * 2) + 'px');
        ind.classList.add('ready');
      });
    }

    cts.addEventListener('click', scheduleRail);
    window.addEventListener('resize', scheduleRail, { passive: true });
    try {
      new MutationObserver(scheduleRail)
        .observe(cts, { attributes: true, subtree: true, attributeFilter: ['aria-selected', 'class'] });
    } catch (e) { swallow('cap', '监听分类栏变化', e); }
    scheduleRail();
  }

  /* ---------- 4. 滚轮步进器 (Odometer Stepper) ---------- */
  function stepInput(inp, dir) {
    if (!inp || inp.disabled || inp.readOnly) return;
    var step = Number(inp.getAttribute('step'));
    if (!isFinite(step) || step <= 0) step = 1;
    var minAttr = inp.getAttribute('min');
    var maxAttr = inp.getAttribute('max');
    var min = (minAttr !== null && minAttr !== '') ? Number(minAttr) : -Infinity;
    var max = (maxAttr !== null && maxAttr !== '') ? Number(maxAttr) : Infinity;
    var cur = Number(inp.value);
    if (!isFinite(cur)) cur = isFinite(min) ? min : 0;
    var next = Math.round((cur + dir * step) * 1e6) / 1e6;
    if (next < min) next = min;
    if (next > max) next = max;
    if (String(next) === String(inp.value)) return;
    inp.value = String(next);
    restartAnimClass(inp, 'um-step-bump');
    inp.dispatchEvent(new Event('input', { bubbles: true }));
    inp.dispatchEvent(new Event('change', { bubbles: true }));
  }

  function enhanceSingleNumberInput(inp) {
    if (!inp || inp.tagName !== 'INPUT' || inp.type !== 'number') return;
    if (inp.getAttribute('data-um-step') === '1' || inp.getAttribute('data-um-step') === 'off') return;
    if (inp.closest && inp.closest('.um-step-wrap')) return;
    if (!inp.parentNode) return;

    inp.setAttribute('data-um-step', '1');
    var wrap = document.createElement('span');
    wrap.className = 'um-step-wrap';

    var minus = document.createElement('button');
    minus.type = 'button';
    minus.className = 'um-step-btn';
    minus.setAttribute('aria-label', '减少');
    minus.textContent = '−';

    var plus = document.createElement('button');
    plus.type = 'button';
    plus.className = 'um-step-btn';
    plus.setAttribute('aria-label', '增加');
    plus.textContent = '+';

    inp.parentNode.insertBefore(wrap, inp);
    wrap.appendChild(minus);
    wrap.appendChild(inp);
    wrap.appendChild(plus);

    (function (target, btnM, btnP) {
      function bindRepeat(btn, dir) {
        var t1 = 0, t2 = 0;
        function stop() {
          clearTimeout(t1); clearInterval(t2);
          t1 = 0; t2 = 0;
        }
        btn.addEventListener('pointerdown', function (ev) {
          if (ev.button !== 0 && ev.pointerType === 'mouse') return;
          ev.preventDefault();
          stepInput(target, dir);
          t1 = setTimeout(function () {
            t2 = setInterval(function () { stepInput(target, dir); }, 75);
          }, 340);
        });
        btn.addEventListener('pointerup', stop);
        btn.addEventListener('pointerleave', stop);
        btn.addEventListener('pointercancel', stop);
      }
      bindRepeat(btnM, -1);
      bindRepeat(btnP, 1);
    })(inp, minus, plus);
  }

  function enhanceNumberInputsIn(root) {
    if (!root || root.nodeType !== 1) return;
    if (root.tagName === 'INPUT' && root.type === 'number') {
      enhanceSingleNumberInput(root);
      return;
    }
    if (!root.querySelectorAll) return;
    var list = root.querySelectorAll('input[type="number"]:not([data-um-step])');
    for (var i = 0; i < list.length; i++) enhanceSingleNumberInput(list[i]);
  }

  /* ---------- 5. 档位滑块气泡 (Detent Slider Bubble) ---------- */
  function initDetentSliders() {
    var tip = null;
    function showTip(rng) {
      if (!rng || rng.getAttribute('data-um-notch') === '1') return;
      if (!tip) {
        tip = document.createElement('div');
        tip.className = 'um-range-tip';
        document.body.appendChild(tip);
      }
      var min = Number(rng.min || 0);
      var max = Number(rng.max || 100);
      var val = Number(rng.value || 0);
      var pct = max > min ? (val - min) / (max - min) : 0;
      var r = rng.getBoundingClientRect();
      tip.textContent = rng.getAttribute('data-um-label') || String(val);
      tip.style.left = Math.round(r.left + pct * r.width) + 'px';
      tip.style.top = Math.max(26, Math.round(r.top - 8)) + 'px';
      tip.style.opacity = '1';
    }
    function hideTip() {
      if (tip) tip.style.opacity = '0';
    }
    document.addEventListener('input', function (ev) {
      if (ev.target && ev.target.type === 'range') showTip(ev.target);
    });
    document.addEventListener('pointerdown', function (ev) {
      if (ev.target && ev.target.type === 'range') showTip(ev.target);
    });
    document.addEventListener('pointerup', hideTip);
    document.addEventListener('pointercancel', hideTip);
  }

  /* ---------- 6. 长按确认防误触 (Hold to Confirm) ---------- */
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
    return (btn.classList.contains('red') || btn.classList.contains('danger')) && DANGER_TEXT_RE.test(text);
  }

  function markSingleHoldButton(btn) {
    if (!isHoldTarget(btn)) return;
    btn.classList.add('um-hold');
    if (!btn.getAttribute('data-um-titled')) {
      var oldTitle = btn.getAttribute('title') || '';
      btn.setAttribute('title', oldTitle ? (oldTitle + '（长按确认）') : '长按 0.5 秒确认执行');
      btn.setAttribute('data-um-titled', '1');
    }
  }

  function markHoldButtonsIn(root) {
    if (!root || root.nodeType !== 1) return;
    if (root.matches && root.matches('.btn.red, .btn.danger, [data-um-hold="on"]')) {
      markSingleHoldButton(root);
    }
    if (!root.querySelectorAll) return;
    var btns = root.querySelectorAll('.btn.red:not(.um-hold), .btn.danger:not(.um-hold), [data-um-hold="on"]:not(.um-hold)');
    for (var i = 0; i < btns.length; i++) markSingleHoldButton(btns[i]);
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
    setTimeout(function () { if (tip.parentNode) tip.parentNode.removeChild(tip); }, 1100);
  }

  function initHoldConfirm() {
    var active = null;

    function cancelHold(showHint) {
      if (!active) return;
      var cur = active;
      active = null;
      if (cur.raf) cancelAnimationFrame(cur.raf);
      cur.btn.classList.remove('um-holding');
      cur.btn.style.setProperty('--um-hold-p', '0');
      if (showHint && !cur.completed) showHoldTip(cur.btn, '长按确认以防误触');
    }

    document.addEventListener('pointerdown', function (ev) {
      if (ev.button !== 0 && ev.pointerType === 'mouse') return;
      var btn = ev.target && ev.target.closest ? ev.target.closest('button') : null;
      if (!isHoldTarget(btn) || btn.getAttribute('data-um-pass') === '1') return;

      btn.classList.add('um-hold', 'um-holding');
      var state = { btn: btn, start: performance.now(), raf: 0, completed: false };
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
      if (!isHoldTarget(btn) || btn.getAttribute('data-um-pass') === '1') return;
      ev.preventDefault();
      ev.stopImmediatePropagation();
      showHoldTip(btn, '请长按 0.5 秒确认');
    }, true);
  }

  /* ---------- 统一单 Observer + rAF 批处理（替代双全文档扫描） ---------- */
  var _umSuppressMo = false;
  var _umPendingNodes = typeof Set === 'function' ? new Set() : null;
  var _umMoRaf = 0;

  function flushDomEnhancements() {
    _umMoRaf = 0;
    if (!_umPendingNodes || !_umPendingNodes.size) return;
    var roots = Array.from(_umPendingNodes);
    _umPendingNodes.clear();
    _umSuppressMo = true;
    try {
      for (var i = 0; i < roots.length; i++) {
        var root = roots[i];
        if (!root || root.nodeType !== 1 || !root.isConnected) continue;
        enhanceNumberInputsIn(root);
        markHoldButtonsIn(root);
      }
    } finally {
      _umSuppressMo = false;
    }
  }

  function initUnifiedDomObserver() {
    _umSuppressMo = true;
    try {
      enhanceNumberInputsIn(document.body);
      markHoldButtonsIn(document.body);
    } finally {
      _umSuppressMo = false;
    }
    if (!_umPendingNodes) return;
    try {
      new MutationObserver(function (mutations) {
        if (_umSuppressMo) return;
        for (var i = 0; i < mutations.length; i++) {
          var added = mutations[i].addedNodes;
          for (var j = 0; j < added.length; j++) {
            var n = added[j];
            if (!n || n.nodeType !== 1) continue;
            if (typeof SVGElement !== 'undefined' && n instanceof SVGElement) continue;
            var cls = n.className;
            if (typeof cls === 'string' && cls.indexOf('um-') >= 0) continue;
            _umPendingNodes.add(n);
          }
        }
        if (_umPendingNodes.size && !_umMoRaf) {
          _umMoRaf = requestAnimationFrame(flushDomEnhancements);
        }
      }).observe(document.body, { childList: true, subtree: true });
    } catch (e) { swallow('cap', '监听界面节点变化', e); }
  }

  /* ---------- 7. 星芒粒子爆发 & 纸飞机发送 & 复制态变 ---------- */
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
    for (var i = 0; i < 8; i++) {
      var ang = (Math.PI * 2 * i) / 8 + (i % 2 ? 0.14 : -0.1);
      var dist = 24 + (i % 3) * 8;
      var dot = document.createElement('span');
      dot.className = 'um-burst-dot';
      dot.style.setProperty('--um-dx', Math.round(Math.cos(ang) * dist) + 'px');
      dot.style.setProperty('--um-dy', Math.round(Math.sin(ang) * dist) + 'px');
      dot.style.setProperty('--um-c', colors[i % colors.length]);
      host.appendChild(dot);
    }
    document.body.appendChild(host);
    setTimeout(function () { if (host.parentNode) host.parentNode.removeChild(host); }, 620);
  }

  function spawnPlane(el) {
    if (REDUCED || !el || !el.getBoundingClientRect) return;
    var r = el.getBoundingClientRect();
    var plane = document.createElement('span');
    plane.className = 'um-plane-fly';
    plane.style.left = Math.round(r.right - 12) + 'px';
    plane.style.top = Math.round(r.top + r.height / 2) + 'px';
    plane.innerHTML = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M22 2L11 13"/><path d="M22 2l-7 20-4-9-9-4 20-7z"/></svg>';
    document.body.appendChild(plane);
    setTimeout(function () { if (plane.parentNode) plane.parentNode.removeChild(plane); }, 680);
  }

  function initActionFeedback() {
    document.addEventListener('click', function (ev) {
      var btn = ev.target && ev.target.closest ? ev.target.closest('button') : null;
      if (!btn || btn.disabled) return;

      if (btn.id === 'btn-lucky' || btn.classList.contains('lucky')) {
        spawnBurst(btn);
        return;
      }

      if (!btn.classList.contains('btn')) return;
      var t = (btn.textContent || '').trim();
      if (/复制/.test(t)) {
        btn.classList.add('um-copied');
        clearTimeout(btn.__umCopyT);
        btn.__umCopyT = setTimeout(function () { btn.classList.remove('um-copied'); }, 1200);
      } else if (/(发送|同步|提交|推送)/.test(t)) {
        spawnPlane(btn);
      }
    });
  }

  /* ---------- 8. 通知铃角标轻摇 & 余额脉冲跳动（零强制回流） ---------- */
  function initBadgeAndCashMotion() {
    ['cart-n', 'grp-n', 'ga-n'].forEach(function (id) {
      var el = document.getElementById(id);
      if (!el) return;
      try {
        new MutationObserver(function () {
          restartAnimClass(el, 'um-bell-ring');
        }).observe(el, { characterData: true, childList: true, subtree: true });
      } catch (e) { swallow('cap', '监听数值变动', e); }
    });

    var cash = document.getElementById('cash');
    var cashBox = document.getElementById('cashBox');
    if (cash && cashBox) {
      try {
        new MutationObserver(function () {
          restartAnimClass(cashBox, 'um-cash-flash');
        }).observe(cash, { characterData: true, childList: true, subtree: true });
      } catch (e) { swallow('cap', '监听资金变动', e); }
    }
  }

  /* ---------- 9. 卡片磁吸微光 (缓存 Rect + rAF 节流，消除 60-144Hz 布局抖动) ---------- */
  function initCardSheen() {
    if (REDUCED) return;
    var activeCard = null;
    var activeRect = null;
    var pendingX = 0;
    var pendingY = 0;
    var rafId = 0;

    function invalidateRect() { activeRect = null; }
    window.addEventListener('scroll', invalidateRect, { passive: true, capture: true });
    window.addEventListener('resize', invalidateRect, { passive: true });

    document.addEventListener('pointermove', function (ev) {
      if (ev.pointerType !== 'mouse') return;
      var card = ev.target && ev.target.closest ? ev.target.closest('.card, .wk-card, .box') : null;
      if (!card) { activeCard = null; activeRect = null; return; }
      if (card !== activeCard) {
        activeCard = card;
        activeRect = card.getBoundingClientRect();
        if (!card.classList.contains('um-sheen')) card.classList.add('um-sheen');
      } else if (!activeRect) {
        activeRect = card.getBoundingClientRect();
      }
      pendingX = Math.round(ev.clientX - activeRect.left);
      pendingY = Math.round(ev.clientY - activeRect.top);
      if (!rafId) {
        rafId = requestAnimationFrame(function () {
          rafId = 0;
          if (!activeCard) return;
          activeCard.style.setProperty('--um-mx', pendingX + 'px');
          activeCard.style.setProperty('--um-my', pendingY + 'px');
        });
      }
    }, { passive: true });
  }

  /* ---------- 10. 8 款原创加载动效渲染器 ---------- */
  var LOADER_SPECS = {
    'paper-fold':     { name: '纸张折叠', cls: 'um-paper-fold',     parts: ['leaf leaf-back', 'leaf leaf-middle', 'leaf leaf-front'] },
    'signal-return':  { name: '信号回转', cls: 'um-signal-return',  parts: ['route route-out', 'route route-back', 'terminal terminal-start', 'terminal terminal-end', 'signal'] },
    'orbit-pair':     { name: '双星绕行', cls: 'um-orbit-pair',     parts: ['path', 'star star-a', 'star star-b'] },
    'sand-turn':      { name: '翻转沙漏', cls: 'um-sand-turn',      parts: ['cap cap-top', 'cap cap-bottom', 'bulb bulb-top', 'bulb bulb-bottom', 'sand sand-top', 'sand sand-bottom', 'stream'] },
    'tide-ring':      { name: '潮环',     cls: 'um-tide-ring',      parts: ['track', 'arc'] },
    'dot-field':      { name: '点阵波',   cls: 'um-dot-field',      parts: ['cell cell-0', 'cell cell-1', 'cell cell-2', 'cell cell-1', 'cell cell-2', 'cell cell-3', 'cell cell-2', 'cell cell-3', 'cell cell-4'] },
    'pendulum':       { name: '摆锤',     cls: 'um-pendulum',       parts: ['pivot', 'arm'] },
    'nested-squares': { name: '回字',     cls: 'um-nested-squares', parts: ['box box-1', 'box box-2', 'box box-3'] },
  };

  function loaderHtml(kind, size) {
    var key = kind === 'signal' ? 'signal-return' : (kind === 'paper' ? 'paper-fold' : kind);
    var spec = LOADER_SPECS[key] || LOADER_SPECS['paper-fold'];
    var px = Number(size) || 36;
    var inner = spec.parts.map(function (cls) { return '<span class="' + cls + '"></span>'; }).join('');
    return '<span class="um-loader ' + spec.cls + '" style="--size:' + px + 'px" aria-hidden="true">' + inner + '</span>';
  }

  window.ZBMoments = {
    burst: spawnBurst,
    plane: spawnPlane,
    loaders: Object.keys(LOADER_SPECS).map(function (k) { return { id: k, name: LOADER_SPECS[k].name }; }),
    loaderHtml: loaderHtml,
    syncNotch: syncNotchEl,
  };


  /* ==========================================================================
     13. 翘板开关（Rocker Switch · 改造终端测试模式 / 编制皮肤循环）
     ========================================================================== */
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

    function sync() {
      wrap.classList.toggle('on', !!cb.checked);
    }
    cb.addEventListener('change', sync);
    sync();
  }

  function initTestModeRocker() {
    mountRockerSwitch('gaia-test-wrap', 'gaia-test-mode');
    mountRockerSwitch('skin-cycle-wrap', 'skin-cycle-mode');
    mountRockerSwitch('skin-random-wrap', 'skin-random-mode');
  }


  /* ==========================================================================
     14. 档位滑块（Notch Slider · 皮肤循环回合间隔）
     ========================================================================== */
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

  function bootMoments() {
    initInkSwitch();
    initLeafTabs();
    initRailIndicator();
    initDetentSliders();
    initHoldConfirm();
    initUnifiedDomObserver();
    initActionFeedback();
    initBadgeAndCashMotion();
    initCardSheen();
    initTestModeRocker();
    initNotchSliders();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bootMoments);
  } else {
    bootMoments();
  }
})();
