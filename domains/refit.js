/* ====================== 单位模块化改装（路线 2：同型号多配置并存 + 单车加价 + 数值联动） ======================
   设计原则：
   1. 世界书正文里带有【可选改装】/【改装方案】区块的单位，由 catalog/parser.js 解析出 u.refits；
   2. 全部选用「标配」时，单位键就是原始 u.name（100% 兼容老存档与老逻辑）；
   3. 选中任意非标配改装项时，生成可读的变体键：u.name + '〔' + 简称组合 + '〕'，
      并在聊天变量 zb_refit.variants[variantKey] 中登记 { base, picks }；
   4. 账本、购物车、军团、虚拟对战、在场态、提示词摘要均以变体键独立成行，同型号可并存多种改装方案；
   5. 改装单价与属性加成（固定值 + 百分比）实时叠加到单价、面板属性条与单体战力，并可与盖亚战争赐福叠加。 */

const VAR_REFIT = 'zb_refit';
const _REFIT_KEY_RE = /^(.*?)〔([^〔〕]+)〕$/;
const _REFIT_VARIANTS_MAX = 400;

function readRefit() {
  try {
    const raw = unwrapStore(VAR_REFIT, getVar('chat', VAR_REFIT)).data;
    if (raw && typeof raw === 'object') {
      const src = raw.variants && typeof raw.variants === 'object' ? raw.variants : {};
      const variants = Object.create(null);
      const keys = Object.keys(src);
      for (let i = 0; i < keys.length && i < _REFIT_VARIANTS_MAX; i += 1) {
        const k = clean(keys[i]);
        const v = src[keys[i]];
        if (!k || !v || typeof v !== 'object') continue;
        const base = clean(v.base);
        if (!base) continue;
        const picks = {};
        if (v.picks && typeof v.picks === 'object') {
          const pk = Object.keys(v.picks);
          for (let j = 0; j < pk.length; j += 1) {
            const slotKey = clean(pk[j]);
            const val = v.picks[pk[j]];
            if (!slotKey) continue;
            if (Array.isArray(val)) {
              const arr = [];
              for (let ai = 0; ai < val.length; ai += 1) {
                const x = val[ai];
                if (typeof x === 'string') {
                  const sx = clean(x);
                  if (sx && arr.indexOf(sx) < 0) arr.push(sx);
                } else {
                  const nx = Math.floor(Number(x));
                  if (isFinite(nx) && nx >= 0 && arr.indexOf(nx) < 0) arr.push(nx);
                }
              }
              if (arr.length) picks[slotKey] = arr;
            } else if (typeof val === 'string') {
              const sv = clean(val);
              if (sv) picks[slotKey] = sv;
            } else {
              const n = Math.floor(Number(val));
              if (isFinite(n) && n >= 0) picks[slotKey] = n;
            }
          }
        }
        variants[k] = { base: base, picks: picks };
      }
      return { ver: 1, variants: variants };
    }
  } catch (e) { swallow('invariant', '读取单位改装状态', e); }
  return { ver: 1, variants: Object.create(null) };
}

function writeRefit(S) {
  const src = (S && S.variants && typeof S.variants === 'object') ? S.variants : {};
  const variants = {};
  const keys = Object.keys(src);
  for (let i = 0; i < keys.length && i < _REFIT_VARIANTS_MAX; i += 1) {
    const k = clean(keys[i]);
    const v = src[keys[i]];
    if (!k || !v || typeof v !== 'object' || !clean(v.base)) continue;
    variants[k] = { base: clean(v.base), picks: v.picks && typeof v.picks === 'object' ? v.picks : {} };
  }
  const out = { ver: 1, variants: variants };
  try { setVar('chat', VAR_REFIT, out); } catch (e) { swallow('invariant', '写入单位改装状态', e); }
  return out;
}

/** 根据变体键（或原名）返回基础单位名；无改装后缀时 O(1) 原样返回。 */
function refitBaseName(key) {
  const s = clean(key);
  if (!s || s.indexOf('〔') < 0) return s;
  try {
    const S = readRefit();
    if (S.variants[s] && S.variants[s].base) return S.variants[s].base;
  } catch (e) { swallow('noisy', '查询改装基础名', e); }
  const m = _REFIT_KEY_RE.exec(s);
  return m ? clean(m[1]) : s;
}

