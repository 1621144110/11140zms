/* ========================================================
   外观（user 装扮）· Editorial Gallery Drawer 交互控制器
   --------------------------------------------------------
   - 仿照 editorial-gallery-drawer：横向弹簧画廊 + 底部可拖/可点抽屉，
     抽屉展开时上方画廊同步缩小退后并弹出详情与折扣券选择；
   - 按需运行 rAF（仅拖拽与弹簧归位期间活跃，静止后 0 CPU 占用）；
   - 解锁（CR + 折扣券 / 测试模式）与穿戴（单选互斥）分离，
     穿戴变化即时同步右侧 #aug-face-box 人设图。
   ======================================================== */
var _ofState = {
  items: [],
  page: 0,
  pageTarget: 0,
  pageVel: 0,
  drawer: 0,
  drawerTarget: 0,
  drawerVel: 0,
  dragP: false,
  dragD: false,
  raf: 0,
  lastTs: 0,
  gesture: null,
  bound: false,
  curIdx: 0,
  lastKey: '',
  lastCount: 0,
};

function outfitSafe(){
  try{
    if(ZB && ZB.outfit && typeof ZB.outfit.state === 'function'){
      var s = ZB.outfit.state();
      if(s) return s;
    }
  }catch(e){ swallow('noisy', '读取外观状态', e); }
  return {
    loaded:false, books:[], total:0, unlockedCount:0,
    equippedId:'', equippedItem:null, testMode:false, wbAuto:true, money:0, items:[]
  };
}

function _ofClamp01(x){ return x < 0 ? 0 : (x > 1 ? 1 : x); }
function _ofEaseOut(x){ var t = _ofClamp01(x); return 1 - Math.pow(1 - t, 3); }
function _ofPad2(n){ return n < 10 ? ('0' + n) : String(n); }

function _ofMetrics(){
  var stage = $('of-stage');
  var h = stage ? (stage.clientHeight || 612) : 612;
  var w = stage ? (stage.clientWidth || 560) : 560;
  var narrow = w <= 600;
  var peek = 54;
  var full = Math.min(h - 124, narrow ? 404 : 426);
  var travel = Math.max(120, full - peek);
  var sp = narrow ? 216 : 250;
  return { w: w, h: h, peek: peek, full: full, travel: travel, sp: sp, gs: 0.36 };
}

function _ofCircDist(i, page, n){
  if(n <= 1) return 0;
  var x = i - page;
  return x - n * Math.floor((x + n / 2) / n);
}

function _ofNearestIdx(){
  var n = _ofState.items.length;
  if(!n) return 0;
  var idx = Math.round(_ofState.page) % n;
  return idx < 0 ? idx + n : idx;
}

