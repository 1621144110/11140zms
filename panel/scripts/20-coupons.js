/* ========================================================
   折扣券系统 UI + Canvas 粒子流动画 + 控制台（出票台/熔炼/策略）
   ======================================================== */
var cpArmed = {
  recruit: 0,
  augment: 0,
  group: 0,
  gaia: 0
};
var _cpFxCanvas = null;
var _cpFxParticles = [];
var _cpFxRaf = 0;

/* 会话级内存出票/合成日志（不写进酒馆聊天变量，避免 JSON 膨胀） */
var _cpLogs = [];
var _cpActiveTab = 'log';
var _cpAutoDismissed = {};
var _cpAutoRunning = false;
var _cpLastTotal = -1;

function couponSafe(){
  try{
    if(ZB && ZB.coupons && typeof ZB.coupons.state === 'function') return ZB.coupons.state();
  }catch(e){}
  return {
    total:0, list:[], counts:{}, halfReady:false, singleCost:100, tenCost:800, hundredCost:6000,
    armedCart:0, pulls:0, saved:0, pity:0, pityMax:150, synthCost:5, pool:[],
    autoRule:{ enabled:false, threshold:10000, highPref:'best', lowPref:'low' }
  };
}

function couponMetaByRate(rate){
  var st = couponSafe();
  for(var i = 0; i < st.list.length; i++){
    if(st.list[i].rate === rate) return st.list[i];
  }
  return null;
}

function syncCouponBadge(){
  var st = couponSafe();
  if(_cpLastTotal >= 0 && st.total < _cpLastTotal){
    // 票券刚被核销，重置持久挂槽的手动取消标记以便下次消费重新按策略预选
    _cpAutoDismissed = {};
  }
  _cpLastTotal = st.total;
  var el = $('cp-n');
  if(!el) return;
  el.textContent = st.total > 99 ? '99+' : String(st.total);
  el.className = 'tbadge' + (st.total ? ' has' : '');
}

/* ---------- Canvas 粒子流（仅在选券的 ~650ms 内活跃，平时零开销） ---------- */
function _cpEnsureCanvas(){
  if(_cpFxCanvas && _cpFxCanvas.parentNode) return _cpFxCanvas;
  var c = document.createElement('canvas');
  c.id = 'cp-fx-canvas';
  document.body.appendChild(c);
  _cpFxCanvas = c;
  return c;
}

function _cpTierColor(tier){
  if(tier === 'mythic') return '#f5cf76';
  if(tier === 'epic')   return '#d4a8ff';
  if(tier === 'rare')   return '#74c7ff';
  if(tier === 'fine')   return '#6ae8b0';
  return '#cbd5e1';
}

function couponFlyParticles(fromEl, toEl, tier, onArrive){
  var reduced = false;
  try{ reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches; }catch(e){}
  if(reduced || !fromEl || !toEl){
    if(typeof onArrive === 'function') onArrive();
    return;
  }
  var r1 = fromEl.getBoundingClientRect();
  var r2 = toEl.getBoundingClientRect();
  if(!r1.width || !r2.width){
    if(typeof onArrive === 'function') onArrive();
    return;
  }

  var c = _cpEnsureCanvas();
  var dpr = Math.min(window.devicePixelRatio || 1, 2);
  var w = window.innerWidth, h = window.innerHeight;
  if(c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)){
    c.width = Math.round(w * dpr);
    c.height = Math.round(h * dpr);
  }

  var tx = r2.left + Math.min(r2.width * 0.35, 42);
  var ty = r2.top + r2.height * 0.5;
  var sx0 = r1.left + r1.width * 0.5;
  var sy0 = r1.top + r1.height * 0.5;
  var cx = (sx0 + tx) * 0.5 + (sx0 > tx ? 48 : -48);
  var cy = (sy0 + ty) * 0.5 + 16;

  var color = _cpTierColor(tier);
  var now = performance.now();
  var count = 84;
  var fired = false;

  for(var i = 0; i < count; i++){
    var sx = r1.left + Math.random() * r1.width;
    var sy = r1.top + Math.random() * r1.height;
    var delay = (i / count) * 180 + Math.random() * 55;
    var dur = 360 + Math.random() * 140;
    _cpFxParticles.push({
      sx: sx, sy: sy,
      cx: cx + (Math.random() - 0.5) * 76,
      cy: cy + (Math.random() - 0.5) * 44,
      tx: tx + (Math.random() - 0.5) * 18,
      ty: ty + (Math.random() - 0.5) * 10,
      t0: now + delay,
      dur: dur,
      rad: 1.1 + Math.random() * 2.1,
      color: (i % 4 === 0) ? '#ffffff' : color,
      onArrive: (!fired && i === Math.floor(count * 0.68)) ? (fired = true, onArrive) : null
    });
  }

  if(!_cpFxRaf) _cpFxRaf = requestAnimationFrame(_cpFxLoop);
}

