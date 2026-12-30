/* ====================== 仓库向现实世界分销 + 全局图鉴跨版本迁移 ======================
   1. 内置虚拟分销渠道「现实世界分销」（GROUP_REAL_FIRM = '__REAL__'），无需上市公司即可挂接；
   2. 副模型按本回合剧情与经过天数结算每项物资的现实收益 realSale（现实货币），
      引擎按固定换算比例（预设 1:1，可在分销弹窗中调整）自动折算为 CR 入账；
   3. 同步写入编制摘要：【集团仓库】标注分销渠道（含无结余的 100% 持续分销渠道），
      【集团收益】标明向现实分销的现实收入与折算 CR 明细；
   4. 顺带将全局自定义图鉴（VAR_UNITS_SAVED）迁移到 global 作用域，换版本不丢。 */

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

function groupSetRealRate(rate) {
  const n = Number(String(rate == null ? '' : rate).replace(/[,，\s]/g, ''));
  if (!isFinite(n) || n <= 0) return { ok: false, msg: '汇率必须大于 0' };
  const g = readGroup();
  g.realRate = groupNormRealRate(n);
  writeGroup(g);
  return { ok: true, realRate: g.realRate, state: groupState() };
}

/* ---------- 1. 包装 readGroup / writeGroup：持久化 realRate ---------- */
const _rsOrigReadGroup = readGroup;
readGroup = function () {
  const g = _rsOrigReadGroup();
  const raw = getVar('chat', VAR_GROUP);
  g.realRate = (raw && typeof raw === 'object' && raw.realRate != null)
    ? groupNormRealRate(raw.realRate)
    : GROUP_REAL_RATE_DEFAULT;
  return g;
};

const _rsOrigWriteGroup = writeGroup;
writeGroup = function (g) {
  const rate = groupNormRealRate(g && g.realRate);
  _rsOrigWriteGroup(g);
  const raw = getVar('chat', VAR_GROUP);
  if (raw && typeof raw === 'object') {
    raw.realRate = rate;
    setVar('chat', VAR_GROUP, raw);
  }
};

/* ---------- 2. 包装渠道校验与设定：允许 __REAL__ 与汇率 ---------- */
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
  // 兼容经由 Engine.group.setSale(mat, firm, { ratio, realRate }) 3 参数传参
  let ratioVal = ratio;
  let rateVal = realRate;
  if (ratio && typeof ratio === 'object') {
    ratioVal = ratio.ratio;
    if (rateVal == null && ratio.realRate != null) rateVal = ratio.realRate;
  }
  const f = clean(firm);
  if (isRealFirm(f)) {
    const k = clean(mat);
    if (!k) return { ok: false, msg: '要先说是哪样物资' };
    if (isCurrencyMat(k)) {
      return { ok: false, currency: true, mat: k, msg: '「' + k + '」本身就是货币，按 1:1 进余额，不用也不能挂分销渠道' };
    }
    const r = Number(String(ratioVal == null ? '' : ratioVal).replace(/[,，\s%％]/g, '')) || 0;
    const g = readGroup();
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
    const rr = r > 1 ? r / 100 : r;
    g.sale[k] = { ratio: clamp(rr, 0, 1), firm: GROUP_REAL_FIRM };
    writeGroup(g);
    return {
      ok: true, mat: k, firm: GROUP_REAL_FIRM, firmLabel: GROUP_REAL_LABEL,
      real: true, realRate: g.realRate, ratio: g.sale[k].ratio, state: groupState(),
    };
  }
  return _rsOrigGroupSetSale(mat, firm, ratioVal);
};

/* ---------- 3. 包装 groupState：补充 real / firmLabel / realRate ---------- */
const _rsOrigGroupState = groupState;
groupState = function () {
  const st = _rsOrigGroupState();
  const g = readGroup();
  st.realRate = groupNormRealRate(g.realRate);
  st.realFirmId = GROUP_REAL_FIRM;
  st.realFirmLabel = GROUP_REAL_LABEL;
  (st.buildings || []).forEach(function (b) {
    (b.lineSale || []).forEach(function (s) {
      s.real = isRealFirm(s.firm);
      s.firmLabel = groupSaleFirmLabel(s.firm);
    });
  });
  (st.store || []).forEach(function (s) {
    if (s.sale) {
      s.sale.real = isRealFirm(s.sale.firm);
      s.sale.firmLabel = groupSaleFirmLabel(s.sale.firm);
    }
  });
  return st;
};

