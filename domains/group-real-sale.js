/* ====================== 仓库向现实世界分销 + 无默认价禁售 + 全局图鉴跨版本迁移 ======================
   1. 取消内置默认单价与 50 CR 兜底价：物资必须由「现实单价（手动或副模型评估）/ 世界书【物资单价】/ 单位原价」
      提供明确单价才可出售或分销；无定价（单价 0）一律禁售，编制摘要亦隐藏单价与估值；
   2. 内置虚拟分销渠道「现实世界分销」（GROUP_REAL_FIRM = '__REAL__'），无需上市公司即可挂接；
   3. 取消延迟首次结算：只要物资已有明确单价（手动、世界书或本回合副模型报出），当回合直接按
      「出货量 × 单价 × 固定换算比例（预设 1:1）」结算入账；无定价则不扣库存也不发 CR；
   4. 同步更新 groupMatPrice 与编制摘要：【集团仓库】的单价与估值跟随已定价单价实时更新，
      【集团收益】标明向现实分销的现实收入与折算 CR 明细；
   5. 顺带将全局自定义图鉴（VAR_UNITS_SAVED）迁移到 global 作用域，换版本不丢。 */

const GROUP_REAL_FIRM = '__REAL__';
const GROUP_REAL_LABEL = '现实世界分销';
const GROUP_REAL_RATE_DEFAULT = 1;
let _realSaleBypass = false;

function isRealFirm(firm) {
  const f = clean(firm);
  return f === GROUP_REAL_FIRM || f === GROUP_REAL_LABEL || f === '现实分销' || f === '现实世界';
}

function groupSaleFirmLabel(firm) {
  return isRealFirm(firm) ? GROUP_REAL_LABEL : clean(firm);
}

function groupNormRealRate(v) {
  const n = Number(String(v == null ? '' : v).replace(/[,，\s]/g, ''));
  if (!isFinite(n) || n <= 0) return GROUP_REAL_RATE_DEFAULT;
  return clamp(Math.round(n * 10000) / 10000, 0.0001, 1e9);
}

function groupNormRealPriceMap(rawMap) {
  const out = {};
  if (!rawMap || typeof rawMap !== 'object') return out;
  Object.keys(rawMap).forEach(function (k) {
    const mat = clean(k);
    const v = rawMap[k];
    if (!mat || !v || typeof v !== 'object') return;
    const up = Number(v.unitPrice);
    if (!isFinite(up) || up <= 0) return;
    out[mat] = {
      unitPrice: Math.round(up * 10000) / 10000,
      currency: clean(v.currency || '现实货币').slice(0, 16) || '现实货币',
      note: clean(v.note || '').slice(0, 60),
      ts: Number(v.ts) || 0,
    };
  });
  return out;
}

function groupSetRealRate(rate) {
  const n = Number(String(rate == null ? '' : rate).replace(/[,，\s]/g, ''));
  if (!isFinite(n) || n <= 0) return { ok: false, msg: '汇率必须大于 0' };
  const g = readGroup();
  g.realRate = groupNormRealRate(n);
  writeGroup(g);
  return { ok: true, realRate: g.realRate, state: groupState() };
}

/* ---------- 1. 包装 readGroup / writeGroup：持久化 realRate / realPrice ---------- */
const _rsOrigReadGroup = readGroup;
readGroup = function () {
  const g = _rsOrigReadGroup();
  const raw = getVar('chat', VAR_GROUP);
  g.realRate = (raw && typeof raw === 'object' && raw.realRate != null)
    ? groupNormRealRate(raw.realRate)
    : GROUP_REAL_RATE_DEFAULT;
  g.realPrice = (raw && typeof raw === 'object')
    ? groupNormRealPriceMap(raw.realPrice)
    : {};
  return g;
};

const _rsOrigWriteGroup = writeGroup;
writeGroup = function (g) {
  const rate = groupNormRealRate(g && g.realRate);
  const priceMap = groupNormRealPriceMap(g && g.realPrice);
  _rsOrigWriteGroup(g);
  const raw = getVar('chat', VAR_GROUP);
  if (raw && typeof raw === 'object') {
    raw.realRate = rate;
    raw.realPrice = priceMap;
    delete raw.realPending;
    setVar('chat', VAR_GROUP, raw);
  }
};

