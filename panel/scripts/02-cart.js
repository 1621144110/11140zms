/* ========================================================
   5.9 购物车
   ======================================================== */

function cartSafe(){
  try{
    var r = ZB.cart.list();
    if(!r || !r.items) return { items:[], missing:[], total:0, count:0, money:0, enough:true, short:0, locked:false };
    return r;
  }catch(e){
    return { items:[], missing:[], total:0, count:0, money:0, enough:true, short:0, locked:false, err:e.message };
  }
}

function syncCartBadge(){
  var r = cartSafe();
  var el = $('cart-n');
  if(!el) return;
  el.textContent = r.count > 99 ? '99+' : String(r.count);
  el.className = 'tbadge' + (r.count ? ' has' : '');
}

/** 加车。列表卡片和详情弹层共用；成功后统一刷徽标 + 当前页。 */
function addToCart(name, n, opt){
  var o = opt || {};
  var r = ZB.cart.add(name, n || 1, o.refitPicks);
  if(!r.ok){ toast(r.msg || '加入待命序列失败', 'err'); return r; }
  toast('已加入待命序列：' + (n||1) + ' × ' + (r.name || name), 'ok');
  syncCartBadge();
  if(state.pane === 'p-cart') renderCart();
  try{ renderBrief(); }catch(e){ swallow('noisy', '刷新界面', e); }
  if(state.pane === 'p-stock') renderStock();
  if(o.bump) { try{ search(); }catch(e){ swallow('noisy', '刷新界面', e); } }
  return r;
}

/* 四格统计 + 一条状态提示。提示只说明「接下来会发生什么」，不拦操作：
   真正的门在 engine 的 cartGate（加车）和 cartCheckout（结算）里。 */