function _cpFxLoop(now){
  if(!_cpFxCanvas || !_cpFxParticles.length){
    if(_cpFxCanvas){
      var ctx0 = _cpFxCanvas.getContext('2d');
      if(ctx0) ctx0.clearRect(0, 0, _cpFxCanvas.width, _cpFxCanvas.height);
    }
    _cpFxRaf = 0;
    return;
  }
  var dpr = Math.min(window.devicePixelRatio || 1, 2);
  var ctx = _cpFxCanvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);

  var next = [];
  for(var i = 0; i < _cpFxParticles.length; i++){
    var p = _cpFxParticles[i];
    if(now < p.t0){ next.push(p); continue; }
    var u = (now - p.t0) / p.dur;
    if(u >= 1){
      if(p.onArrive){ try{ p.onArrive(); }catch(e){} p.onArrive = null; }
      continue;
    }
    var e = u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
    var inv = 1 - e;
    var x = inv * inv * p.sx + 2 * inv * e * p.cx + e * e * p.tx;
    var y = inv * inv * p.sy + 2 * inv * e * p.cy + e * e * p.ty;
    var alpha = u < 0.15 ? (u / 0.15) : (u > 0.78 ? (1 - (u - 0.78) / 0.22) : 1);

    ctx.globalAlpha = Math.max(0, Math.min(1, alpha * 0.92));
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(x, y, p.rad * (1 - u * 0.35), 0, Math.PI * 2);
    ctx.fill();
    next.push(p);
  }
  ctx.globalAlpha = 1;
  _cpFxParticles = next;
  if(_cpFxParticles.length){
    _cpFxRaf = requestAnimationFrame(_cpFxLoop);
  }else{
    ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
    _cpFxRaf = 0;
  }
}

/* ---------- 价格数字平滑滚动 ---------- */
function couponRollPrice(el, fromVal, toVal, suffix){
  if(!el) return;
  var suf = suffix == null ? '' : suffix;
  var reduced = false;
  try{ reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches; }catch(e){}
  if(reduced || fromVal === toVal){
    el.textContent = fmt(toVal) + suf;
    return;
  }
  var t0 = performance.now(), dur = 240;
  (function step(now){
    var u = Math.min(1, (now - t0) / dur);
    var e = 1 - Math.pow(1 - u, 3);
    var cur = Math.round(fromVal + (toVal - fromVal) * e);
    el.textContent = fmt(cur) + suf;
    if(u < 1) requestAnimationFrame(step);
  })(t0);
}

/* ---------- 自动预选（Auto-Arm）辅助：5 个消费入口统一收口 ---------- */
function _cpParseNumText(el){
  if(!el) return 0;
  var m = String(el.textContent || '').replace(/,/g, '').match(/\d+/);
  return m ? (Number(m[0]) || 0) : 0;
}

function _cpSlotContext(slotId){
  if(slotId === 'cart-cp-slot'){
    var raw = 0;
    try{
      if(typeof cartSafe === 'function'){
        var r = cartSafe();
        raw = (r.rawTotal != null) ? r.rawTotal : r.total;
      }
    }catch(e){}
    return { price: raw, scene: 'cart', persist: true };
  }
  if(slotId === 'rec-cp-slot') return { price: _cpParseNumText($('buy-pr')), scene: 'recruit', persist: false };
  if(slotId === 'gu-cp-slot')  return { price: _cpParseNumText($('gu-cost')), scene: 'group', persist: false };
  if(slotId === 'ga-cp-slot'){
    var n = Math.max(0, Math.floor(Number($('ga-cr') ? $('ga-cr').value : 0) || 0));
    return { price: n * 100, scene: 'gaia', persist: true };
  }
  if(slotId === 'aug-cp-slot') return { price: 0, scene: 'augment', persist: true };
  return { price: 0, scene: '', persist: false };
}