/* ---------- 1b. 重写 groupMatPrice：彻底移除默认单价与 50 兜底，仅认明确来源 ---------- */
groupMatPrice = function (mat, rec) {
  const k = clean(mat);
  if (!k) return 0;
  if (isCurrencyMat(k)) return 1;
  // 1. 玩家手动设定或副模型评估的现实单价（折算 CR）
  try {
    const g = readGroup();
    const rp = g && g.realPrice && g.realPrice[k];
    if (rp && rp.unitPrice > 0) {
      const rate = groupNormRealRate(g.realRate);
      const crPrice = Math.round(rp.unitPrice * rate * 100) / 100;
      if (isFinite(crPrice) && crPrice > 0) return crPrice;
    }
  } catch (e) { swallow('invariant', '读现实单价', e); }
  // 2. 世界书明确标注的物资单价（【物资单价】或【核心产能】行内单价）
  try {
    if (typeof groupWbMatPrice === 'function') {
      const wbp = groupWbMatPrice(k);
      if (isFinite(wbp) && wbp > 0) return wbp;
    }
  } catch (e) { swallow('invariant', '读世界书物资单价', e); }
  // 3. 仓库条目自带单价（产线产出某可招募单位原价或世界书行内单价）
  if (rec && Number(rec.price) > 0) return Number(rec.price);
  // 4. 无明确来源一律返回 0（未定价，禁售）
  return 0;
};

/* ---------- 1c. 包装 groupSell：未定价时给出清晰原因 ---------- */
const _rsOrigGroupSell = groupSell;
groupSell = function (mat, n) {
  const k = clean(mat);
  if (k && !isCurrencyMat(k)) {
    const g = readGroup();
    const rec = g && g.store && g.store[k];
    if (rec && Number(rec.n) > 0 && !(groupMatPrice(k, rec) > 0)) {
      return { ok: false, msg: '「' + k + '」未定价，不可出售（请在世界书写明单价、手动设定单价或接入副模型定价）' };
    }
  }
  return _rsOrigGroupSell(mat, n);
};

/* ---------- 2. 包装渠道校验与设定：允许 __REAL__、汇率、手动改单价与重评 ---------- */
const _rsOrigGroupFirmOk = groupFirmOk;
groupFirmOk = function (firm) {
  if (isRealFirm(firm)) return !_realSaleBypass;
  return _rsOrigGroupFirmOk(firm);
};

const _rsOrigGroupSellFactor = groupSellFactor;
groupSellFactor = function (firm) {
  if (isRealFirm(firm)) return 1;
  return _rsOrigGroupSellFactor(firm);
};

const _rsOrigGroupSellFirm = groupSellFirm;
groupSellFirm = function (g, mat) {
  const ch = (g && g.sale) ? g.sale[mat] : null;
  if (ch && isRealFirm(ch.firm)) {
    try {
      const m = readMarket();
      const mine = (m.list || []).filter(function (c) { return c && c.mine; });
      if (mine.length) return mine[0].name;
    } catch (e) { swallow('invariant', '读行情存档', e); }
    return '';
  }
  return _rsOrigGroupSellFirm(g, mat);
};

