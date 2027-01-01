/* ============================ 集团系统 ============================
   世界书里有 19 条「建筑」条目。玩家招进编制的那一刻，这栋建筑就该出现在集团里；
   资源生产建筑每回合（1 回合 = 1 日）按产能往仓库里加货。

   两条来源，界线划清楚：
   - 原文写了数字的（每日 130 万吨、每日 5,000 名），引擎确定性入库，
     不依赖模型，副模型挂了也照产；
   - 原文只写「按人口登记」「按当日流水千分之一」「每名奴隶 30 吨」这种没数字的，
     交给副模型在同一份合并请求里按剧情判定，引擎只负责校验与累加。

   建筑清单不单独存：它由账本 roster 派生，退役一栋、集团里就少一栋，永远不会两边打架。 */

/* 产能主表：键是条目名（去掉作品前缀/DLC 前缀后的 parseUnit 名）。
   items 是每回合每栋的固定产出；cur 是直接进招募书余额的货币；
   scale 表示「有没有货、有多少货看剧情」，由副模型给 n；
   cap 是仓库上限，满了停收。 */
const GROUP_PROD = {
  '科技钻油井': {
    cur: 288000, first: 500,
    note: '原文：入库时一次性结入 500 货币；此后每昼夜结入 288,000 货币。',
  },
  '克隆仓': {
    items: [{ name: '成型克隆体', n: 5000, unit: '名' }],
    note: '原文：每日培育成型克隆体 5,000 名，合格率 99.9%。',
  },
  '机械组装厂': {
    items: [{ name: '机械体', n: 24000, unit: '台' }],
    note: '原文：每日 2.4 万台。',
  },
  '食物加工厂': {
    items: [{ name: '成品粮', n: 1300000, unit: '吨' }],
    note: '原文：每日加工成品粮 130 万吨。',
  },
  '矿物处理站': {
    items: [
      { name: '工业级精炼矿物', n: 1500000, unit: '吨' },
      { name: '共生稀土精粉', n: 20000, unit: '吨' },
    ],
    note: '原文：日提纯工业级精炼矿物 150 万吨、共生稀土精粉 2 万吨。',
  },
  '输电网络': {
    items: [{ name: '电力', n: 48000000000, unit: '度' }],
    note: '原文：日输送电量 480 亿度。',
  },
  '民用工业体': {
    items: [
      { name: '民用品', n: 220000, unit: '吨' },
      { name: '家用电器', n: 400000, unit: '台' },
      { name: '地面车辆', n: 12000, unit: '辆' },
    ],
    note: '原文：每日民用品 22 万吨、家电 40 万台、地面车辆 12,000 辆。',
  },
  '合金铸造厂': {
    items: [{ name: '成品合金', n: 42000, unit: '吨' }],
    note: '原文：每日产出成品合金 4.2 万吨。',
  },
  '研究中心': {
    items: [
      { name: '实验轮次', n: 2400, unit: '轮' },
      { name: '观测数据', n: 1.2, unit: '艾字节' },
      { name: '新模型', n: 240, unit: '套' },
    ],
    note: '原文：每日 2,400 轮实验、1.2 艾字节观测数据、240 套新模型。',
  },
  '『瑶台』乐土园': {
    items: [{ name: '新居民', n: 20000, unit: '人', cap: 100000000 }],
    note: '原文：每日安置新居民约 2 万人；人口上限约 1 亿。',
  },
  '九天穹顶': {
    items: [{ name: '新居民', n: 200000, unit: '人' }],
    note: '原文：每日安置新居民约 20 万人。',
  },
  '伟大树苗': {
    items: [
      { name: '生物有机质', n: 800000, unit: '吨' },
      { name: '活性营养液', n: 200000, unit: '立方米' },
    ],
    note: '原文：每日有机质 80 万吨、营养液 20 万立方米；辖域人口增长率 +15%。',
  },
  '战争总部': {
    items: [{ name: '陆战兵源', n: 6000, unit: '人' }],
    note: '原文：每日训成陆战兵源六千人。',
  },
  // —— 以下原文没给数字，产能随剧情，由副模型判定 ——
  '龙帝禁军·凝玉精炼厂': {
    scale: true,
    items: [{ name: '龙玉凝晶', n: 0, unit: '立方米', cap: 2400 }],
    note: '矿仓塔共 2,400 立方米凝晶，满仓停收；实际入仓量随矿车运量。',
  },
  '科技银行': {
    scale: true, cur: 0,
    note: '每昼夜清算入账，按当日流水千分之一划入；流水规模随剧情。',
  },
  '居住站行政中心': {
    scale: true,
    note: '按人口登记向所属势力结入货币与物资，数额随人口。',
  },
  '超级商业复合区': {
    scale: true, cur: 0,
    note: '每日商业收益按比例转为招募书可用财富，数额随商业规模。',
  },
  '奴隶处理设施': {
    scale: true,
    note: '每名奴隶平均每天产出 30 吨各项物资，总数随奴隶人数。',
  },
  '科技步兵学院': {
    none: true,
    note: '训练人次不折物资：只影响官兵定级（士卒成兵王、军官成将领、将军成名将）。',
  },
};

/** 每回合天数：正文说的「每日 / 每昼夜」就当 1 回合。写在常量里，日后要改成多日一回合只动这一处。 */
const GROUP_DAYS_PER_TURN = 1;

/* ---------- 建筑等级 ----------
   每栋建筑（同名的所有座共用）从 1 级起，升到 n 级要花「单价 × n × 座数」，
   n 级建筑的产能是 1 级的 n 倍。等级不改变原文产能口径，只在结算时整个乘上去，
   所以老存档没有 level 字段时一律按 1 级处理，不需要迁移。 */
const GROUP_LEVEL_MIN = 1;
const GROUP_LEVEL_MAX = 99;   // 只挡手滑输入，不是真实上限

/** 某栋建筑当前的等级（缺省 1，脏数据一律夹回合法区间） */
function groupLevelOf(g, name) {
  const raw = g && g.level ? g.level[name] : null;
  const n = Math.floor(Number(raw) || GROUP_LEVEL_MIN);
  return clamp(n, GROUP_LEVEL_MIN, GROUP_LEVEL_MAX);
}

/** 从 cur 级升到 want 级的钱：单价 × (cur+1 + … + want) × 座数，与「升到 n 级花 单价 × n」一致 */
function groupLevelCost(price, qty, cur, want) {
  const p = Math.max(0, Number(price) || 0);
  const q = Math.max(1, Math.floor(Number(qty) || 1));
  const a = Math.max(GROUP_LEVEL_MIN, Math.floor(Number(cur) || GROUP_LEVEL_MIN));
  const b = Math.max(a, Math.floor(Number(want) || a));
  let sum = 0;
  for (let lv = a + 1; lv <= b; lv++) sum += p * lv * q;
  return Math.round(sum * 100) / 100;
}

/** 升级某栋建筑到 want 级。钱不够整笔拒绝，不会扣半截。 */
function groupUpgrade(name, want, couponRate) {
  const nm = clean(name);
  if (!nm) return { ok: false, msg: '没指定是哪栋建筑' };
  const b = groupBuildings().find(function (x) { return x.name === nm; });
  if (!b) return { ok: false, msg: '集团里没有「' + nm + '」，先招募它' };

  const g = readGroup();
  const cur = groupLevelOf(g, nm);
  let to = Math.floor(Number(String(want == null ? '' : want).replace(/[,，\s]/g, '')));
  if (!isFinite(to) || to < 1) return { ok: false, msg: '要升到第几级？' };
  if (to > GROUP_LEVEL_MAX) return { ok: false, msg: '最高 ' + GROUP_LEVEL_MAX + ' 级' };
  if (to <= cur) return { ok: false, msg: '已经是 ' + cur + ' 级了，只能往上调' };

  const rawCost = groupLevelCost(b.price, b.qty, cur, to);
  const disc = (couponRate && rawCost > 0 && typeof couponPreview === 'function')
    ? couponPreview(rawCost, couponRate)
    : { ok: true, used: false, raw: rawCost, final: rawCost, saved: 0, rate: 0 };
  if (!disc.ok) return { ok: false, msg: disc.msg };
  const cost = disc.final;
  const L = readLedger();
  if (cost > L.money) {
    return {
      ok: false, need: cost, have: L.money,
      msg: '升级到 ' + to + ' 级需要 ' + fmtMoney(cost) + ' CR，还差 ' + fmtMoney(cost - L.money) + ' CR',
    };
  }
  L.money = Math.max(0, L.money - cost);
  L.spent += cost;
  g.level[nm] = to;
  const commitUpg = function () {
    writeLedger(L);
    writeGroup(g);
    if (disc.used && typeof couponConsume === 'function') couponConsume(disc.rate, disc.saved);
  };
  if (typeof batchVars === 'function') batchVars('chat', commitUpg);
  else commitUpg();
  try { syncFab(); } catch(e){ swallow('noisy', '摆放浮窗', e); }
  return {
    ok: true, name: nm, from: cur, level: to, cost: cost, money: L.money,
    state: groupState(),
  };
}

function groupDef(name) {
  return Object.prototype.hasOwnProperty.call(GROUP_PROD, name) ? GROUP_PROD[name] : null;
}

/* ---------- 产能回填（AI 评估） ----------
   世界书里有几栋建筑没写「每回合产什么、产多少」：GROUP_PROD 里根本没有它们。
   这时让合并请求的 C 段按正文给一份「1 级单座建筑」的产能评估，写回集团状态；
   从那以后这栋建筑就和原文写死了数字的建筑一样，由引擎确定性入库，不再每回合问模型。

   口径死守「1 级 · 单座 · 1 回合」：座数、等级、天数都在结算时另乘，
   模型只负责「这栋楼本身一天能出多少」，绝不替玩家乘倍数。 */
const GROUP_LEARN_MAX = 4;      // 一次请求最多补几栋，免得模型一口气编一整本
const GROUP_LINE_MAX = 0;       // 0 表示单栋建筑产线不设上限
const GROUP_LEARN_ITEMS = 4;    // 一栋建筑最多几样产物