function renderCart(rollFrom){
  if(!HOST_OK) return;
  var r = cartSafe();
  var rawTotal = (r.rawTotal != null) ? r.rawTotal : r.total;
  var armed = (r.couponRate && rawTotal > 0) ? r.couponRate : 0;
  var payTotal = r.total;
  var saved = (r.saved != null) ? r.saved : Math.max(0, rawTotal - payTotal);

  $('c-cnt').textContent = fmt(r.count);
  var totEl = $('c-total');
  if(armed && saved > 0){
    totEl.innerHTML = (typeof couponMiniPillHtml === 'function' ? couponMiniPillHtml(armed) : '')
      + '<span id="c-tot-num">' + fmt(payTotal) + '</span>'
      + '<span class="cp-save-line">−' + fmt(saved) + ' CR</span>';
    if(typeof rollFrom === 'number' && typeof couponRollPrice === 'function'){
      couponRollPrice($('c-tot-num'), rollFrom, payTotal, '');
    }
    var clr = totEl.querySelector('[data-cp-clear]');
    if(clr) clr.addEventListener('click', function(){
      if(ZB && ZB.coupons) ZB.coupons.armCart(0);
      renderCart();
      try{ renderBrief(); }catch(e){}
    });
  } else {
    totEl.textContent = fmt(payTotal);
  }
  $('c-cash').textContent = fmt(r.money);
  $('c-after').textContent = fmt(r.money - payTotal);
  $('c-after').parentNode.classList.toggle('warn', (r.money - payTotal) < 0 && r.count > 0);

  var payBtn = $('btn-cart-pay');
  if(payBtn){
    payBtn.disabled = !r.items.length || !!(r.missing && r.missing.length);
  }

  var cpSlot = $('cart-cp-slot');
  if(cpSlot && typeof renderCouponStrip === 'function'){
    if(rawTotal > 0){
      renderCouponStrip(cpSlot, {
        armed: armed,
        targetEl: totEl,
        onPick: function(rate, animated){
          if(ZB && ZB.coupons) ZB.coupons.armCart(rate);
          renderCart(animated ? payTotal : null);
          try{ renderBrief(); }catch(e){}
        }
      });
    } else {
      cpSlot.innerHTML = '';
    }
  }

  var out = $('cartout');
  if(r.missing && r.missing.length){
    out.innerHTML = '<div class="luck err"><span class="lk-tag">缺条目</span>'
      + '<span class="lk-meta">' + esc(r.missing.map(function(m){ return m.name; }).join('、'))
      + ' 已不在当前数据库，结算前请移除</span></div>';
  } else if(r.count && r.locked){
    out.innerHTML = '<div class="luck err"><span class="lk-tag">余额见底</span>'
      + '<span class="lk-meta">余额 ' + fmt(r.money) + ' CR。发送时这一单照常成交（会透支），但余额补回正数之前加不了新车</span></div>';
  } else if(r.count && !r.enough){
    out.innerHTML = '<div class="luck"><span class="lk-tag">将透支</span>'
      + '<span class="lk-meta">整单 ' + fmt(r.total) + ' CR 超过余额 ' + fmt(r.money) + ' CR，发送时照常成交，余额会变成负数</span></div>';
  } else if(!r.items.length && state.lastCheckout){
    var lc = state.lastCheckout;
    out.innerHTML = '<div class="luck done"><span class="lk-tag">已结算</span>'
      + '<span class="lk-name">' + fmt(lc.count) + ' 个单位</span>'
      + '<span class="lk-meta">-' + fmt(lc.total) + ' CR · 余额 ' + fmt(lc.money) + ' CR</span>'
      + '<span class="lk-sent">已并入本回合摘要</span></div>';
  } else {
    out.innerHTML = '';
  }

  var list = $('cartlist');
  if(!r.items.length){
    list.innerHTML = '<div class="empty">采购清单为空<br><span style="font-size:10px">请返回「招募档案」，点击卡片右侧 ＋ 加入采购清单</span></div>';
    syncCartBadge();
    if(typeof cartTplVisible === 'function' && cartTplVisible()) cartTplPreview();
    return;
  }

  list.innerHTML = r.items.map(function(it){
    var bits = [it.work, it.type].filter(Boolean).join(' · ');
    var form = (it.form && it.form !== '原版') ? '<span class="chip vio">' + esc(it.form) + '</span>' : '';
    var uniqCh = it.unique ? '<span class="chip amber" title="唯一单位：同时仅可持有 1 个">唯一</span>' : '';
    var freeCh = it.free ? '<span class="chip acc" title="从集团仓库提出来的，0 CR 随单结算，结算时从仓库存量里扣">提取</span>' : '';
    var cusCh = it.custom ? '<span class="chip amber" title="自己捏的单位，不在世界书里，按一口价结算">自建</span>' : '';
    var refCh = it.isRefit ? '<span class="chip cool" title="改装方案：'+esc(it.refitSummary || '')+'">改装</span>' : '';
    var upDis = (it.unique && it.qty >= 1) ? ' disabled title="唯一单位最多 1 个"' : ' title="加 1"';
    return '<div class="citem" data-n="' + esc(it.name) + '"' + (it.free ? ' data-free="1"' : '') + (it.custom ? ' data-cus="1"' : '') + (it.unique ? ' data-uniq="1"' : '') + '>'
      +   '<div class="ci-main">'
      +     '<div class="ci-name">' + esc(it.baseName || it.name) + ' ' + form + refCh + uniqCh + freeCh + cusCh + '</div>'
      +     (it.isRefit && it.refitSummary ? ('<div class="ci-refit">改装：' + esc(it.refitSummary) + (it.refitCost > 0 ? (' (+' + fmt(it.refitCost) + ' CR/台)') : '') + '</div>') : '')
      +     '<div class="ci-meta">' + esc(it.free ? ('仓库提取' + (it.unit ? ' · ' + it.unit : '') + ' · 0 CR') : (bits + ' · 单价 ' + fmt(it.price) + ' CR')) + '</div>'
      +   '</div>'
      +   '<div class="ci-qty">'
      +     '<button data-a="dn" title="减 1">−</button>'
      +     '<input value="' + it.qty + '"' + (it.unique ? ' max="1"' : '') + ' title="直接改数量" style="width:' + Math.max(36, 14 + 7 * String(it.qty).length) + 'px">'
      +     '<button data-a="up"' + upDis + '>+</button>'
      +   '</div>'
      +   '<div class="ci-sum">' + fmt(it.cost) + ' CR</div>'
      +   '<button class="ci-del" data-a="del" title="移除">✕</button>'
      + '</div>';
  }).join('');

  list.querySelectorAll('.citem').forEach(function(row){
    var name = row.dataset.n;
    var isFree = row.dataset.free === '1';
    var isCus = row.dataset.cus === '1';
    var inp = row.querySelector('input');
    function setQty(n){
      var r2 = isFree ? ZB.cart.setFree(name, n)
        : (isCus ? ZB.cart.setUnit(name, n) : ZB.cart.set(name, n));
      if(r2 && r2.ok === false){
        toast(r2.msg || '改不了数量', 'err');
        renderCart();
        try{ renderBrief(); }catch(e){ swallow('noisy', '刷新界面', e); }
        return;
      }
      syncCartBadge();
      renderCart();
      try{ renderBrief(); }catch(e){ swallow('noisy', '刷新界面', e); }
    }
    row.querySelector('[data-a="dn"]').addEventListener('click', function(){
      setQty(Math.max(0, (parseInt(inp.value, 10) || 1) - 1));
    });
    row.querySelector('[data-a="up"]').addEventListener('click', function(){
      setQty((parseInt(inp.value, 10) || 0) + 1);
    });
    row.querySelector('[data-a="del"]').addEventListener('click', function(){
      if(isCus){ try{ ZB.cart.removeUnit(name); }catch(e){ ZB.cart.remove(name); } }
      else ZB.cart.remove(name);
      toast('已移出待命序列', 'ok');
      syncCartBadge();
      renderCart();
      try{ renderBrief(); }catch(e){ swallow('noisy', '刷新界面', e); }
    });
    inp.addEventListener('change', function(){
      setQty(Math.max(0, parseInt(inp.value, 10) || 0));
    });
  });

  syncCartBadge();
  if(typeof cartTplVisible === 'function' && cartTplVisible()) cartTplPreview();
}