function _ofSyncDrawerContent(idx, animatePriceFrom){
  var s = outfitSafe();
  var items = s.items || [];
  var it = items[idx] || null;
  if(!it) return;
  _ofState.curIdx = idx;

  var numTxt = _ofPad2(idx + 1) + ' / ' + _ofPad2(items.length);
  var peekTitle = $('of-peek-title');
  var peekIdx = $('of-peek-idx');
  var peekPrice = $('of-peek-price');
  var titleEl = $('of-title');
  var catEl = $('of-cat');
  var descEl = $('of-desc');
  var cpWrap = $('of-cp-wrap');
  var cpSlot = $('of-cp-slot');
  var cpTip = $('of-cp-tip');
  var cta = $('of-cta');
  var moneyEl = $('of-money');

  if(peekIdx) peekIdx.textContent = '· ' + numTxt;
  if(titleEl) titleEl.textContent = it.name || '';
  if(catEl) catEl.textContent = it.cat || (it.equipped ? '当前穿戴' : (it.unlocked ? '已解锁' : '待解锁'));
  if(descEl) descEl.textContent = it.desc || '暂无装扮介绍。';
  if(moneyEl) moneyEl.textContent = fmt(s.money || 0) + ' CR';

  var rawPrice = Math.max(0, Number(it.price) || 0);
  var needPay = !it.unlocked && rawPrice > 0 && !s.testMode;

  // 校验已挂折扣券是否仍然有效
  var armed = (typeof cpArmed === 'object' && cpArmed.outfit) ? Number(cpArmed.outfit) : 0;
  var cpSt = typeof couponSafe === 'function' ? couponSafe() : null;
  if(armed && (!cpSt || !(cpSt.counts && cpSt.counts[armed] > 0))){
    armed = 0;
    if(typeof cpArmed === 'object') cpArmed.outfit = 0;
  }

  var finalPrice = rawPrice;
  var saved = 0;
  if(needPay && armed && ZB && ZB.coupons && typeof ZB.coupons.calc === 'function'){
    var calc = ZB.coupons.calc(rawPrice, armed);
    if(calc){ finalPrice = calc.final; saved = calc.saved; }
  }

  if(peekTitle){
    peekTitle.textContent = it.equipped ? 'WEARING' : (it.unlocked ? 'WARDROBE' : 'UNLOCK');
  }
  if(peekPrice){
    if(it.equipped){
      peekPrice.textContent = '穿戴中';
      peekPrice.className = 'of-peek-price own';
    }else if(it.unlocked){
      peekPrice.textContent = '已解锁';
      peekPrice.className = 'of-peek-price own';
    }else if(s.testMode){
      peekPrice.textContent = '测试免费';
      peekPrice.className = 'of-peek-price own';
    }else{
      peekPrice.textContent = fmt(finalPrice) + ' CR';
      peekPrice.className = 'of-peek-price';
    }
  }

  // 折扣券条：仅未解锁且需付费时显示
  if(cpWrap && cpSlot){
    if(needPay && cpSt && cpSt.total > 0 && typeof renderCouponStrip === 'function'){
      cpWrap.style.display = '';
      if(cpTip){
        if(armed && saved > 0){
          var m = typeof couponMetaByRate === 'function' ? couponMetaByRate(armed) : null;
          cpTip.textContent = (m ? m.label : '') + ' · 省 ' + fmt(saved) + ' CR';
        }else{
          cpTip.textContent = '可用 ' + String(cpSt.total) + ' 张';
        }
      }
      cpSlot.setAttribute('data-of-price', String(rawPrice));
      renderCouponStrip(cpSlot, {
        armed: armed,
        targetEl: function(){ return $('of-cta'); },
        onPick: function(rate, withAnim){
          var prevVal = finalPrice;
          if(typeof cpArmed === 'object') cpArmed.outfit = rate || 0;
          _ofSyncDrawerContent(_ofState.curIdx, withAnim ? prevVal : null);
        }
      });
    }else{
      cpWrap.style.display = 'none';
      cpSlot.innerHTML = '';
    }
  }

  // 主操作按钮
  if(cta){
    cta.disabled = false;
    cta.setAttribute('data-of-id', it.id);
    if(it.equipped){
      cta.className = 'of-cta is-worn';
      cta.setAttribute('data-of-act', 'unequip');
      cta.innerHTML = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2.5 8.5L6.2 12L13.5 4.2"/></svg><span>已穿戴</span><span class="of-cta-sep"></span><span>点击卸下</span>';
    }else if(it.unlocked){
      cta.className = 'of-cta is-equip';
      cta.setAttribute('data-of-act', 'equip');
      cta.innerHTML = '<span>穿戴此装扮</span>';
    }else if(s.testMode || rawPrice <= 0){
      cta.className = 'of-cta';
      cta.setAttribute('data-of-act', 'unlock');
      cta.innerHTML = '<span>' + (s.testMode ? '免费解锁并穿戴（测试模式）' : '免费领取并穿戴') + '</span>';
    }else{
      var afford = (s.money || 0) >= finalPrice;
      cta.className = 'of-cta';
      cta.setAttribute('data-of-act', 'unlock');
      cta.disabled = !afford;
      cta.innerHTML = '<span>' + (afford ? '解锁并穿戴' : '余额不足') + '</span>'
        + '<span class="of-cta-sep"></span>'
        + (saved > 0 ? '<span class="of-cta-raw">' + fmt(rawPrice) + '</span>' : '')
        + '<span class="of-cta-num" id="of-cta-num">' + fmt(finalPrice) + ' CR</span>';
      if(animatePriceFrom != null && typeof couponRollPrice === 'function'){
        couponRollPrice($('of-cta-num'), animatePriceFrom, finalPrice, ' CR');
      }
    }
  }
}

