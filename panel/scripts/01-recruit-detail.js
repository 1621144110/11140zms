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
  if($('f-has-forms')) $('f-has-forms').checked=false;
  if($('f-unique')) $('f-unique').checked=false;
  state.page=0; search();
}

function bindSearch(){
  ['q','f-work','f-type','f-rank','f-min','f-max','f-sort','f-afford','f-has-forms','f-unique'].forEach(function(id){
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
        if(addBtn.classList.contains('owned') || !addBtn.dataset.add) return;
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
    hasForms: !!($('f-has-forms') && $('f-has-forms').checked),
    onlyUnique: !!($('f-unique') && $('f-unique').checked),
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
    var narrowed = !!(qObj.q || qObj.work || qObj.type || qObj.rank || qObj.min != null || qObj.max != null || qObj.afford || qObj.hasForms || qObj.onlyUnique);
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
    var isUniqueOwned = !!(u.unique && u.owned > 0);
    return '<div class="card has-cart'+(u.img?' has-img':'')+'" data-i="'+u.i+'"'+
        (u.img ? ' data-img="'+esc(u.img)+'" data-img-n="'+(u.imgN||1)+'"' : '')+
        ' data-name="'+esc(u.name)+'">'+
      '<div class="c-body">'+
        '<div class="c-main">'+
          '<div class="c-top">'+
            '<span class="c-name">'+esc(u.name)+'</span>'+
            (u.img ? '<span class="c-imgmark" title="鼠标停在条目上看外观图">图</span>' : '')+
            (u.unique ? '<span class="chip amber" title="唯一单位：同时仅可持有 1 个">唯一</span>' : '')+
            (u.refitN>0 ? '<span class="chip cool" title="含 '+u.refitN+' 组可自定义改装槽位">改装</span>' : '')+
            (u.formN>1 ? '<span class="chip vio" title="同家族还有别的形制，点开这条看在 FORMS 里换">'+u.formN+' 形制</span>' : '')+
            '<span class="chip acc2">'+esc(u.type)+'</span>'+
            (u.rank ? '<span class="chip '+rankChipCls(u.rank)+'" title="兵种层级">'+esc(u.rank)+'</span>' : '')+
          '</div>'+
          '<div class="c-meta">'+esc(u.work)+' · '+esc(u.family)+(u.form && u.form!=='原版' && String(u.name||'').indexOf(u.form)<0 ? ' · '+esc(u.form) : '')+'</div>'+
          (u.bg ? '<div class="c-bg">'+esc(u.bg)+'</div>' : '')+
        '</div>'+
        '<div class="c-val">'+
          '<span class="c-price">'+fmt(u.price)+' CR</span>'+
        '</div>'+
      '</div>'+
      (isUniqueOwned
        ? '<span class="c-add owned" title="唯一单位，当前编制已持有" aria-disabled="true">已持有</span>'
        : '<span class="c-add'+(inCart?' in':'')+'" data-add="'+esc(u.name)+'" title="加入待命序列'+(inCart?'（已在序列 '+inCart+'）':'')+'">'+(inCart?'✓':'＋')+'</span>')+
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
var RATING_TIER_LIST = ['常备', '精锐', '王牌', '史诗', '神话', '灾厄', '禁忌', '终焉'];
var RATING_GRADE_LIST = ['差', '中', '良', '优'];
function parseRatingLabel(v){
  var m = /^(常备|精锐|王牌|史诗|神话|灾厄|禁忌|终焉)[-－–—](优|良|中|差)$/.exec(String(v || '').trim());
  if(!m) return null;
  var ti = RATING_TIER_LIST.indexOf(m[1]);
  var gi = RATING_GRADE_LIST.indexOf(m[2]);
  if(ti < 0 || gi < 0) return null;
  return { tier: m[1], grade: m[2], label: m[1] + '-' + m[2], score: ti * 4 + gi + 1 };
}

function statBars(stats, ratings){
  var ratedStats = [];
  var ratedAbilities = [];
  var seenRated = {};
  if(Array.isArray(ratings) && ratings.length){
    ratings.forEach(function(r){
      if(!r || !r.k) return;
      var info = (r.score && r.tier && r.grade)
        ? { tier: r.tier, grade: r.grade, label: r.v || (r.tier + '-' + r.grade), score: Number(r.score) }
        : parseRatingLabel(r.v);
      if(!info) return;
      seenRated[r.k] = 1;
      var item = { k: String(r.k), label: info.label, tier: info.tier, grade: info.grade, score: info.score };
      if(r.group === 'ability' || item.k.length > 4) ratedAbilities.push(item);
      else ratedStats.push(item);
    });
  }

  var numPairs = [];
  if (Array.isArray(stats)) {
    stats.forEach(function(x){
      if (x && typeof x === 'object') {
        var kk = x.k || x.key || x.name || x.label;
        var vv = x.v != null ? x.v : (x.value != null ? x.value : x.val);
        if (kk == null || seenRated[kk]) return;
        var ri = parseRatingLabel(vv);
        if (ri) {
          seenRated[kk] = 1;
          var item = { k: String(kk), label: ri.label, tier: ri.tier, grade: ri.grade, score: ri.score };
          if (item.k.length > 4) ratedAbilities.push(item); else ratedStats.push(item);
        } else if (isFinite(Number(vv))) {
          numPairs.push([String(kk), Number(vv)]);
        }
      }
    });
  } else if (stats && typeof stats === 'object') {
    Object.keys(stats).forEach(function(k){
      if (seenRated[k]) return;
      var raw = stats[k];
      var ri = parseRatingLabel(raw);
      if (ri) {
        seenRated[k] = 1;
        var item = { k: String(k), label: ri.label, tier: ri.tier, grade: ri.grade, score: ri.score };
        if (item.k.length > 4) ratedAbilities.push(item); else ratedStats.push(item);
      } else if (isFinite(Number(raw))) {
        numPairs.push([k, Number(raw)]);
      }
    });
  }

  var allRated = ratedStats.concat(ratedAbilities);
  var minScore = Infinity, maxScore = -Infinity;
  allRated.forEach(function(it){
    if(it.score < minScore) minScore = it.score;
    if(it.score > maxScore) maxScore = it.score;
  });
  function calcRatedPct(score){
    if(!isFinite(minScore) || !isFinite(maxScore)) return 100;
    var span = maxScore - minScore;
    if(span <= 0) return 100;
    var raw = ((score - minScore + 1) / (span + 1)) * 100;
    return Math.max(4, Math.min(100, Math.round(raw * 10) / 10));
  }

  var html = '';
  if(ratedStats.length){
    html += ratedStats.map(function(it){
      var pct = calcRatedPct(it.score);
      var cls = rankChipCls(it.tier);
      var hi = it.score === maxScore || it.grade === '优' || it.score >= 17;
      return '<div class="st is-rated"><i>'+esc(it.k)+'</i>'+
        '<div class="bar"><b class="st-bar-'+cls+(hi?' hi':'')+'" style="width:'+pct+'%"></b></div>'+
        '<em class="st-rate-wrap"><span class="st-rate st-rate-'+cls+'">'+esc(it.label)+'</span></em></div>';
    }).join('');
  }
  if(numPairs.length){
    var max = 1;
    numPairs.forEach(function(p){ if(p[1]>max) max=p[1]; });
    html += numPairs.map(function(p){
      var k = p[0], v = p[1], pct = Math.max(2, Math.round(v/max*100));
      var hi = v >= max*0.75;
      return '<div class="st"><i>'+esc(k)+'</i>'+
        '<div class="bar"><b class="'+(hi?'hi':'')+'" style="width:'+pct+'%"></b></div>'+
        '<em>'+fmt(v)+'</em></div>';
    }).join('');
  }
  if(ratedAbilities.length){
    html += '<div class="st-abilities">' + ratedAbilities.map(function(it){
      var pct = calcRatedPct(it.score);
      var cls = rankChipCls(it.tier);
      var hi = it.score === maxScore || it.grade === '优' || it.score >= 17;
      return '<div class="st is-rated is-wide">'+
        '<div class="st-wide-hd"><span class="st-ab-k">'+esc(it.k)+'</span>'+
          '<em class="st-rate-wrap"><span class="st-rate st-rate-'+cls+'">'+esc(it.label)+'</span></em></div>'+
        '<div class="bar"><b class="st-bar-'+cls+(hi?' hi':'')+'" style="width:'+pct+'%"></b></div>'+
      '</div>';
    }).join('') + '</div>';
  }
  return html;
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

/* ---------- FORMS 紧凑版杂志感横向弹簧画廊（与 user 装扮同质感，无嵌套抽屉） ---------- */
var _fmState = {
  items: [],
  stage: null,
  page: 0,
  pageTarget: 0,
  pageVel: 0,
  activeIdx: 0,
  loop: false,
  raf: 0,
  lastTs: 0,
  gesture: null,
  onSelect: null,
  winMove: null,
  winUp: null,
};

function fmGalleryMode(val){
  if(val !== undefined){
    try{ localStorage.setItem('zb_forms_gallery', val ? '1' : '0'); }catch(e){}
    return !!val;
  }
  try{ return localStorage.getItem('zb_forms_gallery') === '1'; }catch(e){ return false; }
}

function fmGalleryDestroy(){
  if(_fmState.raf){
    try{ cancelAnimationFrame(_fmState.raf); }catch(e){}
    _fmState.raf = 0;
  }
  if(_fmState.winMove){
    window.removeEventListener('pointermove', _fmState.winMove);
    _fmState.winMove = null;
  }
  if(_fmState.winUp){
    window.removeEventListener('pointerup', _fmState.winUp);
    window.removeEventListener('pointercancel', _fmState.winUp);
    _fmState.winUp = null;
  }
  _fmState.stage = null;
  _fmState.gesture = null;
  _fmState.onSelect = null;
  _fmState.items = [];
}

function _fmClamp01(x){ return x < 0 ? 0 : (x > 1 ? 1 : x); }
function _fmPad2(n){ return n < 10 ? ('0' + n) : String(n); }
function _fmMod(idx, n){
  if(n <= 0) return 0;
  var r = idx % n;
  return r < 0 ? r + n : r;
}
function _fmDist(i, page, n, loop){
  if(n <= 1) return 0;
  if(!loop) return i - page;
  var x = i - page;
  return x - n * Math.floor((x + n / 2) / n);
}

function _fmRenderFrame(){
  var stage = _fmState.stage;
  var items = _fmState.items;
  var n = items.length;
  if(!stage || !n) return;
  var w = stage.clientWidth || 460;
  var sp = w <= 420 ? 128 : 146;
  var cards = stage.querySelectorAll('.fm-card');
  var bgnums = stage.querySelectorAll('.fm-bgnum');
  var dots = stage.querySelectorAll('#fm-dots u');
  var near = _fmState.loop ? _fmMod(Math.round(_fmState.page), n) : Math.max(0, Math.min(n - 1, Math.round(_fmState.page)));

  for(var i = 0; i < n; i++){
    var d = _fmDist(i, _fmState.page, n, _fmState.loop);
    var ad = Math.abs(d);
    var f = Math.max(0, 1 - ad);

    if(cards[i]){
      var vis = ad < 2.6;
      cards[i].style.display = vis ? '' : 'none';
      if(vis){
        var sc = 1 - 0.14 * Math.min(1, ad);
        cards[i].style.transform = 'translate3d(' + (d * sp).toFixed(2) + 'px,0,0) scale(' + sc.toFixed(4) + ')';
        cards[i].style.zIndex = String(Math.round(f * 100));
        cards[i].style.opacity = String(_fmClamp01(1.12 - ad * 0.42).toFixed(3));
        var glow = cards[i].querySelector('.fm-glow');
        if(glow) glow.style.opacity = String((0.46 * f + 0.06).toFixed(3));
      }
      cards[i].classList.toggle('is-cur', i === _fmState.activeIdx);
    }

    if(bgnums[i]){
      var bo = 0.06 * f;
      bgnums[i].style.opacity = bo > 0.002 ? bo.toFixed(4) : '0';
      if(bo > 0.002){
        bgnums[i].style.transform = 'translate3d(calc(-50% + ' + (d * w * 0.36).toFixed(1) + 'px), -50%, 0)';
      }
    }

    if(dots[i]){
      dots[i].style.width = (6 + 16 * f).toFixed(1) + 'px';
      dots[i].style.opacity = (0.24 + 0.76 * f).toFixed(3);
    }
  }

  var cap = $('fm-cap');
  var it = items[near];
  if(cap && it){
    cap.innerHTML = '<span class="fm-idx">' + _fmPad2(near + 1) + ' / ' + _fmPad2(n) + '</span>'
      + '<b>' + esc(it.name) + '</b>'
      + (it.type ? '<span>· ' + esc(it.type) + '</span>' : '');
  }
}

function _fmStep(ts){
  _fmState.raf = 0;
  if(!_fmState.stage || !_fmState.items.length) return;
  var dt = _fmState.lastTs ? Math.min(0.05, Math.max(0.001, (ts - _fmState.lastTs) / 1000)) : 0.016;
  _fmState.lastTs = ts;

  var dragging = !!(_fmState.gesture && _fmState.gesture.mode === 'h');
  if(!dragging){
    var k = 210, damp = 24;
    var disp = _fmState.pageTarget - _fmState.page;
    var acc = disp * k - _fmState.pageVel * damp;
    _fmState.pageVel += acc * dt;
    _fmState.page += _fmState.pageVel * dt;

    if(Math.abs(disp) < 0.006 && Math.abs(_fmState.pageVel) < 0.015){
      var n = _fmState.items.length;
      var norm = _fmState.loop ? _fmMod(Math.round(_fmState.pageTarget), n) : Math.max(0, Math.min(n - 1, Math.round(_fmState.pageTarget)));
      _fmState.page = norm;
      _fmState.pageTarget = norm;
      _fmState.pageVel = 0;
      _fmState.lastTs = 0;
      _fmRenderFrame();
      if(norm !== _fmState.activeIdx){
        _fmState.activeIdx = norm;
        _fmRenderFrame();
        if(typeof _fmState.onSelect === 'function') _fmState.onSelect(norm);
      }
      return;
    }
  }
  _fmRenderFrame();
  _fmState.raf = requestAnimationFrame(_fmStep);
}

function _fmStartAnim(){
  if(_fmState.raf) return;
  _fmState.lastTs = 0;
  _fmState.raf = requestAnimationFrame(_fmStep);
}

function _fmGoTo(targetPage, instantSwitch){
  var n = _fmState.items.length;
  if(!n) return;
  var t = _fmState.loop ? targetPage : Math.max(0, Math.min(n - 1, targetPage));
  _fmState.pageTarget = t;
  var norm = _fmState.loop ? _fmMod(Math.round(t), n) : Math.max(0, Math.min(n - 1, Math.round(t)));
  if(instantSwitch && norm !== _fmState.activeIdx){
    _fmState.activeIdx = norm;
    if(typeof _fmState.onSelect === 'function') _fmState.onSelect(norm);
  }
  _fmStartAnim();
}

function renderFormsGalleryHtml(forms){
  var n = forms.length;
  var bgnums = '';
  var cards = '';
  var dots = '';
  for(var idx = 0; idx < n; idx++){
    var f = forms[idx];
    bgnums += '<div class="fm-bgnum">' + _fmPad2(idx + 1) + '</div>';
    var imgUrl = f.img ? (typeof imgUrlWithBust === 'function' ? imgUrlWithBust(f.img) : f.img) : '';
    var mediaHtml = imgUrl
      ? '<img class="fm-img" src="' + esc(imgUrl) + '" alt="' + esc(f.name) + '" loading="lazy">'
      : '<div class="fm-ph"><b>' + esc(f.name) + '</b><span>' + esc(f.sub || f.type || '形制') + '</span></div>';
    cards += '<div class="fm-card" data-fidx="' + idx + '">'
      + '<div class="fm-glow"></div>'
      + '<div class="fm-in">'
        + mediaHtml
        + '<div class="fm-tags">'
          + '<span class="fm-tag pr">' + fmt(f.price) + ' CR</span>'
          + (f.rank ? '<span class="fm-tag rk">' + esc(f.rank) + '</span>' : '')
        + '</div>'
        + '<div class="fm-foot"><span class="fm-fn">' + esc(f.name) + '</span><i class="fm-cur-dot"></i></div>'
      + '</div>'
    + '</div>';
    dots += '<u data-fdot="' + idx + '" title="' + esc(f.name) + '"></u>';
  }
  return '<div class="fm-stage" id="fm-stage">'
    + '<div class="fm-amb"></div>'
    + bgnums
    + '<div class="fm-gal">' + cards + '</div>'
    + '<button type="button" class="fm-nav prev" id="fm-prev" aria-label="上一个形制">‹</button>'
    + '<button type="button" class="fm-nav next" id="fm-next" aria-label="下一个形制">›</button>'
    + '<div class="fm-bar"><div class="fm-cap" id="fm-cap"></div><div class="fm-dots" id="fm-dots">' + dots + '</div></div>'
  + '</div>';
}

function fmGalleryMount(stage, forms, curIdx, onSelect){
  fmGalleryDestroy();
  if(!stage || !forms || !forms.length) return;
  var n = forms.length;
  var safeIdx = Math.max(0, Math.min(n - 1, Number(curIdx) || 0));
  _fmState.items = forms;
  _fmState.stage = stage;
  _fmState.page = safeIdx;
  _fmState.pageTarget = safeIdx;
  _fmState.pageVel = 0;
  _fmState.activeIdx = safeIdx;
  _fmState.loop = n >= 3;
  _fmState.onSelect = onSelect;
  _fmRenderFrame();

  var prevBtn = stage.querySelector('#fm-prev');
  var nextBtn = stage.querySelector('#fm-next');
  if(prevBtn) prevBtn.addEventListener('click', function(ev){
    ev.stopPropagation();
    _fmGoTo(Math.round(_fmState.pageTarget) - 1, true);
  });
  if(nextBtn) nextBtn.addEventListener('click', function(ev){
    ev.stopPropagation();
    _fmGoTo(Math.round(_fmState.pageTarget) + 1, true);
  });

  stage.querySelectorAll('#fm-dots u').forEach(function(dot){
    dot.addEventListener('click', function(ev){
      ev.stopPropagation();
      var di = Number(dot.getAttribute('data-fdot'));
      if(!isFinite(di)) return;
      if(_fmState.loop){
        var base = Math.round(_fmState.page);
        var d = _fmDist(di, base, n, true);
        _fmGoTo(base + d, true);
      } else {
        _fmGoTo(di, true);
      }
    });
  });

  stage.addEventListener('pointerdown', function(ev){
    if(ev.button !== 0 && ev.pointerType === 'mouse') return;
    if(ev.target && ev.target.closest && ev.target.closest('.fm-nav, #fm-dots')) return;
    _fmState.gesture = {
      id: ev.pointerId,
      sx: ev.clientX,
      sy: ev.clientY,
      lx: ev.clientX,
      lt: performance.now(),
      vx: 0,
      startPage: _fmState.page,
      mode: '',
      moved: false,
      cardEl: ev.target && ev.target.closest ? ev.target.closest('.fm-card') : null,
    };
    _fmState.pageVel = 0;
  });

  _fmState.winMove = function(ev){
    var g = _fmState.gesture;
    if(!g || ev.pointerId !== g.id) return;
    var dx = ev.clientX - g.sx;
    var dy = ev.clientY - g.sy;
    if(!g.mode){
      if(Math.abs(dx) < 7 && Math.abs(dy) < 7) return;
      if(Math.abs(dx) > Math.abs(dy) * 1.15){
        g.mode = 'h';
        g.moved = true;
        stage.classList.add('dragging');
        _fmStartAnim();
      } else {
        g.mode = 'v';
        return;
      }
    }
    if(g.mode !== 'h') return;
    var w = stage.clientWidth || 460;
    var sp = w <= 420 ? 128 : 146;
    var now = performance.now();
    var dt = Math.max(4, now - g.lt);
    g.vx = (ev.clientX - g.lx) / dt;
    g.lx = ev.clientX;
    g.lt = now;
    var nextP = g.startPage - dx / sp;
    if(!_fmState.loop){
      if(nextP < 0) nextP = nextP * 0.35;
      else if(nextP > n - 1) nextP = (n - 1) + (nextP - (n - 1)) * 0.35;
    }
    _fmState.page = nextP;
    _fmState.pageTarget = nextP;
    _fmRenderFrame();
  };

  _fmState.winUp = function(ev){
    var g = _fmState.gesture;
    if(!g || ev.pointerId !== g.id) return;
    _fmState.gesture = null;
    stage.classList.remove('dragging');
    if(g.mode === 'h'){
      var throwPages = -g.vx * 0.35;
      var target = Math.round(_fmState.page + throwPages);
      _fmGoTo(target, false);
    } else if(!g.moved && g.cardEl){
      var ci = Number(g.cardEl.getAttribute('data-fidx'));
      if(isFinite(ci)){
        if(_fmState.loop){
          var base = Math.round(_fmState.page);
          var d = _fmDist(ci, base, n, true);
          _fmGoTo(base + d, true);
        } else {
          _fmGoTo(ci, true);
        }
      }
    }
  };

  window.addEventListener('pointermove', _fmState.winMove);
  window.addEventListener('pointerup', _fmState.winUp);
  window.addEventListener('pointercancel', _fmState.winUp);
}

function renderFormsTableHtml(forms, d){
  return '<table class="form-tbl"><thead><tr><th>形制</th><th>类型</th><th>层级</th><th>价格</th><th></th></tr></thead><tbody>'+
    forms.map(function(f){
      var cur = (f.entryIndex === d.i) || (f.entryIndex == null && f.name === d.form);
      return '<tr class="'+(cur?'cur':'')+'" data-i="'+f.entryIndex+'"'+
          (cur ? '' : ' title="点一下切到这个形制"')+'>'+
        '<td class="n">'+esc(f.name)+'</td>'+
        '<td>'+esc(f.type||'—')+'</td>'+
        '<td>'+(f.rank ? '<span class="chip '+rankChipCls(f.rank)+'">'+esc(f.rank)+'</span>' : '—')+'</td>'+
        '<td>'+fmt(f.price)+'</td>'+
        '<td>'+(cur ? '<span class="chip acc">当前</span>' : '<span class="dim">切换 ›</span>')+'</td>'+
      '</tr>';
    }).join('')+
  '</tbody></table>';
}

function openDetail(target, anchor){
  hideUnitTip();
  fmGalleryDestroy();
  state.anchor = anchor || null;
  var d, i = null;
  if(target && typeof target === 'object'){
    d = target;
    i = d.i != null ? d.i : null;
  } else {
    i = Number(target);
    try{ d = ZB.detail(i); }catch(e){ toast('读取失败：'+e.message,'err'); return; }
  }

  var av = (d.forms || []).filter(function(f){ return f.available; });
  var hasMultiForms = av.length > 1;

  $('sh-body').innerHTML =
    '<div id="sh-sec-id"></div>'+
    '<div id="sh-sec-bg"></div>'+
    '<div id="sh-sec-img"></div>'+
    '<div id="sh-sec-stats"></div>'+
    '<div id="sh-sec-keys"></div>'+
    (hasMultiForms
      ? '<div class="sect" id="sh-sec-forms">'+
          '<h4 class="fm-hd">FORMS <span class="dim">'+av.length+' 个形制</span>'+
            '<label class="fm-sw" title="切换为杂志画廊式形制选择器"><input type="checkbox" id="fm-gal-sw"'+(fmGalleryMode()?' checked':'')+'>画廊</label>'+
          '</h4>'+
          '<div id="sh-forms-body"></div>'+
        '</div>'
      : '')+
    '<div id="sh-sec-refit"></div>'+
    '<div id="sh-sec-full"></div>'+
    '<div id="sh-sec-cp"></div>';

  function renderDynamicSections(curD, curI){
    d = curD;
    i = curI;
    state.detail = d;

    var sourceKey = d.refitKey || d.name;
    var baseUnitName = d.baseName || d.name;
    var refitPicks = {};
    if(d.refitPicks && typeof d.refitPicks === 'object'){
      Object.keys(d.refitPicks).forEach(function(k){
        var v = d.refitPicks[k];
        refitPicks[k] = Array.isArray(v) ? v.slice() : v;
      });
    }

    $('sh-name').textContent = baseUnitName;
    var ipName = d.work ? String(d.work).trim() : '';
    $('sh-form').textContent = ipName || '未知IP';
    $('sh-form').className = 'chip ' + (ipName ? 'acc' : 'sec');

    var rankCls = rankChipCls(d.rank);

    function renderIdSection(){
      $('sh-sec-id').innerHTML = '<div class="sect"><h4>IDENTITY</h4><div class="row" style="gap:5px">'+
        '<span class="chip acc">'+esc(d.type)+'</span>'+
        (d.sub ? '<span class="chip">'+esc(d.sub)+'</span>' : '')+
        (d.rank ? '<span class="chip '+rankCls+'" title="兵种层级">'+esc(d.rank)+'</span>' : '')+
        (d.unique ? '<span class="chip amber" title="唯一单位：同时仅可持有 1 个">唯一</span>' : '')+
        '<span class="chip amber">'+fmt(d.price)+' CR'+(d.refitCost > 0 ? (' (含改装 +'+fmt(d.refitCost)+')') : '')+'</span>'+
        (d.body ? '<span class="chip">'+esc(d.body)+'</span>' : '')+
      '</div></div>';
    }
    renderIdSection();

    $('sh-sec-bg').innerHTML = d.bg
      ? '<div class="sect"><h4>BRIEFING</h4><div class="prose">'+esc(d.bg)+'</div></div>'
      : '';

    var imgList = detailImgItems(d);
    if(imgList.length){
      $('sh-sec-img').innerHTML = '<div class="sect" id="sh-img-sect"><h4 class="img-hd">APPEARANCE'+
        '<button type="button" class="img-ref" id="btn-img-refresh" title="刷新图例" aria-label="刷新图例">↻</button></h4>'+
        '<div id="sh-img-wrap">'+renderDetailImgs(d, 0)+'</div>'+
      '</div>';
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
    } else {
      $('sh-sec-img').innerHTML = '';
    }

    function renderStatsSection(){
      var hasRatings = Array.isArray(d.ratings) && d.ratings.length > 0;
      var hasNumStats = d.stats && Object.keys(d.stats).length > 0;
      if(hasRatings || hasNumStats){
        var rb = d.refitBonus || {};
        var rKeys = Object.keys(rb);
        var rNote = rKeys.length ? ('<div class="note" style="margin-top:4px;color:var(--cool)">改装数值联动：'
          + rKeys.map(function(k){
              var b = rb[k];
              var sgn = b.delta >= 0 ? '+' : '';
              return esc(k) + ' ' + sgn + fmt(b.delta) + (b.pct ? (' ('+(b.pct>0?'+':'')+b.pct+'%)') : '') + ' → ' + fmt(b.after);
            }).join(' · ') + '</div>') : '';
        var wb = d.warBonus || {};
        var wKeys = Object.keys(wb);
        var wNote = wKeys.length ? ('<div class="note" style="margin-top:4px;color:var(--acc)">神国战争赐福生效中：'
          + wKeys.map(function(k){ return esc(k) + ' +' + wb[k].pct + '%(原' + fmt(wb[k].base) + ')'; }).join(' · ') + '</div>') : '';
        $('sh-sec-stats').innerHTML = '<div class="sect"><h4>PARAMETERS</h4><div class="stats">'+statBars(d.stats, d.ratings)+'</div>'+rNote+wNote+'</div>';
      } else {
        $('sh-sec-stats').innerHTML = '';
      }
    }
    renderStatsSection();

    if(d.keys && d.keys.length){
      var need = d.keysNeeded || [];
      $('sh-sec-keys').innerHTML = '<div class="sect"><h4>KEYS <span class="dim">世界书触发词</span></h4>'+
        '<div class="row" style="gap:4px">'+
          d.keys.map(function(k){
            var on = need.indexOf(k) >= 0;
            return '<span class="chip'+(on?' amber':'')+'"'+(on?' title="名字里没有，需要额外提及"':'')+'>'+esc(k)+'</span>';
          }).join('')+
          (need.length ? '<button class="btn mini" id="btn-copy-keys">⧉ 复制关键词</button>' : '')+
        '</div></div>';
      if($('btn-copy-keys')){
        $('btn-copy-keys').addEventListener('click', function(){
          var txt = (d.keysNeeded || []).join('、');
          if(!txt){ toast('这条不需要额外关键词','info'); return; }
          copyText(txt);
          toast('已复制：'+txt,'ok');
        });
      }
    } else {
      $('sh-sec-keys').innerHTML = '';
    }

    var fullHtml = d.content
      ? '<div class="sect"><h4>FULL RECORD</h4><div class="prose">'+esc(d.content)+'</div></div>'
      : '';
    if(d.sharedEntry && d.sharedEntry.content){
      fullHtml += '<div class="sect"><details class="shared-base-fold">'+
        '<summary style="cursor:pointer;font-size:12px;font-weight:600;color:var(--ink2);letter-spacing:.04em;user-select:none">'+
          'SHARED BASE <span class="dim">形制通用基座 · '+esc(d.sharedEntry.name || ((d.family || '')+'·共用设定'))+'（点击展开）</span>'+
        '</summary>'+
        '<div class="prose" style="margin-top:8px">'+esc(d.sharedEntry.content)+'</div>'+
      '</details></div>';
    }
    $('sh-sec-full').innerHTML = fullHtml;

    var L = ZB.ledger();
    var ownedExact = L.roster.filter(function(r){ return r.name === sourceKey; });
    var ownedExactQty = ownedExact.length ? (Number(ownedExact[0].qty) || 0) : 0;
    var ownedExactPrice = ownedExact.length ? (Number(ownedExact[0].price) || 0) : (Number(d.price) || 0);
    var ownedBaseAny = L.roster.filter(function(r){ return r.name === baseUnitName || r.baseName === baseUnitName; });
    var isUnique = !!d.unique;
    var uniqueOwned = isUnique && ownedBaseAny.length > 0;
    var canRecruit = i != null || !!d.custom;
    if(typeof cpArmed === 'object') cpArmed.recruit = 0;
    $('sh-sec-cp').innerHTML = (canRecruit && !uniqueOwned && d.price > 0)
      ? '<div id="rec-cp-slot" class="cp-inline-slot" style="margin-top:10px"></div>'
      : '';

    var orgBtnsHtml = '';
    if(canRecruit && !uniqueOwned && !isUnique && d.org){
      var orgItems = [];
      if(d.org.battalion > 0) orgItems.push(['营', d.org.battalion]);
      if(d.org.brigade > 0) orgItems.push(['旅', d.org.brigade]);
      if(d.org.army > 0) orgItems.push(['集团军', d.org.army]);
      if(orgItems.length){
        orgBtnsHtml = '<div class="org-picks" style="display:inline-flex;gap:4px;align-items:center">' +
          orgItems.map(function(it){
            return '<button type="button" class="btn mini org-pick" data-org-n="'+it[1]+'" title="一键填入 1 '+it[0]+'（'+fmt(it[1])+'）">'+it[0]+'</button>';
          }).join('') +
        '</div>';
      }
    }

    $('sh-act').innerHTML =
      (canRecruit
        ? (uniqueOwned
            ? '<button class="btn" id="btn-buy" disabled title="唯一单位，当前编制已持有">已持有</button>'+
              (i!=null ? '<button class="btn" id="btn-cart-add" disabled title="唯一单位，当前编制已持有">已持有</button>' : '')
            : '<div class="qty"><button id="q-dn" aria-label="减少数量"'+(isUnique?' disabled':'')+'>−</button><input id="q-n" value="1"'+(isUnique?' max="1" readonly':' max="99999"')+' aria-label="招募数量"><button id="q-up" aria-label="增加数量"'+(isUnique?' disabled':'')+'>+</button></div>'+
              orgBtnsHtml+
              '<button class="btn pri" id="btn-buy">'+(i!=null?'招募':'增招')+' · <span id="buy-pr">'+fmt(d.price)+'</span> CR</button>'+
              '<span id="rec-cp-meta"></span>'+
              (i!=null ? '<button class="btn" id="btn-cart-add" title="加入待命序列，稍后统一整编">＋ 待命</button>' : ''))
        : '<span class="chip sec">仅查看已收录摘要</span>')+
      '<button class="btn" id="btn-refit-conv" style="display:none" title="将编制中现有该配置单位按差价改装为当前所选方案"></button>'+
      '<span class="spacer" style="flex:1"></span>'+
      '<span class="chip">余额 '+fmt(L.money)+' CR</span>'+
      (ownedExactQty > 0 ? '<button class="btn dang" id="btn-sell">遣散 1</button>' : '');

    var qn = $('q-n');
    var qMax = isUnique ? 1 : 99999;
    function qv(){
      if(!qn) return 1;
      var n = parseInt(qn.value,10); if(!n||n<1) n=1; if(n>qMax) n=qMax; qn.value=n; return n;
    }
    function syncConvertBtn(){
      var convBtn = $('btn-refit-conv');
      if(!convBtn) return;
      var curKey = d.refitKey || baseUnitName;
      if(ownedExactQty > 0 && i != null && curKey !== sourceKey){
        var take = Math.min(qv(), ownedExactQty);
        var diff = ((Number(d.price) || 0) - ownedExactPrice) * take;
        var diffTxt = diff === 0 ? '0 CR' : ((diff > 0 ? '+' : '−') + fmt(Math.abs(diff)) + ' CR');
        convBtn.textContent = '改装在役 ×' + take + ' (' + diffTxt + ')';
        convBtn.style.display = '';
      } else {
        convBtn.style.display = 'none';
      }
    }
    function syncRecPrice(rollFrom){
      if(canRecruit && !uniqueOwned){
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
      syncConvertBtn();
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

    function fmtRefitStatPills(st){
      if(!st || typeof st !== 'object') return '';
      var ks = Object.keys(st);
      if(!ks.length) return '';
      return '<div class="refit-opt-stats">' + ks.map(function(k){
        var o = st[k];
        if(!o) return '';
        var bits = [];
        if(o.add) bits.push((o.add > 0 ? '+' : '−') + fmt(Math.abs(o.add)));
        if(o.pct) bits.push((o.pct > 0 ? '+' : '−') + Math.abs(o.pct) + '%');
        if(!bits.length) return '';
        var neg = (o.add < 0 || (!o.add && o.pct < 0));
        return '<span class="refit-stat-pill'+(neg?' neg':'')+'">'+esc(k)+' '+bits.join(' / ')+'</span>';
      }).join('') + '</div>';
    }

    function renderRefitSection(){
      var box = $('sh-sec-refit');
      if(!box) return;
      var slots = Array.isArray(d.refits) ? d.refits : [];
      if(!slots.length || i == null){
        box.innerHTML = '';
        return;
      }
      var sumBar = (d.isRefit || d.refitCost > 0)
        ? '<div class="refit-sum-bar"><span>已选改装：<b>'+esc(d.refitSummary || '自定义')+'</b> · 单车加价 <b>+'+fmt(d.refitCost || 0)+' CR</b></span>'+
          '<button type="button" class="refit-reset" id="btn-refit-reset">恢复标配</button></div>'
        : '';
      var html = '<div class="sect"><h4>MODULAR REFIT <span class="dim">载具 / 单位改装 · 单车加价</span></h4><div class="refit-wrap">' +
        slots.map(function(sl, si){
          var isMulti = sl.mode === 'multi';
          var sk = sl.slotKey || sl.title;
          var curVal = Object.prototype.hasOwnProperty.call(refitPicks, sk)
            ? refitPicks[sk]
            : (sk !== sl.title ? refitPicks[sl.title] : undefined);
          var optsHtml = (sl.options || []).map(function(opt, oi){
            var on = false;
            if(isMulti){
              on = Array.isArray(curVal) && (curVal.indexOf(opt.label) >= 0 || curVal.indexOf(oi) >= 0);
            } else {
              on = curVal === undefined ? !!opt.isDefault : (curVal === opt.label || curVal === oi);
            }
            var prHtml = (opt.isDefault && !opt.cost)
              ? '<span class="refit-opt-pr std">标配</span>'
              : '<span class="refit-opt-pr">'+(opt.cost > 0 ? ('+'+fmt(opt.cost)+' CR') : '免费')+'</span>';
            var effHtml = opt.effect ? '<span class="refit-opt-eff">'+esc(opt.effect)+'</span>' : '';
            return '<button type="button" class="refit-opt'+(on?' on':'')+'" data-rsi="'+si+'" data-roi="'+oi+'">'+
              '<span class="refit-opt-main"><span class="refit-opt-lbl">'+esc(opt.label)+'</span>'+fmtRefitStatPills(opt.stats)+effHtml+'</span>'+
              prHtml+
            '</button>';
          }).join('');
          var scopeBadge = (sl.scope === 'shared' && sl.scopeTarget)
            ? '<span class="refit-slot-scope">'+esc(sl.scopeTarget)+'共同</span>'
            : '';
          return '<div class="refit-slot">'+
            '<div class="refit-slot-hd"><span>'+esc(sl.title)+'</span>'+scopeBadge+'<span class="refit-slot-mode">· '+(isMulti?'多选':'单选')+'</span></div>'+
            '<div class="refit-grid">'+optsHtml+'</div>'+
          '</div>';
        }).join('') +
        sumBar +
      '</div></div>';
      box.innerHTML = html;

      box.querySelectorAll('.refit-opt[data-rsi]').forEach(function(btn){
        btn.addEventListener('click', function(){
          var si = Number(btn.getAttribute('data-rsi'));
          var oi = Number(btn.getAttribute('data-roi'));
          var sl = slots[si];
          if(!sl) return;
          var sk = sl.slotKey || sl.title;
          var opt = sl.options && sl.options[oi];
          if(!opt) return;
          if(sk !== sl.title && Object.prototype.hasOwnProperty.call(refitPicks, sl.title)){
            delete refitPicks[sl.title];
          }
          if(sl.mode === 'multi'){
            var rawArr = Array.isArray(refitPicks[sk]) ? refitPicks[sk] : [];
            var arr = [];
            for(var j=0;j<rawArr.length;j+=1){
              var rv = rawArr[j];
              var lbl = (typeof rv === 'number' && sl.options[rv]) ? sl.options[rv].label : String(rv);
              if(lbl && arr.indexOf(lbl) < 0) arr.push(lbl);
            }
            var pos = arr.indexOf(opt.label);
            if(pos >= 0) arr.splice(pos, 1);
            else arr.push(opt.label);
            if(arr.length) refitPicks[sk] = arr;
            else delete refitPicks[sk];
          } else {
            if(opt.isDefault) delete refitPicks[sk];
            else refitPicks[sk] = opt.label;
          }
          applyRefitPreview();
        });
      });
      var rst = $('btn-refit-reset');
      if(rst){
        rst.addEventListener('click', function(){
          refitPicks = {};
          applyRefitPreview();
        });
      }
    }

    function applyRefitPreview(){
      if(i == null || !ZB || !ZB.refit || typeof ZB.refit.preview !== 'function') return;
      var pv = ZB.refit.preview(i, refitPicks);
      if(!pv || !pv.ok) return;
      d.price = pv.price;
      d.refitCost = pv.refitCost;
      d.isRefit = pv.isRefit;
      d.refitKey = pv.key;
      d.refitSummary = pv.summary;
      d.refitBonus = pv.refitBonus;
      d.warBonus = pv.warBonus;
      d.stats = pv.stats;
      d.basePower = pv.basePower;
      d.power = pv.power;
      d.powerBreakdown = pv.powerBreakdown;
      renderIdSection();
      renderStatsSection();
      renderRefitSection();
      syncRecPrice();
      syncRecStrip();
    }

    renderRefitSection();
    syncConvertBtn();

    if($('btn-refit-conv')){
      $('btn-refit-conv').addEventListener('click', function(){
        var take = Math.min(qv(), ownedExactQty);
        if(!(take > 0)) return;
        var res = ZB.refit.convert(sourceKey, refitPicks, take);
        if(!res || !res.ok){ toast((res && res.msg) || '改装失败', 'err'); return; }
        var dTxt = res.totalDiff === 0 ? '差价 0 CR'
          : (res.totalDiff > 0 ? ('−' + fmt(res.totalDiff) + ' CR') : ('+' + fmt(Math.abs(res.totalDiff)) + ' CR'));
        toast('已改装 ' + res.qty + ' × ' + res.toKey + '（' + dTxt + '）', 'ok');
        refreshCash(); renderRoster(); closeSheet(); search();
      });
    }

    if(canRecruit && !uniqueOwned){
      syncRecStrip();
      $('q-dn').addEventListener('click', function(){ qn.value = Math.max(1, qv()-1); syncRecPrice(); });
      $('q-up').addEventListener('click', function(){ qn.value = Math.min(qMax, qv()+1); syncRecPrice(); });
      qn.addEventListener('change', function(){ qv(); syncRecPrice(); });
      $('sh-act').querySelectorAll('.org-pick[data-org-n]').forEach(function(btn){
        btn.addEventListener('click', function(){
          var n = parseInt(btn.getAttribute('data-org-n'), 10);
          if(!n || n < 1) return;
          qn.value = String(Math.min(qMax, n));
          syncRecPrice();
        });
      });

      $('btn-buy').addEventListener('click', function(){
        var n = qv();
        var useRate = (typeof cpArmed === 'object') ? cpArmed.recruit : 0;
        var r = i != null ? ZB.recruit(i, n, useRate, refitPicks) : ZB.recruitByName(d.name, n, useRate, refitPicks);
        if(!r.ok){ toast(r.msg,'err'); return; }
        if(typeof cpArmed === 'object') cpArmed.recruit = 0;
        if(typeof syncCouponBadge === 'function') syncCouponBadge();
        toast('已招募 '+n+' × '+(r.name || d.name)+'（-'+fmt(r.cost)+' CR）','ok');
        refreshCash(); renderRoster(); closeSheet(); search();
      });
      if($('btn-cart-add')){
        $('btn-cart-add').addEventListener('click', function(){
          var n = qv();
          addToCart(baseUnitName, n, { bump:true, refitPicks: refitPicks });
          closeSheet();
        });
      }
    }
    if(ownedExactQty > 0){
      $('btn-sell').addEventListener('click', function(){
        var r = ZB.refund(sourceKey, 1);
        if(!r.ok){ toast(r.msg,'err'); return; }
        toast('已遣散 1 × '+sourceKey+'（+'+fmt(r.refund)+' CR）','ok');
        refreshCash(); renderRoster(); closeSheet(); search();
      });
    }
  }

  function switchFormHot(entryIdx){
    if(entryIdx == null || entryIdx === i) return;
    var nextD;
    try{ nextD = ZB.detail(entryIdx); }catch(e){ toast('读取失败：'+e.message,'err'); return; }
    renderDynamicSections(nextD, entryIdx);
    // 同步表格高亮行（当处于表格模式时）
    var bodyEl = $('sh-forms-body');
    if(bodyEl && !fmGalleryMode()){
      bodyEl.querySelectorAll('.form-tbl tbody tr[data-i]').forEach(function(tr){
        var ti = Number(tr.dataset.i);
        var isCur = ti === entryIdx;
        tr.classList.toggle('cur', isCur);
        tr.title = isCur ? '' : '点一下切到这个形制';
        var lastTd = tr.lastElementChild;
        if(lastTd) lastTd.innerHTML = isCur ? '<span class="chip acc">当前</span>' : '<span class="dim">切换 ›</span>';
      });
    }
  }

  function renderFormsBody(){
    var bodyEl = $('sh-forms-body');
    if(!bodyEl || !hasMultiForms) return;
    fmGalleryDestroy();
    var useGal = fmGalleryMode();
    if(useGal){
      bodyEl.innerHTML = renderFormsGalleryHtml(av);
      var curPos = 0;
      for(var k = 0; k < av.length; k++){
        if(av[k].entryIndex === i || (av[k].entryIndex == null && av[k].name === d.form)){ curPos = k; break; }
      }
      fmGalleryMount($('fm-stage'), av, curPos, function(selIdx){
        var f = av[selIdx];
        if(f && f.entryIndex != null) switchFormHot(f.entryIndex);
      });
    } else {
      bodyEl.innerHTML = renderFormsTableHtml(av, d);
      bodyEl.querySelectorAll('.form-tbl tbody tr[data-i]').forEach(function(tr){
        tr.addEventListener('click', function(){
          var idx = Number(tr.dataset.i);
          if(idx === i) return;
          switchFormHot(idx);
        });
      });
    }
  }

  renderDynamicSections(d, i);
  if(hasMultiForms){
    renderFormsBody();
    var sw = $('fm-gal-sw');
    if(sw){
      sw.addEventListener('change', function(){
        fmGalleryMode(sw.checked);
        renderFormsBody();
      });
    }
  }

  placeSheet(state.anchor);
}

if(typeof closeSheet === 'function' && !closeSheet._fmWrapped){
  var _fmOrigCloseSheet = closeSheet;
  closeSheet = function(){
    fmGalleryDestroy();
    return _fmOrigCloseSheet.apply(this, arguments);
  };
  closeSheet._fmWrapped = true;
}
