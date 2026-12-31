/* ====================== 股市 · FX 终端 ====================== */
/* 外汇终端不是第二个市场：同一批公司、同一套价格与持仓，只是换一副皮、多一层保证金。
   这里只加两样东西——① 每只股票的价格点序列（K 线用），② 一张保证金仓位表（多空分开）。
   原股市的 hold / cost / 结算文案一个字不动，两套账户互不干扰，只在资金上共用 readLedger。 */
const VAR_FX = 'zb_fx';
const FX_LEV_STEPS = [1, 2, 5, 10, 20, 25, 50, 75, 100];
const FX_FEE_RATE = 0.00012;   // 开仓与平仓各收一次：名义仓位 x 这个费率（1 万名义 = 1.2 CR）
const FX_MARGIN_MIN = 100;     // 一笔仓位最少的保证金
const FX_POS_MAX = 20;         // 同时最多挂几笔
const FX_LOG_MAX = 40;
const FX_TICK_MAX = 240;       // 每只股票留多少个价格点（面板聚成蜡烛）
const FX_CANDLES = 48;         // 面板一次画多少根蜡烛
const FX_POINTS_PER_CANDLE = 2; // 一根柱子收几个跳动点（v4.2.0：2 次跳动一根）
const FX_GAP = 0.03;           // 相邻两个价格点差这么多就是换轮跳空，画图时按连续口径抹平
const FX_LIQ_RATIO = 0.9;      // 浮亏吃掉保证金的这个比例就爆仓
const FX_SPEEDS = [1, 2, 5, 10]; // 倍速：只改面板多久跳一次，价格怎么算一个字不动

function fxDefault() {
  return { v: 1, view: 'classic', pos: [], log: [], nextId: 1, speed: 1, paused: false };
}

function fxPosNorm(x, fallbackId) {
  if (!x || typeof x !== 'object') return null;
  const code = String(x.code == null ? '' : x.code).trim();
  if (!code) return null;
  const dir = x.dir === 'short' ? 'short' : (x.dir === 'long' ? 'long' : '');
  if (!dir) return null;
  const margin = Math.round((Number(x.margin) || 0) * 100) / 100;
  const entry = Number(x.entry) || 0;
  if (!(margin > 0) || !(entry > 0)) return null;
  const lev = clamp(Math.floor(Number(x.lev) || 1), 1, 100);
  return {
    id: Math.max(1, Math.floor(Number(x.id) || fallbackId || 1)),
    code: code, dir: dir, margin: margin, lev: lev,
    notional: Math.round(margin * lev * 100) / 100,
    entry: entry,
    fee: Math.round((Number(x.fee) || 0) * 100) / 100,
    at: Number(x.at) || 0,
    round: Math.max(0, Math.floor(Number(x.round) || 0)),
    tp: Math.max(0, Math.round((Number(x.tp) || 0) * 1000) / 1000),
    sl: Math.max(0, Math.round((Number(x.sl) || 0) * 1000) / 1000),
  };
}

function fxRead() {
  const f = fxDefault();
  const raw = getVar('chat', VAR_FX);
  if (!raw || typeof raw !== 'object') {
    return f;
  }
  f.view = raw.view === 'fx' ? 'fx' : 'classic';
  f.speed = FX_SPEEDS.indexOf(Number(raw.speed)) >= 0 ? Number(raw.speed) : 1;
  f.paused = raw.paused === true;
  f.nextId = Math.max(1, Math.floor(Number(raw.nextId) || 1));
  const rows = Array.isArray(raw.pos) ? raw.pos : [];
  for (let i = 0; i < rows.length; i++) {
    const p = fxPosNorm(rows[i], f.nextId);
    if (!p) continue;
    f.nextId = Math.max(f.nextId, p.id + 1);
    f.pos.push(p);
  }
  if (f.pos.length > FX_POS_MAX) f.pos = f.pos.slice(-FX_POS_MAX);
  f.log = Array.isArray(raw.log) ? raw.log.slice(-FX_LOG_MAX) : [];
  return f;
}

function fxWrite(f) {
  setVar('chat', VAR_FX, {
    v: 1,
    view: f.view === 'fx' ? 'fx' : 'classic',
    speed: FX_SPEEDS.indexOf(Number(f.speed)) >= 0 ? Number(f.speed) : 1,
    paused: f.paused === true,
    nextId: Math.max(1, Math.floor(Number(f.nextId) || 1)),
    pos: (f.pos || []).slice(-FX_POS_MAX),
    log: (f.log || []).slice(-FX_LOG_MAX),
  });
}

