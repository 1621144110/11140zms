/* ========================================================
   22. 招募档案 · 图鉴橱窗视图（1列 / 2列 / 图鉴）与「有图」筛选
   ======================================================== */
(function(){
  var _origCurrentQuery = typeof currentQuery === 'function' ? currentQuery : null;
  var _origResetFilters = typeof _resetSearchFilters === 'function' ? _resetSearchFilters : null;
  var _origSearch = typeof search === 'function' ? search : null;
  var _origShowPane = typeof showPane === 'function' ? showPane : null;
  var _pgState = { total: 0, pages: 1 };

  function ensureRailPager(){
    var rp = $('rail-pager');
    if(rp) return rp;
    var cts = $('cts');
    if(!cts) return null;
    rp = document.createElement('div');
    rp.id = 'rail-pager';
    rp.className = 'rail-pager';
    rp.setAttribute('aria-label', '招募翻页');
    cts.appendChild(rp);
    return rp;
  }

  function syncRailPagerVis(){
    var rp = ensureRailPager();
    if(!rp) return;
    var show = (state.pane === 'p-recruit') && _pgState.total > 0;
    rp.classList.toggle('on', show);
  }

  function scrollRecruitTop(){
    var bodyEl = document.querySelector('.term > .body');
    if(bodyEl && bodyEl.scrollTop > 0){
      try{ bodyEl.scrollTo({ top: 0, behavior: 'smooth' }); }
      catch(e){ bodyEl.scrollTop = 0; }
    }
    if(!document.documentElement.classList.contains('zb-float') && $('term')){
      try{ $('term').scrollIntoView({ behavior: 'smooth', block: 'start' }); }catch(e){}
    }
  }

  function goToPage(target){
    var pages = Math.max(1, _pgState.pages || 1);
    var next = Math.max(0, Math.min(pages - 1, Math.floor(Number(target) || 0)));
    if(next === state.page){
      document.querySelectorAll('#rail-pager .rp-inp, #pager .rp-inp').forEach(function(inp){
        inp.value = String(state.page + 1);
      });
      return;
    }
    state.page = next;
    search();
    scrollRecruitTop();
  }

  function renderPagers(total){
    var tot = Math.max(0, Number(total) || 0);
    var pages = Math.max(1, Math.ceil(tot / (state.pageSize || 30)));
    _pgState.total = tot;
    _pgState.pages = pages;
    var cur = Math.min(pages, Math.max(1, (state.page || 0) + 1));
    var atFirst = cur <= 1;
    var atLast = cur >= pages;

    var rp = ensureRailPager();
    if(rp){
      if(!tot){
        rp.innerHTML = '';
        rp.classList.remove('on');
      }else{
        rp.innerHTML =
          '<div class="rp-row">'+
            '<button type="button" class="rp-btn rp-arr" data-rp-act="prev" title="上一页"'+(atFirst?' disabled':'')+' aria-label="上一页">‹</button>'+
            '<button type="button" class="rp-btn rp-arr" data-rp-act="next" title="下一页"'+(atLast?' disabled':'')+' aria-label="下一页">›</button>'+
          '</div>'+
          '<div class="rp-jump" title="输入页码后按回车跳转">'+
            '<input class="rp-inp" type="number" min="1" max="'+pages+'" value="'+cur+'" data-um-step="off" aria-label="跳转页码">'+
            '<span class="rp-tot">/'+pages+'</span>'+
          '</div>'+
          '<div class="rp-row">'+
            '<button type="button" class="rp-btn" data-rp-act="first" title="跳到第 1 页"'+(atFirst?' disabled':'')+'>首页</button>'+
            '<button type="button" class="rp-btn" data-rp-act="last" title="跳到第 '+pages+' 页"'+(atLast?' disabled':'')+'>末页</button>'+
          '</div>'+
          '<div class="rp-meta">'+fmt(tot)+' 条</div>';
        syncRailPagerVis();
      }
    }

    var pagerEl = $('pager');
    if(pagerEl){
      if(!tot){
        pagerEl.innerHTML = '';
        pagerEl.classList.remove('rp-desktop-hide');
      }else{
        pagerEl.classList.add('rp-desktop-hide');
        pagerEl.innerHTML =
          '<button type="button" class="btn" data-rp-act="first"'+(atFirst?' disabled':'')+'>首页</button>'+
          '<button type="button" class="btn" data-rp-act="prev"'+(atFirst?' disabled':'')+'>‹ 上页</button>'+
          '<span class="rp-jump">'+
            '<input class="rp-inp" type="number" min="1" max="'+pages+'" value="'+cur+'" data-um-step="off" aria-label="跳转页码">'+
            '<span class="rp-tot">/ '+pages+' 页 · '+fmt(tot)+' 条</span>'+
          '</span>'+
          '<button type="button" class="btn" data-rp-act="next"'+(atLast?' disabled':'')+'>下页 ›</button>'+
          '<button type="button" class="btn" data-rp-act="last"'+(atLast?' disabled':'')+'>末页</button>';
      }
    }
  }

  function bindPagerHost(el){
    if(!el) return;
    el.addEventListener('click', function(ev){
      var btn = ev.target && ev.target.closest ? ev.target.closest('button[data-rp-act]') : null;
      if(!btn || btn.disabled) return;
      var act = btn.getAttribute('data-rp-act');
      if(act === 'first') goToPage(0);
      else if(act === 'prev') goToPage((state.page || 0) - 1);
      else if(act === 'next') goToPage((state.page || 0) + 1);
      else if(act === 'last') goToPage((_pgState.pages || 1) - 1);
    });
    el.addEventListener('keydown', function(ev){
      if(ev.key !== 'Enter') return;
      var inp = ev.target && ev.target.closest ? ev.target.closest('.rp-inp') : null;
      if(!inp) return;
      ev.preventDefault();
      goToPage((Number(inp.value) || 1) - 1);
      inp.blur();
    });
    el.addEventListener('change', function(ev){
      var inp = ev.target && ev.target.closest ? ev.target.closest('.rp-inp') : null;
      if(!inp) return;
      goToPage((Number(inp.value) || 1) - 1);
    });
  }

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

  function renderOneGalleryCard(u, cartNames){
    var inCart = cartNames[u.name];
    var isUnique = !!u.unique;
    var isUniqueOwned = !!(isUnique && u.owned > 0);
    var imgUrl = u.img ? (typeof imgUrlWithBust === 'function' ? imgUrlWithBust(u.img) : u.img) : '';
    var rCls = typeof rankChipCls === 'function' ? rankChipCls(u.rank) : '';
    var hasForms = (u.formN || 1) > 1;
    return '<div class="gcard'+(isUniqueOwned?' is-owned':'')+'" data-i="'+u.i+'" data-name="'+esc(u.name)+'">'+
      '<div class="gc-stage">'+
        (imgUrl
          ? '<img class="gc-img" src="'+esc(imgUrl)+'" alt="'+esc(u.name)+'" loading="lazy" decoding="async" referrerpolicy="no-referrer" onerror="this.style.display=\'none\';if(this.nextElementSibling)this.nextElementSibling.style.display=\'flex\'">'+
            '<div class="gc-ph" style="display:none"><span class="gc-dia">◇</span><b>'+esc(u.name)+'</b><span>'+esc(u.work)+'</span></div>'
          : '<div class="gc-ph"><span class="gc-dia">◇</span><b>'+esc(u.name)+'</b><span>'+esc(u.work)+'</span></div>')+
        '<div class="gc-badges">'+
          '<div class="gc-badges-l">'+
            (u.rank ? '<span class="gc-pill'+(rCls ? ' gc-r-'+rCls : '')+'">'+esc(u.rank)+'</span>' : '')+
            (isUnique ? '<span class="gc-pill gc-r-amber">唯一</span>' : '')+
            (hasForms ? '<span class="gc-pill gc-r-vio">'+u.formN+' 形制</span>' : '')+
          '</div>'+
          (u.power ? '<span class="gc-pill pw">战力 '+fmt(u.power)+'</span>' : '')+
        '</div>'+
        (hasForms
          ? '<button type="button" class="gc-fnav prev" data-fdir="-1" title="切换上一个形制" aria-label="上一个形制">‹</button>'+
            '<button type="button" class="gc-fnav next" data-fdir="1" title="切换下一个形制" aria-label="下一个形制">›</button>'
          : '')+
        (u.imgN>1 ? '<span class="gc-imgn">'+u.imgN+' 图</span>' : '')+
      '</div>'+
      '<div class="gc-body">'+
        '<div class="gc-head">'+
          '<span class="gc-name" title="'+esc(u.name)+'">'+esc(u.name)+'</span>'+
          '<span class="gc-price">'+fmt(u.price)+' CR</span>'+
        '</div>'+
        '<div class="gc-meta" title="'+esc(u.work+' · '+u.type+(u.form && u.form!=='原版' && String(u.name||'').indexOf(u.form)<0 ? ' · '+u.form : ''))+'">'+esc(u.work)+' · '+esc(u.type)+(u.form && u.form!=='原版' && String(u.name||'').indexOf(u.form)<0 ? ' · '+esc(u.form) : '')+'</div>'+
      '</div>'+
      '<div class="gc-act">'+
        '<div class="gc-qtybox'+(isUnique?' locked':'')+'">'+
          '<button type="button" class="gc-step" data-step="-1" aria-label="减少数量"'+(isUnique?' disabled':'')+'>−</button>'+
          '<input class="gc-qty" type="number" min="1" max="'+(isUnique?'1':'99999')+'" value="1" data-um-step="off" aria-label="招募数量"'+(isUnique?' readonly disabled':'')+'>'+
          '<button type="button" class="gc-step" data-step="1" aria-label="增加数量"'+(isUnique?' disabled':'')+'>+</button>'+
        '</div>'+
        (isUniqueOwned
          ? '<button type="button" class="gc-buy owned" disabled title="唯一单位，当前编制已持有">已持有</button>'+
            '<button type="button" class="gc-cart owned" disabled title="唯一单位，当前编制已持有">✓</button>'
          : '<button type="button" class="gc-buy" data-buy="'+u.i+'" data-name="'+esc(u.name)+'">招募</button>'+
            '<button type="button" class="gc-cart'+(inCart?' in':'')+'" data-add="'+esc(u.name)+'" title="加入待命序列'+(inCart?'（已在序列 '+inCart+'）':'')+'">'+(inCart?'✓':'＋')+'</button>')+
      '</div>'+
    '</div>';
  }

  function renderGalleryCards(items, cartNames){
    return items.map(function(u){ return renderOneGalleryCard(u, cartNames); }).join('');
  }

  if(_origSearch){
    search = function(){
      if(!HOST_OK) return;
      if(normCols(state.recCols) !== 3){
        _origSearch();
        var q0 = currentQuery();
        var rawTxt = $('s-match') ? String($('s-match').textContent || '').replace(/,/g, '') : '0';
        var matched = /^\d+$/.test(rawTxt) ? Number(rawTxt) : 0;
        if((q0.hasImg || q0.onlyUnique) && !matched && $('list') && !$('list').querySelector('#btn-empty-reset')){
          $('list').innerHTML = stateBlock('filtered', '没有符合条件的单位',
            '当前条件筛掉了全部单位，放宽一点再看。',
            '<button class="btn" data-clr="all" id="btn-empty-reset">清除全部条件</button>');
        }
        renderPagers(matched);
        return;
      }

      var qObj = currentQuery();
      var res;
      try{ res = ZB.search(qObj); }
      catch(e){
        toast('检索失败：'+e.message, 'err');
        $('s-match').textContent = 'ERR';
        $('list').innerHTML = stateBlock('error', '检索失败', esc(e.message), '');
        renderPagers(0);
        return;
      }

      if(typeof hideUnitTip === 'function') hideUnitTip();
      $('s-match').textContent = fmt(res.total);
      var list = $('list');
      if(!res.total){
        var narrowed = !!(qObj.q || qObj.work || qObj.type || qObj.rank || qObj.min != null || qObj.max != null || qObj.afford || qObj.hasForms || qObj.hasImg || qObj.onlyUnique);
        list.innerHTML = narrowed
          ? stateBlock('filtered', '没有符合条件的单位',
              '当前条件筛掉了全部单位，放宽一点再看。',
              '<button class="btn" data-clr="all" id="btn-empty-reset">清除全部条件</button>')
          : stateBlock('empty', '单位库还是空的',
              '世界书里还没解析出单位。确认《AAA异世界单位招募》已导入并勾选为全局。', '');
        renderPagers(0);
        return;
      }

      var cartNames = Object.create(null);
      try{
        cartSafe().items.forEach(function(it){ cartNames[it.name] = it.qty; });
      }catch(e){ swallow('noisy', 'cartSafe().items.forEach(g', e); }

      list.innerHTML = renderGalleryCards(res.items, cartNames);

      renderPagers(res.total);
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
      var mx = Math.max(1, Math.floor(Number(inp.max) || 99999));
      var v = Math.max(1, Math.min(mx, Math.floor(Number(inp.value) || 1)));
      inp.value = String(v);
      return v;
    }

    listEl.addEventListener('click', function(ev){
      var fnavBtn = ev.target && ev.target.closest ? ev.target.closest('.gc-fnav') : null;
      if(fnavBtn){
        ev.stopPropagation();
        ev.preventDefault();
        var gc = fnavBtn.closest('.gcard');
        if(!gc || !ZB || typeof ZB.detail !== 'function') return;
        var curI = Number(gc.dataset.i);
        var dir = Number(fnavBtn.dataset.fdir) || 1;
        try{
          var curD = ZB.detail(curI);
          var av = (curD && Array.isArray(curD.forms)) ? curD.forms.filter(function(f){ return f && f.available && f.entryIndex != null; }) : [];
          if(av.length <= 1) return;
          var pos = 0;
          for(var fi = 0; fi < av.length; fi += 1){
            if(av[fi].entryIndex === curI){ pos = fi; break; }
          }
          var nextPos = (pos + dir + av.length) % av.length;
          var nextIdx = av[nextPos].entryIndex;
          var nextD = ZB.detail(nextIdx);
          if(!nextD) return;
          var ownedN = 0;
          try{
            var L = ZB.ledger();
            var hit = L && Array.isArray(L.roster) ? L.roster.filter(function(r){ return r.name === nextD.name; })[0] : null;
            ownedN = hit ? (Number(hit.qty) || 0) : 0;
          }catch(e){}
          var cartNames = Object.create(null);
          try{ cartSafe().items.forEach(function(it){ cartNames[it.name] = it.qty; }); }catch(e){}
          var imgs = Array.isArray(nextD.imgs) ? nextD.imgs : [];
          var uNext = {
            i: nextIdx,
            name: nextD.name,
            work: nextD.work,
            type: nextD.type,
            rank: nextD.rank || '',
            unique: !!nextD.unique,
            formN: av.length,
            power: nextD.power,
            price: nextD.price,
            img: imgs.length ? imgs[0] : '',
            imgN: imgs.length,
            owned: ownedN,
          };
          gc.outerHTML = renderOneGalleryCard(uNext, cartNames);
        }catch(e){ toast('切换形制失败：'+(e && e.message || e), 'err'); }
        return;
      }
      var stepBtn = ev.target && ev.target.closest ? ev.target.closest('.gc-step') : null;
      if(stepBtn){
        ev.stopPropagation();
        ev.preventDefault();
        if(stepBtn.disabled) return;
        var gc = stepBtn.closest('.gcard');
        var inp = gc ? gc.querySelector('.gc-qty') : null;
        if(inp && !inp.disabled){
          var mx = Math.max(1, Math.floor(Number(inp.max) || 99999));
          var cur = Math.max(1, Math.min(mx, Math.floor(Number(inp.value) || 1)));
          var next = Math.max(1, Math.min(mx, cur + Number(stepBtn.dataset.step || 0)));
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
        if(buyBtn.disabled) return;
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
        if(cartBtn.disabled) return;
        addToCart(cartBtn.dataset.add, readCardQty(cartBtn), { bump:true });
        return;
      }
      var gcard = ev.target && ev.target.closest ? ev.target.closest('.gcard') : null;
      if(gcard) openDetail(Number(gcard.dataset.i), gcard);
    });
  }

  if(_origShowPane){
    showPane = function(paneId, opt){
      var ret = _origShowPane(paneId, opt);
      syncRailPagerVis();
      return ret;
    };
  }

  bindPagerHost(ensureRailPager());
  bindPagerHost($('pager'));

  var saved = 1;
  try{ saved = normCols(localStorage.getItem('zb_rec_cols')); }catch(e){}
  applyRecruitCols(saved);
  syncRailPagerVis();
})();
