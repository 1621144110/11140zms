/* ====================== FX 终端（股市页的第二套 UI） ======================
   原来的股市界面一个字节不动，这里只是同一批数据的另一种画法：
   左栏货币对列表、中栏蜡烛图、右栏保证金下单，底下是持仓与日志。
   所有数字都由 Engine.fx 算好，面板只负责画和转发点击。 */
var FxCache = { view: 'classic', sel: '', orderSel: '', rows: [], pos: [], synced: false, tab: 'pos', speed: 1, paused: false };
var FxChart = {
  geo: null, lastRow: null, lastPos: null, hover: null, ro: null,
  lastW: 0, lastH: 0, lastLen: 0, lastCode: '',
  per: 2, visibleCount: 48, rightOffset: 0,
  ind: { ma: false, boll: false, mark: true },
  colorMode: (function(){ try{ return localStorage.getItem('zb_fx_color_mode') === 'intl' ? 'intl' : 'cn'; }catch(e){ return 'cn'; } })(),
  drag: null, hoverRaf: 0, hoverPending: null,
};

function fxSafe(){
  try{ return ZB.fx.state(); }
  catch(e){ return { list:[], pos:[], log:[], cash:0, used:0, float:0, equity:0, count:0, levs:[1,2,5,10,20,25,50,75,100], feeRate:0.00012, marginMin:100, liqRatio:0.9, tickMs:10000, speed:1, speeds:[1,2,5,10], paused:false }; }
}

function fxPctHtml(v){
  var n = Number(v) || 0;
  var cls = n > 0 ? 'sk-up' : (n < 0 ? 'sk-dn' : 'sk-flat');
  return '<span class="' + cls + '">' + (n > 0 ? '+' : '') + n.toFixed(2) + '%</span>';
}

function fxNum(v){
  var n = Number(v) || 0;
  var neg = n < 0;
  var a = Math.abs(n);
  var s = a.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return (neg ? '-' : '') + s;
}

function fxPx(v){ return (Number(v) || 0).toFixed(2); }

/* 倍速与暂停：按钮亮哪一颗、暂停键写「暂停」还是「继续」，一律看引擎给的状态，
   面板不留第二份记忆——否则切页、重开面板之后两边就对不上了。 */
function fxPaceSync(s){
  var st = s || fxSafe();
  FxCache.paused = !!st.paused;
  FxCache.speed = Number(st.speed) || 1;
  var box = $('fx-pace');
  if(box){
    Array.prototype.forEach.call(box.querySelectorAll('[data-fxspeed]'), function(b){
      var on = (Number(b.getAttribute('data-fxspeed')) || 1) === FxCache.speed;
      if(on) b.classList.add('on'); else b.classList.remove('on');
    });
    var pb = box.querySelector('[data-fxpace]');
    if(pb){
      pb.textContent = FxCache.paused ? '继续' : '暂停';
      if(FxCache.paused) pb.classList.add('on'); else pb.classList.remove('on');
    }
  }
}

/* 持仓与日志两个页签：只切显隐，两块内容都留在 DOM 里，来回切不丢状态 */
function fxTabSet(which){
  var t = (which === 'log') ? 'log' : 'pos';
  FxCache.tab = t;
  var pp = $('fx-pane-pos'), pl = $('fx-pane-log');
  if(pp) pp.style.display = (t === 'pos') ? '' : 'none';
  if(pl) pl.style.display = (t === 'log') ? '' : 'none';
  var ap = $('fx-act-pos'), al = $('fx-act-log');
  if(ap) ap.style.display = (t === 'pos') ? '' : 'none';
  if(al) al.style.display = (t === 'log') ? '' : 'none';
  var bar = $('fx-tabs');
  if(bar) Array.prototype.forEach.call(bar.querySelectorAll('[data-fxtab]'), function(b){
    if(b.getAttribute('data-fxtab') === t) b.classList.add('on'); else b.classList.remove('on');
  });
}

/* 只摆显隐，不重绘：renderStock 尾巴调它，不能再回去调 renderStock */
function stkSubApply(){
  // 第一次进来先问一次引擎存的是哪一套；之后跟着按钮走，不再每帧问
  if(!FxCache.synced){
    FxCache.synced = true;
    try{ FxCache.view = (ZB.fx.view() === 'fx') ? 'fx' : 'classic'; }catch(e){ FxCache.view = 'classic'; }
  }
  var v = FxCache.view;
  var a = $('stk-sub-classic'), b = $('stk-sub-fx');
  if(a) a.style.display = (v === 'fx') ? 'none' : '';
  if(b) b.style.display = (v === 'fx') ? '' : 'none';
  var bar = $('stk-sub');
  if(bar) Array.prototype.forEach.call(bar.querySelectorAll('[data-stksub]'), function(n){
    if(n.getAttribute('data-stksub') === v) n.classList.add('on'); else n.classList.remove('on');
  });
}

/* 两套 UI 互斥显示：选哪套就把另一套整个藏起来，同时把偏好存进 zb_fx */
function stkSubSet(which){
  var v = (which === 'fx') ? 'fx' : 'classic';
  FxCache.view = v;
  FxCache.synced = true;
  try{ ZB.fx.setView(v); }catch(e){ swallow('user', '用户操作', e); }
  stkSubApply();
  if(v === 'fx'){ renderFx(); } else { renderStock(); }
  stkPulseStart();
}

/* ---------- 下面全是对账：保证金、名义、手续费、爆仓价 ---------- */
function fxLevList(state){
  var s = state || fxSafe();
  return (s.levs && s.levs.length) ? s.levs : [1,2,5,10,20,25,50,75,100];
}

function fxOrder(state){
  var s = state || null;
  var levs = fxLevList(s);
  var idx = $('fx-lev') ? (Number($('fx-lev').value) || 0) : 0;
  if(idx < 0) idx = 0;
  if(idx >= levs.length) idx = levs.length - 1;
  var lev = levs[idx];
  var margin = $('fx-margin') ? (Number($('fx-margin').value) || 0) : 0;
  if(margin < 0) margin = 0;
  var code = FxCache.orderSel || FxCache.sel || '';
  var pv = null;
  try{ pv = ZB.fx.preview(lev, margin, code); }catch(e){ pv = null; }
  if(!pv || typeof pv !== 'object'){
    var st = s || fxSafe();
    var lr = Number(st.liqRatio) || 0.9;
    var fr = Number(st.feeRate) || 0.00012;
    pv = {
      notional: Math.round(margin * lev * 100) / 100,
      fee: Math.round(margin * lev * fr * 100) / 100,
      feeRate: fr,
      sweep: lev > 0 ? Math.round((lr / lev) * 1000) / 10 : 0,
      shares: 0, liqLong: 0, liqShort: 0,
    };
  }
  return {
    lev: lev, idx: idx, margin: margin,
    notional: pv.notional, fee: pv.fee, feeRate: pv.feeRate, sweep: pv.sweep,
    shares: pv.shares, liqLong: pv.liqLong, liqShort: pv.liqShort,
  };
}

function fxCalcShow(state){
  var o = fxOrder(state);
  if($('fx-lev-tx')) $('fx-lev-tx').textContent = o.lev + 'X';
  if($('fx-notional')) $('fx-notional').textContent = fxNum(o.notional);
  if($('fx-shares')) $('fx-shares').textContent = o.shares > 0 ? fxNum(o.shares) : '—';
  if($('fx-fee')) $('fx-fee').textContent = fxNum(o.fee) + ' CR';
  if($('fx-feerate')) $('fx-feerate').textContent = (o.feeRate * 100).toFixed(3) + '%';
  if($('fx-sweep')) $('fx-sweep').textContent = o.sweep.toFixed(2) + '%';
  if($('fx-liq-long')) $('fx-liq-long').textContent = o.liqLong > 0 ? fxPx(o.liqLong) : '—';
  if($('fx-liq-short')) $('fx-liq-short').textContent = o.liqShort > 0 ? fxPx(o.liqShort) : '—';
}

