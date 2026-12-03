/* 合约图与股市悬浮图必须同源：都用引擎这 48 根「已并线」的跳动蜡烛，
   否则一个按回合收盘价、一个按跳动点，同一只票能画出相反的趋势。 */
function fxPointsPerCandle(){
  try{
    var n = (ZB.fx && ZB.fx.pointsPerCandle) ? Number(ZB.fx.pointsPerCandle()) : 0;
    return n > 0 ? n : 2;
  }catch(e){ return 2; }
}
function stockCandles(code){
  try{
    var a = ZB.fx.candles(code, 48);
    return (a && a.length) ? a : [];
  }catch(e){ return []; }
}

/** 一只票最近 18 根真实 OHLC 蜡烛：带上下影线，单列宽屏时补在行中间。 */
function stockSpark(candles, hist){
  var src = (candles || []).filter(function(k){
    return k && Number(k.h) > 0 && Number(k.l) > 0 && Number(k.c) > 0;
  }).slice(-18);
  if(src.length < 2){
    // 老存档还没有 candles 时退回收盘折线，别让行里空一块
    var h = (hist || []).filter(function(p){ return Number(p && p.price) > 0; }).slice(-14);
    if(h.length < 2) return '';
    var v = h.map(function(p){ return Number(p.price); });
    var mn = Math.min.apply(null, v), mx = Math.max.apply(null, v);
    var sp = (mx - mn) || 1;
    var pts = v.map(function(x, i){
      var X = (i / (v.length - 1)) * 100;
      var Y = 30 - 3 - ((x - mn) / sp) * 24;
      return (Math.round(X * 10) / 10) + ',' + (Math.round(Y * 10) / 10);
    }).join(' ');
    var up0 = v[v.length - 1] >= v[0];
    return '<svg viewBox="0 0 100 30" preserveAspectRatio="none" class="' + (up0 ? 'sp-up' : 'sp-dn') + '" aria-hidden="true">'
      + '<polygon points="' + pts + ' 100,30 0,30"></polygon>'
      + '<polyline points="' + pts + '"></polyline></svg>';
  }
  var mn2 = Math.min.apply(null, src.map(function(k){ return Number(k.l); }));
  var mx2 = Math.max.apply(null, src.map(function(k){ return Number(k.h); }));
  var span2 = (mx2 - mn2) || 1;
  var Y2 = function(v){ return 30 - 2 - ((v - mn2) / span2) * 26; };
  var w = 100 / src.length;
  var body = src.map(function(k, i){
    var o = Number(k.o), c = Number(k.c), hi = Number(k.h), lo = Number(k.l);
    var up = c >= o;
    var col = up ? '#ff6b7a' : '#3ddc97';
    var x = (i + 0.5) * w;
    var bw = Math.max(1.1, w * 0.55);
    var yO = Y2(o), yC = Y2(c);
    var top = Math.min(yO, yC), hgt = Math.max(0.8, Math.abs(yC - yO));
    return '<line x1="' + x.toFixed(1) + '" y1="' + Y2(hi).toFixed(1) + '" x2="' + x.toFixed(1)
      + '" y2="' + Y2(lo).toFixed(1) + '" stroke="' + col + '" stroke-width="0.7"/>'
      + '<rect x="' + (x - bw / 2).toFixed(1) + '" y="' + top.toFixed(1) + '" width="' + bw.toFixed(1)
      + '" height="' + hgt.toFixed(1) + '" fill="' + col + '"/>';
  }).join('');
  return '<svg viewBox="0 0 100 30" preserveAspectRatio="none" aria-hidden="true">' + body + '</svg>';
}

function stkPaintSummary(r){
  if($('s-held')) $('s-held').textContent = fmt(r.held || 0);
  if($('s-val')) $('s-val').textContent = fmt(r.value || 0);
  if($('s-cash')) $('s-cash').textContent = fmt(r.cash || 0);
  var debtEl = $('s-debt');
  if(debtEl){
    var debt = Number(r.debt) || 0;
    if(!debt){ debtEl.textContent = '0'; debtEl.className = ''; }
    else{
      var mr = Number(r.marginRatio) || 0;
      debtEl.textContent = fmt(debt) + '（担保 ' + mr.toFixed(2) + '×）';
      // 担保比例离爆仓线越近越亮，跌破 1.02 就是下轮被平仓
      debtEl.className = (mr < Number(r.marginCall || 1.02) * 1.5) ? 'sk-dn' : '';
    }
  }
  var pnlEl = $('s-pnl');
  if(pnlEl){
    var p = Number(r.pnl) || 0;
    pnlEl.textContent = (p > 0 ? '+' : '') + fmt(p);
    pnlEl.className = p > 0 ? 'sk-up' : (p < 0 ? 'sk-dn' : '');
  }
  if($('stk-round')) $('stk-round').textContent = r.tick ? (r.time || ('第 ' + r.tick + ' 根')) : '未开市';
}

function stkPaintMacro(r){
  var mac = r.macro || {};
  var macSet = function(id, barId, v){
    if($(id)) $(id).textContent = String(Math.round(Number(v) || 0));
    if($(barId)) $(barId).style.width = Math.max(0, Math.min(100, Number(v) || 0)) + '%';
  };
  macSet('mc-war', 'mb-war', mac.warfare);
  macSet('mc-mag', 'mb-mag', mac.magic);
  macSet('mc-gre', 'mb-gre', mac.greed);
  macSet('mc-har', 'mb-har', mac.harmony);
  if($('stk-ticker-tx')){
    var tk = '';
    var ev0 = (r.events || [])[0];
    var nw0 = (r.news || [])[0];
    if(ev0) tk = '【' + (ev0.fake ? '未证实' : '事件') + '】' + (ev0.title || '') + ' · 还剩 ' + ev0.remaining + ' 根';
    else if(nw0) tk = (nw0.t ? nw0.t + ' · ' : '') + (nw0.title || '') + ' ' + (nw0.text || '');
    else tk = stockMood(mac, r.rows || []);
    $('stk-ticker-tx').innerHTML = esc(tk);
  }
  if($('stk-wire')){
    $('stk-wire').textContent = '本地引擎每 10 秒跳一次，两次跳动合成一根 OHLC K 线 · 宏观 战火 '
      + Math.round(Number(mac.warfare) || 0) + ' / 魔风 ' + Math.round(Number(mac.magic) || 0)
      + ' / 贪婪 ' + Math.round(Number(mac.greed) || 0) + ' / 和谐 ' + Math.round(Number(mac.harmony) || 0);
  }
}

function stkPaintNews(r){
  var news = $('stknews');
  if(!news) return;
  var list = r.news || [];
  news.innerHTML = list.length ? list.map(function(x){
    // 时间用剧情里的时间，不是本机时钟：这是戏里的市场，别拿现实时刻串味
    var when = x.t || (x.round != null ? '第 ' + x.round + ' 轮' : '');
    return '<div class="stk-line"><span class="t">' + esc(when)
      + '</span><span class="n">' + esc(x.text) + '</span></div>';
  }).join('') : '<div class="empty">本轮没有特殊事件</div>';
  var nb = $('stk-news-n'), nbtn = $('btn-stk-news');
  if(nb) nb.textContent = list.length;
  if(nbtn) nbtn.setAttribute('data-has', list.length ? '1' : '0');
  var nhd = $('stk-news-hd');
  if(nhd) nhd.textContent = (r.round != null ? '第 ' + r.round + ' 轮 · ' : '') + '共 ' + list.length + ' 条';
}

function stkRowHeldHtml(it, DR){
  var held = it.hold
    ? ('持股 ' + fmt(it.hold) + ' 股（占比 ' + pctOwnText(it.pctOwn) + '）· 成本 ' + fmtPrice(it.avg || 0)
      + ' CR/股 · 市值 ' + fmt(it.value) + ' CR' + stockPnlText(it.pnl))
    : '尚未持有';
  var div = it.owned
    ? (' · 每轮分红约 ' + fmt(it.div || Math.round(it.price * it.shares * DR)) + ' CR')
    : '';
  return { html: held + div, title: (held + div).replace(/<[^>]*>/g, '') };
}

