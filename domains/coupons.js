/* ====================== 折扣券系统与抽奖池 ======================
   - 仅通过「经济 → 折扣券」抽奖获取：
     单抽 100 CR（每新 AI 回复楼层首次单抽半价 50 CR）、10 连抽 800 CR（8折）、100 连抽 6,000 CR（6折）。
   - 概率：谢谢参与 55% / 9折 30% / 7折 12% / 5折 2.5% / 1折 0.5%（4折仅由 100 连保底或合成产出）。
   - 保底：
     1) 单次 100 连抽若未抽到 1 折券，额外赠送 1 张 4 折券；
     2) 跨抽累计大保底：每满 150 抽必出 1 张 1 折券（中途抽到 1 折券时计数归零）。
   - 熔炼工坊：统一 5 张低阶合成 1 张高一阶（9折→7折→5折→4折→1折），支持单档合成与一键级联合成。
   - 自动预选策略：消费入口打开时按规则自动预选合适折扣券，支持随时手动取消。
   - 全插件通用（排除股市/合约与抽奖本身），1 张券仅限单次付费核销。 */
const VAR_COUPONS = 'zb_coupons';
const COUPON_PULL_COST = 100;
const COUPON_PITY_MAX = 150;
const COUPON_SYNTH_COST = 5;
const COUPON_RATES = [10, 40, 50, 70, 90];
const COUPON_SYNTH_CHAIN = [90, 70, 50, 40, 10];
const COUPON_META = {
  10: { rate: 10, label: '1折', off: '90%', tier: 'mythic', code: 'OFF90' },
  40: { rate: 40, label: '4折', off: '60%', tier: 'epic',   code: 'OFF60' },
  50: { rate: 50, label: '5折', off: '50%', tier: 'rare',   code: 'OFF50' },
  70: { rate: 70, label: '7折', off: '30%', tier: 'fine',   code: 'OFF30' },
  90: { rate: 90, label: '9折', off: '10%', tier: 'common', code: 'OFF10' },
};
const COUPON_POOL = [
  { rate: 10, pct: 0.5, label: '1折', tier: 'mythic', note: '150抽大保底必出' },
  { rate: 40, pct: 0,   label: '4折', tier: 'epic',   note: '100连未出1折赠1张' },
  { rate: 50, pct: 2.5, label: '5折', tier: 'rare',   note: '' },
  { rate: 70, pct: 12,  label: '7折', tier: 'fine',   note: '' },
  { rate: 90, pct: 30,  label: '9折', tier: 'common', note: '' },
  { rate: 0,  pct: 55,  label: '谢谢参与', tier: 'miss', note: '' },
];

function couponNormRate(rate) {
  const n = Math.floor(Number(rate) || 0);
  return COUPON_META[n] ? n : 0;
}

function couponNormAutoRule(raw) {
  const o = raw && typeof raw === 'object' ? raw : {};
  const th = Math.floor(Number(o.threshold));
  const threshold = (isFinite(th) && th >= 0) ? Math.min(10000000, th) : 10000;
  const highPref = o.highPref === 'keep1' ? 'keep1' : 'best';
  const lowPref = o.lowPref === 'none' ? 'none' : 'low';
  return {
    enabled: !!o.enabled,
    threshold: threshold,
    highPref: highPref,
    lowPref: lowPref,
  };
}

function couponRead() {
  const raw = unwrapStore(VAR_COUPONS, getVar('chat', VAR_COUPONS)).data;
  const o = raw && typeof raw === 'object' ? raw : {};
  const counts = {};
  const src = o.counts && typeof o.counts === 'object' ? o.counts : {};
  for (let i = 0; i < COUPON_RATES.length; i += 1) {
    const r = COUPON_RATES[i];
    const v = Math.max(0, Math.floor(Number(src[r]) || 0));
    if (v > 0) counts[r] = v;
  }
  const armedCart = couponNormRate(o.armedCart);
  const pity = Math.max(0, Math.min(COUPON_PITY_MAX - 1, Math.floor(Number(o.pity) || 0)));
  return {
    ver: 1,
    counts: counts,
    halfFloor: (o.halfFloor != null && isFinite(Number(o.halfFloor))) ? Math.floor(Number(o.halfFloor)) : -1,
    armedCart: (armedCart && counts[armedCart] > 0) ? armedCart : 0,
    pulls: Math.max(0, Math.floor(Number(o.pulls) || 0)),
    saved: Math.max(0, Math.floor(Number(o.saved) || 0)),
    pity: pity,
    autoRule: couponNormAutoRule(o.autoRule),
  };
}