function _ofRenderFrame(){
  var stage = $('of-stage');
  if(!stage || !_ofState.items.length) return;
  var M = _ofMetrics();
  var dr = _ofState.drawer;
  var dC = _ofClamp01(dr);
  var top = M.h - M.peek - dr * M.travel;
  var gs = 1 - M.gs * dC;

  var gal = $('of-gal');
  if(gal){
    gal.style.transform = 'translate3d(0,' + (-6 * dC).toFixed(2) + 'px,0) scale(' + gs.toFixed(4) + ')';
  }

  var cards = stage.querySelectorAll('.of-card');
  var bgnums = stage.querySelectorAll('.of-bgnum');
  var cis = stage.querySelectorAll('.of-ci');
  var dots = stage.querySelectorAll('#of-dots u');
  var n = _ofState.items.length;

  for(var i = 0; i < n; i++){
    var d = _ofCircDist(i, _ofState.page, n);
    var ad = Math.abs(d);
    var f = Math.max(0, 1 - ad);
    var o = _ofClamp01(1 - ad * 2.1);

    if(cards[i]){
      var visible = ad < 2.6;
      cards[i].style.display = visible ? '' : 'none';
      if(visible){
        var sc = 1 - 0.08 * Math.min(1, ad);
        cards[i].style.transform = 'translate3d(' + (d * M.sp).toFixed(2) + 'px,0,0) scale(' + sc.toFixed(4) + ')';
        cards[i].style.zIndex = String(Math.round(f * 100));
        cards[i].style.opacity = String(_ofClamp01(1.15 - ad * 0.45).toFixed(3));
        var glow = cards[i].querySelector('.of-glow');
        if(glow) glow.style.opacity = String((0.46 * f + 0.08).toFixed(3));
        var big = cards[i].querySelector('.of-big');
        if(big) big.style.transform = 'translate3d(' + (d * 20).toFixed(2) + 'px,0,0)';
        var badge = cards[i].querySelector('.of-badge');
        if(badge){
          badge.style.transform = 'scale(' + (0.55 + 0.45 * _ofEaseOut(f * 1.4)).toFixed(3) + ')';
          badge.style.opacity = String(_ofClamp01(f * 2.2).toFixed(3));
          var svg = badge.querySelector('svg');
          if(svg && badge.getAttribute('data-rot') === '1'){
            svg.style.transform = 'rotate(' + (135 * dC * f).toFixed(1) + 'deg)';
          }
        }
      }
    }

    if(bgnums[i]){
      var bo = 0.055 * f * (1 - dC);
      bgnums[i].style.opacity = bo > 0.002 ? bo.toFixed(4) : '0';
      if(bo > 0.002){
        bgnums[i].style.transform = 'translate3d(calc(-50% + ' + (d * M.w * 0.42).toFixed(1) + 'px), -50%, 0)';
      }
    }

    if(cis[i]){
      cis[i].style.opacity = o.toFixed(3);
      cis[i].style.transform = 'translate3d(' + (d * 48).toFixed(1) + 'px,0,0)';
    }

    if(dots[i]){
      dots[i].style.width = (7 + 19 * f).toFixed(1) + 'px';
      dots[i].style.opacity = (0.2 + 0.8 * f).toFixed(3);
    }
  }

  var cap = $('of-cap');
  if(cap){
    cap.style.transform = 'translate3d(0,' + (20 * dC).toFixed(2) + 'px,0)';
    cap.style.opacity = _ofClamp01(1 - dC * 1.7).toFixed(3);
  }

  var scrim = $('of-scrim');
  if(scrim){
    scrim.style.opacity = (0.58 * dC).toFixed(3);
    scrim.style.pointerEvents = dC > 0.08 ? 'auto' : 'none';
  }

  var sheet = $('of-sheet');
  if(sheet){
    sheet.style.transform = 'translate3d(0,' + top.toFixed(2) + 'px,0)';
    sheet.style.boxShadow = '0 -8px 28px rgba(0,0,0,' + (0.14 + 0.28 * dC).toFixed(3) + ')';
  }

  var hd = $('of-hd');
  if(hd) hd.style.width = (32 + 10 * dC).toFixed(1) + 'px';

  var chev = $('of-chev');
  if(chev) chev.style.transform = 'rotate(' + (180 * dC).toFixed(1) + 'deg)';

  var rises = stage.querySelectorAll('.of-rise');
  for(var r = 0; r < rises.length; r++){
    var p = _ofEaseOut((dr - 0.1 - r * 0.07) / 0.52);
    rises[r].style.opacity = p.toFixed(3);
    rises[r].style.transform = 'translate3d(0,' + (18 * (1 - p)).toFixed(2) + 'px,0)';
  }

  var prevBtn = $('of-prev');
  var nextBtn = $('of-next');
  var near = _ofNearestIdx();
  if(prevBtn){
    var showP = n > 1 && dC < 0.35;
    prevBtn.style.opacity = showP ? '1' : '0';
    prevBtn.style.pointerEvents = showP ? 'auto' : 'none';
  }
  if(nextBtn){
    var showN = n > 1 && dC < 0.35;
    nextBtn.style.opacity = showN ? '1' : '0';
    nextBtn.style.pointerEvents = showN ? 'auto' : 'none';
  }

  if(near !== _ofState.curIdx){
    _ofSyncDrawerContent(near, null);
  }
}

function _ofTick(now){
  var dt = _ofState.lastTs ? Math.min(0.05, Math.max(0.001, (now - _ofState.lastTs) / 1000)) : 1 / 60;
  _ofState.lastTs = now;

  var reduced = false;
  try{ reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches; }catch(e){}

  if(!_ofState.dragP){
    if(reduced){
      _ofState.page = _ofState.pageTarget;
      _ofState.pageVel = 0;
    }else{
      _ofState.pageVel += (-180 * (_ofState.page - _ofState.pageTarget) - 23 * _ofState.pageVel) * dt;
      _ofState.page += _ofState.pageVel * dt;
    }
  }
  if(!_ofState.dragD){
    if(reduced){
      _ofState.drawer = _ofState.drawerTarget;
      _ofState.drawerVel = 0;
    }else{
      _ofState.drawerVel += (-220 * (_ofState.drawer - _ofState.drawerTarget) - 22 * _ofState.drawerVel) * dt;
      _ofState.drawer += _ofState.drawerVel * dt;
    }
  }

  _ofRenderFrame();

  var moving = _ofState.dragP || _ofState.dragD
    || Math.abs(_ofState.page - _ofState.pageTarget) > 0.001
    || Math.abs(_ofState.pageVel) > 0.005
    || Math.abs(_ofState.drawer - _ofState.drawerTarget) > 0.001
    || Math.abs(_ofState.drawerVel) > 0.005;

  if(moving){
    _ofState.raf = requestAnimationFrame(_ofTick);
  }else{
    _ofState.page = _ofState.pageTarget;
    _ofState.pageVel = 0;
    _ofState.drawer = _ofState.drawerTarget;
    _ofState.drawerVel = 0;
    _ofState.raf = 0;
    _ofState.lastTs = 0;
    _ofRenderFrame();
  }
}