function renderStock(){
  var r = stockSafe();
  StockCache.rows = r.rows || [];
  stkPaintSummary(r);
  stkPaintMacro(r);

  renderIndex(r.index);
  if($('stk-live')){
    var liveOn = r.live !== false;
    $('stk-live').className = 'idx-live' + (liveOn ? '' : ' off');
    if($('stk-live-tx')) $('stk-live-tx').textContent = liveOn ? '实时' : '已暂停';
  }

  // 市场模式：选项只在第一次（或换过一套模式）时重建，之后只同步选中项，免得每轮重绘都闪一下
  var md = r.mode || null;
  if(md && $('stk-mode')){
    var sel = $('stk-mode');
    var sig = (md.list || []).map(function(x){ return x.key + ':' + x.name + ':' + x.tag; }).join('|');
    if(sel.getAttribute('data-sig') !== sig){
      sel.setAttribute('data-sig', sig);
      sel.innerHTML = (md.list || []).map(function(x){
        return '<option value="' + esc(x.key) + '">' + esc(x.name) + ' · ' + esc(x.tag) + '</option>';
      }).join('');
    }
    if(sel.value !== md.key) sel.value = md.key;
  }
  if(md && $('stk-mode-blurb')) $('stk-mode-blurb').textContent = (md.blurb || '')
    + ' · 波动 ' + Number(md.volMultiplier || 1).toFixed(2) + 'x · 假新闻 '
    + Math.round(Number(md.fakeNewsChance || 0) * 100) + '% · 崩盘线 ' + (md.crashThreshold || 0);
  if($('stk-auto')){
    $('stk-auto').checked = r.live !== false;
  }

  // 本轮流水按代码分组，直接挂到各自条目里——独立一张流水表要玩家自己对代码，白费眼睛
  var lgBy = {};
  (r.log || []).forEach(function(x){
    var k = x.code || '';
    (lgBy[k] = lgBy[k] || []).push(x);
  });
  var logLine = function(x){
    var q = Number(x.pct) || 0;
    var cls = q > 0 ? 'sk-up' : (q < 0 ? 'sk-dn' : 'sk-flat');
    return '<div class="sk-lg"><span class="' + cls + '">' + (q > 0 ? '+' : '') + q.toFixed(2) + '%</span>'
      + '<span class="sk-lgt">' + esc(x.note || '本轮行情') + '</span></div>';
  };

  if(typeof stkTplVisible === 'function' && stkTplVisible()) stkTplPreview();

  // 排序条：点一档排一档，同一档再点翻方向（引擎里定，面板只照着画）
  var sortKey = (r.sort && r.sort.key) || 'custom';
  var sortDir = (r.sort && Number(r.sort.dir) === 1) ? 1 : -1;
  if($('stk-sortbar')){
    var bar = $('stk-sortbar');
    var hintNow = '';
    var btns = (r.sorts || []).map(function(s){
      var on = s.key === sortKey;
      if(on) hintNow = s.hint || '';
      return '<button class="btn' + (on ? ' sel' : '') + '" data-sort="' + esc(s.key) + '" title="' + esc(s.hint || '') + '">'
        + esc(s.name) + (on ? '<i>' + (sortDir === 1 ? '\u2191' : '\u2193') + '</i>' : '') + '</button>';
    }).join('');
    // 一行摆几只：独一份的排版开关，塞在排序条右端，跟排序互不干扰
    var layNow = Number(r.layout) || 1;
    var lays = (r.layouts || [1, 2, 4]).map(function(n){
      var nm = n === 1 ? '一行一只' : (n === 2 ? '一行两只' : '一行四只');
      return '<button data-lay="' + n + '"' + (n === layNow ? ' class="on"' : '')
        + ' title="' + esc(nm) + '">' + (n === 1 ? '单列' : '×' + n) + '</button>';
    }).join('');
    bar.innerHTML = '<span class="dim" style="align-self:center;flex:none;letter-spacing:.12em">排序</span>' + btns
     
      + '<span class="laygrp" title="一行摆几只">' + lays + '</span>';
  }

  var box = $('stklist');
  if(box){
    var lay = Number(r.layout) || 1;
    box.setAttribute('data-lay', String(lay));
    var ord = r.order || [];
    var ordAt = {};
    ord.forEach(function(c, i){ ordAt[c] = i; });
    var rows = (r.rows || []).slice();
    if(sortKey === 'custom'){
      // 拖过的按拖出来的顺序在前，没排过的按老规矩：收藏 → 持仓 → 自有
      rows.sort(function(a, b){
        var ia = ordAt[a.code], ib = ordAt[b.code];
        var ha = ia === undefined, hb = ib === undefined;
        if(!ha && !hb && ia !== ib) return ia - ib;
        if(ha !== hb) return ha ? 1 : -1;
        var fa = a.fav ? 1 : 0, fb = b.fav ? 1 : 0;
        if(fa !== fb) return fb - fa;
        var qa = a.hold > 0 ? 1 : 0, qb = b.hold > 0 ? 1 : 0;
        if(qa !== qb) return qb - qa;
        return (b.mine ? 1 : 0) - (a.mine ? 1 : 0);
      });
    }else{
      var keyOf = function(x){ return sortKey === 'chg' ? (Number(x.chg10) || 0) : (Number(x.price) || 0); };
      rows.sort(function(a, b){ return (keyOf(a) - keyOf(b)) * sortDir; });
    }
    var DR = ZB_STK.divRate();   // 分红率取一次就够，别在每行里重读一遍行情
    box.innerHTML = rows.map(function(it){
      var ev = (it.events && it.events.length) ? it.events[0] : null;
      var heldObj = stkRowHeldHtml(it, DR);
      var own = it.owned
        ? '<span class="chip acc">全资</span>'
        : (it.mine ? '<span class="chip amber">自有</span>' : '');
      var canTake = !it.owned && it.hold > 0 && (it.pctOwn || 0) >= 80;
      // 按「10 轮涨跌」排序时把那个数亮出来，否则玩家看不出这行是按什么排的
      var c10 = Number(it.chg10) || 0;
      var chg10 = (sortKey === 'chg')
        ? '<div class="sk-chg ' + (c10 > 0 ? 'sk-up' : (c10 < 0 ? 'sk-dn' : 'sk-flat')) + '">'
          + (c10 > 0 ? '+' : '') + c10.toFixed(2) + '% · 10 轮</div>'
        : '';
      var rowCs = stockCandles(it.code);
      return '<div class="srow' + (it.mine ? ' mine' : '') + (it.fav ? ' fav' : '') + '" data-c="' + esc(it.code) + '">'
        +   (sortKey === 'custom' ? '<span class="sk-grip" title="按住拖到别处，调整显示顺序">\u22ee\u22ee</span>' : '')
        +   '<div class="sk-main">'
        +     '<div class="sk-name">' + esc(it.name)
        +       own
        +       ' <span class="chip">' + esc(it.code) + '</span>'
        +       (it.catName ? ' <span class="chip sec">' + esc(it.catName) + '</span>' : '')
        +     '</div>'
        +     '<div class="sk-meta">' + esc(it.sector || '—') + ' · 总股本 ' + ZB_STK.shares(it.shares) + ' 股</div>'
        +     (it.biz ? '<div class="sk-meta">' + esc(it.biz) + '</div>' : '')
        +     '<div class="sk-meta one" title="' + esc(heldObj.title) + '">' + heldObj.html + '</div>'
        +     (ev ? '<div class="sk-meta stk-ev">' + esc(ev.title || evTitle(ev.note)) + '</div>' : '')
        +     ((lgBy[it.code] || []).map(logLine).join(''))
        +   '</div>'
        +   '<div class="sk-spark">' + stockSpark(rowCs.length ? rowCs : it.candles, it.hist) + '</div>'
        +   '<div class="sk-px"><b>' + fmtPrice(it.price) + '</b>' + stockPct(it.pct) + chg10 + '</div>'
        +   '<div class="sk-act">'
        +     '<input class="sk-q" value="' + (it.hold ? Math.max(1, Math.round(it.shares / 100) / 10000) : 10) + '" title="数量（股）">'
        +     '<button data-a="fav" title="' + (it.fav ? '取消收藏' : '收藏置顶') + '"' + (it.fav ? ' class="on"' : '') + '>' + (it.fav ? '★' : '☆') + '</button>'
        +     '<button data-a="buy" title="按现价买入">买</button>'
        +     '<button data-a="sell" title="按现价卖出这么多股">卖</button>'
        +     '<button data-a="all" title="把这只票的持仓全部卖出"' + (it.hold > 0 && !it.owned ? '' : ' disabled style="opacity:.35"') + '>一键卖出</button>'
        +     '<button data-a="lev" title="拿现有资金当保证金，按 2X / 5X / 10X / 100X 放大买入"' + (it.owned ? ' disabled style="opacity:.35"' : '') + '>杠杆</button>'
        +     (it.owned ? '' : '<button data-a="take" title="持股份额过 80% 后可整体收购"' + (canTake ? '' : ' disabled style="opacity:.35"') + '>收购</button>')
        +   '</div>'
        + '</div>';
    }).join('');
  }

  stkPaintNews(r);

  // 没有归属公司的流水（强制平仓之类）挂在列表末尾，别让它悄悄消失
  var orphan = $('stk-orphan');
  if(orphan){
    var o = (r.log || []).filter(function(x){ return !x.code; });
    orphan.innerHTML = o.map(logLine).join('');
    orphan.style.display = o.length ? 'block' : 'none';
  }

  // 两套 UI 互斥：先把当前选的那套摆出来，若是 FX 那套就连它一起重画
  stkSubApply();
  if(FxCache.view === 'fx'){ renderFx(); }
  // 这一页摆着就每 10 秒跳一次价；标着数据来源是「实时」的那颗灯就是它
  stkPulseStart();
}