function couponWrite(bag) {
  const counts = {};
  const src = (bag && bag.counts) || {};
  for (let i = 0; i < COUPON_RATES.length; i += 1) {
    const r = COUPON_RATES[i];
    const v = Math.max(0, Math.floor(Number(src[r]) || 0));
    if (v > 0) counts[r] = v;
  }
  const armedCart = couponNormRate(bag && bag.armedCart);
  const pity = Math.max(0, Math.min(COUPON_PITY_MAX - 1, Math.floor(Number(bag && bag.pity) || 0)));
  const out = {
    ver: 1,
    counts: counts,
    halfFloor: (bag && bag.halfFloor != null && isFinite(Number(bag.halfFloor))) ? Math.floor(Number(bag.halfFloor)) : -1,
    armedCart: (armedCart && counts[armedCart] > 0) ? armedCart : 0,
    pulls: Math.max(0, Math.floor(Number(bag && bag.pulls) || 0)),
    saved: Math.max(0, Math.floor(Number(bag && bag.saved) || 0)),
    pity: pity,
    autoRule: couponNormAutoRule(bag && bag.autoRule),
  };
  try { setVar('chat', VAR_COUPONS, out); } catch (e) { swallow('invariant', '写入折扣券存储', e); }
  return out;
}

/** 尾窗 O(1) 定位最新一条 AI 回复的楼层号，用于严格「每新 AI 回复回合首抽半价」。 */
function couponAiFloor() {
  try {
    let hi = typeof getLastMessageId === 'function' ? Number(getLastMessageId()) : -1;
    if (!isFinite(hi) || hi < 0) return -1;
    if (typeof getChatMessages !== 'function') return hi;
    while (hi >= 0) {
      const lo = Math.max(0, hi - 11);
      const msgs = getChatMessages(lo + '-' + hi, { include_swipes: false }) || [];
      for (let i = msgs.length - 1; i >= 0; i -= 1) {
        const m = msgs[i];
        if (m && !m.is_user && !m.is_system) {
          const mid = Number(m.message_id);
          return isFinite(mid) ? mid : (lo + i);
        }
      }
      hi = lo - 1;
    }
    return -1;
  } catch (e) { return -1; }
}

function couponHalfReady(bag) {
  const b = bag || couponRead();
  const f = couponAiFloor();
  if (f < 0) return false;
  return f !== b.halfFloor;
}

function couponCalc(rawPrice, rate) {
  const raw = Math.max(0, Math.round(Number(rawPrice) || 0));
  const r = couponNormRate(rate);
  if (!r || raw <= 0) return { raw: raw, final: raw, saved: 0, rate: 0 };
  const fin = Math.max(0, Math.round(raw * r / 100));
  return { raw: raw, final: fin, saved: Math.max(0, raw - fin), rate: r };
}

/** 校验并计算单次消费的折扣（不扣券）；供各消费函数在扣钱前调用。 */
function couponPreview(rawPrice, rate) {
  const r = couponNormRate(rate);
  if (!r) return { ok: true, used: false, raw: Math.max(0, Math.round(Number(rawPrice) || 0)), final: Math.max(0, Math.round(Number(rawPrice) || 0)), saved: 0, rate: 0 };
  const b = couponRead();
  if (!(b.counts[r] > 0)) {
    return { ok: false, msg: '没有可用的 ' + COUPON_META[r].label + ' 券' };
  }
  const c = couponCalc(rawPrice, r);
  return { ok: true, used: true, raw: c.raw, final: c.final, saved: c.saved, rate: r, label: COUPON_META[r].label };
}

/** 核销 1 张指定档位折扣券并累计节省金额。 */
function couponConsume(rate, savedAmount) {
  const r = couponNormRate(rate);
  if (!r) return false;
  const b = couponRead();
  if (!(b.counts[r] > 0)) return false;
  b.counts[r] -= 1;
  if (b.counts[r] <= 0) delete b.counts[r];
  if (b.armedCart === r && !(b.counts[r] > 0)) b.armedCart = 0;
  b.saved += Math.max(0, Math.round(Number(savedAmount) || 0));
  couponWrite(b);
  return true;
}