function fxStamp(tick) {
  const t = Math.max(1, Math.floor(Number(tick) || 1));
  return 'D' + (Math.floor((t - 1) / 60) + 1) + ' ' + stockClockName(t).slice(0, 5);
}

function fxLog(f, msg) {
  if (!f) return;
  const m = readMarket();
  const tick = Math.max(1, Number(m && m.tick) || 1);
  if (!Array.isArray(f.log)) f.log = [];
  f.log.push({
    ts: Date.now(), tick: tick, time: fxStamp(tick),
    msg: String(msg == null ? '' : msg),
  });
  if (f.log.length > FX_LOG_MAX) f.log = f.log.slice(-FX_LOG_MAX);
}

function fxView() {
  return fxRead().view;
}

function fxSetView(v) {
  const f = fxRead();
  f.view = v === 'fx' ? 'fx' : 'classic';
  fxWrite(f);
  return { ok: true, view: f.view };
}

/* ---------- 价格点：K 线的原料 ---------- */

function fxTicks(c) {
  const arr = (c && Array.isArray(c.ticks)) ? c.ticks : [];
  const out = [];
  const r3 = function (v) { return Math.round(v * 1000) / 1000; };
  for (let i = 0; i < arr.length; i++) {
    const x = arr[i];
    if (!x) continue;
    const p = Number(x.p);
    if (!(p > 0)) continue;
    const item = { t: Number(x.t) || 0, p: r3(p) };
    const o = Number(x.o), h = Number(x.h), l = Number(x.l);
    if (o > 0) item.o = r3(o);
    if (h > 0) item.h = r3(h);
    if (l > 0) item.l = r3(l);
    if (x.gap) item.gap = true;
    out.push(item);
  }
  return out;
}

/* 每跳一次价就照一张快照，保留 stockTick 真实 OHLC 影线与 gap 标记，
   原地追加 + 上限截断，避免每次跳价重建 240×N 个对象。 */
function fxRecTick(m, isGap) {
  if (!m || !Array.isArray(m.list)) return 0;
  const now = Date.now();
  const curTick = Number(m.tick) || 0;
  const r3 = function (v) { return Math.round(v * 1000) / 1000; };
  let n = 0;
  const list = m.list;
  for (let i = 0; i < list.length; i++) {
    const c = list[i];
    const p = Number(c.price) || 0;
    if (!(p > 0)) continue;
    let arr = c.ticks;
    if (!Array.isArray(arr)) { arr = []; c.ticks = arr; }
    const last = arr.length ? arr[arr.length - 1] : null;
    const cds = Array.isArray(c.candles) ? c.candles : [];
    const cd = cds.length ? cds[cds.length - 1] : null;
    const hasCd = !!(cd && Number(cd.t) === curTick && Number(cd.h) > 0 && Number(cd.l) > 0);
    const hasWick = hasCd && Math.abs(Number(cd.h) - Number(cd.l)) > 1e-6;
    // 既无价格变化也无影线（真平盘）才跳过；十字星/插针必须保留
    if (last && Math.abs((Number(last.p) || 0) - p) < 1e-9 && !hasWick && !isGap) continue;
    const rec = { t: curTick, ts: now, p: r3(p) };
    if (hasCd) {
      rec.o = r3(Number(cd.o) || p);
      rec.h = r3(Math.max(rec.o, rec.p, Number(cd.h) || p));
      rec.l = r3(Math.min(rec.o, rec.p, Number(cd.l) || p));
    }
    if (isGap) rec.gap = true;
    arr.push(rec);
    if (arr.length > FX_TICK_MAX) arr.shift();
    n += 1;
  }
  return n;
}

/* 聚成蜡烛：跳动点够就用跳动点，不够（刚开市、或实时跳动关着）就退回回合收盘价。
   每根蜡烛保留 stockTick 生成的真实上下影线（pinbar 插针、十字星完整呈现）；
   仅对显式标记 gap 的换轮跳价（或老存档 >25% 的断崖跳空）做前复权并线，
   不再用 3% 阈值误抹平引擎内生的暴涨暴跌（如色孽崩盘、跳空与插针行情）。 */
