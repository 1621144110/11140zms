/* ========================================================
   折扣券系统 UI + Canvas 粒子流动画（参考视频交互）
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

function couponSafe(){
  try{
    if(ZB && ZB.coupons && typeof ZB.coupons.state === 'function') return ZB.coupons.state();
  }catch(e){}
  return { total:0, list:[], counts:{}, halfReady:false, singleCost:100, tenCost:800, hundredCost:6000, armedCart:0, pulls:0, saved:0 };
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
  if(tier === 'mythic') return '#ffd97a';
  if(tier === 'epic')   return '#d8b4fe';
  if(tier === 'rare')   return '#93c5fd';
  if(tier === 'fine')   return '#6ee7b7';
  return '#e2e8f0';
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
  // 弧线控制点：略向中线偏转，复刻视频里的 S/弧形星尘流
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
    // easeInOutCubic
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
      if(typeof o.onPick === 'function') o.onPick(0, false);
      return;
    }
    var targetEl = typeof o.targetEl === 'function' ? o.targetEl() : o.targetEl;
    // 粒子化解体：仅当持有 1 张时整卡淡出，多张时直接飞出粒子并切为选中态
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
}

function renderCouponPullResult(r){
  var box = $('cp-result');
  if(!box) return;
  if(!r || !r.ok){ box.className = 'cp-result empty'; box.innerHTML = ''; return; }
  var st = couponSafe();
  var parts = [];
  for(var i = 0; i < st.list.length; i++){
    var m = st.list[i];
    var cnt = (r.hits && r.hits[m.rate]) || 0;
    if(!(cnt > 0)) continue;
    var isBonus = (m.rate === 40 && r.pityBonus > 0);
    parts.push('<span class="cp-res-chip cp-t-' + m.tier + (isBonus ? ' bonus' : '') + '">'
      + esc(m.label) + ' +' + cnt + (isBonus ? ' · 保底' : '') + '</span>');
  }
  if(r.miss > 0){
    parts.push('<span class="cp-res-chip miss">谢谢参与 ×' + r.miss + '</span>');
  }
  box.className = 'cp-result';
  box.innerHTML = parts.join('');
}

(function bindCouponPane(){
  var wrap = $('cp-draws');
  if(!wrap) return;
  wrap.addEventListener('click', function(ev){
    var btn = ev.target && ev.target.closest ? ev.target.closest('[data-cp-pull]') : null;
    if(!btn || !HOST_OK || !ZB || !ZB.coupons) return;
    var n = Number(btn.getAttribute('data-cp-pull')) || 1;
    var r = ZB.coupons.pull(n);
    if(!r || !r.ok){ toast((r && r.msg) || '抽奖失败', 'err'); return; }
    refreshCash();
    renderCouponPane();
    renderCouponPullResult(r);
  });
})();