const _rsOrigGroupSetSale = groupSetSale;
groupSetSale = function (mat, firm, ratio, realRate) {
  let ratioVal = ratio;
  let rateVal = realRate;
  let clearPrice = false;
  let manualPrice = null;
  let manualCur = '';
  if (ratio && typeof ratio === 'object') {
    ratioVal = ratio.ratio;
    if (rateVal == null && ratio.realRate != null) rateVal = ratio.realRate;
    clearPrice = ratio.clearPrice === true;
    if (ratio.unitPrice != null && String(ratio.unitPrice).trim() !== '') {
      manualPrice = Number(String(ratio.unitPrice).replace(/[,，\s]/g, ''));
    }
    if (ratio.currency != null) manualCur = clean(ratio.currency).slice(0, 16);
  }
  const f = clean(firm);
  const k = clean(mat);
  if (isRealFirm(f)) {
    if (!k) return { ok: false, msg: '要先说是哪样物资' };
    if (isCurrencyMat(k)) {
      return { ok: false, currency: true, mat: k, msg: '「' + k + '」本身就是货币，按 1:1 进余额，不用也不能挂分销渠道' };
    }
    const r = Number(String(ratioVal == null ? '' : ratioVal).replace(/[,，\s%％]/g, '')) || 0;
    const g = readGroup();
    if (clearPrice && g.realPrice && g.realPrice[k]) delete g.realPrice[k];
    if (r <= 0) {
      delete g.sale[k];
      writeGroup(g);
      return { ok: true, mat: k, off: true, state: groupState() };
    }
    if (rateVal != null && String(rateVal).trim() !== '') {
      const rn = Number(String(rateVal).replace(/[,，\s]/g, ''));
      if (!isFinite(rn) || rn <= 0) return { ok: false, msg: '现实换算汇率必须大于 0' };
      g.realRate = groupNormRealRate(rn);
    }
    if (!clearPrice && manualPrice != null) {
      if (!isFinite(manualPrice) || manualPrice <= 0) return { ok: false, msg: '现实单价必须大于 0' };
      const prev = (g.realPrice && g.realPrice[k]) || null;
      g.realPrice[k] = {
        unitPrice: Math.round(manualPrice * 10000) / 10000,
        currency: manualCur || (prev && prev.currency) || '人民币',
        note: '手动设定',
        ts: Date.now(),
      };
    }
    const rr = r > 1 ? r / 100 : r;
    g.sale[k] = { ratio: clamp(rr, 0, 1), firm: GROUP_REAL_FIRM };
    writeGroup(g);
    return {
      ok: true, mat: k, firm: GROUP_REAL_FIRM, firmLabel: GROUP_REAL_LABEL,
      real: true, realRate: g.realRate,
      realPrice: g.realPrice[k] || null,
      ratio: g.sale[k].ratio, state: groupState(),
    };
  }
  return _rsOrigGroupSetSale(mat, firm, ratioVal);
};

/* ---------- 3. 包装 groupState：补充 real / firmLabel / realRate / realPrice ---------- */
const _rsOrigGroupState = groupState;
groupState = function () {
  const st = _rsOrigGroupState();
  const g = readGroup();
  st.realRate = groupNormRealRate(g.realRate);
  st.realFirmId = GROUP_REAL_FIRM;
  st.realFirmLabel = GROUP_REAL_LABEL;
  st.realPrice = g.realPrice || {};
  (st.buildings || []).forEach(function (b) {
    (b.lineSale || []).forEach(function (s) {
      s.real = isRealFirm(s.firm);
      s.firmLabel = groupSaleFirmLabel(s.firm);
      if (s.real) s.realPrice = (g.realPrice && g.realPrice[s.mat]) || null;
    });
  });
  (st.store || []).forEach(function (s) {
    if (s.sale) {
      s.sale.real = isRealFirm(s.sale.firm);
      s.sale.firmLabel = groupSaleFirmLabel(s.sale.firm);
      if (s.sale.real) s.sale.realPrice = (g.realPrice && g.realPrice[s.name]) || null;
    }
  });
  return st;
};