/* 悬浮走势图：优先用与合约图同一份 48 根跳动蜡烛；老存档没有时才退回 hist 回合价。 */
function sparkSvg(data, basePct){
  var arr = data || [];
  var isCandle = !!(arr.length && arr[0] && arr[0].c != null);
  var pts = isCandle ? arr.slice(-48) : arr.slice(-10);
  if(pts.length < 2) return '<div style="color:var(--dim);padding:2px 0">还没攒够两根，画不出走势</div>';
  var val = function(x){ return isCandle ? Number(x.c) : Number(x.price); };
  var w = 168, h = 46, pad = 4;
  var min = Math.min.apply(null, pts.map(val));
  var max = Math.max.apply(null, pts.map(val));
  var span = (max - min) || 1;
  var X = function(i){ return pad + (w - pad * 2) * i / (pts.length - 1); };
  var Y = function(v){ return h - pad - (h - pad * 2) * (v - min) / span; };
  var line = pts.map(function(p, i){ return X(i).toFixed(1) + ',' + Y(val(p)).toFixed(1); }).join(' ');
  var last = val(pts[pts.length - 1]);
  var up = last >= val(pts[0]);
  var col = up ? '#ff6b7a' : '#3ddc97';
  var pct = isCandle ? (Number(basePct) || 0)
    : (val(pts[0]) ? ((last / val(pts[0]) - 1) * 100) : 0);
  var left = isCandle ? (pts.length + ' 根跳动')
    : ((pts[0].round != null ? '第 ' + pts[0].round + ' 轮' : '') + ' · ' + fmtPrice(val(pts[0])));
  return '<svg width="' + w + '" height="' + h + '" viewBox="0 0 ' + w + ' ' + h + '">'
    + '<polyline points="' + line + '" fill="none" stroke="' + col + '" stroke-width="1.6" stroke-linejoin="round"/>'
    + '<circle cx="' + X(pts.length - 1).toFixed(1) + '" cy="' + Y(last).toFixed(1) + '" r="2.4" fill="' + col + '"/>'
    + '</svg>'
    + '<div class="rng"><span>' + left + '</span><span>'
    + (pct > 0 ? '+' : '') + pct.toFixed(2) + '% · ' + fmtPrice(last) + '</span></div>';
}

/* 证券指数卡：数字、涨跌、火花线全是引擎算好的，面板只负责画 */
function idxSparkSvg(hist, pct){
  var pts = (hist || []).slice(-60);
  if(pts.length < 2) return '';
  var w = 240, h = 36, pad = 2;
  var vs = pts.map(function(x){ return Number(x.v) || 0; });
  var min = Math.min.apply(null, vs), max = Math.max.apply(null, vs);
  var span = (max - min) || 1;
  var X = function(i){ return pad + (w - pad * 2) * i / (vs.length - 1); };
  var Y = function(v){ return h - pad - (h - pad * 2) * (v - min) / span; };
  var line = vs.map(function(v, i){ return X(i).toFixed(1) + ',' + Y(v).toFixed(1); }).join(' ');
  var dir = Number(pct) || 0;
  var col = dir > 0 ? '#ff6b7a' : (dir < 0 ? '#3ddc97' : '#8a97a0');
  var area = 'M' + X(0).toFixed(1) + ',' + h + ' L' + line.split(' ').join(' L ')
    + ' L' + X(vs.length - 1).toFixed(1) + ',' + h + ' Z';
  return '<defs><linearGradient id="ixGrad" x1="0" y1="0" x2="0" y2="1">'
    + '<stop offset="0%" stop-color="' + col + '" stop-opacity=".32"/>'
    + '<stop offset="100%" stop-color="' + col + '" stop-opacity="0"/></linearGradient></defs>'
    + '<path d="' + area + '" fill="url(#ixGrad)"/>'
    + '<polyline points="' + line + '" fill="none" stroke="' + col + '" stroke-width="1.5"'
    + ' stroke-linejoin="round" stroke-linecap="round"/>'
    + '<circle cx="' + X(vs.length - 1).toFixed(1) + '" cy="' + Y(vs[vs.length - 1]).toFixed(1)
    + '" r="2.2" fill="' + col + '"/>';
}

function renderIndex(ix){
  if(!ix) return;
  var p = Number(ix.pct) || 0;
  var vEl = $('ix-v');
  if(vEl){
    vEl.textContent = fmtPrice(ix.v);
    vEl.className = 'idx-v ' + (p > 0 ? 'up' : (p < 0 ? 'dn' : ''));
  }
  var pEl = $('ix-pct');
  if(pEl){
    pEl.textContent = (p > 0 ? '+' : '') + p.toFixed(2) + '%';
    pEl.className = 'idx-pct ' + (p > 0 ? 'up' : (p < 0 ? 'dn' : 'fl'));
    pEl.title = '基期 ' + (ix.base || 1000) + ' · 上一轮收盘 ' + fmtPrice(ix.ref)
      + ' · 区间高 ' + fmtPrice(ix.high) + ' · 低 ' + fmtPrice(ix.low);
  }
  var sEl = $('ix-spark');
  if(sEl) sEl.innerHTML = idxSparkSvg(ix.hist, p);
  var dEl = $('ix-dir');
  if(dEl){
    var t = ix.trend;
    if(!t) dEl.innerHTML = '本轮大方向 <b>待开市</b>';
    else{
      var cls = t.pct > 0 ? 'sk-up' : (t.pct < 0 ? 'sk-dn' : '');
      dEl.innerHTML = '本轮大方向 <b class="' + cls + '">' + esc(t.label) + '</b>'
        + (Math.abs(t.pct) >= 0.05 ? ' ' + (t.pct > 0 ? '+' : '') + t.pct.toFixed(2) + '%' : '');
    }
  }
  var aEl = $('ix-ad');
  if(aEl){
    var bU = Math.max(0, ix.up || 0), bD = Math.max(0, ix.down || 0), bF = Math.max(0, ix.flat || 0);
    var bT = bU + bD + bF;
    var bSeg = aEl.getElementsByTagName('i');
    var bW = function(n){ return bT > 0 ? (n / bT * 100).toFixed(2) + '%' : '0%'; };
    if(bSeg.length === 3){
      bSeg[0].style.width = bW(bU); bSeg[1].style.width = bW(bF); bSeg[2].style.width = bW(bD);
    }
    aEl.title = '涨 ' + bU + ' 家 · 平 ' + bF + ' 家 · 跌 ' + bD + ' 家';
  }
}