/* 全局监听迷你券标 ✕：点撤销后标记当前挂槽已手动取消，避免重绘时重新预选 */
(function bindCouponClearDismiss(){
  document.addEventListener('click', function(ev){
    var clr = ev.target && ev.target.closest ? ev.target.closest('[data-cp-clear]') : null;
    if(!clr) return;
    if(clr.closest('#c-total')) _cpAutoDismissed['cart-cp-slot'] = true;
    else if(clr.closest('#aug-money')) _cpAutoDismissed['aug-cp-slot'] = true;
    else if(clr.closest('#ga-cr-cost')) _cpAutoDismissed['ga-cp-slot'] = true;
  }, true);
})();

/* ---------- 通用横向票券条渲染（5 个消费入口共用） ---------- */
function renderCouponStrip(container, opt){
  if(!container) return;
  var o = opt || {};
  var st = couponSafe();
  var owned = st.list.filter(function(x){ return x.qty > 0; });
  if(!owned.length){
    container.innerHTML = '';
    return;
  }
  var armed = Number(o.armed) || 0;
  if(armed && !(st.counts[armed] > 0)) armed = 0;

  // 自动预选：仅当开启策略、当前未选券且未被手动撤销时触发（无粒子打扰，随时可点 ✕ 撤销）
  var slotId = container.id || '';
  if(typeof o.onPick === 'function') container._cpOnPick = o.onPick;
  if(!armed && !_cpAutoRunning && slotId && st.autoRule && st.autoRule.enabled && ZB && ZB.coupons && typeof ZB.coupons.pickAuto === 'function' && typeof o.onPick === 'function'){
    var ctx = _cpSlotContext(slotId);
    var skip = ctx.persist ? !!_cpAutoDismissed[slotId] : !!container._cpAutoDone;
    var needPrice = (ctx.scene === 'gaia') ? (ctx.price > 0) : true;
    if(!skip && needPrice){
      var autoRate = ZB.coupons.pickAuto(ctx.price, ctx.scene);
      if(autoRate > 0 && st.counts[autoRate] > 0){
        if(!ctx.persist) container._cpAutoDone = true;
        _cpAutoRunning = true;
        try{ o.onPick(autoRate, false); }finally{ _cpAutoRunning = false; }
        return;
      }
    }
  }

  var html = '<div class="cp-strip' + (armed ? ' has-arm' : '') + '">';
  for(var i = 0; i < owned.length; i++){
    var c = owned[i];
    var isOn = (armed === c.rate);
    html += '<button type="button" class="cp-ticket cp-t-' + c.tier + (isOn ? ' armed' : '') + '" data-cp-rate="' + c.rate + '" data-cp-tier="' + c.tier + '">'
      + '<span class="cp-rate">' + esc(c.label) + '</span>'
      + '<span class="cp-sep" aria-hidden="true"></span>'
      + '<span class="cp-qty">×' + c.qty + '</span>'
      + '</button>';
  }
  html += '</div>';
  container.innerHTML = html;

  var strip = container.querySelector('.cp-strip');
  if(!strip) return;
  strip.addEventListener('click', function(ev){
    var btn = ev.target && ev.target.closest ? ev.target.closest('.cp-ticket') : null;
    if(!btn) return;
    var rate = Number(btn.getAttribute('data-cp-rate')) || 0;
    var tier = btn.getAttribute('data-cp-tier') || 'common';
    if(rate === armed){
      if(slotId) _cpAutoDismissed[slotId] = true;
      container._cpAutoDone = true;
      if(typeof o.onPick === 'function') o.onPick(0, false);
      return;
    }
    var targetEl = typeof o.targetEl === 'function' ? o.targetEl() : o.targetEl;
    var meta = couponMetaByRate(rate);
    if(meta && meta.qty === 1) btn.classList.add('dissolving');
    couponFlyParticles(btn, targetEl, tier, function(){
      if(typeof o.onPick === 'function') o.onPick(rate, true);
    });
  });
}

function couponMiniPillHtml(rate){
  var m = couponMetaByRate(rate);
  if(!m) return '';
  return '<button type="button" class="cp-mini-pill cp-t-' + m.tier + '" data-cp-clear="1">' + esc(m.label) + ' <i>✕</i></button>';
}