/* ---------- 行情跳一下就地刷新，不重建整个界面 ---------- */
function fxPatch(){
  var s = fxSafe();
  FxCache.rows = s.list || [];
  FxCache.pos = s.pos || [];
  if($('fx-equity')) $('fx-equity').textContent = fxNum(s.equity);
  if($('fx-free')) $('fx-free').textContent = fxNum(s.free);
  if($('fx-used')) $('fx-used').textContent = fxNum(s.used);
  var fe = $('fx-float');
  if(fe){
    fe.textContent = (s.float > 0 ? '+' : '') + fxNum(s.float);
    fe.className = s.float > 0 ? 'up' : (s.float < 0 ? 'dn' : '');
  }
  var byC = {};
  (s.list || []).forEach(function(x){ byC[x.code] = x; });
  var box = $('fx-watch-list');
  if(box) Array.prototype.forEach.call(box.querySelectorAll('.fx-wrow'), function(n){
    var it = byC[n.getAttribute('data-fxc')];
    if(!it) return;
    var q = n.querySelector('.q b');
    if(q) q.textContent = fxPx(it.price);
    var p = n.querySelector('.q span');
    if(p){
      var v = Number(it.pct) || 0;
      p.className = v > 0 ? 'sk-up' : (v < 0 ? 'sk-dn' : 'sk-flat');
      p.textContent = (v > 0 ? '+' : '') + v.toFixed(2) + '%';
    }
  });
  var cur = byC[FxCache.sel];
  if(cur){
    if($('fx-mid-price')) $('fx-mid-price').textContent = fxPx(cur.price);
    var mp = $('fx-mid-pct');
    if(mp){
      var q2 = Number(cur.pct) || 0;
      mp.className = q2 > 0 ? 'sk-up' : (q2 < 0 ? 'sk-dn' : 'sk-flat');
      mp.textContent = (q2 > 0 ? '+' : '') + q2.toFixed(2) + '%';
    }
    var ms = $('fx-mid-sub');
    if(ms) ms.textContent = (s.paused ? '行情已暂停 · ' : '') + '相对基准 '
      + ((Number(cur.pct) || 0) > 0 ? '+' : '') + (Number(cur.pct) || 0).toFixed(2)
      + '% · 本根 ' + ((Number(cur.pct1) || 0) > 0 ? '+' : '') + (Number(cur.pct1) || 0).toFixed(2) + '%';
    fxChartDraw(cur, s.pos);
  }
  fxCalcShow(s);
  fxPosDraw(s);
  return s;
}

/* ---------- 蜡烛图 ---------- */
function fxCandles(code, per){
  try{
    var p = per || FxChart.per || 2;
    var a = ZB.fx.candles(code, 240, p);
    return (a && a.length) ? a : [];
  }catch(e){ return []; }
}

/* 逻辑时钟只在面板里再算一遍：引擎的 stockClockName 在另一个闭包里，
   跨作用域调用会在真实酒馆里抛 ReferenceError，图与下拉一起消失。 */
function fxClockName(tk){
  var t = Math.max(1, Number(tk) || 1);
  var sec = 9 * 3600 + 30 * 60 + ((t - 1) % 60) * 10;
  var hh = String(Math.floor(sec / 3600) % 24);
  var mm = String(Math.floor((sec % 3600) / 60));
  var ss = String(sec % 60);
  if(hh.length < 2) hh = '0' + hh;
  if(mm.length < 2) mm = '0' + mm;
  if(ss.length < 2) ss = '0' + ss;
  return hh + ':' + mm + ':' + ss;
}
function fxClockStamp(tk, withSec){
  var t = Math.max(1, Number(tk) || 1);
  var hms = fxClockName(t);
  return 'D' + (Math.floor((t - 1) / 60) + 1) + ' ' + (withSec ? hms : hms.slice(0, 5));
}

function fxChartColors(){
  var intl = FxChart.colorMode === 'intl';
  return {
    up: intl ? 'var(--mkt-dn, #3ddc97)' : 'var(--mkt-up, #ff6b7a)',
    dn: intl ? 'var(--mkt-up, #ff6b7a)' : 'var(--mkt-dn, #3ddc97)',
    flat: 'var(--ink3, #8a97a0)',
  };
}

function fxComputeMA(allCs, period){
  var out = new Array(allCs.length);
  var sum = 0;
  for(var i = 0; i < allCs.length; i += 1){
    sum += Number(allCs[i].c) || 0;
    if(i >= period) sum -= Number(allCs[i - period].c) || 0;
    out[i] = i >= period - 1 ? (sum / period) : null;
  }
  return out;
}

function fxComputeBOLL(allCs, period, mult){
  var n = period || 20, k = mult || 2;
  var mid = new Array(allCs.length), up = new Array(allCs.length), dn = new Array(allCs.length);
  for(var i = 0; i < allCs.length; i += 1){
    if(i < n - 1){ mid[i] = up[i] = dn[i] = null; continue; }
    var s = 0;
    for(var j = i - n + 1; j <= i; j += 1) s += Number(allCs[j].c) || 0;
    var mean = s / n;
    var v = 0;
    for(var j2 = i - n + 1; j2 <= i; j2 += 1){
      var d = (Number(allCs[j2].c) || 0) - mean;
      v += d * d;
    }
    var sd = Math.sqrt(v / n);
    mid[i] = mean;
    up[i] = mean + k * sd;
    dn[i] = mean - k * sd;
  }
  return { mid: mid, up: up, dn: dn };
}

function fxChartToolsSync(){
  var perBar = $('fx-per-bar');
  if(perBar) Array.prototype.forEach.call(perBar.querySelectorAll('[data-fxper]'), function(b){
    if(Number(b.getAttribute('data-fxper')) === FxChart.per) b.classList.add('on');
    else b.classList.remove('on');
  });
  var indBar = $('fx-ind-bar');
  if(indBar) Array.prototype.forEach.call(indBar.querySelectorAll('[data-fxind]'), function(b){
    var key = b.getAttribute('data-fxind');
    if(FxChart.ind[key]) b.classList.add('on');
    else b.classList.remove('on');
  });
  var colBtn = $('fx-col-btn');
  if(colBtn){
    colBtn.textContent = FxChart.colorMode === 'intl' ? '绿涨' : '红涨';
    if(FxChart.colorMode === 'intl') colBtn.classList.add('on');
    else colBtn.classList.remove('on');
  }
  var rst = $('fx-chart-reset');
  if(rst){
    rst.style.display = (FxChart.rightOffset > 0 || FxChart.visibleCount !== 48) ? '' : 'none';
  }
}

function fxChartHoverHide(){
  FxChart.hover = null;
  FxChart.hoverPending = null;
  var tip = $('fx-tip');
  if(tip) tip.style.display = 'none';
  var xh = $('fx-xhair');
  if(xh) xh.innerHTML = '';
}

function fxChartHoverAt(clientX, clientY){
  var chart = $('fx-chart');
  var tip = $('fx-tip');
  var g = FxChart.geo;
  if(!chart || !tip || !g || !g.cs || !g.cs.length){
    fxChartHoverHide();
    return;
  }
  var cr = chart.getBoundingClientRect();
  if(!(cr.width > 0) || !(cr.height > 0)){
    fxChartHoverHide();
    return;
  }
  var vx = ((clientX - cr.left) / cr.width) * g.W;
  var vy = ((clientY - cr.top) / cr.height) * g.H;
  // 指针移出绘图区（例如滑到右侧价格轴或底部时间轴）时隐藏准星与浮窗
  if(vx < g.pl || vx > g.W - g.pr || vy < g.pt || vy > g.pt + g.ih){
    fxChartHoverHide();
    return;
  }
  FxChart.hover = { x: clientX, y: clientY };
  var i = Math.floor((vx - g.pl) / g.step);
  if(i < 0) i = 0;
  if(i > g.cs.length - 1) i = g.cs.length - 1;
  var k = g.cs[i];
  var cx = g.pl + g.step * i + g.step / 2;
  var pc = i > 0 ? g.cs[i - 1].c : k.o;
  var d = pc > 0 ? (k.c / pc - 1) * 100 : 0;
  var amp = k.l > 0 ? ((k.h - k.l) / k.l) * 100 : 0;
  var cls = d > 0 ? (FxChart.colorMode === 'intl' ? 'sk-dn' : 'sk-up') : (d < 0 ? (FxChart.colorMode === 'intl' ? 'sk-up' : 'sk-dn') : 'sk-flat');
  var when = g.timed ? fxClockStamp(k.t, g.showSec) : ('第 ' + (g.startIdx + i + 1) + ' 根');
  var hoverPrice = g.hi - ((vy - g.pt) / g.ih) * g.span;
  var pDec = Math.max(2, g.dec || 2);

  var xh = $('fx-xhair');
  if(xh){
    var hiX = Math.max(g.pl, cx - g.step / 2);
    var hiW = Math.max(2, Math.min(g.W - g.pr - hiX, g.step));
    var pyClamp = Math.max(g.pt + 7, Math.min(g.pt + g.ih - 7, vy));
    var txW = Math.max(54, Math.min(112, when.length * 6.2 + 12));
    var txClamp = Math.max(g.pl + txW / 2, Math.min(g.W - g.pr - txW / 2, cx));
    xh.innerHTML = ''
      + '<rect x="' + hiX.toFixed(1) + '" y="' + g.pt + '" width="' + hiW.toFixed(1) + '" height="' + g.ih + '" fill="var(--ink3)" fill-opacity=".11"/>'
      + '<line x1="' + cx.toFixed(1) + '" y1="' + g.pt + '" x2="' + cx.toFixed(1) + '" y2="' + (g.pt + g.ih) + '" stroke="var(--ink3)" stroke-opacity=".65" stroke-width="1" stroke-dasharray="3 3"/>'
      + '<line x1="' + g.pl + '" y1="' + vy.toFixed(1) + '" x2="' + (g.W - g.pr) + '" y2="' + vy.toFixed(1) + '" stroke="var(--ink3)" stroke-opacity=".55" stroke-width="1" stroke-dasharray="3 3"/>'
      + '<rect x="' + (g.W - g.pr + 3) + '" y="' + (pyClamp - 7).toFixed(1) + '" width="' + (g.pr - 6) + '" height="14" rx="2" fill="var(--ink2)"/>'
      + '<text x="' + (g.W - g.pr + 6) + '" y="' + (pyClamp + 3.5).toFixed(1) + '" fill="var(--bg)" font-size="10" font-weight="700" font-family="var(--font-num)">' + hoverPrice.toFixed(pDec) + '</text>'
      + '<rect x="' + (txClamp - txW / 2).toFixed(1) + '" y="' + (g.pt + g.ih + 3) + '" width="' + txW.toFixed(1) + '" height="15" rx="2" fill="var(--ink2)"/>'
      + '<text x="' + txClamp.toFixed(1) + '" y="' + (g.pt + g.ih + 13.5) + '" text-anchor="middle" fill="var(--bg)" font-size="9.5" font-weight="700" font-family="var(--font-num)">' + esc(when) + '</text>';
  }

  var host = chart.offsetParent || chart.parentNode;
  var hr = host ? host.getBoundingClientRect() : cr;
  tip.innerHTML = '<b>' + fxPx(k.c) + '</b> <span class="' + cls + '">'
    + (d > 0 ? '+' : '') + d.toFixed(2) + '%</span>'
    + '<div><i>开</i>' + fxPx(k.o) + '　<i>高</i>' + fxPx(k.h) + '</div>'
    + '<div><i>低</i>' + fxPx(k.l) + '　<i>收</i>' + fxPx(k.c) + '</div>'
    + '<div><i>振幅</i>' + amp.toFixed(2) + '%　<i>时</i>' + esc(when) + '</div>';
  tip.style.display = 'block';
  var tw = tip.offsetWidth || 140, th = tip.offsetHeight || 74;
  var bx = (clientX - hr.left) + 14;
  var by = (clientY - hr.top) + 12;
  if(bx + tw > hr.width - 4) bx = (clientX - hr.left) - tw - 14;
  if(by + th > hr.height - 4) by = hr.height - th - 6;
  tip.style.left = Math.max(2, bx) + 'px';
  tip.style.top = Math.max(2, by) + 'px';
}

