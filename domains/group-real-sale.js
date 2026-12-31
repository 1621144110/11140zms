/* ====================== 仓库向现实世界分销 + 待签约两段状态 + 世界书锁定 CR + 全局图鉴迁移 ======================
   1. 渠道两段状态（方案 A）：新建分销渠道默认「谈判中/待签约」（active: false），过回合不扣库存不打钱；
      只有剧情正式签约成交后由副模型自动激活（activated: true），或由玩家在面板手动一键「启用出货」后才开始按回合结算；
   2. 严格剧情驱动（方案 B）：副模型严禁在谈判/询价/未成交阶段自行估算单价或提前打款；
   3. 世界书锁定 CR 单价：只要世界书写明了物资 CR 单价（【物资单价】或【核心产能】行内单价），汇入招募书的 CR
      金额强制锁定按世界书 CR 单价结算，绝不被剧情里的人民币/金币等现实/异世界报价覆盖（剧情价仅作展示记录）；
   4. 无默认价禁售：无世界书 CR 价、无手动/剧情成交价且无单位原价时，一律返回 0 禁售；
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

function groupWbPriceSafe(mat) {
  const k = clean(mat);
  if (!k) return 0;
  try {
    if (typeof groupWbMatPrice === 'function') {
      const p = Number(groupWbMatPrice(k));
      if (isFinite(p) && p > 0) return p;
    }
  } catch (e) { swallow('invariant', '读世界书物资单价', e); }
  return 0;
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

/* ---------- 1b. 重写 groupMatPrice：世界书 CR 单价绝对锁定第一优先；无默认兜底 ---------- */
groupMatPrice = function (mat, rec) {
  const k = clean(mat);
  if (!k) return 0;
  if (isCurrencyMat(k)) return 1;
  // 1. 世界书明确标注的物资 CR 单价（【物资单价】或【核心产能】行内单价）——锁定汇入招募书的 CR 单价
  const wbp = groupWbPriceSafe(k);
  if (wbp > 0) return wbp;
  // 2. 世界书未写 CR 单价时，采用玩家手动设定或副模型从剧情提取的现实单价（折算 CR）
  try {
    const g = readGroup();
    const rp = g && g.realPrice && g.realPrice[k];
    if (rp && rp.unitPrice > 0) {
      const rate = groupNormRealRate(g.realRate);
      const crPrice = Math.round(rp.unitPrice * rate * 100) / 100;
      if (isFinite(crPrice) && crPrice > 0) return crPrice;
    }
  } catch (e) { swallow('invariant', '读现实单价', e); }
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
      return { ok: false, msg: '「' + k + '」未定价，不可出售（请在世界书写明单价、手动设定单价或等剧情成交定价）' };
    }
  }
  return _rsOrigGroupSell(mat, n);
};

/* ---------- 2. 包装渠道校验与设定：允许 __REAL__、汇率、手动改单价、待签约/生效开关 ---------- */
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
  let activeOpt = null;
  let clearCap = false;
  let fillOpt = null;
  let capOpt = null;
  if (ratio && typeof ratio === 'object') {
    ratioVal = ratio.ratio;
    if (rateVal == null && ratio.realRate != null) rateVal = ratio.realRate;
    clearPrice = ratio.clearPrice === true;
    clearCap = ratio.clearCap === true;
    if (typeof ratio.active === 'boolean') activeOpt = ratio.active;
    if (ratio.fillRatio != null && isFinite(Number(ratio.fillRatio))) fillOpt = Number(ratio.fillRatio);
    if (ratio.capQty != null && isFinite(Number(ratio.capQty))) capOpt = Number(ratio.capQty);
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
    const prevSale = g.sale && g.sale[k];
    // 新建渠道默认谈判中/待交货（active: false），避免剧情未实际交货前提前打钱
    const isActive = activeOpt !== null ? activeOpt : (prevSale && prevSale.firm ? (prevSale.active !== false) : false);
    const nextCh = { ratio: clamp(rr, 0, 1), firm: GROUP_REAL_FIRM, active: isActive };
    if (!clearCap) {
      const fr = fillOpt !== null ? (fillOpt > 1 ? fillOpt / 100 : fillOpt) : (prevSale && prevSale.fillRatio);
      if (fr > 0 && fr < 1) nextCh.fillRatio = clamp(Math.round(fr * 10000) / 10000, 0.0001, 1);
      const cq = capOpt !== null ? capOpt : (prevSale && prevSale.capQty);
      if (cq > 0) nextCh.capQty = Math.min(1e12, Math.round(cq * 10000) / 10000);
    }
    g.sale[k] = nextCh;
    writeGroup(g);
    const wbPrice = groupWbPriceSafe(k);
    return {
      ok: true, mat: k, firm: GROUP_REAL_FIRM, firmLabel: GROUP_REAL_LABEL,
      real: true, realRate: g.realRate,
      realPrice: g.realPrice[k] || null,
      wbPrice: wbPrice,
      wbLocked: wbPrice > 0,
      active: isActive,
      fillRatio: nextCh.fillRatio || 1,
      capQty: nextCh.capQty || 0,
      ratio: nextCh.ratio, state: groupState(),
    };
  }
  const passArg = (activeOpt !== null || clearCap || fillOpt !== null || capOpt !== null)
    ? { ratio: ratioVal, active: activeOpt, clearCap: clearCap, fillRatio: fillOpt, capQty: capOpt }
    : ratioVal;
  return _rsOrigGroupSetSale(mat, firm, passArg);
};