/* ---------- 4. 包装 parseGroupPlan / parseGroupBlock：解析 realSale（含单价 unitPrice） ---------- */
const _rsOrigParseGroupPlan = parseGroupPlan;
parseGroupPlan = function (src) {
  const plan = _rsOrigParseGroupPlan(src);
  plan.realSale = [];
  if (src == null) return plan;
  let o = src;
  if (typeof src === 'string') {
    const s = String(src).trim();
    if (!s) return plan;
    try { o = parseJsonLoose(s); } catch (e) { o = null; }
  }
  if (!o || typeof o !== 'object') return plan;
  const rawRS = []
    .concat(Array.isArray(o.realSale) ? o.realSale : [])
    .concat(Array.isArray(o.real_sale) ? o.real_sale : [])
    .concat(Array.isArray(o.realitySale) ? o.realitySale : [])
    .concat(Array.isArray(o.realPrice) ? o.realPrice : [])
    .concat(Array.isArray(o.real_price) ? o.real_price : []);
  rawRS.forEach(function (x) {
    if (!x || typeof x !== 'object') return;
    const mat = clean(x.mat || x.name || x.material || x.goods);
    if (!mat) return;
    const rawUP = x.unitPrice != null ? x.unitPrice
      : (x.unit_price != null ? x.unit_price : (x.price != null ? x.price : null));
    const up = rawUP == null ? NaN : Number(String(rawUP).replace(/[,，\s]/g, ''));
    const rawG = x.realGain != null ? x.realGain
      : (x.gain != null ? x.gain : (x.revenue != null ? x.revenue : (x.income != null ? x.income : null)));
    const rg = rawG == null ? NaN : Number(String(rawG).replace(/[,，\s]/g, ''));
    const hasUP = isFinite(up) && up >= 0;
    const hasRG = isFinite(rg) && rg >= 0;
    if (!hasUP && !hasRG) return;
    plan.realSale.push({
      mat: mat,
      unitPrice: hasUP ? Math.min(1e12, Math.round(up * 10000) / 10000) : null,
      realGain: hasRG ? Math.min(1e15, rg) : null,
      currency: clean(x.currency || x.cur || x.unit || '现实货币').slice(0, 16) || '现实货币',
      note: clean(x.note || x.reason || '').slice(0, 60),
    });
  });
  return plan;
};

const _rsOrigParseGroupBlock = parseGroupBlock;
parseGroupBlock = function (text) {
  const hit = _rsOrigParseGroupBlock(text);
  if (hit) return hit;
  const s = String(text || '');
  const pats = [
    /<集团>([\s\S]*?)<\/集团>/i,
    /\[集团\]([\s\S]*?)\[\/集团\]/i,
    /【集团】([\s\S]*?)【\/集团】/i,
  ];
  for (let i = 0; i < pats.length; i++) {
    const m = s.match(pats[i]);
    if (!m) continue;
    const plan = parseGroupPlan(m[1]);
    if (plan.realSale && plan.realSale.length) {
      plan.fromBlock = true;
      return plan;
    }
  }
  return null;
};

/* ---------- 5. 包装副模型提示词与上下文（第一优先采用剧情谈妥价；无定价禁售） ---------- */
const _rsOrigGroupSystemTextRaw = groupSystemTextRaw;
groupSystemTextRaw = function () {
  return _rsOrigGroupSystemTextRaw() + '\n' + [
    '',
    '【补充规矩：向现实分销单价评估 realSale】',
    '11. realSale（数组，默认 []）：当上下文出现「【向现实分销清单】」时：',
    '    · 第一优先：严格采用本轮剧情或前情对话中已经谈妥、写明的现实成交价/结算价/协议价（自动将中文大写数字如「一千零八十元一吨」转为 1080，并匹配简称如「高密度铁矿砂」对应清单中的「高密度黑水铁矿砂」）。',
    '    · 标着「待评估现实单价」的物资，必须报出「每 1 仓库单位的现实售价 unitPrice」：',
    '      {"mat": "清单中的准确物资名", "unitPrice": 现实单价数字, "currency": "现实货币名(如 人民币/美元/现实货币)", "note": "15字内依据"}。',
    '      只有剧情和前情完全没提价格时，才按现实市场行情与稀缺度自行估算；报出单价后当回合即按单价直接结算入账。',
    '    · 即使物资标着「已定价」，只要本轮剧情里新谈妥、签协议或明确改价，就必须在 realSale 中输出新 unitPrice 覆盖旧价；若本回合滞销卖不出去可写 {"mat": "物资名", "realGain": 0}；无待评估项且无改价就写 []。',
  ].join('\n');
};