function _ofKick(){
  if(!_ofState.raf){
    _ofState.lastTs = 0;
    _ofState.raf = requestAnimationFrame(_ofTick);
  }
}

function _ofGoPage(idx){
  var n = _ofState.items.length;
  if(!n) return;
  var next = n > 1 ? Math.round(idx) : 0;
  _ofState.pageTarget = next;
  var mod = next % n;
  if(mod < 0) mod += n;
  _ofSyncDrawerContent(mod, null);
  _ofKick();
}

function _ofSetDrawer(open){
  _ofState.drawerTarget = open ? 1 : 0;
  _ofKick();
}

function renderOutfit(){
  var stage = $('of-stage');
  var stat = $('of-stat');
  var wornPill = $('of-worn-pill');
  var unequipBtn = $('btn-of-unequip');
  if(!stage) return;

  var s = outfitSafe();
  var items = s.items || [];
  _ofState.items = items;

  if(stat){
    stat.textContent = s.loaded
      ? ('已解锁 ' + String(s.unlockedCount || 0) + ' / ' + String(s.total || 0))
      : '未载入';
  }
  if(wornPill){
    if(s.equippedItem){
      wornPill.style.display = '';
      wornPill.innerHTML = '<i aria-hidden="true"></i><span>' + esc(s.equippedItem.name) + '</span>';
    }else{
      wornPill.style.display = 'none';
      wornPill.innerHTML = '';
    }
  }
  if(unequipBtn){
    unequipBtn.style.display = s.equippedItem ? '' : 'none';
  }

  if(!s.loaded){
    stage.className = 'of-stage is-empty';
    stage.innerHTML = '<div class="of-empty"><b>尚未载入个人定制世界书</b>请在上方共用世界书读取口载入含「user装扮名称：」的全局世界书</div>';
    _ofState.lastKey = '';
    return;
  }
  if(!items.length){
    stage.className = 'of-stage is-empty';
    stage.innerHTML = '<div class="of-empty"><b>未识别到外观条目</b>世界书条目正文需包含「user装扮名称：」，可选「图例：」「解锁金额：」「装扮介绍：」</div>';
    _ofState.lastKey = '';
    return;
  }

  stage.className = 'of-stage';

  // 仅初次载入或条目数量变化时定位到当前穿戴的装扮；循环翻页后解锁/穿戴保持当前页位
  if(_ofState.lastKey === '' || _ofState.lastCount !== items.length){
    var eqIdx = 0;
    for(var ei = 0; ei < items.length; ei++){
      if(items[ei].equipped){ eqIdx = ei; break; }
    }
    _ofState.page = eqIdx;
    _ofState.pageTarget = eqIdx;
    _ofState.curIdx = eqIdx;
    _ofState.lastCount = items.length;
  }

  var totalStr = _ofPad2(items.length);
  var bgnumsHtml = '';
  var cardsHtml = '';
  var capsHtml = '';
  var dotsHtml = '';

  for(var i = 0; i < items.length; i++){
    var it = items[i];
    var num = _ofPad2(i + 1);
    var tagCls = it.equipped ? 'of-tag worn' : (it.unlocked ? 'of-tag own' : 'of-tag');
    var tagTxt = it.equipped ? '穿戴中' : (it.unlocked ? '已解锁' : '未解锁');
    var badgeCls = it.equipped ? 'of-badge worn' : 'of-badge';
    var badgeSvg = it.equipped
      ? '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2.5 8.5L6.2 12L13.5 4.2"/></svg>'
      : '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3.5 8h9M8 3.5v9"/></svg>';
    var imgHtml = it.img
      ? '<img class="of-img" src="' + esc(it.img) + '" alt="' + esc(it.name) + '" loading="lazy" referrerpolicy="no-referrer">'
      : '<div class="of-img-ph">NO IMAGE</div>';
    var priceTxt = it.equipped ? '穿戴中' : (it.unlocked ? '已解锁' : (s.testMode ? '测试免费' : (it.price > 0 ? (fmt(it.price) + ' CR') : '免费')));

    bgnumsHtml += '<div class="of-bgnum" aria-hidden="true">' + num + '</div>';
    cardsHtml += '<div class="of-card" data-of-idx="' + i + '">'
      + '<div class="of-glow"></div>'
      + '<div class="of-in">'
      +   imgHtml
      +   '<div class="of-vignette"></div>'
      +   '<div class="of-tl"><span>' + num + ' / ' + totalStr + '</span><span class="' + tagCls + '">' + tagTxt + '</span></div>'
      +   '<div class="of-big">' + num + '</div>'
      + '</div>'
      + '<div class="' + badgeCls + '" data-rot="' + (it.equipped ? '0' : '1') + '">' + badgeSvg + '</div>'
      + '</div>';
    capsHtml += '<div class="of-ci">'
      + '<div class="of-ci-l">'
      +   '<span class="of-ci-eyebrow">LOOK ' + num + (it.cat ? (' · ' + esc(it.cat)) : '') + '</span>'
      +   '<span class="of-ci-name">' + esc(it.name) + '</span>'
      + '</div>'
      + '<span class="of-ci-price' + (it.unlocked ? ' own' : '') + '">' + esc(priceTxt) + '</span>'
      + '</div>';
    dotsHtml += '<u></u>';
  }

  stage.innerHTML = '<div class="of-amb"></div>'
    + bgnumsHtml
    + '<div class="of-gal" id="of-gal">' + cardsHtml + '</div>'
    + '<button type="button" class="of-nav prev" id="of-prev" aria-label="上一套"><svg viewBox="0 0 16 16"><path d="M10 3.5L5.5 8L10 12.5"/></svg></button>'
    + '<button type="button" class="of-nav next" id="of-next" aria-label="下一套"><svg viewBox="0 0 16 16"><path d="M6 3.5L10.5 8L6 12.5"/></svg></button>'
    + '<div class="of-cap" id="of-cap">'
    +   '<div class="of-cap-inner">' + capsHtml + '</div>'
    +   '<div class="of-pg"><div class="of-dots" id="of-dots">' + dotsHtml + '</div><span class="of-swipe-hint">SWIPE / CLICK</span></div>'
    + '</div>'
    + '<div class="of-scrim" id="of-scrim"></div>'
    + '<div class="of-sheet" id="of-sheet">'
    +   '<div class="of-hd-wrap" id="of-hd-wrap">'
    +     '<div class="of-hd" id="of-hd"></div>'
    +     '<div class="of-peek">'
    +       '<div class="of-peek-l"><b id="of-peek-title">UNLOCK</b><span id="of-peek-idx"></span></div>'
    +       '<div class="of-peek-r"><span class="of-peek-price" id="of-peek-price"></span><svg class="of-chev" id="of-chev" viewBox="0 0 12 7"><path d="M1 6L6 1L11 6"/></svg></div>'
    +     '</div>'
    +   '</div>'
    +   '<div class="of-body">'
    +     '<div class="of-rise of-title-row"><h4 class="of-title" id="of-title"></h4><span class="of-cat" id="of-cat"></span></div>'
    +     '<div class="of-rise of-desc" id="of-desc"></div>'
    +     '<div class="of-rise of-cp-wrap" id="of-cp-wrap" style="display:none">'
    +       '<div class="of-cp-head"><span>DISCOUNT COUPON</span><b id="of-cp-tip"></b></div>'
    +       '<div id="of-cp-slot"></div>'
    +     '</div>'
    +     '<div class="of-rise"><button type="button" class="of-cta" id="of-cta"></button></div>'
    +     '<div class="of-rise of-ft"><span>当前余额 <b id="of-money">--</b></span><span>单选互斥 · 蓝灯常量同步</span></div>'
    +   '</div>'
    + '</div>';

  _ofState.lastKey = items.map(function(x){ return x.id + (x.unlocked ? '1' : '0') + (x.equipped ? 'e' : ''); }).join(',');
  _ofSyncDrawerContent(_ofNearestIdx(), null);
  _ofRenderFrame();
}