function fxCandles(c, count, perOverride) {
  const want = Math.max(8, Math.floor(Number(count) || FX_CANDLES));
  const ticks = fxTicks(c);
  const useTick = ticks.length >= 6;
  let src = [];
  if (useTick) {
    src = ticks;
  } else {
    const hist = (c && Array.isArray(c.hist)) ? c.hist : [];
    hist.forEach(function (x, i) {
      const p = Number(x && x.price) || 0;
      if (p > 0) src.push({ t: i, p: p });
    });
    const now = Number(c && c.price) || 0;
    if (now > 0) src.push({ t: src.length, p: now });
  }
  if (src.length < 2) return [];
  // 跳空抹平：末点保持真实价格，仅跨过外部换轮跳空（gap 标记或老存档 >25% 断崖）才折算系数。
  const adj = new Array(src.length);
  const adjScale = new Array(src.length);
  adj[src.length - 1] = src[src.length - 1].p;
  adjScale[src.length - 1] = 1;
  let jumps = 0;
  let scale = 1;
  let baseScale = 1;
  const legacyGap = Math.max(FX_GAP, 0.25);
  for (let i = src.length - 2; i >= 0; i -= 1) {
    const p0 = src[i].p, p1 = src[i + 1].p;
    const nextHasOhlc = !!(src[i + 1].h > 0 && src[i + 1].l > 0);
    const moved = useTick && (
      src[i + 1].gap === true ||
      (!nextHasOhlc && Math.abs(p0 / p1 - 1) > legacyGap)
    );
    if (moved) {
      jumps += 1;
      scale = scale * (p1 / p0);
      if (jumps === 1) baseScale = scale;
    }
    adjScale[i] = scale;
    adj[i] = moved ? adj[i + 1] : adj[i + 1] * (p0 / p1);
  }
  // 基准价与顶部「相对基准」涨跌幅统一口径：优先使用开市基准 basePrice / ref，再退回 prev
  const refReal = Number(c && c.basePrice) || Number(c && c.ref) || Number(c && c.prev) || 0;
  /* 每根蜡烛收几个跳动点：默认 2（v4.2.0），支持面板按 1/2/5/10 跳切换周期聚合。 */
  const perReq = Math.floor(Number(perOverride) || 0);
  const per = (perReq === 1 || perReq === 2 || perReq === 5 || perReq === 10) ? perReq : FX_POINTS_PER_CANDLE;
  const out = [];
  let cur = null;
  for (let i = 0; i < src.length; i++) {
    const x = src[i];
    const sc = adjScale[i] || 1;
    const p = adj[i];
    const tickO = x.o > 0 ? x.o * sc : (i > 0 ? adj[i - 1] : p);
    const tickH = x.h > 0 ? Math.max(tickO, p, x.h * sc) : Math.max(tickO, p);
    const tickL = x.l > 0 ? Math.min(tickO, p, x.l * sc) : Math.min(tickO, p);
    if (!cur || cur.n >= per) {
      const open = i > 0 ? adj[i - 1] : tickO;
      if (cur) out.push(cur);
      cur = {
        t: x.t,
        o: open,
        h: Math.max(open, tickH, p),
        l: Math.min(open, tickL, p),
        c: p,
        n: 1,
      };
      continue;
    }
    cur.n += 1;
    cur.t = x.t;
    cur.c = p;
    if (tickH > cur.h) cur.h = tickH;
    if (tickL < cur.l) cur.l = tickL;
  }
  if (cur) out.push(cur);
  const r3 = function (v) { return Math.round(v * 1000) / 1000; };
  const list = out.slice(-want).map(function (k) {
    return { t: k.t, o: r3(k.o), h: r3(k.h), l: r3(k.l), c: r3(k.c) };
  });
  list.jumps = jumps;
  if (refReal > 0) {
    const base = refReal * baseScale;
    if (isFinite(base) && base > 0) list.base = r3(base);
  }
  return list;
}

function fxCode(code) {
  const m = readMarket();
  return stockFind(m, code);
}

function fxPrice(code) {
  const c = fxCode(code);
  return c ? (Number(c.price) || 0) : 0;
}

/* ---------- 一笔仓位的账 ---------- */