/** 读取已登记变体的 { base, picks }，未命中返回 null。 */
function refitGetVariant(key) {
  const s = clean(key);
  if (!s || s.indexOf('〔') < 0) return null;
  try {
    const S = readRefit();
    return S.variants[s] || null;
  } catch (e) { return null; }
}

/** 槽位唯一键：共同改装带来源前缀，单单位改装保持原 title 兼容旧存档。 */
function _refitSlotKey(slot) {
  return (slot && (slot.slotKey || slot.title)) || '';
}

/** 将存档或交互传入的选项值（选项名/简称或旧数字下标）解析为选项索引。 */
function _refitResolveOptIdx(slot, val) {
  if (!slot || !Array.isArray(slot.options) || val === undefined || val === null) return -1;
  if (typeof val === 'string') {
    const sv = clean(val);
    if (!sv) return -1;
    for (let i = 0; i < slot.options.length; i += 1) {
      if (slot.options[i] && slot.options[i].label === sv) return i;
    }
    for (let i = 0; i < slot.options.length; i += 1) {
      if (slot.options[i] && slot.options[i].short === sv) return i;
    }
    if (/^\d+$/.test(sv)) {
      const ni = Number(sv);
      return (ni >= 0 && ni < slot.options.length) ? ni : -1;
    }
    return -1;
  }
  const oi = Math.floor(Number(val));
  return (isFinite(oi) && oi >= 0 && oi < slot.options.length) ? oi : -1;
}

/** 归一化某单位的改装选择：以稳定的选项 label 存储（兼容旧下标存档），确保同一配置生成同一规范对象。 */
function refitNormPicks(u, rawPicks) {
  const out = {};
  if (!u || !Array.isArray(u.refits) || !u.refits.length || !rawPicks || typeof rawPicks !== 'object') {
    return out;
  }
  for (let si = 0; si < u.refits.length; si += 1) {
    const slot = u.refits[si];
    if (!slot || !Array.isArray(slot.options) || !slot.options.length) continue;
    const sk = _refitSlotKey(slot);
    let rawVal;
    if (Object.prototype.hasOwnProperty.call(rawPicks, sk)) rawVal = rawPicks[sk];
    else if (sk !== slot.title && Object.prototype.hasOwnProperty.call(rawPicks, slot.title)) rawVal = rawPicks[slot.title];
    else if (Object.prototype.hasOwnProperty.call(rawPicks, String(si))) rawVal = rawPicks[String(si)];
    if (rawVal === undefined || rawVal === null) continue;

    if (slot.mode === 'multi') {
      const list = Array.isArray(rawVal) ? rawVal : [rawVal];
      const cleanIdx = [];
      for (let j = 0; j < list.length; j += 1) {
        const oi = _refitResolveOptIdx(slot, list[j]);
        if (oi < 0) continue;
        if (cleanIdx.indexOf(oi) < 0) cleanIdx.push(oi);
      }
      cleanIdx.sort(function (a, b) { return a - b; });
      if (cleanIdx.length) {
        out[sk] = cleanIdx.map(function (oi) { return slot.options[oi].label; });
      }
    } else {
      const oi = _refitResolveOptIdx(slot, rawVal);
      if (oi < 0) continue;
      const opt = slot.options[oi];
      if (!opt || opt.isDefault) continue;
      out[sk] = opt.label;
    }
  }
  return out;
}

/** 比较两个已归一化 picks 是否完全等价。 */
function _refitPicksEqual(a, b) {
  const ka = Object.keys(a || {}).sort();
  const kb = Object.keys(b || {}).sort();
  if (ka.length !== kb.length) return false;
  for (let i = 0; i < ka.length; i += 1) {
    if (ka[i] !== kb[i]) return false;
    const va = a[ka[i]];
    const vb = b[kb[i]];
    if (Array.isArray(va) || Array.isArray(vb)) {
      if (!Array.isArray(va) || !Array.isArray(vb) || va.length !== vb.length) return false;
      for (let j = 0; j < va.length; j += 1) if (va[j] !== vb[j]) return false;
    } else if (va !== vb) {
      return false;
    }
  }
  return true;
}

