/* ========================================================
   4. 检索
   ======================================================== */
var searchTimer = null;
function bindSearch(){
  ['q','f-work','f-type','f-min','f-max','f-sort','f-afford'].forEach(function(id){
    var el = $(id);
    var ev = (el.tagName==='INPUT' && el.type==='text') ? 'input' : 'change';
    el.addEventListener(ev, function(){
      if(id==='q'){ clearTimeout(searchTimer); searchTimer = setTimeout(function(){ state.page=0; search(); }, 180); }
      else { state.page=0; search(); }
    });
  });
  $('btn-reset').addEventListener('click', function(){
    $('q').value=''; $('f-work').value=''; $('f-type').value='';
    $('f-min').value=''; $('f-max').value=''; $('f-sort').value='price-asc'; $('f-afford').checked=false;
    state.page=0; search();
  });
}

function currentQuery(){
  return {
    q: $('q').value.trim(),
    work: $('f-work').value,
    type: $('f-type').value,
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
  var res;
  try{ res = ZB.search(currentQuery()); }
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
    // 空结果分两种：本来就没筛选 → 单位库空；筛过一轮 → 条件太窄。
    // 后者直接把「清除全部条件」递到手上，别让人去翻抽屉。
    var q = currentQuery();
    var narrowed = !!(q.q || q.work || q.type || q.min != null || q.max != null || q.afford);
    list.innerHTML = narrowed
      ? stateBlock('filtered', '没有符合条件的单位',
          '当前条件筛掉了全部单位，放宽一点再看。',
          '<button class="btn" data-clr="all" id="btn-empty-reset">清除全部条件</button>')
      : stateBlock('empty', '单位库还是空的',
          '世界书里还没解析出单位。确认《AAA异世界单位招募》已导入并勾选为全局。', '');
    var er = $('btn-empty-reset');
    if(er) er.addEventListener('click', function(){
      $('q').value=''; $('f-work').value=''; $('f-type').value='';
      $('f-min').value=''; $('f-max').value=''; $('f-sort').value='price-asc'; $('f-afford').checked=false;
      state.page=0; search();
    });
    $('pager').innerHTML='';
    return;
  }

  var cartNames = {};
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
          '</div>'+
          '<div class="c-meta">'+esc(u.work)+' · '+esc(u.family)+'</div>'+
          (u.bg ? '<div class="c-bg">'+esc(u.bg)+'</div>' : '')+
        '</div>'+
        '<div class="c-val">'+
          '<span class="c-power"><i>战力</i>'+(u.power?fmt(u.power):'—')+'</span>'+
          '<span class="c-price">'+fmt(u.price)+' CR</span>'+
        '</div>'+
      '</div>'+
      '<span class="c-add'+(inCart?' in':'')+'" data-add="'+esc(u.name)+'" title="加入购物车'+(inCart?'（已在车内 '+inCart+'）':'')+'">'+(inCart?'✓':'＋')+'</span>'+
    '</div>';
  }).join('');

  list.querySelectorAll('.card').forEach(function(el){
    el.addEventListener('click', function(ev){
      if(ev.target && ev.target.classList && ev.target.classList.contains('c-add')) return;
      openDetail(Number(el.dataset.i), el);
    });
  });
  list.querySelectorAll('.c-add').forEach(function(b){
    b.addEventListener('click', function(ev){
      ev.stopPropagation();
      ev.preventDefault();
      addToCart(b.dataset.add, 1, { bump:true });
    });
  });

  // 页数必须用「本次请求的」pageSize 算。引擎只回 total/offset/items，
  // 用 res.pageSize 会得到 NaN，页码永远卡在第一页。
  var pages = Math.max(1, Math.ceil(res.total/state.pageSize));
  $('pager').innerHTML =
    '<button class="btn" '+(state.page<=0?'disabled':'')+' data-p="-1">‹ 上一页</button>'+
    '<span>第 <b>'+(state.page+1)+'</b> / '+pages+' 页 · 共 '+fmt(res.total)+' 条</span>'+
    '<button class="btn" '+(state.page>=pages-1?'disabled':'')+' data-p="1">下一页 ›</button>';
  $('pager').querySelectorAll('button').forEach(function(b){
    b.addEventListener('click', function(){
      state.page = Math.max(0, Math.min(pages-1, state.page + Number(b.dataset.p)));
      search();
      $('term').scrollIntoView({behavior:'smooth', block:'start'});
    });
  });
}

/* ========================================================
   5. 详情面板
   ======================================================== */