function fxPosCalc(p, price) {
  const px = Number(price) || 0;
  const entry = Number(p.entry) || 0;
  let raw = 0;
  if (entry > 0 && px > 0) raw = p.dir === 'short' ? (entry - px) / entry : (px - entry) / entry;
  const notional = Number(p.notional) || 0;
  const margin = Number(p.margin) || 0;
  const pnl = Math.round(notional * raw * 100) / 100;
  const roi = margin > 0 ? Math.round((pnl / margin) * 1000) / 10 : 0;
  const buf = (margin > 0 && notional > 0) ? (margin * FX_LIQ_RATIO) / notional : 0;
  const liq = p.dir === 'short' ? entry * (1 + buf) : entry * (1 - buf);
  return {
    pnl: pnl, roi: roi,
    liq: Math.round(liq * 100) / 100,
    sweep: Math.round(buf * 1000) / 10,
    left: Math.max(0, Math.round((margin + pnl) * 100) / 100),
    dead: pnl <= -margin * FX_LIQ_RATIO,
  };
}

function fxDirName(dir) {
  return dir === 'short' ? '做空' : '做多';
}

/* ---------- 交易 ---------- */

function fxOpen(code, dir, margin, lev) {
  const m = readMarket();
  const c = stockFind(m, code);
  if (!c) return { ok: false, msg: '没有这一只：' + code };
  const side = dir === 'short' ? 'short' : (dir === 'long' ? 'long' : '');
  if (!side) return { ok: false, msg: '方向只有做多或做空两种' };
  const mg = Math.round((Number(margin) || 0) * 100) / 100;
  if (!(mg >= FX_MARGIN_MIN)) return { ok: false, msg: '保证金至少要 ' + fmtMoney(FX_MARGIN_MIN) + ' CR' };
  const lv = Math.floor(Number(lev) || 0);
  if (FX_LEV_STEPS.indexOf(lv) < 0) return { ok: false, msg: '杠杆只有 ' + FX_LEV_STEPS.join('X / ') + 'X 这几档' };
  const price = Number(c.price) || 0;
  if (!(price > 0)) return { ok: false, msg: '「' + c.name + '」没有报价' };
  const f = fxRead();
  if (f.pos.length >= FX_POS_MAX) return { ok: false, msg: '最多同时挂 ' + FX_POS_MAX + ' 笔仓位，先平掉几笔' };
  const notional = Math.round(mg * lv * 100) / 100;
  const fee = Math.round(notional * FX_FEE_RATE * 100) / 100;
  const cash = stockCash();
  const need = Math.round((mg + fee) * 100) / 100;
  if (cash < need) {
    return {
      ok: false, need: need, have: cash,
      msg: '资金不够：这笔要 ' + fmtMoney(need) + ' CR（保证金 ' + fmtMoney(mg) + ' + 手续费 ' + fmtMoney(fee) + '）',
    };
  }
  const id = f.nextId;
  f.nextId = id + 1;
  f.pos.push({
    id: id, code: c.code, dir: side, margin: mg, lev: lv,
    notional: notional, entry: price, fee: fee, at: Date.now(), round: m.round,
    tp: 0, sl: 0,
  });
  fxLog(f, fxDirName(side) + ' ' + c.code + ' · 保证金 ' + fmtMoney(mg) + ' · ' + lv + 'X → 名义 '
    + fmtMoney(notional) + ' · 开仓价 ' + price.toFixed(2));
  batchVars('chat', function () {
    stockSetCash(cash - need);
    fxWrite(f);
  });
  try { syncFab(); } catch(e){ swallow('noisy', '摆放浮窗', e); }
  return {
    ok: true, id: id, code: c.code, name: c.name, dir: side, dirName: fxDirName(side),
    margin: mg, lev: lv, notional: notional, entry: price, fee: fee,
    money: stockCash(), state: fxState(),
  };
}