/* ---------- 4. 包装 parseGroupPlan / parseGroupBlock：解析 realSale ---------- */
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
  const rawRS = Array.isArray(o.realSale) ? o.realSale
    : (Array.isArray(o.real_sale) ? o.real_sale
    : (Array.isArray(o.realitySale) ? o.realitySale : []));
  rawRS.forEach(function (x) {
    if (!x || typeof x !== 'object') return;
    const mat = clean(x.mat || x.name || x.material || x.goods);
    const rawG = x.realGain != null ? x.realGain
      : (x.gain != null ? x.gain : (x.revenue != null ? x.revenue : x.income));
    const rg = Number(String(rawG == null ? '' : rawG).replace(/[,，\s]/g, ''));
    if (!mat || !isFinite(rg) || rg < 0) return;
    plan.realSale.push({
      mat: mat,
      realGain: Math.min(1e15, rg),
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

/* ---------- 5. 包装副模型提示词与上下文 ---------- */
const _rsOrigGroupSystemTextRaw = groupSystemTextRaw;
groupSystemTextRaw = function () {
  return _rsOrigGroupSystemTextRaw() + '\n' + [
    '',
    '【补充规矩：向现实分销结算 realSale】',
    '11. realSale（数组，默认 []）：当上下文出现「【向现实分销清单】」时，逐项结算这些物资本回合（按实际经过天数 days 对应的出货量）在现实世界卖出的现实货币总收入，每项格式：{"mat": "物资名", "realGain": 现实收益数字, "currency": "现实货币名(如 人民币/美元/现实货币)", "note": "15字内说明"}。引擎会自动按固定换算比例（1 现实货币 = 汇率 CR）把 realGain 折算成 CR 入账，不要替引擎换算；若本回合未能卖出可写 0，没有向现实分销物资就写空数组 []。',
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
    const unit = (per && per.unit) || (stItem && stItem.unit) || '';
    const dailyOut = per ? per.n * ch.ratio : 0;
    const basePrice = groupMatPrice(mat, g.store[mat]);
    const pct = Math.round(ch.ratio * 100);
    realRows.push('- ' + mat + '：分销比例 ' + pct + '%'
      + (dailyOut > 0 ? ('（日均出货约 ' + fmtQty(dailyOut) + unit + '）') : '')
      + '，参考基价 ' + fmtMoney(basePrice) + ' CR/' + (unit || '单位'));
  });
  if (realRows.length) {
    txt += '\n\n【向现实分销清单（需在 realSale 中结算现实收益）】\n'
      + '（固定换算比例：1 现实货币 = ' + st.realRate + ' CR；请按本回合实际经过天数对应的出货量报出每项现实总收入 realGain，引擎自动折算为 CR）\n'
      + realRows.join('\n');
  }
  return txt;
};

/* ---------- 6. 包装 groupTurn：结算向现实分销并按固定比例折算为 CR ---------- */
const _rsOrigGroupTurn = groupTurn;
groupTurn = function (opt) {
  let res;
  _realSaleBypass = true;
  try {
    res = _rsOrigGroupTurn(opt);
  } finally {
    _realSaleBypass = false;
  }
  if (!res || !res.ok || res.idle || res.days === 0) return res;
  const added = Array.isArray(res.added) ? res.added : [];
  if (!added.length) return res;

  const g = readGroup();
  const realRate = groupNormRealRate(g.realRate);
  const plan = (opt && opt.plan && typeof opt.plan === 'object') ? opt.plan : {};
  const realPlanMap = {};
  (Array.isArray(plan.realSale) ? plan.realSale : []).forEach(function (rs) {
    if (rs && rs.mat) realPlanMap[rs.mat] = rs;
  });

  const extraSold = [];
  let extraProceeds = 0;
  Object.keys(g.sale || {}).forEach(function (mat) {
    const ch = g.sale[mat];
    if (!ch || !(ch.ratio > 0) || !isRealFirm(ch.firm)) return;
    const hit = added.find(function (a) { return a.mat === mat; });
    if (!hit || !(hit.n > 0)) return;
    const n = hit.n * ch.ratio;
    if (!(n > 0)) return;
    const rs = realPlanMap[mat] || null;
    let realGain = 0;
    let gain = 0;
    let realCurrency = '现实货币';
    let realNote = '';
    let settledBy = 'fallback';
    if (rs) {
      realGain = Math.round(Number(rs.realGain) * 100) / 100;
      gain = Math.round(realGain * realRate * 100) / 100;
      realCurrency = rs.currency || '现实货币';
      realNote = rs.note || '';
      settledBy = 'ai';
    } else {
      const unitPrice = groupMatPrice(mat, g.store[mat]);
      gain = Math.round(n * unitPrice * 100) / 100;
      realGain = Math.round((gain / realRate) * 100) / 100;
      realNote = '按基价兜底估算';
    }
    if (!(gain > 0)) return;
    const rec = g.store[mat];
    if (rec) {
      rec.n = Math.max(0, (Number(rec.n) || 0) - n);
      if (rec.n <= 0) delete g.store[mat];
    }
    hit.n = Math.max(0, hit.n - n);
    hit.sold = (Number(hit.sold) || 0) + n;
    extraProceeds += gain;
    extraSold.push({
      mat: mat, n: n, unit: hit.unit || '',
      firm: GROUP_REAL_LABEL, real: true,
      realGain: realGain, realCurrency: realCurrency, realRate: realRate,
      realNote: realNote, settledBy: settledBy,
      gain: gain, ratio: ch.ratio,
    });
  });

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
      hasGroup = (g.log || []).length > 0;
      const last = (g.log || [])[(g.log || []).length - 1];
      if (last) {
        sold = Number(last.proceeds) || 0;
        (last.sold || []).forEach(function (x) {
          const qtyStr = fmtQty(x.n) + (x.unit || '');
          if (x.real || isRealFirm(x.firm)) {
            const rCur = x.realCurrency || '现实货币';
            const rPart = x.realGain != null ? ('现实收入 ' + fmtMoney(x.realGain) + ' ' + rCur + ' → ') : '';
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
    const saleTagOf = function (mat) {
      const ch = (g && g.sale && g.sale[mat]) || null;
      if (!ch || !(ch.ratio > 0)) return '';
      if (!groupFirmOk(ch.firm)) return '';
      const pct = Math.round(ch.ratio * 100);
      if (isRealFirm(ch.firm)) return '分销：向现实 ' + pct + '%（1:' + realRate + ' CR）';
      return '分销：' + ch.firm + ' ' + pct + '%';
    };
    const keys = Object.keys((g && g.store) || {});
    const rows = [];
    const stocked = {};
    let total = 0;
    keys.forEach(function (k) {
      const s = g.store[k];
      const n = Number(s && s.n) || 0;
      if (!(n > 0)) return;
      stocked[k] = true;
      const price = groupMatPrice(k, s);
      total += n * price;
      rows.push({
        name: k, n: n, unit: (s && s.u) || '', price: price, value: n * price,
        saleTag: saleTagOf(k),
      });
    });
    const zeroSales = [];
    Object.keys((g && g.sale) || {}).forEach(function (k) {
      if (stocked[k]) return;
      const tag = saleTagOf(k);
      if (tag) zeroSales.push(k + '（' + tag.replace(/^分销：/, '') + '）');
    });
    if (!rows.length && !zeroSales.length) return [];
    rows.sort(function (a, b) { return b.value - a.value; });
    const out = [rows.length
      ? ('【集团仓库】' + rows.length + ' 种物资，估值约 ' + fmtMoney(Math.round(total)) + ' CR。')
      : '【集团仓库】当前无结余库存。'];
    rows.slice(0, 120).forEach(function (r) {
      out.push('- ' + r.name + ' ' + fmtQty(r.n) + (r.unit ? ' ' + r.unit : '')
        + '（单价 ' + fmtMoney(r.price) + '，估值 ' + fmtMoney(Math.round(r.value))
        + (r.saleTag ? '，' + r.saleTag : '') + '）');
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