/** 这栋建筑有没有 AI 评估过的产能记录；有就拼成和 GROUP_PROD 同形的定义。 */
function learnedDef(g, name) {
  const rec = g && g.learn ? g.learn[name] : null;
  if (!rec || !Array.isArray(rec.items) || !rec.items.length) return null;
  return {
    items: rec.items.map(function (it) {
      return { name: it.mat, n: Number(it.n) || 0, unit: it.unit || '' };
    }),
    cur: Number(rec.cur) || 0,
    note: rec.note || 'AI 按正文评估的 1 级产能',
    learned: true,
  };
}

/** 原文产能优先，其次才是 AI 评估过的。 */
function groupDefOf(g, name) {
  return groupDef(name) || learnedDef(g, name);
}

/* ---------- 产线改写 ----------
   默认产线来自 GROUP_PROD（原文写死的）。玩家可以在集团页点开某栋建筑，
   把它的产物换成别的（含自己输入的名字，比如克隆仓改产「性偶」）。
   改写只存「换成什么」，不存产能——产能仍旧沿用这栋建筑原文的量级，
   这样既支持自定义产物，又不会让玩家靠改名字刷产量。 */

/** 取某栋建筑当前生效的产线定义（原文产线 + 玩家改写合并后的结果） */
/** 一条产线 → 结算用的产物项。产物是单位时，带上这个单位自己的单价。 */
function lineItemOf(row) {
  const price = Number(row.price) > 0 ? Number(row.price) : unitPriceOf(row.mat);
  const n = Number(row.n) || 0;
  return { name: row.mat, n: n, unit: row.unit || '', price: price, pending: !!(row.pending || !(n > 0)) };
}

function groupLineOf(g, name) {
  const base = groupDefOf(g, name);
  const ov = g && g.line ? g.line[name] : null;
  const rows = ov && Array.isArray(ov.rows) ? ov.rows.filter(function (r) { return r && r.mat; }) : [];
  if (!base) {
    // 原文没登记、也还没被评估过的建筑：改写产线之后才有产线，没改写就当没有
    if (!rows.length) return null;
    return { items: rows.map(lineItemOf), cur: 0, note: '自定产线', custom: true };
  }
  if (!rows.length) return base;

  const srcItems = base.items || [];
  const noteNames = rows.map(function (r) { return r.mat; }).join(' / ');
  const out = {
    items: rows.map(lineItemOf),
    cur: 0,
    note: '玩家把产线改成了「' + noteNames + '」' + (base.note ? '（原：' + base.note + '）' : ''),
    custom: true,
    scale: !!base.scale,
    none: false,          // 改了产线就是要出货，原文「不产物资」的限制不再适用
    first: base.first,
  };
  // 原本还同时产货币的（如行政中心「结入货币与物资」），货币保留；只产货币的楼改成物资后让位
  out.cur = srcItems.length ? (Number(base.cur) || 0) : 0;
  return out;
}

/** 改写某栋建筑的产线（单条，兼容老接口）。mat 为空表示还原原文产线。 */
function groupSetLine(name, mat, n, unit) {
  const key = clean(mat);
  if (!key) {
    const nm0 = clean(name);
    if (!nm0) return { ok: false, msg: '没指定是哪栋建筑' };
    const g0 = readGroup();
    delete g0.line[nm0];
    writeGroup(g0);
    return { ok: true, name: nm0, reset: true, state: groupState() };
  }
  return groupSetLines(name, [{ mat: key, n: n, unit: unit }]);
}

/** 改写产线（多条）：rows = [{mat, n, unit}]。空数组表示还原原文产线。 */
function groupSetLines(name, rowsIn) {
  const nm = clean(name);
  if (!nm) return { ok: false, msg: '没指定是哪栋建筑' };
  const bs = groupBuildings();
  const b = bs.find(function (x) { return x.name === nm; });
  if (!b) return { ok: false, msg: '集团里没有「' + nm + '」，先招募它' };

  const g = readGroup();
  const src = Array.isArray(rowsIn) ? rowsIn : [];
  const kept = src.filter(function (r0) { return r0 && clean(r0.mat); });
  if (!kept.length) {
    delete g.line[nm];
    writeGroup(g);
    return { ok: true, name: nm, reset: true, state: groupState() };
  }

  const base = groupDef(nm) || learnedDef(g, nm);
  // 数量留空就沿用原文量级（这栋建筑最像的那条产线）
  let baseQty = 0;
  if (base && base.items && base.items.length) {
    baseQty = Math.max.apply(null, base.items.map(function (it) { return Number(it.n) || 0; }));
  }

  const rows = [];
  const seenMat = {};
  for (const r0 of kept) {
    if (GROUP_LINE_MAX > 0 && rows.length >= GROUP_LINE_MAX) break;
    const mat = clean(r0.mat);
    if (mat.length > 24) return { ok: false, msg: '「' + mat.slice(0, 10) + '…」太长了，产物名最多 24 个字' };
    if (isCurrencyMat(mat)) return { ok: false, msg: '「' + mat + '」是货币，它本来就直接进账本，不用改产线' };
    if (seenMat[mat]) continue;
    seenMat[mat] = true;
    const rawNStr = String(r0.n == null ? '' : r0.n).replace(/[,，\s]/g, '');
    let qty = rawNStr === '' ? 0 : Number(rawNStr);
    const wantPending = r0.pending === true || rawNStr === '' || !isFinite(qty) || qty <= 0;
    if (wantPending) {
      qty = 0;
    } else {
      if (qty > 1e12) qty = 1e12;
    }
    const unit = clean(r0.unit);
    const rowObj = { mat: mat, n: qty, unit: unit, price: unitPriceOf(mat) };
    if (qty <= 0) rowObj.pending = true;
    rows.push(rowObj);
  }
  if (!rows.length) return { ok: false, msg: '至少要留一条产线' };

  g.line[nm] = { rows: rows, cur: false };
  writeGroup(g);
  return { ok: true, name: nm, rows: rows, mat: rows[0].mat, n: rows[0].n, unit: rows[0].unit, state: groupState() };
}

/** 按名字匹配已部署的集团建筑：支持精确名、去作品/派系前缀简称，避免普通剧情台词误触发。 */
function _groupStripWrap(s) {
  let out = clean(s);
  const pairs = [['「', '」'], ['『', '』'], ['【', '】'], ['（', '）'], ['(', ')'], ['"', '"'], ['“', '”']];
  let changed = true;
  while (changed && out.length >= 2) {
    changed = false;
    for (const p of pairs) {
      if (out.startsWith(p[0]) && out.endsWith(p[1])) {
        out = clean(out.slice(p[0].length, out.length - p[1].length));
        changed = true;
        break;
      }
    }
  }
  return out;
}

function groupResolveBuilding(rawName) {
  const q = _groupStripWrap(rawName);
  if (!q) return null;
  const bs = groupBuildings();
  if (!bs.length) return null;
  let hit = bs.find(function (b) { return b.name === q; });
  if (hit) return hit;
  // 去前缀匹配（如「凝玉精炼厂」匹配「龙帝禁军·凝玉精炼厂」）
  const stripPrefix = function (s) {
    return String(s || '').replace(/^[^·・/\-—]+[·・/\-—]+/, '').replace(/[「『』」]/g, '').trim();
  };
  const qNorm = q.replace(/[「『』」]/g, '').trim();
  hit = bs.find(function (b) { return stripPrefix(b.name) === qNorm; });
  if (hit) return hit;
  // 唯一后缀/包含匹配（至少 2 个字，避免单字误命中）
  if (qNorm.length >= 2) {
    const cands = bs.filter(function (b) {
      const bn = b.name.replace(/[「『』」]/g, '');
      return bn.indexOf(qNorm) >= 0 || qNorm.indexOf(bn) >= 0;
    });
    if (cands.length === 1) return cands[0];
  }
  return null;
}

/** 为某栋已部署建筑追加一条新产线：保留原有产线；同名产线已存在时直接跳过；数量未填则标为待定产。 */
function groupAddLine(name, mat, n, unit) {
  const b = groupResolveBuilding(name);
  if (!b) return { ok: false, notFound: true, msg: '集团里没有「' + clean(name) + '」，先招募部署它' };
  const nm = b.name;
  const key = _groupStripWrap(mat);
  if (!key) return { ok: false, msg: '要先说新增什么产物' };
  if (key.length > 24) return { ok: false, msg: '「' + key.slice(0, 10) + '…」太长了，产物名最多 24 个字' };
  if (isCurrencyMat(key)) return { ok: false, currency: true, msg: '「' + key + '」是货币，直接进余额，不用挂产线' };

  const g = readGroup();
  const ov = g.line && g.line[nm];
  const rows = [];
  if (ov && Array.isArray(ov.rows) && ov.rows.length) {
    ov.rows.forEach(function (r0) {
      if (!r0 || !clean(r0.mat)) return;
      const rn = Number(r0.n) || 0;
      const item = { mat: clean(r0.mat), n: rn > 0 ? rn : 0, unit: clean(r0.unit) || '', price: Math.max(0, Number(r0.price) || 0) };
      if (r0.pending || !(rn > 0)) item.pending = true;
      rows.push(item);
    });
  } else {
    const base = groupDefOf(g, nm);
    if (base && Array.isArray(base.items)) {
      base.items.forEach(function (it) {
        if (!it || !clean(it.name)) return;
        const rn = Number(it.n) || 0;
        const item = { mat: clean(it.name), n: rn > 0 ? rn : 0, unit: clean(it.unit) || '', price: Math.max(0, Number(it.price) || unitPriceOf(it.name)) };
        if (!(rn > 0)) item.pending = true;
        rows.push(item);
      });
    }
  }

  // 同名产线已存在：直接跳过，不覆盖原有产量
  if (rows.some(function (r) { return r.mat === key; })) {
    return { ok: true, skipped: true, exists: true, name: nm, mat: key, msg: nm + ' 已有「' + key + '」产线，已跳过', state: groupState() };
  }

  const rawNStr = String(n == null ? '' : n).replace(/[,，\s]/g, '');
  const parsedN = rawNStr === '' ? 0 : Number(rawNStr);
  const qty = (isFinite(parsedN) && parsedN > 0) ? Math.min(1e12, Math.round(parsedN * 10000) / 10000) : 0;
  const u = clean(unit).slice(0, 8);
  const newRow = { mat: key, n: qty, unit: u, price: unitPriceOf(key) };
  if (!(qty > 0)) newRow.pending = true;
  rows.push(newRow);

  g.line[nm] = { rows: rows, cur: false };
  writeGroup(g);
  try { syncFab(); } catch (e) { swallow('noisy', '摆放浮窗', e); }
  return {
    ok: true, added: true, pending: !(qty > 0),
    name: nm, mat: key, n: qty, unit: u, row: newRow, rows: rows,
    state: groupState(),
  };
}