function fxClose(id) {
  const m = readMarket();
  const f = fxRead();
  const k = Math.floor(Number(id) || 0);
  let idx = -1;
  for (let i = 0; i < f.pos.length; i += 1) { if (f.pos[i].id === k) { idx = i; break; } }
  if (idx < 0) return { ok: false, msg: '没有这一笔仓位' };
  const p = f.pos[idx];
  const c = stockFind(m, p.code);
  const price = c ? (Number(c.price) || 0) : p.entry;
  const calc = fxPosCalc(p, price);
  const fee = Math.round(p.notional * FX_FEE_RATE * 100) / 100;
  const back = Math.max(0, Math.round((p.margin + calc.pnl - fee) * 100) / 100);
  f.pos.splice(idx, 1);
  fxLog(f, '平仓 ' + p.code + ' ' + fxDirName(p.dir) + ' · 价 ' + price.toFixed(2)
    + ' · 盈亏 ' + (calc.pnl >= 0 ? '+' : '−') + fmtMoney(Math.abs(calc.pnl))
    + ' · 手续费 ' + fmtMoney(fee) + ' · 退回 ' + fmtMoney(back) + ' CR');
  batchVars('chat', function () {
    stockSetCash(stockCash() + back);
    fxWrite(f);
  });
  try { syncFab(); } catch(e){ swallow('noisy', '摆放浮窗', e); }
  return {
    ok: true, id: p.id, code: p.code, name: c ? c.name : p.code,
    dir: p.dir, dirName: fxDirName(p.dir), price: price,
    pnl: calc.pnl, fee: fee, back: back, money: stockCash(), state: fxState(),
  };
}

/* 一键平仓：单次读取 + 单次 batchVars 批量写入（20 笔仓位由 40 次整包写入降为 1 次） */
function fxCloseAll() {
  const m = readMarket();
  const f = fxRead();
  if (!f.pos.length) return { ok: false, msg: '手上没有仓位' };
  const live = Object.create(null);
  ((m && Array.isArray(m.list)) ? m.list : []).forEach(function (c) {
    live[c.code] = Number(c.price) || 0;
  });
  let n = 0;
  let sum = 0;
  let back = 0;
  for (let i = 0; i < f.pos.length; i++) {
    const p = f.pos[i];
    const price = live[p.code] || p.entry;
    const calc = fxPosCalc(p, price);
    const fee = Math.round(p.notional * FX_FEE_RATE * 100) / 100;
    const r = Math.max(0, Math.round((p.margin + calc.pnl - fee) * 100) / 100);
    n += 1;
    sum += Number(calc.pnl) || 0;
    back += r;
    fxLog(f, '平仓 ' + p.code + ' ' + fxDirName(p.dir) + ' · 价 ' + price.toFixed(2)
      + ' · 盈亏 ' + (calc.pnl >= 0 ? '+' : '−') + fmtMoney(Math.abs(calc.pnl))
      + ' · 手续费 ' + fmtMoney(fee) + ' · 退回 ' + fmtMoney(r) + ' CR');
  }
  f.pos = [];
  back = Math.round(back * 100) / 100;
  batchVars('chat', function () {
    if (back > 0) stockSetCash(stockCash() + back);
    fxWrite(f);
  });
  try { syncFab(); } catch(e){ swallow('noisy', '摆放浮窗', e); }
  return {
    ok: n > 0, n: n,
    pnl: Math.round(sum * 100) / 100,
    back: back,
    msg: n > 0 ? '' : '一笔也没平掉',
    state: fxState(),
  };
}

function fxLiquidate(m) {
  const f = fxRead();
  if (!f.pos.length) return { n: 0, back: 0, list: [] };
  const mm = m || readMarket();
  const live = Object.create(null);
  ((mm && Array.isArray(mm.list)) ? mm.list : []).forEach(function (c) {
    live[c.code] = Number(c.price) || 0;
  });
  const dead = [];
  const keep = [];
  f.pos.forEach(function (p) {
    const price = live[p.code] || p.entry;
    const calc = fxPosCalc(p, price);
    if (calc.dead) dead.push({ p: p, price: price, pnl: calc.pnl });
    else keep.push(p);
  });
  if (!dead.length) return { n: 0, back: 0, list: [] };
  let back = 0;
  const list = [];
  dead.forEach(function (x) {
    const r = Math.max(0, Math.round((x.p.margin + x.pnl) * 100) / 100);
    back += r;
    list.push({ id: x.p.id, code: x.p.code, pnl: x.pnl, back: r });
    fxLog(f, '爆仓 ' + x.p.code + ' ' + fxDirName(x.p.dir) + ' · 浮亏 '
      + fmtMoney(Math.abs(x.pnl)) + ' CR 吃掉保证金 ' + Math.round(FX_LIQ_RATIO * 100)
      + '%，强平在 ' + Number(x.price).toFixed(2) + ' · 只退回 ' + fmtMoney(r) + ' CR');
  });
  f.pos = keep;
  back = Math.round(back * 100) / 100;
  batchVars('chat', function () {
    fxWrite(f);
    if (back > 0) stockSetCash(stockCash() + back);
  });
  return { n: list.length, back: back, list: list };
}