function fxChartHoverSchedule(clientX, clientY){
  FxChart.hoverPending = { x: clientX, y: clientY };
  if(FxChart.hoverRaf) return;
  var raf = typeof requestAnimationFrame === 'function' ? requestAnimationFrame : function(fn){ return setTimeout(fn, 0); };
  FxChart.hoverRaf = raf(function(){
    FxChart.hoverRaf = 0;
    if(!FxChart.hoverPending) return;
    var pt = FxChart.hoverPending;
    FxChart.hoverPending = null;
    fxChartHoverAt(pt.x, pt.y);
  });
}

function fxChartDraw(row, posList){
  var el = $('fx-chart');
  if(!el || !row) return;
  var posAll = Array.isArray(posList) ? posList : (FxCache.pos || []);
  FxChart.lastRow = row;
  FxChart.lastPos = posAll;
  var allCs = fxCandles(row.code, FxChart.per);
  // 切换品种时重置历史平移；停在历史区时有新柱到来自动顺移偏移量，避免画面跳走
  if(FxChart.lastCode !== row.code){
    FxChart.lastCode = row.code;
    FxChart.rightOffset = 0;
    FxChart.lastLen = allCs.length;
  } else if(FxChart.rightOffset > 0 && allCs.length > FxChart.lastLen){
    FxChart.rightOffset += (allCs.length - FxChart.lastLen);
  }
  FxChart.lastLen = allCs.length;

  var visN = Math.max(16, Math.min(120, Number(FxChart.visibleCount) || 48));
  var maxOff = Math.max(0, allCs.length - Math.min(visN, allCs.length));
  if(FxChart.rightOffset > maxOff) FxChart.rightOffset = maxOff;
  if(FxChart.rightOffset < 0) FxChart.rightOffset = 0;
  var endIdx = allCs.length - FxChart.rightOffset;
  var startIdx = Math.max(0, endIdx - visN);
  var cs = allCs.slice(startIdx, endIdx);

  var px = Number(row.price) || 0;
  var ref = Number(row.ref) || Number(row.prev) || 0;
  var cols = fxChartColors();
  fxChartToolsSync();

  if($('fx-chart-leg')){
    var leg;
    if(cs.length){
      leg = cs.length + '/' + allCs.length + ' 根 · 每根 ' + FxChart.per + ' 跳 · 收 ' + fxPx(px);
      if(FxChart.rightOffset > 0) leg += ' · 历史回看 -' + FxChart.rightOffset;
      if(allCs.jumps > 0) leg += ' · 跳空 ' + allCs.jumps + ' 处已并线';
    } else {
      leg = '还没攒够跳动，先画出基准价';
    }
    $('fx-chart-leg').textContent = leg;
  }

  /* 1:1 匹配容器真实 CSS 像素宽高；若 ResizeObserver 已缓存尺寸则免每帧同步回流 */
  var W = FxChart.lastW, H = FxChart.lastH;
  if(!(W > 0 && H > 0)){
    var rect = el.getBoundingClientRect ? el.getBoundingClientRect() : null;
    W = Math.max(240, Math.round(rect && rect.width ? rect.width : 0) || 640);
    H = Math.max(240, Math.round(rect && rect.height ? rect.height : 0) || 300);
    FxChart.lastW = W;
    FxChart.lastH = H;
  }
  var pl = 10, pt = 14, pb = 26;

  /* 指标按全量历史计算后再切片，保证视口最左侧的 MA20 / BOLL20 完整准确 */
  var ma5 = FxChart.ind.ma ? fxComputeMA(allCs, 5).slice(startIdx, endIdx) : null;
  var ma10 = FxChart.ind.ma ? fxComputeMA(allCs, 10).slice(startIdx, endIdx) : null;
  var ma20 = FxChart.ind.ma ? fxComputeMA(allCs, 20).slice(startIdx, endIdx) : null;
  var boll = FxChart.ind.boll ? fxComputeBOLL(allCs, 20, 2) : null;
  var bollMid = boll ? boll.mid.slice(startIdx, endIdx) : null;
  var bollUp = boll ? boll.up.slice(startIdx, endIdx) : null;
  var bollDn = boll ? boll.dn.slice(startIdx, endIdx) : null;

  /* 基准价统一与顶部「相对基准」同口径（allCs.base 来自开市基准 basePrice/ref 折算） */
  var base = (typeof allCs.base === 'number' && allCs.base > 0) ? allCs.base : 0;
  if(!base && ref > 0) base = ref;
  var lo = Infinity, hi = -Infinity;
  cs.forEach(function(k, idx){
    if(k.l < lo) lo = k.l;
    if(k.h > hi) hi = k.h;
    if(bollUp && bollUp[idx] != null && bollUp[idx] > hi) hi = bollUp[idx];
    if(bollDn && bollDn[idx] != null && bollDn[idx] < lo) lo = bollDn[idx];
  });
  var rawLo = lo, rawHi = hi;
  var candleSpan = (isFinite(lo) && isFinite(hi)) ? Math.max(hi - lo, Math.abs(lo) * 0.004) : 0;
  if(base > 0){
    if(!isFinite(lo) || !isFinite(hi)){
      lo = base; hi = base;
    } else if(base >= lo - candleSpan * 0.8 && base <= hi + candleSpan * 0.8){
      if(base < lo) lo = base;
      if(base > hi) hi = base;
    }
  }
  if(px > 0 && FxChart.rightOffset === 0){
    if(!isFinite(lo) || px < lo) lo = px;
    if(!isFinite(hi) || px > hi) hi = px;
  }
  if(!isFinite(lo) || !isFinite(hi)){ lo = px * 0.995; hi = px * 1.005; }
  if(!(hi > lo)){ hi = lo + Math.max(0.001, Math.abs(lo) * 0.002); }
  var padY = (hi - lo) * 0.08;
  lo -= padY; hi += padY;
  var span = hi - lo;

  var niceStep = function(raw){
    if(!(raw > 0)) return 1;
    var e = Math.pow(10, Math.floor(Math.log(raw) / Math.LN10));
    var m = raw / e;
    var sc = m <= 1 ? 1 : (m <= 2 ? 2 : (m <= 2.5 ? 2.5 : (m <= 5 ? 5 : 10)));
    return sc * e;
  };
  var stepY = niceStep(span / 4);
  var gridV = [];
  var dec = 0;
  for(var attempt = 0; attempt < 2; attempt += 1){
    gridV = [];
    var tv0 = Math.ceil(lo / stepY) * stepY;
    for(var ti = 0; ti < 40; ti += 1){
      var gv = tv0 + ti * stepY;
      if(gv > hi + 1e-9) break;
      if(gv >= lo - 1e-9) gridV.push(gv);
    }
    if(gridV.length >= 4) break;
    stepY = niceStep(span / 5);
  }
  dec = 0;
  while(dec < 3 && Math.abs(stepY * Math.pow(10, dec) - Math.round(stepY * Math.pow(10, dec))) > 1e-9) dec += 1;

  var maxLen = Math.max(fxPx(px).length, fxPx(base).length, hi.toFixed(dec).length, lo.toFixed(dec).length);
  var pr = Math.max(54, Math.min(96, Math.ceil(maxLen * 6.4 + 14)));
  var iw = Math.max(80, W - pl - pr), ih = Math.max(80, H - pt - pb);
  var Y = function(v){ return pt + ih - ih * ((v - lo) / span); };
  var clampY = function(y){ return Math.max(pt + 7, Math.min(pt + ih - 7, y)); };

  var gridOut = [], indOut = [], candleOut = [], ovOut = [], markOut = [];
  // 1. 背景网格与右轴刻度
  gridV.forEach(function(v0){
    var gy = Y(v0).toFixed(1);
    gridOut.push('<line x1="' + pl + '" y1="' + gy + '" x2="' + (W - pr) + '" y2="' + gy + '" stroke="var(--line)" stroke-opacity=".75" stroke-width="1"/>');
  });
  for(var v = 0; v <= 4; v += 1){
    var gx = (pl + iw * v / 4).toFixed(1);
    gridOut.push('<line x1="' + gx + '" y1="' + pt + '" x2="' + gx + '" y2="' + (pt + ih) + '" stroke="var(--line)" stroke-opacity=".5" stroke-width="1"/>');
  }

  var usedRightY = [];
  var hasPx = (px > 0 && px >= lo && px <= hi);
  var pxBadgeY = hasPx ? clampY(Y(px)) : -999;
  if(hasPx) usedRightY.push(pxBadgeY);
  var hasBase = (base > 0 && base >= lo && base <= hi);
  var baseBadgeY = hasBase ? clampY(Y(base)) : -999;
  var showBaseRight = hasBase && (!hasPx || Math.abs(baseBadgeY - pxBadgeY) >= 14);
  if(showBaseRight) usedRightY.push(baseBadgeY);

  gridV.forEach(function(v0){
    var yv = Y(v0);
    var blocked = usedRightY.some(function(uy){ return Math.abs(yv - uy) < 13; });
    if(blocked) return;
    gridOut.push('<text x="' + (W - pr + 6) + '" y="' + (yv + 3.5).toFixed(1) + '" fill="var(--ink3)" font-size="10" font-family="var(--font-num)">' + v0.toFixed(dec) + '</text>');
  });

  // 底部横轴：动态去重 + 短跨度保留秒位
  var step = cs.length ? iw / cs.length : iw / 6;
  var t0 = cs.length ? Number(cs[0].t) || 0 : 0;
  var t1 = cs.length ? Number(cs[cs.length - 1].t) || 0 : 0;
  var timed = cs.length >= 2 && (t1 - t0) >= 1;
  var spanTicks = timed ? Math.max(0, t1 - t0) : 0;
  var showSec = timed && spanTicks < 60;
  var maxTicks = Math.max(2, Math.min(10, Math.floor(iw / (showSec ? 86 : 74))));
  if(timed){
    var tickCount = Math.min(maxTicks, cs.length);
    var seenIdx = {};
    var lastDay = -1;
    for(var xa = 0; xa < tickCount; xa += 1){
      var idx = tickCount === 1 ? 0 : Math.round((xa / (tickCount - 1)) * (cs.length - 1));
      if(seenIdx[idx]) continue;
      seenIdx[idx] = 1;
      var ax = pl + step * (idx + 0.5);
      var tk = Number(cs[idx] && cs[idx].t) || (t1 - (cs.length - 1 - idx));
      var d = Math.floor((Math.max(1, tk) - 1) / 60) + 1;
      var hms = fxClockName(Math.max(1, tk));
      var lab = (d !== lastDay ? 'D' + d + ' ' : '') + (showSec ? hms : hms.slice(0, 5));
      lastDay = d;
      var lx = Math.max(pl + 26, Math.min(W - pr - 26, ax));
      gridOut.push('<line x1="' + ax.toFixed(1) + '" y1="' + (pt + ih) + '" x2="' + ax.toFixed(1) + '" y2="' + (pt + ih + 4) + '" stroke="var(--line2)" stroke-width="1" shape-rendering="crispEdges"/>');
      gridOut.push('<text x="' + lx.toFixed(1) + '" y="' + (pt + ih + 15) + '" text-anchor="middle" fill="var(--ink3)" font-size="10" font-family="var(--font-num)">' + lab + '</text>');
    }
  } else {
    var fCount = Math.min(maxTicks, Math.max(2, cs.length || 5));
    for(var xb = 0; xb < fCount; xb += 1){
      var fx = pl + iw * ((xb + 0.5) / fCount);
      gridOut.push('<line x1="' + fx.toFixed(1) + '" y1="' + (pt + ih) + '" x2="' + fx.toFixed(1) + '" y2="' + (pt + ih + 4) + '" stroke="var(--line2)" stroke-width="1" shape-rendering="crispEdges"/>');
      gridOut.push('<text x="' + fx.toFixed(1) + '" y="' + (pt + ih + 15) + '" text-anchor="middle" fill="var(--ink3)" font-size="10" font-family="var(--font-num)">' + (xb + 1) + '</text>');
    }
  }

  // 2. 技术指标层：BOLL(20,2) 与 MA5/MA10/MA20
  var buildLinePts = function(arr){
    var pts = [];
    for(var j = 0; j < arr.length; j += 1){
      if(arr[j] == null) continue;
      pts.push((pl + step * j + step / 2).toFixed(1) + ',' + Y(arr[j]).toFixed(1));
    }
    return pts;
  };
  if(bollUp && bollDn && bollMid){
    var upPts = [], dnPts = [];
    for(var bi = 0; bi < cs.length; bi += 1){
      if(bollUp[bi] == null || bollDn[bi] == null) continue;
      var bx = (pl + step * bi + step / 2).toFixed(1);
      upPts.push(bx + ',' + Y(bollUp[bi]).toFixed(1));
      dnPts.unshift(bx + ',' + Y(bollDn[bi]).toFixed(1));
    }
    if(upPts.length >= 2){
      indOut.push('<polygon points="' + upPts.concat(dnPts).join(' ') + '" fill="#38bdf8" fill-opacity=".07"/>');
      indOut.push('<polyline points="' + upPts.join(' ') + '" fill="none" stroke="#38bdf8" stroke-opacity=".55" stroke-width="1" stroke-dasharray="3 2"/>');
      indOut.push('<polyline points="' + buildLinePts(bollDn).join(' ') + '" fill="none" stroke="#38bdf8" stroke-opacity=".55" stroke-width="1" stroke-dasharray="3 2"/>');
      indOut.push('<polyline points="' + buildLinePts(bollMid).join(' ') + '" fill="none" stroke="#38bdf8" stroke-opacity=".8" stroke-width="1.1"/>');
    }
  }
  if(ma5 && ma10 && ma20){
    var maDefs = [
      { arr: ma5, col: '#f59e0b', name: 'MA5' },
      { arr: ma10, col: '#38bdf8', name: 'MA10' },
      { arr: ma20, col: '#c084fc', name: 'MA20' },
    ];
    var legX = pl + 4;
    maDefs.forEach(function(md){
      var pts = buildLinePts(md.arr);
      if(pts.length >= 2){
        indOut.push('<polyline points="' + pts.join(' ') + '" fill="none" stroke="' + md.col + '" stroke-width="1.2" stroke-opacity=".88"/>');
      }
      var lastV = md.arr.length ? md.arr[md.arr.length - 1] : null;
      if(lastV != null && legX < W - pr - 60){
        var txt = md.name + ' ' + fxPx(lastV);
        indOut.push('<text x="' + legX + '" y="' + (pt + 9) + '" fill="' + md.col + '" font-size="9" font-family="var(--font-num)">' + txt + '</text>');
        legX += Math.ceil(txt.length * 5.8 + 10);
      }
    });
  }

  // 3. 蜡烛层（全面使用主题 Token，支持红涨/绿涨切换）
  if(cs.length){
    var bw = Math.max(1.6, Math.min(18, step * 0.62));
    cs.forEach(function(k, i){
      var cx = pl + step * i + step / 2;
      var up = k.c > k.o;
      var flat = Math.abs(k.c - k.o) < 0.0005;
      var col = flat ? cols.flat : (up ? cols.up : cols.dn);
      if(Math.abs(k.h - k.l) > 0.0005){
        candleOut.push('<line x1="' + cx.toFixed(1) + '" y1="' + Y(k.h).toFixed(1) + '" x2="' + cx.toFixed(1) + '" y2="' + Y(k.l).toFixed(1) + '" stroke="' + col + '" stroke-width="1" shape-rendering="crispEdges"/>');
      }
      var y1 = Y(Math.max(k.o, k.c));
      var y2 = Y(Math.min(k.o, k.c));
      var bh = Math.max(1, Math.abs(y2 - y1));
      candleOut.push('<rect x="' + (cx - bw / 2).toFixed(1) + '" y="' + y1.toFixed(1) + '" width="' + bw.toFixed(1) + '" height="' + bh.toFixed(1) + '" fill="' + col + '" opacity="' + (up ? '0.92' : '0.9') + '" shape-rendering="crispEdges"/>');
    });
  }

  // 4. 基准线 + 持仓叠加线 + 现价线
  if(hasBase){
    var by = Y(base);
    ovOut.push('<line x1="' + pl + '" y1="' + by.toFixed(1) + '" x2="' + (W - pr) + '" y2="' + by.toFixed(1) + '" stroke="var(--warn)" stroke-opacity=".55" stroke-width="1" stroke-dasharray="4 4"/>');
    if(showBaseRight){
      ovOut.push('<rect x="' + (W - pr + 3) + '" y="' + (baseBadgeY - 7).toFixed(1) + '" width="' + (pr - 6) + '" height="14" rx="2" fill="var(--bg)" fill-opacity=".92" stroke="var(--warn)" stroke-opacity=".55"/>');
      ovOut.push('<text x="' + (W - pr + 6) + '" y="' + (baseBadgeY + 3.5).toFixed(1) + '" fill="var(--warn)" font-size="9.5" font-family="var(--font-num)">' + fxPx(base) + '</text>');
    }
  }

  var activePos = posAll.filter(function(p){ return p && p.code === row.code; });
  if(activePos.length){
    var overlays = [];
    activePos.forEach(function(p){
      var isShort = p.dir === 'short';
      var eCol = isShort ? cols.dn : cols.up;
      if(Number(p.entry) > 0){
        overlays.push({ v: Number(p.entry), col: eCol, dash: '5 3', txt: (isShort ? '空' : '多') + p.lev + 'X ' + fxPx(p.entry) });
      }
      if(Number(p.liq) > 0){
        overlays.push({ v: Number(p.liq), col: 'var(--warn, #f59e0b)', dash: '2 2', txt: '强平 ' + fxPx(p.liq) });
      }
      if(Number(p.tp) > 0){
        overlays.push({ v: Number(p.tp), col: '#38bdf8', dash: '3 3', txt: '止盈 ' + fxPx(p.tp) });
      }
      if(Number(p.sl) > 0){
        overlays.push({ v: Number(p.sl), col: '#fb7185', dash: '3 3', txt: '止损 ' + fxPx(p.sl) });
      }
    });
    var inRange = [], offTop = [], offBot = [];
    overlays.forEach(function(ov){
      if(ov.v > hi) offTop.push(ov);
      else if(ov.v < lo) offBot.push(ov);
      else inRange.push(ov);
    });
    inRange.sort(function(a, b){ return Y(a.v) - Y(b.v); });
    var usedLeftY = [];
    inRange.forEach(function(ov){
      var yLine = Y(ov.v);
      ovOut.push('<line x1="' + pl + '" y1="' + yLine.toFixed(1) + '" x2="' + (W - pr) + '" y2="' + yLine.toFixed(1) + '" stroke="' + ov.col + '" stroke-opacity=".85" stroke-width="1" stroke-dasharray="' + ov.dash + '"/>');
      var yTag = clampY(yLine);
      for(var tries = 0; tries < 6; tries += 1){
        if(!usedLeftY.some(function(uy){ return Math.abs(yTag - uy) < 14; })) break;
        yTag = clampY(yTag + 14);
      }
      usedLeftY.push(yTag);
      var tw = Math.min(iw - 12, Math.max(54, Math.ceil(ov.txt.length * 6.5 + 12)));
      ovOut.push('<rect x="' + (pl + 3) + '" y="' + (yTag - 6.5).toFixed(1) + '" width="' + tw + '" height="13" rx="2" fill="var(--bg)" fill-opacity=".88" stroke="' + ov.col + '" stroke-opacity=".75"/>');
      ovOut.push('<text x="' + (pl + 7) + '" y="' + (yTag + 3).toFixed(1) + '" fill="' + ov.col + '" font-size="9.5" font-weight="600" font-family="var(--font-num)">' + esc(ov.txt) + '</text>');
    });
    var drawEdgePills = function(arr, yTop, arrow){
      var xCur = pl + 3;
      arr.slice(0, 4).forEach(function(ov){
        var label = arrow + ' ' + ov.txt;
        var tw = Math.ceil(label.length * 6.4 + 12);
        if(xCur + tw > W - pr - 4) return;
        ovOut.push('<rect x="' + xCur + '" y="' + yTop + '" width="' + tw + '" height="13" rx="2" fill="var(--bg)" fill-opacity=".88" stroke="' + ov.col + '" stroke-opacity=".7"/>');
        ovOut.push('<text x="' + (xCur + 4) + '" y="' + (yTop + 9.5) + '" fill="' + ov.col + '" font-size="9" font-weight="600" font-family="var(--font-num)">' + esc(label) + '</text>');
        xCur += tw + 4;
      });
    };
    if(offTop.length) drawEdgePills(offTop, pt + (FxChart.ind.ma ? 14 : 2), '▲');
    if(offBot.length) drawEdgePills(offBot, pt + ih - 15, '▼');
  }

  // 5. 开仓打点与事件标记层
  if(FxChart.ind.mark && cs.length){
    activePos.forEach(function(p){
      var rTick = Number(p.round) || 0;
      if(!(rTick > 0)) return;
      var matchIdx = -1;
      for(var mi = 0; mi < cs.length; mi += 1){
        var kt = Number(cs[mi].t) || 0;
        var prevT = mi > 0 ? (Number(cs[mi - 1].t) || 0) : (kt - FxChart.per);
        if(rTick > prevT && rTick <= kt){ matchIdx = mi; break; }
      }
      if(matchIdx < 0) return;
      var mk = cs[matchIdx];
      var mcx = pl + step * matchIdx + step / 2;
      var isS = p.dir === 'short';
      var mCol = isS ? cols.dn : cols.up;
      var my = isS ? Math.max(pt + 10, Y(mk.h) - 6) : Math.min(pt + ih - 4, Y(mk.l) + 12);
      markOut.push('<text x="' + mcx.toFixed(1) + '" y="' + my.toFixed(1) + '" text-anchor="middle" fill="' + mCol + '" font-size="9.5" font-weight="700" font-family="var(--font-num)">' + (isS ? '▼空' : '▲多') + '</text>');
    });
    if(FxChart.rightOffset === 0 && Array.isArray(row.events) && row.events.length){
      var lastK = cs[cs.length - 1];
      var ex = Math.min(W - pr - 24, pl + step * (cs.length - 1) + step / 2);
      var ey = Math.max(pt + 12, Y(lastK.h) - 8);
      markOut.push('<circle cx="' + ex.toFixed(1) + '" cy="' + (ey - 3).toFixed(1) + '" r="3" fill="var(--warn, #f59e0b)"/>');
      markOut.push('<use href="#kl-zap" x="' + (ex + 5).toFixed(1) + '" y="' + (ey - 8).toFixed(1) + '" width="10" height="10" fill="none" stroke="var(--warn, #f59e0b)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>');
      markOut.push('<text x="' + (ex + 16).toFixed(1) + '" y="' + ey.toFixed(1) + '" fill="var(--warn, #f59e0b)" font-size="9" font-weight="700" font-family="var(--font-num)">' + row.events.length + '</text>');
    }
  }

  if(hasPx){
    var pcol = (base > 0 && px < base) ? cols.dn : ((base > 0 && px > base) ? cols.up : cols.flat);
    var pyv = Y(px);
    ovOut.push('<line x1="' + pl + '" y1="' + pyv.toFixed(1) + '" x2="' + (W - pr) + '" y2="' + pyv.toFixed(1) + '" stroke="' + pcol + '" stroke-width="1" stroke-dasharray="2 3" opacity=".85"/>');
    ovOut.push('<rect x="' + (W - pr + 3) + '" y="' + (pxBadgeY - 7).toFixed(1) + '" width="' + (pr - 6) + '" height="14" rx="2" fill="' + pcol + '"/>');
    ovOut.push('<text x="' + (W - pr + 6) + '" y="' + (pxBadgeY + 3.5).toFixed(1) + '" fill="var(--bg)" font-size="10" font-weight="700" font-family="var(--font-num)">' + fxPx(px) + '</text>');
  }

  FxChart.geo = {
    W: W, H: H, pl: pl, pr: pr, pt: pt, pb: pb, iw: iw, ih: ih,
    step: step, cs: cs, startIdx: startIdx, totalLen: allCs.length,
    lo: lo, hi: hi, span: span, base: base, timed: timed, dec: dec, showSec: showSec,
  };
  el.setAttribute('viewBox', '0 0 ' + W + ' ' + H);
  // 无障碍语义摘要（#8）
  var pctNum = Number(row.pct) || 0;
  var ariaSummary = (row.pair || row.code) + ' 现价 ' + fxPx(px)
    + '（相对基准 ' + (pctNum > 0 ? '+' : '') + pctNum.toFixed(2) + '%），共 ' + cs.length + ' 根 K 线'
    + (isFinite(rawHi) && isFinite(rawLo) ? '，区间高 ' + fxPx(rawHi) + ' 低 ' + fxPx(rawLo) : '');
  el.setAttribute('aria-label', ariaSummary);
  el.innerHTML = ''
    + '<g class="fx-l-grid">' + gridOut.join('') + '</g>'
    + '<g class="fx-l-ind">' + indOut.join('') + '</g>'
    + '<g class="fx-l-candles">' + candleOut.join('') + '</g>'
    + '<g class="fx-l-overlays">' + ovOut.join('') + '</g>'
    + '<g class="fx-l-markers">' + markOut.join('') + '</g>'
    + '<g id="fx-xhair" pointer-events="none"></g>';
  if(FxChart.hover && !FxChart.drag){
    fxChartHoverAt(FxChart.hover.x, FxChart.hover.y);
  }
}