/** 收集某单位当前picks选中的改装项列表（含来源与效果描述）。 */
function _refitPickedItems(u, normPicks) {
  const items = [];
  if (!u || !Array.isArray(u.refits) || !normPicks) return items;
  for (let si = 0; si < u.refits.length; si += 1) {
    const slot = u.refits[si];
    if (!slot || !Array.isArray(slot.options)) continue;
    const sk = _refitSlotKey(slot);
    const v = Object.prototype.hasOwnProperty.call(normPicks, sk)
      ? normPicks[sk]
      : (sk !== slot.title ? normPicks[slot.title] : undefined);
    if (v === undefined) continue;
    const vals = Array.isArray(v) ? v : [v];
    for (let j = 0; j < vals.length; j += 1) {
      const oi = _refitResolveOptIdx(slot, vals[j]);
      if (oi < 0) continue;
      const opt = slot.options[oi];
      if (!opt) continue;
      items.push({
        slot: slot.title,
        slotKey: sk,
        scope: slot.scope || 'unit',
        scopeTarget: slot.scopeTarget || '',
        sourceLabel: slot.sourceLabel || '',
        slotIdx: si,
        optIdx: oi,
        label: opt.label,
        short: opt.short || opt.label,
        effect: opt.effect || '',
        cost: Math.max(0, Math.floor(Number(opt.cost) || 0)),
        stats: opt.stats || null,
      });
    }
  }
  return items;
}

/** 为某单位的改装选择生成唯一变体键（若全为标配则返回原名）。 */
function refitBuildKey(u, rawPicks, existingStore) {
  if (!u) return '';
  const picks = refitNormPicks(u, rawPicks);
  const items = _refitPickedItems(u, picks);
  if (!items.length) return u.name;

  const S = existingStore || readRefit();
  // 先复用已登记的同配置变体键
  const vKeys = Object.keys(S.variants);
  for (let i = 0; i < vKeys.length; i += 1) {
    const vk = vKeys[i];
    const rec = S.variants[vk];
    if (rec && rec.base === u.name && _refitPicksEqual(refitNormPicks(u, rec.picks), picks)) {
      return vk;
    }
  }

  const tagStr = items.map(function (it) { return it.short; }).join('+');
  let cand = u.name + '〔' + tagStr + '〕';
  if (!S.variants[cand]) return cand;
  let seq = 2;
  while (S.variants[u.name + '〔' + tagStr + '#' + seq + '〕']) seq += 1;
  return u.name + '〔' + tagStr + '#' + seq + '〕';
}

/** 登记变体键到 zb_refit（全标配时不写入，直接返回 u.name）。 */
function refitRegisterVariant(u, rawPicks) {
  if (!u) return '';
  const picks = refitNormPicks(u, rawPicks);
  const items = _refitPickedItems(u, picks);
  if (!items.length) return u.name;
  const S = readRefit();
  const key = refitBuildKey(u, picks, S);
  if (!S.variants[key]) {
    S.variants[key] = { base: u.name, picks: picks };
    writeRefit(S);
  }
  return key;
}

/**
 * 计算单位叠加指定改装选择后的完整单价、属性、战力与盖亚战争赐福结果。
 */
function refitCalc(u, rawPicks) {
  if (!u) return null;
  const picks = refitNormPicks(u, rawPicks);
  const pickedItems = _refitPickedItems(u, picks);
  const isRefit = pickedItems.length > 0;
  const key = isRefit ? refitBuildKey(u, picks) : u.name;

  let refitCost = 0;
  const addMap = Object.create(null);
  const pctMap = Object.create(null);

  for (let i = 0; i < pickedItems.length; i += 1) {
    const it = pickedItems[i];
    refitCost += it.cost;
    if (it.stats && typeof it.stats === 'object') {
      const sks = Object.keys(it.stats);
      for (let j = 0; j < sks.length; j += 1) {
        const k = sks[j];
        const d = it.stats[k];
        if (!d || typeof d !== 'object') continue;
        if (isFinite(Number(d.add)) && Number(d.add) !== 0) {
          addMap[k] = (addMap[k] || 0) + Number(d.add);
        }
        if (isFinite(Number(d.pct)) && Number(d.pct) !== 0) {
          pctMap[k] = (pctMap[k] || 0) + Number(d.pct);
        }
      }
    }
  }

  const baseStats = (u.stats && typeof u.stats === 'object') ? u.stats : {};
  const mergedStats = Object.assign({}, baseStats);
  const refitBonus = {};
  const statKeys = Object.keys(addMap).concat(Object.keys(pctMap));
  const seenStat = Object.create(null);
  for (let i = 0; i < statKeys.length; i += 1) {
    const k = statKeys[i];
    if (seenStat[k]) continue;
    seenStat[k] = 1;
    const baseVal = Number(baseStats[k]) || 0;
    const addVal = addMap[k] || 0;
    const pctVal = pctMap[k] || 0;
    const afterVal = Math.max(0, Math.round((baseVal + addVal) * (1 + pctVal / 100)));
    if (afterVal !== baseVal || addVal !== 0 || pctVal !== 0) {
      mergedStats[k] = afterVal;
      refitBonus[k] = {
        base: baseVal,
        after: afterVal,
        delta: afterVal - baseVal,
        add: addVal,
        pct: pctVal,
      };
    }
  }

  const refitPower = isRefit ? calcUnitPower(mergedStats) : (Number(u.power) || 0);
  const warRes = typeof gaiaWarApplyStats === 'function'
    ? gaiaWarApplyStats(mergedStats, refitPower)
    : { basePower: refitPower, power: refitPower, stats: mergedStats, bonusMap: {} };

  const basePrice = Number(u.price) || 0;
  const price = basePrice + refitCost;
  const summary = pickedItems.map(function (it) { return it.short; }).join(' / ');
  const detailSummary = pickedItems.map(function (it) { return it.slot + '：' + it.label; }).join('；');

  return {
    u: u,
    key: key,
    baseName: u.name,
    isRefit: isRefit,
    picks: picks,
    pickedItems: pickedItems,
    basePrice: basePrice,
    refitCost: refitCost,
    price: price,
    origPower: Number(u.power) || 0,
    basePower: refitPower,
    power: warRes.power,
    powerBreakdown: typeof calcUnitPowerBreakdown === 'function' ? calcUnitPowerBreakdown(warRes.stats) : null,
    rawStats: mergedStats,
    stats: warRes.stats,
    refitBonus: refitBonus,
    warBonus: warRes.bonusMap || {},
    summary: summary,
    detailSummary: detailSummary,
  };
}