/* ---------- 止盈止损 ---------- */

function fxSetStops(id, tp, sl) {
  const f = fxRead();
  const k = Math.floor(Number(id) || 0);
  let p = null;
  for (let i = 0; i < f.pos.length; i += 1) { if (f.pos[i].id === k) { p = f.pos[i]; break; } }
  if (!p) return { ok: false, msg: '没有这一笔仓位' };
  const r3 = function (v) { return Math.round((Number(v) || 0) * 1000) / 1000; };
  const t = Math.max(0, r3(tp));
  const s = Math.max(0, r3(sl));
  const long = p.dir !== 'short';
  if (t > 0 && (long ? !(t > p.entry) : !(t < p.entry))) {
    return { ok: false, msg: '止盈价要' + (long ? '高于' : '低于') + '开仓价 ' + p.entry.toFixed(2) };
  }
  if (s > 0 && (long ? !(s < p.entry) : !(s > p.entry))) {
    return { ok: false, msg: '止损价要' + (long ? '低于' : '高于') + '开仓价 ' + p.entry.toFixed(2) };
  }
  if (t !== p.tp || s !== p.sl) {
    p.tp = t;
    p.sl = s;
    fxLog(f, '改止盈止损 ' + p.code + ' ' + fxDirName(p.dir)
      + ' · 止盈 ' + (t > 0 ? t.toFixed(2) : '不设') + ' · 止损 ' + (s > 0 ? s.toFixed(2) : '不设'));
    fxWrite(f);
    try { syncFab(); } catch(e){ swallow('noisy', '摆放浮窗', e); }
  }
  return { ok: true, id: p.id, tp: p.tp, sl: p.sl, state: fxState() };
}

function fxStopCheck(m) {
  const f = fxRead();
  if (!f.pos.length) return { n: 0, back: 0, list: [] };
  const mm = m || readMarket();
  const live = Object.create(null);
  ((mm && Array.isArray(mm.list)) ? mm.list : []).forEach(function (c) {
    live[c.code] = Number(c.price) || 0;
  });
  const keep = [];
  const list = [];
  let back = 0;
  f.pos.forEach(function (p) {
    const price = live[p.code] || 0;
    if (!(price > 0)) { keep.push(p); return; }
    const long = p.dir !== 'short';
    let hit = 0;
    let why = '';
    if (p.tp > 0 && (long ? price >= p.tp : price <= p.tp)) { hit = p.tp; why = '止盈'; }
    else if (p.sl > 0 && (long ? price <= p.sl : price >= p.sl)) { hit = p.sl; why = '止损'; }
    if (!(hit > 0)) { keep.push(p); return; }
    const calc = fxPosCalc(p, hit);
    const fee = Math.round(p.notional * FX_FEE_RATE * 100) / 100;
    const r = Math.max(0, Math.round((p.margin + calc.pnl - fee) * 100) / 100);
    back += r;
    list.push({ id: p.id, code: p.code, why: why, price: hit, pnl: calc.pnl, back: r });
    fxLog(f, why + '触发 ' + p.code + ' ' + fxDirName(p.dir) + ' · 触价 ' + hit.toFixed(2)
      + ' · 盈亏 ' + (calc.pnl >= 0 ? '+' : '−') + fmtMoney(Math.abs(calc.pnl))
      + ' · 手续费 ' + fmtMoney(fee) + ' · 退回 ' + fmtMoney(r) + ' CR');
  });
  if (!list.length) return { n: 0, back: 0, list: [] };
  f.pos = keep;
  back = Math.round(back * 100) / 100;
  batchVars('chat', function () {
    fxWrite(f);
    if (back > 0) stockSetCash(stockCash() + back);
  });
  return { n: list.length, back: back, list: list };
}

/* ---------- 倍速与暂停 ---------- */