/* ---------- 持仓与日志 ---------- */
function fxPosDraw(s){
  var box = $('fx-pos-list');
  if(!box) return;
  var ps = (s && s.pos) || [];
  if($('fx-pos-n')) $('fx-pos-n').textContent = ps.length;
  if($('fx-log-n')) $('fx-log-n').textContent = ((s && s.log) || []).length;
  var all = $('btn-fx-closeall');
  if(all) all.disabled = !ps.length;
  /* 玩家正在止盈/止损框里打字时不能重建行——行一重建，刚敲的半个数字就没了。
     这时候只把四个数字格改掉，输入框与光标原地不动。 */
  if(ps.length && box.contains(document.activeElement)){ fxPosPatch(s); }
  else if(!ps.length){
    box.innerHTML = '<div class="fx-empty">暂无持仓合约。请于右侧选定交易品种、设置保证金与杠杆倍数后进行做多或做空委托。</div>';
  } else {
    box.innerHTML = ps.map(function(p){
      var cls = p.dir === 'short' ? 'short' : 'long';
      return '<div class="fx-pos ' + cls + '" data-fxid="' + p.id + '">'
        + '<div class="h"><b>' + esc(p.pair) + ' · ' + esc(p.dirName) + '</b>'
        + '<span>' + esc(p.name) + ' · ' + p.lev + 'X · 保证金 ' + fmt(p.margin) + '</span></div>'
        + '<div class="c"><span>开仓价</span><b>' + fxPx(p.entry) + '</b></div>'
        + '<div class="c"><span>现价</span><b>' + fxPx(p.price) + '</b></div>'
        + '<div class="c"><span>浮动盈亏</span><b class="' + (p.pnl > 0 ? 'up' : (p.pnl < 0 ? 'dn' : '')) + '">'
        +   (p.pnl > 0 ? '+' : '') + fmt(p.pnl) + '（' + (p.roi > 0 ? '+' : '') + Number(p.roi).toFixed(2) + '%）</b></div>'
        + '<div class="c"><span>强平价 · 剩余</span><b>' + fxPx(p.liq) + ' · ' + Number(p.risk).toFixed(0) + '%</b></div>'
        + '<div class="fx-stop">'
        +   '<label><span>止盈</span><input class="inp" type="number" step="0.01" min="0" data-fxtp="' + p.id
        +     '" value="' + (p.tp > 0 ? Number(p.tp).toFixed(2) : '') + '" placeholder="不设" aria-label="止盈价"></label>'
        +   '<label><span>止损</span><input class="inp" type="number" step="0.01" min="0" data-fxsl="' + p.id
        +     '" value="' + (p.sl > 0 ? Number(p.sl).toFixed(2) : '') + '" placeholder="不设" aria-label="止损价"></label>'
        + '</div>'
        + '<div class="act"><button class="btn" data-fxclose="' + p.id + '">平仓</button></div>'
        + '</div>';
    }).join('');
  }
  var lg = $('fx-log');
  if(lg){
    var rows = (s.log || []).slice(-30).reverse();
    lg.innerHTML = rows.length ? rows.map(function(x){
      return '<div>' + esc(x.time || (x.tick ? fxClockStamp(x.tick) : '—')) + '　' + esc(x.msg) + '</div>';
    }).join('') : '<div class="note">暂无合约交易日志。</div>';
  }
}

