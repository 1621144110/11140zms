/* ==========================================================================
   UI Moments · 交互微动效与原创加载器增强层 (guanmo-ai/ui-moments, MIT License)
   12 项渐进增强交互控件 + 8 款原创纯 CSS 加载动效，完整适配双旗舰主题
   ========================================================================== */
(function () {
  'use strict';

  var REDUCED = false;
  try {
    REDUCED = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  } catch (e) { swallow('cap', '读取动效减弱偏好', e); }

  /* ---------- 1. 墨滴双主题开关（非悬浮模式放在主题胶囊左侧） ---------- */
  function initInkSwitch() {
    // 悬浮窗模式下由外壳标题栏在主题芯片左侧原生渲染，面板内部不再重复插入
    if (window.__ZB_FLOAT__) return;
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

    // 插入到主题按钮的左侧
    thmBox.parentNode.insertBefore(sw, thmBox);

    function syncInk() {
      var cur = document.documentElement.getAttribute('data-theme') || 'obsidian';
      sw.setAttribute('aria-checked', cur === 'porcelain' ? 'true' : 'false');
    }

    sw.addEventListener('click', function () {
      var cur = document.documentElement.getAttribute('data-theme') || 'obsidian';
      var next = (cur === 'porcelain') ? 'obsidian' : 'porcelain';
      if (typeof applyTheme === 'function') applyTheme(next, true);
      else document.documentElement.setAttribute('data-theme', next);
      syncInk();
    });

    try {
      new MutationObserver(syncInk).observe(document.documentElement, {
        attributes: true,
        attributeFilter: ['data-theme'],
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
        if (groups[i].classList.contains('on')) syncSubgLeaf(groups[i], animate);
      }
    }

    subnav.addEventListener('click', function (ev) {
      var tab = ev.target && ev.target.closest ? ev.target.closest('.tab') : null;
      if (!tab) return;
      requestAnimationFrame(function () { syncAll(true); });
    });

    var cts = document.getElementById('cts');
    if (cts) {
      cts.addEventListener('click', function () {
        requestAnimationFrame(function () { syncAll(false); });
      });
    }

    window.addEventListener('resize', function () { syncAll(false); });

    try {
      new MutationObserver(function () {
        requestAnimationFrame(function () { syncAll(false); });
      }).observe(subnav, { attributes: true, subtree: true, attributeFilter: ['class', 'aria-selected'] });
    } catch (e) { swallow('cap', '监听二级导航变化', e); }

    requestAnimationFrame(function () { syncAll(false); });
  }

  /* ---------- 3. 左侧主导航磁吸光轨 (Magnetic Rail Indicator) ---------- */
  function initRailIndicator() {
    var cts = document.getElementById('cts');
    if (!cts) return;
    var ind = document.createElement('span');
    ind.className = 'um-rail-ind';
    ind.setAttribute('aria-hidden', 'true');
    cts.appendChild(ind);

    function syncRail() {
      var active = cts.querySelector('.ctr[aria-selected="true"]') || cts.querySelector('.ctr.on');
      if (!active || active.offsetHeight <= 0) {
        ind.classList.remove('ready');
        return;
      }
      var pad = Math.round(active.offsetHeight * 0.22);
      ind.style.setProperty('--um-ry', (active.offsetTop + pad) + 'px');
      ind.style.setProperty('--um-rh', Math.max(14, active.offsetHeight - pad * 2) + 'px');
      ind.classList.add('ready');
    }

    cts.addEventListener('click', function () { requestAnimationFrame(syncRail); });
    window.addEventListener('resize', syncRail);
    try {
      new MutationObserver(function () { requestAnimationFrame(syncRail); })
        .observe(cts, { attributes: true, subtree: true, attributeFilter: ['aria-selected', 'class'] });
    } catch (e) { swallow('cap', '监听分类栏变化', e); }
    requestAnimationFrame(syncRail);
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
    if (!REDUCED) {
      inp.classList.remove('um-step-bump');
      void inp.offsetWidth;
      inp.classList.add('um-step-bump');
    }
    inp.dispatchEvent(new Event('input', { bubbles: true }));
    inp.dispatchEvent(new Event('change', { bubbles: true }));
  }

  function enhanceNumberInputs() {
    var list = document.querySelectorAll('input[type="number"]');
    for (var i = 0; i < list.length; i++) {
      var inp = list[i];
      if (inp.getAttribute('data-um-step') === '1' || inp.getAttribute('data-um-step') === 'off') continue;
      if (inp.closest && inp.closest('.um-step-wrap')) continue;
      if (!inp.parentNode) continue;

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
  }

  function initOdometerSteppers() {
    enhanceNumberInputs();
    try {
      new MutationObserver(function () { enhanceNumberInputs(); })
        .observe(document.body, { childList: true, subtree: true });
    } catch (e) { swallow('cap', '监听界面节点变化', e); }
  }

  /* ---------- 5. 档位滑块气泡 (Detent Slider Bubble) ---------- */
  function initDetentSliders() {
    var tip = null;
    function showTip(rng) {
      if (!rng) return;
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

    try {
      new MutationObserver(markHoldButtons).observe(document.body, { childList: true, subtree: true });
    } catch (e) { swallow('cap', '监听长按按钮挂载', e); }
    markHoldButtons();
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

  /* ---------- 8. 通知铃角标轻摇 & 余额脉冲跳动 ---------- */
  function initBadgeAndCashMotion() {
    ['cart-n', 'grp-n', 'ga-n'].forEach(function (id) {
      var el = document.getElementById(id);
      if (!el) return;
      try {
        new MutationObserver(function () {
          if (REDUCED) return;
          el.classList.remove('um-bell-ring');
          void el.offsetWidth;
          el.classList.add('um-bell-ring');
        }).observe(el, { characterData: true, childList: true, subtree: true });
      } catch (e) { swallow('cap', '监听数值变动', e); }
    });

    var cash = document.getElementById('cash');
    var cashBox = document.getElementById('cashBox');
    if (cash && cashBox) {
      try {
        new MutationObserver(function () {
          if (REDUCED) return;
          cashBox.classList.remove('um-cash-flash');
          void cashBox.offsetWidth;
          cashBox.classList.add('um-cash-flash');
        }).observe(cash, { characterData: true, childList: true, subtree: true });
      } catch (e) { swallow('cap', '监听资金变动', e); }
    }
  }

  /* ---------- 9. 卡片磁吸微光 (Card Magnetic Sheen) ---------- */
  function initCardSheen() {
    if (REDUCED) return;
    document.addEventListener('pointermove', function (ev) {
      if (ev.pointerType !== 'mouse') return;
      var card = ev.target && ev.target.closest ? ev.target.closest('.card, .wk-card, .box') : null;
      if (!card) return;
      var r = card.getBoundingClientRect();
      card.classList.add('um-sheen');
      card.style.setProperty('--um-mx', Math.round(ev.clientX - r.left) + 'px');
      card.style.setProperty('--um-my', Math.round(ev.clientY - r.top) + 'px');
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
  };


  /* ==========================================================================
     13. 翘板开关（Rocker Switch · 改造终端测试模式）
     ========================================================================== */
  function initTestModeRocker() {
    var wrap = document.getElementById('gaia-test-wrap');
    var cb = document.getElementById('gaia-test-mode');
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

  function bootMoments() {
    initInkSwitch();
    initLeafTabs();
    initRailIndicator();
    initOdometerSteppers();
    initDetentSliders();
    initHoldConfirm();
    initActionFeedback();
    initBadgeAndCashMotion();
    initCardSheen();
    initTestModeRocker();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bootMoments);
  } else {
    bootMoments();
  }
})();