/* 实时行情：股市页开着的时候每 10 秒跳一次价。只重画数字，不重建整行——
   否则玩家正往数量框里打字，输入框会被整块顶掉。 */
var stkPulseTimer = null;
function stkPulseStop(){
  if(stkPulseTimer){ clearInterval(stkPulseTimer); stkPulseTimer = null; }
}
function stkPace(){
  try{ return fxSafe(); }catch(e){ return null; }
}
function stkPacePaint(){
  var el = $('stk-pace');
  if(!el) return;
  var f = stkPace();
  if(!f){ el.textContent = ''; return; }
  var speed = Math.max(1, Number(f.speed) || 1);
  var ms = Math.max(200, Number(f.tickMs) || 10000);
  /* v4.2.0：一根柱子收 2 次跳动，所以「秒/根」按 2 跳算，别把「秒/跳」当「秒/根」报 */
  var per = fxPointsPerCandle();
  el.textContent = f.paused ? '已暂停' : (speed + '× · ' + Math.round(ms * per / 1000) + ' 秒/根（2 跳）');
}
function stkPulseStart(){
  stkPulseStop();
  var r = stockSafe();
  if(r.live === false){ stkPacePaint(); return; }
  /* 股市与合约共用同一套倍速与暂停：合约页改了速率或按了暂停，
     股市页的定时器按同一个 tickMs 重开；暂停只停自动跳，手动「推进一根」照常。 */
  var f = stkPace();
  if(f && f.paused){ stkPacePaint(); return; }
  var ms = Math.max(200, Number(f && f.tickMs) || Number(r.tickMs) || 10000);
  stkPulseTimer = setInterval(stkPulseOnce, ms);
  stkPacePaint();
}
function stkPulseOnce(){
  var pane = $('p-stock');
  if(!pane || !pane.classList.contains('on')){ stkPulseStop(); return; }
  var f = stkPace();
  if(f && f.paused){ stkPulseStop(); stkPacePaint(); return; }
  var res = null;
  try{ res = ZB.stock.pulse(); }
  catch(e){ stkPulseStop(); return; }
  if(!res || !res.ok) return;
  if(FxCache.view === 'fx'){ var fs = fxPatch(); cashPaintTop(fs && fs.free); }
  else { stkPatchPrices(); cashPaintTop(); }
}
/* 报价与宏观态势变了就地刷新：宏观条、事件按钮与弹窗、行内蜡烛图、价格与持仓市值，但不重建输入框以免打断输入 */
function stkPatchPrices(){
  var r = stockSafe();
  StockCache.rows = r.rows || [];
  stkPaintSummary(r);
  stkPaintMacro(r);
  stkPaintNews(r);
  renderIndex(r.index);
  stkPacePaint();
  var byC = {};
  (r.rows || []).forEach(function(x){ byC[x.code] = x; });
  var DR = ZB_STK.divRate();
  var tip = $('stk-tip');
  var tipCode = (tip && tip.style.display === 'block') ? tip.getAttribute('data-c') : '';
  var box = $('stklist');
  if(box) Array.prototype.forEach.call(box.querySelectorAll('.srow'), function(n){
    var code = n.getAttribute('data-c');
    var it = byC[code];
    if(!it) return;
    var spk = n.querySelector('.sk-spark');
    var rowCs = stockCandles(it.code);
    if(spk) spk.innerHTML = stockSpark(rowCs.length ? rowCs : it.candles, it.hist);
    var b = n.querySelector('.sk-px b');
    if(b) b.textContent = fmtPrice(it.price);
    var s = n.querySelector('.sk-px > span');
    if(s){
      var q = Number(it.pct) || 0;
      s.className = q > 0 ? 'sk-up' : (q < 0 ? 'sk-dn' : 'sk-flat');
      s.textContent = (q > 0 ? '+' : '') + q.toFixed(2) + '%';
    }
    var chgEl = n.querySelector('.sk-px .sk-chg');
    if(chgEl){
      var c10 = Number(it.chg10) || 0;
      chgEl.className = 'sk-chg ' + (c10 > 0 ? 'sk-up' : (c10 < 0 ? 'sk-dn' : 'sk-flat'));
      chgEl.textContent = (c10 > 0 ? '+' : '') + c10.toFixed(2) + '% · 10 轮';
    }
    var metaOne = n.querySelector('.sk-meta.one');
    if(metaOne){
      var heldObj = stkRowHeldHtml(it, DR);
      metaOne.innerHTML = heldObj.html;
      metaOne.title = heldObj.title;
    }
    var mainEl = n.querySelector('.sk-main');
    if(mainEl){
      var ev = (it.events && it.events.length) ? it.events[0] : null;
      var evEl = mainEl.querySelector('.stk-ev');
      if(ev){
        var evTxt = ev.title || evTitle(ev.note);
        if(!evEl){
          evEl = document.createElement('div');
          evEl.className = 'sk-meta stk-ev';
          if(metaOne && metaOne.nextSibling) mainEl.insertBefore(evEl, metaOne.nextSibling);
          else mainEl.appendChild(evEl);
        }
        if(evEl.textContent !== evTxt) evEl.textContent = evTxt;
      }else if(evEl){
        evEl.parentNode.removeChild(evEl);
      }
    }
    if(tipCode && tipCode === code && tip){
      tip.innerHTML = '<b>' + esc(it.name) + '（' + esc(it.code) + '）</b>'
        + '<div style="color:var(--dim);font-size:9.5px;margin-bottom:2px">'
        + (rowCs.length ? '最近 ' + rowCs.length + ' 根 · 每根 ' + fxPointsPerCandle() + ' 跳 · 与合约图同源' : '最近 10 轮股价') + '</div>'
        + sparkSvg(rowCs.length ? rowCs : it.hist, it.pct);
    }
  });
}

/* 每次重绘缓存一份行情，鼠标在流水上滑时不必反复读聊天变量 */
var StockCache = { rows: [] };

function stockRowByCode(code){
  var hit = (StockCache.rows || []).find(function(x){ return x.code === code; });
  if(hit) return hit;
  var r = stockSafe();
  StockCache.rows = r.rows || [];
  return (StockCache.rows.find(function(x){ return x.code === code; })) || null;
}

function hideStkTip(){
  var tip = $('stk-tip');
  if(tip) tip.style.display = 'none';
}

function showStkTip(e, code){
  var tip = $('stk-tip');
  if(!tip) return;
  var it = stockRowByCode(code);
  if(!it){ hideStkTip(); return; }
  if(tip.getAttribute('data-c') !== code){
    tip.setAttribute('data-c', code);
    var cs = stockCandles(it.code);
    tip.innerHTML = '<b>' + esc(it.name) + '（' + esc(it.code) + '）</b>'
      + '<div style="color:var(--dim);font-size:9.5px;margin-bottom:2px">'
      + (cs.length ? '最近 ' + cs.length + ' 根 · 每根 ' + fxPointsPerCandle() + ' 跳 · 与合约图同源' : '最近 10 轮股价') + '</div>'
      + sparkSvg(cs.length ? cs : it.hist, it.pct);
  }
  tip.style.display = 'block';
  var x = e.clientX + 14, y = e.clientY + 14;
  var w = tip.offsetWidth || 190, hh = tip.offsetHeight || 80;
  if(x + w > window.innerWidth - 8) x = window.innerWidth - w - 8;
  if(y + hh > window.innerHeight - 8) y = e.clientY - hh - 10;
  tip.style.left = x + 'px';
  tip.style.top = Math.max(8, y) + 'px';
}