/* ---------- 终端辅助：时间戳、欧皇评级、可合成计数 ---------- */
function _cpTimeStr(){
  var d = new Date();
  var pad = function(v){ return v < 10 ? '0' + v : String(v); };
  return pad(d.getHours()) + ':' + pad(d.getMinutes()) + ':' + pad(d.getSeconds());
}

function _cpLuckRank(st){
  var pulls = st.pulls || 0;
  var saved = st.saved || 0;
  if(pulls === 0 && saved === 0) return '待机中';
  if(saved >= 5000000) return 'S+ 羊毛之神';
  if(saved >= 1000000) return 'S 首席精算师';
  if(saved >= 200000)  return 'A 折扣猎手';
  if(saved >= 30000)   return 'B 精明买手';
  if(pulls >= 100)     return 'C 资深抽卡客';
  return 'D 见习持券人';
}

function _cpCountCraftable(st){
  var cost = st.synthCost || 5;
  var chain = [90, 70, 50, 40];
  var c = Object.assign({}, st.counts || {});
  var total = 0;
  for(var i = 0; i < chain.length; i++){
    var k = Math.floor((c[chain[i]] || 0) / cost);
    if(k > 0){
      total += k;
      var nextRate = (i === 0) ? 70 : (i === 1 ? 50 : (i === 2 ? 40 : 10));
      c[nextRate] = (c[nextRate] || 0) + k;
    }
  }
  return total;
}

/* ---------- 渲染：日志台 / 熔炼工坊 / 右栏统计与策略 ---------- */
function renderCouponLogs(){
  var box = $('cp-log-list');
  if(!box) return;
  if(!_cpLogs.length){
    box.innerHTML = '<div class="cp-log-empty">[ TERMINAL READY ]<br>点击上方 1 抽 / 10 连 / 100 连 开始出票，或切至「熔炼工坊」升级低阶券</div>';
    return;
  }
  var st = couponSafe();
  var metaMap = {};
  for(var i = 0; i < st.list.length; i++) metaMap[st.list[i].rate] = st.list[i];

  box.innerHTML = _cpLogs.map(function(entry){
    if(entry.kind === 'synth'){
      var chips = entry.steps.map(function(s){
        var mf = metaMap[s.from] || { label: s.from + '%', tier: 'common' };
        var mt = metaMap[s.to] || { label: s.to + '%', tier: 'common' };
        return '<span class="cp-res-chip cp-t-' + mt.tier + ' bonus">'
          + esc(mf.label) + ' ×' + s.consumed + ' → ' + esc(mt.label) + ' +' + s.gained + '</span>';
      }).join('');
      return '<div class="cp-log-item synth">'
        + '<div class="cp-log-meta"><span>[' + esc(entry.ts) + '] <b>熔炼工坊 · ' + esc(entry.title) + '</b></span><span>共升阶 +' + entry.totalGained + ' 张</span></div>'
        + '<div class="cp-log-chips">' + chips + '</div>'
        + '</div>';
    }
    var r = entry.data;
    var parts = [];
    var winCnt = 0;
    for(var j = 0; j < st.list.length; j++){
      var m = st.list[j];
      var cnt = (r.hits && r.hits[m.rate]) || 0;
      if(!(cnt > 0)) continue;
      winCnt += cnt;
      var is40Bonus = (m.rate === 40 && r.pityBonus > 0);
      var is10Hard = (m.rate === 10 && r.hardPityHits > 0);
      var tag = is10Hard ? ' · 大保底' : (is40Bonus ? ' · 100连保底' : '');
      parts.push('<span class="cp-res-chip cp-t-' + m.tier + ((is40Bonus || is10Hard) ? ' bonus' : '') + '">'
        + esc(m.label) + ' +' + cnt + tag + '</span>');
    }
    if(r.miss > 0){
      parts.push('<span class="cp-res-chip miss">谢谢参与 ×' + r.miss + '</span>');
    }
    var ratePct = r.count > 0 ? Math.round(((r.count - (r.miss || 0)) / r.count) * 100) : 0;
    var avgCost = r.count > 0 ? Math.round(r.cost / r.count) : 0;
    return '<div class="cp-log-item">'
      + '<div class="cp-log-meta">'
      + '<span>[' + esc(entry.ts) + '] <b>' + r.count + ' 连出票</b>' + (r.half ? '（首抽半价）' : '') + '</span>'
      + '<span>−' + fmt(r.cost) + ' CR（' + fmt(avgCost) + '/抽）</span>'
      + '</div>'
      + '<div class="cp-log-chips">' + parts.join('') + '</div>'
      + '<div class="cp-log-foot">'
      + '<span>命中 ' + winCnt + ' 张 · 命中率 ' + ratePct + '%</span>'
      + '<span>大保底 ' + (r.pityAfter != null ? r.pityAfter : st.pity) + ' / ' + (st.pityMax || 150) + '</span>'
      + '</div>'
      + '</div>';
  }).join('');
}