/** 物资基准单价：表里写死的优先，货币类固定 1，没登记的走兜底价 */
function groupMatPrice(mat, rec) {
  const k = clean(mat);
  if (isCurrencyMat(k)) return 1;      // 货币类 1 单位 = 1 CR，绝不许落到 50 的兜底价
  // 仓库条目自带单价（产线产的是单位，按单位原价卖）
  if (rec && Number(rec.price) > 0) return Number(rec.price);
  if (Object.prototype.hasOwnProperty.call(GROUP_MAT_PRICE, k)) return Number(GROUP_MAT_PRICE[k]) || 0;
  return GROUP_MAT_PRICE_FALLBACK;
}

/** 物资单价乘以上市公司的景气系数：股价相对发行价的倍数，夹在 0.5~3 之间 */
function groupSellFactor(firm) {
  if (!firm) return 1;
  try {
    const m = readMarket();
    const c = stockFind(m, firm);
    if (!c || !(Number(c.price) > 0)) return 1;
    const f = Number(c.price) / STOCK_IPO_PRICE;
    if (!isFinite(f) || f <= 0) return 1;
    return clamp(Math.round(f * 100) / 100, GROUP_SELL_MIN, GROUP_SELL_MAX);
  } catch (e) { return 1; }
}

/** 直接出售走哪家公司：优先用挂好的分销渠道那家，没有就退到玩家自己的第一家上市公司。
    一家公司都没有时返回空串（此时系数按 1）。 */
function groupSellFirm(g, mat) {
  const ch = (g && g.sale) ? g.sale[mat] : null;
  if (ch && groupFirmOk(ch.firm)) return ch.firm;
  try {
    const m = readMarket();
    const mine = (m.list || []).filter(function (c) { return c && c.mine; });
    if (mine.length) return mine[0].name;
  } catch(e){ swallow('invariant', '读行情存档', e); }
  return '';
}

/** 一条出售渠道能不能用：指定的公司在不在、是不是自己的 */
function groupFirmOk(firm) {
  const nm = clean(firm);
  if (!nm) return false;
  try {
    const m = readMarket();
    const c = stockFind(m, nm);
    return !!(c && c.mine);
  } catch (e) { return false; }
}

/** 设定某样物资的出售渠道。ratio 为 0 或 firm 为空表示取消。 */
function groupSetSale(mat, firm, ratio) {
  const k = clean(mat);
  if (!k) return { ok: false, msg: '要先说是哪样物资' };
  // 货币已经是钱：1 单位 = 1 CR，不经过上市公司折现，也没法「挂渠道卖」
  if (isCurrencyMat(k)) {
    return { ok: false, currency: true, mat: k, msg: '「' + k + '」本身就是货币，按 1:1 进余额，不用也不能挂分销渠道' };
  }
  let ratioVal = ratio;
  let activeOpt = null;
  let clearCap = false;
  let fillOpt = null;
  let capOpt = null;
  if (ratio && typeof ratio === 'object') {
    ratioVal = ratio.ratio;
    if (typeof ratio.active === 'boolean') activeOpt = ratio.active;
    if (ratio.clearCap === true) clearCap = true;
    if (ratio.fillRatio != null && isFinite(Number(ratio.fillRatio))) fillOpt = Number(ratio.fillRatio);
    if (ratio.capQty != null && isFinite(Number(ratio.capQty))) capOpt = Number(ratio.capQty);
  }
  const g = readGroup();
  const f = clean(firm);
  const r = Number(String(ratioVal == null ? '' : ratioVal).replace(/[,，\s%％]/g, '')) || 0;
  if (!f || r <= 0) {
    delete g.sale[k];
    writeGroup(g);
    return { ok: true, mat: k, off: true, state: groupState() };
  }
  if (!groupFirmOk(f)) return { ok: false, msg: '「' + f + '」不是你的上市公司，先去股市上市' };
  // 允许填 60 当 60% 用，也允许填 0.6（语义：最大可供分销阈值/出货上限）
  const rr = r > 1 ? r / 100 : r;
  const prev = g.sale && g.sale[k];
  // 新建渠道默认谈判中/待交货（active: false），修改已有渠道时沿用原状态，显式传 active 时以入参为准
  const isActive = activeOpt !== null ? activeOpt : (prev && prev.firm ? (prev.active !== false) : false);
  const nextCh = { ratio: clamp(rr, 0, 1), firm: f, active: isActive };
  if (!clearCap) {
    const fr = fillOpt !== null ? (fillOpt > 1 ? fillOpt / 100 : fillOpt) : (prev && prev.fillRatio);
    if (fr > 0 && fr < 1) nextCh.fillRatio = clamp(Math.round(fr * 10000) / 10000, 0.0001, 1);
    const cq = capOpt !== null ? capOpt : (prev && prev.capQty);
    if (cq > 0) nextCh.capQty = Math.min(1e12, Math.round(cq * 10000) / 10000);
  }
  g.sale[k] = nextCh;
  writeGroup(g);
  return { ok: true, mat: k, firm: f, ratio: nextCh.ratio, active: isActive, fillRatio: nextCh.fillRatio || 1, capQty: nextCh.capQty || 0, state: groupState() };
}

/* ---------- 直接出售仓库存量 ----------
   和「分销」划清界线：
   - 分销（groupSetSale + groupTurn 里的 sold）：只卖**本回合新产的那部分**，按比例经上市公司走；
   - 出售（这里）：直接从**仓库存量**里卖 n 个单位，立刻回款。
   单价 = 物资基准价 × 景气系数（有上市公司就按它的股价系数，没有就按 1，系数已夹在 0.5~3）。
   失败一律不动库存、不动钱：所有校验都在改 g.store 之前做完。 */
function groupSell(mat, n) {
  const k = clean(mat);
  if (!k) return { ok: false, msg: '要先说是哪样物资' };
  if (isCurrencyMat(k)) {
    return { ok: false, currency: true, msg: '「' + k + '」是货币，按 1:1 进余额，不用出售' };
  }
  const g = readGroup();
  const rec = g.store[k];
  const have = rec ? Math.max(0, Number(rec.n) || 0) : 0;
  if (!rec || !(have > 0)) return { ok: false, msg: '仓库里没有「' + k + '」' };

  // n 不填 / 不合法 / <=0 一律当全卖；填了正数就必须在库存之内
  const raw = String(n == null ? '' : n).replace(/[,，\s]/g, '');
  const want = raw === '' ? NaN : Number(raw);
  let qty;
  if (!isFinite(want) || want <= 0) qty = have;
  else if (want > have) {
    return { ok: false, msg: '仓库里只有 ' + fmtQty(have) + (rec.u || '') + '「' + k + '」，卖不了 ' + fmtQty(want) + (rec.u || '') };
  } else qty = want;
  // 系数：玩家有上市公司就按那家走，一家都没有就按 1（出不出售不看有没有公司）
  const firm = groupSellFirm(g, k);
  const factor = firm ? groupSellFactor(firm) : 1;
  const unitPrice = groupMatPrice(k, rec) * factor;
  if (!isFinite(unitPrice) || !(unitPrice > 0)) {
    return { ok: false, msg: '「' + k + '」算不出单价，卖不了' };
  }
  const gain = Math.round(qty * unitPrice * 100) / 100;
  if (!(gain > 0)) return { ok: false, msg: '这笔卖不出价来，卖不了' };

  // —— 到这里校验全过，才开始动数据 ——
  const left = Math.max(0, have - qty);
  if (left > 0) rec.n = left;
  else delete g.store[k];                       // 卖光就把条目删掉，和清仓一致

  let money = null;
  try { money = Engine.addMoney(gain); } catch (e) { money = null; }
  if (money === null) {
    // 账本写不进去就整笔回滚，不能留下「货没了钱没到」
    if (left > 0) rec.n = have; else g.store[k] = rec;
    return { ok: false, msg: '账本写不进去，这笔出售已撤回' };
  }

  const row = {
    mat: k, n: qty, unit: rec.u || '', unitPrice: Math.round(unitPrice * 100) / 100,
    gain: gain, firm: firm, factor: factor, left: left, direct: true,
  };
  g.log = (g.log || []).concat([{
    ts: Date.now(), round: Math.max(0, Math.floor(Number(g.round) || 0)),
    cash: 0, cashRows: [], added: [], proceeds: 0,
    sold: [], sell: [row], rows: [], capped: [],
    notes: '出售 ' + fmtQty(qty) + (row.unit || '') + '「' + k + '」 +' + fmtAmount(gain) + ' CR',
  }]).slice(-GROUP_LOG_MAX);
  writeGroup(g);
  try { syncFab(); } catch(e){ swallow('noisy', '摆放浮窗', e); }

  return {
    ok: true, mat: k, n: qty, unit: row.unit, unitPrice: row.unitPrice,
    gain: gain, money: money, factor: factor, firm: firm, left: left,
    state: groupState(),
  };
}

/* ---------- 进货：把最新一条回复交给副模型，判出剧情缴获 / 外购的物资 ----------
   只用「读出来 → 玩家勾选 → 才落库」这条链路：模型判错也只是多勾了一个框，仓库不会自己长东西。 */
const GROUP_BUY_MAX = 8;

function groupBuyPrompt() {
  return [
    '你在给一台「集团仓库」做入库判定。读下面那条最新回复，找出这一段剧情里玩家实际拿到手的物资。',
    '只算三类：剧情缴获（打赢、抄了敌方仓库、捡到）、外购或交易到手（买下、换到）、结算明确给出的物资。',
    '不算：只是提到、看到、想买但没成交的；也不算钱——货币直接进余额，不进仓库。',
    '要求：',
    '1) 每项给 mat（物资名，2 到 10 个字，仓库里已有的就直接用同名）、n（正数，按剧情给的量级估）、unit（吨 / 名 / 台 / 具 这类单位）、why（一句话说清从哪来的，20 字内）。',
    '2) 最多 ' + GROUP_BUY_MAX + ' 项。剧情里什么都没拿到就返回空数组。',
    '3) 只输出一个 JSON 对象：{"items":[{"mat":"","n":1,"unit":"","why":""}]}。不要解释，不要代码块。',
  ].join('\n');
}