/* 复制到剪贴板：见文件上方的 copyText(text, cb)，这里不再重复定义 */

function copyCartText(){
  var r = cartSafe();
  if(!r.items.length){ toast('待命序列为空', 'err'); return; }
  var txt = ZB.cart.text(r.items, r.total, r.money - r.total);
  try{
    if(navigator.clipboard && navigator.clipboard.writeText){
      navigator.clipboard.writeText(txt);
    } else {
      var ta = document.createElement('textarea');
      ta.value = txt; document.body.appendChild(ta); ta.select();
      document.execCommand('copy'); document.body.removeChild(ta);
    }
    toast('名单已复制', 'ok');
  }catch(e){ toast('复制失败：' + e.message, 'err'); }
}

/* ---------- 结算文案模板 ---------- */
/* 预览直接问引擎要（ZB.cart.fill），这样「预览看到的」和「真发出去的」是同一段代码，
   不会出现面板预览好看、结算发出来却是另一套字的情况。 */
function cartTplPreview(){
  var ta = $('cart-tpl'), pre = $('cart-tpl-prev');
  if(!ta || !pre) return;
  var r = cartSafe();
  var txt;
  try{
    txt = ZB.cart.fill(ta.value, r.items, r.total, Math.max(0, (r.money || 0) - (r.total || 0)));
  }catch(e){
    txt = '预览失败：' + (e && e.message ? e.message : e);
  }
  pre.textContent = txt || '（待命序列为空，先添加目标单位再预览效果）';
}

function cartTplOpen(open){
  var box = $('cart-tpl-box');
  if(!box) return;
  box.style.display = open ? '' : 'none';
  if(open){
    var ta = $('cart-tpl');
    if(ta) ta.value = ZB.cart.tpl();
    cartTplPreview();
  }
}

function cartTplVisible(){
  var box = $('cart-tpl-box');
  return !!(box && box.style.display !== 'none');
}

if($('btn-cart-pay')) $('btn-cart-pay').addEventListener('click', function(){
  if(!HOST_OK) return;
  var r = ZB.cart.checkout();
  if(!r || !r.ok){ toast((r && r.msg) || '结算失败', 'err'); return; }
  state.lastCheckout = r;
  refreshCash();
  syncCartBadge();
  try{ if(typeof syncCouponBadge === 'function') syncCouponBadge(); }catch(e){}
  renderCart();
  try{ renderRoster(); }catch(e){}
  try{ renderBrief(); }catch(e){}
  try{ search(); }catch(e){}
  toast('已完成整编 ' + fmt(r.count) + ' 单位（−' + fmt(r.total) + ' CR）', 'ok');
});
if($('btn-cart-edit')) $('btn-cart-edit').addEventListener('click', function(){
  cartTplOpen(!cartTplVisible());
});
if($('cart-tpl')) $('cart-tpl').addEventListener('input', cartTplPreview);
if($('btn-cart-tpl-save')) $('btn-cart-tpl-save').addEventListener('click', function(){
  var ta = $('cart-tpl');
  if(!ta) return;
  try{
    var v = ZB.cart.setText(ta.value);
    ta.value = v;
    cartTplPreview();
    toast(ta.value.trim() === String(ZB.cart.defaultText()).trim() ? '已恢复默认文案' : '文案已保存', 'ok');
  }catch(e){ toast('保存失败：' + e.message, 'err'); }
});
if($('btn-cart-tpl-reset')) $('btn-cart-tpl-reset').addEventListener('click', function(){
  var ta = $('cart-tpl');
  if(!ta) return;
  try{
    ZB.cart.setText('');
    ta.value = ZB.cart.tpl();
    cartTplPreview();
    toast('已恢复默认文案', 'ok');
  }catch(e){ toast('恢复失败：' + e.message, 'err'); }
});
if($('btn-cart-tpl-close')) $('btn-cart-tpl-close').addEventListener('click', function(){
  cartTplOpen(false);
});

if($('btn-cart-copy')) $('btn-cart-copy').addEventListener('click', copyCartText);
if($('btn-cart-clear')) $('btn-cart-clear').addEventListener('click', function(){
  if(!cartSafe().count) { toast('待命序列已清空', 'err'); return; }
  dlgConfirm('车里 ' + fmt(cartSafe().count) + ' 件、合计 ' + fmt(cartSafe().total)
    + ' CR，清空后要重新挑一遍。', { title: '清空待命序列？', okText: '清空',
    cancelText: '算了', danger: true }).then(function(ok){
    if(!ok) return;
    ZB.cart.clear();
    state.lastCheckout = null;
    toast('待命序列已清空', 'ok');
    syncCartBadge();
    renderCart();
    try{ renderBrief(); }catch(e){ swallow('noisy', '刷新界面', e); }
  });
});