const _rsOrigGroupCtxText = groupCtxText;
groupCtxText = function () {
  let txt = _rsOrigGroupCtxText();
  const g = readGroup();
  const st = groupState();
  const realRows = [];
  Object.keys(g.sale || {}).forEach(function (mat) {
    const ch = g.sale[mat];
    if (!ch || !(ch.ratio > 0) || !isRealFirm(ch.firm)) return;
    const per = (st.perItems || []).find(function (x) { return x.name === mat; });
    const stItem = (st.store || []).find(function (x) { return x.name === mat; });
    const unit = (per && per.unit) || (stItem && stItem.unit) || '单位';
    const dailyOut = per ? per.n * ch.ratio : 0;
    const pct = Math.round(ch.ratio * 100);
    const saved = g.realPrice && g.realPrice[mat];
    const wbPrice = (typeof groupWbMatPrice === 'function') ? groupWbMatPrice(mat) : 0;
    let statusStr;
    if (saved) {
      statusStr = '已定价 ' + fmtMoney(saved.unitPrice) + ' ' + saved.currency + '/' + unit
        + '（剧情未改价无需重复上报；若剧情谈妥新价请报新 unitPrice 覆盖）';
    } else if (wbPrice > 0) {
      statusStr = '世界书单价 ' + fmtMoney(wbPrice) + ' CR/' + unit
        + '（剧情未另谈价时可直接按此价结算；若剧情谈妥现实价请报 unitPrice 覆盖）';
    } else {
      statusStr = '【待评估现实单价】优先采用剧情谈妥价，无剧情价再按 1 ' + unit + ' 估算 unitPrice（无定价前不予出售）';
    }
    realRows.push('- ' + mat + '：分销比例 ' + pct + '%'
      + (dailyOut > 0 ? ('（日均出货约 ' + fmtQty(dailyOut) + unit + '）') : '')
      + '｜' + statusStr);
  });
  if (realRows.length) {
    txt += '\n\n【向现实分销清单（剧情谈妥价绝对优先；无定价禁售）】\n'
      + '（固定换算比例：1 现实货币 = ' + st.realRate + ' CR；mat 请务必写清单里的完整物资名）\n'
      + realRows.join('\n');
  }
  return txt;
};