/* ---------- 3. 包装 groupState：补充 real / firmLabel / realRate / realPrice / wbPrice / active ---------- */
const _rsOrigGroupState = groupState;
groupState = function () {
  const st = _rsOrigGroupState();
  const g = readGroup();
  st.realRate = groupNormRealRate(g.realRate);
  st.realFirmId = GROUP_REAL_FIRM;
  st.realFirmLabel = GROUP_REAL_LABEL;
  st.realPrice = g.realPrice || {};
  const wbPriceMap = {};
  const regWb = function (mat) {
    if (!mat || wbPriceMap[mat] != null) return wbPriceMap[mat] || 0;
    const p = groupWbPriceSafe(mat);
    if (p > 0) wbPriceMap[mat] = p;
    return p;
  };
  (st.buildings || []).forEach(function (b) {
    (b.lineSale || []).forEach(function (s) {
      const ch = g.sale && g.sale[s.mat];
      s.real = isRealFirm(s.firm);
      s.firmLabel = groupSaleFirmLabel(s.firm);
      s.active = ch ? (ch.active !== false) : (s.active !== false);
      s.fillRatio = (ch && ch.fillRatio > 0 && ch.fillRatio < 1) ? ch.fillRatio : 1;
      s.capQty = (ch && ch.capQty > 0) ? ch.capQty : 0;
      const wbp = regWb(s.mat);
      s.wbPrice = wbp;
      s.wbLocked = wbp > 0;
      if (s.real) s.realPrice = (g.realPrice && g.realPrice[s.mat]) || null;
    });
  });
  (st.store || []).forEach(function (s) {
    const wbp = regWb(s.name);
    s.wbPrice = wbp;
    s.wbLocked = wbp > 0;
    if (s.sale) {
      const ch = g.sale && g.sale[s.name];
      s.sale.real = isRealFirm(s.sale.firm);
      s.sale.firmLabel = groupSaleFirmLabel(s.sale.firm);
      s.sale.active = ch ? (ch.active !== false) : (s.sale.active !== false);
      s.sale.fillRatio = (ch && ch.fillRatio > 0 && ch.fillRatio < 1) ? ch.fillRatio : 1;
      s.sale.capQty = (ch && ch.capQty > 0) ? ch.capQty : 0;
      s.sale.wbPrice = wbp;
      s.sale.wbLocked = wbp > 0;
      if (s.sale.real) s.sale.realPrice = (g.realPrice && g.realPrice[s.name]) || null;
    }
  });
  st.wbPriceMap = wbPriceMap;
  return st;
};