/* 本轮特殊事件：原来钉在页面最下方的整块列表，现在收进「事件」按钮里点开才看。
   面板是固定定位的，所以位置按按钮的矩形算，窄屏时自动夹进视口。 */
function newsPopBox(){ return $('stk-news-pop'); }

function closeNewsPop(){
  var b = newsPopBox();
  if(b) b.style.display = 'none';
}

function toggleNewsPop(){
  var b = newsPopBox(), btn = $('btn-stk-news');
  if(!b || !btn) return;
  if(b.style.display === 'block'){ closeNewsPop(); return; }
  // 先显示再量尺寸，隐藏元素 offsetWidth 是 0
  b.style.display = 'block';
  var r = btn.getBoundingClientRect();
  var w = b.offsetWidth || 300, hh = b.offsetHeight || 200;
  var x = Math.max(10, Math.min(r.right - w, window.innerWidth - w - 10));
  var y = r.bottom + 8;
  if(y + hh > window.innerHeight - 10) y = Math.max(10, r.top - hh - 8);
  b.style.left = x + 'px';
  b.style.top = y + 'px';
}

if($('btn-stk-news')){
  $('btn-stk-news').addEventListener('click', function(e){
    e.stopPropagation();
    toggleNewsPop();
  });
}

/* 点别处、按 Esc、切标签页都收起来；点面板内部不关 */
document.addEventListener('click', function(e){
  var b = newsPopBox();
  if(!b || b.style.display !== 'block') return;
  if(b.contains(e.target)) return;
  if(e.target && e.target.closest && e.target.closest('#btn-stk-news')) return;
  closeNewsPop();
});

document.addEventListener('keydown', function(e){
  if(e.key === 'Escape' || e.keyCode === 27) closeNewsPop();
});

/* 杠杆菜单：贴着按钮弹，选完倍率就关；点别处也关 */
var LG = { code: '', at: 0 };

function closeLevMenu(){
  var box = $('lg-menu');
  if(box) box.style.display = 'none';
  LG.code = '';
}

function openLevMenu(btn, code){
  var box = $('lg-menu');
  if(!box) return;
  LG.code = code;
  box.style.display = 'block';
  var r = btn.getBoundingClientRect();
  var w = box.offsetWidth || 210, h = box.offsetHeight || 92;
  var x = r.right - w;
  if(x < 8) x = 8;
  var y = r.bottom + 4;
  if(y + h > window.innerHeight - 8) y = r.top - h - 4;
  box.style.left = Math.max(8, x) + 'px';
  box.style.top = Math.max(8, y) + 'px';
}

/* 行内买卖：委托给容器，省得每次重绘都重新绑一遍 */
if($('stklist')) $('stklist').addEventListener('click', async function(e){
  var btn = e.target && e.target.closest ? e.target.closest('button[data-a]') : null;
  if(!btn) return;
  var row = btn.closest('.srow');
  if(!row) return;
  var code = row.getAttribute('data-c');
  var inp = row.querySelector('.sk-q');
  var q = Math.max(1, Math.floor(Number(inp && inp.value) || 0));
  var act = btn.getAttribute('data-a');
  if(act === 'all'){
    var rw = stockRowByCode(code);
    if(!rw || !rw.hold){ toast('你没有这只票', 'err'); return; }
    if(!await dlgConfirm('一键卖出「' + rw.name + '」全部 ' + ZB.stock.shares(rw.hold) + ' 股？\n'
      + '按现价 ' + fmtPrice(rw.price) + ' 结算，回款 ' + fmt(Math.round(rw.price * rw.hold * 100) / 100) + ' CR'
      + (debtOf() > 0 ? '，先还融资再进资金。' : '。'))) return;
    var ra;
    try{ ra = ZB.stock.sellAll(code); }
    catch(errA){ toast('卖出失败：' + (errA && errA.message ? errA.message : errA), 'err'); return; }
    if(!ra || !ra.ok){ toast((ra && ra.msg) || '卖出失败', 'err'); return; }
    toast('已一键卖出 ' + ZB.stock.shares(ra.qty) + ' 股，回款 ' + fmt(ra.gain) + ' CR'
      + (ra.repaid > 0 ? '（还融资 ' + fmt(ra.repaid) + '）' : ''), 'ok');
    refreshCash();
    renderStock();
    return;
  }
  if(act === 'lev'){
    openLevMenu(btn, code);
    return;
  }
  if(act === 'take'){
    var it0 = stockRowByCode(code);
    var rest = it0 ? Math.max(0, it0.shares - it0.hold) : 0;
    var price0 = it0 ? it0.price : 0;
    var cost0 = Math.round(rest * price0 * 100) / 100;
    if(!await dlgConfirm('收购「' + (it0 ? it0.name : code) + '」剩余 ' + ZB.stock.shares(rest) + ' 股？\n'
      + '作价 ' + fmt(cost0) + ' CR，成交后成为全资子公司，之后每轮按市值拿分红。')) return;
    var rt;
    try{ rt = ZB.stock.take(code); }
    catch(err2){ toast('收购失败：' + (err2 && err2.message ? err2.message : err2), 'err'); return; }
    if(!rt || !rt.ok){ toast((rt && rt.msg) || '收购失败', 'err'); return; }
    toast('「' + rt.name + '」已全资收购 · 每轮分红约 ' + fmt(rt.dividend) + ' CR', 'ok');
    refreshCash();
    renderStock();
    return;
  }
  if(act === 'fav'){
    var fr = ZB.stock.fav(code);
    toast(fr && fr.ok ? (fr.fav ? '已收藏，置顶显示' : '已取消收藏') : ((fr && fr.msg) || '收藏失败'), fr && fr.ok ? 'ok' : 'err');
    renderStock();
    return;
  }
  var res;
  try{
    res = (act === 'max') ? ZB.stock.buyMax(code)
        : (act === 'buy') ? ZB.stock.buy(code, q) : ZB.stock.sell(code, q);
  }catch(err){
    toast('交易失败：' + (err && err.message ? err.message : err), 'err');
    return;
  }
  if(!res || !res.ok){ toast((res && res.msg) || '交易失败', 'err'); return; }
  if(act === 'max') toast('已买满 ' + fmt(res.qty) + ' 股 · 花费 ' + fmtPrice(res.cost) + ' CR'
      + (res.dust ? ' · 余 ' + fmtPrice(res.cashAfter) + ' CR（买不满一股的零头）' : ''), 'ok');
  else if(act === 'buy') toast('买入 ' + fmt(res.qty) + ' 股 · 花费 ' + fmt(res.cost) + ' CR', 'ok');
  else toast('卖出 ' + fmt(res.qty) + ' 股 · 回款 ' + fmt(res.gain) + ' CR', 'ok');
  refreshCash();
  renderStock();
});

/* 排序条：点一档排一档；同一档再点，引擎里会翻方向。右端那一组是排版开关，走另一条路 */
if($('stk-sortbar')) $('stk-sortbar').addEventListener('click', function(e){
  var lb = e.target && e.target.closest ? e.target.closest('button[data-lay]') : null;
  if(lb){
    var want = Number(lb.getAttribute('data-lay'));
    var lr;
    try{ lr = ZB.stock.layout(want); }
    catch(errL){ toast('排版没存上：' + (errL && errL.message ? errL.message : errL), 'err'); return; }
    if(lr && lr.ok === false){ toast(lr.msg || '排版没存上', 'err'); return; }
    renderStock();
    toast(want === 1 ? '一行一只' : ('一行摆 ' + want + ' 只'), 'ok');
    return;
  }
  var b = e.target && e.target.closest ? e.target.closest('button[data-sort]') : null;
  if(!b) return;
  var r;
  try{ r = ZB.stock.sort(b.getAttribute('data-sort')); }
  catch(err){ toast('排序失败：' + (err && err.message ? err.message : err), 'err'); return; }
  if(!r || !r.ok){ toast((r && r.msg) || '排序失败', 'err'); return; }
  toast(r.msg || '已排序');
  renderStock();
});

