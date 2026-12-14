/* ========================================================
   22. 招募档案 · 图鉴橱窗视图（1列 / 2列 / 图鉴）与「有图」筛选
   ======================================================== */
(function(){
  var _origCurrentQuery = typeof currentQuery === 'function' ? currentQuery : null;
  var _origResetFilters = typeof _resetSearchFilters === 'function' ? _resetSearchFilters : null;
  var _origSearch = typeof search === 'function' ? search : null;

  function normCols(cols){
    var n = Number(cols);
    return (n === 2 || n === 3) ? n : 1;
  }

  applyRecruitCols = function(cols){
    var prev = normCols(state.recCols);
    var c = normCols(cols);
    state.recCols = c;
    var listEl = $('list');
    if(listEl){
      listEl.classList.toggle('cols-2', c === 2);
      listEl.classList.toggle('cols-grid', c === 3);
    }
    var sw = $('rec-layout-sw');
    if(sw){
      sw.querySelectorAll('.rec-lbtn').forEach(function(b){
        var on = normCols(b.getAttribute('data-cols')) === c;
        b.classList.toggle('on', on);
        b.setAttribute('aria-pressed', on ? 'true' : 'false');
      });
    }
    try{ localStorage.setItem('zb_rec_cols', String(c)); }catch(e){}
    if(HOST_OK && ((prev === 3) !== (c === 3))){
      if(typeof hideUnitTip === 'function') hideUnitTip();
      search();
    }
  };

  if(_origCurrentQuery){
    currentQuery = function(){
      var qObj = _origCurrentQuery();
      qObj.hasImg = !!($('f-has-img') && $('f-has-img').checked);
      return qObj;
    };
  }

  if(_origResetFilters){
    _resetSearchFilters = function(){
      if($('f-has-img')) $('f-has-img').checked = false;
      _origResetFilters();
    };
  }

  function renderGalleryCards(items, cartNames){
    return items.map(function(u){
      var inCart = cartNames[u.name];
      var imgUrl = u.img ? (typeof imgUrlWithBust === 'function' ? imgUrlWithBust(u.img) : u.img) : '';
      var rCls = typeof rankChipCls === 'function' ? rankChipCls(u.rank) : '';
      return '<div class="gcard" data-i="'+u.i+'" data-name="'+esc(u.name)+'">'+
        '<div class="gc-stage">'+
          (imgUrl
            ? '<img class="gc-img" src="'+esc(imgUrl)+'" alt="'+esc(u.name)+'" loading="lazy" decoding="async" referrerpolicy="no-referrer" onerror="this.style.display=\'none\';if(this.nextElementSibling)this.nextElementSibling.style.display=\'flex\'">'+
              '<div class="gc-ph" style="display:none"><span class="gc-dia">◇</span><b>'+esc(u.name)+'</b><span>'+esc(u.work)+'</span></div>'
            : '<div class="gc-ph"><span class="gc-dia">◇</span><b>'+esc(u.name)+'</b><span>'+esc(u.work)+'</span></div>')+
          '<div class="gc-badges">'+
            '<div class="gc-badges-l">'+
              (u.rank ? '<span class="gc-pill'+(rCls ? ' gc-r-'+rCls : '')+'">'+esc(u.rank)+'</span>' : '')+
              (u.formN>1 ? '<span class="gc-pill gc-r-vio">'+u.formN+' 形制</span>' : '')+
            '</div>'+
            (u.power ? '<span class="gc-pill pw">战力 '+fmt(u.power)+'</span>' : '')+
          '</div>'+
          (u.imgN>1 ? '<span class="gc-imgn">'+u.imgN+' 图</span>' : '')+
        '</div>'+
        '<div class="gc-body">'+
          '<div class="gc-head">'+
            '<span class="gc-name" title="'+esc(u.name)+'">'+esc(u.name)+'</span>'+
            '<span class="gc-price">'+fmt(u.price)+' CR</span>'+
          '</div>'+
          '<div class="gc-meta" title="'+esc(u.work+' · '+u.type)+'">'+esc(u.work)+' · '+esc(u.type)+'</div>'+
        '</div>'+
        '<div class="gc-act">'+
          '<div class="gc-qtybox">'+
            '<button type="button" class="gc-step" data-step="-1" aria-label="减少数量">−</button>'+
            '<input class="gc-qty" type="number" min="1" max="999" value="1" data-um-step="off" aria-label="招募数量">'+
            '<button type="button" class="gc-step" data-step="1" aria-label="增加数量">+</button>'+
          '</div>'+
          '<button type="button" class="gc-buy" data-buy="'+u.i+'" data-name="'+esc(u.name)+'">招募</button>'+
          '<button type="button" class="gc-cart'+(inCart?' in':'')+'" data-add="'+esc(u.name)+'" title="加入待命序列'+(inCart?'（已在序列 '+inCart+'）':'')+'">'+(inCart?'✓':'＋')+'</button>'+
        '</div>'+
      '</div>';
    }).join('');
  }

  if(_origSearch){
    search = function(){
      if(!HOST_OK) return;
      if(normCols(state.recCols) !== 3){
        _origSearch();
        var q0 = currentQuery();
        if(q0.hasImg && $('s-match') && $('s-match').textContent === '0' && $('list') && !$('list').querySelector('#btn-empty-reset')){
          $('list').innerHTML = stateBlock('filtered', '没有符合条件的单位',
            '当前条件筛掉了全部单位，放宽一点再看。',
            '<button class="btn" data-clr="all" id="btn-empty-reset">清除全部条件</button>');
        }
        return;
      }

      var qObj = currentQuery();
      var res;
      try{ res = ZB.search(qObj); }
      catch(e){
        toast('检索失败：'+e.message, 'err');
        $('s-match').textContent = 'ERR';
        $('list').innerHTML = stateBlock('error', '检索失败', esc(e.message), '');
        $('pager').innerHTML = '';
        return;
      }

      if(typeof hideUnitTip === 'function') hideUnitTip();
      $('s-match').textContent = fmt(res.total);
      var list = $('list');
      if(!res.total){
        var narrowed = !!(qObj.q || qObj.work || qObj.type || qObj.rank || qObj.min != null || qObj.max != null || qObj.afford || qObj.hasForms || qObj.hasImg);
        list.innerHTML = narrowed
          ? stateBlock('filtered', '没有符合条件的单位',
              '当前条件筛掉了全部单位，放宽一点再看。',
              '<button class="btn" data-clr="all" id="btn-empty-reset">清除全部条件</button>')
          : stateBlock('empty', '单位库还是空的',
              '世界书里还没解析出单位。确认《AAA异世界单位招募》已导入并勾选为全局。', '');
        $('pager').innerHTML = '';
        return;
      }

      var cartNames = Object.create(null);
      try{
        cartSafe().items.forEach(function(it){ cartNames[it.name] = it.qty; });
      }catch(e){ swallow('noisy', 'cartSafe().items.forEach(g', e); }

      list.innerHTML = renderGalleryCards(res.items, cartNames);

      var pages = Math.max(1, Math.ceil(res.total / state.pageSize));
      $('pager').innerHTML =
        '<button class="btn" '+(state.page<=0?'disabled':'')+' data-p="-1" data-pages="'+pages+'">‹ 上一页</button>'+
        '<span>第 <b>'+(state.page+1)+'</b> / '+pages+' 页 · 共 '+fmt(res.total)+' 条</span>'+
        '<button class="btn" '+(state.page>=pages-1?'disabled':'')+' data-p="1" data-pages="'+pages+'">下一页 ›</button>';
    };
  }

  var fHasImg = $('f-has-img');
  if(fHasImg){
    fHasImg.addEventListener('change', function(){
      state.page = 0;
      search();
    });
  }

  var listEl = $('list');
  if(listEl){
    function readCardQty(el){
      var gc = el && el.closest ? el.closest('.gcard') : null;
      var inp = gc ? gc.querySelector('.gc-qty') : null;
      if(!inp) return 1;
      var v = Math.max(1, Math.min(999, Math.floor(Number(inp.value) || 1)));
      inp.value = String(v);
      return v;
    }

    listEl.addEventListener('click', function(ev){
      var stepBtn = ev.target && ev.target.closest ? ev.target.closest('.gc-step') : null;
      if(stepBtn){
        ev.stopPropagation();
        ev.preventDefault();
        var gc = stepBtn.closest('.gcard');
        var inp = gc ? gc.querySelector('.gc-qty') : null;
        if(inp){
          var cur = Math.max(1, Math.min(999, Math.floor(Number(inp.value) || 1)));
          var next = Math.max(1, Math.min(999, cur + Number(stepBtn.dataset.step || 0)));
          inp.value = String(next);
        }
        return;
      }
      if(ev.target && ev.target.closest && ev.target.closest('.gc-qty')){
        ev.stopPropagation();
        return;
      }
      var buyBtn = ev.target && ev.target.closest ? ev.target.closest('.gc-buy') : null;
      if(buyBtn){
        ev.stopPropagation();
        ev.preventDefault();
        var idx = Number(buyBtn.dataset.buy);
        var n = readCardQty(buyBtn);
        var nm = buyBtn.dataset.name || '';
        var r = isFinite(idx) ? ZB.recruit(idx, n, 0) : ZB.recruitByName(nm, n, 0);
        if(!r || !r.ok){ toast((r && r.msg) || '招募失败', 'err'); return; }
        toast('已招募 '+n+' × '+(nm || '单位')+'（-'+fmt(r.cost)+' CR）', 'ok');
        refreshCash(); renderRoster(); search();
        return;
      }
      var cartBtn = ev.target && ev.target.closest ? ev.target.closest('.gc-cart') : null;
      if(cartBtn){
        ev.stopPropagation();
        ev.preventDefault();
        addToCart(cartBtn.dataset.add, readCardQty(cartBtn), { bump:true });
        return;
      }
      var gcard = ev.target && ev.target.closest ? ev.target.closest('.gcard') : null;
      if(gcard) openDetail(Number(gcard.dataset.i), gcard);
    });
  }

  var saved = 1;
  try{ saved = normCols(localStorage.getItem('zb_rec_cols')); }catch(e){}
  applyRecruitCols(saved);
})();