function groupBuyText(lastText) {
  const lines = [];
  lines.push('【仓库现有的物资与单位（同名就直接沿用）】');
  let g = null;
  try { g = readGroup(); } catch (e) { g = null; }
  const keys = Object.keys((g && g.store) || {}).filter(function (k) {
    const s = g.store[k]; return s && Number(s.n) > 0;
  });
  if (!keys.length) lines.push('（仓库是空的）');
  else keys.slice(0, 40).forEach(function (k) {
    const s = g.store[k];
    lines.push('- ' + k + ' ' + fmtQty(s.n) + (s.u ? ' ' + s.u : ''));
  });
  lines.push('');
  lines.push('【最新一条回复】');
  const extracted = (typeof extractStoryContent === 'function') ? extractStoryContent(lastText, false) : String(lastText || '');
  const body = String(extracted || '').replace(/\s+/g, ' ').trim();
  lines.push(body || '（没有回复）');
  return lines.join('\n');
}

/** 一条候选物资归一：货币、没名字、数量不为正的都丢掉。 */
function groupBuyNorm(src) {
  if (!src || typeof src !== 'object') return null;
  const mat = clean(src.mat || src.name);
  if (!mat) return null;
  if (isCurrencyMat(mat)) return null;
  let n = Number(String(src.n == null ? '' : src.n).replace(/[,，\s]/g, ''));
  if (!isFinite(n) || !(n > 0)) return null;
  n = Math.min(1e9, Math.round(n * 100) / 100);
  return {
    mat: mat.slice(0, 24),
    n: n,
    unit: clean(src.unit).slice(0, 8),
    why: clean(src.why).slice(0, 40),
  };
}

let groupBuyBusy = false;

/** 读最新一条回复，让副模型判出能入仓的物资。只出候选，不动仓库。 */
async function groupBuyScan(opt) {
  if (groupBuyBusy) return { ok: false, msg: '正在读那条回复，稍等' };
  const cfg = aiCfg();
  if (!cfg.enabled) return { ok: false, msg: '副模型还没启用：去「同步」页里打开。' };
  const guard = aiTransportReady(cfg);
  if (guard) return { ok: false, msg: guard };
  const last = stockLastAi();
  const text = String((last && last.text) || '').trim();
  if (!text) return { ok: false, msg: '聊天里还没有可读的回复。' };
  groupBuyBusy = true;
  try {
    const sys = groupBuyPrompt();
    const user = groupBuyText(text);
    let raw = '';
    raw = cfg.transport === 'st'
      ? await aiViaSt(cfg, sys, user, { maxTokens: 1200, cap: false })
      : await aiFetch(cfg, sys, user, { maxTokens: 1200, cap: false });
    let data = null;
    try { data = parseJsonLoose(raw); } catch (e) { data = null; }
    const arr = (data && Array.isArray(data.items)) ? data.items : (Array.isArray(data) ? data : []);
    const items = [];
    const seen = {};
    arr.forEach(function (x) {
      const it = groupBuyNorm(x);
      if (!it) return;
      const hit = seen[it.mat];
      if (hit) { hit.n += it.n; return; }
      if (items.length >= GROUP_BUY_MAX) return;
      seen[it.mat] = it;
      items.push(it);
    });
    if (!items.length) return { ok: false, msg: '副模型说这条回复里没有可入仓的物资。' };
    let g = null;
    try { g = readGroup(); } catch (e) { g = null; }
    items.forEach(function (it) {
      const rec = g && g.store ? g.store[it.mat] : null;
      const unit = it.unit || (rec && rec.u) || '';
      it.unit = unit;
      it.have = rec ? Math.max(0, Number(rec.n) || 0) : 0;
      it.price = groupMatPrice(it.mat, rec || { n: 1, u: unit, cap: 0 });
    });
    return { ok: true, items: items, source: String(last && last.id != null ? last.id : '') };
  } catch (e) {
    return { ok: false, msg: String(e && e.message ? e.message : e) };
  } finally {
    groupBuyBusy = false;
  }
}

/** 玩家勾完之后才真入仓：一次读完、一次写完，记账进生产日志。 */
function groupBuyCommit(list) {
  const arr = Array.isArray(list) ? list : [];
  const g = readGroup();
  const added = [];
  arr.forEach(function (x) {
    const it = groupBuyNorm(x);
    if (!it) return;
    const rec = g.store[it.mat] || { n: 0, u: it.unit || '', cap: 0 };
    rec.n = Math.max(0, (Number(rec.n) || 0) + it.n);
    if (it.unit) rec.u = it.unit;
    const cap = Number(rec.cap) || 0;
    if (cap > 0 && rec.n > cap) rec.n = cap;
    if (!(rec.n > 0)) return;
    g.store[it.mat] = rec;
    added.push({ mat: it.mat, n: it.n, unit: rec.u || it.unit || '' });
  });
  if (!added.length) return { ok: false, msg: '没有勾任何能入仓的物资。' };
  g.log = (g.log || []).concat([{
    ts: Date.now(), round: Math.max(0, Math.floor(Number(g.round) || 0)),
    cash: 0, cashRows: [], added: added, proceeds: 0,
    sold: [], sell: [], rows: [], capped: [],
    notes: '进货 ' + added.map(function (a) { return a.mat + ' +' + fmtQty(a.n) + (a.unit || ''); }).join('、'),
  }]).slice(-GROUP_LOG_MAX);
  writeGroup(g);
  try { syncFab(); } catch(e){ swallow('noisy', '摆放浮窗', e); }
  return { ok: true, added: added, state: groupState() };
}

/** 是不是建筑条目：parseUnit 已经把【单位类型】首段切成 type，建筑就是 type === '建筑' */
function isBuilding(u) {
  return !!u && String(u.type || '') === '建筑';
}

/* ---------- 集团状态（仓库 / 回合 / 流水） ---------- */
function readGroup() {
  const g = { on: true, round: 0, at: 0, store: {}, log: [], first: {}, line: {}, sale: {}, level: {}, learn: {} };
  const raw = getVar('chat', VAR_GROUP);
  if (raw && typeof raw === 'object') {
    g.on = raw.on !== false;
    g.round = Math.max(0, Math.floor(Number(raw.round) || 0));
    g.at = Number(raw.at) || 0;
    if (Array.isArray(raw.log)) g.log = raw.log.slice(-GROUP_LOG_MAX);
    if (raw.first && typeof raw.first === 'object') g.first = raw.first;
    // 产线改写：建筑名 -> {rows:[{mat, n, unit, price}], cur}。一条产线一行，最多 GROUP_LINE_MAX 条。
    // 老存档存的是单条 {mat, n, unit}，读进来时自动升成一行。
    if (raw.line && typeof raw.line === 'object') {
      Object.keys(raw.line).forEach(function (k) {
        const v = raw.line[k];
        if (!v || typeof v !== 'object') return;
        const src = Array.isArray(v.rows) ? v.rows : (clean(v.mat) ? [v] : []);
        const rows = [];
        src.forEach(function (r0) {
          if (!r0 || typeof r0 !== 'object') return;
          if (GROUP_LINE_MAX > 0 && rows.length >= GROUP_LINE_MAX) return;
          const mat = clean(r0.mat);
          if (!mat) return;
          const n = Number(r0.n);
          const rn = isFinite(n) && n > 0 ? n : 0;
          const rowObj = {
            mat: mat,
            n: rn,
            unit: clean(r0.unit) || '',
            price: Math.max(0, Number(r0.price) || 0),
          };
          if (r0.pending || rn <= 0) rowObj.pending = true;
          rows.push(rowObj);
        });
        if (!rows.length) return;
        g.line[k] = { rows: rows, cur: !!v.cur };
      });
    }
    // 出售渠道：物资名 -> {ratio, firm}。ratio 是这回合入库后卖掉的比例
    if (raw.sale && typeof raw.sale === 'object') {
      Object.keys(raw.sale).forEach(function (k) {
        const v = raw.sale[k];
        if (!v || typeof v !== 'object') return;
        const r = clamp(Number(v.ratio) || 0, 0, 1);
        const firm = clean(v.firm);
        if (!firm) return;
        const chObj = { ratio: r, firm: firm, active: v.active === undefined ? true : !!v.active };
        const fr = Number(v.fillRatio);
        if (isFinite(fr) && fr > 0 && fr < 1) chObj.fillRatio = clamp(Math.round(fr * 10000) / 10000, 0.0001, 1);
        const cq = Number(v.capQty);
        if (isFinite(cq) && cq > 0) chObj.capQty = Math.min(1e12, Math.round(cq * 10000) / 10000);
        g.sale[k] = chObj;
      });
    }
    // 建筑等级：建筑名 -> 等级。老存档没有这一项，缺省即 1 级
    if (raw.level && typeof raw.level === 'object') {
      Object.keys(raw.level).forEach(function (k) {
        const lv = Math.floor(Number(raw.level[k]));
        if (!isFinite(lv) || lv <= GROUP_LEVEL_MIN) return;   // 1 级是默认值，不必存
        g.level[k] = clamp(lv, GROUP_LEVEL_MIN, GROUP_LEVEL_MAX);
      });
    }
    // AI 评估的 1 级产能：建筑名 -> {items:[{mat,n,unit}], cur, note, ts}
    if (raw.learn && typeof raw.learn === 'object') {
      Object.keys(raw.learn).forEach(function (k) {
        const v = raw.learn[k];
        if (!v || typeof v !== 'object') return;
        const items = [];
        (Array.isArray(v.items) ? v.items : []).forEach(function (it) {
          if (!it || typeof it !== 'object') return;
          if (items.length >= GROUP_LEARN_ITEMS) return;
          const mat = clean(it.mat || it.name);
          const n = Number(it.n);
          if (!mat || !isFinite(n) || n <= 0) return;
          items.push({ mat: mat, n: Math.min(1e12, n), unit: clean(it.unit) || '' });
        });
        if (!items.length) return;
        g.learn[k] = {
          items: items,
          cur: clamp(Number(v.cur) || 0, 0, 1e12),
          note: String(v.note || '').slice(0, 120),
          ts: Number(v.ts) || 0,
        };
      });
    }
    if (raw.store && typeof raw.store === 'object') {
      Object.keys(raw.store).forEach(function (k) {
        const s = raw.store[k];
        if (!s || typeof s !== 'object') return;
        g.store[k] = {
          n: Math.max(0, Number(s.n) || 0),
          u: String(s.u || ''),
          cap: Math.max(0, Number(s.cap) || 0),
          price: Math.max(0, Number(s.price) || 0),
        };
      });
    }
  }
  return g;
}

