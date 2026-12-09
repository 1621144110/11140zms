/* ========================================================
   4. 检索（事件委托，零单卡闭包分配）
   ======================================================== */
var searchTimer = null;
function rankChipCls(rank){
  if(!rank) return '';
  return ({ '终焉':'red', '禁忌':'red', '灾厄':'red', '神话':'vio', '史诗':'vio', '王牌':'amber', '精锐':'ok' }[rank] || 'sec');
}

function applyRecruitCols(cols){
  var c = (Number(cols) === 2) ? 2 : 1;
  var listEl = $('list');
  if(listEl) listEl.classList.toggle('cols-2', c === 2);
  var sw = $('rec-layout-sw');
  if(sw){
    sw.querySelectorAll('.rec-lbtn').forEach(function(b){
      var on = Number(b.getAttribute('data-cols')) === c;
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
  }
  try{ localStorage.setItem('zb_rec_cols', String(c)); }catch(e){}
}

function _resetSearchFilters(){
  $('q').value=''; $('f-work').value='';
  if(typeof syncWorkFilterOptions === 'function') syncWorkFilterOptions();
  $('f-type').value=''; if($('f-rank')) $('f-rank').value='';
  $('f-min').value=''; $('f-max').value=''; $('f-sort').value='price-asc'; $('f-afford').checked=false;
  state.page=0; search();
}

function bindSearch(){
  ['q','f-work','f-type','f-rank','f-min','f-max','f-sort','f-afford'].forEach(function(id){
    var el = $(id);
    if(!el) return;
    var ev = (el.tagName==='INPUT' && el.type==='text') ? 'input' : 'change';
    el.addEventListener(ev, function(){
      if(id==='q'){ clearTimeout(searchTimer); searchTimer = setTimeout(function(){ state.page=0; search(); }, 180); }
      else {
        if(id==='f-work' && typeof syncWorkFilterOptions === 'function') syncWorkFilterOptions();
        state.page=0; search();
      }
    });
  });
  $('btn-reset').addEventListener('click', _resetSearchFilters);

  var sw = $('rec-layout-sw');
  if(sw){
    var savedCols = 1;
    try{ savedCols = Number(localStorage.getItem('zb_rec_cols')) === 2 ? 2 : 1; }catch(e){}
    applyRecruitCols(savedCols);
    sw.addEventListener('click', function(ev){
      var b = ev.target && ev.target.closest ? ev.target.closest('.rec-lbtn[data-cols]') : null;
      if(!b) return;
      applyRecruitCols(Number(b.getAttribute('data-cols')) || 1);
    });
  }

  /* 事件委托：#list 与 #pager 各只挂 1 个监听，翻页/输入零重复绑定 */
  var listEl = $('list');
  if(listEl){
    listEl.addEventListener('click', function(ev){
      var resetBtn = ev.target && ev.target.closest ? ev.target.closest('#btn-empty-reset') : null;
      if(resetBtn){ _resetSearchFilters(); return; }
      var addBtn = ev.target && ev.target.closest ? ev.target.closest('.c-add') : null;
      if(addBtn){
        ev.stopPropagation();
        ev.preventDefault();
        addToCart(addBtn.dataset.add, 1, { bump:true });
        return;
      }
      var card = ev.target && ev.target.closest ? ev.target.closest('.card') : null;
      if(card) openDetail(Number(card.dataset.i), card);
    });
  }

  var pagerEl = $('pager');
  if(pagerEl){
    pagerEl.addEventListener('click', function(ev){
      var btn = ev.target && ev.target.closest ? ev.target.closest('button[data-p]') : null;
      if(!btn || btn.disabled) return;
      var pages = Number(btn.dataset.pages) || 1;
      state.page = Math.max(0, Math.min(pages-1, state.page + Number(btn.dataset.p)));
      search();
      $('term').scrollIntoView({behavior:'smooth', block:'start'});
    });
  }
}

function currentQuery(){
  return {
    q: $('q').value.trim(),
    work: $('f-work').value,
    type: $('f-type').value,
    rank: $('f-rank') ? $('f-rank').value : '',
    min: $('f-min').value ? Number($('f-min').value) : null,
    max: $('f-max').value ? Number($('f-max').value) : null,
    sort: $('f-sort').value,
    afford: $('f-afford').checked,
    page: state.page,
    pageSize: state.pageSize
  };
}

function search(){
  if(!HOST_OK) return;
  var qObj = currentQuery();
  var res;
  try{ res = ZB.search(qObj); }
  catch(e){
    toast('检索失败：'+e.message,'err');
    $('s-match').textContent = 'ERR';
    $('list').innerHTML = stateBlock('error', '检索失败', esc(e.message), '');
    $('pager').innerHTML = '';
    return;
  }

  hideUnitTip();
  $('s-match').textContent = fmt(res.total);
  var list = $('list');
  if(!res.total){
    var narrowed = !!(qObj.q || qObj.work || qObj.type || qObj.rank || qObj.min != null || qObj.max != null || qObj.afford);
    list.innerHTML = narrowed
      ? stateBlock('filtered', '没有符合条件的单位',
          '当前条件筛掉了全部单位，放宽一点再看。',
          '<button class="btn" data-clr="all" id="btn-empty-reset">清除全部条件</button>')
      : stateBlock('empty', '单位库还是空的',
          '世界书里还没解析出单位。确认《AAA异世界单位招募》已导入并勾选为全局。', '');
    $('pager').innerHTML='';
    return;
  }

  var cartNames = Object.create(null);
  try{
    cartSafe().items.forEach(function(it){ cartNames[it.name] = it.qty; });
  }catch(e){ swallow('noisy', 'cartSafe().items.forEach(f', e); }

  list.innerHTML = res.items.map(function(u){
    var inCart = cartNames[u.name];
    return '<div class="card has-cart'+(u.img?' has-img':'')+'" data-i="'+u.i+'"'+
        (u.img ? ' data-img="'+esc(u.img)+'" data-img-n="'+(u.imgN||1)+'"' : '')+
        ' data-name="'+esc(u.name)+'">'+
      '<div class="c-body">'+
        '<div class="c-main">'+
          '<div class="c-top">'+
            '<span class="c-name">'+esc(u.name)+'</span>'+
            (u.img ? '<span class="c-imgmark" title="鼠标停在条目上看外观图">图</span>' : '')+
            (u.formN>1 ? '<span class="chip vio" title="同家族还有别的形制，点开这条看在 FORMS 里换">'+u.formN+' 形制</span>' : '')+
            '<span class="chip acc2">'+esc(u.type)+'</span>'+
            (u.rank ? '<span class="chip '+rankChipCls(u.rank)+'" title="兵种层级">'+esc(u.rank)+'</span>' : '')+
          '</div>'+
          '<div class="c-meta">'+esc(u.work)+' · '+esc(u.family)+'</div>'+
          (u.bg ? '<div class="c-bg">'+esc(u.bg)+'</div>' : '')+
        '</div>'+
        '<div class="c-val">'+
          '<span class="c-power"><i>战力</i>'+(u.power?fmt(u.power):'—')+'</span>'+
          '<span class="c-price">'+fmt(u.price)+' CR</span>'+
        '</div>'+
      '</div>'+
      '<span class="c-add'+(inCart?' in':'')+'" data-add="'+esc(u.name)+'" title="加入待命序列'+(inCart?'（已在序列 '+inCart+'）':'')+'">'+(inCart?'✓':'＋')+'</span>'+
    '</div>';
  }).join('');

  var pages = Math.max(1, Math.ceil(res.total/state.pageSize));
  $('pager').innerHTML =
    '<button class="btn" '+(state.page<=0?'disabled':'')+' data-p="-1" data-pages="'+pages+'">‹ 上一页</button>'+
    '<span>第 <b>'+(state.page+1)+'</b> / '+pages+' 页 · 共 '+fmt(res.total)+' 条</span>'+
    '<button class="btn" '+(state.page>=pages-1?'disabled':'')+' data-p="1" data-pages="'+pages+'">下一页 ›</button>';
}

/* ========================================================
   5. 详情面板
   ======================================================== */
function statBars(stats){
  var pairs = [];
  if (Array.isArray(stats)) {
    stats.forEach(function(x){
      if (x && typeof x === 'object') {
        var kk = x.k || x.key || x.name || x.label;
        var vv = x.v != null ? x.v : (x.value != null ? x.value : x.val);
        if (kk != null && isFinite(Number(vv))) pairs.push([String(kk), Number(vv)]);
      }
    });
  } else if (stats && typeof stats === 'object') {
    Object.keys(stats).forEach(function(k){
      if (isFinite(Number(stats[k]))) pairs.push([k, Number(stats[k])]);
    });
  }
  var max = 1;
  pairs.forEach(function(p){ if(p[1]>max) max=p[1]; });
  return pairs.map(function(p){
    var k = p[0], v = p[1], pct = Math.max(2, Math.round(v/max*100));
    var hi = v >= max*0.75;
    return '<div class="st"><i>'+esc(k)+'</i>'+
      '<div class="bar"><b class="'+(hi?'hi':'')+'" style="width:'+pct+'%"></b></div>'+
      '<em>'+fmt(v)+'</em></div>';
  }).join('');
}

function bustImgUrl(url, token){
  if(!url) return url;
  if(token && typeof rememberImgBust === 'function') rememberImgBust(url, token);
  if(typeof imgUrlWithBust === 'function') return imgUrlWithBust(url, token);
  if(!token) return url;
  var hashAt = url.indexOf('#');
  var base = hashAt >= 0 ? url.slice(0, hashAt) : url;
  var hash = hashAt >= 0 ? url.slice(hashAt) : '';
  return base + (base.indexOf('?') >= 0 ? '&' : '?') + '_r=' + token + hash;
}

function detailImgItems(d){
  if(d && Array.isArray(d.imgItems) && d.imgItems.length) return d.imgItems;
  if(d && Array.isArray(d.imgs) && d.imgs.length){
    return d.imgs.map(function(u){ return { url: u, label: '', kind: 'base', skinName: '' }; });
  }
  return [];
}

function detailSelectedSkin(d){
  if(d && d.name && ZB && ZB.skinCycle && typeof ZB.skinCycle.getPick === 'function'){
    try{ return String(ZB.skinCycle.getPick(d.name) || ''); }catch(e){}
  }
  return (d && typeof d.selectedSkin === 'string') ? d.selectedSkin : '';
}

function renderDetailImgs(d, bustToken){
  var items = detailImgItems(d);
  if(!items.length) return '';
  var hasSkins = false;
  var baseCount = 0;
  for(var idx = 0; idx < items.length; idx++){
    var raw = items[idx];
    var isSkin = !!(raw && typeof raw === 'object' && (raw.kind === 'skin' || (!raw.kind && raw.label)));
    if(isSkin) hasSkins = true;
    else baseCount++;
  }
  var showBaseCap = hasSkins || items.length > 1;
  var canPick = hasSkins && !!(d && d.name && !d.custom && ZB && ZB.skinCycle && typeof ZB.skinCycle.pick === 'function');
  var selSkin = canPick ? detailSelectedSkin(d) : '';
  var baseIdx = 0;
  var checkSvg = '<span class="img-pick-mark" aria-hidden="true"><svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M3.2 8.4l3.1 3.1 6.5-6.8"/></svg></span>';

  return '<div class="img-cv'+(items.length === 1 ? ' solo' : '')+'">'+items.map(function(it, k){
    var u = typeof it === 'string' ? it : (it && it.url) || '';
    var isSkin = !!(it && typeof it === 'object' && (it.kind === 'skin' || (!it.kind && it.label)));
    var skinName = isSkin ? String((it && (it.skinName || it.label)) || '') : '';
    var lb = '';
    if(isSkin){
      lb = skinName;
    } else if(showBaseCap){
      baseIdx++;
      lb = baseCount > 1 ? ('默认形象 ' + baseIdx) : '默认形象';
    }
    var picked = canPick && (isSkin ? (skinName === selSkin) : !selSkin);
    var src = bustImgUrl(u, bustToken);
    var cls = 'img-box' + (lb ? ' has-cap' : '') + (canPick ? ' pickable' : '') + (picked ? ' picked' : '');
    var tip = canPick ? (' title="' + esc(isSkin ? ('点击设为出场服装：' + skinName) : '点击设为默认形象出场') + '"') : '';
    return '<span class="'+cls+'" data-k="'+k+'" data-kind="'+(isSkin?'skin':'base')+'" data-skin="'+esc(skinName)+'" data-src="'+esc(u)+'"'+(canPick?' role="radio" aria-checked="'+(picked?'true':'false')+'" tabindex="0"':'')+tip+'>'+
      (canPick ? checkSvg : '')+
      '<img src="'+esc(src)+'" alt="'+esc(lb || (d && d.name) || '')+'" loading="lazy" referrerpolicy="no-referrer">'+
      (lb ? '<span class="img-cap" title="'+esc(lb)+'">'+esc(lb)+'</span>' : '')+
    '</span>';
  }).join('')+'</div>';
}

function bindDetailImgBoxes(root, d){
  if(!root) return;
  var applyPick = function(box){
    if(!box.classList.contains('pickable')) return;
    var target = state.detail || d;
    if(!target || !target.name || !ZB || !ZB.skinCycle || typeof ZB.skinCycle.pick !== 'function') return;
    var skinName = box.getAttribute('data-skin') || '';
    try{
      var res = ZB.skinCycle.pick(target.name, skinName);
      var chosen = (res && typeof res.skin === 'string') ? res.skin : skinName;
      target.selectedSkin = chosen;
      root.querySelectorAll('.img-box.pickable').forEach(function(el){
        var elKind = el.getAttribute('data-kind') || 'base';
        var elSkin = el.getAttribute('data-skin') || '';
        var on = (elKind === 'skin') ? (elSkin === chosen) : !chosen;
        el.classList.toggle('picked', on);
        el.setAttribute('aria-checked', on ? 'true' : 'false');
      });
      toast(target.name + ' 出场服装已设为：' + (chosen || '默认形象'), 'ok');
    }catch(e){
      toast('切换出场服装失败：' + (e && e.message || e), 'err');
    }
  };
  root.querySelectorAll('.img-box').forEach(function(box){
    var im = box.querySelector('img');
    if(!im) return;
    im.addEventListener('error', function(){
      box.classList.add('bad');
      im.style.display = 'none';
    });
    im.addEventListener('load', function(){
      box.classList.remove('bad');
      im.style.display = '';
    });
    box.addEventListener('click', function(){
      if(box.classList.contains('bad')){
        var raw = box.getAttribute('data-src');
        if(!raw) return;
        box.classList.remove('bad');
        im.style.display = '';
        im.src = bustImgUrl(raw, Date.now());
        return;
      }
      applyPick(box);
    });
    if(box.classList.contains('pickable')){
      box.addEventListener('keydown', function(ev){
        if(ev.key === 'Enter' || ev.key === ' '){
          ev.preventDefault();
          applyPick(box);
        }
      });
    }
  });
}

function openUnitDetail(name, anchor){
  var d = null;
  try{
    if(ZB && ZB.detailByName){
      d = ZB.detailByName(name);
    } else if(ZB && ZB.search){
      var res = ZB.search({ q:name, page:0, pageSize:30 });
      var hit = res && res.items && res.items.filter(function(it){ return it.name === name; })[0];
      if(hit) d = ZB.detail(hit.i);
    }
  }catch(e){ toast('读取失败：'+e.message,'err'); return; }
  if(!d){ toast('未找到「'+name+'」的单位设定','err'); return; }
  openDetail(d, anchor);
}

function openDetail(target, anchor){
  hideUnitTip();
  state.anchor = anchor || null;
  var d, i = null;
  if(target && typeof target === 'object'){
    d = target;
    i = d.i != null ? d.i : null;
  } else {
    i = Number(target);
    try{ d = ZB.detail(i); }catch(e){ toast('读取失败：'+e.message,'err'); return; }
  }
  state.detail = d;

  $('sh-name').textContent = d.name;
  var ipName = d.work ? String(d.work).trim() : '';
  $('sh-form').textContent = ipName || '未知IP';
  $('sh-form').className = 'chip ' + (ipName ? 'acc' : 'sec');

  var rankCls = rankChipCls(d.rank);
  var pTip = d.powerBreakdown ? ('进攻分 ' + d.powerBreakdown.off + ' × 生存分 ' + d.powerBreakdown.def
    + (d.powerBreakdown.mainDpmStat ? ('（主DPM：' + d.powerBreakdown.mainDpmStat + ' ' + fmt(d.powerBreakdown.mainDpm) + '）') : '')) : '';

  var h = '';
  h += '<div class="sect"><h4>IDENTITY</h4><div class="row" style="gap:5px">'+
    '<span class="chip acc">'+esc(d.type)+'</span>'+
    (d.sub ? '<span class="chip">'+esc(d.sub)+'</span>' : '')+
    (d.rank ? '<span class="chip '+rankCls+'" title="精英度等级">'+esc(d.rank)+'</span>' : '')+
    '<span class="chip amber">'+fmt(d.price)+' CR</span>'+
    '<span class="chip'+(d.power > d.basePower ? ' acc' : '')+'"'+(pTip ? ' title="'+esc(pTip)+'"' : '')+'>战力 '+fmt(d.power)+((d.basePower != null && d.power > d.basePower) ? (' (原 '+fmt(d.basePower)+')') : '')+'</span>'+
    (d.body ? '<span class="chip">'+esc(d.body)+'</span>' : '')+
  '</div></div>';

  if(d.bg) h += '<div class="sect"><h4>BRIEFING</h4><div class="prose">'+esc(d.bg)+'</div></div>';
  var imgList = detailImgItems(d);
  if(imgList.length){
    h += '<div class="sect" id="sh-img-sect"><h4 class="img-hd">APPEARANCE'+
      '<button type="button" class="img-ref" id="btn-img-refresh" title="刷新图例" aria-label="刷新图例">↻</button></h4>'+
      '<div id="sh-img-wrap">'+renderDetailImgs(d, 0)+'</div>'+
    '</div>';
  }
  if(d.stats && Object.keys(d.stats).length){
    var wb = d.warBonus || {};
    var wKeys = Object.keys(wb);
    var wNote = wKeys.length ? ('<div class="note" style="margin-top:4px;color:var(--acc)">神国战争赐福生效中：'
      + wKeys.map(function(k){ return esc(k) + ' +' + wb[k].pct + '%(原' + fmt(wb[k].base) + ')'; }).join(' · ') + '</div>') : '';
    h += '<div class="sect"><h4>PARAMETERS</h4><div class="stats">'+statBars(d.stats)+'</div>'+wNote+'</div>';
  }
  if(d.keys && d.keys.length){
    var need = d.keysNeeded || [];
    h += '<div class="sect"><h4>KEYS <span class="dim">世界书触发词</span></h4>';
    h += '<div class="row" style="gap:4px">'+
      d.keys.map(function(k){
        var on = need.indexOf(k) >= 0;
        return '<span class="chip'+(on?' amber':'')+'"'+(on?' title="名字里没有，需要额外提及"':'')+'>'+esc(k)+'</span>';
      }).join('')+
      (need.length ? '<button class="btn mini" id="btn-copy-keys">⧉ 复制关键词</button>' : '')+
    '</div></div>';
  }

  var av = (d.forms || []).filter(function(f){ return f.available; });
  if(av.length > 1){
    h += '<div class="sect"><h4>FORMS <span class="dim">'+av.length+' 个形制</span></h4>'+
      '<table class="form-tbl"><thead><tr><th>形制</th><th>类型</th><th>价格</th><th>战力</th><th></th></tr></thead><tbody>'+
      av.map(function(f){
        var cur = f.name === d.form;
        return '<tr class="'+(cur?'cur':'')+'" data-i="'+f.entryIndex+'"'+
            (cur ? '' : ' title="点一下切到这个形制"')+'>'+
          '<td class="n">'+esc(f.name)+'</td>'+
          '<td>'+esc(f.type||'—')+'</td>'+
          '<td>'+fmt(f.price)+'</td>'+
          '<td>'+fmt(f.power)+'</td>'+
          '<td>'+(cur ? '<span class="chip acc">当前</span>' : '<span class="dim">切换 ›</span>')+'</td>'+
        '</tr>';
      }).join('')+
      '</tbody></table>'+
    '</div>';
  }

  if(d.content){
    h += '<div class="sect"><h4>FULL RECORD</h4><div class="prose">'+esc(d.content)+'</div></div>';
  }

  $('sh-body').innerHTML = h;
  bindDetailImgBoxes($('sh-img-wrap'), d);
  var imgRefBtn = $('btn-img-refresh');
  if(imgRefBtn){
    imgRefBtn.addEventListener('click', async function(){
      if(imgRefBtn.classList.contains('busy')) return;
      imgRefBtn.classList.add('busy');
      var tok = Date.now();
      try{
        var cur = state.detail || d;
        if(ZB && typeof ZB.reload === 'function' && cur && cur.name && i != null){
          try{
            await ZB.reload();
            var fresh = (typeof ZB.detailByName === 'function') ? ZB.detailByName(cur.name) : null;
            if(fresh && !fresh.missing){
              d = fresh;
              state.detail = fresh;
              i = fresh.i != null ? fresh.i : i;
              try{ search(); }catch(e){ swallow('noisy', '刷新列表图例', e); }
            }
          }catch(e){ swallow('noisy', '重载世界书图例', e); }
        }
        var wrap = $('sh-img-wrap');
        if(wrap){
          wrap.innerHTML = renderDetailImgs(state.detail || d, tok);
          bindDetailImgBoxes(wrap, state.detail || d);
        }
      }finally{
        imgRefBtn.classList.remove('busy');
      }
    });
  }
  $('sh-body').querySelectorAll('.form-tbl tbody tr[data-i]').forEach(function(tr){
    tr.addEventListener('click', function(){
      var idx = Number(tr.dataset.i);
      if(idx === i) return;
      openDetail(idx, state.anchor);
    });
  });

  var L = ZB.ledger();
  var owned = L.roster.filter(function(r){ return r.name===d.name; });
  var canRecruit = i != null || !!d.custom;
  if(typeof cpArmed === 'object') cpArmed.recruit = 0;
  if(canRecruit && d.price > 0){
    var recCpDiv = document.createElement('div');
    recCpDiv.id = 'rec-cp-slot';
    recCpDiv.className = 'cp-inline-slot';
    recCpDiv.style.marginTop = '10px';
    $('sh-body').appendChild(recCpDiv);
  }
  $('sh-act').innerHTML =
    (canRecruit
      ? '<div class="qty"><button id="q-dn" aria-label="减少数量">−</button><input id="q-n" value="1" aria-label="招募数量"><button id="q-up" aria-label="增加数量">+</button></div>'+
        '<button class="btn pri" id="btn-buy">'+(i!=null?'招募':'增招')+' · <span id="buy-pr">'+fmt(d.price)+'</span> CR</button>'+
        '<span id="rec-cp-meta"></span>'+
        (i!=null ? '<button class="btn" id="btn-cart-add" title="加入待命序列，稍后统一整编">＋ 待命</button>' : '')
      : '<span class="chip sec">仅查看已收录摘要</span>')+
    '<span class="spacer" style="flex:1"></span>'+
    '<span class="chip">余额 '+fmt(L.money)+' CR</span>'+
    (owned.length ? '<button class="btn dang" id="btn-sell">遣散 1</button>' : '');

  if(canRecruit){
    var qn = $('q-n');
    function qv(){ var n = parseInt(qn.value,10); if(!n||n<1) n=1; if(n>999) n=999; qn.value=n; return n; }
    function syncRecPrice(rollFrom){
      var n = qv();
      var raw = (Number(d.price) || 0) * n;
      var rate = (typeof cpArmed === 'object') ? cpArmed.recruit : 0;
      var disc = (rate && ZB && ZB.coupons) ? ZB.coupons.calc(raw, rate) : { raw: raw, final: raw, saved: 0, rate: 0 };
      var prEl = $('buy-pr');
      if(prEl){
        if(typeof rollFrom === 'number' && typeof couponRollPrice === 'function') couponRollPrice(prEl, rollFrom, disc.final, '');
        else prEl.textContent = fmt(disc.final);
      }
      var metaEl = $('rec-cp-meta');
      if(metaEl){
        if(rate && disc.saved > 0){
          metaEl.innerHTML = (typeof couponMiniPillHtml === 'function' ? couponMiniPillHtml(rate) : '')
            + '<span class="cp-save-line" style="display:inline;margin:0">−' + fmt(disc.saved) + '</span>';
          var clr = metaEl.querySelector('[data-cp-clear]');
          if(clr) clr.addEventListener('click', function(){ cpArmed.recruit = 0; syncRecPrice(); syncRecStrip(); });
        } else {
          metaEl.innerHTML = '';
        }
      }
    }
    function syncRecStrip(){
      var slot = $('rec-cp-slot');
      if(!slot || typeof renderCouponStrip !== 'function' || !(d.price > 0)) return;
      renderCouponStrip(slot, {
        armed: cpArmed.recruit,
        targetEl: $('btn-buy'),
        onPick: function(rate, animated){
          var prevRaw = (Number(d.price) || 0) * qv();
          var prevCur = (cpArmed.recruit && ZB && ZB.coupons) ? ZB.coupons.calc(prevRaw, cpArmed.recruit).final : prevRaw;
          cpArmed.recruit = rate;
          syncRecPrice(animated ? prevCur : null);
          syncRecStrip();
        }
      });
    }
    syncRecStrip();
    $('q-dn').addEventListener('click', function(){ qn.value = Math.max(1, qv()-1); syncRecPrice(); });
    $('q-up').addEventListener('click', function(){ qn.value = Math.min(999, qv()+1); syncRecPrice(); });
    qn.addEventListener('change', function(){ qv(); syncRecPrice(); });

    $('btn-buy').addEventListener('click', function(){
      var n = qv();
      var useRate = (typeof cpArmed === 'object') ? cpArmed.recruit : 0;
      var r = i != null ? ZB.recruit(i, n, useRate) : ZB.recruitByName(d.name, n, useRate);
      if(!r.ok){ toast(r.msg,'err'); return; }
      if(typeof cpArmed === 'object') cpArmed.recruit = 0;
      if(typeof syncCouponBadge === 'function') syncCouponBadge();
      toast('已招募 '+n+' × '+d.name+'（-'+fmt(r.cost)+' CR）','ok');
      refreshCash(); renderRoster(); closeSheet(); search();
    });
    if($('btn-cart-add')){
      $('btn-cart-add').addEventListener('click', function(){
        var n = qv();
        addToCart(d.name, n, { bump:true });
        closeSheet();
      });
    }
  }
  if($('btn-copy-keys')){
    $('btn-copy-keys').addEventListener('click', function(){
      var txt = (d.keysNeeded || []).join('、');
      if(!txt){ toast('这条不需要额外关键词','info'); return; }
      copyText(txt);
      toast('已复制：'+txt,'ok');
    });
  }
  if(owned.length){
    $('btn-sell').addEventListener('click', function(){
      var r = ZB.refund(d.name, 1);
      if(!r.ok){ toast(r.msg,'err'); return; }
      toast('已遣散 1 × '+d.name+'（+'+fmt(r.refund)+' CR）','ok');
      refreshCash(); renderRoster(); closeSheet(); search();
    });
  }

  placeSheet(state.anchor);
}
