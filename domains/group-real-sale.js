/* ====================== 仓库向现实世界分销 + 全局图鉴跨版本迁移 ======================
   1. 内置虚拟分销渠道「现实世界分销」（GROUP_REAL_FIRM = '__REAL__'），无需上市公司即可挂接；
   2. 副模型对每样向现实分销的物资评估一次现实单价（realPrice[mat] = { unitPrice, currency, note }），
      落盘后每回合自动按「出货量 × 现实单价 × 固定换算比例（预设 1:1）」折算为 CR 入账；
      若剧情出现涨跌价或滞销，副模型也可在 realSale 中更新单价或覆盖当回合收益；
   3. 同步写入编制摘要：【集团仓库】标注分销渠道与已评估现实单价（含无结余的 100% 持续分销渠道），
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

/* ---------- 1. 包装 readGroup / writeGroup：持久化 realRate 与 realPrice ---------- */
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
    setVar('chat', VAR_GROUP, raw);
  }
};

/* ---------- 2. 包装渠道校验与设定：允许 __REAL__、汇率与重评单价 ---------- */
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
  // 兼容经由 Engine.group.setSale(mat, firm, { ratio, realRate, clearPrice }) 3 参数传参
  let ratioVal = ratio;
  let rateVal = realRate;
  let clearPrice = false;
  if (ratio && typeof ratio === 'object') {
    ratioVal = ratio.ratio;
    if (rateVal == null && ratio.realRate != null) rateVal = ratio.realRate;
    clearPrice = ratio.clearPrice === true;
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
    const rr = r > 1 ? r / 100 : r;
    g.sale[k] = { ratio: clamp(rr, 0, 1), firm: GROUP_REAL_FIRM };
    writeGroup(g);
    return {
      ok: true, mat: k, firm: GROUP_REAL_FIRM, firmLabel: GROUP_REAL_LABEL,
      real: true, realRate: g.realRate, realPrice: g.realPrice[k] || null,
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

/* ---------- 5. 包装副模型提示词与上下文 ---------- */
const _rsOrigGroupSystemTextRaw = groupSystemTextRaw;
groupSystemTextRaw = function () {
  return _rsOrigGroupSystemTextRaw() + '\n' + [
    '',
    '【补充规矩：向现实分销单价评估 realSale】',
    '11. realSale（数组，默认 []）：当上下文出现「【向现实分销清单】」时：',
    '    · 标着「待评估现实单价」的物资，必须由你按该物资在现实世界的稀缺度与市场行情评估一次「每 1 仓库单位的现实售价 unitPrice」：',
    '      {"mat": "物资名", "unitPrice": 现实单价数字, "currency": "现实货币名(如 人民币/美元/现实货币)", "note": "15字内估价依据"}。',
    '    · 评估完成后引擎会记住该现实单价，之后每回合自动按「出货量 × unitPrice × 固定汇率」折算成 CR 入账，标着「已评估」的物资无行情剧变时无需重复上报。',
    '    · 若剧情明确发生涨跌价，可在 realSale 中报新 unitPrice 更新；若本回合滞销/封锁卖不出去，可写 {"mat": "物资名", "realGain": 0}。没有待评估项且无变动就写 []。',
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
    const basePrice = groupMatPrice(mat, g.store[mat]);
    const pct = Math.round(ch.ratio * 100);
    const saved = g.realPrice && g.realPrice[mat];
    const statusStr = saved
      ? ('已评估现实单价 ' + fmtMoney(saved.unitPrice) + ' ' + saved.currency + '/' + unit + '（无行情变动无需重复上报）')
      : ('【待评估现实单价】请按 1 ' + unit + ' 给出 unitPrice');
    realRows.push('- ' + mat + '：分销比例 ' + pct + '%'
      + (dailyOut > 0 ? ('（日均出货约 ' + fmtQty(dailyOut) + unit + '）') : '')
      + '，参考基价 ' + fmtMoney(basePrice) + ' CR/' + unit
      + '｜' + statusStr);
  });
  if (realRows.length) {
    txt += '\n\n【向现实分销清单（首次评估现实单价，之后引擎自动按单价结算）】\n'
      + '（固定换算比例：1 现实货币 = ' + st.realRate + ' CR；仅需对标有【待评估现实单价】的物资报出每单位现实单价 unitPrice）\n'
      + realRows.join('\n');
  }
  return txt;
};

/* ---------- 6. 包装 groupTurn：落盘现实单价并按固定比例折算为 CR ---------- */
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
  let priceUpdated = false;
  (Array.isArray(plan.realSale) ? plan.realSale : []).forEach(function (rs) {
    if (!rs || !rs.mat) return;
    realPlanMap[rs.mat] = rs;
    // 即使本回合 days=0 或尚未新产，只要副模型给出了有效现实单价且该物资挂了现实分销，先落盘记住单价
    const ch = g.sale && g.sale[rs.mat];
    if (ch && isRealFirm(ch.firm) && rs.unitPrice != null && rs.unitPrice > 0) {
      g.realPrice[rs.mat] = {
        unitPrice: rs.unitPrice,
        currency: rs.currency || '现实货币',
        note: rs.note || '',
        ts: Date.now(),
      };
      priceUpdated = true;
    }
  });

  if (res.days === 0) {
    if (priceUpdated) writeGroup(g);
    return res;
  }
  const added = Array.isArray(res.added) ? res.added : [];
  if (!added.length) {
    if (priceUpdated) writeGroup(g);
    return res;
  }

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
    const saved = g.realPrice && g.realPrice[mat];
    let unitPriceReal = 0;
    let realGain = 0;
    let gain = 0;
    let realCurrency = '现实货币';
    let realNote = '';
    let settledBy = 'fallback';

    if (rs && rs.realGain === 0 && !(rs.unitPrice > 0)) {
      // 副模型明示本回合现实滞销/未卖出：不扣库存
      return;
    } else if (rs && rs.unitPrice != null && rs.unitPrice > 0) {
      unitPriceReal = rs.unitPrice;
      realGain = Math.round(n * unitPriceReal * 100) / 100;
      gain = Math.round(realGain * realRate * 100) / 100;
      realCurrency = rs.currency || '现实货币';
      realNote = rs.note || '副模型评估单价';
      settledBy = 'ai-assessed';
    } else if (rs && rs.realGain != null && rs.realGain > 0) {
      realGain = Math.round(Number(rs.realGain) * 100) / 100;
      unitPriceReal = Math.round((realGain / n) * 10000) / 10000;
      gain = Math.round(realGain * realRate * 100) / 100;
      realCurrency = rs.currency || '现实货币';
      realNote = rs.note || '副模型结算';
      settledBy = 'ai';
      // 首次若副模型直接报了总收入而未报 unitPrice，自动反推单价落盘，避免下回合重复评估
      if (!saved && unitPriceReal > 0) {
        g.realPrice[mat] = {
          unitPrice: unitPriceReal,
          currency: realCurrency,
          note: realNote,
          ts: Date.now(),
        };
        priceUpdated = true;
      }
    } else if (saved && saved.unitPrice > 0) {
      unitPriceReal = saved.unitPrice;
      realGain = Math.round(n * unitPriceReal * 100) / 100;
      gain = Math.round(realGain * realRate * 100) / 100;
      realCurrency = saved.currency || '现实货币';
      realNote = saved.note || '按已评估现实单价自动结算';
      settledBy = 'assessed';
    } else {
      const baseCr = groupMatPrice(mat, g.store[mat]);
      gain = Math.round(n * baseCr * 100) / 100;
      realGain = Math.round((gain / realRate) * 100) / 100;
      unitPriceReal = Math.round((baseCr / realRate) * 10000) / 10000;
      realNote = '待副模型评估现实单价，暂按基价兜底';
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
      unitPriceReal: unitPriceReal,
      realGain: realGain, realCurrency: realCurrency, realRate: realRate,
      realNote: realNote, settledBy: settledBy,
      gain: gain, ratio: ch.ratio,
    });
  });

  if (extraSold.length || priceUpdated) {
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
    const saleTagOf = function (mat, unit) {
      const ch = (g && g.sale && g.sale[mat]) || null;
      if (!ch || !(ch.ratio > 0)) return '';
      if (!groupFirmOk(ch.firm)) return '';
      const pct = Math.round(ch.ratio * 100);
      if (isRealFirm(ch.firm)) {
        const rp = g.realPrice && g.realPrice[mat];
        const u = unit || '单位';
        const priceInfo = rp
          ? (fmtMoney(rp.unitPrice) + ' ' + rp.currency + '/' + u + '，1:' + realRate + ' CR')
          : ('待评估单价，1:' + realRate + ' CR');
        return '分销：向现实 ' + pct + '%（' + priceInfo + '）';
      }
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
      const unit = (s && s.u) || '';
      total += n * price;
      rows.push({
        name: k, n: n, unit: unit, price: price, value: n * price,
        saleTag: saleTagOf(k, unit),
      });
    });
    const zeroSales = [];
    Object.keys((g && g.sale) || {}).forEach(function (k) {
      if (stocked[k]) return;
      const tag = saleTagOf(k, '');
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