function writeGroup(g) {
  const store = {};
  Object.keys(g.store || {}).forEach(function (k) {
    const s = g.store[k];
    if (!s || !(Number(s.n) > 0)) return;      // 归零的物资不留脏键
    store[k] = { n: Number(s.n) || 0, u: String(s.u || ''), cap: Number(s.cap) || 0,
      price: Math.max(0, Number(s.price) || 0) };
  });
  const line = {};
  Object.keys(g.line || {}).forEach(function (k) {
    const v = g.line[k];
    if (!v || !Array.isArray(v.rows) || !v.rows.length) return;
    const rows = [];
    v.rows.forEach(function (r0) {
      if (!r0 || !clean(r0.mat)) return;
      const rn = Number(r0.n) || 0;
      const outRow = {
        mat: clean(r0.mat), n: rn > 0 ? rn : 0,
        unit: String(r0.unit || ''), price: Math.max(0, Number(r0.price) || 0),
      };
      if (r0.pending || !(rn > 0)) outRow.pending = true;
      rows.push(outRow);
    });
    if (!rows.length) return;
    line[k] = { rows: rows, cur: !!v.cur };
  });
  const sale = {};
  Object.keys(g.sale || {}).forEach(function (k) {
    const v = g.sale[k];
    if (!v || !v.firm) return;
    const r = clamp(Number(v.ratio) || 0, 0, 1);
    if (r <= 0) return;                         // 比例归零等于关掉这条渠道
    const outCh = { ratio: r, firm: v.firm, active: v.active !== false };
    const fr = Number(v.fillRatio);
    if (isFinite(fr) && fr > 0 && fr < 1) outCh.fillRatio = clamp(Math.round(fr * 10000) / 10000, 0.0001, 1);
    const cq = Number(v.capQty);
    if (isFinite(cq) && cq > 0) outCh.capQty = Math.min(1e12, Math.round(cq * 10000) / 10000);
    sale[k] = outCh;
  });
  const level = {};
  Object.keys(g.level || {}).forEach(function (k) {
    const lv = Math.floor(Number(g.level[k]));
    if (!isFinite(lv) || lv <= GROUP_LEVEL_MIN) return;   // 1 级不落盘
    level[k] = clamp(lv, GROUP_LEVEL_MIN, GROUP_LEVEL_MAX);
  });
  const learn = {};
  Object.keys(g.learn || {}).forEach(function (k) {
    const v = g.learn[k];
    if (!v || !Array.isArray(v.items) || !v.items.length) return;
    const items = [];
    v.items.forEach(function (it) {
      if (!it || !it.mat || !(Number(it.n) > 0)) return;
      if (items.length >= GROUP_LEARN_ITEMS) return;
      items.push({ mat: it.mat, n: Number(it.n) || 0, unit: String(it.unit || '') });
    });
    if (!items.length) return;
    learn[k] = { items: items, cur: Number(v.cur) || 0, note: String(v.note || ''), ts: Number(v.ts) || 0 };
  });
  setVar('chat', VAR_GROUP, {
    on: g.on !== false,
    round: Math.max(0, Math.floor(Number(g.round) || 0)),
    at: Number(g.at) || 0,
    store: store,
    log: (g.log || []).slice(-GROUP_LOG_MAX),
    first: g.first && typeof g.first === 'object' ? g.first : {},
    line: line,
    sale: sale,
    level: level,
    learn: learn,
  });
}

/** 编制里的建筑，连同它的产能定义一起取出来。世界书变了也照样能出（缺定义就标「无产能数据」）。 */
function groupBuildings() {
  let d = null;
  try { d = Engine.index(); } catch (e) { return []; }
  const L = readLedger();
  const g = readGroup();
  const out = [];
  for (const name of Object.keys(L.roster)) {
    const qty = Number(L.roster[name]) || 0;
    if (qty <= 0) continue;
    const u = unitInIndex(d, name);
    if (!u || !isBuilding(u)) continue;
    const gDef = groupDef(name);
    const def = gDef || learnedDef(g, name);
    const lv = groupLevelOf(g, name);
    out.push({
      name: name, qty: qty, price: u.price, work: u.work, sub: u.sub,
      i: u.i, def: def, hasDef: !!def, learned: !gDef && !!def,
      level: lv,
      // 等级对产能的整体倍率：n 级就是 1 级的 n 倍
      lvMult: lv,
      // 再升一级要多少钱（单价 × 下一级 × 座数），面板直接显示，不用自己算
      upCost: groupLevelCost(u.price, qty, lv, lv + 1),
      upMax: lv >= GROUP_LEVEL_MAX,
    });
  }
  out.sort(function (a, b) { return (b.price * b.qty) - (a.price * a.qty); });
  return out;
}

/** 数字好看一点：进得了亿的写「亿」，进得了万的写「万」，小数最多两位。 */
function fmtQty(n) {
  const v = Math.round((Number(n) || 0) * 100) / 100;
  const neg = v < 0 ? '-' : '';
  const body = Math.abs(v);
  const s = (body % 1 === 0) ? String(body) : body.toFixed(2).replace(/\.?0+$/, '');
  return neg + s;
}

/* ---------- 副模型给的那一段：building ---------- */
/**
 * 解析合并请求里的 building 段。模型可能给的好东西只有三样：
 *   halt   —— 这回合停产的建筑名
 *   mult   —— 产量倍率 {"食物加工厂": 0.5}
 *   produce—— 产能随剧情那几栋的实际产量 [{name, mat, n, unit}]
 * 其余一律丢掉，不做猜测性补全。
 */
function parseGroupPlan(src) {
  const plan = { halt: [], mult: {}, produce: [], learn: [], lineQuota: [], notes: '', date: '' };
  if (src == null) return plan;
  let o = src;
  if (typeof src === 'string') {
    const s = String(src).trim();
    if (!s) return plan;
    try { o = parseJsonLoose(s); } catch (e) { o = null; }
  }
  if (!o || typeof o !== 'object') return plan;

  const arr = Array.isArray(o.halt) ? o.halt : [];
  arr.forEach(function (x) {
    const nm = clean(typeof x === 'string' ? x : (x && (x.name || x.building)));
    if (nm) plan.halt.push(nm);
  });

  if (o.mult && typeof o.mult === 'object' && !Array.isArray(o.mult)) {
    Object.keys(o.mult).forEach(function (k) {
      const v = Number(o.mult[k]);
      if (!isFinite(v) || v < 0) return;
      plan.mult[clean(k)] = Math.min(50, v);   // 上限 50 倍，免得模型随手写个 9999
    });
  }

  const pro = Array.isArray(o.produce) ? o.produce : (Array.isArray(o.items) ? o.items : []);
  pro.forEach(function (x) {
    if (!x || typeof x !== 'object') return;
    const nm = clean(x.name || x.building);
    const mat = clean(x.mat || x.material || x.goods);
    const n = Number(String(x.n == null ? x.count : x.n).replace(/[,，\s]/g, ''));
    if (!nm || !mat || !isFinite(n) || n <= 0) return;
    plan.produce.push({ name: nm, mat: mat, n: n, unit: clean(x.unit || '') });
  });

  const lrn = Array.isArray(o.learn) ? o.learn : [];
  lrn.forEach(function (x) {
    if (!x || typeof x !== 'object') return;
    if (plan.learn.length >= GROUP_LEARN_MAX) return;
    const nm = clean(x.name || x.building);
    if (!nm) return;
    const items = [];
    (Array.isArray(x.items) ? x.items : []).forEach(function (it) {
      if (!it || typeof it !== 'object') return;
      if (items.length >= GROUP_LEARN_ITEMS) return;
      const mat = clean(it.mat || it.material || it.goods || it.name);
      const n = Number(String(it.n == null ? it.count : it.n).replace(/[,，\s]/g, ''));
      if (!mat || !isFinite(n) || n <= 0) return;
      items.push({ mat: mat, n: Math.min(1e12, n), unit: clean(it.unit || '') });
    });
    if (!items.length) return;
    plan.learn.push({
      name: nm,
      items: items,
      cur: clamp(Number(x.cur) || 0, 0, 1e12),
      note: clean(x.note || x.reason || '').slice(0, 120),
    });
  });

  const rawLQ = []
    .concat(Array.isArray(o.lineQuota) ? o.lineQuota : [])
    .concat(Array.isArray(o.line_quota) ? o.line_quota : [])
    .concat(Array.isArray(o.newLineQuota) ? o.newLineQuota : [])
    .concat(Array.isArray(o.addLineQuota) ? o.addLineQuota : []);
  rawLQ.forEach(function (x) {
    if (!x || typeof x !== 'object') return;
    const nm = clean(x.name || x.building);
    const mat = clean(x.mat || x.material || x.goods || x.item);
    const rawN = x.n != null ? x.n : (x.qty != null ? x.qty : x.count);
    const n = Number(String(rawN == null ? '' : rawN).replace(/[,，\s]/g, ''));
    if (!nm || !mat || !isFinite(n) || n <= 0) return;
    plan.lineQuota.push({
      name: nm,
      mat: mat,
      n: Math.min(1e12, Math.round(n * 10000) / 10000),
      unit: clean(x.unit || '').slice(0, 8),
      note: clean(x.note || x.reason || '').slice(0, 80),
    });
  });

  plan.notes = clean(o.notes || o.reason || '');
  plan.date = clean(o.date || '');
  return plan;
}