function couponArmedCart() {
  const b = couponRead();
  return (b.armedCart && b.counts[b.armedCart] > 0) ? b.armedCart : 0;
}

function couponArmCart(rate) {
  const r = couponNormRate(rate);
  const b = couponRead();
  if (!r) {
    b.armedCart = 0;
    couponWrite(b);
    return { ok: true, armedCart: 0 };
  }
  if (!(b.counts[r] > 0)) return { ok: false, msg: '没有可用的 ' + COUPON_META[r].label + ' 券' };
  b.armedCart = r;
  couponWrite(b);
  return { ok: true, armedCart: r };
}

function couponRollOne() {
  const x = Math.random() * 1000;
  if (x < 5) return 10;    // 0.5%  1折
  if (x < 30) return 50;   // 2.5%  5折
  if (x < 150) return 70;  // 12%   7折
  if (x < 450) return 90;  // 30%   9折
  return 0;                // 55%   谢谢参与
}

function couponPull(count) {
  const n = Number(count) === 100 ? 100 : (Number(count) === 10 ? 10 : 1);
  const b = couponRead();
  const aiFloor = couponAiFloor();
  const isHalf = (n === 1) && (aiFloor >= 0) && (aiFloor !== b.halfFloor);
  const cost = n === 100 ? 6000 : (n === 10 ? 800 : (isHalf ? 50 : COUPON_PULL_COST));

  const L = readLedger();
  if (L.money < cost) {
    return { ok: false, msg: '资金不足：需要 ' + fmtMoney(cost) + ' CR，持有 ' + fmtMoney(L.money) + ' CR' };
  }

  const hits = { 10: 0, 40: 0, 50: 0, 70: 0, 90: 0 };
  let miss = 0;
  let pity = b.pity;
  let hardPityHits = 0;
  for (let i = 0; i < n; i += 1) {
    pity += 1;
    let r = 0;
    if (pity >= COUPON_PITY_MAX) {
      r = 10;
      pity = 0;
      hardPityHits += 1;
    } else {
      r = couponRollOne();
      if (r === 10) pity = 0;
    }
    if (r) hits[r] += 1;
    else miss += 1;
  }

  let pityBonus = 0;
  if (n === 100 && hits[10] === 0) {
    hits[40] += 1;
    pityBonus = 1;
  }

  const doCommit = function () {
    L.money = Math.max(0, Math.round((L.money - cost) * 100) / 100);
    writeLedger(L);
    for (let i = 0; i < COUPON_RATES.length; i += 1) {
      const r = COUPON_RATES[i];
      if (hits[r] > 0) b.counts[r] = (b.counts[r] || 0) + hits[r];
    }
    if (isHalf) b.halfFloor = aiFloor;
    b.pulls += n;
    b.pity = pity;
    couponWrite(b);
  };

  if (typeof batchVars === 'function') batchVars('chat', doCommit);
  else doCommit();

  try { syncFab(); } catch (e) { swallow('noisy', '摆放浮窗', e); }

  return {
    ok: true,
    count: n,
    cost: cost,
    half: isHalf,
    hits: hits,
    miss: miss,
    pityBonus: pityBonus,
    hardPityHits: hardPityHits,
    pityAfter: pity,
    money: L.money,
    state: couponState(),
  };
}

/** 熔炼工坊：统一 5 张低阶合成 1 张高一阶（9折→7折→5折→4折→1折）。 */
function couponSynth(fromRate, times) {
  const from = couponNormRate(fromRate);
  const idx = COUPON_SYNTH_CHAIN.indexOf(from);
  if (idx < 0 || idx >= COUPON_SYNTH_CHAIN.length - 1) {
    return { ok: false, msg: '该档位无法继续向上合成' };
  }
  const to = COUPON_SYNTH_CHAIN[idx + 1];
  const b = couponRead();
  const have = b.counts[from] || 0;
  const maxTimes = Math.floor(have / COUPON_SYNTH_COST);
  if (maxTimes <= 0) {
    return { ok: false, msg: COUPON_META[from].label + ' 券不足 ' + COUPON_SYNTH_COST + ' 张' };
  }
  const k = times === 'all'
    ? maxTimes
    : Math.min(maxTimes, Math.max(1, Math.floor(Number(times) || 1)));
  const consumed = k * COUPON_SYNTH_COST;
  b.counts[from] = have - consumed;
  if (b.counts[from] <= 0) delete b.counts[from];
  b.counts[to] = (b.counts[to] || 0) + k;
  if (b.armedCart === from && !(b.counts[from] > 0)) b.armedCart = 0;
  couponWrite(b);
  try { syncFab(); } catch (e) { swallow('noisy', '摆放浮窗', e); }
  return {
    ok: true,
    from: from,
    to: to,
    consumed: consumed,
    gained: k,
    state: couponState(),
  };
}