/* ---------- 6. 包装 groupTurn：无延迟直接结算；未定价禁售（不扣库存不发 CR） ---------- */
const _rsOrigGroupTurn = groupTurn;
groupTurn = function (opt) {
  let res;
  _realSaleBypass = true;
  try {
    res = _rsOrigGroupTurn(opt);
  } finally {
    _realSaleBypass = false;
  }
  if (!res || !res.ok || res.idle) return res;

  const g = readGroup();
  const realRate = groupNormRealRate(g.realRate);
  const plan = (opt && opt.plan && typeof opt.plan === 'object') ? opt.plan : {};
  const realPlanMap = {};
  let stateDirty = false;
  (Array.isArray(plan.realSale) ? plan.realSale : []).forEach(function (rs) {
    if (!rs || !rs.mat) return;
    realPlanMap[rs.mat] = rs;
    const ch = g.sale && g.sale[rs.mat];
    if (ch && isRealFirm(ch.firm) && rs.unitPrice != null && rs.unitPrice > 0) {
      g.realPrice[rs.mat] = {
        unitPrice: rs.unitPrice,
        currency: rs.currency || '现实货币',
        note: rs.note || '',
        ts: Date.now(),
      };
      stateDirty = true;
    }
  });

  if (res.days === 0) {
    if (stateDirty) writeGroup(g);
    return res;
  }
  const added = Array.isArray(res.added) ? res.added : [];

  const extraSold = [];
  let extraProceeds = 0;

  Object.keys(g.sale || {}).forEach(function (mat) {
    const ch = g.sale[mat];
    if (!ch || !(ch.ratio > 0) || !isRealFirm(ch.firm)) return;

    const hit = added.find(function (a) { return a.mat === mat; }) || null;
    const curNewOut = (hit && hit.n > 0) ? (hit.n * ch.ratio) : 0;
    if (!(curNewOut > 0)) return;

    const rs = realPlanMap[mat] || null;
    if (rs && rs.realGain === 0 && !(rs.unitPrice > 0)) {
      // 副模型明示本回合滞销/封锁卖不出去：不扣库存
      return;
    }

    const rec = g.store[mat];
    const have = rec ? Math.max(0, Number(rec.n) || 0) : 0;
    const sellQty = Math.min(curNewOut, have);
    if (!(sellQty > 0)) return;

    // 如果副模型只报了 realGain 没报 unitPrice，反推单价并落盘
    if (!(g.realPrice[mat] && g.realPrice[mat].unitPrice > 0) && rs && rs.realGain > 0) {
      g.realPrice[mat] = {
        unitPrice: Math.round((rs.realGain / sellQty) * 10000) / 10000,
        currency: rs.currency || '现实货币',
        note: rs.note || '副模型结算定价',
        ts: Date.now(),
      };
      stateDirty = true;
    }

    const saved = g.realPrice[mat];
    let unitPriceReal = 0;
    let realCurrency = '现实货币';
    let realNote = '';
    let settledBy = 'assessed';
    let realGain = 0;
    let gain = 0;

    if (saved && saved.unitPrice > 0) {
      unitPriceReal = saved.unitPrice;
      realCurrency = saved.currency || '现实货币';
      realNote = saved.note || '按已确认现实单价结算';
      settledBy = (rs && rs.unitPrice > 0) ? 'ai-updated' : 'assessed';
      realGain = Math.round(sellQty * unitPriceReal * 100) / 100;
      if (rs && rs.realGain != null && rs.realGain > 0 && !(rs.unitPrice > 0)) {
        realGain = Math.round(Number(rs.realGain) * 100) / 100;
        unitPriceReal = Math.round((realGain / sellQty) * 10000) / 10000;
        realCurrency = rs.currency || realCurrency;
        realNote = rs.note || '副模型结算';
        settledBy = 'ai';
      }
      gain = Math.round(realGain * realRate * 100) / 100;
    } else {
      // 无现实单价时，检查世界书单价或单位原价；仍为 0 则严格禁售
      const crPrice = groupMatPrice(mat, rec);
      if (!(crPrice > 0)) return;
      unitPriceReal = crPrice;
      realCurrency = 'CR';
      realNote = '世界书/条目单价';
      settledBy = 'wb';
      gain = Math.round(sellQty * crPrice * 100) / 100;
      realGain = gain;
    }

    if (!(gain > 0)) return;

    if (rec) {
      rec.n = Math.max(0, have - sellQty);
      if (rec.n <= 0) delete g.store[mat];
    }
    if (hit) {
      hit.n = Math.max(0, hit.n - sellQty);
      hit.sold = (Number(hit.sold) || 0) + sellQty;
    }
    extraProceeds += gain;
    extraSold.push({
      mat: mat,
      n: sellQty,
      unit: (hit && hit.unit) || (rec && rec.u) || '',
      firm: GROUP_REAL_LABEL,
      real: true,
      unitPriceReal: unitPriceReal,
      realGain: realGain,
      realCurrency: realCurrency,
      realRate: realRate,
      realNote: realNote,
      settledBy: settledBy,
      gain: gain,
      ratio: ch.ratio,
    });
  });

  if (extraSold.length || stateDirty) {
    if (extraSold.length) {
      extraProceeds = Math.round(extraProceeds * 100) / 100;
      if (extraProceeds > 0) {
        try { Engine.addMoney(extraProceeds); } catch (e) { swallow('user', '现实分销入账', e); }
      }
      res.sold = (Array.isArray(res.sold) ? res.sold : []).concat(extraSold);
      res.proceeds = Math.round(((Number(res.proceeds) || 0) + extraProceeds) * 100) / 100;
      res.cash = Math.round(((Number(res.cash) || 0) + extraProceeds) * 100) / 100;
      if (g.log && g.log.length) {
        const lastEntry = g.log[g.log.length - 1];
        lastEntry.sold = (Array.isArray(lastEntry.sold) ? lastEntry.sold : []).concat(extraSold);
        lastEntry.proceeds = Math.round(((Number(lastEntry.proceeds) || 0) + extraProceeds) * 100) / 100;
        lastEntry.cash = Math.round(((Number(lastEntry.cash) || 0) + extraProceeds) * 100) / 100;
      }
    }
    writeGroup(g);
    try { syncFab(); } catch (e) { swallow('noisy', '摆放浮窗', e); }
  }
  return res;
};