function renderCouponSynth(st){
  var listEl = $('cp-synth-list');
  var allBtn = $('btn-cp-synth-all');
  var badge = $('cp-synth-badge');
  var cost = st.synthCost || 5;
  var craftTotal = _cpCountCraftable(st);

  if(badge){
    badge.textContent = craftTotal > 99 ? '99+' : String(craftTotal);
    badge.className = 'cp-tab-cnt' + (craftTotal > 0 ? ' has' : '');
  }
  if(allBtn){
    allBtn.disabled = craftTotal <= 0;
    allBtn.textContent = craftTotal > 0 ? ('一键全部合成（+' + craftTotal + '）') : '一键全部合成';
  }
  if(!listEl) return;

  var pairs = [
    { from: 90, to: 70 },
    { from: 70, to: 50 },
    { from: 50, to: 40 },
    { from: 40, to: 10 }
  ];
  var metaMap = {};
  for(var i = 0; i < st.list.length; i++) metaMap[st.list[i].rate] = st.list[i];

  listEl.innerHTML = pairs.map(function(p){
    var mf = metaMap[p.from];
    var mt = metaMap[p.to];
    if(!mf || !mt) return '';
    var have = st.counts[p.from] || 0;
    var maxK = Math.floor(have / cost);
    return '<div class="cp-synth-row">'
      + '<div class="cp-synth-eq">'
      + '<span class="cp-res-chip cp-t-' + mf.tier + '">' + esc(mf.label) + ' ×' + cost + '</span>'
      + '<span class="cp-synth-arrow">→</span>'
      + '<span class="cp-res-chip cp-t-' + mt.tier + '">' + esc(mt.label) + ' ×1</span>'
      + '<span class="cp-synth-stock">持有 <b>' + fmt(have) + '</b></span>'
      + '</div>'
      + '<div class="cp-synth-acts">'
      + '<button type="button" class="cp-sbtn" data-cp-synth="' + p.from + '" data-cp-n="1"' + (maxK < 1 ? ' disabled' : '') + '>合成 ×1</button>'
      + '<button type="button" class="cp-sbtn all" data-cp-synth="' + p.from + '" data-cp-n="all"' + (maxK < 1 ? ' disabled' : '') + '>全合' + (maxK > 0 ? (' ×' + maxK) : '') + '</button>'
      + '</div>'
      + '</div>';
  }).join('');
}

function renderCouponSide(st){
  if($('cp-stat-saved')) $('cp-stat-saved').textContent = fmt(st.saved || 0) + ' CR';
  if($('cp-stat-pulls')) $('cp-stat-pulls').textContent = fmt(st.pulls || 0) + ' 抽';
  if($('cp-stat-total')) $('cp-stat-total').textContent = fmt(st.total || 0) + ' 张';
  if($('cp-rank')) $('cp-rank').textContent = _cpLuckRank(st);

  var poolEl = $('cp-pool-grid');
  if(poolEl && st.pool && st.pool.length){
    poolEl.innerHTML = st.pool.map(function(p){
      var cls = p.tier && p.tier !== 'miss' ? (' cp-t-' + p.tier) : '';
      var pctText = p.pct > 0 ? (p.pct + '%') : '100连保底';
      return '<div class="cp-pool-row' + cls + '">'
        + '<span class="cp-pool-lbl"><i class="cp-pool-dot"></i>' + esc(p.label) + '</span>'
        + '<span class="cp-pool-pct">' + esc(pctText) + '</span>'
        + '</div>';
    }).join('');
  }

  var rule = st.autoRule || { enabled:false, threshold:10000, highPref:'best', lowPref:'low' };
  if($('cp-auto-en')) $('cp-auto-en').checked = !!rule.enabled;
  if($('cp-auto-th')) $('cp-auto-th').value = String(rule.threshold || 10000);
  if($('cp-auto-hi')) $('cp-auto-hi').value = rule.highPref || 'best';
  if($('cp-auto-lo')) $('cp-auto-lo').value = rule.lowPref || 'low';
  if($('cp-auto-body')) $('cp-auto-body').classList.toggle('off', !rule.enabled);
}