function fxSetPace(patch) {
  const f = fxRead();
  const p = patch || {};
  if (p.speed != null) {
    const s = Number(p.speed);
    if (FX_SPEEDS.indexOf(s) < 0) return { ok: false, msg: '倍速只有 ' + FX_SPEEDS.join('× / ') + '× 这几档' };
    f.speed = s;
  }
  if (p.paused != null) f.paused = !!p.paused;
  fxWrite(f);
  return {
    ok: true, speed: f.speed, paused: f.paused,
    tickMs: Math.max(1000, Math.round(STOCK_TICK_MS / f.speed)),
    state: fxState(),
  };
}

function fxMaxMargin(lev) {
  const cash = stockCash();
  const lv = Math.max(1, Math.floor(Number(lev) || 1));
  const mg = cash / (1 + lv * FX_FEE_RATE);
  const margin = Math.max(0, Math.floor(mg * 100) / 100);
  return {
    ok: margin >= FX_MARGIN_MIN, margin: margin,
    cash: Math.round(cash * 100) / 100,
    notional: Math.round(margin * lv * 100) / 100,
  };
}

function fxReset() {
  const f = fxRead();
  let back = 0;
  f.pos.forEach(function (p) { back += Number(p.margin) || 0; });
  f.pos = [];
  f.log = [];
  f.nextId = 1;
  back = Math.round(back * 100) / 100;
  batchVars('chat', function () {
    if (back > 0) {
      stockSetCash(stockCash() + back);
      fxLog(f, '清空外汇仓位，保证金 ' + fmtMoney(back) + ' CR 原数退回');
    }
    fxWrite(f);
  });
  return { ok: true, back: back, state: fxState() };
}

/* ---------- 给面板的一份快照 ---------- */

function fxState() {
  const m = readMarket();
  const f = fxRead();
  const conf = stockConf(m.mode);
  const live = Object.create(null);
  (m.list || []).forEach(function (c) { live[c.code] = c; });

  const list = (m.list || []).map(function (c) {
    const prev = Number(c.prev) || Number(c.price) || 0;
    const price = Number(c.price) || 0;
    const ref = Number(c.basePrice) || Number(c.ref) || prev;
    return {
      code: c.code, name: c.name, pair: c.code + '/CR',
      sector: c.sector || '', cat: c.cat || '', catName: stockCatName(c.cat),
      biz: c.biz || '',
      price: price, prev: prev, ref: ref,
      pct: ref ? Math.round((price / ref - 1) * 10000) / 100 : 0,
      pct1: prev ? Math.round((price / prev - 1) * 10000) / 100 : 0,
      at: Number(c.at) || 0,
      events: Array.isArray(c.events) ? c.events.slice(0, 6) : [],
      mine: !!c.mine,
      ticks: Array.isArray(c.ticks) ? c.ticks.length : 0,
    };
  });

  const pos = f.pos.map(function (p) {
    const c = live[p.code] || null;
    const price = c ? (Number(c.price) || 0) : p.entry;
    const calc = fxPosCalc(p, price);
    return {
      id: p.id, code: p.code, pair: p.code + '/CR',
      name: c ? c.name : p.code,
      dir: p.dir, dirName: fxDirName(p.dir),
      margin: p.margin, lev: p.lev, notional: p.notional, entry: p.entry,
      price: price,
      pct: p.entry > 0 ? Math.round((price / p.entry - 1) * 10000) / 100 : 0,
      pnl: calc.pnl, roi: calc.roi, liq: calc.liq, sweep: calc.sweep, left: calc.left,
      fee: p.fee, at: p.at, round: p.round, tp: p.tp, sl: p.sl,
      risk: p.margin > 0 ? Math.round((calc.left / p.margin) * 1000) / 10 : 0,
    };
  });

  let used = 0;
  let float = 0;
  pos.forEach(function (x) { used += x.margin; float += x.pnl; });
  used = Math.round(used * 100) / 100;
  float = Math.round(float * 100) / 100;
  const cash = Math.round(stockCash() * 100) / 100;

  return {
    ok: true, on: true,
    view: f.view,
    round: m.round, tick: m.tick, at: Number(m.at) || 0, date: m.date || '',
    time: stockLogicalTime(Math.max(1, Number(m.tick) || 1)),
    mode: { key: conf.key, name: conf.name, tag: conf.tag, limit: conf.limit },
    live: m.live !== false,
    tickMs: Math.max(1000, Math.round(STOCK_TICK_MS / (Number(f.speed) || 1))),
    speed: Number(f.speed) || 1,
    speeds: FX_SPEEDS.slice(),
    paused: !!f.paused,
    baseTickMs: STOCK_TICK_MS,
    wallet: cash,
    cash: cash,
    free: cash,
    used: used,
    float: float,
    equity: Math.round((cash + used + float) * 100) / 100,
    count: pos.length,
    levs: FX_LEV_STEPS.slice(),
    feeRate: FX_FEE_RATE,
    marginMin: FX_MARGIN_MIN,
    liqRatio: FX_LIQ_RATIO,
    posMax: FX_POS_MAX,
    list: list,
    pos: pos,
    log: (f.log || []).slice(-FX_LOG_MAX),
  };
}

