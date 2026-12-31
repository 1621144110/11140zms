/* ====================== 个人定制（义体改造） ====================== */
// ====================== 个人定制（义体改造） ======================

const VAR_AUG = 'zb_aug';
const AUG_SLOTS = [
  { key: 'head', name: '头部', hint: '额皮质 / 内耳 / 神经接口' },
  { key: 'eye', name: '眼部', hint: '光学义眼 / 视觉皮层' },
  { key: 'torso', name: '躯干', hint: '骨架 / 皮肤 / 内脏' },
  { key: 'arms', name: '双臂', hint: '义肢 / 手部模块' },
  { key: 'legs', name: '双腿', hint: '腿部义体 / 肌腱' },
  { key: 'circ', name: '循环', hint: '血液 / 免疫 / 代谢' },
];
const AUG_SLOT_CAP = 2;
const AUG_SLOT_KEYS = AUG_SLOTS.map(function (x) { return x.key; });
const AUG_TIERS = [
  { id: 1, name: '普通', stage: 0, price: 150000, mat: 5 },
  { id: 2, name: '精良', stage: 2, price: 500000, mat: 12 },
  { id: 3, name: '尖端', stage: 4, price: 1500000, mat: 25 },
  { id: 4, name: '神话', stage: 6, price: 4000000, mat: 50 },
];
const AUG_STAT_PRICE = 20000;
const AUG_POOL_MAX = 12;
const AUG_LOG_MAX = 40;
const AUG_SCAN_MIN = 3;
const AUG_SCAN_MAX = 4;

/* ====================== 世界书义体库（v4.9.0，共用个人定制读取口） ======================
   义体不再内置任何预设条目：全部可选义体均由「个人定制共用世界书读取口」从全局世界书读取。
   - 条目识别（不误伤同书内的名器 / 性奴淫纹 / 规则条目）：
     1) comment 含「义体」（例：`义体-头部-量子神经超频矩阵` / `头部义体-xxx`），或
     2) 正文含 `<aug_setting>` / `<cyber_setting>`，或
     3) 正文同时写有明确的 `槽位：` 与 `属性：`（且不包含名器 / 淫纹 / 规则特征）。
   - 解析模板详见 `docs/义体模板.txt`；装配/拆下后按 uid 精确同步世界书蓝灯开关。 */

const AUG_SLOT_ALIAS = {};
[
  ['head', ['head', '头部', '头', '颅脑', '大脑', '脑部', '脑', '神经', '额皮质']],
  ['eye', ['eye', '眼部', '眼', '双目', '视觉', '义眼', '瞳', '光学义眼']],
  ['torso', ['torso', '躯干', '胸', '胸腔', '腹', '脊椎', '骨骼', '内脏', '皮肤']],
  ['arms', ['arms', '双臂', '手臂', '手部', '臂部', '上肢', '手', '臂', '义肢']],
  ['legs', ['legs', '双腿', '腿部', '下肢', '腿', '义腿', '脚', '足部']],
  ['circ', ['circ', '循环', '血液', '代谢', '免疫', '心脏', '内分泌', '血管']],
].forEach(function (row) {
  row[1].forEach(function (a) { AUG_SLOT_ALIAS[a] = row[0]; });
});

let AUG_DB = null;
let AUG_MAP = {};
let AUG_SYNC_T = 0;

function augSlotKey(text) {
  let s = clean(text).split(/[，,。;；|｜/]/)[0].replace(/^[【\[（(]+|[】\]）)]+$/g, '');
  s = s.replace(/[\s·・.．_＿\-—:：]+$/g, '').replace(/义体$/, '').trim();
  if (!s) return '';
  if (AUG_SLOT_ALIAS[s.toLowerCase()]) return AUG_SLOT_ALIAS[s.toLowerCase()];
  if (AUG_SLOT_ALIAS[s]) return AUG_SLOT_ALIAS[s];
  s = s.replace(/[部类种槽位]+$/g, '');
  return AUG_SLOT_ALIAS[s.toLowerCase()] || AUG_SLOT_ALIAS[s] || '';
}

function augTierParse(text) {
  const s = clean(text);
  if (!s) return 1;
  if (/神话|4/.test(s)) return 4;
  if (/尖端|3/.test(s)) return 3;
  if (/精良|2/.test(s)) return 2;
  return 1;
}