/* 自定义档：抓住行首的抓手往下拖，就能调顺序（pointer 事件，鼠标和触屏都能用）。
   落点在目标条目上半 → 插到它前面，下半 → 插到它后面；顺序存进行情（ZB.stock.order），下次开面板还是这个排法。 */
var stkDrag = null;
var STK_DRAG_SLOP = 5;      // 挪超过这么多像素才算「拖」，免得把点一下当成拖

function stkSortKeyNow(){
  try{ var st = ZB.stock.sort(); return (st && st.key) || 'custom'; }catch(e){ return 'custom'; }
}
function stkRowsInDom(){
  if(!$('stklist')) return [];
  return Array.prototype.slice.call($('stklist').querySelectorAll('.srow'));
}
function stkDragClean(){
  stkDrag = null;
  document.body.classList.remove('stk-dragging');
  stkRowsInDom().forEach(function(x){
    x.classList.remove('dragging'); x.classList.remove('drag-over'); x.classList.remove('drag-after');
  });
}
/* 拖到列表上下边缘时替玩家滚一下，不然一次只能拖一屏 */
function stkAutoScroll(y){
  var box = $('stklist');
  if(!box) return;
  var sc = box.parentNode;
  while(sc && sc !== document.body && sc.scrollHeight <= sc.clientHeight + 4) sc = sc.parentNode;
  if(!sc || sc === document.body) return;
  var rect = sc.getBoundingClientRect();
  if(y < rect.top + 26) sc.scrollTop -= 9;
  else if(y > rect.bottom - 26) sc.scrollTop += 9;
}
/* 手指/光标停在哪两行之间：返回 {row, after}，after 表示插到这一行后面 */
function stkDropTarget(y){
  var rows = stkRowsInDom().filter(function(x){ return x !== (stkDrag && stkDrag.row); });
  if(!rows.length) return { row:null, after:false };
  for(var i = 0; i < rows.length; i++){
    var rc = rows[i].getBoundingClientRect();
    if(y < rc.top + rc.height / 2) return { row: rows[i], after: false };
  }
  return { row: rows[rows.length - 1], after: true };
}

if($('stklist')){
  $('stklist').addEventListener('pointerdown', function(e){
    if(e.button !== undefined && e.button !== 0) return;
    if(stkSortKeyNow() !== 'custom') return;                  // 只有自定义档能拖
    var row = e.target && e.target.closest ? e.target.closest('.srow') : null;
    if(!row || !row.getAttribute('data-c')) return;
    var grip = e.target.closest('.sk-grip');
    if(!grip){
      if(e.pointerType && e.pointerType !== 'mouse') return;   // 触屏只认抓手，不然会跟滚动打架
      if(e.target.closest('button, input, a, select, textarea')) return;
    }
    hideStkTip();
    stkDrag = { code: row.getAttribute('data-c') || '', row: row, y0: e.clientY, x0: e.clientX, moved: false, pid: e.pointerId };
  });

  document.addEventListener('pointermove', function(e){
    if(!stkDrag || e.pointerId !== stkDrag.pid) return;
    if(!stkDrag.moved){
      if(Math.abs(e.clientY - stkDrag.y0) < STK_DRAG_SLOP && Math.abs(e.clientX - stkDrag.x0) < STK_DRAG_SLOP) return;
      stkDrag.moved = true;
      stkDrag.row.classList.add('dragging');
      document.body.classList.add('stk-dragging');
      try{ window.getSelection().removeAllRanges(); }catch(err0){ swallow('cap', '清选区', err0); }
    }
    e.preventDefault();
    stkAutoScroll(e.clientY);
    var t = stkDropTarget(e.clientY);
    stkRowsInDom().forEach(function(x){ x.classList.remove('drag-over'); x.classList.remove('drag-after'); });
    if(t.row){ t.row.classList.add('drag-over'); if(t.after) t.row.classList.add('drag-after'); }
  });

  document.addEventListener('pointerup', function(e){
    if(!stkDrag || e.pointerId !== stkDrag.pid) return;
    var d = stkDrag;
    if(!d.moved){ stkDrag = null; return; }                    // 没挪动就是点了一下，交给 click
    var t = stkDropTarget(e.clientY);
    stkDragClean();
    if(!t.row || !d.code) return;
    var to = t.row.getAttribute('data-c') || '';
    if(!to || to === d.code) return;
    var ord = stkRowsInDom().map(function(x){ return x.getAttribute('data-c'); }).filter(function(c){ return c && c !== d.code; });
    var at = ord.indexOf(to);
    if(at < 0) return;
    ord.splice(t.after ? at + 1 : at, 0, d.code);
    var rr;
    try{ rr = ZB.stock.order(ord); }
    catch(err4){ toast('保存顺序失败：' + (err4 && err4.message ? err4.message : err4), 'err'); return; }
    if(rr && rr.ok === false){ toast(rr.msg || '保存顺序失败', 'err'); return; }
    renderStock();
    toast('显示顺序已保存', 'ok');
  });

  document.addEventListener('pointercancel', function(e){
    if(!stkDrag || e.pointerId !== stkDrag.pid) return;
    stkDragClean();
  });
}

function debtOf(){
  try{ return Number(ZB.stock.state().debt) || 0; }catch(e){ return 0; }
}

if($('lg-menu')){
  $('lg-menu').addEventListener('click', async function(e){
    var b = e.target && e.target.closest ? e.target.closest('button[data-mult]') : null;
    if(!b) return;
    var mult = Number(b.getAttribute('data-mult'));
    var code = LG.code;
    closeLevMenu();
    if(!code) return;
    var rw = stockRowByCode(code);
    if(!rw){ toast('这只票不见了，刷新一下', 'err'); return; }
    var cash = Number(ZB.stock.state().cash) || 0;
    var power = cash * mult;
    var n = Math.min(Math.floor(power / rw.price), Math.max(0, rw.shares - rw.hold));
    if(n <= 0){ toast('本金不够买一股，或者这只票已经被你买完了', 'err'); return; }
    var cost = Math.round(rw.price * n * 100) / 100;
    var fin = Math.max(0, Math.round((cost - cash) * 100) / 100);
    if(!await dlgConfirm('杠杆「' + rw.name + '」' + mult + 'X？\n'
      + '保证金 ' + fmt(cash) + ' CR，融资 ' + fmt(fin) + ' CR，合计买入 ' + ZB.stock.shares(n) + ' 股（' + fmt(cost) + ' CR）。\n'
      + (fin > 0 ? '每轮行情后持仓市值跌破负债的 1.02 倍会强制平仓。' : '本金够付，不产生负债。')
      + (mult >= 100 ? '\n\n九十九倍融资：现价往下跳 1% 就是爆仓，股价抖一下你就没了。' : ''))) return;
    var rr;
    try{ rr = ZB.stock.lever(code, mult); }
    catch(errL){ toast('加杠杆失败：' + (errL && errL.message ? errL.message : errL), 'err'); return; }
    if(!rr || !rr.ok){ toast((rr && rr.msg) || '加杠杆失败', 'err'); return; }
    toast('已 ' + mult + 'X 杠杆买入 ' + ZB.stock.shares(rr.qty) + ' 股'
      + (rr.financed > 0 ? '，融资 ' + fmt(rr.financed) + ' CR' : '，没动杠杆'), 'ok');
    refreshCash();
    renderStock();
  });
  // 点空白处关菜单（只绑一次，用捕获阶段，别干扰行内操作）
  document.addEventListener('mousedown', function(e){
    var box = $('lg-menu');
    if(!box || box.style.display === 'none') return;
    if(box.contains(e.target)) return;
    if(e.target && e.target.closest && e.target.closest('[data-a="lev"]')) return;
    closeLevMenu();
  }, true);
}