/* ---------- 4. 包装 parseGroupPlan / parseGroupBlock：解析 realSale（含 activated 与 unitPrice） ---------- */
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
    let act = null;
    const rawAct = x.activated != null ? x.activated
      : (x.active != null ? x.active : (x.deal != null ? x.deal : (x.signed != null ? x.signed : null)));
    if (rawAct === true || rawAct === 'true' || rawAct === 1) act = true;
    else if (rawAct === false || rawAct === 'false' || rawAct === 0) act = false;
    const rawFill = x.fillRatio != null ? x.fillRatio
      : (x.fill_ratio != null ? x.fill_ratio : (x.absorbRatio != null ? x.absorbRatio : (x.capRatio != null ? x.capRatio : null)));
    let fr = rawFill == null ? NaN : Number(String(rawFill).replace(/[,，\s%％]/g, ''));
    if (isFinite(fr) && fr > 1 && fr <= 100) fr = fr / 100;
    const hasFill = isFinite(fr) && fr >= 0 && fr <= 1;

    const rawCap = x.capQty != null ? x.capQty
      : (x.cap_qty != null ? x.cap_qty : (x.dailyCap != null ? x.dailyCap : (x.maxQty != null ? x.maxQty : null)));
    const cq = rawCap == null ? NaN : Number(String(rawCap).replace(/[,，\s]/g, ''));
    const hasCap = isFinite(cq) && cq > 0;

    const rawDel = x.deliverQty != null ? x.deliverQty
      : (x.deliver_qty != null ? x.deliver_qty : (x.shipQty != null ? x.shipQty : (x.fulfillQty != null ? x.fulfillQty : null)));
    const dq = rawDel == null ? NaN : Number(String(rawDel).replace(/[,，\s]/g, ''));
    const hasDel = isFinite(dq) && dq > 0;

    const clearCap = x.clearCap === true || x.clear_cap === true;

    const hasUP = isFinite(up) && up >= 0;
    const hasRG = isFinite(rg) && rg >= 0;
    const hasAct = act !== null;
    if (!hasUP && !hasRG && !hasAct && !hasFill && !hasCap && !hasDel && !clearCap) return;
    plan.realSale.push({
      mat: mat,
      activated: act,
      fillRatio: hasFill ? Math.round(fr * 10000) / 10000 : null,
      capQty: hasCap ? Math.min(1e12, Math.round(cq * 10000) / 10000) : null,
      deliverQty: hasDel ? Math.min(1e12, Math.round(dq * 10000) / 10000) : null,
      clearCap: clearCap,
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

/* ---------- 5. 包装副模型提示词与上下文（方案 A+B：严禁谈判期估价/激活；世界书锁定 CR） ---------- */
const _rsOrigGroupSystemTextRaw = groupSystemTextRaw;
groupSystemTextRaw = function () {
  return _rsOrigGroupSystemTextRaw() + '\n' + [
    '',
    '【补充规矩：分销阈值、交货激活、买方吃单上限与单价 realSale（严格剧情驱动）】',
    '11. realSale（数组，默认 []）：面板上的分销比例是【最多可供分销的出货阈值（上限）】，不是强制每回合卖光。当上下文出现「【分销渠道清单】」时，严格遵守以下四条铁律：',
    '    · 铁律一（未实际交货/收款严禁激活；远期合同先囤货不打钱）：标着「【谈判中/待交货】」的渠道，如果剧情仍在谈判、询价、试样，或【刚签了远期合同但约定日后才交货、尚未实际发货/收款】，【严禁】输出 activated: true，也严禁凭空估算 unitPrice，让仓库每日正常堆积。只有剧情明确【开始持续交货或实际收到货款】时，才输出 {"mat": "完整物资名", "activated": true, ...}。',
    '    · 铁律二（远期/囤货一次性履约交货 deliverQty）：若剧情明确「交货期到了，一次性交付前期囤积的 X 吨/单位货」，输出 {"mat": "完整物资名", "deliverQty": X, "note": "履约交货"}（会直接从仓库现有存量里扣 X 并按世界书锁定 CR 结算；若之后不每日自动出货，不要写 activated: true）。',
    '    · 铁律三（买方吃单上限与余量留库）：若剧情明确买方只能吃下部分供货（如「对方只能吃下 50%」或「每天最多吃 500 吨」），在 realSale 里输出 "fillRatio": 0.5 或 "capQty": 500；引擎会按 min(供货阈值, 买方吃单上限) 结算并记住该上限，余量自动留在仓库。日后对方扩产或新签买家可报新值或 "clearCap": true。若仅本回合临时滞销/断供，写 {"mat": "完整物资名", "realGain": 0}（或 "fillRatio": 0），只停本回合不改长期上限。',
    '    · 铁律四（世界书锁定 CR 结算价）：标着「世界书锁定 X CR」的物资，汇入招募书的 CR 金额强制锁定按世界书 CR 单价结算；剧情成交时只需输出 activated: true 或 deliverQty（若有人民币/金币报价可一并填入 unitPrice/currency 留作剧情记录，不覆盖 CR 单价）。未标世界书锁定价的物资，只采信剧情明确谈妥的成交价，无剧情成交价严禁自行估算。',
  ].join('\n');
};

const _rsOrigGroupCtxText = groupCtxText;
groupCtxText = function () {
  let txt = _rsOrigGroupCtxText();
  const g = readGroup();
  const st = groupState();
  const saleRows = [];
  Object.keys(g.sale || {}).forEach(function (mat) {
    const ch = g.sale[mat];
    if (!ch || !(ch.ratio > 0)) return;
    const isReal = isRealFirm(ch.firm);
    const isActive = ch.active !== false;
    // 上市公司渠道仅在「谈判中」时写入清单以便副模型识别签约；现实分销渠道全部列出
    if (!isReal && isActive) return;
    const per = (st.perItems || []).find(function (x) { return x.name === mat; });
    const stItem = (st.store || []).find(function (x) { return x.name === mat; });
    const unit = (per && per.unit) || (stItem && stItem.unit) || '单位';
    const dailyOut = per ? per.n * ch.ratio : 0;
    const pct = Math.round(ch.ratio * 100);
    const saved = g.realPrice && g.realPrice[mat];
    const wbPrice = groupWbPriceSafe(mat);
    const phaseTag = isActive ? '【已生效出货】' : '【谈判中/待交货（未实际交货或收款严禁激活/估价）】';
    const capBits = [];
    if (ch.fillRatio > 0 && ch.fillRatio < 1) capBits.push('买方吃单上限 ' + Math.round(ch.fillRatio * 100) + '%');
    if (ch.capQty > 0) capBits.push('买方日上限 ' + fmtQty(ch.capQty) + unit);
    const capStr = capBits.length ? ('｜' + capBits.join('，')) : '';
    let priceStr;
    if (wbPrice > 0) {
      priceStr = '世界书锁定 ' + fmtMoney(wbPrice) + ' CR/' + unit
        + '（汇入招募书固定按此 CR 结算，剧情人民币/金币价仅作记录不覆盖 CR）';
      if (saved) priceStr += '；已记剧情价 ' + fmtMoney(saved.unitPrice) + ' ' + saved.currency + '/' + unit;
    } else if (saved) {
      priceStr = '已定剧情价 ' + fmtMoney(saved.unitPrice) + ' ' + saved.currency + '/' + unit
        + '（剧情未改价无需重复上报；改价请报新 unitPrice）';
    } else {
      priceStr = '【未定价·待剧情谈妥成交价】严禁无剧情凭空估价';
    }
    saleRows.push('- ' + mat + '（渠道：' + groupSaleFirmLabel(ch.firm) + '，最多供货阈值 ' + pct + '%'
      + (dailyOut > 0 ? ('，日供上限约 ' + fmtQty(dailyOut) + unit) : '') + '）｜' + phaseTag + capStr + '｜' + priceStr);
  });
  if (saleRows.length) {
    txt += '\n\n【分销渠道清单（比例=最多可供分销阈值；未实际交货严禁激活；支持 fillRatio/capQty 限制买方吃单量与 deliverQty 一次性履约交货）】\n'
      + '（无世界书锁定价时的默认换算比例：1 现实货币 = ' + st.realRate + ' CR；mat 请务必写清单里的完整物资名）\n'
      + saleRows.join('\n');
  }
  return txt;
};

/* ---------- 6. 包装 groupTurn：待签约不打钱；成交激活；世界书锁定 CR ---------- */
const _rsOrigGroupTurn = groupTurn;
groupTurn = function (opt) {
  const plan = (opt && opt.plan && typeof opt.plan === 'object') ? opt.plan : {};
  const realPlanList = Array.isArray(plan.realSale) ? plan.realSale : [];

  // 先处理副模型上报的渠道激活/暂停与买方吃单上限，确保同回合上市公司与现实分销渠道均按最新状态结算
  if (realPlanList.length) {
    const gPre = readGroup();
    let preDirty = false;
    realPlanList.forEach(function (rs) {
      if (!rs || !rs.mat) return;
      const ch = gPre.sale && gPre.sale[rs.mat];
      if (!ch) return;
      if (rs.activated === true && ch.active === false) {
        ch.active = true;
        preDirty = true;
      } else if (rs.activated === false && ch.active !== false) {
        ch.active = false;
        preDirty = true;
      }
      if (rs.activated !== false) {
        if (rs.clearCap === true) {
          if (ch.fillRatio != null || ch.capQty != null) {
            delete ch.fillRatio;
            delete ch.capQty;
            preDirty = true;
          }
        }
        if (rs.fillRatio != null && rs.fillRatio > 0) {
          if (rs.fillRatio >= 1) {
            if (ch.fillRatio != null) { delete ch.fillRatio; preDirty = true; }
          } else if (ch.fillRatio !== rs.fillRatio) {
            ch.fillRatio = rs.fillRatio;
            preDirty = true;
          }
        }
        if (rs.capQty != null && rs.capQty > 0 && ch.capQty !== rs.capQty) {
          ch.capQty = rs.capQty;
          preDirty = true;
        }
      }
    });
    if (preDirty) writeGroup(gPre);
  }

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
  const realPlanMap = {};
  let stateDirty = false;
  realPlanList.forEach(function (rs) {
    if (!rs || !rs.mat) return;
    realPlanMap[rs.mat] = rs;
    const ch = g.sale && g.sale[rs.mat];
    // 只有渠道已生效或本回合实际履约交货（deliverQty>0）且上报了明确正数单价时，才落盘剧情现实单价；谈判未交货绝不落盘估价
    if (ch && isRealFirm(ch.firm) && (ch.active !== false || (rs.deliverQty != null && rs.deliverQty > 0)) && rs.activated !== false && rs.unitPrice != null && rs.unitPrice > 0) {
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

  const turnDays = Math.max(1, Number(res.days) || Number(opt && opt.days) || 1);

  Object.keys(g.sale || {}).forEach(function (mat) {
    const ch = g.sale[mat];
    if (!ch || !(ch.ratio > 0) || !isRealFirm(ch.firm)) return;

    const rs = realPlanMap[mat] || null;
    const isLumpDeliver = !!(rs && rs.deliverQty > 0 && rs.activated !== false);

    // 方案 A：谈判中/待交货或手动暂停的渠道，日常绝不扣库存、绝不打钱（仅允许明确的一次性履约交货 deliverQty）
    if (ch.active === false && !isLumpDeliver) return;

    const hit = added.find(function (a) { return a.mat === mat; }) || null;
    const rec = g.store[mat];
    const have = rec ? Math.max(0, Number(rec.n) || 0) : 0;
    if (!(have > 0)) return;

    let sellQty = 0;
    if (isLumpDeliver) {
      // 远期合同到期 / 囤货一次性履约交货：可直接从仓库存量中扣减实际交货量
      sellQty = Math.min(rs.deliverQty, have);
    } else {
      const maxOffer = (hit && hit.n > 0) ? (hit.n * ch.ratio) : 0;
      if (!(maxOffer > 0)) return;
      if (rs && (rs.activated === false || rs.fillRatio === 0 || (rs.realGain === 0 && !(rs.unitPrice > 0)))) {
        // 副模型明示本回合临时滞销/封锁/断供：不扣库存，不改长期上限
        return;
      }
      let targetQty = maxOffer;
      if (ch.fillRatio > 0 && ch.fillRatio < 1) targetQty = targetQty * ch.fillRatio;
      if (ch.capQty > 0) targetQty = Math.min(targetQty, ch.capQty * turnDays);
      targetQty = Math.round(targetQty * 10000) / 10000;
      sellQty = Math.min(targetQty, have);
    }
    if (!(sellQty > 0)) return;

    const wbPrice = groupWbPriceSafe(mat);
    const unitStr = (hit && hit.unit) || (rec && rec.u) || '单位';

    // 无世界书锁定价时，若副模型只报了 realGain 没报 unitPrice，反推单价并落盘
    if (!(wbPrice > 0) && !(g.realPrice[mat] && g.realPrice[mat].unitPrice > 0) && rs && rs.realGain > 0) {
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

    if (wbPrice > 0) {
      // 世界书有 CR 定价：强制锁定按世界书 CR 单价汇入招募书面板，绝不被人民币/金币数字覆盖
      gain = Math.round(sellQty * wbPrice * 100) / 100;
      settledBy = 'wb-locked';
      if (saved && saved.unitPrice > 0) {
        unitPriceReal = saved.unitPrice;
        realCurrency = saved.currency || '现实货币';
        realGain = Math.round(sellQty * unitPriceReal * 100) / 100;
        realNote = '世界书锁定 ' + fmtMoney(wbPrice) + ' CR/' + unitStr
          + '（剧情价 ' + fmtMoney(unitPriceReal) + ' ' + realCurrency + '）';
      } else {
        unitPriceReal = wbPrice;
        realCurrency = 'CR';
        realGain = gain;
        realNote = '世界书锁定 CR 单价';
      }
    } else if (saved && saved.unitPrice > 0) {
      unitPriceReal = saved.unitPrice;
      realCurrency = saved.currency || '现实货币';
      realNote = saved.note || '按已确认剧情单价结算';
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
      // 无世界书单价且无剧情现实价时，检查仓库条目原价；仍为 0 则严格禁售
      const crPrice = groupMatPrice(mat, rec);
      if (!(crPrice > 0)) return;
      unitPriceReal = crPrice;
      realCurrency = 'CR';
      realNote = '条目单价';
      settledBy = 'item';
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
      lumpSum: isLumpDeliver,
      wbLocked: wbPrice > 0,
      wbPrice: wbPrice,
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
            const rPart = (x.realGain != null && rCur !== 'CR') ? ('剧情收入 ' + fmtMoney(x.realGain) + ' ' + rCur + ' → ') : '';
            const lockTxt = x.wbLocked ? '世界书锁定 ' : '';
            const modeLbl = x.lumpSum ? '履约交货' : '向现实分销';
            soldList.push(x.mat + ' ' + qtyStr + '［' + modeLbl + '：' + rPart + lockTxt + fmtMoney(x.gain) + ' CR］');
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
    const saleTagOf = function (mat, unit, price, wbPrice) {
      const ch = (g && g.sale && g.sale[mat]) || null;
      if (!ch || !(ch.ratio > 0)) return '';
      if (!groupFirmOk(ch.firm)) return '';
      const pct = Math.round(ch.ratio * 100);
      const isReal = isRealFirm(ch.firm);
      const isActive = ch.active !== false;
      const u = unit || '单位';
      const capBits = [];
      if (ch.fillRatio > 0 && ch.fillRatio < 1) capBits.push('买方吃单上限 ' + Math.round(ch.fillRatio * 100) + '%');
      if (ch.capQty > 0) capBits.push('日上限 ' + fmtQty(ch.capQty) + u);
      const capTxt = capBits.length ? ('，' + capBits.join('/')) : '';
      if (!isActive) {
        const dst = isReal ? '向现实最多供货 ' : (ch.firm + '最多供货 ');
        return '分销阈值：' + dst + pct + '%（谈判中/待交货·暂未出货' + capTxt + '）';
      }
      if (isReal) {
        const rp = g.realPrice && g.realPrice[mat];
        let priceInfo;
        if (wbPrice > 0) {
          priceInfo = '已生效' + capTxt + '，锁定 ' + fmtMoney(wbPrice) + ' CR/' + u
            + (rp ? ('；剧情价 ' + fmtMoney(rp.unitPrice) + ' ' + rp.currency + '/' + u) : '');
        } else if (rp) {
          priceInfo = '已生效' + capTxt + '，' + fmtMoney(rp.unitPrice) + ' ' + rp.currency + '/' + u + '，1:' + realRate + ' CR';
        } else if (price > 0) {
          priceInfo = '已生效' + capTxt + '，' + fmtMoney(price) + ' CR/' + u;
        } else {
          priceInfo = '已生效' + capTxt + '·未定价禁售，1:' + realRate + ' CR';
        }
        return '分销阈值：向现实最多供货 ' + pct + '%（' + priceInfo + '）';
      }
      return '分销阈值：' + ch.firm + '最多供货 ' + pct + '%' + (price > 0 ? ('（已生效' + capTxt + '）') : '（未定价·禁售）');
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
      const wbPrice = groupWbPriceSafe(k);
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
        wbLocked: wbPrice > 0,
        unpriced: !hasPrice,
        saleTag: saleTagOf(k, unit, hasPrice ? price : 0, wbPrice),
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
      const wbPrice = groupWbPriceSafe(k);
      const p = groupMatPrice(k, null);
      const u = lineUnitMap[k] || '';
      const tag = saleTagOf(k, u, p, wbPrice);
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
    const hasAnySale = Object.keys((g && g.sale) || {}).some(function (k) {
      return g.sale[k] && g.sale[k].ratio > 0;
    });
    if (hasAnySale) {
      header += '（注：分销比例为最多可供分销的出货阈值，实际销量受交货期与买方吃单能力限制，未售出余量自动留库）';
    }
    const out = [header];
    rows.slice(0, 120).forEach(function (r) {
      const priceLabel = r.wbLocked ? ('招募书锁定价 ' + fmtMoney(r.price) + ' CR') : ('单价 ' + fmtMoney(r.price));
      const inner = r.unpriced
        ? (r.saleTag || '未定价')
        : (priceLabel + '，估值 ' + fmtMoney(Math.round(r.value)) + (r.saleTag ? '，' + r.saleTag : ''));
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