function augStatsParse(body) {
  const out = {};
  const text = String(body == null ? '' : body).replace(/\r\n/g, '\n');
  const lines = text.split('\n');
  const scopeLines = [];
  let inStat = false;
  lines.forEach(function (raw) {
    const t = String(raw || '').trim();
    if (!t) { inStat = false; return; }
    const m = /^[-*·•\s#>*【]*(?:属性加成|属性|加成)\s*[:：]\s*(.*)$/.exec(t);
    if (m) {
      inStat = true;
      if (m[1]) scopeLines.push(m[1]);
      return;
    }
    if (/^[一二三四五六七八九十]+[、.．]/.test(t) || /^[-*·•\s#>*【]*(?:名称|名字|槽位|部位|品级|档位|阶级|等级|套装名称|所属套装|套装|安装体感|体感|描述|简介|效果)/.test(t)) {
      inStat = false;
      return;
    }
    if (inStat) scopeLines.push(t);
  });
  const src = scopeLines.length ? scopeLines.join('\n') : text;
  const re = new RegExp('(' + STAT_ORDER.join('|') + ')\\s*[：:+＋]?\\s*\\+?(\\d+)', 'g');
  let got = 0;
  let m;
  while ((m = re.exec(src)) !== null) {
    if (got >= 3) break;
    const k = m[1];
    const v = Math.round(Number(m[2]));
    if (!isFinite(v) || !(v > 0) || out[k] != null) continue;
    out[k] = Math.min(200, v);
    got += 1;
  }
  return out;
}

function augDescParse(body) {
  const lines = String(body == null ? '' : body).replace(/\r\n/g, '\n').split('\n');
  const out = [];
  let sec = '';
  for (let i = 0; i < lines.length; i += 1) {
    const t = String(lines[i] || '').trim();
    if (!t || /^<\/?[A-Za-z_][^<>]*>$/.test(t)) continue;
    const hm = /^(?:[一二三四五六七八九十]+[、.．]\s*)?(安装体感|体感|简介|描述|效果与描写方向|描写方向|效果)\s*[:：]?\s*(.*)$/.exec(t);
    if (hm) {
      const h = hm[1];
      if (/安装体感|体感|简介|描述/.test(h)) {
        sec = 'feel';
        if (hm[2]) out.push(clean(hm[2]));
      } else {
        if (out.length) break;
        sec = 'other';
        if (hm[2]) out.push(clean(hm[2]));
      }
      continue;
    }
    if (/^[一二三四五六七八九十]+[、.．]/.test(t) || /^【/.test(t)) {
      if (out.length) break;
      sec = '';
      continue;
    }
    if (/^[-*·•\s#>*【]*(?:名称|名字|槽位|部位|品级|档位|阶级|等级|套装名称|所属套装|套装|属性加成|属性|加成)\s*[:：]/.test(t)) continue;
    if (sec === 'feel' || !sec) out.push(t.replace(/^[-*·•]\s*/, ''));
    if (out.join(' ').length >= 140) break;
  }
  return clean(out.join(' ')).slice(0, 140);
}

function augDocItem(e, book, bi) {
  const comment = clean((e && (e.comment || e.name)) || '');
  const content = String((e && e.content) || '').replace(/\r\n/g, '\n');
  if (!comment && !content.trim()) return null;
  if (/<(?:crest|pillar)_setting>/i.test(content) || /淫纹|名器|写作规则|绝对协议/.test(comment)) return null;
  if (/^(?:龙阳)?天柱/.test(comment) || /<(?:phallus|semen|func|pillar)_/i.test(content)) return null;

  const lines = content.split('\n');
  const pickLine = function (lbl) {
    const re = new RegExp('^\\s*[-*·•#>*【]*(?:' + lbl + ')\\s*[:：]\\s*(.+)$');
    for (let i = 0; i < lines.length; i += 1) {
      const m = re.exec(lines[i]);
      if (m) return clean(m[1]);
    }
    return '';
  };

  const slotLine = pickLine('槽位|部位');
  const stats = augStatsParse(content);
  const hasStats = Object.keys(stats).length > 0;
  const hasTag = /<(?:aug|cyber)_setting>/i.test(content);
  const hasCommentSig = /义体/.test(comment);
  if (!hasCommentSig && !hasTag && !(slotLine && hasStats)) return null;

  let slot = augSlotKey(slotLine);
  let tierHint = pickLine('品级|档位|阶级|等级');
  const parts = comment.split(/[-—·・|｜/]+/).map(clean).filter(Boolean);
  if (!slot) {
    for (let i = 0; i < parts.length; i += 1) {
      const k = augSlotKey(parts[i]);
      if (k) { slot = k; break; }
    }
  }
  if (!slot) return null;

  if (!tierHint) {
    for (let i = 0; i < parts.length; i += 1) {
      if (/^(普通|精良|尖端|神话|[1-4])$/.test(parts[i])) { tierHint = parts[i]; break; }
    }
  }
  const tier = augTierParse(tierHint);

  let name = pickLine('名称|名字').replace(/^[<【](.*)[>】]$/, '$1');
  if (!name) {
    const tm = /^\s*<([^<>\n]{1,40})>\s*$/m.exec(content);
    if (tm && !/^(?:aug|cyber)_setting$/i.test(clean(tm[1]))) name = clean(tm[1]);
  }
  if (!name && parts.length) {
    let tail = parts[parts.length - 1];
    if (tail === '义体' && parts.length > 1) tail = parts[parts.length - 2];
    tail = tail.replace(/^义体/, '');
    if (!augSlotKey(tail)) name = clean(tail);
  }
  name = clean(name).slice(0, 24);
  if (!name || !hasStats) return null;

  let setName = pickLine('套装名称|所属套装|套装')
    .replace(/^[【《<\[（(]+|[】》>\]）)]+$/g, '')
    .trim();
  if (/^(?:无|暂无|没有|none|-|—)$/i.test(setName)) setName = '';
  if (!setName) {
    const sm = /义体\s*套装\s*(?:第\s*)?[一二三四五六七八九十\d]*\s*套?\s*[·・.．:：]\s*([^-—]+)/.exec(comment)
      || /第\s*[一二三四五六七八九十\d]+\s*套\s*[·・.．:：]\s*([^-—]+)/.exec(comment);
    if (sm) setName = clean(sm[1]);
  }
  setName = clean(setName).slice(0, 32);

  const uid = e && e.uid != null ? Number(e.uid) : null;
  return {
    id: '',
    uid: uid,
    book: clean(book),
    off: !!(e && e.enabled === false),
    slot: slot,
    tier: tier,
    name: name,
    set: setName,
    setName: setName,
    stats: stats,
    desc: augDescParse(content),
    body: content,
  };
}

function augBuild(perBook) {
  const slots = {};
  AUG_SLOT_KEYS.forEach(function (k) { slots[k] = []; });
  const sets = [];
  const setMap = {};
  const idx = wbBuildIndex(perBook, 'awb_', augDocItem, function (it) {
    if (slots[it.slot]) slots[it.slot].push(it);
    if (it.set) {
      if (!setMap[it.set]) {
        setMap[it.set] = { key: it.set, name: it.setName || it.set, ids: [] };
        sets.push(setMap[it.set]);
      }
      setMap[it.set].ids.push(it.id);
    }
  });
  return { v: 1, books: idx.books, slots: slots, items: idx.items, sets: sets, total: idx.items.length, at: Date.now(), map: idx.map };
}

function augDbInfo() {
  if (!AUG_DB) return { loaded: false, books: [], total: 0, sets: 0, slots: {} };
  const sc = {};
  AUG_SLOT_KEYS.forEach(function (k) { sc[k] = (AUG_DB.slots[k] || []).length; });
  return { loaded: true, books: AUG_DB.books.slice(), total: AUG_DB.total, sets: (AUG_DB.sets || []).length, slots: sc };
}

function augIngest(perBook, doSync) {
  const db = augBuild(perBook);
  AUG_DB = db;
  AUG_MAP = db.map;
  if (doSync && db.total) augSyncSoon({});
  return augDbInfo();
}

function augFindCatalog(id) {
  const k = clean(id);
  return (k && AUG_MAP[k]) ? AUG_MAP[k] : null;
}

function augCatalogRow(p, ownedNames) {
  const td = augTierDef(p.tier);
  const it = { name: p.name, slot: p.slot, tier: p.tier, stats: p.stats, desc: p.desc };
  const owned = !!(ownedNames && ownedNames[p.name]);
  return {
    id: p.id, uid: p.uid, book: p.book, name: p.name, slot: p.slot, slotName: augSlotName(p.slot),
    set: p.set || '', setName: p.setName || p.set || '',
    tier: p.tier, tierName: td.name,
    statsText: augItemStats(it), statSum: augStatSum(it),
    desc: p.desc, price: augPrice(it), needMat: td.mat, needStage: td.stage,
    tierOpen: td.id <= augUnlockTier(), owned: owned, off: !!p.off && !owned,
  };
}

function augPresets(slotKey) {
  const k = clean(slotKey);
  if (!AUG_DB) return [];
  const a = augRead();
  const owned = {};
  AUG_SLOT_KEYS.forEach(function (s) {
    (a.slots[s] || []).forEach(function (x) { owned[x.name] = 1; });
  });
  const src = k ? (AUG_DB.slots[k] || []) : AUG_DB.items;
  return src.map(function (p) { return augCatalogRow(p, owned); });
}

function augInstallPreset(itemId, matName, couponRate) {
  const p = augFindCatalog(itemId);
  if (!p) return { ok: false, msg: AUG_DB ? '已载入的世界书中未找到该义体条目。' : '尚未载入个人定制世界书，请先于共用读取口载入。' };
  const a = augRead();
  let dup = false;
  AUG_SLOT_KEYS.forEach(function (k) {
    (a.slots[k] || []).forEach(function (x) { if (x.name === p.name) dup = true; });
  });
  if (dup) return { ok: false, msg: '「' + p.name + '」已装配于当前档案，请更换条目。' };
  const it = augItemNorm(p, p.slot);
  if (!it) return { ok: false, msg: '该义体条目的字段解析异常，请检查槽位与属性格式。' };
  it.id = p.id;
  const r = augBuy(a, it, matName, couponRate);
  if (!r.ok) return r;
  augWrite(a);
  augSyncSoon({});
  return { ok: true, item: r.item, price: r.price, mat: r.mat, n: r.n, testMode: !!r.testMode, state: augState() };
}

function augByBook() {
  const out = {};
  if (!AUG_DB) return out;
  AUG_DB.items.forEach(function (it) {
    const b = clean(it.book);
    if (!b || it.uid == null) return;
    if (!out[b]) out[b] = {};
    out[b][it.uid] = 1;
  });
  return out;
}

function augWanted(a) {
  const out = {};
  const bag = a || augRead();
  if (!AUG_DB) return out;
  AUG_SLOT_KEYS.forEach(function (k) {
    ((bag && bag.slots && bag.slots[k]) || []).forEach(function (it) {
      let bk = clean(it.book);
      let u = it.uid != null ? Number(it.uid) : null;
      if ((u == null || !bk) && AUG_DB.items.length) {
        const hit = AUG_DB.items.filter(function (x) { return x.slot === k && x.name === it.name; })[0];
        if (hit) { bk = clean(hit.book); u = hit.uid != null ? Number(hit.uid) : null; }
      }
      if (!bk || u == null) return;
      if (!out[bk]) out[bk] = {};
      out[bk][u] = 1;
    });
  });
  return out;
}

function augAuto(v) {
  if (v === undefined) { try { return readSettings().augAuto !== false; } catch (e) { return true; } }
  try {
    const S = readSettings();
    S.augAuto = !!v;
    writeSettings(S);
  } catch (e) { swallow('invariant', '读写聊天变量', e); }
  return !!v;
}

function augTest(v) {
  if (typeof gaiaTestMode === 'function') return gaiaTestMode(v);
  if (v === undefined) { try { return readSettings().augTest === true; } catch (e) { return false; } }
  try {
    const S = readSettings();
    S.augTest = !!v;
    S.gaiaTest = !!v;
    writeSettings(S);
  } catch (e) { swallow('invariant', '读写聊天变量', e); }
  return !!v;
}

async function augSync(opts) {
  return customWbSyncDomain(opts, function () { return augAuto(); }, augByBook, augWanted, '义体');
}

function augSyncSoon(opts) {
  try { if (AUG_SYNC_T) clearTimeout(AUG_SYNC_T); } catch (e) { AUG_SYNC_T = 0; }
  AUG_SYNC_T = setTimeout(function () {
    AUG_SYNC_T = 0;
    try {
      const p = augSync(opts || {});
      if (p && typeof p.catch === 'function') p.catch(function (e) { swallow('noisy', '同步义体世界书开关', e); });
    } catch (e) { swallow('noisy', '同步义体世界书开关', e); }
  }, 260);
  return { ok: true, queued: true };
}

async function augLoad(names) {
  const r = await customWbLoad(names, { syncScope: 'aug' });
  if (!r || !r.ok) return r;
  return { ok: true, db: augDbInfo(), state: augState(), tips: r.tips };
}

async function augEnsure(opts) {
  const force = !!(opts && opts.force);
  if (!force && AUG_DB) {
    const needAuto = typeof customWbNeedsRefresh === 'function' && customWbNeedsRefresh(AUG_DB.books);
    if (!needAuto) return { ok: true, cached: true, db: augDbInfo(), state: augState() };
  }
  const r = await customWbEnsure({ force: force, syncScope: 'aug' });
  if (!r || !r.ok) return { ok: false, need: !!(r && r.need), msg: (r && r.msg) || '尚未载入个人定制世界书', db: augDbInfo(), state: augState() };
  return { ok: true, cached: !!r.cached, db: augDbInfo(), state: augState() };
}

// 槽位总容量
function augCapMax() { return AUG_SLOT_KEYS.length * AUG_SLOT_CAP; }

function augTierDef(tier) {
  const i = clamp((Math.round(Number(tier)) || 1) - 1, 0, AUG_TIERS.length - 1);
  return AUG_TIERS[i];
}

function augSlotName(key) {
  const d = AUG_SLOTS.filter(function (x) { return x.key === key; })[0];
  return d ? d.name : String(key || '');
}

// 现在能装到第几档：普通永远能装，其余跟着星球改造阶段放行
function augUnlockTier(g) {
  const gg = g || readGaia();
  if (!gg || !gaiaNamed(gg)) return 1;
  const st = gaiaEpochOf(gg);
  if (st >= 6) return 4;
  if (st >= 4) return 3;
  if (st >= 2) return 2;
  return 1;
}

function augDefault() {
  const slots = {};
  AUG_SLOT_KEYS.forEach(function (k) { slots[k] = []; });
  return { v: 1, slots: slots, pool: [], log: [], scanAt: 0 };
}

// 一件义体收成固定形状；认不出来的直接丢掉（副模型会瞎编槽位和属性名）
function augItemNorm(src, slotKey) {
  if (!src || typeof src !== 'object') return null;
  const name = clean(src.name);
  if (!name) return null;
  let slot = '';
  if (AUG_SLOT_KEYS.indexOf(src.slot) >= 0) slot = src.slot;
  else if (AUG_SLOT_KEYS.indexOf(slotKey) >= 0) slot = slotKey;
  if (!slot) return null;
  const tier = augTierDef(src.tier).id;
  const stats = {};
  const raw = (src.stats && typeof src.stats === 'object') ? src.stats : {};
  let got = 0;
  STAT_ORDER.forEach(function (k) {
    if (got >= 3) return;
    const v = Math.round(Number(raw[k]));
    if (!isFinite(v) || !(v > 0)) return;
    stats[k] = Math.min(200, v);
    got += 1;
  });
  if (!got) return null;
  const uid = Number(src.uid);
  return {
    id: clean(src.id) || ('a' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6)),
    uid: (src.uid != null && isFinite(uid)) ? uid : null,
    book: clean(src.book).slice(0, 80),
    name: name.slice(0, 24),
    slot: slot,
    tier: tier,
    set: clean(src.set).slice(0, 32),
    stats: stats,
    desc: clean(src.desc).slice(0, 140),
    tag: GAIA_TAGS.indexOf(src.tag) >= 0 ? src.tag : '',
    mat: clean(src.mat).slice(0, 40),
    matN: Math.max(0, Number(src.matN) || 0),
    at: Number(src.at) || 0,
  };
}

function augRead() {
  const a = augDefault();
  const raw = getVar('chat', VAR_AUG);
  if (!raw || typeof raw !== 'object') return a;
  const rawSlots = (raw.slots && typeof raw.slots === 'object') ? raw.slots : {};
  AUG_SLOT_KEYS.forEach(function (k) {
    const arr = Array.isArray(rawSlots[k]) ? rawSlots[k] : [];
    const out = [];
    arr.forEach(function (it) {
      if (out.length >= AUG_SLOT_CAP) return;
      const o = augItemNorm(it, k);
      if (o) { o.slot = k; out.push(o); }
    });
    a.slots[k] = out;
  });
  const pool = Array.isArray(raw.pool) ? raw.pool : [];
  pool.forEach(function (it) {
    if (a.pool.length >= AUG_POOL_MAX) return;
    const o = augItemNorm(it, '');
    if (o) a.pool.push(o);
  });
  a.log = Array.isArray(raw.log) ? raw.log.slice(0, AUG_LOG_MAX) : [];
  a.scanAt = Number(raw.scanAt) || 0;
  return a;
}

function augWrite(a) { setVar('chat', VAR_AUG, a); }

function augLog(a, msg) {
  a.log.unshift({ at: Date.now(), msg: String(msg || '') });
  if (a.log.length > AUG_LOG_MAX) a.log.length = AUG_LOG_MAX;
}

function augStatSum(it) {
  let n = 0;
  STAT_ORDER.forEach(function (k) { n += Number(it && it.stats ? it.stats[k] : 0) || 0; });
  return n;
}

// 价钱 = 品级底价 + 每点属性加价。副模型只编名字和属性，价钱这里算，免得它随手写个零
function augPrice(it) {
  if (!it) return 0;
  return Math.round((augTierDef(it.tier).price + augStatSum(it) * AUG_STAT_PRICE) / 1000) * 1000;
}

// 九项加成合计。只累加有值的项
function augTotals(a) {
  const stats = {};
  let bonus = 0, worn = 0, value = 0;
  AUG_SLOT_KEYS.forEach(function (k) {
    (a.slots[k] || []).forEach(function (it) {
      if (!it) return;
      worn += 1;
      value += augPrice(it);
      STAT_ORDER.forEach(function (sk) {
        const v = Number(it.stats[sk]) || 0;
        if (!(v > 0)) return;
        stats[sk] = (stats[sk] || 0) + v;
        bonus += v;
      });
    });
  });
  return { stats: stats, bonus: bonus, worn: worn, value: value };
}

function augFindPool(a, id) {
  for (let i = 0; i < a.pool.length; i += 1) if (a.pool[i].id === id) return i;
  return -1;
}

function augFreeSlot(a, key) {
  const arr = a.slots[key] || [];
  return arr.length >= AUG_SLOT_CAP ? -1 : arr.length;
}

function augItemStats(it) {
  const parts = [];
  STAT_ORDER.forEach(function (k) {
    const v = Number(it && it.stats ? it.stats[k] : 0) || 0;
    if (v > 0) parts.push(k + ' +' + fmtMoney(v));
  });
  return parts.join('　');
}

function augItemLine(it, withDesc) {
  if (!it) return '';
  let line = '[' + augTierDef(it.tier).name + '] ' + it.name + '（' + augSlotName(it.slot) + '）' + augItemStats(it);
  if (withDesc && clean(it.desc)) line += '：' + clean(it.desc);
  return line;
}

function augOwnedNames(a) {
  const owned = {};
  AUG_SLOT_KEYS.forEach(function (k) {
    ((a && a.slots && a.slots[k]) || []).forEach(function (x) {
      if (x && x.name) owned[x.name] = 1;
    });
  });
  return owned;
}

function augSetFind(key) {
  const k = clean(key);
  if (!k || !AUG_DB || !Array.isArray(AUG_DB.sets)) return null;
  for (let i = 0; i < AUG_DB.sets.length; i += 1) {
    if (AUG_DB.sets[i].key === k || AUG_DB.sets[i].name === k) return AUG_DB.sets[i];
  }
  return null;
}

function augStatsLine(stats) {
  const parts = [];
  STAT_ORDER.forEach(function (k) {
    const v = Number(stats && stats[k]) || 0;
    if (v > 0) parts.push(k + ' +' + fmtMoney(v));
  });
  return parts.join('　');
}

function augSetInspect(s, a, maxTier, mats, money, testMode) {
  const ownedMap = augOwnedNames(a);
  const items = [];
  const remain = [];
  const totalStats = {};
  (s.ids || []).forEach(function (id) {
    const p = augFindCatalog(id);
    if (!p) return;
    const td = augTierDef(p.tier);
    const owned = !!ownedMap[p.name];
    const row = {
      id: p.id, name: p.name, slot: p.slot, slotName: augSlotName(p.slot),
      tier: p.tier, tierName: td.name, statsText: augItemStats(p),
      price: augPrice(p), needMat: td.mat, needStage: td.stage,
      tierOpen: td.id <= maxTier, owned: owned, off: !!p.off && !owned,
    };
    items.push(row);
    if (!owned) remain.push(p);
    STAT_ORDER.forEach(function (sk) {
      const v = Number(p.stats && p.stats[sk]) || 0;
      if (v > 0) totalStats[sk] = (totalStats[sk] || 0) + v;
    });
  });
  const ownedCount = items.length - remain.length;
  const all = items.length > 0 && remain.length === 0;

  const needSlots = {};
  remain.forEach(function (p) { needSlots[p.slot] = (needSlots[p.slot] || 0) + 1; });
  let slotOk = true;
  let slotWhy = '';
  Object.keys(needSlots).forEach(function (sk) {
    if (!slotOk) return;
    const free = AUG_SLOT_CAP - ((a.slots && a.slots[sk]) || []).length;
    if (needSlots[sk] > free) {
      slotOk = false;
      slotWhy = '「' + augSlotName(sk) + '」槽位空余不足（需 ' + needSlots[sk] + '，剩 ' + free + '）';
    }
  });

  let tierOk = true;
  let tierWhy = '';
  remain.forEach(function (p) {
    if (!tierOk) return;
    const td = augTierDef(p.tier);
    if (td.id > maxTier) {
      tierOk = false;
      tierWhy = '「' + p.name + '」需' + gaiaGateText(td.stage) + '才开放';
    }
  });

  const totalPrice = remain.reduce(function (sum, p) { return sum + augPrice(p); }, 0);
  const totalMat = remain.reduce(function (sum, p) { return sum + augTierDef(p.tier).mat; }, 0);
  const moneyOk = money >= totalPrice;
  const matAnyOk = totalMat <= 0 || (mats || []).some(function (m) { return Number(m.n) >= totalMat; });

  let canInstall = false;
  let why = '';
  if (all) {
    why = '已全套植入';
  } else if (!items.length) {
    why = '套装内暂无可用义体条目';
  } else if (testMode) {
    canInstall = slotOk;
    if (!slotOk) why = slotWhy;
  } else {
    if (!slotOk) why = slotWhy;
    else if (!tierOk) why = tierWhy;
    else if (!matAnyOk) why = '仓库材料不足，整套需材料 ×' + fmtQty(totalMat);
    else if (!moneyOk) why = '余额不足，还需 ' + fmtMoney(totalPrice) + ' CR';
    canInstall = slotOk && tierOk && matAnyOk && moneyOk;
  }

  return {
    key: s.key,
    name: s.name,
    count: items.length,
    owned: ownedCount,
    remain: remain.length,
    all: all,
    items: items,
    stats: totalStats,
    statsText: augStatsLine(totalStats),
    totalPrice: testMode ? 0 : totalPrice,
    totalMat: testMode ? 0 : totalMat,
    rawPrice: totalPrice,
    rawMat: totalMat,
    slotOk: slotOk,
    tierOk: tierOk,
    moneyOk: moneyOk,
    matAnyOk: matAnyOk,
    canInstall: canInstall,
    why: why,
  };
}

// 面板要的全部数据
function augState() {
  const a = augRead();
  const g = readGaia();
  const maxTier = augUnlockTier(g);
  const testMode = augTest();
  const tot = augTotals(a);
  let mats = [];
  try { mats = gaiaMatList(); } catch (e) { mats = []; }
  let money = 0;
  try { money = readLedger().money; } catch (e) { money = 0; }
  const slots = AUG_SLOTS.map(function (d) {
    const arr = a.slots[d.key] || [];
    return {
      key: d.key, name: d.name, hint: d.hint, cap: AUG_SLOT_CAP,
      items: arr.map(function (it) {
        return Object.assign({}, it, { price: augPrice(it), statSum: augStatSum(it), statsText: augItemStats(it) });
      }),
    };
  });
  const pool = a.pool.map(function (it) {
    const td = augTierDef(it.tier);
    return {
      id: it.id, name: it.name, slot: it.slot, tier: it.tier,
      tierName: td.name, slotName: augSlotName(it.slot),
      stats: it.stats, statSum: augStatSum(it), statsText: augItemStats(it), price: augPrice(it),
      desc: it.desc, needMat: td.mat, needStage: td.stage,
      tierOpen: td.id <= maxTier, slotFree: augFreeSlot(a, it.slot) >= 0,
    };
  });
  const sets = (AUG_DB && Array.isArray(AUG_DB.sets) ? AUG_DB.sets : []).map(function (s) {
    return augSetInspect(s, a, maxTier, mats, money, testMode);
  });
  return {
    on: true,
    db: augDbInfo(),
    wbAuto: augAuto(),
    testMode: testMode,
    slots: slots,
    pool: pool,
    sets: sets,
    capMax: augCapMax(),
    worn: tot.worn,
    bonus: tot.bonus,
    stats: tot.stats,
    value: tot.value,
    maxTier: maxTier,
    maxTierName: augTierDef(maxTier).name,
    tiers: AUG_TIERS.map(function (t) {
      return { id: t.id, name: t.name, stage: t.stage, price: t.price, mat: t.mat, open: t.id <= maxTier };
    }),
    mats: mats,
    money: money,
    statsOrder: STAT_ORDER.slice(),
    scanAt: a.scanAt,
    log: a.log.slice(0, 20),
  };
}

// ---------- 扫描：让副模型按最近剧情现编候选 ----------

function augScanPrompt(maxTier) {
  return [
    '你是一颗星球地核里的改造终端，现在负责给「缔造者」本人做义体改造。',
    '读下面这段最近剧情，按玩家当下的处境、身份与行事风格，现编 ' + AUG_SCAN_MIN + ' 到 ' + AUG_SCAN_MAX + ' 件现在就能做的义体改装。',
    '要求：',
    '1) 每件给出 name（中文名，2 到 12 个字，要像军用或生物科技的产品名）、',
    '   slot 只能是 head / eye / torso / arms / legs / circ 之一、',
    '   tier 是 1 到 ' + maxTier + ' 的整数（1 普通 2 精良 3 尖端 4 神话，不要超过 ' + maxTier + '）、',
    '   stats 只写这九项里的 1 到 3 项：' + STAT_ORDER.join(' / ') + '，每项 1 到 200 的整数、',
    '   desc 一句话说清装上去是什么感觉，30 到 60 字。',
    '2) 已装的不要重复推荐，也别和它们同名。',
    '3) 只输出一个 JSON 对象，形如 items 数组，每项含 name / slot / tier / stats / desc；不要解释，不要代码块。',
  ].join('\n');
}

function augScanText(a, cfg) {
  const lines = [];
  const tot = augTotals(a);
  lines.push('【当前已装 ' + tot.worn + '/' + augCapMax() + ' 件，强化 +' + fmtMoney(tot.bonus) + '】');
  let any = false;
  AUG_SLOT_KEYS.forEach(function (k) {
    (a.slots[k] || []).forEach(function (it) { any = true; lines.push('- ' + augItemLine(it)); });
  });
  if (!any) lines.push('- 还什么都没有。');
  lines.push('');
  lines.push('【最近剧情】');
  let slice = [];
  try { slice = chatSlice(cfg && cfg.history ? cfg.history : 8); } catch (e) { slice = []; }
  if (!slice.length) lines.push('（没有可读的剧情，按第一次来这台终端的处境编）');
  slice.forEach(function (m) { lines.push(m.role + '：' + String(m.text || '').replace(/\s+/g, ' ').slice(0, 1200)); });
  return lines.join('\n');
}

async function augScan(opt) {
  const cfg = aiCfg();
  if (!cfg.enabled) return { ok: false, msg: '副模型接口未启用：请先于「系统 → 模型同步」页面开启并配置接口。' };
  const guard = aiTransportReady(cfg);
  if (guard) return { ok: false, msg: guard };
  const a = augRead();
  const maxTier = augUnlockTier();
  const sys = augScanPrompt(maxTier);
  const user = augScanText(a, cfg);
  const maxTokens = clamp(400 * AUG_SCAN_MAX, 800, 4000);
  let raw = '';
  try {
    raw = cfg.transport === 'st'
      ? await aiViaSt(cfg, sys, user, { maxTokens: maxTokens, cap: false })
      : await aiFetch(cfg, sys, user, { maxTokens: maxTokens, cap: false });
  } catch (e) {
    return { ok: false, msg: String(e && e.message ? e.message : e) };
  }
  let data = null;
  try { data = parseJsonLoose(raw); } catch (e) { data = null; }
  const arr = (data && Array.isArray(data.items)) ? data.items : (Array.isArray(data) ? data : []);
  if (!arr.length) return { ok: false, msg: '副模型本次未返回有效改装方案，请重试。' };
  const have = {};
  AUG_SLOT_KEYS.forEach(function (k) { (a.slots[k] || []).forEach(function (it) { have[it.name] = 1; }); });
  a.pool.forEach(function (it) { have[it.name] = 1; });
  let added = 0;
  arr.forEach(function (src) {
    if (added >= AUG_SCAN_MAX) return;
    const it = augItemNorm(src, '');
    if (!it) return;
    if (it.tier > maxTier) it.tier = maxTier;
    if (have[it.name]) return;
    have[it.name] = 1;
    it.at = Date.now();
    a.pool.push(it);
    added += 1;
  });
  if (!added) return { ok: false, msg: '返回的改装方案与现有条目重复，请重试以获取新方案。' };
  while (a.pool.length > AUG_POOL_MAX) a.pool.shift();
  a.scanAt = Date.now();
  augLog(a, '扫描完成：从剧情里挖出 ' + added + ' 件可做的改装。');
  augWrite(a);
  return { ok: true, added: added, state: augState() };
}

// ---------- 装配 / 卸下 / 重置 ----------

// 付款并上身：候选与预设共用这一段，免得两条路各写一遍校验、早晚走岔
function augBuy(a, it, matName, couponRate) {
  if (augFreeSlot(a, it.slot) < 0) return { ok: false, msg: '「' + augSlotName(it.slot) + '」的 ' + AUG_SLOT_CAP + ' 个槽都满了，先卸一件。' };
  const td = augTierDef(it.tier);
  const mat = clean(matName);
  if (augTest()) {
    it.tag = mat ? gaiaMatTag(mat) : '';
    it.mat = mat || '测试模式';
    it.matN = 0;
    it.at = Date.now();
    a.slots[it.slot].push(it);
    augLog(a, '【测试模式】免费装配 [' + td.name + '] ' + it.name + ' 到「' + augSlotName(it.slot) + '」。');
    return { ok: true, item: it, price: 0, mat: '', n: 0, testMode: true };
  }
  const maxTier = augUnlockTier();
  if (td.id > maxTier) {
    return { ok: false, msg: '「' + td.name + '」档要' + gaiaGateText(td.stage) + '才开放。' };
  }
  if (!mat) return { ok: false, msg: '先选一样物资当材料。' };
  const g0 = readGroup();
  const have = g0.store[mat];
  if (!have || !(Number(have.n) > 0)) return { ok: false, msg: '仓库里没有「' + mat + '」。' };
  const needN = td.mat;
  if (Number(have.n) < needN) {
    return { ok: false, msg: '「' + mat + '」只剩 ' + fmtQty(have.n) + (have.u ? ' ' + have.u : '') + '，这件要 ' + fmtQty(needN) + '。' };
  }
  const rawPrice = augPrice(it);
  const disc = (couponRate && rawPrice > 0 && typeof couponPreview === 'function')
    ? couponPreview(rawPrice, couponRate)
    : { ok: true, used: false, raw: rawPrice, final: rawPrice, saved: 0, rate: 0 };
  if (!disc.ok) return { ok: false, msg: disc.msg };
  const price = disc.final;
  const L = readLedger();
  if (L.money < price) {
    return { ok: false, msg: '钱不够：这件要 ' + fmtMoney(price) + ' CR，账上只有 ' + fmtMoney(L.money) + ' CR。' };
  }
  g0.store[mat].n = Math.round((Number(have.n) - needN) * 1e6) / 1e6;
  if (!(g0.store[mat].n > 0)) delete g0.store[mat];
  // 装机花的钱不进 spent：校验页的 spent 只核算编制支出，
  // 记进来会让那边每次装机后都报一条「世界书价格可能被改过」的假警告（改造终端同理）。
  L.money -= price;
  const commitAug = function () {
    writeGroup(g0);
    writeLedger(L);
    if (disc.used && typeof couponConsume === 'function') couponConsume(disc.rate, disc.saved);
  };
  if (typeof batchVars === 'function') batchVars('chat', commitAug);
  else commitAug();
  it.tag = gaiaMatTag(mat);
  it.mat = mat;
  it.matN = needN;
  it.at = Date.now();
  a.slots[it.slot].push(it);
  augLog(a, '装配 [' + td.name + '] ' + it.name + ' 到「' + augSlotName(it.slot) + '」，花 ' + fmtMoney(price) + ' CR 与 '
    + mat + ' ' + fmtQty(needN) + (have.u ? ' ' + have.u : '') + '。');
  return { ok: true, item: it, price: price, mat: mat, n: needN };
}

function augInstallSet(setKey, matName, couponRate) {
  if (!AUG_DB) return { ok: false, msg: '尚未载入个人定制世界书，请先于共用读取口载入。' };
  const s = augSetFind(setKey);
  if (!s) return { ok: false, msg: '已载入的世界书中未找到该义体套装。' };
  const a = augRead();
  const owned = augOwnedNames(a);
  const remain = [];
  (s.ids || []).forEach(function (id) {
    const p = augFindCatalog(id);
    if (p && !owned[p.name]) remain.push(p);
  });
  if (!remain.length) return { ok: false, msg: '套装「' + s.name + '」的义体已全部装配。' };

  const needSlots = {};
  remain.forEach(function (p) { needSlots[p.slot] = (needSlots[p.slot] || 0) + 1; });
  for (let i = 0; i < AUG_SLOT_KEYS.length; i += 1) {
    const sk = AUG_SLOT_KEYS[i];
    if (!needSlots[sk]) continue;
    const free = AUG_SLOT_CAP - (a.slots[sk] || []).length;
    if (needSlots[sk] > free) {
      return { ok: false, msg: '「' + augSlotName(sk) + '」槽位空余不足（套装需要 ' + needSlots[sk] + '，剩余 ' + free + '）。' };
    }
  }

  const built = [];
  for (let i = 0; i < remain.length; i += 1) {
    const p = remain[i];
    const it = augItemNorm(p, p.slot);
    if (!it) return { ok: false, msg: '套装成员「' + p.name + '」字段解析异常，请检查槽位与属性格式。' };
    it.id = p.id;
    built.push(it);
  }

  const testMode = augTest();
  const mat = clean(matName);
  if (testMode) {
    built.forEach(function (it) {
      it.tag = mat ? gaiaMatTag(mat) : '';
      it.mat = mat || '测试模式';
      it.matN = 0;
      it.at = Date.now();
      a.slots[it.slot].push(it);
    });
    augLog(a, '【测试模式】免费一键装配套装「' + s.name + '」（' + built.length + ' 件）。');
    augWrite(a);
    augSyncSoon({});
    return { ok: true, set: s.key, setName: s.name, count: built.length, items: built, price: 0, mat: '', n: 0, testMode: true, state: augState() };
  }

  const maxTier = augUnlockTier();
  let totalPrice = 0;
  let totalMat = 0;
  for (let i = 0; i < built.length; i += 1) {
    const it = built[i];
    const td = augTierDef(it.tier);
    if (td.id > maxTier) {
      return { ok: false, msg: '套装成员「' + it.name + '」属于「' + td.name + '」档，要' + gaiaGateText(td.stage) + '才开放。' };
    }
    totalPrice += augPrice(it);
    totalMat += td.mat;
  }

  if (!mat) return { ok: false, msg: '先选一样物资当材料。' };
  const g0 = readGroup();
  const have = g0.store[mat];
  if (!have || !(Number(have.n) > 0)) return { ok: false, msg: '仓库里没有「' + mat + '」。' };
  if (Number(have.n) < totalMat) {
    return { ok: false, msg: '「' + mat + '」只剩 ' + fmtQty(have.n) + (have.u ? ' ' + have.u : '') + '，整套共需 ' + fmtQty(totalMat) + '。' };
  }
  const disc = (couponRate && totalPrice > 0 && typeof couponPreview === 'function')
    ? couponPreview(totalPrice, couponRate)
    : { ok: true, used: false, raw: totalPrice, final: totalPrice, saved: 0, rate: 0 };
  if (!disc.ok) return { ok: false, msg: disc.msg };
  totalPrice = disc.final;
  const L = readLedger();
  if (L.money < totalPrice) {
    return { ok: false, msg: '钱不够：整套共需 ' + fmtMoney(totalPrice) + ' CR，账上只有 ' + fmtMoney(L.money) + ' CR。' };
  }

  g0.store[mat].n = Math.round((Number(have.n) - totalMat) * 1e6) / 1e6;
  if (!(g0.store[mat].n > 0)) delete g0.store[mat];
  L.money -= totalPrice;
  const commitAugSet = function () {
    writeGroup(g0);
    writeLedger(L);
    if (disc.used && typeof couponConsume === 'function') couponConsume(disc.rate, disc.saved);
  };
  if (typeof batchVars === 'function') batchVars('chat', commitAugSet);
  else commitAugSet();

  const tag = gaiaMatTag(mat);
  const now = Date.now();
  built.forEach(function (it) {
    it.tag = tag;
    it.mat = mat;
    it.matN = augTierDef(it.tier).mat;
    it.at = now;
    a.slots[it.slot].push(it);
  });
  augLog(a, '一键装配套装「' + s.name + '」（' + built.length + ' 件），共花 ' + fmtMoney(totalPrice) + ' CR 与 '
    + mat + ' ' + fmtQty(totalMat) + (have.u ? ' ' + have.u : '') + '。');
  augWrite(a);
  augSyncSoon({});
  return { ok: true, set: s.key, setName: s.name, count: built.length, items: built, price: totalPrice, mat: mat, n: totalMat, state: augState() };
}

function augRemoveSet(setKey) {
  if (!AUG_DB) return { ok: false, msg: '尚未载入个人定制世界书，请先于共用读取口载入。' };
  const s = augSetFind(setKey);
  if (!s) return { ok: false, msg: '已载入的世界书中未找到该义体套装。' };
  const nameSet = {};
  (s.ids || []).forEach(function (id) {
    const p = augFindCatalog(id);
    if (p && p.name) nameSet[p.name] = 1;
  });
  const a = augRead();
  const removed = [];
  AUG_SLOT_KEYS.forEach(function (k) {
    const arr = a.slots[k] || [];
    const keep = [];
    for (let i = 0; i < arr.length; i += 1) {
      const it = arr[i];
      if (it && (nameSet[it.name] || (s.ids && s.ids.indexOf(it.id) >= 0))) {
        removed.push(it);
      } else {
        keep.push(it);
      }
    }
    a.slots[k] = keep;
  });
  if (!removed.length) return { ok: false, msg: '当前未装配套装「' + s.name + '」的义体。' };
  augLog(a, '一键拆卸套装「' + s.name + '」（' + removed.length + ' 件；材料报废，不退钱）。');
  augWrite(a);
  augSyncSoon({});
  return { ok: true, set: s.key, setName: s.name, count: removed.length, items: removed, state: augState() };
}

function augInstall(poolId, matName, couponRate) {
  const a = augRead();
  const i = augFindPool(a, String(poolId || ''));
  if (i < 0) return { ok: false, msg: '这件改装不在候选里了，重新扫一次。' };
  const r = augBuy(a, a.pool[i], matName, couponRate);
  if (!r.ok) return r;
  a.pool.splice(i, 1);
  augWrite(a);
  augSyncSoon({});
  return { ok: true, item: r.item, price: r.price, mat: r.mat, n: r.n, testMode: !!r.testMode, state: augState() };
}

function augRemove(itemId) {
  const a = augRead();
  let hit = null;
  AUG_SLOT_KEYS.forEach(function (k) {
    if (hit) return;
    const arr = a.slots[k] || [];
    for (let i = 0; i < arr.length; i += 1) {
      if (arr[i].id === String(itemId || '')) { hit = { key: k, i: i, it: arr[i] }; break; }
    }
  });
  if (!hit) return { ok: false, msg: '没有这件改装。' };
  a.slots[hit.key].splice(hit.i, 1);
  augLog(a, '拆下 ' + hit.it.name + '（材料报废，不退钱）。');
  augWrite(a);
  augSyncSoon({});
  return { ok: true, state: augState() };
}

function augDropPool(poolId) {
  const a = augRead();
  const i = augFindPool(a, String(poolId || ''));
  if (i < 0) return { ok: false, msg: '这件改装不在候选里。' };
  const it = a.pool[i];
  a.pool.splice(i, 1);
  augLog(a, '放弃改动 ' + it.name + '。');
  augWrite(a);
  return { ok: true, state: augState() };
}

function augReset() {
  const a = augRead();
  const next = augDefault();
  augLog(next, '清空全部改装：' + augTotals(a).worn + ' 件义体已拆除，候选清空。');
  augWrite(next);
  augSyncSoon({});
  return { ok: true, state: augState() };
}

function augFindInstalled(a, itemId) {
  let hit = null;
  AUG_SLOT_KEYS.forEach(function (k) {
    if (hit) return;
    (a.slots[k] || []).forEach(function (x) { if (!hit && x.id === String(itemId || '')) hit = x; });
  });
  return hit;
}

// ---------- 演出文案 ----------

function augNarrate(itemId) {
  const a = augRead();
  const it = augFindInstalled(a, itemId);
  if (!it) return '';
  const tot = augTotals(a);
  const lines = [
    '【改造终端 · 装配完成】',
    '无影灯压到最低，机械臂把「' + it.name + '」送进「' + augSlotName(it.slot) + '」的位置。',
    '冰凉的金属贴上皮肤的那一秒，神经接驳的刺痛顺着脊椎窜上来，随后是一阵奇异的清晰。',
  ];
  if (it.desc) lines.push(it.desc);
  lines.push('（' + augTierDef(it.tier).name + '档 · ' + augItemStats(it) + '；身上共 '
    + tot.worn + ' 件义体，强化合计 +' + fmtMoney(tot.bonus) + '）');
  return lines.join('\n');
}

// ---------- 编制摘要里的那一段 ----------
function briefAugPart() {
  let a = null;
  try { a = augRead(); } catch (e) { return []; }
  const tot = augTotals(a);
  if (!tot.worn) return [];
  let who = '';
  try { who = clean(augPersona().name); } catch (e) { who = ''; }
  if (!who) {
    try { who = clean(personaName()); } catch (e) { who = ''; }
  }
  if (!who || who === '{{user}}') who = '你';
  const names = [];
  AUG_SLOT_KEYS.forEach(function (k) {
    (a.slots[k] || []).forEach(function (it) {
      if (it && clean(it.name)) names.push(clean(it.name));
    });
  });
  if (!names.length) return [];
  const out = ['【义体植入】' + who + '当前植入：' + names.join('、')];
  const bits = [];
  STAT_ORDER.forEach(function (k) {
    const v = tot.stats[k] || 0;
    if (v > 0) bits.push(k + ' +' + fmtMoney(v));
  });
  if (bits.length) out.push('- 总属性加成：' + bits.join('　'));
  return [out.join('\n')];
}

/* 当前 <user> 的名字与人设图。酒馆助手的 persona 接口优先，拿不到退回 power_user.personas。 */
function augPersona() {
  const out = { name: '', avatar: '', why: '' };
  let nm = '';
  try { if (typeof getCurrentPersonaName === 'function') nm = String(getCurrentPersonaName() || ''); } catch (e) { nm = ''; }
  if (!nm) { try { nm = personaName(); } catch (e) { nm = ''; } }
  if (nm === '{{user}}') nm = '';
  out.name = nm;
  let av = '';
  try { if (typeof getPersonaAvatarPath === 'function') av = String(getPersonaAvatarPath('current') || ''); } catch (e) { av = ''; }
  if (!av) {
    try {
      const ctx = (typeof SillyTavern !== 'undefined' && SillyTavern.getContext) ? SillyTavern.getContext() : null;
      const map = ctx && ctx.power_user && ctx.power_user.personas;
      const key = nm || (ctx && ctx.name1 ? String(ctx.name1) : '');
      const id = key && map ? map[key] : '';
      if (id) av = '/User Avatars/' + encodeURIComponent(String(id));
    } catch(e){ swallow('noisy', '取宿主上下文', e); }
  }
  out.avatar = av;
  if (!out.name) out.why = '酒馆宿主尚未选定当前人设（Persona），请先切换人设以载入身份信息。';
  else if (!out.avatar) out.why = '当前人设「' + out.name + '」尚未设置头像，可在酒馆 Persona 设置中上传。';
  return out;
}
// ---------- 对外暴露 ----------
const augApi = {
  state: augState,
  slots: function () {
    return AUG_SLOTS.map(function (d) { return { key: d.key, name: d.name, hint: d.hint, cap: AUG_SLOT_CAP }; });
  },
  tiers: function () {
    return AUG_TIERS.map(function (t) { return { id: t.id, name: t.name, stage: t.stage, price: t.price, mat: t.mat }; });
  },
  stats: function () { return STAT_ORDER.slice(); },
  mats: gaiaMatList,
  scan: augScan,
  install: augInstall,
  db: augDbInfo,
  load: augLoad,
  ensure: augEnsure,
  presets: augPresets,
  installPreset: augInstallPreset,
  catalog: augPresets,
  installCatalog: augInstallPreset,
  sets: function () { return augState().sets; },
  installSet: augInstallSet,
  removeSet: augRemoveSet,
  testMode: augTest,
  sync: augSync,
  syncSoon: augSyncSoon,
  allOff: function () { return augSync({ allOff: true, force: true }); },
  auto: augAuto,
  remove: augRemove,
  drop: augDropPool,
  persona: augPersona,
  narrate: augNarrate,
  reset: augReset,
  fill: function (text) { return fillBox(text); },
};