/* 双击数量框：按现价把现金能买的最大股数填进去（引擎算，面板只负责填） */
if($('stklist')){
  $('stklist').addEventListener('dblclick', function(e){
    var inp = e.target && e.target.closest ? e.target.closest('input.sk-q') : null;
    if(!inp) return;
    var row = inp.closest('.srow');
    var code = row && row.getAttribute('data-c');
    if(!code) return;
    var r = null;
    try{ r = ZB.stock.maxQty(code); }
    catch(err){ toast('算不出来：' + (err && err.message ? err.message : err), 'err'); return; }
    if(!r || r.ok === false || !r.qty){ toast((r && r.msg) || '买不满一股', 'err'); return; }
    inp.value = r.qty;
    inp.classList.add('maxed');
    setTimeout(function(){ inp.classList.remove('maxed'); }, 900);
    toast('已填入 ' + fmt(r.qty) + ' 股 · 约 ' + fmt(r.cost) + ' CR（双击数量框填满）', 'ok');
  });
}

/* 指数上的「实时」小灯：点一下暂停跳动，再点恢复 */
if($('stk-live')){
  $('stk-live').addEventListener('click', function(){
    var on = true;
    try{ on = ZB.stock.state().live !== false; }catch(err){ swallow('user', '用户操作', err); }
    var r = null;
    try{ r = ZB.stock.live(!on); }
    catch(errL){ toast('切不动：' + (errL && errL.message ? errL.message : errL), 'err'); return; }
    if(r && r.ok === false){ toast(r.msg || '切不动', 'err'); return; }
    stkPulseStop();
    renderStock();
    toast(on ? '实时行情已暂停——回合更新照旧' : '实时行情已恢复，每 10 秒跳一次', on ? '' : 'ok');
  });
}

if($('stklist')){
  $('stklist').addEventListener('mouseover', function(e){
    var row = e.target && e.target.closest ? e.target.closest('.srow') : null;
    if(!row || !row.getAttribute('data-c')) return;
    showStkTip(e, row.getAttribute('data-c'));
  });
  $('stklist').addEventListener('mousemove', function(e){
    var row = e.target && e.target.closest ? e.target.closest('.srow') : null;
    if(!row || !row.getAttribute('data-c')) { hideStkTip(); return; }
    showStkTip(e, row.getAttribute('data-c'));
  });
  $('stklist').addEventListener('mouseleave', hideStkTip);
}

/* 上市：借详情那个弹层，填名字 + 选主营与板块，价格不让改 */
function openIpo(){
  var st = null;
  try{ st = ZB.stock.state(); }catch(e){ st = null; }
  var cats = (st && st.cats) || [];
  var cost = (st && st.ipoCost) || 100e8;
  var cash = (st && st.cash) || 0;
  var short = Math.max(0, cost - cash);

  $('sh-name').textContent = '为我方势力挂牌上市';
  if($('sh-form')) $('sh-form').textContent = '门槛 ' + fmt(cost) + ' CR';

  var catHtml = cats.map(function(c, i){
    return '<option value="' + esc(c.key) + '"' + (i===0?' selected':'') + '>' + esc(c.name) + '</option>';
  }).join('');

  $('sh-body').innerHTML =
    + (short > 0
        ? '<div class="note" style="margin-bottom:8px;color:var(--red,#c25)">上市需缴纳 ' + fmt(cost)
          + ' CR，现在只有 ' + fmt(cash) + ' CR，还差 ' + fmt(short) + ' CR。</div>'
        : '<div class="note" style="margin-bottom:8px">上市需缴纳 <b>' + fmt(cost) + ' CR</b>。'
          + '</div>')
    + '<div style="display:flex;flex-direction:column;gap:8px">'
      + '<input class="inp" id="ipo-name" maxlength="28" placeholder="公司名称（例：赤月军团重工联合体）" style="width:100%">'
      + '<input class="inp" id="ipo-biz" maxlength="40" placeholder="主营业务（例：军械制造与矿石精炼）" style="width:100%">'
      + '<label style="display:flex;align-items:center;gap:8px;font-size:11px">'
        + '<span style="min-width:56px;color:var(--dim,#7d94a0)">板块</span>'
        + '<select class="inp" id="ipo-cat" style="flex:1">' + catHtml + '</select>'
      + '</label>'
      + '<div class="note" id="ipo-cat-hint" style="margin:0"></div>'
    + '</div>';

  $('sh-act').innerHTML = '<button class="btn pri" id="ipo-ok"' + (short > 0 ? ' disabled' : '') + '>'
    + (short > 0 ? '资金不足' : '缴纳 ' + fmt(cost) + ' CR 并上市') + '</button>'
    + '<button class="btn" id="ipo-cancel">取消</button>';
  placeSheet(null);
  setTimeout(function(){ var i = $('ipo-name'); if(i) i.focus(); }, 40);

  var catSel = $('ipo-cat');
  function showHint(){
    if(!catSel) return;
    var hit = null;
    for(var k=0;k<cats.length;k++) if(cats[k].key === catSel.value) hit = cats[k];
    if($('ipo-cat-hint')) $('ipo-cat-hint').textContent = hit ? hit.bias : '';
  }
  if(catSel) catSel.addEventListener('change', showHint);
  showHint();

  if($('ipo-cancel')) $('ipo-cancel').addEventListener('click', closeSheet);
  if($('ipo-ok')) $('ipo-ok').addEventListener('click', function(){
    var el = $('ipo-name');
    var res;
    try{
      res = ZB.stock.ipo(el ? el.value : '', {
        biz: ($('ipo-biz') ? $('ipo-biz').value : ''),
        cat: ($('ipo-cat') ? $('ipo-cat').value : '')
      });
    }
    catch(err){ toast('上市失败：' + (err && err.message ? err.message : err), 'err'); return; }
    if(!res || !res.ok){ toast((res && res.msg) || '上市失败', 'err'); return; }
    closeSheet();
    toast('「' + res.name + '」已上市 · ' + res.catName + ' · 全资持有', 'ok');
    renderStock(); refreshCash();
    try{ if($('grplist')) renderGroup(); }catch(e){ swallow('noisy', '刷新界面', e); }
  });
}

async function doStockRound(){
  var btn = $('btn-stk-live');
  if(!btn || btn.disabled) return;
  var old = btn.innerHTML;
  btn.disabled = true;
  btn.innerHTML = '推进中…';
  var r;
  try{ r = await ZB.stock.round(); }
  catch(e){ r = { ok:false, msg:String(e && e.message ? e.message : e) }; }
  btn.disabled = false;
  btn.innerHTML = old;
  if(!r || !r.ok){
    // 模型返回了什么原文，放在控制台里：是截断、是聊别的、还是格式不对，一眼能分出来
    try{ if(ZB.stock.raw && ZB.stock.raw()) console.warn('[股市] 当前盘面：', ZB.stock.raw()); }catch(e){ swallow('user', '用户操作', e); }
    toast((r && r.msg) || '行情更新失败', 'err');
    return;
  }
  toast('第 ' + (r.tick || r.round) + ' 跳已记录（' + Object.keys(r.candles || {}).length + ' 家公司）', 'ok');
  refreshCash();
  renderStock();
}