function fxPreview(lev, margin, code) {
  const lv = clamp(Math.floor(Number(lev) || 1), 1, 100);
  const mg = Math.max(0, Math.round((Number(margin) || 0) * 100) / 100);
  const notional = Math.round(mg * lv * 100) / 100;
  const fee = Math.round(notional * FX_FEE_RATE * 100) / 100;
  const buf = FX_LIQ_RATIO / lv;
  const px = code ? fxPrice(code) : 0;
  return {
    ok: mg >= FX_MARGIN_MIN, lev: lv, margin: mg, notional: notional, fee: fee,
    feeRate: FX_FEE_RATE,
    sweep: Math.round(buf * 1000) / 10,
    shares: px > 0 ? Math.round((notional / px) * 100) / 100 : 0,
    price: px,
    liqLong: px > 0 ? Math.round(px * (1 - buf) * 100) / 100 : 0,
    liqShort: px > 0 ? Math.round(px * (1 + buf) * 100) / 100 : 0,
  };
}

function fxClearLog() {
  const f = fxRead();
  const n = (f.log || []).length;
  f.log = [];
  fxWrite(f);
  return { ok: true, n: n, state: fxState() };
}

function fxFill(text) {
  return fillBox(text);
}

function briefFxPart() {
  let st = null;
  try { st = fxState(); } catch (e) { return []; }
  if (!st || !st.count) return [];
  const sg = st.float < 0 ? '−' : (st.float > 0 ? '+' : '');
  const out = ['【外汇持仓】' + st.count + ' 笔仓位、占用保证金 ' + fmtMoney(st.used)
    + ' CR、浮动盈亏 ' + sg + fmtMoney(Math.abs(st.float)) + ' CR。'];
  (st.pos || []).slice(0, 12).forEach(function (p) {
    const psg = p.pnl < 0 ? '−' : (p.pnl > 0 ? '+' : '');
    out.push('- ' + p.pair + ' ' + p.dirName + ' ' + p.lev + 'X · 保证金 ' + fmtMoney(p.margin)
      + ' CR · 开仓 ' + Number(p.entry).toFixed(2) + ' → 现价 ' + Number(p.price).toFixed(2)
      + ' · 浮动 ' + psg + fmtMoney(Math.abs(p.pnl)) + ' CR（'
      + (p.roi > 0 ? '+' : '') + Number(p.roi).toFixed(1) + '%）');
  });
  return out;
}

const fxApi = {
  state: fxState,
  view: fxView,
  setView: fxSetView,
  list: function () { return fxState().list; },
  candles: function (code, n, per) {
    const c = fxCode(code);
    return c ? fxCandles(c, n, per) : [];
  },
  pointsPerCandle: function () { return FX_POINTS_PER_CANDLE; },
  ticks: function (code, n) {
    const c = fxCode(code);
    const arr = c ? fxTicks(c) : [];
    return n > 0 ? arr.slice(-n) : arr;
  },
  open: fxOpen,
  close: fxClose,
  closeAll: fxCloseAll,
  max: fxMaxMargin,
  preview: fxPreview,
  setStops: fxSetStops,
  setPace: fxSetPace,
  stopCheck: function () { return fxStopCheck(readMarket()); },
  clearLog: fxClearLog,
  reset: fxReset,
  liquidate: function () { return fxLiquidate(readMarket()); },
  levs: function () { return FX_LEV_STEPS.slice(); },
  tickMs: function () { return STOCK_TICK_MS; },
  price: fxPrice,
  fill: fxFill,
};