/* ---------- 经济 → 折扣券专属页 ---------- */
function renderCouponPane(){
  if(!HOST_OK) return;
  var st = couponSafe();
  syncCouponBadge();

  var vault = $('cp-vault');
  if(vault){
    vault.innerHTML = st.list.map(function(c){
      return '<div class="cp-vcard cp-t-' + c.tier + (c.qty > 0 ? '' : ' zero') + '">'
        + '<span class="v-rate">' + esc(c.label) + '</span>'
        + '<span class="v-qty">×' + fmt(c.qty) + '</span>'
        + '</div>';
    }).join('');
  }

  var tag1 = $('cp-tag-1');
  var cost1 = $('cp-cost-1');
  if(tag1) tag1.innerHTML = st.halfReady ? '<span class="cp-tag">半价</span>' : '';
  if(cost1) cost1.innerHTML = st.halfReady ? '<s>100</s> 50 CR' : '100 CR';

  var pity = st.pity || 0;
  var pityMax = st.pityMax || 150;
  var pct = Math.max(0, Math.min(100, Math.round((pity / pityMax) * 1000) / 10));
  if($('cp-pity-num')){
    $('cp-pity-num').innerHTML = '<b>' + pity + '</b> / ' + pityMax + ' 抽（还差 ' + Math.max(0, pityMax - pity) + ' 抽必出 1折）';
  }
  if($('cp-pity-fill')) $('cp-pity-fill').style.width = pct + '%';
  if($('cp-pity-track')){
    $('cp-pity-track').setAttribute('aria-valuemax', String(pityMax));
    $('cp-pity-track').setAttribute('aria-valuenow', String(pity));
  }

  renderCouponLogs();
  renderCouponSynth(st);
  renderCouponSide(st);
}

function renderCouponPullResult(r){
  if(!r || !r.ok) return;
  _cpLogs.unshift({ kind: 'pull', ts: _cpTimeStr(), data: r });
  if(_cpLogs.length > 20) _cpLogs.length = 20;
  _cpSwitchTab('log');
  renderCouponLogs();
}

function _cpSwitchTab(tab){
  _cpActiveTab = (tab === 'synth') ? 'synth' : 'log';
  var tabs = document.querySelectorAll('#cp-tabs [data-cp-tab]');
  for(var i = 0; i < tabs.length; i++){
    var on = tabs[i].getAttribute('data-cp-tab') === _cpActiveTab;
    tabs[i].classList.toggle('on', on);
    tabs[i].setAttribute('aria-selected', on ? 'true' : 'false');
  }
  if($('cp-pane-log')) $('cp-pane-log').classList.toggle('on', _cpActiveTab === 'log');
  if($('cp-pane-synth')) $('cp-pane-synth').classList.toggle('on', _cpActiveTab === 'synth');
  if($('btn-cp-log-clr')) $('btn-cp-log-clr').style.display = _cpActiveTab === 'log' ? '' : 'none';
}