/* 打字期间的最小刷新：只改四个数字格，行结构与输入框一律不碰 */
function fxPosPatch(s){
  var box = $('fx-pos-list');
  if(!box) return;
  var byId = {};
  ((s && s.pos) || []).forEach(function(p){ byId[p.id] = p; });
  Array.prototype.forEach.call(box.querySelectorAll('.fx-pos'), function(n){
    var p = byId[n.getAttribute('data-fxid')];
    if(!p) return;
    var cs = n.querySelectorAll('.c b');
    if(cs[0]) cs[0].textContent = fxPx(p.entry);
    if(cs[1]) cs[1].textContent = fxPx(p.price);
    if(cs[2]){
      cs[2].textContent = (p.pnl > 0 ? '+' : '') + fmt(p.pnl) + '（' + (p.roi > 0 ? '+' : '') + Number(p.roi).toFixed(2) + '%）';
      cs[2].className = p.pnl > 0 ? 'up' : (p.pnl < 0 ? 'dn' : '');
    }
    if(cs[3]) cs[3].textContent = fxPx(p.liq) + ' · ' + Number(p.risk).toFixed(0) + '%';
  });
}

/* ---------- 整页重绘 ---------- */
function renderFx(){
  var s = fxSafe();
  FxCache.rows = s.list || [];
  FxCache.pos = s.pos || [];
  if($('fx-equity')) $('fx-equity').textContent = fxNum(s.equity);
  if($('fx-free')) $('fx-free').textContent = fxNum(s.free);
  if($('fx-used')) $('fx-used').textContent = fxNum(s.used);
  var fe = $('fx-float');
  if(fe){
    fe.textContent = (s.float > 0 ? '+' : '') + fxNum(s.float);
    fe.className = s.float > 0 ? 'up' : (s.float < 0 ? 'dn' : '');
  }
  fxPaceSync(s);
  fxTabSet(FxCache.tab);
  /* 钱包口径：这一套没有第二个账户，钱就是同一个 zb_ledger.money。
     与其让玩家去猜「可用资金」和钱包差在哪，不如把这条算式直接印在卡片下面。 */
  if($('fx-wallet-note')){
    $('fx-wallet-note').innerHTML = '钱包余额 <b>' + fxNum(s.free) + '</b>'
      + ' · 占用保证金 <b>' + fxNum(s.used) + '</b>'
      + ' · 浮动 <b class="' + (s.float > 0 ? 'up' : (s.float < 0 ? 'dn' : '')) + '">'
      + (s.float > 0 ? '+' : '') + fxNum(s.float) + '</b>'
      + ' → 权益 <b>' + fxNum(s.equity) + '</b>　与招募、股市共用同一个钱包：'
      + '开仓当场扣保证金与手续费，平仓退回「保证金 ＋ 盈亏 − 平仓手续费」，爆仓只退剩下的那点。';
  }
  // 选中的品种：上次选的那只还在就继续，否则退回第一只
  var list = s.list || [];
  if(!list.some(function(x){ return x.code === FxCache.sel; })) FxCache.sel = list.length ? list[0].code : '';
  var watch = $('fx-watch-list');
  if(watch){
    watch.innerHTML = list.map(function(x){
      return '<div class="fx-wrow' + (x.code === FxCache.sel ? ' on' : '') + '" data-fxc="' + esc(x.code) + '">'
        + '<div class="p"><b>' + esc(x.pair) + '</b><em>' + esc(x.name) + '</em></div>'
        + '<div class="q"><b>' + fxPx(x.price) + '</b>' + fxPctHtml(x.pct) + '</div>'
        + '</div>';
    }).join('');
  }
  var cur = null;
  list.forEach(function(x){ if(x.code === FxCache.sel) cur = x; });
  if(cur){
    if($('fx-pair')) $('fx-pair').textContent = cur.pair;
    if($('fx-pair-name')) $('fx-pair-name').textContent = cur.name + (cur.sector ? ' · ' + cur.sector : '');
    if($('fx-mid-price')) $('fx-mid-price').textContent = fxPx(cur.price);
    var mp = $('fx-mid-pct');
    if(mp){
      var q = Number(cur.pct) || 0;
      mp.className = q > 0 ? 'sk-up' : (q < 0 ? 'sk-dn' : 'sk-flat');
      mp.textContent = (q > 0 ? '+' : '') + q.toFixed(2) + '%';
    }
    if($('fx-mid-sub')){
      var q0 = Number(cur.pct) || 0;
      var q1 = Number(cur.pct1) || 0;
      $('fx-mid-sub').textContent = (s.paused ? '行情已暂停 · ' : '')
        + '相对基准 ' + (q0 > 0 ? '+' : '') + q0.toFixed(2) + '%'
        + ' · 本根 ' + (q1 > 0 ? '+' : '') + q1.toFixed(2) + '%';
    }
    if($('fx-chart-note')) $('fx-chart-note').textContent = s.live === false ? '实时已暂停' : '跳动 K 线';
    fxChartDraw(cur, s.pos);
  }
  // 下单品种下拉：只在名单变了时重建
  var sel = $('fx-order-pair');
  if(sel){
    var sig = list.map(function(x){ return x.code; }).join('|');
    if(sel.getAttribute('data-sig') !== sig){
      sel.setAttribute('data-sig', sig);
      sel.innerHTML = list.map(function(x){
        var short = String(x.name || '');
        if(short.length > 12) short = short.slice(0, 12) + '…';
        return '<option value="' + esc(x.code) + '" title="' + esc(x.pair + ' · ' + x.name) + '">'
          + esc(x.pair) + ' · ' + esc(short) + '</option>';
      }).join('');
    }
    var want = FxCache.orderSel || FxCache.sel;
    if(sel.value !== want && list.some(function(x){ return x.code === want; })) sel.value = want;
    FxCache.orderSel = sel.value;
  }
  // 杠杆滑杆的刻度按引擎给的档位来，面板不抄第二份
  var rng = $('fx-lev');
  var levs = fxLevList(s);
  if(rng){
    if(Number(rng.max) !== levs.length - 1){
      rng.max = String(levs.length - 1);
      rng.value = String(Math.max(0, levs.indexOf(20)));
    }
    if(!Number(rng.value) && rng.value !== '0') rng.value = String(Math.max(0, levs.indexOf(20)));
  }
  if($('fx-margin')){
    var mg = Number($('fx-margin').value) || 0;
    if(mg < (Number(s.marginMin) || 100)) $('fx-margin').value = String(Number(s.marginMin) || 100);
  }
  fxCalcShow(s);
  fxPosDraw(s);
}