/* ---------- 7. 包装编制摘要：briefIncomePart & briefStorePart ---------- */
if (typeof briefIncomePart === 'function') {
  briefIncomePart = function () {
    let div = 0;
    let sold = 0;
    const soldList = [];
    let hasMarket = false;
    let hasGroup = false;
    try {
      const m = readMarket();
      hasMarket = (Number(m.round) || 0) > 0;
      (m.list || []).forEach(function (c) {
        if (c.owned) div += Number(c.div) || 0;
      });
      if (!(div > 0) && hasMarket) {
        (m.log || []).forEach(function (x) {
          if ((Number(x.round) || 0) !== (Number(m.round) || 0)) return;
          const hit = /分红到账\s*([\d,]+(?:\.\d+)?)/.exec(String(x.note || ''));
          if (hit) div += Number(String(hit[1]).replace(/,/g, '')) || 0;
        });
      }
    } catch (e) { swallow('invariant', '读行情存档', e); }
    try {
      const g = readGroup();
      const logs = g.log || [];
      hasGroup = logs.length > 0;
      let last = null;
      for (let i = logs.length - 1; i >= 0; i -= 1) {
        const e = logs[i];
        if (!e) continue;
        const isTakeOnly = (e.days === 0 || String(e.notes || '').indexOf('指令提取：') === 0)
          && !(Number(e.proceeds) > 0) && !(Array.isArray(e.sold) && e.sold.length)
          && !(Array.isArray(e.added) && e.added.length);
        if (!isTakeOnly) { last = e; break; }
      }
      if (last) {
        sold = Number(last.proceeds) || 0;
        (last.sold || []).forEach(function (x) {
          const qtyStr = fmtQty(x.n) + (x.unit || '');
          if (x.real || isRealFirm(x.firm)) {
            const rCur = x.realCurrency || '现实货币';
            const rPart = (x.realGain != null && rCur !== 'CR') ? ('现实收入 ' + fmtMoney(x.realGain) + ' ' + rCur + ' → ') : '';
            soldList.push(x.mat + ' ' + qtyStr + '［向现实分销：' + rPart + fmtMoney(x.gain) + ' CR］');
          } else {
            const via = x.firm ? ('经' + x.firm + '：') : '';
            soldList.push(x.mat + ' ' + qtyStr + '（' + via + fmtMoney(x.gain) + ' CR）');
          }
        });
      }
    } catch (e) { swallow('invariant', '读业务存档', e); }
    if (!hasMarket && !hasGroup) return [];
    div = Math.round(div * 100) / 100;
    sold = Math.round(sold * 100) / 100;
    const out = ['【集团收益】'];
    out.push('- 分红 ' + fmtMoney(div) + ' CR');
    let line = '- 分销所得 ' + fmtMoney(sold) + ' CR';
    if (soldList.length) {
      line += '（' + soldList.slice(0, 6).join('、') + (soldList.length > 6 ? ' 等' : '') + '）';
    }
    out.push(line);
    return out;
  };
}