if($('btn-stk-live')) $('btn-stk-live').addEventListener('click', doStockRound);
if($('btn-stk-ipo')) $('btn-stk-ipo').addEventListener('click', openIpo);
if($('btn-stk-reset')) $('btn-stk-reset').addEventListener('click', async function(){
  if(!await dlgConfirm('重置＝股市新开：行情、持仓、融资、流水、收藏全部作废，资金回到开局的一千万。\n继续？')) return;
  try{ ZB.stock.reset(); }catch(e){ toast('重置失败：' + e.message, 'err'); return; }
  toast('交易所重新开市：持仓与流水清空，资金回到开局的一笔', 'ok');
  renderStock();
});
/* ---------- 买卖弹层：成交在这里做，确认时再决定填文案还是直接发 ---------- */
var Tk = { code: '' };
function tkState(){
  try{ return ZB.stock.state(); }catch(e){ return null; }
}
function tkRender(){
  var box = $('stk-trade'); if(!box || box.style.display === 'none') return;
  var r = tkState(); if(!r) return;
  var sel = $('tk-code');
  if(sel){
    var keep = Tk.code || sel.value || (r.rows[0] && r.rows[0].code) || '';
    sel.innerHTML = (r.rows || []).map(function(it){
      return '<option value="' + esc(it.code) + '">' + esc(it.name) + ' · ' + fmtPrice(it.price) + ' CR · 持 ' + fmt(it.hold) + '</option>';
    }).join('');
    if(keep) sel.value = keep;
    Tk.code = sel.value || '';
  }
  var it = (r.rows || []).filter(function(x){ return x.code === Tk.code; })[0];
  if($('tk-stat')){
    $('tk-stat').textContent = it
      ? ('现价 ' + fmtPrice(it.price) + ' CR · 持有 ' + fmt(it.hold) + ' 股 · 成本 ' + fmtPrice(it.avg || 0)
        + ' CR/股 · 现金 ' + fmtPrice(r.cash) + ' CR')
      : '先选一只股票';
  }
  if($('tk-prev')){
    try{ $('tk-prev').textContent = ZB.stock.fill(); }
    catch(e){ $('tk-prev').textContent = '预览失败：' + (e && e.message ? e.message : e); }
  }
}
function tkOpen(open){
  var box = $('stk-trade'); if(!box) return;
  box.style.display = open ? '' : 'none';
  if(open) tkRender();
}
function tkAct(kind){
  if(!Tk.code) return toast('先选一只股票', 'err');
  var q = Math.max(1, Math.floor(Number($('tk-qty').value) || 1));
  var res;
  try{
    res = (kind === 'max') ? ZB.stock.buyMax(Tk.code)
      : (kind === 'buy') ? ZB.stock.buy(Tk.code, q) : ZB.stock.sell(Tk.code, q);
  }catch(e){ return toast('交易失败：' + (e && e.message ? e.message : e), 'err'); }
  if(!res || !res.ok) return toast((res && res.msg) || '交易失败', 'err');
  if(kind === 'sell') toast('卖出 ' + fmt(res.qty) + ' 股 · 回款 ' + fmtPrice(res.gain) + ' CR', 'ok');
  else toast('买入 ' + fmt(res.qty) + ' 股 · 花费 ' + fmtPrice(res.cost) + ' CR'
    + (res.dust ? ' · 余 ' + fmtPrice(res.cashAfter) + ' CR（买不满一股的零头）' : ''), 'ok');
  refreshCash();
  renderStock();
  tkRender();
}
if($('btn-stk-trade')) $('btn-stk-trade').addEventListener('click', function(){
  var box = $('stk-trade');
  if(box && box.style.display === 'none') tkOpen(true); else tkOpen(false);
});
if($('tk-code')) $('tk-code').addEventListener('change', function(){ Tk.code = this.value; tkRender(); });
if($('tk-buy')) $('tk-buy').addEventListener('click', function(){ tkAct('buy'); });
if($('tk-sell')) $('tk-sell').addEventListener('click', function(){ tkAct('sell'); });
if($('tk-max')) $('tk-max').addEventListener('click', function(){ tkAct('max'); });
if($('tk-cancel')) $('tk-cancel').addEventListener('click', function(){ tkOpen(false); });
/* 成交确认：只落账，不往输入框塞话——这一轮的操作会作为摘要里的「股市结算」段注入 */
if($('tk-ok')) $('tk-ok').addEventListener('click', function(){
  var r;
  try{ r = ZB.stock.settle(); }
  catch(e){ return toast('结算失败：' + (e && e.message ? e.message : e), 'err'); }
  if(!r || !r.ok){ return toast((r && r.msg) || '结算失败', 'err'); }
  tkOpen(false);
  try{ renderBrief(); }catch(e2){ swallow('noisy', '刷新界面', e2); }
  toast('成交已记进这一轮，结算会随编制摘要注入', 'ok');
});

/* 并入摘要：这一轮的股市结算已经是摘要的一段，这里只是重算一遍并给个确认 */
if($('btn-stk-settle')) $('btn-stk-settle').addEventListener('click', function(){
  var r;
  try{ r = ZB.stock.settle(); }
  catch(e){ r = { ok:false, msg:String(e && e.message ? e.message : e) }; }
  if(!r || !r.ok){ toast((r && r.msg) || '结算失败', 'err'); return; }
  try{ renderBrief(); }catch(e2){ swallow('noisy', '刷新界面', e2); }
  toast('本回合股市结算已并入编制摘要，下一轮生成时一起注入', 'ok');
});

/* 结算文案：占位符模板，和购物车文案同一套路 */
function stkTplVisible(){
  var box = $('stk-tpl-box');
  return !!(box && box.style.display !== 'none');
}
function stkTplPreview(){
  var prev = $('stk-tpl-prev');
  if(!prev) return;
  var ta = $('stk-tpl');
  var tpl = (ta && stkTplVisible()) ? ta.value : null;
  try{ prev.textContent = ZB.stock.fill(tpl); }
  catch(e){ prev.textContent = '预览失败：' + (e && e.message ? e.message : e); }
}
function stkTplOpen(open){
  var box = $('stk-tpl-box');
  if(!box) return;
  box.style.display = open ? '' : 'none';
  if(open){
    var ta = $('stk-tpl');
    if(ta) ta.value = ZB.stock.tpl();
    stkTplPreview();
  }
}
if($('btn-stk-tpl')) $('btn-stk-tpl').addEventListener('click', function(){ stkTplOpen(!stkTplVisible()); });
if($('btn-stk-tpl-close')) $('btn-stk-tpl-close').addEventListener('click', function(){ stkTplOpen(false); });
if($('stk-tpl')) $('stk-tpl').addEventListener('input', stkTplPreview);
if($('btn-stk-tpl-save')) $('btn-stk-tpl-save').addEventListener('click', function(){
  var ta = $('stk-tpl');
  var v = ta ? ta.value : '';
  try{ ZB.stock.setText(v); }catch(e){ toast('保存失败：' + (e && e.message ? e.message : e), 'err'); return; }
  toast('结算文案已保存', 'ok');
  stkTplPreview();
});
if($('btn-stk-tpl-reset')) $('btn-stk-tpl-reset').addEventListener('click', function(){
  try{ ZB.stock.setText(''); }catch(e){ swallow('user', '用户操作', e); }
  var ta = $('stk-tpl');
  if(ta) ta.value = ZB.stock.tpl();
  toast('已恢复默认文案', 'ok');
  stkTplPreview();
});

if($('stk-auto')) $('stk-auto').addEventListener('change', function(){
  try{
    ZB.stock.live(this.checked);
    toast(this.checked ? '实时行情已开启（每 10 秒一跳，2 跳一根）' : '实时行情已暂停（仍可点「推进一根」）', 'ok');
    renderStock();
    if(this.checked) stkPulseStart(); else stkPulseStop();
  }catch(e){ toast('保存失败：' + e.message, 'err'); }
});

/* 换市场模式：只换提示词，不动行情。换完立刻重绘一次，把限幅说明也一起刷新 */
if($('stk-mode')) $('stk-mode').addEventListener('change', function(){
  var key = this.value;
  var r;
  try{ r = ZB.stock.mode(key); }
  catch(e){ toast('切换失败：' + (e && e.message ? e.message : e), 'err'); renderStock(); return; }
  if(!r || !r.ok){
    toast((r && r.msg) || '切换失败', 'err');
    renderStock();
    return;
  }
  if(r.same){ toast(r.msg || '已经是这个模式了', 'ok'); return; }
  toast(r.msg || '市场风格已切换', 'ok');
  renderStock();
});