function _ofHandleAction(act, id){
  if(!ZB || !ZB.outfit) return;
  if(act === 'unlock'){
    var useRate = (typeof cpArmed === 'object' && cpArmed.outfit) ? Number(cpArmed.outfit) : 0;
    var r = ZB.outfit.unlock(id, { couponRate: useRate, autoEquip: true });
    if(!r || !r.ok){
      toast((r && r.msg) || '解锁失败', 'err');
      return;
    }
    if(useRate && !r.testMode && typeof cpArmed === 'object'){
      cpArmed.outfit = 0;
      if(typeof syncCouponBadge === 'function') syncCouponBadge();
    }
    if(typeof refreshCash === 'function') refreshCash();
    renderOutfit();
    if(typeof renderAugFace === 'function') renderAugFace();
    toast(r.testMode
      ? ('测试模式免费解锁并穿戴「' + r.item.name + '」')
      : (r.saved > 0
        ? ('已解锁并穿戴「' + r.item.name + '」· 实付 ' + fmt(r.price) + ' CR（省 ' + fmt(r.saved) + ' CR）')
        : ('已解锁并穿戴「' + r.item.name + '」· 花费 ' + fmt(r.price) + ' CR')), 'ok');
    return;
  }
  if(act === 'equip'){
    var re = ZB.outfit.equip(id);
    if(!re || !re.ok){ toast((re && re.msg) || '穿戴失败', 'err'); return; }
    renderOutfit();
    if(typeof renderAugFace === 'function') renderAugFace();
    toast('已穿戴「' + (re.item ? re.item.name : '') + '」', 'ok');
    return;
  }
  if(act === 'unequip'){
    ZB.outfit.unequip();
    renderOutfit();
    if(typeof renderAugFace === 'function') renderAugFace();
    toast('已卸下外观，恢复默认形象', 'ok');
  }
}