if (typeof briefStorePart === 'function') {
  briefStorePart = function () {
    let g = null;
    try { g = readGroup(); } catch (e) { return []; }
    const realRate = groupNormRealRate(g && g.realRate);
    const saleTagOf = function (mat, unit, price) {
      const ch = (g && g.sale && g.sale[mat]) || null;
      if (!ch || !(ch.ratio > 0)) return '';
      if (!groupFirmOk(ch.firm)) return '';
      const pct = Math.round(ch.ratio * 100);
      if (isRealFirm(ch.firm)) {
        const rp = g.realPrice && g.realPrice[mat];
        const u = unit || '单位';
        const priceInfo = rp
          ? (fmtMoney(rp.unitPrice) + ' ' + rp.currency + '/' + u + '，1:' + realRate + ' CR')
          : (price > 0
              ? (fmtMoney(price) + ' CR/' + u)
              : ('未定价·禁售，1:' + realRate + ' CR'));
        return '分销：向现实 ' + pct + '%（' + priceInfo + '）';
      }
      return '分销：' + ch.firm + ' ' + pct + '%' + (price > 0 ? '' : '（未定价·禁售）');
    };
    const keys = Object.keys((g && g.store) || {});
    const rows = [];
    const stocked = {};
    let total = 0;
    let pricedCount = 0;
    let unpricedCount = 0;
    keys.forEach(function (k) {
      const s = g.store[k];
      const n = Number(s && s.n) || 0;
      if (!(n > 0)) return;
      stocked[k] = true;
      const price = groupMatPrice(k, s);
      const hasPrice = isFinite(price) && price > 0;
      const unit = (s && s.u) || '';
      if (hasPrice) {
        pricedCount += 1;
        total += n * price;
      } else {
        unpricedCount += 1;
      }
      rows.push({
        name: k, n: n, unit: unit, price: hasPrice ? price : 0, value: hasPrice ? (n * price) : 0,
        unpriced: !hasPrice,
        saleTag: saleTagOf(k, unit, hasPrice ? price : 0),
      });
    });
    const lineUnitMap = {};
    try {
      (groupBuildings() || []).forEach(function (b) {
        const def = groupLineOf(g, b.name);
        if (!def || def.none) return;
        (def.items || []).forEach(function (it) {
          if (it && it.name && it.unit && !lineUnitMap[it.name]) lineUnitMap[it.name] = String(it.unit);
        });
      });
    } catch (e) {}
    const zeroSales = [];
    Object.keys((g && g.sale) || {}).forEach(function (k) {
      if (stocked[k]) return;
      const p = groupMatPrice(k, null);
      const u = lineUnitMap[k] || '';
      const tag = saleTagOf(k, u, p);
      if (tag) zeroSales.push(k + '（' + tag.replace(/^分销：/, '') + '）');
    });
    if (!rows.length && !zeroSales.length) return [];
    rows.sort(function (a, b) { return (b.value - a.value) || (b.n - a.n); });
    let header = '【集团仓库】当前无结余库存。';
    if (rows.length) {
      if (unpricedCount === 0) {
        header = '【集团仓库】' + rows.length + ' 种物资，估值约 ' + fmtMoney(Math.round(total)) + ' CR。';
      } else if (pricedCount === 0) {
        header = '【集团仓库】' + rows.length + ' 种物资（未定价）。';
      } else {
        header = '【集团仓库】' + rows.length + ' 种物资，已估价部分约 ' + fmtMoney(Math.round(total)) + ' CR（另有 ' + unpricedCount + ' 种未定价）。';
      }
    }
    const out = [header];
    rows.slice(0, 120).forEach(function (r) {
      const inner = r.unpriced
        ? (r.saleTag || '未定价')
        : ('单价 ' + fmtMoney(r.price) + '，估值 ' + fmtMoney(Math.round(r.value)) + (r.saleTag ? '，' + r.saleTag : ''));
      out.push('- ' + r.name + ' ' + fmtQty(r.n) + (r.unit ? ' ' + r.unit : '') + '（' + inner + '）');
    });
    if (rows.length > 120) out.push('- ……另有 ' + (rows.length - 120) + ' 种');
    if (zeroSales.length) {
      out.push('- 持续分销渠道（当前无结余）：' + zeroSales.slice(0, 12).join('、') + (zeroSales.length > 12 ? ' 等' : ''));
    }
    return out;
  };
}

/* ---------- 8. 迁移自定义全局图鉴至 global 作用域（换版本不丢） ---------- */
if (typeof unitSavedRead === 'function' && typeof unitSave === 'function') {
  unitSavedRead = function () {
    let raw = getVar('global', VAR_UNITS_SAVED);
    if (!raw || typeof raw !== 'object') {
      const legacy = getVar('script', VAR_UNITS_SAVED);
      if (legacy && typeof legacy === 'object') {
        raw = legacy;
        try { setVar('global', VAR_UNITS_SAVED, legacy); } catch (e2) { swallow('invariant', '迁移全局图鉴', e2); }
      }
    }
    if (!raw || typeof raw !== 'object') return { v: UNIT_VER, at: 0, list: [] };
    const out = { v: UNIT_VER, at: Number(raw.at) || 0, list: [] };
    (Array.isArray(raw.list) ? raw.list : []).forEach(function (x) {
      if (out.list.length >= UNITS_MAX) return;
      out.list.push(unitNorm(x));
    });
    return out;
  };
  unitSave = function () {
    const root = unitRoot();
    const bag = unitSavedRead();
    bag.v = UNIT_VER;
    bag.at = Date.now();
    bag.list = root.list.map(function (x) { return unitNorm(deepClone(x)); });
    setVar('global', VAR_UNITS_SAVED, bag);
    return { ok: true, count: bag.list.length, at: bag.at, state: unitState() };
  };
}