function statBars(stats){
  // 引擎返回的是 {属性名: 数值} 键值对象；这里同时兼容 [{k,v}] / {key,value} 形态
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

  var rankCls = d.rank ? ({ '终焉':'red', '禁忌':'red', '灾厄':'red', '神话':'vio', '史诗':'vio', '王牌':'amber', '精锐':'acc2' }[d.rank] || 'sec') : '';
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
  // 外观参考：条目正文里贴的图片直链。地址由引擎 extractImages 清洗过，
  // 这里再走一遍 esc 防引号截断，只认 http(s)。
  if(d.imgs && d.imgs.length){
    h += '<div class="sect"><h4>APPEARANCE <span class="dim">外观参考</span></h4>'+
      // 只有一张图走 solo：让它按自己的比例撑满这块区域；多图还是紧凑换行
      '<div class="img-cv'+(d.imgs.length === 1 ? ' solo' : '')+'">'+d.imgs.map(function(u,k){
        return '<span class="img-box" data-k="'+k+'"><img src="'+esc(u)+'" alt="外观 '+esc(d.name)+' '+k+'" loading="lazy" referrerpolicy="no-referrer"></span>';
      }).join('')+'</div>'+
    '</div>';
  }
  if(d.stats && Object.keys(d.stats).length){
    var wb = d.warBonus || {};
    var wKeys = Object.keys(wb);
    var wNote = wKeys.length ? ('<div class="note" style="margin-top:4px;color:var(--acc)">神国战争赐福生效中：'
      + wKeys.map(function(k){ return esc(k) + ' +' + wb[k].pct + '%(原' + fmt(wb[k].base) + ')'; }).join(' · ') + '</div>') : '';
    h += '<div class="sect"><h4>PARAMETERS</h4><div class="stats">'+statBars(d.stats)+'</div>'+wNote+'</div>';
  }
  if(d.body){
    // 正文里可能含完整属性面板块，这里给结构化摘要即可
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

  // FORMS：整个家族的形制对比表（原来的「形制图谱」整页搬到了这里）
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

  // 全文
  if(d.content){
    h += '<div class="sect"><h4>FULL RECORD</h4><div class="prose">'+esc(d.content)+'</div></div>';
  }

  $('sh-body').innerHTML = h;
  // 图片真的挂了才挂 .bad：只认 error 事件，不给假成功留退路
  $('sh-body').querySelectorAll('.img-box img').forEach(function(im){
    im.addEventListener('error', function(){
      var box = im.parentNode;
      if(box) box.classList.add('bad');
      im.style.display = 'none';
    });
  });
  $('sh-body').querySelectorAll('.form-tbl tbody tr[data-i]').forEach(function(tr){
    tr.addEventListener('click', function(){
      var idx = Number(tr.dataset.i);
      if(idx === i) return;
      openDetail(idx, state.anchor);
    });
  });

  // 底部操作
  var L = ZB.ledger();
  var owned = L.roster.filter(function(r){ return r.name===d.name; });
  var canRecruit = i != null || !!d.custom;
  $('sh-act').innerHTML =
    (canRecruit
      ? '<div class="qty"><button id="q-dn" aria-label="减少数量">−</button><input id="q-n" value="1" aria-label="招募数量"><button id="q-up" aria-label="增加数量">+</button></div>'+
        '<button class="btn pri" id="btn-buy">'+(i!=null?'招募':'增招')+' · '+fmt(d.price)+' CR</button>'+
        (i!=null ? '<button class="btn" id="btn-cart-add" title="加入购物车，稍后统一结算">＋ 购物车</button>' : '')
      : '<span class="chip sec">仅查看已收录摘要</span>')+
    '<span class="spacer" style="flex:1"></span>'+
    '<span class="chip">余额 '+fmt(L.money)+' CR</span>'+
    (owned.length ? '<button class="btn dang" id="btn-sell">遣散 1</button>' : '');

  if(canRecruit){
    var qn = $('q-n');
    function qv(){ var n = parseInt(qn.value,10); if(!n||n<1) n=1; if(n>999) n=999; qn.value=n; return n; }
    $('q-dn').addEventListener('click', function(){ qn.value = Math.max(1, qv()-1); });
    $('q-up').addEventListener('click', function(){ qn.value = Math.min(999, qv()+1); });
    qn.addEventListener('change', qv);

    $('btn-buy').addEventListener('click', function(){
      var n = qv();
      var r = i != null ? ZB.recruit(i, n) : ZB.recruitByName(d.name, n);
      if(!r.ok){ toast(r.msg,'err'); return; }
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