/* 回复里自带 <集团> 块时直接采信，和 <行情> 一个路子 */
function parseGroupBlock(text) {
  const s = String(text || '');
  const pats = [
    [/<集团>([\s\S]*?)<\/集团>/i, 1],
    [/\[集团\]([\s\S]*?)\[\/集团\]/i, 1],
    [/【集团】([\s\S]*?)【\/集团】/i, 1],
  ];
  for (const p of pats) {
    const m = s.match(p[0]);
    if (!m) continue;
    const plan = parseGroupPlan(m[p[1]]);
    if (plan.halt.length || plan.produce.length || plan.learn.length || (plan.lineQuota && plan.lineQuota.length) || Object.keys(plan.mult).length) {
      plan.fromBlock = true;
      return plan;
    }
  }
  return null;
}

/* ---------- 存量脏数据迁移：仓库里的货币条目 ----------
   老版本允许「资金」「货币」这类名字当物资进仓库（折算价落到兜底 50 CR/单位）。
   这里把它们按 1:1 折进账本余额，并删掉条目与它的分销渠道。
   幂等判据：折完立刻 delete 掉那个键，同一次 writeGroup 就落盘；
   第二次进来这些键已经不存在，moved 为空 → 一分钱都不会再加。 */
function groupFoldCurrencyStore(g) {
  const moved = [];
  Object.keys(g.store || {}).forEach(function (k) {
    if (!isCurrencyMat(k)) return;
    const rec = g.store[k];
    const n = Math.round(Number(rec && rec.n) || 0);
    delete g.store[k];              // ← 幂等的那一刀
    if (n > 0) moved.push({ mat: k, n: n, unit: String((rec && rec.u) || '') });
  });
  Object.keys(g.sale || {}).forEach(function (k) {
    if (!isCurrencyMat(k)) return;  // 货币不能挂分销，脏渠道一并清掉
    delete g.sale[k];
  });
  return moved;
}

/** 迁移 + 入账 + 记流水。返回折进余额的总额（0 表示没有脏数据）。 */
function groupFoldCurrency(g) {
  const moved = groupFoldCurrencyStore(g);
  const money = moved.reduce(function (a, m) { return a + m.n; }, 0);
  if (!moved.length) return 0;
  if (money > 0) {
    try { Engine.addMoney(money); } catch(e){ swallow('user', '结算入账', e); }
  }
  const note = moved.map(function (m) {
    return '仓库里的「' + m.mat + '」' + fmtQty(m.n) + (m.unit || '') + ' 已按 1:1 折入余额';
  }).join('；');
  g.log = (g.log || []).concat([{
    ts: Date.now(), round: Math.max(0, Math.floor(Number(g.round) || 0)),
    cash: money,
    // 迁移不是建筑直产，cashRows 留空：面板退回显示合计，另用 notes 说明来源
    cashRows: [],
    added: [], sold: [], proceeds: 0, rows: [], capped: [],
    migrate: moved, notes: note,
  }]).slice(-GROUP_LOG_MAX);
  return money;
}

/** 把这一轮模型给的「1 级产能评估」写进集团状态。
    只收清单里确实缺产能、且在编制里的建筑：原文已有产能的不许被模型估值覆盖，
    不在编制里的（模型顺手多写的）一律丢。返回这一轮真正补上的条目。 */
function applyGroupLearn(g, list) {
  const out = [];
  if (!Array.isArray(list) || !list.length) return out;
  const bs = groupBuildings();
  list.forEach(function (it) {
    if (out.length >= GROUP_LEARN_MAX) return;
    if (!it || !it.name) return;
    const b = bs.find(function (x) { return x.name === it.name; });
    if (!b) return;
    if (groupDef(it.name)) return;          // 原文写死了产能：不覆盖
    if (!Array.isArray(it.items) || !it.items.length) return;
    const items = it.items.slice(0, GROUP_LEARN_ITEMS).map(function (x) {
      return { mat: x.mat, n: x.n, unit: x.unit || '' };
    });
    g.learn[it.name] = {
      items: items,
      cur: Math.max(0, Number(it.cur) || 0),
      note: it.note || '',
      ts: Date.now(),
    };
    out.push({ name: it.name, items: items.slice(), cur: g.learn[it.name].cur, note: g.learn[it.name].note });
  });
  return out;
}

/** 回填玩家新增但尚未定产（n=0 / pending）的产线日产能（1 级单座口径）；已有正数产能的产线绝不覆盖。 */
function applyGroupLineQuota(g, list) {
  const out = [];
  if (!Array.isArray(list) || !list.length || !g || !g.line) return out;
  list.forEach(function (it) {
    if (!it || !it.mat || !(Number(it.n) > 0)) return;
    let targetName = clean(it.name);
    if (!g.line[targetName]) {
      const resolved = groupResolveBuilding(targetName);
      if (resolved && g.line[resolved.name]) targetName = resolved.name;
    }
    const ov = g.line[targetName];
    if (!ov || !Array.isArray(ov.rows)) return;
    const hit = ov.rows.find(function (r) {
      return r && r.mat === it.mat && (r.pending || !(Number(r.n) > 0));
    });
    if (!hit) return;
    hit.n = Math.min(1e12, Math.round(Number(it.n) * 10000) / 10000);
    if (it.unit && !hit.unit) hit.unit = clean(it.unit).slice(0, 8);
    else if (it.unit) hit.unit = clean(it.unit).slice(0, 8);
    delete hit.pending;
    out.push({ name: targetName, mat: hit.mat, n: hit.n, unit: hit.unit || '', note: it.note || '' });
  });
  return out;
}

/* ---------- 一回合的入库 ----------
   顺序很重要：先按原文把确定产量算出来，再让模型的 produce 覆盖「随剧情」那几栋，
   最后统一夹上限、写仓库、结货币。停产（halt）连原文产量一起停。 */