/**
 * 根据任意键（原名或变体键）解析完整单位视图（单价、改装费、战力、属性、改装描述）。
 * 找不到基础单位时返回 null。
 */
function refitResolve(d, key) {
  if (!d) return null;
  const nm = clean(key);
  if (!nm) return null;
  const v = refitGetVariant(nm);
  const baseName = v ? v.base : refitBaseName(nm);
  const u = unitInIndex(d, baseName);
  if (!u) return null;
  const res = refitCalc(u, v ? v.picks : null);
  if (res && nm !== res.key && v) {
    res.key = nm;
  }
  return res;
}

/** 统计账本/购物车中同一基础单位名下所有变体的合计持有量（供唯一单位限购校验）。 */
function refitOwnedCount(map, baseName) {
  const target = clean(baseName);
  if (!target || !map || typeof map !== 'object') return 0;
  let sum = 0;
  const keys = Object.keys(map);
  for (let i = 0; i < keys.length; i += 1) {
    const k = keys[i];
    const qty = Number(map[k]) || 0;
    if (qty <= 0) continue;
    if (k === target || refitBaseName(k) === target) sum += qty;
  }
  return sum;
}

/** 清理 zb_refit 中已不再被编制、购物车、军团或对战引用的孤立变体记录。 */
function refitPrune() {
  try {
    const S = readRefit();
    const vKeys = Object.keys(S.variants);
    if (!vKeys.length) return false;
    const used = Object.create(null);
    const markMap = function (m) {
      if (!m || typeof m !== 'object') return;
      Object.keys(m).forEach(function (k) { if ((Number(m[k]) || 0) > 0) used[k] = 1; });
    };
    try { markMap(readLedger().roster); } catch (e) {}
    try { markMap(getVar('chat', VAR_CART)); } catch (e) {}
    try {
      const lg = getVar('chat', VAR_LEGIONS);
      if (lg && Array.isArray(lg.list)) {
        lg.list.forEach(function (x) {
          (x && Array.isArray(x.rows) ? x.rows : []).forEach(function (r) { if (r && r.name) used[r.name] = 1; });
        });
      }
    } catch (e) {}
    try {
      const bt = getVar('chat', VAR_BATTLE);
      if (bt && Array.isArray(bt.camps)) {
        bt.camps.forEach(function (c) {
          (c && Array.isArray(c.rows) ? c.rows : []).forEach(function (r) { if (r && r.name) used[r.name] = 1; });
        });
      }
    } catch (e) {}
    let changed = false;
    for (let i = 0; i < vKeys.length; i += 1) {
      if (!used[vKeys[i]]) {
        delete S.variants[vKeys[i]];
        changed = true;
      }
    }
    if (changed) writeRefit(S);
    return changed;
  } catch (e) { return false; }
}