async function outfitEnsure(manual){
  if(!ZB || !ZB.outfit || !ZB.outfit.ensure) return;
  var r = null;
  try{ r = await ZB.outfit.ensure({ force: !!manual }); }
  catch(e){ r = { ok:false, msg:String(e && e.message ? e.message : e) }; }
  cwbRefreshViews();
  if(!r || !r.ok){
    if(manual) toast((r && r.msg) || '读取失败', 'err');
    return;
  }
  if(manual) toast('已载入外观 ' + String((r.db && r.db.total) || 0) + ' 套', 'ok');
}

function bindOutfit(){
  if(_ofState.bound) return;
  _ofState.bound = true;

  var stage = $('of-stage');
  if(stage){
    stage.addEventListener('click', function(ev){
      var prev = ev.target && ev.target.closest ? ev.target.closest('#of-prev') : null;
      if(prev){ ev.stopPropagation(); _ofGoPage(_ofState.pageTarget - 1); return; }
      var next = ev.target && ev.target.closest ? ev.target.closest('#of-next') : null;
      if(next){ ev.stopPropagation(); _ofGoPage(_ofState.pageTarget + 1); return; }
      var cta = ev.target && ev.target.closest ? ev.target.closest('#of-cta') : null;
      if(cta && !cta.disabled){
        ev.stopPropagation();
        _ofHandleAction(cta.getAttribute('data-of-act'), cta.getAttribute('data-of-id'));
        return;
      }
      var scrim = ev.target && ev.target.closest ? ev.target.closest('#of-scrim') : null;
      if(scrim){ _ofSetDrawer(false); return; }
    });

    stage.addEventListener('pointerdown', function(ev){
      if(!_ofState.items.length || _ofState.gesture) return;
      if(ev.button && ev.button !== 0) return;
      if(ev.target && ev.target.closest && ev.target.closest('#of-prev, #of-next, #of-cta, #of-cp-slot, #of-desc')){
        return;
      }
      var r = stage.getBoundingClientRect();
      var x = ev.clientX - r.left;
      var y = ev.clientY - r.top;
      var M = _ofMetrics();
      var sheetTop = M.h - M.peek - _ofState.drawer * M.travel;
      _ofState.gesture = {
        id: ev.pointerId,
        x0: x, y0: y, x: x, y: y,
        vx: 0, vy: 0,
        tm: performance.now(),
        mode: null,
        zone: y >= sheetTop ? 'sheet' : 'gal',
        sp: _ofState.page,
        sd: _ofState.drawer,
      };
      stage.classList.add('dragging');
      try{ stage.setPointerCapture(ev.pointerId); }catch(e){}
    });

    stage.addEventListener('pointermove', function(ev){
      var g = _ofState.gesture;
      if(!g || ev.pointerId !== g.id) return;
      var r = stage.getBoundingClientRect();
      var x = ev.clientX - r.left;
      var y = ev.clientY - r.top;
      var now = performance.now();
      var dt = Math.max(1, now - g.tm) / 1000;
      g.vx = g.vx * 0.4 + ((x - g.x) / dt) * 0.6;
      g.vy = g.vy * 0.4 + ((y - g.y) / dt) * 0.6;
      g.x = x; g.y = y; g.tm = now;

      var dx = x - g.x0;
      var dy = y - g.y0;
      var M = _ofMetrics();
      if(!g.mode && dx * dx + dy * dy > 36){
        g.mode = (g.zone === 'sheet' || Math.abs(dy) > Math.abs(dx)) ? 'drawer' : 'page';
        g.x0 = x; g.y0 = y; dx = 0; dy = 0;
        g.sp = _ofState.page;
        g.sd = _ofState.drawer;
        if(g.mode === 'page'){ _ofState.dragP = true; _ofState.pageVel = 0; }
        else { _ofState.dragD = true; _ofState.drawerVel = 0; }
      }
      if(g.mode === 'page'){
        var pitch = M.sp * (1 - M.gs * _ofClamp01(_ofState.drawer));
        var raw = g.sp - dx / pitch;
        if(_ofState.items.length <= 1) raw = raw * 0.22;
        _ofState.page = raw;
        _ofKick();
      }else if(g.mode === 'drawer'){
        var v = g.sd - dy / M.travel;
        if(v > 1) v = 1 + (v - 1) * 0.22;
        if(v < 0) v *= 0.22;
        _ofState.drawer = v;
        _ofKick();
      }
    });

    var endDrag = function(ev){
      var g = _ofState.gesture;
      if(!g || ev.pointerId !== g.id) return;
      _ofState.gesture = null;
      stage.classList.remove('dragging');
      try{ stage.releasePointerCapture(ev.pointerId); }catch(e){}

      if(performance.now() - g.tm > 90){ g.vx = 0; g.vy = 0; }
      var M = _ofMetrics();

      if(g.mode === 'page'){
        var pitch = M.sp * (1 - M.gs * _ofClamp01(_ofState.drawer));
        var pr = g.sp - ((g.x - g.x0) + g.vx * 0.2) / pitch;
        var o = Math.round(g.sp);
        var nLen = _ofState.items.length;
        var tgt = nLen > 1 ? Math.min(o + 1, Math.max(o - 1, Math.round(pr))) : 0;
        _ofState.pageTarget = tgt;
        _ofState.pageVel = (-g.vx / pitch) * 0.55;
        _ofState.dragP = false;
        var modIdx = nLen ? (((tgt % nLen) + nLen) % nLen) : 0;
        _ofSyncDrawerContent(modIdx, null);
        _ofKick();
      }else if(g.mode === 'drawer'){
        var pd = g.sd - ((g.y - g.y0) + g.vy * 0.2) / M.travel;
        _ofState.drawerTarget = pd > 0.45 ? 1 : 0;
        _ofState.drawerVel = (-g.vy / M.travel) * 0.55;
        _ofState.dragD = false;
        _ofKick();
      }else if(ev.type === 'pointerup'){
        var sheetTop = M.h - M.peek - _ofState.drawer * M.travel;
        var open = _ofState.drawerTarget > 0.5;
        if(g.y >= sheetTop){
          if(!open || (g.y - sheetTop) < 52){
            _ofSetDrawer(!open);
          }
        }else if(open){
          _ofSetDrawer(false);
        }else{
          var rel = (g.x - M.w / 2) / M.sp;
          if(Math.abs(rel) > 0.52){
            _ofGoPage(_ofState.pageTarget + (rel > 0 ? 1 : -1));
          }else{
            _ofSetDrawer(true);
          }
        }
      }
    };

    stage.addEventListener('pointerup', endDrag);
    stage.addEventListener('pointercancel', endDrag);

    // 桌面滚轮在画廊收起态支持顺滑翻页
    var wheelLock = 0;
    stage.addEventListener('wheel', function(ev){
      if(!_ofState.items.length || _ofState.drawerTarget > 0.5) return;
      var delta = Math.abs(ev.deltaX) > Math.abs(ev.deltaY) ? ev.deltaX : ev.deltaY;
      if(Math.abs(delta) < 12) return;
      ev.preventDefault();
      var now = performance.now();
      if(now - wheelLock < 220) return;
      wheelLock = now;
      _ofGoPage(_ofState.pageTarget + (delta > 0 ? 1 : -1));
    }, { passive: false });
  }

  if($('btn-of-reload')){
    $('btn-of-reload').addEventListener('click', function(){ outfitEnsure(true); });
  }
  if($('btn-of-unequip')){
    $('btn-of-unequip').addEventListener('click', function(){ _ofHandleAction('unequip', ''); });
  }

  window.addEventListener('resize', function(){
    if($('aug-mod-outfit') && $('aug-mod-outfit').style.display !== 'none' && _ofState.items.length){
      _ofRenderFrame();
    }
  });
}