/* 开／平仓：成交完顺手把余额、持仓、日志一次刷新 */
function fxRefreshAll(){
  try{ renderFx(); }catch(e){ swallow('noisy', '刷新界面', e); }
  try{ refreshCash(); }catch(e2){ swallow('noisy', '刷新界面', e2); }
}

function fxOpenRun(dir){
  var o = fxOrder();
  var code = FxCache.orderSel || FxCache.sel;
  var r = null;
  try{ r = ZB.fx.open(code, dir, o.margin, o.lev); }
  catch(e){ r = { ok:false, msg:String(e && e.message ? e.message : e) }; }
  if(!r || !r.ok){ toast((r && r.msg) || '没开成', 'bad'); return; }
  toast(r.dirName + ' ' + r.code + '：保证金 ' + fmt(r.margin) + ' · ' + r.lev + 'X → 名义 ' + fmt(r.notional), 'ok');
  fxRefreshAll();
  try{ renderBrief(); }catch(e){ swallow('noisy', '刷新界面', e); }
}

function bindFx(){
  if($('stk-sub')){
    $('stk-sub').addEventListener('click', function(e){
      var t = e.target.closest ? e.target.closest('[data-stksub]') : null;
      if(!t) return;
      stkSubSet(t.getAttribute('data-stksub'));
    });
  }
  if($('fx-watch-list')){
    $('fx-watch-list').addEventListener('click', function(e){
      var t = e.target.closest ? e.target.closest('[data-fxc]') : null;
      if(!t) return;
      FxCache.sel = t.getAttribute('data-fxc');
      FxCache.orderSel = FxCache.sel;
      renderFx();
    });
  }
  if($('fx-order-pair')){
    $('fx-order-pair').addEventListener('change', function(){
      FxCache.orderSel = this.value;
      FxCache.sel = this.value;
      renderFx();
    });
  }
  if($('fx-lev')) $('fx-lev').addEventListener('input', fxCalcShow);
  if($('fx-margin')) $('fx-margin').addEventListener('input', fxCalcShow);
  if($('fx-margin-max')){
    $('fx-margin-max').addEventListener('click', function(){
      var o = fxOrder();
      var r = null;
      try{ r = ZB.fx.max(o.lev); }catch(e){ r = null; }
      if(!r || !r.ok){ toast('可用资金不够开一笔，先攒点钱', 'bad'); return; }
      if($('fx-margin')) $('fx-margin').value = String(r.margin);
      fxCalcShow();
    });
  }
  Array.prototype.forEach.call(document.querySelectorAll('[data-fxratio]'), function(b){
    b.addEventListener('click', function(){
      var f = Number(b.getAttribute('data-fxratio')) || 0;
      if(!(f > 0)) return;
      var s0 = fxSafe();
      var cash = Math.max(0, Number(s0.free) || 0);
      var o = fxOrder(s0);
      var cap = 0;
      try{ var mx = ZB.fx.max(o.lev); if(mx && mx.ok) cap = Number(mx.margin) || 0; }catch(e){ cap = 0; }
      var want = Math.floor(cash * f * 100) / 100;
      if(cap > 0 && want > cap) want = Math.floor(cap * 100) / 100;
      var minM = Math.max(1, Number(s0.marginMin) || 100);
      if(want < minM) want = minM;
      if($('fx-margin')) $('fx-margin').value = String(want);
      fxCalcShow(s0);
    });
  });
  if($('fx-long')) $('fx-long').addEventListener('click', function(){ fxOpenRun('long'); });
  if($('fx-short')) $('fx-short').addEventListener('click', function(){ fxOpenRun('short'); });
  if($('fx-pos-list')){
    $('fx-pos-list').addEventListener('click', function(e){
      var t = e.target.closest ? e.target.closest('[data-fxclose]') : null;
      if(!t) return;
      var id = Number(t.getAttribute('data-fxclose')) || 0;
      var r = null;
      try{ r = ZB.fx.close(id); }catch(err){ r = { ok:false, msg:String(err && err.message ? err.message : err) }; }
      if(!r || !r.ok){ toast((r && r.msg) || '平不掉', 'bad'); return; }
      toast('平仓 ' + r.code + ' · 盈亏 ' + (r.pnl > 0 ? '+' : '') + fmt(r.pnl) + ' CR', r.pnl >= 0 ? 'ok' : 'bad');
      fxRefreshAll();
      try{ renderBrief(); }catch(e2){ swallow('noisy', '刷新界面', e2); }
    });
  }
  if($('btn-fx-closeall')){
    $('btn-fx-closeall').addEventListener('click', function(){
      var r = null;
      try{ r = ZB.fx.closeAll(); }catch(e){ r = { ok:false, msg:String(e && e.message ? e.message : e) }; }
      if(!r || !r.ok){ toast((r && r.msg) || '没有仓位', 'bad'); return; }
      toast('平掉 ' + r.n + ' 笔，合计 ' + (r.pnl > 0 ? '+' : '') + fmt(r.pnl) + ' CR', 'ok');
      fxRefreshAll();
      try{ renderBrief(); }catch(e2){ swallow('noisy', '刷新界面', e2); }
    });
  }
  if($('btn-fx-clearlog')){
    $('btn-fx-clearlog').addEventListener('click', function(){
      var r = null;
      try{ r = ZB.fx.clearLog(); }catch(e){ r = { ok:false, msg:String(e && e.message ? e.message : e) }; }
      if(!r || !r.ok){ toast((r && r.msg) || '清不掉', 'bad'); return; }
      toast(r.n ? '清掉 ' + r.n + ' 条记录' : '本来就没记录', 'ok');
      fxRefreshAll();
    });
  }
  if($('fx-tabs')){
    $('fx-tabs').addEventListener('click', function(e){
      var t = e.target.closest ? e.target.closest('[data-fxtab]') : null;
      if(!t) return;
      fxTabSet(t.getAttribute('data-fxtab'));
    });
  }
  if($('fx-pace')){
    $('fx-pace').addEventListener('click', function(e){
      var t = e.target.closest ? e.target.closest('button') : null;
      if(!t) return;
      var r = null;
      try{
        if(t.hasAttribute('data-fxpace')) r = ZB.fx.setPace({ paused: !FxCache.paused });
        else r = ZB.fx.setPace({ speed: Number(t.getAttribute('data-fxspeed')) || 1 });
      }catch(err){ r = { ok:false, msg:String(err && err.message ? err.message : err) }; }
      if(!r || !r.ok){ toast((r && r.msg) || '改不动', 'bad'); return; }
      fxPaceSync(r.state || fxSafe());
      try{ renderFx(); }catch(e2){ swallow('noisy', '刷新界面', e2); }
      stkPulseStart();          // 间隔变了，定时器得重开
    });
  }
  if($('fx-pos-list')){
    /* 止盈止损：改完（离焦或回车）才提交，打字过程中一个请求都不发 */
    var stopCommit = function(inp){
      if(!inp || !inp.getAttribute) return;
      var id = Number(inp.getAttribute('data-fxtp') || inp.getAttribute('data-fxsl')) || 0;
      if(!id) return;
      var row = inp.closest ? inp.closest('.fx-pos') : null;
      var tpEl = row ? row.querySelector('[data-fxtp]') : null;
      var slEl = row ? row.querySelector('[data-fxsl]') : null;
      var r = null;
      try{ r = ZB.fx.setStops(id, tpEl ? tpEl.value : 0, slEl ? slEl.value : 0); }
      catch(e){ r = { ok:false, msg:String(e && e.message ? e.message : e) }; }
      if(!r || !r.ok) toast((r && r.msg) || '设不上', 'bad');
      else toast('止盈 ' + (r.tp > 0 ? fxPx(r.tp) : '不设') + ' · 止损 ' + (r.sl > 0 ? fxPx(r.sl) : '不设'), 'ok');
      try{ renderFx(); }catch(e2){ swallow('noisy', '刷新界面', e2); }
    };
    var isStopBox = function(t){
      return !!(t && t.hasAttribute && (t.hasAttribute('data-fxtp') || t.hasAttribute('data-fxsl')));
    };
    $('fx-pos-list').addEventListener('change', function(e){
      if(isStopBox(e.target)) stopCommit(e.target);
    });
    $('fx-pos-list').addEventListener('keydown', function(e){
      if(e.key !== 'Enter' || !isStopBox(e.target)) return;
      e.preventDefault();
      stopCommit(e.target);
    });
  }
  /* 工具栏：周期切换 / 技术指标 / 红绿习惯 / 回到最新 */
  if($('fx-per-bar')){
    $('fx-per-bar').addEventListener('click', function(e){
      var t = e.target.closest ? e.target.closest('[data-fxper]') : null;
      if(!t) return;
      var p = Number(t.getAttribute('data-fxper')) || 2;
      if(p === FxChart.per) return;
      FxChart.per = p;
      FxChart.rightOffset = 0;
      fxChartToolsSync();
      if(FxChart.lastRow) fxChartDraw(FxChart.lastRow, FxChart.lastPos);
    });
  }
  if($('fx-ind-bar')){
    $('fx-ind-bar').addEventListener('click', function(e){
      var t = e.target.closest ? e.target.closest('[data-fxind]') : null;
      if(!t) return;
      var k = t.getAttribute('data-fxind');
      if(!(k in FxChart.ind)) return;
      FxChart.ind[k] = !FxChart.ind[k];
      fxChartToolsSync();
      if(FxChart.lastRow) fxChartDraw(FxChart.lastRow, FxChart.lastPos);
    });
  }
  if($('fx-col-btn')){
    $('fx-col-btn').addEventListener('click', function(){
      FxChart.colorMode = FxChart.colorMode === 'intl' ? 'cn' : 'intl';
      try{ localStorage.setItem('zb_fx_color_mode', FxChart.colorMode); }catch(e){ swallow('cap', '保存涨跌配色偏好', e); }
      fxChartToolsSync();
      if(FxChart.lastRow) fxChartDraw(FxChart.lastRow, FxChart.lastPos);
    });
  }
  if($('fx-chart-reset')){
    $('fx-chart-reset').addEventListener('click', function(){
      FxChart.rightOffset = 0;
      FxChart.visibleCount = 48;
      fxChartToolsSync();
      if(FxChart.lastRow) fxChartDraw(FxChart.lastRow, FxChart.lastPos);
    });
  }
  fxChartToolsSync();

  /* 十字光标、滚轮缩放、拖拽平移与 ResizeObserver 1:1 视口同步 */
  var chart = $('fx-chart');
  if(chart){
    chart.style.cursor = 'crosshair';
    chart.style.touchAction = 'pan-y';
    chart.style.userSelect = 'none';
    chart.addEventListener('wheel', function(e){
      if(!FxChart.lastRow || !FxChart.geo) return;
      e.preventDefault();
      var factor = e.deltaY > 0 ? 1.15 : 0.87;
      var next = Math.round((FxChart.visibleCount || 48) * factor);
      if(next === FxChart.visibleCount) next += (e.deltaY > 0 ? 2 : -2);
      FxChart.visibleCount = Math.max(16, Math.min(120, next));
      fxChartDraw(FxChart.lastRow, FxChart.lastPos);
    }, { passive: false });
    chart.addEventListener('pointerdown', function(e){
      if(e.button && e.button !== 0) return;
      var g = FxChart.geo;
      if(!g || !g.cs || !g.cs.length) return;
      FxChart.drag = { x0: e.clientX, off0: FxChart.rightOffset, moved: false, pid: e.pointerId };
      if(e.pointerType && e.pointerType !== 'mouse'){
        fxChartHoverAt(e.clientX, e.clientY);
      }
    });
    chart.addEventListener('pointermove', function(e){
      if(FxChart.drag && e.pointerId === FxChart.drag.pid){
        var dx = e.clientX - FxChart.drag.x0;
        if(!FxChart.drag.moved && Math.abs(dx) >= 5){
          FxChart.drag.moved = true;
          chart.style.cursor = 'grabbing';
          fxChartHoverHide();
        }
        if(FxChart.drag.moved && FxChart.geo && FxChart.geo.step > 0){
          var shift = Math.round(dx / FxChart.geo.step);
          var maxOff = Math.max(0, (FxChart.geo.totalLen || 0) - Math.min(FxChart.visibleCount, FxChart.geo.totalLen || 0));
          var nextOff = Math.max(0, Math.min(maxOff, FxChart.drag.off0 + shift));
          if(nextOff !== FxChart.rightOffset){
            FxChart.rightOffset = nextOff;
            if(FxChart.lastRow) fxChartDraw(FxChart.lastRow, FxChart.lastPos);
          }
          return;
        }
      }
      fxChartHoverSchedule(e.clientX, e.clientY);
    });
    var endDrag = function(e){
      if(FxChart.drag && (!e || e.pointerId === FxChart.drag.pid)){
        FxChart.drag = null;
        chart.style.cursor = 'crosshair';
      }
    };
    chart.addEventListener('pointerup', endDrag);
    chart.addEventListener('pointercancel', function(e){ endDrag(e); fxChartHoverHide(); });
    chart.addEventListener('pointerleave', function(e){ endDrag(e); fxChartHoverHide(); });
    if(typeof ResizeObserver !== 'undefined' && !FxChart.ro){
      var rafId = 0;
      FxChart.ro = new ResizeObserver(function(){
        if(rafId) return;
        rafId = requestAnimationFrame(function(){
          rafId = 0;
          if(!FxChart.lastRow) return;
          var r = chart.getBoundingClientRect ? chart.getBoundingClientRect() : null;
          if(!r || !(r.width > 0) || !(r.height > 0)) return;
          var nw = Math.round(r.width), nh = Math.round(r.height);
          if(Math.abs(nw - FxChart.lastW) >= 2 || Math.abs(nh - FxChart.lastH) >= 2){
            FxChart.lastW = nw;
            FxChart.lastH = nh;
            fxChartDraw(FxChart.lastRow, FxChart.lastPos);
          }
        });
      });
      FxChart.ro.observe(chart);
    }
  }
}
bindFx();
bindAug(); bindGun(); bindUnits(); bindPillar(); bindCrest(); bindMingqi();
if($('btn-lucky')) $('btn-lucky').addEventListener('click', doLucky);
renderCheckIdle();
boot();

window.ZB_PANEL_READY = true;