/** 一键级联合成：按 9折→7折→5折→4折→1折 顺序将所有满 5 张的低阶券全部向上升级。 */
function couponSynthAll() {
  const b = couponRead();
  const steps = [];
  let totalGained = 0;
  for (let i = 0; i < COUPON_SYNTH_CHAIN.length - 1; i += 1) {
    const from = COUPON_SYNTH_CHAIN[i];
    const to = COUPON_SYNTH_CHAIN[i + 1];
    const have = b.counts[from] || 0;
    const k = Math.floor(have / COUPON_SYNTH_COST);
    if (k <= 0) continue;
    const consumed = k * COUPON_SYNTH_COST;
    b.counts[from] = have - consumed;
    if (b.counts[from] <= 0) delete b.counts[from];
    b.counts[to] = (b.counts[to] || 0) + k;
    totalGained += k;
    steps.push({ from: from, to: to, consumed: consumed, gained: k });
  }
  if (!steps.length) {
    return { ok: false, msg: '暂无可合成的低阶折扣券（需同档 ≥ ' + COUPON_SYNTH_COST + ' 张）' };
  }
  if (b.armedCart && !(b.counts[b.armedCart] > 0)) b.armedCart = 0;
  couponWrite(b);
  try { syncFab(); } catch (e) { swallow('noisy', '摆放浮窗', e); }
  return {
    ok: true,
    steps: steps,
    totalGained: totalGained,
    state: couponState(),
  };
}

/** 保存自动预选策略。 */
function couponSetAutoRule(patch) {
  const b = couponRead();
  b.autoRule = couponNormAutoRule(Object.assign({}, b.autoRule, patch || {}));
  couponWrite(b);
  return { ok: true, autoRule: Object.assign({}, b.autoRule), state: couponState() };
}

/** 按当前自动预选策略与消费金额，返回推荐预选的折扣档位（0 表示不自动预选）。 */
function couponPickAuto(rawPrice, scene) {
  const b = couponRead();
  if (!b.autoRule || !b.autoRule.enabled) return 0;
  const price = Math.max(0, Number(rawPrice) || 0);
  const isLow = (scene === 'augment') || (price < b.autoRule.threshold);
  let order;
  if (isLow) {
    if (b.autoRule.lowPref === 'none') return 0;
    order = [90, 70];
  } else {
    order = b.autoRule.highPref === 'keep1' ? [40, 50, 70, 90] : [10, 40, 50, 70, 90];
  }
  for (let i = 0; i < order.length; i += 1) {
    if (b.counts[order[i]] > 0) return order[i];
  }
  return 0;
}

function couponState() {
  const b = couponRead();
  const half = couponHalfReady(b);
  let total = 0;
  const list = [];
  for (let i = 0; i < COUPON_RATES.length; i += 1) {
    const r = COUPON_RATES[i];
    const qty = b.counts[r] || 0;
    total += qty;
    list.push(Object.assign({}, COUPON_META[r], { qty: qty }));
  }
  return {
    total: total,
    list: list,
    counts: Object.assign({}, b.counts),
    halfReady: half,
    singleCost: half ? 50 : COUPON_PULL_COST,
    tenCost: 800,
    hundredCost: 6000,
    armedCart: b.armedCart,
    pulls: b.pulls,
    saved: b.saved,
    pity: b.pity,
    pityMax: COUPON_PITY_MAX,
    synthCost: COUPON_SYNTH_COST,
    pool: COUPON_POOL.map(function (p) { return Object.assign({}, p); }),
    autoRule: Object.assign({}, b.autoRule),
  };
}

const couponsApi = {
  state: couponState,
  pull: couponPull,
  calc: couponCalc,
  armCart: couponArmCart,
  armedCart: couponArmedCart,
  rates: function () { return COUPON_RATES.slice(); },
  synth: couponSynth,
  synthAll: couponSynthAll,
  setAutoRule: couponSetAutoRule,
  pickAuto: couponPickAuto,
};