/* ── 自挂载：将【外观】接入【玩法】右侧占位格、挂接模块切换/人设图/折扣券/共用世界书 ── */
(function initOutfitModule(){
  function mountDom(){
    var playBtn = document.querySelector('#aug-mod button[data-augmod="play"]');
    if(playBtn && !document.querySelector('#aug-mod button[data-augmod="outfit"]')){
      var slot = playBtn.nextElementSibling;
      if(slot && slot.classList && slot.classList.contains('aug-mod-ph')){
        slot.classList.remove('aug-mod-ph');
        slot.removeAttribute('disabled');
        slot.removeAttribute('aria-disabled');
        slot.setAttribute('data-augmod', 'outfit');
        slot.textContent = '外观';
      }else{
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.setAttribute('data-augmod', 'outfit');
        btn.textContent = '外观';
        playBtn.parentNode.insertBefore(btn, playBtn.nextSibling);
      }
    }
    var playPane = $('aug-mod-play');
    if(playPane && !$('aug-mod-outfit')){
      var pane = document.createElement('div');
      pane.id = 'aug-mod-outfit';
      pane.style.display = 'none';
      pane.innerHTML = '<div class="of-bar">'
        + '<div class="of-bar-l">'
        +   '<span class="of-stat" id="of-stat">未载入</span>'
        +   '<span class="of-worn-pill" id="of-worn-pill" style="display:none"></span>'
        + '</div>'
        + '<div class="of-bar-r">'
        +   '<button class="btn" id="btn-of-unequip" type="button" style="display:none">卸下外观</button>'
        +   '<button class="btn" id="btn-of-reload" type="button">重读</button>'
        + '</div>'
        + '</div>'
        + '<div class="of-stage is-empty" id="of-stage"></div>';
      playPane.parentNode.insertBefore(pane, playPane.nextSibling);
    }
  }

  mountDom();

  if(typeof cpArmed === 'object' && cpArmed && cpArmed.outfit == null){
    cpArmed.outfit = 0;
  }
  if(typeof _cpSlotContext === 'function'){
    var _origCpSlotContext = _cpSlotContext;
    _cpSlotContext = function(slotId){
      if(slotId === 'of-cp-slot'){
        var el = $('of-cp-slot');
        return {
          price: Number(el ? el.getAttribute('data-of-price') : 0) || 0,
          scene: 'outfit',
          persist: false
        };
      }
      return _origCpSlotContext(slotId);
    };
  }

  if(typeof augModApply === 'function'){
    var _origAugModApply = augModApply;
    augModApply = function(which){
      if(which === 'outfit'){
        var bars = document.querySelectorAll('#aug-mod button');
        for(var i = 0; i < bars.length; i++){
          if(bars[i].getAttribute('data-augmod') === 'outfit') bars[i].classList.add('on');
          else bars[i].classList.remove('on');
        }
        ['cyber','m2','m3','pillar','m4','m5','play'].forEach(function(k){
          var el = $('aug-mod-' + k);
          if(el) el.style.display = 'none';
        });
        var ofEl = $('aug-mod-outfit');
        if(ofEl) ofEl.style.display = '';
        return;
      }
      var ofEl2 = $('aug-mod-outfit');
      if(ofEl2) ofEl2.style.display = 'none';
      return _origAugModApply(which);
    };
  }

  if(typeof augModSet === 'function'){
    var _origAugModSet = augModSet;
    augModSet = function(which){
      if(which === 'outfit'){
        state.augMod = 'outfit';
        uiSave();
        augModApply('outfit');
        try{ renderOutfit(); }catch(e){ swallow('noisy', '刷新界面', e); }
        outfitEnsure(false);
        return;
      }
      return _origAugModSet(which);
    };
  }

  if(typeof renderAugFace === 'function'){
    var _origRenderAugFace = renderAugFace;
    renderAugFace = function(){
      _origRenderAugFace();
      var box = $('aug-face-box'), img = $('aug-face-img'), nm = $('aug-face-name'), why = $('aug-face-why');
      if(!box || !img) return;
      var eq = null;
      try{
        var os = outfitSafe();
        if(os && os.equippedItem) eq = os.equippedItem;
      }catch(e){ eq = null; }
      if(eq && eq.img){
        img.referrerPolicy = 'no-referrer';
        if(img.getAttribute('data-src') !== eq.img){
          img.setAttribute('data-src', eq.img);
          img.src = eq.img;
        }
        box.className = 'fbox has';
        if(nm && (!nm.textContent || nm.textContent === '未选中 persona')) nm.textContent = eq.name;
        if(why) why.textContent = '外观 · ' + eq.name;
      }else if(eq){
        if(why) why.textContent = '外观 · ' + eq.name;
      }
    };
  }

  if(typeof cwbDbRefresh === 'function'){
    var _origCwbDbRefresh = cwbDbRefresh;
    cwbDbRefresh = function(notice){
      _origCwbDbRefresh(notice);
      try{
        var info = cwbSafe();
        var stEl = $('cwb-state');
        if(info && info.loaded && stEl && stEl.textContent && stEl.textContent.indexOf(' / 外观 ') < 0){
          stEl.textContent += ' / 外观 ' + String((info.outfit && info.outfit.total) || 0);
        }
      }catch(e){}
    };
  }

  if(typeof cwbRefreshViews === 'function'){
    var _origCwbRefreshViews = cwbRefreshViews;
    cwbRefreshViews = function(){
      _origCwbRefreshViews();
      try{ renderOutfit(); }catch(e){ swallow('noisy', '刷新界面', e); }
      try{ renderAugFace(); }catch(e){ swallow('noisy', '刷新界面', e); }
    };
  }

  bindOutfit();

  if($('gaia-test-mode')){
    $('gaia-test-mode').addEventListener('change', function(){
      setTimeout(function(){
        try{ renderOutfit(); }catch(e){}
      }, 0);
    });
  }

  if(typeof state === 'object' && state && state.augMod === 'outfit'){
    augModApply('outfit');
    try{ renderOutfit(); }catch(e){}
    outfitEnsure(false);
  }
  try{ renderAugFace(); }catch(e){}
})();