function groupTurn(opt) {
  const o = opt || {};
  const g = readGroup();
  if (!g.on) return { ok: false, off: true, msg: '集团系统已暂停：每回合不会自动入库' };

  // 模型这回合给的「1 级产能评估」与「待定产新增产线定产」先落盘，当回合即可按新产能开工
  const learnedNow = applyGroupLearn(g, (o.plan && o.plan.learn) || []);
  const quotaNow = applyGroupLineQuota(g, (o.plan && o.plan.lineQuota) || []);
  if (learnedNow.length || quotaNow.length) writeGroup(g);

  // 先把老存档仓库里的货币条目折进余额（幂等：折完就删键，重复调用不会重复加钱）
  const folded = groupFoldCurrency(g);
  if (folded) writeGroup(g);

  const bs = groupBuildings();
  if (!bs.length) return { ok: true, idle: true, round: g.round, msg: '集团里还没有建筑' };

  const plan = (o.plan && typeof o.plan === 'object') ? o.plan : {};
  const haltList = Array.isArray(plan.halt) ? plan.halt : [];
  const prodList = Array.isArray(plan.produce) ? plan.produce : [];
  const multMap = (plan.mult && typeof plan.mult === 'object') ? plan.mult : {};
  const haltAt = {};
  haltList.forEach(function (n) { haltAt[n] = true; });

  const gain = {};          // 物资名 -> 本回合增加量
  const capAt = {};         // 物资名 -> 上限
  const unitAt = {};
  const rows = [];          // 流水：每栋一行
  const cashRows = [];      // 流水：建筑直产货币，按来源建筑分开记（[ {name, n} ]）
  let cash = 0;

  // 货币类收入只进这一条路：1 单位 = 1 CR，记明是哪栋建筑给的。
  const cashIn = function (src, n) {
    if (!(Number(n) > 0)) return;
    cash += Number(n);
    const hit = cashRows.find(function (x) { return x.name === src; });
    if (hit) hit.n += Number(n); else cashRows.push({ name: src, n: Number(n) });
  };

  /* 产物进仓库的唯一闸口。返回 true 表示「这是货币，已经折成 CR 进余额」。
     货币类的名字（资金 / 货币 / CR / 现金 / 通用货币 / 金币……）不管来自原文、
     玩家改的产线还是模型 produce，一律走 cashIn，绝不进 gain/仓库——
     否则它会按 GROUP_MAT_PRICE_FALLBACK 50 CR/单位 折现，等于开印钞机。 */
  const priceAt = {};
  const put = function (mat, n, unit, cap, src, price) {
    if (!mat || !isFinite(n) || n <= 0) return false;
    if (isCurrencyMat(mat)) { cashIn(src || '模型产线', n); return true; }
    gain[mat] = (gain[mat] || 0) + n;
    if (unit && !unitAt[mat]) unitAt[mat] = unit;
    if (cap && (!capAt[mat] || cap < capAt[mat])) capAt[mat] = cap;
    // 产的是单位（克隆仓产弓箭手之类）：记住单位原价，出售/分销按它算
    const p = Number(price) || 0;
    if (p > 0 && !(priceAt[mat] > 0)) priceAt[mat] = p;
    return false;
  };

  // 模型给「随剧情」建筑的产量，先按建筑收好
  const byName = {};
  prodList.forEach(function (p) {
    (byName[p.name] = byName[p.name] || []).push(p);
  });

  for (const b of bs) {
    if (haltAt[b.name]) { rows.push({ name: b.name, halted: true, qty: b.qty, got: [], level: b.level }); continue; }
    const def = groupLineOf(g, b.name);   // 改过产线的建筑，这里已经是新产线
    if (!def) { rows.push({ name: b.name, qty: b.qty, got: [], noDef: true, level: b.level }); continue; }
    if (def.none) { rows.push({ name: b.name, qty: b.qty, got: [], none: true, level: b.level }); continue; }

    const mult = multMap[b.name] == null ? 1 : Number(multMap[b.name]);
    // 建筑等级对产能的整体倍率：n 级就是 1 级的 n 倍
    const lv = Number(b.lvMult) > 0 ? Number(b.lvMult) : 1;
    const got = [];

    // 1) 原文定了数的产量：确定性入库，跟模型无关
    (def.items || []).forEach(function (it) {
      // 上限要先登记：这栋可能只有「随剧情」产量（原文没写数字），
      // 但它的仓容是原文写死的，模型报多少都得照这个上限夹。
      // 仓容跟着等级一起涨，否则升了级也只会更快撞满仓。
      if (it.cap && (!capAt[it.name] || Number(it.cap) < capAt[it.name])) capAt[it.name] = Number(it.cap) * lv;
      if (!(Number(it.n) > 0)) return;
      const n = Number(it.n) * b.qty * mult * lv * GROUP_DAYS_PER_TURN;
      if (put(it.name, n, it.unit, it.cap ? Number(it.cap) * lv : 0, b.name, it.price)) {
        // 原文产线被改成货币类产物：折成 CR 进余额，流水里记来源建筑
        got.push({ mat: it.name, n: n, unit: 'CR', src: '原文', cash: true });
        return;
      }
      got.push({ mat: it.name, n: n, unit: it.unit, src: '原文' });
    });
    if (Number(def.cur) > 0) {
      const c = Number(def.cur) * b.qty * mult * lv * GROUP_DAYS_PER_TURN;
      cashIn(b.name, c);
      got.push({ mat: '货币', n: c, unit: 'CR', src: '原文', cash: true });
    }

    // 2) 随剧情那几栋：只认模型报的数，报了才入
    (byName[b.name] || []).forEach(function (p) {
      const n = p.n * mult * lv * GROUP_DAYS_PER_TURN;
      // 模型报「资金」「货币」这类名字时按 1:1 进余额，不进仓库（否则按兜底价 50 折现）
      if (put(p.mat, n, p.unit, 0, b.name)) {
        got.push({ mat: p.mat, n: n, unit: 'CR', src: '剧情', cash: true });
        return;
      }
      got.push({ mat: p.mat, n: n, unit: p.unit, src: '剧情' });
    });

    // 3) 开了户但模型没报的，记一笔「待判定」，面板上要能看出来为什么仓库不动
    if (def.scale && !got.length) rows.push({ name: b.name, qty: b.qty, got: [], pending: true, level: b.level });
    else if (def.scale) rows.push({ name: b.name, qty: b.qty, got: got, mult: mult, scale: true, level: b.level });
    else rows.push({ name: b.name, qty: b.qty, got: got, mult: mult, level: b.level });
  }

  // 一次性入库奖励（钻油井那份 500）：每栋只给一次
  bs.forEach(function (b) {
    const def = b.def;
    if (!def || !(Number(def.first) > 0)) return;
    if (g.first[b.name]) return;
    g.first[b.name] = 1;
    const lv = Number(b.lvMult) > 0 ? Number(b.lvMult) : 1;
    const once = Number(def.first) * b.qty * lv;
    cashIn(b.name, once);
    rows.push({ name: b.name, got: [{ mat: '货币', n: once, unit: 'CR', src: '一次性', cash: true }], level: b.level });
  });

  // 夹上限：满仓就停收，差额记在流水里
  const added = [];
  const capped = [];
  Object.keys(gain).forEach(function (mat) {
    const cap = capAt[mat] || 0;
    const cur = g.store[mat] ? Number(g.store[mat].n) || 0 : 0;
    let add = gain[mat];
    if (cap > 0 && cur + add > cap) {
      const real = Math.max(0, cap - cur);
      capped.push({ mat: mat, want: add, real: real, cap: cap });
      add = real;
    }
    if (!(add > 0)) return;
    const rec = g.store[mat] || { n: 0, u: unitAt[mat] || '', cap: cap };
    rec.n = (Number(rec.n) || 0) + add;
    if (unitAt[mat]) rec.u = unitAt[mat];
    if (cap > 0) rec.cap = cap;
    // 单价：产线指定了「产某个单位」时按单位原价，出售与分销都认这个价
    if (Number(priceAt[mat]) > 0) rec.price = Number(priceAt[mat]);
    g.store[mat] = rec;
    added.push({ mat: mat, n: add, unit: rec.u || '' });
  });

  // 走上市公司渠道出售：这回合新入库的那部分按比例折成 CR。
  // 只卖「这一回合新产的」，不动仓库里的老存货——那部分是玩家自己的储备。
  const sold = [];
  let proceeds = 0;
  Object.keys(g.sale || {}).forEach(function (mat) {
    const ch = g.sale[mat];
    if (!ch || !(ch.ratio > 0)) return;
    if (ch.active === false) return;            // 谈判中/待签约或手动暂停：不扣库存不打钱
    if (!groupFirmOk(ch.firm)) return;          // 公司没了/不是自己的，这条渠道静默失效
    const hit = added.find(function (a) { return a.mat === mat; });
    if (!hit) return;
    let n = hit.n * ch.ratio;
    if (ch.fillRatio > 0 && ch.fillRatio < 1) n = n * ch.fillRatio;
    if (ch.capQty > 0) n = Math.min(n, ch.capQty * GROUP_DAYS_PER_TURN);
    n = Math.round(n * 10000) / 10000;
    if (!(n > 0)) return;
    const unitPrice = groupMatPrice(mat, g.store[mat]) * groupSellFactor(ch.firm);
    const gain = Math.round(n * unitPrice * 100) / 100;
    if (!(gain > 0)) return;
    // 从仓库里扣掉卖掉的那部分
    const rec = g.store[mat];
    if (rec) {
      rec.n = Math.max(0, (Number(rec.n) || 0) - n);
      if (rec.n <= 0) delete g.store[mat];
    }
    hit.n = Math.max(0, hit.n - n);
    hit.sold = n;
    proceeds += gain;
    sold.push({ mat: mat, n: n, unit: hit.unit || '', firm: ch.firm, gain: gain, ratio: ch.ratio });
  });
  const cashTotal = Math.round((cash + proceeds) * 100) / 100;
  if (cashTotal > 0) {
    // addMoney 在 Engine 闭包里，这里只能走对外的 api。
    // 产能货币与出售回款合并成一笔入账，避免写两次账本留下中间态。
    try { Engine.addMoney(cashTotal); } catch(e){ swallow('user', '结算入账', e); }
  }

  g.round = Math.max(0, Math.floor(Number(g.round) || 0)) + 1;
  g.at = Date.now();
  const cashRound = Math.round(cash * 100) / 100;
  const proceedsRound = Math.round(proceeds * 100) / 100;
  const cashRowsOut = cashRows.filter(function (x) { return x.n > 0; });
  const entry = {
    ts: g.at, round: g.round,
    cash: cashTotal,                       // 合计：老面板/老逻辑读这一格
    cashRows: cashRowsOut,                 // 建筑直产货币（带来源建筑名）
    sold: sold, proceeds: proceedsRound,   // 分销回款（只卖本回合新产的）
    added: added,
    rows: rows.filter(function (r) { return (r.got && r.got.length) || r.halted || r.pending || r.noDef || r.none; }),
    capped: capped, notes: plan.notes || '',
    learned: learnedNow,
  };
  g.log = (g.log || []).concat([entry]).slice(-GROUP_LOG_MAX);
  writeGroup(g);
  let gaiaCe = 0;
  try {
    if (typeof gaiaTurnPulse === 'function') {
      const gp = gaiaTurnPulse(g.round);
      if (gp && gp.ce > 0) gaiaCe = gp.ce;
    }
  } catch (e) { swallow('noisy', '星球回合联动', e); }
  try { syncFab(); } catch(e){ swallow('noisy', '摆放浮窗', e); }

  return {
    ok: true, round: g.round, added: added, sold: sold,
    proceeds: proceedsRound,
    cash: cashTotal,                       // 合计（= cashRows 之和 + proceeds），老调用读这一格
    cashRound: cashRound,                  // 只算建筑直产货币那一半
    cashRows: cashRowsOut,
    folded: folded,
    capped: capped, buildings: bs.length, entry: entry, learned: learnedNow, gaiaCe: gaiaCe,
  };
}

/** 面板要的全量：建筑卡片 + 仓库 + 流水 */
function groupState() {
  const g = readGroup();
  const bs = groupBuildings();
  const rows = bs.map(function (b) {
    const def = groupLineOf(g, b.name);   // 玩家改过产线的，这里拿到的是改过之后的
    const ov = g.line[b.name] || null;
    const lv = Number(b.lvMult) > 0 ? Number(b.lvMult) : 1;
    const items = [];
    let cash = 0;
    let scale = false;
    let none = false;
    if (def) {
      scale = !!def.scale;
      none = !!def.none;
      // 面板显示的就是「当前等级下」的产能，所以这里直接乘上等级倍率
      cash = (Number(def.cur) || 0) * lv;
      (def.items || []).forEach(function (it) {
        const st = g.store[it.name];
        items.push({
          name: it.name, n: (Number(it.n) || 0) * lv, unit: it.unit || '',
          price: Number(it.price) || unitPriceOf(it.name),
          cap: (Number(it.cap) || 0) * lv,
          stored: st ? Number(st.n) || 0 : 0,
          pending: !!(it.pending || !(Number(it.n) > 0)),
        });
      });
    }
    // 这栋建筑的产物里，哪些已经挂到上市公司渠道上卖
    const lineSale = [];
    items.forEach(function (it) {
      const ch = g.sale[it.name];
      if (ch && ch.ratio > 0) {
        lineSale.push({ mat: it.name, firm: ch.firm, ratio: ch.ratio, active: ch.active !== false, fillRatio: ch.fillRatio || 1, capQty: ch.capQty || 0, ok: groupFirmOk(ch.firm) });
      }
    });
    // 面板改产线时预填的「原文产线」：一栋楼原文有几条产物就列几行（已乘过等级，这里用基准值）
    const baseRows = (def && def.items ? def.items : []).filter(function (it) {
      return it && it.name && Number(it.n) > 0;
    }).map(function (it) {
      return {
        mat: it.name, n: Number(it.n) || 0, unit: it.unit || '',
        price: Number(it.price) || unitPriceOf(it.name),
      };
    });
    return {
      name: b.name, qty: b.qty, price: b.price, work: b.work, sub: b.sub,
      i: b.i, hasDef: b.hasDef, learned: !!b.learned, scale: scale, none: none, items: items,
      cash: cash, note: def ? def.note : '', est: !b.hasDef,
      custom: !!(def && def.custom), line: ov,
      lines: (ov && Array.isArray(ov.rows) && ov.rows.length) ? ov.rows : baseRows,
      lineSale: lineSale,
      level: lv, upCost: b.upCost, upMax: b.upMax, upMaxLv: GROUP_LEVEL_MAX,
    };
  });
  const store = Object.keys(g.store).map(function (k) {
    const s = g.store[k];
    const sale = g.sale[k] || null;
    const sellFirm = groupSellFirm(g, k);   // 直接出售按谁家的景气系数
    return {
      name: k, n: Number(s.n) || 0, unit: s.u || '', cap: Number(s.cap) || 0,
      price: groupMatPrice(k, s),
      sale: sale ? { firm: sale.firm, ratio: sale.ratio, active: sale.active !== false, fillRatio: sale.fillRatio || 1, capQty: sale.capQty || 0 } : null,
      firmOk: sale ? groupFirmOk(sale.firm) : false,
      sellFactor: sale ? groupSellFactor(sale.firm) : 1,
      // 「出售」（卖存量）用的那家与系数：没有挂渠道就用玩家第一家上市公司，都没有按 1
      directFirm: sellFirm, directFactor: sellFirm ? groupSellFactor(sellFirm) : 1,
    };
  }).sort(function (a, b) { return b.n - a.n; });

  // 我的上市公司：集团页要列出来，并作为出售渠道的可选项
  let firms = [];
  try {
    const mkt = readMarket();
    firms = mkt.list.filter(function (c) { return c.mine; }).map(function (c) {
      return {
        code: c.code, name: c.name, price: c.price, prev: c.prev,
        cat: c.cat || '', catName: stockCatName(c.cat), biz: c.biz || '',
        owned: !!c.owned, div: Number(c.div) || 0, shares: c.shares || 0,
      };
    });
  } catch (e) { firms = []; }

  // 每回合的确定性产出合计：面板顶部那一行摘要
  let perCash = 0;
  const perItems = [];
  rows.forEach(function (r) {
    if (r.none) return;
    perCash += r.cash * r.qty;   // r.cash / r.items 已经是乘过等级的口径
    r.items.forEach(function (it) {
      if (!(it.n > 0)) return;
      const hit = perItems.find(function (x) { return x.name === it.name; });
      const add = it.n * r.qty;
      if (hit) hit.n += add;
      else perItems.push({ name: it.name, n: add, unit: it.unit });
    });
  });
  perItems.sort(function (a, b) { return b.n - a.n; });

  return {
    on: g.on, round: g.round, at: g.at,
    buildings: rows, store: store, log: (g.log || []).slice().reverse(),
    perCash: Math.round(perCash), perItems: perItems,
    count: bs.length, qty: bs.reduce(function (a, b) { return a + b.qty; }, 0),
    scaleCount: rows.filter(function (r) { return r.scale; }).length,
    firms: firms,
    matPrices: Object.keys(GROUP_MAT_PRICE).map(function (k) {
      return { name: k, price: GROUP_MAT_PRICE[k] };
    }),
    fallbackPrice: GROUP_MAT_PRICE_FALLBACK,
  };
}