(function bindCouponPane(){
  var wrap = $('cp-draws');
  if(wrap){
    wrap.addEventListener('click', function(ev){
      var btn = ev.target && ev.target.closest ? ev.target.closest('[data-cp-pull]') : null;
      if(!btn || !HOST_OK || !ZB || !ZB.coupons) return;
      var n = Number(btn.getAttribute('data-cp-pull')) || 1;
      var r = ZB.coupons.pull(n);
      if(!r || !r.ok){ toast((r && r.msg) || '抽奖失败', 'err'); return; }
      refreshCash();
      renderCouponPullResult(r);
      renderCouponPane();
    });
  }

  var tabs = $('cp-tabs');
  if(tabs){
    tabs.addEventListener('click', function(ev){
      var t = ev.target && ev.target.closest ? ev.target.closest('[data-cp-tab]') : null;
      if(t){ _cpSwitchTab(t.getAttribute('data-cp-tab')); return; }
    });
  }

  var clrBtn = $('btn-cp-log-clr');
  if(clrBtn){
    clrBtn.addEventListener('click', function(){
      _cpLogs = [];
      renderCouponLogs();
    });
  }

  var synthList = $('cp-synth-list');
  if(synthList){
    synthList.addEventListener('click', function(ev){
      var btn = ev.target && ev.target.closest ? ev.target.closest('[data-cp-synth]') : null;
      if(!btn || btn.disabled || !HOST_OK || !ZB || !ZB.coupons || typeof ZB.coupons.synth !== 'function') return;
      var from = Number(btn.getAttribute('data-cp-synth')) || 0;
      var times = btn.getAttribute('data-cp-n') === 'all' ? 'all' : 1;
      var r = ZB.coupons.synth(from, times);
      if(!r || !r.ok){ toast((r && r.msg) || '合成失败', 'err'); return; }
      _cpLogs.unshift({
        kind: 'synth',
        ts: _cpTimeStr(),
        title: '单档升级',
        steps: [{ from: r.from, to: r.to, consumed: r.consumed, gained: r.gained }],
        totalGained: r.gained
      });
      if(_cpLogs.length > 20) _cpLogs.length = 20;
      renderCouponPane();
      toast('合成成功：获得 ' + r.gained + ' 张高阶券', 'ok');
    });
  }

  var synthAllBtn = $('btn-cp-synth-all');
  if(synthAllBtn){
    synthAllBtn.addEventListener('click', function(){
      if(synthAllBtn.disabled || !HOST_OK || !ZB || !ZB.coupons || typeof ZB.coupons.synthAll !== 'function') return;
      var r = ZB.coupons.synthAll();
      if(!r || !r.ok){ toast((r && r.msg) || '暂无可合成折扣券', 'err'); return; }
      _cpLogs.unshift({
        kind: 'synth',
        ts: _cpTimeStr(),
        title: '一键级联合成',
        steps: r.steps,
        totalGained: r.totalGained
      });
      if(_cpLogs.length > 20) _cpLogs.length = 20;
      renderCouponPane();
      toast('一键合成完成：共升级 +' + r.totalGained + ' 张', 'ok');
    });
  }

  // 自动预选策略控件绑定
  function pushAutoRule(){
    if(!HOST_OK || !ZB || !ZB.coupons || typeof ZB.coupons.setAutoRule !== 'function') return;
    var patch = {
      enabled: !!($('cp-auto-en') && $('cp-auto-en').checked),
      threshold: Number($('cp-auto-th') ? $('cp-auto-th').value : 10000) || 10000,
      highPref: $('cp-auto-hi') ? $('cp-auto-hi').value : 'best',
      lowPref: $('cp-auto-lo') ? $('cp-auto-lo').value : 'low'
    };
    ZB.coupons.setAutoRule(patch);
    _cpAutoDismissed = {};
    renderCouponPane();
    toast(patch.enabled ? '自动预选策略已更新' : '已关闭自动预选', 'ok');
  }
  ['cp-auto-en', 'cp-auto-th', 'cp-auto-hi', 'cp-auto-lo'].forEach(function(id){
    var el = $(id);
    if(el) el.addEventListener('change', pushAutoRule);
  });

  // 盖亚充能输入框：输入金额时按自动预选策略挂券
  var gaIn = $('ga-cr');
  if(gaIn){
    gaIn.addEventListener('input', function(){
      if(!HOST_OK || !ZB || !ZB.coupons || typeof ZB.coupons.pickAuto !== 'function') return;
      if(cpArmed.gaia || _cpAutoDismissed['ga-cp-slot']) return;
      var n = Math.max(0, Math.floor(Number(gaIn.value) || 0));
      if(!(n > 0)) return;
      var autoRate = ZB.coupons.pickAuto(n * 100, 'gaia');
      if(autoRate > 0){
        var slot = $('ga-cp-slot');
        if(slot && typeof slot._cpOnPick === 'function'){
          _cpAutoRunning = true;
          try{ slot._cpOnPick(autoRate, false); }finally{ _cpAutoRunning = false; }
        }
      }
    });
  }
})();
