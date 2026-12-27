/* ---------- 改装前置建筑解锁系统 ----------
 * 放在 domains/refit.js 之后加载：
 *   1. 从改装选项的 effect（及 label）自动解析前置建筑声明：
 *      - 「前置：已建成旧北柴。」（截图格式）
 *      - 「前置建筑：已建成A、B」「需建成旧北柴 Lv.2」「前置=旧北柴」等
 *   2. 实时检查玩家当前编制中是否已建成对应建筑（及等级是否达标）
 *   3. 包装 refitNormPicks：引擎侧硬拦截未解锁改装，无法混入方案、购物车或结算
 *   4. 包装 refitCalc：为 u.refits 每个选项刷新 reqs / locked / missingReqs 供面板展示
 */

function _refitNormBuildingKey(s) {
  return String(s || '')
    .replace(/[\s·•\-_—–、，,。；;：:（）()【】\[\]「」『』《》]/g, '')
    .toLowerCase();
}

function _refitParseReqSeg(rawSeg) {
  let seg = clean(rawSeg);
  if (!seg) return null;
  seg = seg.replace(/^(?:已建成|建成|已建造|建造|已拥有|拥有|需建成|需拥有|需要建成|需要拥有|需要|需)\s*/, '');
  seg = seg.replace(/[。；;，,]+$/, '').trim();
  if (!seg) return null;

  let level = 1;
  const lvM = /(?:[（(]?\s*(?:Lv\.?|LV\.?|等级)\s*([0-9]+)\s*[）)]?|[（(]?\s*([0-9]+)\s*级\s*[）)]?)$/.exec(seg);
  if (lvM) {
    const lv = Math.floor(Number(lvM[1] || lvM[2]) || 1);
    if (isFinite(lv) && lv > 1) level = lv;
    seg = clean(seg.slice(0, lvM.index));
  }
  seg = seg.replace(/^(?:建筑|地标建筑|地标)\s*/, '').replace(/[「」『』《》"']/g, '').trim();
  if (!seg) return null;
  return { name: seg, level: level };
}

/**
 * 从改装选项解析前置建筑要求列表：[{ name: '旧北柴', level: 1 }, ...]
 */
function parseRefitBuildingReqs(opt) {
  if (!opt || typeof opt !== 'object') return [];
  const sources = [];
  if (opt.prereq) sources.push(String(opt.prereq));
  if (opt.effect) sources.push(String(opt.effect));
  if (opt.label) sources.push(String(opt.label));
  if (!sources.length) return [];

  const reqs = [];
  const seen = Object.create(null);
  const addList = function (rawList) {
    const parts = String(rawList || '').split(/[、，,+＋&＆]|(?:\s*(?:与|和|及)\s*)/);
    for (let i = 0; i < parts.length; i += 1) {
      const r = _refitParseReqSeg(parts[i]);
      if (!r) continue;
      const k = _refitNormBuildingKey(r.name);
      if (!k || seen[k]) continue;
      seen[k] = 1;
      reqs.push(r);
    }
  };

  // 匹配：前置：已建成旧北柴。 / 前置建筑：旧北柴 / 前置=旧北柴 / 需建成旧北柴。
  const re1 = /(?:前置(?:建筑|条件)?|需要建筑|解锁条件)\s*[：:=]\s*([^。；;\n|]+)/g;
  const re2 = /(?:需(?:要)?(?:先)?(?:建成|建造|拥有))\s*[：:=]?\s*([^。；;\n|]+)/g;

  for (let sIdx = 0; sIdx < sources.length; sIdx += 1) {
    const txt = sources[sIdx];
    let m;
    re1.lastIndex = 0;
    while ((m = re1.exec(txt))) {
      addList(m[1]);
    }
    if (!reqs.length) {
      re2.lastIndex = 0;
      while ((m = re2.exec(txt))) {
        addList(m[1]);
      }
    }
  }
  return reqs;
}

/**
 * 读取当前玩家已拥有的建筑清单（返回 normKey -> { name, qty, level }）
 */
function _refitOwnedBuildingsMap() {
  const map = Object.create(null);
  const put = function (name, qty, level) {
    if (!name || !(Number(qty) > 0)) return;
    const k = _refitNormBuildingKey(name);
    if (!k) return;
    const prev = map[k];
    const lv = Math.max(1, Math.floor(Number(level) || 1));
    if (!prev) map[k] = { name: name, qty: Number(qty), level: lv };
    else {
      prev.qty += Number(qty);
      if (lv > prev.level) prev.level = lv;
    }
  };

  // 优先走 groupBuildings()（包含建筑等级与自定义/世界书建筑）
  try {
    if (typeof groupBuildings === 'function') {
      const bs = groupBuildings();
      if (Array.isArray(bs)) {
        for (let i = 0; i < bs.length; i += 1) {
          const b = bs[i];
          if (b && b.name && Number(b.qty) > 0) put(b.name, b.qty, b.level || 1);
        }
      }
    }
  } catch (e) {}

  // 兜底扫编制 roster（即使某建筑尚未被归入集团或索引未就绪，只要编制里有就算已建成）
  try {
    if (typeof readLedger === 'function') {
      const L = readLedger();
      const roster = (L && L.roster) || {};
      const g = typeof readGroup === 'function' ? readGroup() : null;
      const ks = Object.keys(roster);
      for (let i = 0; i < ks.length; i += 1) {
        const rawKey = ks[i];
        const qty = Number(roster[rawKey]) || 0;
        if (!(qty > 0)) continue;
        const base = typeof refitBaseName === 'function' ? refitBaseName(rawKey) : rawKey;
        const lv = (g && typeof groupLevelOf === 'function') ? groupLevelOf(g, base) : 1;
        put(base, qty, lv);
      }
    }
  } catch (e) {}

  return map;
}

/**
 * 检查单个改装选项的前置建筑是否已满足。
 */
function refitCheckOptPrereq(opt, ownedMap) {
  const reqs = parseRefitBuildingReqs(opt);
  if (!reqs.length) return { ok: true, reqs: [], missing: [] };
  const owned = ownedMap || _refitOwnedBuildingsMap();
  const missing = [];
  for (let i = 0; i < reqs.length; i += 1) {
    const r = reqs[i];
    const k = _refitNormBuildingKey(r.name);
    const hit = owned[k];
    if (!hit || !(hit.qty > 0)) {
      missing.push({ name: r.name, level: r.level, haveLevel: 0 });
    } else if (hit.level < r.level) {
      missing.push({ name: r.name, level: r.level, haveLevel: hit.level });
    }
  }
  return { ok: missing.length === 0, reqs: reqs, missing: missing };
}

function _refitAnnotateUnitPrereqs(u, ownedMap) {
  if (!u || !Array.isArray(u.refits) || !u.refits.length) return;
  const owned = ownedMap || _refitOwnedBuildingsMap();
  for (let si = 0; si < u.refits.length; si += 1) {
    const sl = u.refits[si];
    if (!sl || !Array.isArray(sl.options)) continue;
    for (let oi = 0; oi < sl.options.length; oi += 1) {
      const opt = sl.options[oi];
      if (!opt || typeof opt !== 'object') continue;
      const st = refitCheckOptPrereq(opt, owned);
      opt.reqs = st.reqs;
      opt.locked = !st.ok;
      opt.missingReqs = st.missing;
    }
  }
}

/* ---------- 包装 refitNormPicks：过滤未解锁的前置建筑改装 ---------- */
const _origRefitNormPicksPrereq = refitNormPicks;
refitNormPicks = function (u, rawPicks) {
  const out = _origRefitNormPicksPrereq(u, rawPicks);
  if (!u || !Array.isArray(u.refits) || !u.refits.length) return out;
  const ks = Object.keys(out);
  if (!ks.length) return out;

  const owned = _refitOwnedBuildingsMap();
  const slotByKey = Object.create(null);
  for (let si = 0; si < u.refits.length; si += 1) {
    const sl = u.refits[si];
    if (!sl) continue;
    const sk = typeof _refitSlotKey === 'function' ? _refitSlotKey(sl) : sl.title;
    slotByKey[sk] = sl;
  }

  for (let i = 0; i < ks.length; i += 1) {
    const sk = ks[i];
    const sl = slotByKey[sk];
    if (!sl || !Array.isArray(sl.options)) continue;
    const val = out[sk];
    if (Array.isArray(val)) {
      const kept = val.filter(function (lbl) {
        const opt = sl.options.find(function (o) { return o && o.label === lbl; });
        return !opt || refitCheckOptPrereq(opt, owned).ok;
      });
      if (kept.length) out[sk] = kept;
      else delete out[sk];
    } else {
      const opt = sl.options.find(function (o) { return o && o.label === val; });
      if (opt && !refitCheckOptPrereq(opt, owned).ok) delete out[sk];
    }
  }
  return out;
};

/* ---------- 包装 refitCalc：每次计算/预览/详情同步刷新锁定状态 ---------- */
const _origRefitCalcPrereq = refitCalc;
refitCalc = function (u, rawPicks) {
  if (u && Array.isArray(u.refits) && u.refits.length) {
    _refitAnnotateUnitPrereqs(u);
  }
  return _origRefitCalcPrereq(u, rawPicks);
};
