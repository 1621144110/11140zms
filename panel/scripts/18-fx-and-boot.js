/* ====================== FX 终端（股市页的第二套 UI） ======================
   原来的股市界面一个字节不动，这里只是同一批数据的另一种画法：
   左栏货币对列表、中栏蜡烛图、右栏保证金下单，底下是持仓与日志。
   所有数字都由 Engine.fx 算好，面板只负责画和转发点击。 */
var FxCache = { view: 'classic', sel: '', orderSel: '', rows: [], synced: false, tab: 'pos', speed: 1, paused: false };
var FxChart = { geo: null };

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
function fxLevList(){
  var s = fxSafe();
  return (s.levs && s.levs.length) ? s.levs : [1,2,5,10,20,25,50,75,100];
}

function fxOrder(){
  var levs = fxLevList();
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
    // 老桩没有 preview：退回本地算一遍，页面不至于变成一片 0
    var lr = Number(fxSafe().liqRatio) || 0.9;
    pv = {
      notional: Math.round(margin * lev * 100) / 100,
      fee: Math.round(margin * lev * (Number(fxSafe().feeRate) || 0.00012) * 100) / 100,
      feeRate: Number(fxSafe().feeRate) || 0.00012,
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

function fxCalcShow(){
  var o = fxOrder();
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
    fxChartDraw(cur);
  }
  fxCalcShow();
  fxPosDraw(s);
  return s;
}

/* ---------- 蜡烛图 ---------- */
function fxCandles(code){
  try{
    var a = ZB.fx.candles(code, 48);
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
  if(hh.length < 2) hh = '0' + hh;
  if(mm.length < 2) mm = '0' + mm;
  return hh + ':' + mm + ':00';
}
function fxClockStamp(tk){
  var t = Math.max(1, Number(tk) || 1);
  return 'D' + (Math.floor((t - 1) / 60) + 1) + ' ' + fxClockName(t).slice(0, 5);
}

function fxChartDraw(row){
  var el = $('fx-chart');
  if(!el || !row) return;
  var cs = fxCandles(row.code);
  var px = Number(row.price) || 0;
  var prev = Number(row.prev) || 0;
  if($('fx-chart-leg')){
    var leg;
    if(cs.length){
      leg = cs.length + ' 根 · 每根 ' + fxPointsPerCandle() + ' 跳 · 收 ' + fxPx(px);
      if(cs.jumps > 0) leg += ' · 跳空 ' + cs.jumps + ' 处已并线';
    } else {
      leg = '还没攒够跳动，先画出基准价';
    }
    $('fx-chart-leg').textContent = leg;
  }
  /* v4.0.4：三栏等高后中栏会被拉高，视图盒跟着元素实际高度走。
     纵向不再缩放，刻度字与蜡烛都保持原本比例。 */
  var W = 640, H = 300, pl = 10, pr = 58, pt = 14, pb = 26;
  var boxH = (el.getBoundingClientRect ? Math.round(el.getBoundingClientRect().height) : 0);
  if(boxH > H) H = boxH;
  if(el.setAttribute) el.setAttribute('viewBox', '0 0 ' + W + ' ' + H);
  var iw = W - pl - pr, ih = H - pt - pb;
  /* 基准价必须在蜡烛那套坐标里。引擎已经把它按跳空折算好了（cs.base），
     这里别再拿 row.prev（真实价位、没折算）去凑——两套坐标叠在一起的结果，
     就是跳空之后基准线沉到图底、之后无论怎么跳都趴在同一条 y 上，看着像「线不动」。 */
  var base = (typeof cs.base === 'number' && cs.base > 0) ? cs.base : 0;
  // 引擎没给（老桩、或一根蜡烛都还没攒够）就退回原始 prev：这时轴上只有它自己，不会有坐标打架。
  if(!base && prev > 0) base = prev;
  var lo = Infinity, hi = -Infinity;
  cs.forEach(function(k){
    if(k.l < lo) lo = k.l;
    if(k.h > hi) hi = k.h;
  });
  if(base > 0){ if(base < lo) lo = base; if(base > hi) hi = base; }
  if(!isFinite(lo) || !isFinite(hi)){ lo = px * 0.995; hi = px * 1.005; }
  if(!(hi > lo)){ hi = lo + Math.max(0.001, Math.abs(lo) * 0.002); }
  var padY = (hi - lo) * 0.08;
  lo -= padY; hi += padY;
  var span = hi - lo;
  var Y = function(v){ return pt + ih - ih * ((v - lo) / span); };
  var out = [];
  // 纵轴刻度落在整齐的步长上：span/4 先归到 1/2/2.5/5 乘 10^n 的档位，
  // 再由步长的小数位反推保留几位——直接 hi - span*t/4 只会得到 118.422 这种零头。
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
  // 至少四条刻度：区间窄时 span/4 归整后可能只落两条，图看起来像没标尺。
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
  // 背景网格：横线跟着刻度走，竖线四等分，纯装饰，压在蜡烛底下
  gridV.forEach(function(v0){
    var gy = Y(v0).toFixed(1);
    out.push('<line x1="' + pl + '" y1="' + gy + '" x2="' + (W - pr) + '" y2="' + gy + '" stroke="var(--line)" stroke-opacity=".75" stroke-width="1"/>');
  });
  for(var v = 0; v <= 4; v += 1){
    var gx = (pl + iw * v / 4).toFixed(1);
    out.push('<line x1="' + gx + '" y1="' + pt + '" x2="' + gx + '" y2="' + (pt + ih) + '" stroke="var(--line)" stroke-opacity=".5" stroke-width="1"/>');
  }
  // 右侧纵轴刻度
  gridV.forEach(function(v0){
    var ty = (Y(v0) + 3.5).toFixed(1);
    out.push('<text x="' + (W - pr + 6) + '" y="' + ty + '" fill="var(--ink3)" font-size="10" font-family="var(--font-num)">' + v0.toFixed(dec) + '</text>');
  });
  // 底部横轴：有跳动时间就标「分:秒」，退回回合收盘价（没有真实时间）时标 1..10。
  // 标签按「每根固定 tickMs」从末根往回推，不读每个点的真实时间戳——
  // 浏览器切后台会节流定时器，两次跳动之间可能突然隔上一两分钟，
  // 等距的蜡烛配一张不等距的钟，看着就是行情失真。
  var tickMs = Math.max(1000, Number(fxSafe().tickMs) || 10000);
  var XN = 10;
  var step = cs.length ? iw / cs.length : iw / XN;
  var t0 = cs.length ? Number(cs[0].t) || 0 : 0;
  var t1 = cs.length ? Number(cs[cs.length - 1].t) || 0 : 0;
  var timed = cs.length >= 2 && (t1 - t0) >= 1;
  var clock = function(tk){
    var d = Math.floor((Math.max(1, tk) - 1) / 60) + 1;
    var hhmm = fxClockName(Math.max(1, tk)).slice(0, 5);
    return 'D' + d + ' ' + hhmm;
  };
  for(var xa = 0; xa < XN; xa += 1){
    var frac = (xa + 0.5) / XN;
    var ax, lab;
    if(timed){
      var idx = Math.min(cs.length - 1, Math.round(frac * (cs.length - 1)));
      ax = pl + step * (idx + 0.5);
      lab = clock(Number(cs[idx] && cs[idx].t) || (t1 - (cs.length - 1 - idx)));
    } else {
      ax = pl + iw * frac;
      lab = String(xa + 1);
    }
    out.push('<line x1="' + ax.toFixed(1) + '" y1="' + (pt + ih) + '" x2="' + ax.toFixed(1) + '" y2="' + (pt + ih + 4) + '" stroke="var(--line2)" stroke-width="1" shape-rendering="crispEdges"/>');
    out.push('<text x="' + ax.toFixed(1) + '" y="' + (pt + ih + 15) + '" text-anchor="middle" fill="var(--ink3)" font-size="10" font-family="var(--font-num)">' + lab + '</text>');
  }
  if(cs.length){
    var n = cs.length;
    var bw = Math.max(1.6, step * 0.62);
    cs.forEach(function(k, i){
      var cx = pl + step * i + step / 2;
      var up = k.c > k.o;
      var flat = Math.abs(k.c - k.o) < 0.0005;
      var col = flat ? '#8a97a0' : (up ? '#ff6b7a' : '#3ddc97');
      // 影线：一根蜡烛只有一个点时 h=l=o=c，画出来是个点，看不出来也不必假装有影线
      if(Math.abs(k.h - k.l) > 0.0005){
        out.push('<line x1="' + cx.toFixed(1) + '" y1="' + Y(k.h).toFixed(1) + '" x2="' + cx.toFixed(1) + '" y2="' + Y(k.l).toFixed(1) + '" stroke="' + col + '" stroke-width="1" shape-rendering="crispEdges"/>');
      }
      var y1 = Y(Math.max(k.o, k.c));
      var y2 = Y(Math.min(k.o, k.c));
      var bh = Math.max(1, Math.abs(y2 - y1));
      out.push('<rect x="' + (cx - bw / 2).toFixed(1) + '" y="' + y1.toFixed(1) + '" width="' + bw.toFixed(1) + '" height="' + bh.toFixed(1) + '" fill="' + col + '" opacity="' + (up ? '0.92' : '0.9') + '" shape-rendering="crispEdges"/>');
    });
  }
  // 基准价横线：涨跌幅的 0% 那一档，虚线一眼看出这一轮走了多远。
  // 位置与标注都读折算后的 base —— 纵轴刻度也是折算后的，两边得说同一种话。
  if(base > 0 && base >= lo && base <= hi){
    var by = Y(base).toFixed(1);
    out.push('<line x1="' + pl + '" y1="' + by + '" x2="' + (W - pr) + '" y2="' + by + '" stroke="var(--warn)" stroke-opacity=".55" stroke-width="1" stroke-dasharray="4 4"/>');
    out.push('<rect x="' + (pl + 2) + '" y="' + (Number(by) - 7).toFixed(1) + '" width="74" height="14" rx="2" fill="var(--bg)" fill-opacity=".88" stroke="var(--warn)" stroke-opacity=".4"/>');
    out.push('<text x="' + (pl + 6) + '" y="' + (Number(by) + 3.5).toFixed(1) + '" fill="var(--warn)" font-size="10" font-family="var(--font-num)">基准 ' + fxPx(base) + '</text>');
  }
  // 现价：一条虚线 + 右轴上的高亮价签。眼睛先落到「现在多少钱」，再去看蜡烛。
  if(px > 0 && px >= lo && px <= hi){
    var pcol = (prev > 0 && px < prev) ? '#3ddc97' : ((prev > 0 && px > prev) ? '#ff6b7a' : '#8a97a0');
    var pyv = Y(px);
    out.push('<line x1="' + pl + '" y1="' + pyv.toFixed(1) + '" x2="' + (W - pr) + '" y2="' + pyv.toFixed(1) + '" stroke="' + pcol + '" stroke-width="1" stroke-dasharray="2 3" opacity=".8"/>');
    out.push('<rect x="' + (W - pr + 3) + '" y="' + (pyv - 7).toFixed(1) + '" width="' + (pr - 6) + '" height="14" rx="2" fill="' + pcol + '"/>');
    out.push('<text x="' + (W - pr + 6) + '" y="' + (pyv + 3.5).toFixed(1) + '" fill="var(--bg)" font-size="10" font-weight="700" font-family="var(--font-num)">' + fxPx(px) + '</text>');
  }
  /* 悬停价签要用到「第 i 根画在哪」，所以把这几件量好的东西留在外面，
     鼠标一动就能反查是哪一根，不必重算整个图。 */
  FxChart.geo = { W: W, pl: pl, pr: pr, step: step, cs: cs, tickMs: tickMs, t1: t1, timed: timed };
  el.setAttribute('viewBox', '0 0 ' + W + ' ' + H);
  el.innerHTML = out.join('');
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
    fxChartDraw(cur);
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
  var levs = fxLevList();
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
  fxCalcShow();
  fxPosDraw(s);
  if($('fx-order-tip')){
    $('fx-order-tip').textContent = '杠杆开仓：开仓与平仓各收一次手续费，浮亏吃掉保证金的 '
      + Math.round((Number(s.liqRatio) || 0.9) * 100) + '% 会被强制平仓。';
  }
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
      var o = fxOrder();
      var cap = 0;
      try{ var mx = ZB.fx.max(o.lev); if(mx && mx.ok) cap = Number(mx.margin) || 0; }catch(e){ cap = 0; }
      var want = Math.floor(cash * f * 100) / 100;
      if(cap > 0 && want > cap) want = Math.floor(cap * 100) / 100;
      var minM = Math.max(1, Number(s0.marginMin) || 100);
      if(want < minM) want = minM;
      if($('fx-margin')) $('fx-margin').value = String(want);
      fxCalcShow();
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
  /* 悬停价签：鼠标落在哪根蜡烛上，就报那一根的开高低收与它自己的涨跌 */
  var chart = $('fx-chart');
  var tip = $('fx-tip');
  if(chart && tip){
    chart.addEventListener('mousemove', function(e){
      var g = FxChart.geo;
      if(!g || !g.cs || !g.cs.length){ tip.style.display = 'none'; return; }
      var cr = chart.getBoundingClientRect();
      var host = chart.offsetParent || chart.parentNode;
      var hr = host ? host.getBoundingClientRect() : cr;
      var vx = ((e.clientX - cr.left) / (cr.width || 1)) * g.W;
      var i = Math.floor((vx - g.pl) / g.step);
      if(i < 0) i = 0;
      if(i > g.cs.length - 1) i = g.cs.length - 1;
      var k = g.cs[i];
      var pc = i > 0 ? g.cs[i - 1].c : k.o;
      var d = pc > 0 ? (k.c / pc - 1) * 100 : 0;
      var cls = d > 0 ? 'sk-up' : (d < 0 ? 'sk-dn' : 'sk-flat');
      var when;
      if(g.timed){
        when = fxClockStamp(k.t);
      } else {
        when = '第 ' + (i + 1) + ' 根';
      }
      tip.innerHTML = '<b>' + fxPx(k.c) + '</b> <span class="' + cls + '">'
        + (d > 0 ? '+' : '') + d.toFixed(2) + '%</span>'
        + '<div><i>开</i>' + fxPx(k.o) + '　<i>高</i>' + fxPx(k.h) + '</div>'
        + '<div><i>低</i>' + fxPx(k.l) + '　<i>收</i>' + fxPx(k.c) + '</div>'
        + '<div><i>时间</i>' + when + '</div>';
      tip.style.display = 'block';
      var tw = tip.offsetWidth || 130, th = tip.offsetHeight || 70;
      var bx = (e.clientX - hr.left) + 14;
      var by = (e.clientY - hr.top) + 12;
      if(bx + tw > hr.width - 4) bx = (e.clientX - hr.left) - tw - 14;
      if(by + th > hr.height - 4) by = hr.height - th - 6;
      tip.style.left = Math.max(2, bx) + 'px';
      tip.style.top = Math.max(2, by) + 'px';
    });
    chart.addEventListener('mouseleave', function(){ tip.style.display = 'none'; });
  }
}
bindFx();
bindAug(); bindGun(); bindUnits(); bindPillar(); bindCrest(); bindMingqi();
if($('btn-lucky')) $('btn-lucky').addEventListener('click', doLucky);
renderCheckIdle();
boot();

window.ZB_PANEL_READY = true;