function setGroupAuto(on) {
  const g = readGroup();
  g.on = on !== false;
  writeGroup(g);
  return g.on;
}

function groupReset() {
  try { setVar('chat', VAR_GROUP, null); } catch(e){ swallow('invariant', '写入存储', e); }
  return groupState();
}

/* ---------- 提示词 ---------- */
/** 系统提示里的 C 段：定产规矩。和账本、行情共用同一次请求。 */
function groupSystemText() {
  const ov = promptOverride('group');
  if (ov) return ov;
  return groupSystemTextRaw();
}

function groupSystemTextRaw() {
  return [
    '你是《异世界招募书》集团系统的产能结算器。集团里的建筑每回合（1 回合 = 1 日）按产能出货。',
    '',
    '【规矩】',
    '1. 原文已经写死产量的建筑（克隆仓、食物加工厂、合金铸造厂……）默认照旧出货，不要重复上报。',
    '   只有剧情里明写了停工、减产、超产、被占领、断料、检修时，才用 halt 或 mult 表示。',
    '2. 标着「随剧情」的建筑必须由你给数：奴隶处理设施看奴隶人数（每名 30 吨/日）、',
    '   科技银行看当日流水（千分之一）、超级商业复合区看商业规模、居住站行政中心看人口登记、',
    '   凝玉精炼厂看矿车运量。剧情没提到就照上回合的规模给一个合理数，不要写 0。',
    '3. 仓库有上限的物资（凝玉精炼厂 2,400 立方米、瑶台人口上限 1 亿）满了就满仓停收，玩家说了也不算。',
    '   建筑升级后上限同步按等级放大，你按下面清单里写明的数字给就行，不要自己再乘等级。',
    '4. 清单里标的「Lv.N」表示建筑等级。原文写死产量的建筑，其右侧数字已经是乘过等级的最终值，直接照用；',
    '   「随剧情」的建筑，你按 1 级口径报数就行，引擎会照等级放大（3 级就 ×3），不要自己乘。',
    '5. 停产理由、减产原因写进 notes，一句话说清。',
    '6. 清单里标着「产能数据缺失·待评估」的建筑，世界书没写它产什么、产多少。',
    '   你按该条的正文描述，给它一份「1 级、单座、1 回合（1 日）」的产能评估，写进 learn：',
    '   产物给具体名字（「成品钢锭」而不是「物资」），数量取正文量级；正文没数字就按规模合理估，宁保守不浮夸。',
    '   不要乘座数、不要乘等级，引擎会乘。没标的建筑不许写进 learn，已经评估过的也别重复报。',
    '7. learn 一次最多 4 栋；清单里没有待评估建筑就写空数组。',
    '7b. 清单里出现「【待定产的新增产线】」时，说明玩家刚给建筑新增了产线但未写数量：',
    '    请优先采信本回合剧情里明确提到的日产量填入 lineQuota；若剧情没写数字，则按该建筑「1 级、单座、1 日」规模合理评估并填入 lineQuota（不要乘座数和等级，引擎会乘）。没有待定产线就写空数组。',
    '8. 只输出 JSON，不要解释，不要代码块围栏。',
    '',
    '【输出格式】',
    '{"halt": ["食物加工厂"], "mult": {"合金铸造厂": 0.5},',
    ' "produce": [{"name": "奴隶处理设施", "mat": "劳役物资", "n": 9000, "unit": "吨"}],',
    ' "learn": [{"name": "居住站行政中心", "items": [{"mat": "生活物资", "n": 1200, "unit": "吨"}],',
    '            "cur": 0, "note": "按驻留人口与补给标准估"}],',
    ' "lineQuota": [{"name": "民用工业体", "mat": "防弹衣", "n": 5000, "unit": "件", "note": "按剧情或建筑规模估"}],',
    ' "notes": "一句话说明"}',
    '· 都没有就写 {"halt": [], "mult": {}, "produce": [], "learn": [], "lineQuota": [], "notes": ""}。',
  ].join('\n');
}

/** 上下文里的集团段：建筑清单 + 仓库现状。 */
function groupCtxText() {
  const st = groupState();
  if (!st.buildings.length) {
    return '【集团建筑】\n（暂无。玩家还没有招募任何建筑——architectures 见世界书「建筑」类条目）';
  }
  const lines = [];
  st.buildings.forEach(function (b) {
    const bits = [];
    if (b.level > 1) bits.push('Lv.' + b.level + '（产能 ' + b.level + ' 倍）');
    if (b.none) bits.push('无仓库产出');
    if (b.cash > 0) bits.push('货币 ' + fmtQty(b.cash) + ' CR/回合');
    b.items.forEach(function (it) {
      if (it.n > 0) bits.push(it.name + ' ' + fmtQty(it.n) + (it.unit || '') + '/回合');
      else if (it.pending) bits.push(it.name + '（新增产线·待定产）');
      if (it.cap > 0) bits.push('（' + it.name + '上限 ' + fmtQty(it.cap) + (it.unit || '') + '，现存 ' + fmtQty(it.stored) + '）');
    });
    if (b.scale) bits.push('产能随剧情·待你判定');
    if (!b.hasDef) bits.push('世界书里没有这栋的产能记录，按正文估');
    lines.push('- ' + b.name + ' ×' + b.qty + '（' + b.work + (b.sub ? '·' + b.sub : '') + '）：' + (bits.join('｜') || '（无产出数据）'));
  });
  const out = ['【集团建筑】（每回合按下列产能入库，1 回合 = 1 日）'].concat(lines);

  // 产能缺失的建筑：把正文摘一段出来，模型才有依据估「这栋楼一天能出什么」
  const gap = st.buildings.filter(function (b) { return !b.hasDef; });
  if (gap.length) {
    out.push('');
    out.push('【待评估建筑】（世界书没写每回合产什么、产多少；按下面的正文给「1 级单座」产能，写进 learn）');
    gap.slice(0, GROUP_LEARN_MAX).forEach(function (b) {
      let u = null;
      try { u = unitInIndex(Engine.index(), b.name); } catch (e) { u = null; }
      const raw = u && (u.content || u.bg) ? String(u.content || u.bg) : '';
      const txt = raw.replace(/[#*>\s]+/g, ' ').trim().slice(0, 320);
      out.push('- ' + b.name + '（' + b.work + '）：' + (txt || '（正文没取到，按名字与类型估）'));
    });
  }
  const pendingLines = [];
  st.buildings.forEach(function (b) {
    (b.items || []).forEach(function (it) {
      if (it && it.pending && !(it.n > 0)) {
        pendingLines.push({ name: b.name, work: b.work, mat: it.name, unit: it.unit || '' });
      }
    });
  });
  if (pendingLines.length) {
    out.push('');
    out.push('【待定产的新增产线】（优先采信剧情明确提到的日产量填入 lineQuota；剧情未写则按该建筑「1 级单座 1 日」规模合理评估，不要乘座数和等级）');
    pendingLines.forEach(function (pl) {
      out.push('- ' + pl.name + '（' + (pl.work || '') + '）新增产线：' + pl.mat + (pl.unit ? ('（单位：' + pl.unit + '）') : ''));
    });
  }
  if (st.store.length) {
    out.push('');
    out.push('【集团仓库】');
    st.store.slice(0, 24).forEach(function (s) {
      out.push('- ' + s.name + ' ' + fmtQty(s.n) + (s.unit || '') + (s.cap > 0 ? '（上限 ' + fmtQty(s.cap) + '）' : ''));
    });
  }
  if (st.round) out.push('', '（集团已结算 ' + st.round + ' 回合）');
  return out.join('\n');
}
