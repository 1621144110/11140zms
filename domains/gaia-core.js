/* ====================== 星球改造 · 核心状态机与联动引擎（v5.0.0） ====================== */

function gaiaNum(v, def) {
  const n = Number(v);
  return isFinite(n) && n >= 0 ? n : (def || 0);
}

function gaiaSn(v) {
  const n = Number(v);
  return isFinite(n) ? n : 0;
}

function gaiaLookPick(kind, id) {
  const arr = GAIA_LOOK[kind] || [];
  for (let i = 0; i < arr.length; i += 1) {
    if (arr[i].id === String(id)) return arr[i];
  }
  return null;
}

function gaiaLookText(look, kind) {
  const l = look || {};
  const id = String(l[kind] || '');
  const custom = clean(l[kind + 'C'] || '');
  if (id === 'custom') return custom;
  const p = gaiaLookPick(kind, id);
  if (!p) return custom;
  return '「' + p.name + '」' + (p.sub ? p.sub + '——' : '') + p.desc;
}

function gaiaCoreSpecPick(kind, id) {
  const arr = GAIA_CORE_SPECS[kind] || [];
  for (let i = 0; i < arr.length; i += 1) {
    if (arr[i].id === String(id)) return arr[i];
  }
  return null;
}

function gaiaCoreSpecText(specs, kind) {
  const l = specs || {};
  const id = String(l[kind] || '');
  const custom = clean(l[kind + 'C'] || '');
  if (id === 'custom') return custom;
  const p = gaiaCoreSpecPick(kind, id);
  if (!p) return custom;
  return '「' + p.name + '」——' + p.desc;
}

function gaiaGodLiveNorm(src) {
  const o = src || {};
  const out = { at: Number(o.at) || 0, byAi: o.byAi === true };
  GAIA_GOD_LIVE_KEYS.forEach(function (k) {
    out[k] = String(o[k] == null ? '' : o[k]).replace(/[\r\n]+/g, ' ').slice(0, 80);
  });
  return out;
}

function gaiaGoddessNorm(src) {
  const gd = src || {};
  const look = {};
  GAIA_LOOK_KEYS.forEach(function (k) {
    const lk = (gd.look && gd.look[k]) ? String(gd.look[k]) : '';
    look[k] = (lk === 'custom' || gaiaLookPick(k, lk)) ? lk : '';
    look[k + 'C'] = String((gd.look && gd.look[k + 'C']) || '').slice(0, 120);
  });
  return {
    name: String(gd.name || '').slice(0, 24),
    persona: GAIA_PERSONA[gd.persona] ? gd.persona : 'kind',
    shape: String(gd.shape || '').slice(0, 400),
    voice: String(gd.voice || '').slice(0, 200),
    dress: String(gd.dress || '').slice(0, 200),
    look: look,
    live: gaiaGodLiveNorm(gd.live),
    at: Number(gd.at) || 0,
  };
}

function gaiaGoddessEmpty(gd) {
  if (!gd) return true;
  if (clean(gd.name) || clean(gd.shape) || clean(gd.voice) || clean(gd.dress)) return false;
  const l = gd.look || {};
  return !GAIA_LOOK_KEYS.some(function (k) {
    return !!(l[k] && l[k] !== 'custom') || clean(l[k + 'C']);
  });
}

function gaiaCoreNorm(src) {
  const c = src || {};
  const specs = {};
  GAIA_CORE_SPEC_KEYS.forEach(function (k) {
    const sk = (c.specs && c.specs[k]) ? String(c.specs[k]) : '';
    specs[k] = (sk === 'custom' || gaiaCoreSpecPick(k, sk)) ? sk : '';
    specs[k + 'C'] = String((c.specs && c.specs[k + 'C']) || '').slice(0, 120);
  });
  return {
    name: String(c.name || '').slice(0, 24),
    persona: GAIA_CORE_PERSONA[c.persona] ? c.persona : 'calm',
    voice: String(c.voice || '').slice(0, 200),
    note: String(c.note || '').slice(0, 400),
    specs: specs,
    at: Number(c.at) || 0,
  };
}

function gaiaCoreEmpty(c) {
  if (!c) return true;
  if (clean(c.name) || clean(c.voice) || clean(c.note)) return false;
  const s = c.specs || {};
  return !GAIA_CORE_SPEC_KEYS.some(function (k) {
    return !!(s[k] && s[k] !== 'custom') || clean(s[k + 'C']);
  });
}

/* ---------- 存档默认与兼容迁移 ---------- */
function gaiaDefault() {
  return {
    ver: GAIA_VER,
    on: true,
    planet: 'life',
    name: '',
    startAt: 0,
    epoch: 0,
    put: 0,
    ce: 0,
    god: 0,
    charged: 0,
    faith: 0,
    faithAt: 0,
    gazeAt: 0,
    gazeN: 0,
    tilt: { mech: 0, arcane: 0, blood: 0 },
    tiltManual: '',
    tiltLock: '',
    goddess: null,
    core: null,
    relics: [],
    wonders: [],
    facilities: [],
    traits: [],
    blessings: [],
    war: {},
    axisMod: { core: 0, atmo: 0, bio: 0, order: 0 },
    feeds: [],
    anom: null,
    anomSeen: [],
    evEpoch: 0,
    events: [],
    log: [],
    bornAt: 0,
    migratedFrom: 0,
  };
}

function gaiaAnomOptNorm(o) {
  const eff = (o && o.eff) || {};
  const mkEff = function (e) {
    const ax = (e && e.axes) || {};
    return {
      put: gaiaSn(e && e.put),
      ce: gaiaSn(e && e.ce),
      god: gaiaSn(e && e.god),
      faith: gaiaSn(e && e.faith),
      trait: clean((e && e.trait) || ''),
      axes: {
        core: gaiaSn(ax.core), atmo: gaiaSn(ax.atmo), bio: gaiaSn(ax.bio), order: gaiaSn(ax.order),
      },
    };
  };
  return {
    label: String((o && o.label) || '').slice(0, 40),
    cost: gaiaNum(o && o.cost),
    desc: String((o && o.desc) || '').slice(0, 160),
    result: String((o && o.result) || '').slice(0, 300),
    gain: String((o && o.gain) || '').slice(0, 120),
    eff: mkEff(eff),
    rand: (Array.isArray(o && o.rand) ? o.rand : []).slice(0, 3).map(function (r) {
      return {
        p: gaiaNum(r && r.p, 1),
        result: String((r && r.result) || '').slice(0, 300),
        gain: String((r && r.gain) || '').slice(0, 120),
        eff: mkEff(r && r.eff),
      };
    }),
  };
}

function gaiaTraitFind(id) {
  const k = clean(id);
  for (let i = 0; i < GAIA_TRAITS.length; i += 1) {
    if (GAIA_TRAITS[i].id === k) return GAIA_TRAITS[i];
  }
  return null;
}

function gaiaFacilityFind(id) {
  const k = clean(id);
  for (let i = 0; i < GAIA_FACILITIES.length; i += 1) {
    if (GAIA_FACILITIES[i].id === k) return GAIA_FACILITIES[i];
  }
  return null;
}

function gaiaBlessingFind(id) {
  const k = clean(id);
  for (let i = 0; i < GAIA_BLESSINGS.length; i += 1) {
    if (GAIA_BLESSINGS[i].id === k) return GAIA_BLESSINGS[i];
  }
  return null;
}

function gaiaWarFind(id) {
  const k = clean(id);
  for (let i = 0; i < GAIA_WAR_BLESSINGS.length; i += 1) {
    if (GAIA_WAR_BLESSINGS[i].id === k || GAIA_WAR_BLESSINGS[i].stat === k) return GAIA_WAR_BLESSINGS[i];
  }
  return null;
}

function gaiaWarStepCost(curLv) {
  const lv = Math.max(0, Math.floor(Number(curLv) || 0));
  return Math.round(GAIA_WAR_BASE_COST * (1 + lv * GAIA_WAR_COST_GROWTH));
}

function gaiaWarRangeCost(curLv, count) {
  const n = Math.max(1, Math.floor(Number(count) || 1));
  let sum = 0;
  for (let i = 0; i < n; i += 1) sum += gaiaWarStepCost(curLv + i);
  return sum;
}

function gaiaWonderFind(id) {
  const k = clean(id);
  for (let i = 0; i < GAIA_WONDERS.length; i += 1) {
    if (GAIA_WONDERS[i].id === k) return GAIA_WONDERS[i];
  }
  return null;
}

/* 读档（纯只读幂等）：ver=1 丢弃重置，ver=2 平滑升级至 v3 内存态 */
function readGaia() {
  const g = gaiaDefault();
  const raw = getVar('chat', VAR_GAIA);
  if (!raw || typeof raw !== 'object') return g;
  const rv = Number(raw.ver) || 0;
  if (rv !== GAIA_VER && rv !== 2) return g;

  g.on = raw.on !== false;
  g.planet = raw.planet === 'dead' ? 'dead' : 'life';
  g.name = String(raw.name || '').slice(0, 24);
  g.startAt = gaiaNum(raw.startAt);
  g.epoch = Math.min(GAIA_EPOCH_MAX, Math.floor(gaiaNum(raw.epoch)));
  g.put = gaiaNum(raw.put);
  g.ce = gaiaNum(raw.ce);
  g.god = Math.floor(gaiaNum(raw.god));
  g.charged = gaiaNum(raw.charged);
  g.faith = gaiaNum(raw.faith);
  g.faithAt = gaiaNum(raw.faithAt);
  g.gazeAt = gaiaNum(raw.gazeAt);
  g.gazeN = Math.floor(gaiaNum(raw.gazeN));
  g.bornAt = gaiaNum(raw.bornAt);
  const t = raw.tilt || {};
  g.tilt = { mech: gaiaNum(t.mech), arcane: gaiaNum(t.arcane), blood: gaiaNum(t.blood) };
  g.tiltManual = GAIA_TAGS.indexOf(raw.tiltManual) >= 0 ? raw.tiltManual : '';
  g.tiltLock = GAIA_TAGS.indexOf(raw.tiltLock) >= 0 ? raw.tiltLock : '';
  g.goddess = raw.goddess ? gaiaGoddessNorm(raw.goddess) : null;
  g.core = raw.core ? gaiaCoreNorm(raw.core) : null;
  g.relics = (Array.isArray(raw.relics) ? raw.relics : []).slice(-8).map(function (r) {
    return {
      name: String((r && r.name) || '').slice(0, 40),
      grade: String((r && r.grade) || '').slice(0, 8),
      text: String((r && r.text) || '').slice(0, 300),
      at: gaiaNum(r && r.at),
    };
  });
  g.wonders = (Array.isArray(raw.wonders) ? raw.wonders : []).filter(function (w) {
    return w && !!gaiaWonderFind(w.id);
  }).map(function (w) { return { id: String(w.id), at: gaiaNum(w.at) }; });
  g.facilities = (Array.isArray(raw.facilities) ? raw.facilities : []).filter(function (f) {
    return f && !!gaiaFacilityFind(f.id);
  }).map(function (f) {
    return { id: String(f.id), lv: clamp(Math.floor(gaiaNum(f.lv, 1)), 1, 3), at: gaiaNum(f.at) };
  });
  const seenTrait = {};
  (Array.isArray(raw.traits) ? raw.traits : []).forEach(function (tr) {
    const id = typeof tr === 'string' ? tr : (tr && tr.id);
    if (id && gaiaTraitFind(id) && !seenTrait[id]) {
      seenTrait[id] = 1;
      g.traits.push(id);
    }
  });
  g.blessings = (Array.isArray(raw.blessings) ? raw.blessings : []).filter(function (b) {
    return b && !!gaiaBlessingFind(b.id);
  }).slice(-6).map(function (b) {
    return { id: String(b.id), at: gaiaNum(b.at) };
  });
  const wSrc = (raw.war && typeof raw.war === 'object') ? raw.war : {};
  g.war = {};
  GAIA_WAR_BLESSINGS.forEach(function (w) {
    const lv = Math.floor(gaiaNum(wSrc[w.id]));
    if (lv > 0) g.war[w.id] = lv;
  });
  const am = raw.axisMod || {};
  g.axisMod = {
    core: gaiaSn(am.core), atmo: gaiaSn(am.atmo), bio: gaiaSn(am.bio), order: gaiaSn(am.order),
  };
  g.feeds = (Array.isArray(raw.feeds) ? raw.feeds : []).slice(-12).map(function (f) {
    return { mat: String((f && f.mat) || '').slice(0, 40), n: Math.floor(gaiaNum(f && f.n)), at: gaiaNum(f && f.at) };
  });
  if (raw.anom && typeof raw.anom === 'object' && raw.anom.epoch) {
    g.anom = {
      epoch: Math.floor(gaiaNum(raw.anom.epoch)),
      key: String(raw.anom.key || '').slice(0, 24),
      title: String(raw.anom.title || '').slice(0, 40),
      text: String(raw.anom.text || '').slice(0, 300),
      picked: (raw.anom.picked === 'a' || raw.anom.picked === 'b' || raw.anom.picked === 'missed') ? raw.anom.picked : '',
      note: String(raw.anom.note || '').slice(0, 200),
      a: gaiaAnomOptNorm(raw.anom.a),
      b: gaiaAnomOptNorm(raw.anom.b),
    };
  } else {
    g.anom = null;
  }
  g.anomSeen = (Array.isArray(raw.anomSeen) ? raw.anomSeen : []).slice(-GAIA_ANOMS.length).map(function (k) {
    return String(k || '').slice(0, 24);
  }).filter(Boolean);
  g.evEpoch = Math.floor(gaiaNum(raw.evEpoch));
  g.events = (Array.isArray(raw.events) ? raw.events : []).slice(-GAIA_EVENT_MAX).map(function (e) {
    return {
      id: String((e && e.id) || ''), epoch: Math.floor(gaiaNum(e && e.epoch)),
      title: String((e && e.title) || '').slice(0, 40), text: String((e && e.text) || '').slice(0, 400),
      gain: String((e && e.gain) || '').slice(0, 120), done: !!(e && e.done),
    };
  });
  g.log = (Array.isArray(raw.log) ? raw.log : []).slice(-GAIA_LOG_MAX).map(function (x) {
    return { at: gaiaNum(x && x.at), epoch: Math.floor(gaiaNum(x && x.epoch)), msg: String((x && x.msg) || '').slice(0, 200) };
  });
  g.migratedFrom = rv === 2 ? 2 : Math.floor(gaiaNum(raw.migratedFrom));
  return g;
}

function writeGaia(g) {
  const events = (g.events || []).slice(-GAIA_EVENT_MAX).map(function (e) {
    return { id: e.id, epoch: e.epoch, title: e.title, text: e.text, gain: e.gain || '', done: !!e.done };
  });
  const log = (g.log || []).slice(-GAIA_LOG_MAX).map(function (x) {
    return { at: x.at, epoch: x.epoch, msg: x.msg };
  });
  const anom = g.anom ? {
    epoch: g.anom.epoch, key: g.anom.key, title: g.anom.title, text: g.anom.text,
    picked: g.anom.picked || '', note: g.anom.note || '',
    a: g.anom.a, b: g.anom.b,
  } : null;
  setVar('chat', VAR_GAIA, {
    ver: GAIA_VER,
    on: g.on !== false,
    planet: g.planet === 'dead' ? 'dead' : 'life',
    name: String(g.name || '').slice(0, 24),
    startAt: gaiaNum(g.startAt),
    epoch: Math.min(GAIA_EPOCH_MAX, Math.floor(gaiaNum(g.epoch))),
    put: gaiaNum(g.put),
    ce: gaiaNum(g.ce),
    god: Math.floor(gaiaNum(g.god)),
    charged: gaiaNum(g.charged),
    faith: gaiaNum(g.faith),
    faithAt: gaiaNum(g.faithAt),
    gazeAt: gaiaNum(g.gazeAt),
    gazeN: Math.floor(gaiaNum(g.gazeN)),
    bornAt: gaiaNum(g.bornAt),
    tilt: {
      mech: gaiaNum(g.tilt && g.tilt.mech),
      arcane: gaiaNum(g.tilt && g.tilt.arcane),
      blood: gaiaNum(g.tilt && g.tilt.blood),
    },
    tiltManual: g.tiltManual || '',
    tiltLock: g.tiltLock || '',
    goddess: g.goddess ? gaiaGoddessNorm(g.goddess) : null,
    core: g.core ? gaiaCoreNorm(g.core) : null,
    relics: g.relics || [],
    wonders: g.wonders || [],
    facilities: g.facilities || [],
    traits: g.traits || [],
    blessings: g.blessings || [],
    war: g.war || {},
    axisMod: g.axisMod || { core: 0, atmo: 0, bio: 0, order: 0 },
    feeds: g.feeds || [],
    anom: anom,
    anomSeen: g.anomSeen || [],
    evEpoch: Math.floor(gaiaNum(g.evEpoch)),
    events: events,
    log: log,
    migratedFrom: Math.floor(gaiaNum(g.migratedFrom)),
  });
  try { if (typeof gaiaWbSyncSoon === 'function') gaiaWbSyncSoon({}); } catch (e) { swallow('noisy', '世界书同步排程', e); }
}

function gaiaLog(g, msg, epoch) {
  g.log.push({ at: Date.now(), epoch: Number(epoch) || 0, msg: String(msg || '').slice(0, 200) });
  if (g.log.length > GAIA_LOG_MAX) g.log = g.log.slice(-GAIA_LOG_MAX);
}

/* ---------- 基本算术与特质聚合 ---------- */
function gaiaEpochOf(g) {
  return clamp(Math.floor(Number(g && g.epoch) || 0), 0, GAIA_EPOCH_MAX);
}
function gaiaNamed(g) { return !!(g && clean(g.name)); }
function gaiaBorn(g) { return gaiaEpochOf(g) >= GAIA_EPOCH_MAX; }
function gaiaCur(g) {
  const n = gaiaEpochOf(g);
  return n >= GAIA_EPOCH_MAX ? null : GAIA_EPOCHS[n];
}
function gaiaProgress(g) {
  const d = gaiaCur(g);
  if (!d) return 100;
  return clamp(Math.round((Number(g.put) || 0) / d.cost * 100), 0, 100);
}
function gaiaCostTotal() {
  return GAIA_EPOCHS.reduce(function (a, d) { return a + d.cost; }, 0);
}
function gaiaTotalPct(g) {
  const n = gaiaEpochOf(g);
  let done = 0;
  for (let i = 0; i < n; i += 1) done += GAIA_EPOCHS[i].cost;
  const total = gaiaCostTotal();
  return clamp(Math.round((done + (Number(g.put) || 0)) / total * 100), 0, 100);
}
function gaiaEpochText(g, def) {
  if (!def) return '';
  if (g.planet === 'dead' && def.deadText) return def.deadText;
  return def.text;
}
function gaiaEpochView(g, def) {
  if (!def) return null;
  const dead = g && g.planet === 'dead';
  return {
    id: def.id, name: def.name, sub: def.sub, cost: def.cost,
    goal: (dead && def.deadGoal) ? def.deadGoal : def.goal,
    work: ((dead && def.deadWork) ? def.deadWork : def.work).slice(),
    text: gaiaEpochText(g, def),
  };
}
function gaiaGateText(n) {
  const k = Math.floor(Number(n) || 0);
  if (!(k > 0)) return '一开始就能装';
  const d = GAIA_EPOCHS[k - 1];
  return '完成第 ' + k + ' 纪元「' + (d ? d.name : '') + '」后';
}
function gaiaPlanetYear(g) {
  if (!g.startAt) return 0;
  const h = Math.max(0, Date.now() - g.startAt) / 3600000;
  return Math.floor(h * 1200);
}

function gaiaTraitAgg(g) {
  const out = { ceDisc: 0, gazeCdMult: 1, prodMult: 0, faithMult: 0, gradeBonus: 0, axes: { core: 0, atmo: 0, bio: 0, order: 0 }, list: [] };
  ((g && g.traits) || []).forEach(function (id) {
    const tr = gaiaTraitFind(id);
    if (!tr) return;
    out.list.push(tr);
    const e = tr.eff || {};
    if (e.ceDisc) out.ceDisc += e.ceDisc;
    if (e.gazeCdMult && e.gazeCdMult < out.gazeCdMult) out.gazeCdMult = e.gazeCdMult;
    if (e.prodMult) out.prodMult += e.prodMult;
    if (e.faithMult) out.faithMult += e.faithMult;
    if (e.gradeBonus) out.gradeBonus += e.gradeBonus;
    ['core', 'atmo', 'bio', 'order'].forEach(function (ak) {
      if (e[ak]) out.axes[ak] += e[ak];
    });
  });
  out.ceDisc = Math.min(0.30, Math.round(out.ceDisc * 100) / 100);
  return out;
}

/* ---------- 集团建筑自动映射星球区块与加成 ---------- */
function gaiaClassifyBuildingSector(b) {
  const txt = [b.name, b.sub, b.work].filter(Boolean).join(' ');
  for (let i = 0; i < GAIA_GROUP_SECTOR_RULES.length; i += 1) {
    if (GAIA_GROUP_SECTOR_RULES[i].re.test(txt)) return GAIA_GROUP_SECTOR_RULES[i].sector;
  }
  return 'surface';
}

function gaiaGroupLink() {
  let bs = [];
  try { bs = typeof groupBuildings === 'function' ? groupBuildings() : []; } catch (e) { bs = []; }
  const bySector = { core: [], surface: [], orbit: [] };
  const axes = { core: 0, atmo: 0, bio: 0, order: 0 };
  let cePerTurn = 0;
  let totalQty = 0;
  (bs || []).forEach(function (b) {
    const qty = Number(b.qty) || 0;
    if (!(qty > 0)) return;
    totalQty += qty;
    const sec = gaiaClassifyBuildingSector(b);
    const lv = Math.max(1, Number(b.lvMult) || 1);
    const priceScore = Math.max(1, Math.log10(Math.max(100, Number(b.price) || 100)));
    const ce = Math.min(28, Math.max(2, Math.round(priceScore * Math.sqrt(qty) * (1 + (lv - 1) * 0.35))));
    cePerTurn += ce;
    if (sec === 'core') { axes.core += 2; axes.order += 1; }
    else if (sec === 'orbit') { axes.atmo += 1; axes.order += 2; }
    else { axes.atmo += 1; axes.bio += 2; }
    bySector[sec].push({
      name: b.name, qty: qty, level: lv, sector: sec, cePerTurn: ce, work: b.work || '',
    });
  });
  Object.keys(axes).forEach(function (k) { axes[k] = Math.min(18, axes[k]); });
  return {
    count: (bs || []).length,
    totalQty: totalQty,
    cePerTurn: cePerTurn,
    axes: axes,
    bySector: bySector,
  };
}

function gaiaFacilityAgg(g) {
  const axes = { core: 0, atmo: 0, bio: 0, order: 0 };
  let cePerTurn = 0;
  const rows = [];
  ((g && g.facilities) || []).forEach(function (f) {
    const def = gaiaFacilityFind(f.id);
    if (!def) return;
    const lv = clamp(Number(f.lv) || 1, 1, 3);
    const ce = Math.round(def.cePerTurn * (1 + (lv - 1) * 0.6));
    cePerTurn += ce;
    ['core', 'atmo', 'bio', 'order'].forEach(function (ak) {
      if (def.axes && def.axes[ak]) axes[ak] += Math.round(def.axes[ak] * (1 + (lv - 1) * 0.4));
    });
    rows.push({
      id: def.id, name: def.name, sector: def.sector, lv: lv, cePerTurn: ce, desc: def.desc,
    });
  });
  return { rows: rows, axes: axes, cePerTurn: cePerTurn };
}

/* 计算四维实时遥测 + 整体协和度（Harmony） */
function gaiaTelemetry(g, glink, facAgg, trAgg) {
  const n = gaiaEpochOf(g);
  const baseDef = n > 0 ? GAIA_EPOCHS[n - 1] : null;
  const nextDef = gaiaCur(g);
  const ratio = nextDef ? clamp((Number(g.put) || 0) / nextDef.cost, 0, 1) : 0;
  const dead = g.planet === 'dead';

  const values = {};
  GAIA_AXES.forEach(function (ax) {
    const k = ax.key;
    const b0 = baseDef ? (baseDef.axisBase[k] || 0) : 0;
    const b1 = nextDef ? (nextDef.axisBase[k] || b0) : b0;
    const curBase = b0 + (b1 - b0) * ratio * 0.65;
    const mod = (g.axisMod && gaiaSn(g.axisMod[k])) || 0;
    const v = curBase
      + ((facAgg && facAgg.axes[k]) || 0)
      + ((glink && glink.axes[k]) || 0)
      + ((trAgg && trAgg.axes[k]) || 0)
      + mod;
    values[k] = Math.round(clamp(v, 0, 100));
  });

  const avg = Math.round((values.core + values.atmo + values.bio + values.order) / 4);
  const rows = GAIA_AXES.map(function (ax) {
    return {
      key: ax.key,
      label: dead ? ax.dead : ax.life,
      value: values[ax.key],
      desc: ax.desc,
    };
  });
  return { values: values, rows: rows, harmony: avg };
}

/* ---------- 信仰 / 战略算力（竣工后） ---------- */
function gaiaWonderRate(g) {
  return (g.wonders || []).reduce(function (a, w) {
    const d = gaiaWonderFind(w.id);
    return a + (d ? d.rate : 0);
  }, 0);
}
function gaiaFaithRate(g, trAgg) {
  if (!gaiaBorn(g)) return 0;
  const tr = trAgg || gaiaTraitAgg(g);
  const mult = 1 + gaiaWonderRate(g) + (tr.faithMult || 0);
  const base = GAIA_FAITH_HOUR * mult;
  // 死星重构后不再是"阉割版减半"，而是走高维战略算力，与生命线平起平坐！
  return Math.round(base * 100) / 100;
}
function gaiaFaithPending(g, trAgg) {
  if (!gaiaBorn(g) || !g.faithAt) return 0;
  const cap = GAIA_FAITH_CAP_H * 3600000;
  const ms = clamp(Date.now() - g.faithAt, 0, cap);
  return Math.floor(gaiaFaithRate(g, trAgg) * ms / 3600000);
}
function gaiaCanFeed(g) {
  const n = gaiaEpochOf(g);
  return n >= 4 && n < GAIA_EPOCH_MAX;
}

/* ---------- 副属性倾向 ---------- */
function gaiaMatTag(name) {
  const k = clean(name);
  if (!k) return 'plain';
  let best = 'plain';
  let bestN = 0;
  GAIA_TAGS.forEach(function (id) {
    const words = GAIA_TAG_WORDS[id] || [];
    let n = 0;
    for (let i = 0; i < words.length; i += 1) {
      const w = words[i];
      if (w && k.indexOf(w) >= 0) n += w.length;
    }
    if (n > bestN) { bestN = n; best = id; }
  });
  return best;
}

function gaiaMatList() {
  let g0 = null;
  try { g0 = readGroup(); } catch (e) { return []; }
  const rows = [];
  Object.keys((g0 && g0.store) || {}).forEach(function (k) {
    const s = g0.store[k];
    const n = Number(s && s.n) || 0;
    if (!(n > 0)) return;
    const price = groupMatPrice(k, s);
    const tag = gaiaMatTag(k);
    rows.push({
      name: k, n: n, unit: (s && s.u) || '', price: price,
      value: n * price, tag: tag, tagLabel: GAIA_TAG_LABEL[tag],
      cePer: Math.round((price / GAIA_CR_PER_CE) * GAIA_MAT_MULT * 100) / 100,
    });
  });
  rows.sort(function (a, b) { return b.value - a.value; });
  return rows;
}

function gaiaTiltAdd(g, tag, amount) {
  if (GAIA_TAGS.indexOf(tag) < 0) return;
  const n = Math.max(0, Number(amount) || 0);
  if (!(n > 0)) return;
  if (g.tiltLock || g.tiltManual) return;
  g.tilt[tag] = Math.round(((Number(g.tilt[tag]) || 0) + n) * 100) / 100;
}

function gaiaTiltId(g) {
  if (g && g.tiltManual) return g.tiltManual;
  if (g && g.tiltLock) return g.tiltLock;
  const t = (g && g.tilt) || {};
  const mech = Number(t.mech) || 0;
  const arcane = Number(t.arcane) || 0;
  const blood = Number(t.blood) || 0;
  if (!(mech > 0) && !(arcane > 0) && !(blood > 0)) return 'plain';
  if (mech >= arcane && mech >= blood) return 'mech';
  if (arcane >= blood) return 'arcane';
  return 'blood';
}

function gaiaTiltLabelFor(g) {
  const id = gaiaTiltId(g);
  if (g && g.planet === 'dead') return GAIA_TILT_DEAD_LABEL[id] || GAIA_TILT_DEAD_LABEL.plain;
  return GAIA_TILT_LABEL[id] || GAIA_TILT_LABEL.plain;
}

/* ---------- 现场状态（有生命女神） ---------- */
function gaiaGodState() {
  const g = readGaia();
  const gd = g.goddess || gaiaGoddessNorm({});
  const lv = gaiaGodLiveNorm(gd.live);
  const pick = {
    name: clean(gd.name),
    race: gaiaLookText(gd.look, 'race'),
    tilt: gaiaTiltLabelFor(g),
    hair: gaiaLookText(gd.look, 'hair'),
    style: gaiaLookText(gd.look, 'style'),
    eye: gaiaLookText(gd.look, 'eye'),
    other: clean(gd.shape),
    dress: clean(gd.dress),
    pose: '',
    place: '',
  };
  const rows = GAIA_GOD_LIVE.map(function (x) {
    const v = clean(lv[x.key]);
    if (v) return { key: x.key, label: x.label, value: v, src: 'ai' };
    const f = clean(pick[x.key]);
    return { key: x.key, label: x.label, value: f, src: f ? 'set' : 'none' };
  });
  return {
    ok: !!lv.at,
    at: lv.at,
    byAi: !!lv.byAi,
    rows: rows,
    empty: !rows.some(function (r) { return r.src !== 'none'; }),
  };
}

function gaiaGodLiveSave(src, byAi) {
  const g = readGaia();
  if (g.planet !== 'life') return { ok: false, msg: '死星采用星核主脑架构，无女神现场状态。' };
  const gd = g.goddess ? gaiaGoddessNorm(g.goddess) : gaiaGoddessNorm({});
  const o = src || {};
  const lv = { at: Date.now(), byAi: byAi !== false };
  GAIA_GOD_LIVE_KEYS.forEach(function (k) {
    lv[k] = String(o[k] == null ? '' : o[k]).replace(/[\r\n]+/g, ' ').slice(0, 80);
  });
  gd.live = lv;
  g.goddess = gd;
  gaiaLog(g, '按剧情更新了她的现场状态（' + (lv.byAi ? '副模型' : '手动') + '）。', g.epoch);
  writeGaia(g);
  return { ok: true, state: gaiaGodState() };
}

/* ---------- 面板完整状态视图 ---------- */
function gaiaTestMode(v) {
  if (v === undefined) {
    try { const S = readSettings(); return !!(S.gaiaTest || S.augTest); } catch (e) { return false; }
  }
  try {
    const S = readSettings();
    S.gaiaTest = !!v;
    S.augTest = !!v;
    writeSettings(S);
  } catch (e) { swallow('invariant', '读写设置', e); }
  return !!v;
}

function gaiaState() {
  const g = readGaia();
  const test = gaiaTestMode();
  const def = gaiaCur(g);
  const n = gaiaEpochOf(g);
  const cost = def ? def.cost : 0;
  const put = def ? (Number(g.put) || 0) : 0;
  const named = gaiaNamed(g);
  const born = gaiaBorn(g);
  const alive = g.planet === 'life';
  const goddessOk = !!(g.goddess && clean(g.goddess.name));
  const coreOk = !!(g.core && clean(g.core.name));
  const needGod = !!def && def.id === 6 && alive && !goddessOk;
  const needCore = !!def && def.id === 6 && !alive && !coreOk;

  const trAgg = gaiaTraitAgg(g);
  const glink = gaiaGroupLink();
  const facAgg = gaiaFacilityAgg(g);
  const telemetry = gaiaTelemetry(g, glink, facAgg, trAgg);

  const prev = [];
  for (let i = 0; i < n; i += 1) prev.push(GAIA_EPOCHS[i].name);
  const ready = !!def && (test || (named && put >= cost && !needGod && !needCore));
  let why = '';
  if (!def) why = alive ? '全部六个纪元重塑已竣工，神国已永固。' : '全部六个纪元已竣工，天体要塞全面上线。';
  else if (test) why = '【测试模式】已解除命名、能量与意志前置限制，可直接免费注入或推进「' + def.name + '」。';
  else if (!named) why = '请先为该行星命名（免费），命名后即可正式启动创世重塑工程。';
  else if (put < cost) why = '当前纪元尚需注入 ' + fmtMoney(Math.ceil(cost - put)) + ' CE（可通过凝视、CR 兑换、献祭物资或集团设施产出）。';
  else if (needGod) why = '神明降诞前须在「核心意志」中设定女神名字。';
  else if (needCore) why = '天体合拢前须在「核心意志」中指定星核主脑代号。';
  else why = '创生能量已达标，可执行「' + def.name + '」纪元突破。';

  const anom = (g.anom && !g.anom.picked && g.anom.epoch === n + 1) ? {
    epoch: g.anom.epoch, key: g.anom.key, title: g.anom.title, text: g.anom.text,
    options: ['a', 'b'].map(function (k) {
      const o = g.anom[k];
      return { id: k, label: o.label, desc: o.desc, cost: o.cost, can: test || !o.cost || g.ce >= o.cost };
    }),
  } : null;

  const tiltId = gaiaTiltId(g);
  const gazeCd = Math.round(GAIA_GAZE_CD * trAgg.gazeCdMult);
  const passiveCe = Math.round((glink.cePerTurn + facAgg.cePerTurn) * (1 + trAgg.prodMult));

  const wonderDefs = GAIA_WONDERS.filter(function (d) {
    if (d.route !== g.planet) return false;
    if (d.tilt && d.tilt !== tiltId) return false;
    return true;
  }).map(function (d) {
    return {
      id: d.id, name: d.name, cost: d.cost, rate: d.rate, desc: d.desc,
      built: g.wonders.some(function (w) { return w.id === d.id; }),
    };
  });

  const facilityDefs = GAIA_FACILITIES.filter(function (f) {
    return f.route === 'both' || f.route === g.planet;
  }).map(function (f) {
    const cur = (g.facilities || []).filter(function (x) { return x.id === f.id; })[0];
    const lv = cur ? cur.lv : 0;
    const secCount = (g.facilities || []).filter(function (x) {
      const fd = gaiaFacilityFind(x.id);
      return fd && fd.sector === f.sector;
    }).length;
    const secDef = GAIA_SECTORS.filter(function (s) { return s.id === f.sector; })[0];
    const full = !cur && secDef && secCount >= secDef.max;
    return {
      id: f.id, sector: f.sector, minEpoch: f.minEpoch, name: f.name,
      costCe: lv ? Math.round(f.costCe * (lv + 0.6)) : f.costCe,
      cePerTurn: f.cePerTurn, desc: f.desc, axes: f.axes,
      builtLv: lv, maxLv: 3, open: test || (n >= f.minEpoch && named), sectorFull: !test && !!full,
    };
  });

  const blessingDefs = GAIA_BLESSINGS.filter(function (b) {
    return b.route === g.planet;
  }).map(function (b) {
    return {
      id: b.id, name: b.name, cost: b.cost, desc: b.desc, brief: b.brief,
      active: (g.blessings || []).some(function (x) { return x.id === b.id; }),
    };
  });

  const wbState = typeof gaiaWbState === 'function' ? gaiaWbState() : { auto: true, books: [], syncedAt: 0 };

  return {
    ver: GAIA_VER,
    migratedFrom: g.migratedFrom || 0,
    on: g.on !== false,
    planet: g.planet,
    planetLabel: GAIA_PLANET[g.planet] || GAIA_PLANET.life,
    alive: alive,
    name: g.name,
    named: named,
    epoch: n,
    epochMax: GAIA_EPOCH_MAX,
    epochName: def ? def.name : (alive ? '神国永固' : '要塞上线'),
    done: prev,
    cur: gaiaEpochView(g, def),
    next: gaiaEpochView(g, GAIA_EPOCHS[n + 1] || null),
    cost: cost,
    put: put,
    progress: gaiaProgress(g),
    total: gaiaTotalPct(g),
    ce: g.ce,
    god: g.god,
    charged: g.charged,
    ready: ready,
    needGod: needGod,
    needCore: needCore,
    why: why,
    born: born,
    telemetry: telemetry,
    passiveCe: passiveCe,
    groupLink: glink,
    sectors: GAIA_SECTORS.map(function (s) {
      const facs = facAgg.rows.filter(function (f) { return f.sector === s.id; });
      const grps = glink.bySector[s.id] || [];
      return { id: s.id, name: s.name, sub: s.sub, max: s.max, facilities: facs, groupBuildings: grps };
    }),
    facilityDefs: facilityDefs,
    traits: trAgg.list.map(function (t) {
      return { id: t.id, name: t.name, badge: t.badge, fx: t.fx, desc: t.desc, effectText: t.effectText };
    }),
    traitEffects: { ceDisc: trAgg.ceDisc, prodMult: trAgg.prodMult, faithMult: trAgg.faithMult, gazeCdMult: trAgg.gazeCdMult },
    planetYear: gaiaPlanetYear(g),
    anom: anom,
    canFeed: test ? !born : gaiaCanFeed(g),
    feeds: g.feeds.slice(-6),
    relics: g.relics.slice(-6),
    tilt: { mech: g.tilt.mech, arcane: g.tilt.arcane, blood: g.tilt.blood },
    tiltManual: g.tiltManual,
    tiltLock: g.tiltLock,
    tilted: tiltId,
    tiltLabel: gaiaTiltLabelFor(g),
    goddess: g.goddess,
    goddessOk: goddessOk,
    goddessOpen: alive && (test || n >= 5),
    goddessLock: !test && alive && n >= GAIA_EPOCH_MAX,
    core: g.core,
    coreOk: coreOk,
    coreOpen: !alive && (test || n >= 5),
    coreLock: !test && !alive && n >= GAIA_EPOCH_MAX,
    godState: gaiaGodState(),
    personas: Object.keys(GAIA_PERSONA).map(function (k) {
      return { id: k, name: GAIA_PERSONA[k].name, call: GAIA_PERSONA[k].call, desc: GAIA_PERSONA[k].desc };
    }),
    looks: GAIA_LOOK_KEYS.map(function (k) {
      return {
        kind: k, label: GAIA_LOOK_LABEL[k],
        items: GAIA_LOOK[k].map(function (x) { return { id: x.id, name: x.name, sub: x.sub || '', desc: x.desc }; }),
      };
    }),
    corePersonas: Object.keys(GAIA_CORE_PERSONA).map(function (k) {
      return { id: k, name: GAIA_CORE_PERSONA[k].name, call: GAIA_CORE_PERSONA[k].call, desc: GAIA_CORE_PERSONA[k].desc };
    }),
    coreSpecs: GAIA_CORE_SPEC_KEYS.map(function (k) {
      return {
        kind: k, label: GAIA_CORE_SPEC_LABEL[k],
        items: GAIA_CORE_SPECS[k].map(function (x) { return { id: x.id, name: x.name, desc: x.desc }; }),
      };
    }),
    faith: g.faith,
    faithPending: gaiaFaithPending(g, trAgg),
    faithRate: gaiaFaithRate(g, trAgg),
    faithCap: GAIA_FAITH_CAP_H,
    wonders: g.wonders.map(function (w) { return { id: w.id, at: w.at }; }),
    wonderDefs: wonderDefs,
    blessingDefs: blessingDefs,
    blessings: (g.blessings || []).map(function (b) {
      const defB = gaiaBlessingFind(b.id);
      return { id: b.id, name: defB ? defB.name : b.id, brief: defB ? defB.brief : '', at: b.at };
    }),
    warBlessings: GAIA_WAR_BLESSINGS.map(function (w) {
      const lv = Math.floor(gaiaNum(g.war && g.war[w.id]));
      const pct = Math.round(lv * GAIA_WAR_STEP_RATE * 100);
      return {
        id: w.id, stat: w.stat, slot: w.slot, short: w.short, desc: w.desc,
        name: g.planet === 'dead' ? w.deadName : w.lifeName,
        lv: lv, pct: pct, mult: 1 + lv * GAIA_WAR_STEP_RATE,
        nextCost: gaiaWarStepCost(lv), fiveCost: gaiaWarRangeCost(lv, 5),
      };
    }),
    warTotalLv: GAIA_WAR_BLESSINGS.reduce(function (a, w) { return a + Math.floor(gaiaNum(g.war && g.war[w.id])); }, 0),
    events: g.events.map(function (e) { return { id: e.id, epoch: e.epoch, title: e.title, text: e.text, gain: e.gain || '', done: e.done }; }),
    pending: anom ? 1 : 0,
    log: g.log.slice(-30).map(function (x) { return { at: x.at, epoch: x.epoch, msg: x.msg }; }),
    crRate: GAIA_CR_PER_CE,
    matMult: GAIA_MAT_MULT,
    bornAt: g.bornAt,
    gazeCd: gazeCd,
    gazeLeft: test ? 0 : Math.max(0, gazeCd - (Date.now() - (g.gazeAt || 0))),
    testMode: test,
    wb: wbState,
  };
}

/* ---------- 命名 / 凝视 / 注入 / 突破 ---------- */
function gaiaSetName(name) {
  const v = clean(name).slice(0, 24);
  if (!v) return { ok: false, msg: '总得有个名字才叫得应。' };
  const g = readGaia();
  const was = g.name;
  g.name = v;
  if (!g.startAt) g.startAt = Date.now();
  gaiaLog(g, was ? '把星球的称号改成了「' + v + '」。' : '锚定了星球「' + v + '」，改造正式开始。', g.epoch);
  writeGaia(g);
  return { ok: true, name: v, state: gaiaState() };
}

function gaiaGaze() {
  const g = readGaia();
  const test = gaiaTestMode();
  if (!test && !gaiaNamed(g)) return { ok: false, msg: '还没有名字的星球，连「看」都不知该看向哪。' };
  const trAgg = gaiaTraitAgg(g);
  const cd = Math.round(GAIA_GAZE_CD * trAgg.gazeCdMult);
  const left = cd - (Date.now() - (g.gazeAt || 0));
  if (!test && left > 0) {
    return { ok: false, msg: '星光尚在余温之中，请等 ' + Math.ceil(left / 1000) + ' 秒再凝视。' };
  }
  const def = gaiaCur(g);
  const scenes = def ? def.scenes : (GAIA_EPOCHS[GAIA_EPOCH_MAX - 1].scenes);
  const text = scenes[(g.gazeN || 0) % scenes.length];
  g.gazeAt = Date.now();
  g.gazeN = (g.gazeN || 0) + 1;
  g.ce = Math.round((g.ce + GAIA_GAZE_CE) * 100) / 100;
  if (g.gazeN % 5 === 0) gaiaLog(g, '凝视：' + text, g.epoch);
  writeGaia(g);
  return { ok: true, text: text, ce: GAIA_GAZE_CE, testMode: test, state: gaiaState() };
}

function gaiaAnomMake(g, def) {
  if (!def) return null;
  const seen = Array.isArray(g.anomSeen) ? g.anomSeen.slice() : [];
  let pool = GAIA_ANOMS.filter(function (x) { return seen.indexOf(x.key) < 0; });
  if (!pool.length) pool = GAIA_ANOMS.slice();
  const src0 = pool[Math.floor(Math.random() * pool.length)];
  if (!src0) return null;
  if (seen.indexOf(src0.key) < 0) seen.push(src0.key);
  g.anomSeen = seen.slice(-GAIA_ANOMS.length);
  const mk = function (o) {
    const eff = (o && o.eff) || {};
    const ax = eff.axes || {};
    return {
      label: o.label,
      cost: Math.max(0, Math.floor(Number(o.cost) || 0)),
      desc: o.desc || '',
      result: o.result || '',
      gain: o.gain || '',
      eff: {
        put: gaiaSn(eff.put), ce: gaiaSn(eff.ce), god: gaiaSn(eff.god), faith: gaiaSn(eff.faith),
        trait: clean(eff.trait || ''),
        axes: { core: gaiaSn(ax.core), atmo: gaiaSn(ax.atmo), bio: gaiaSn(ax.bio), order: gaiaSn(ax.order) },
      },
      rand: (Array.isArray(o.rand) ? o.rand : []).map(function (r) {
        const e = (r && r.eff) || {};
        const rax = e.axes || {};
        return {
          p: gaiaNum(r && r.p, 1),
          result: (r && r.result) || '',
          gain: (r && r.gain) || '',
          eff: {
            put: gaiaSn(e.put), ce: gaiaSn(e.ce), god: gaiaSn(e.god), faith: gaiaSn(e.faith),
            trait: clean(e.trait || ''),
            axes: { core: gaiaSn(rax.core), atmo: gaiaSn(rax.atmo), bio: gaiaSn(rax.bio), order: gaiaSn(rax.order) },
          },
        };
      }),
    };
  };
  return { epoch: def.id, key: src0.key, title: src0.title, text: src0.text, picked: '', note: '', a: mk(src0.a), b: mk(src0.b) };
}

function gaiaApplyEff(g, def, eff) {
  const e = eff || {};
  const bits = [];
  if (e.put && def) {
    const d = Math.round(def.cost * e.put);
    g.put = clamp(Math.round(((Number(g.put) || 0) + d) * 100) / 100, 0, def.cost);
    bits.push('进度 ' + (d >= 0 ? '+' : '') + Math.round(e.put * 100) + '%');
  }
  if (e.ce) {
    g.ce = Math.max(0, Math.round((g.ce + e.ce) * 100) / 100);
    bits.push('创生能量 ' + (e.ce >= 0 ? '+' : '') + fmtMoney(e.ce) + ' CE');
  }
  if (e.god) {
    g.god = Math.max(0, Math.floor(g.god + e.god));
    bits.push('神性结晶 ' + (e.god >= 0 ? '+' : '') + e.god);
  }
  if (e.faith) {
    g.faith = Math.max(0, gaiaNum(g.faith) + e.faith);
    bits.push((g.planet === 'dead' ? '战略算力 ' : '信仰 ') + (e.faith >= 0 ? '+' : '') + e.faith);
  }
  if (e.trait && gaiaTraitFind(e.trait)) {
    if (g.traits.indexOf(e.trait) < 0) {
      g.traits.push(e.trait);
      const tr = gaiaTraitFind(e.trait);
      bits.push('特质「' + tr.name + '」');
    }
  }
  if (e.axes && typeof e.axes === 'object') {
    if (!g.axisMod) g.axisMod = { core: 0, atmo: 0, bio: 0, order: 0 };
    ['core', 'atmo', 'bio', 'order'].forEach(function (ak) {
      const dv = gaiaSn(e.axes[ak]);
      if (dv) g.axisMod[ak] = clamp((g.axisMod[ak] || 0) + dv, -20, 30);
    });
  }
  return bits;
}

function gaiaEventsDraw(g, def) {
  if (!def) return [];
  const n = def.id;
  if ((Number(g.evEpoch) || 0) >= n) return [];
  g.evEpoch = n;
  const pool = GAIA_EVENTS[n - 1] || [];
  const idx = [];
  while (idx.length < Math.min(2, pool.length)) {
    const k = Math.floor(Math.random() * pool.length);
    if (idx.indexOf(k) < 0) idx.push(k);
  }
  const out = idx.map(function (k) {
    const e = pool[k];
    gaiaApplyEff(g, def, e.eff);
    const ev = { id: 'e' + n + '_' + (k + 1), epoch: n, title: e.title, text: e.text, gain: e.gain || '', done: true };
    g.events.push(ev);
    return ev;
  });
  if (g.events.length > GAIA_EVENT_MAX) g.events = g.events.slice(-GAIA_EVENT_MAX);
  if (out.length) {
    gaiaLog(g, '星球回敬了 ' + out.length + ' 件事：' + out.map(function (x) { return '「' + x.title + '」'; }).join('、') + '。', n);
  }
  return out;
}

function gaiaEventBrief(list) {
  return (list || []).map(function (e) {
    return '【' + e.title + '】' + GAIA_NL + e.text + (e.gain ? (GAIA_NL + '（' + e.gain + '）') : '');
  }).join(GAIA_NL + GAIA_NL);
}

function gaiaPour(n) {
  const g = readGaia();
  const test = gaiaTestMode();
  const def = gaiaCur(g);
  if (!test && !gaiaNamed(g)) return { ok: false, msg: '先命名，再注入。' };
  if (!def) return { ok: false, msg: '六个纪元都走完了，这颗星球不需要更多推进能量了。' };
  const rawN = (test && (n === undefined || n === '' || n === null)) ? def.cost : Number(n);
  const want = Math.floor(rawN || 0);
  if (!(want > 0)) return { ok: false, msg: '注入的数量要大于 0。' };
  if (!test && !(g.ce >= want)) {
    return { ok: false, msg: '创生能量不够：要 ' + fmtMoney(want) + ' CE，现在只有 ' + fmtMoney(Math.floor(g.ce)) + ' CE。' };
  }
  const trAgg = gaiaTraitAgg(g);
  const mult = 1 + (trAgg.ceDisc || 0);
  const room = Math.max(0, def.cost - (Number(g.put) || 0));
  const maxSpend = Math.ceil(room / mult);
  const baseAmt = Math.min(want, maxSpend);
  const spend = test ? 0 : baseAmt;
  const gainPut = Math.min(room, Math.round(baseAmt * mult * 100) / 100);
  if (!test) g.ce = Math.round((g.ce - spend) * 100) / 100;
  g.put = Math.round(((Number(g.put) || 0) + gainPut) * 100) / 100;
  gaiaLog(g, (test ? '【测试模式】免费注入 ' : ('注入 ' + fmtMoney(spend) + ' CE 到')) + (test ? fmtMoney(gainPut) + ' 能量到' : '') + '「' + def.name + '」（转化 ' + fmtMoney(gainPut) + '），当前进度 ' + Math.min(100, Math.round(g.put / def.cost * 100)) + '%。', g.epoch);
  const evs = gaiaEventsDraw(g, def);
  const evText = gaiaEventBrief(evs);
  let anomNote = '';
  if ((!g.anom || g.anom.epoch !== def.id) && g.put >= def.cost * 0.5) {
    g.anom = gaiaAnomMake(g, def);
    if (g.anom) { anomNote = g.anom.title; gaiaLog(g, '亚空间异象「' + g.anom.title + '」出现。', g.epoch); }
  }
  writeGaia(g);
  return { ok: true, ce: spend, gained: gainPut, testMode: test, anomNote: anomNote, events: evs.length, evText: evText, state: gaiaState() };
}

function gaiaAnomPick(id) {
  const g = readGaia();
  const test = gaiaTestMode();
  const a = g.anom;
  if (!a || a.picked) return { ok: false, msg: '现在没有待处理的异象。' };
  const k = String(id) === 'b' ? 'b' : (String(id) === 'a' ? 'a' : '');
  if (!k) return { ok: false, msg: '必须在两条分支中择一决断。' };
  const opt = a[k];
  const def = gaiaCur(g) || GAIA_EPOCHS[a.epoch - 1];
  if (!test && opt.cost > 0 && g.ce < opt.cost) {
    return { ok: false, msg: '这一项要 ' + fmtMoney(opt.cost) + ' CE，现在只有 ' + fmtMoney(Math.floor(g.ce)) + ' CE。' };
  }
  const spent = (!test && opt.cost > 0) ? opt.cost : 0;
  if (spent > 0) g.ce = Math.round((g.ce - spent) * 100) / 100;
  let eff = opt.eff;
  let result = opt.result || '';
  let gain = opt.gain || '';
  if (opt.rand && opt.rand.length) {
    const roll = Math.random();
    let acc = 0;
    let pick = opt.rand[opt.rand.length - 1];
    for (let i = 0; i < opt.rand.length; i += 1) {
      acc += opt.rand[i].p;
      if (roll < acc) { pick = opt.rand[i]; break; }
    }
    eff = pick.eff;
    result = (result ? result + GAIA_NL : '') + (pick.result || '');
    gain = pick.gain || '';
  }
  const bits = [];
  if (spent > 0) bits.push('花 ' + fmtMoney(spent) + ' CE');
  else if (test && opt.cost > 0) bits.push('测试模式免耗 ' + fmtMoney(opt.cost) + ' CE');
  const effBits = gaiaApplyEff(g, def, eff);
  effBits.forEach(function (x) { bits.push(x); });
  a.picked = k;
  a.note = opt.label;
  gaiaLog(g, '异象「' + a.title + '」：' + opt.label + (bits.length ? '（' + bits.join('、') + '）' : '') + '。', a.epoch);
  writeGaia(g);
  const text = [
    '【' + a.title + '】',
    a.text,
    '你选了：' + opt.label + (spent ? '（' + fmtMoney(spent) + ' CE）' : (test && opt.cost ? '（测试模式免耗）' : '')),
    result || '',
    gain ? ('（' + gain + '）') : '',
  ].filter(Boolean).join(GAIA_NL);
  return { ok: true, picked: k, bits: bits, text: text, testMode: test, state: gaiaState() };
}

function gaiaBreakthrough() {
  const g = readGaia();
  const test = gaiaTestMode();
  if (!test && !gaiaNamed(g)) return { ok: false, msg: '先给星球命名。' };
  const def = gaiaCur(g);
  if (!def) return { ok: false, msg: '六个纪元都走完了。' };
  const put = Number(g.put) || 0;
  if (!test && put < def.cost) {
    return { ok: false, msg: '「' + def.name + '」还差 ' + fmtMoney(Math.ceil(def.cost - put)) + ' CE 才推得动。' };
  }
  if (!test && def.id === 6 && g.planet === 'life' && !(g.goddess && clean(g.goddess.name))) {
    return { ok: false, msg: '她还没有名字：去「核心意志」一栏把女神名字填上，再让她降诞。' };
  }
  if (!test && def.id === 6 && g.planet === 'dead' && !(g.core && clean(g.core.name))) {
    return { ok: false, msg: '星核主脑还没有代号：去「核心意志」一栏填上主脑代号，再完成合拢上线。' };
  }
  if (g.anom && !g.anom.picked) { g.anom.picked = 'missed'; g.anom.note = '没来得及处理'; }
  g.epoch = Math.min(GAIA_EPOCH_MAX, gaiaEpochOf(g) + 1);
  g.put = 0;
  gaiaLog(g, (test ? '【测试模式】突破「' : '突破「') + def.name + '·' + def.sub + '」完成。', g.epoch);
  if (g.epoch === 5 && !g.tiltManual) {
    g.tiltLock = gaiaTiltId(g);
    gaiaLog(g, '星球核心意志成型，倾向锁定为「' + gaiaTiltLabelFor(g) + '」。', g.epoch);
  }
  if (g.epoch >= GAIA_EPOCH_MAX) {
    g.bornAt = Date.now();
    g.faithAt = Date.now();
    if (g.planet === 'life') {
      const gd = g.goddess ? gaiaGoddessNorm(g.goddess) : null;
      if (gd) { gd.at = g.bornAt; g.goddess = gd; }
    } else {
      const cr = g.core ? gaiaCoreNorm(g.core) : null;
      if (cr) { cr.at = g.bornAt; g.core = cr; }
    }
    const relic = gaiaMakeRelic(g);
    if (relic) {
      g.relics.push(relic);
      gaiaLog(g, (g.planet === 'life' ? '降诞的余波凝成「' : '主脑校准铸出「') + relic.name + '」（' + relic.grade + '）。', g.epoch);
    }
  }
  const evs = g.epoch >= GAIA_EPOCH_MAX ? gaiaEventsDraw(g, GAIA_EPOCHS[GAIA_EPOCH_MAX - 1]) : [];
  writeGaia(g);
  return { ok: true, epoch: g.epoch, text: gaiaEpochText(g, def), testMode: test, events: evs.length, evText: gaiaEventBrief(evs), state: gaiaState() };
}

function gaiaMakeRelic(g) {
  const tilt = gaiaTiltId(g);
  const trAgg = gaiaTraitAgg(g);
  const score = Math.floor(g.god) + (trAgg.gradeBonus || 0);
  const grade = (GAIA_RELIC_GRADE.filter(function (x) { return score >= x.min; })[0] || GAIA_RELIC_GRADE[2]).label;
  const top = gaiaTopFeed(g);
  if (g.planet === 'dead') {
    const pool = GAIA_DS_RELIC_NAMES[tilt] || GAIA_DS_RELIC_NAMES.plain;
    const idx = (Math.floor(g.god) + (g.relics || []).length) % pool.length;
    const bits = ['以「' + gaiaTiltLabelFor(g) + '」为蓝本铸造的终极星核信标。'];
    if (top) bits.push('主材融铸了「' + top + '」。');
    bits.push('掌握它即可调动整座天体要塞的最高指令权。');
    return { name: pool[idx], grade: grade, text: bits.join(''), at: Date.now() };
  }
  const pool = GAIA_RELIC_NAMES[tilt] || GAIA_RELIC_NAMES.plain;
  const idx = (Math.floor(g.god) + (g.relics || []).length) % pool.length;
  const bits = ['由' + gaiaTiltLabelFor(g) + '的灵脉在她降诞的余波里凝成。'];
  if (top) bits.push('材质偏向了「' + top + '」——那是你喂给她最多的东西。');
  bits.push('握在手里时，能听见这颗星球的脉搏。');
  return { name: pool[idx], grade: grade, text: bits.join(''), at: Date.now() };
}

function gaiaTopFeed(g) {
  const tally = {};
  (g.feeds || []).forEach(function (f) { tally[f.mat] = (tally[f.mat] || 0) + (f.n || 1); });
  let best = '';
  let bestN = 0;
  Object.keys(tally).forEach(function (k) { if (tally[k] > bestN) { bestN = tally[k]; best = k; } });
  return best;
}

/* ---------- 区块设施建造与集团回合吸收 ---------- */
function gaiaBuildFacility(id) {
  const g = readGaia();
  const test = gaiaTestMode();
  if (!test && !gaiaNamed(g)) return { ok: false, msg: '先给星球命名，再展开区块建设。' };
  const def = gaiaFacilityFind(id);
  if (!def) return { ok: false, msg: '没有这项星球设施。' };
  if (def.route !== 'both' && def.route !== g.planet) {
    return { ok: false, msg: '「' + def.name + '」不适用于当前星球路线。' };
  }
  const ep = gaiaEpochOf(g);
  if (!test && ep < def.minEpoch) {
    return { ok: false, msg: '「' + def.name + '」需第 ' + def.minEpoch + ' 纪元后解锁。' };
  }
  const cur = (g.facilities || []).filter(function (x) { return x.id === def.id; })[0];
  if (cur && cur.lv >= 3) return { ok: false, msg: '「' + def.name + '」已升至最高 Lv3。' };
  if (!test && !cur) {
    const secDef = GAIA_SECTORS.filter(function (s) { return s.id === def.sector; })[0];
    const used = (g.facilities || []).filter(function (x) {
      const fd = gaiaFacilityFind(x.id);
      return fd && fd.sector === def.sector;
    }).length;
    if (secDef && used >= secDef.max) {
      return { ok: false, msg: '「' + secDef.name + '」区块槽位已满（' + used + '/' + secDef.max + '），先升级或拆除一座。' };
    }
  }
  const lv = cur ? cur.lv : 0;
  const baseCost = lv ? Math.round(def.costCe * (lv + 0.6)) : def.costCe;
  const cost = test ? 0 : baseCost;
  if (!test && g.ce < cost) {
    return { ok: false, msg: '创生能量不够：需要 ' + fmtMoney(cost) + ' CE，当前仅 ' + fmtMoney(Math.floor(g.ce)) + ' CE。' };
  }
  if (!test) g.ce = Math.round((g.ce - cost) * 100) / 100;
  if (cur) {
    cur.lv += 1;
    cur.at = Date.now();
    gaiaLog(g, (test ? '【测试模式】免费扩建「' : '扩建「') + def.name + '」至 Lv' + cur.lv + (test ? '。' : '（花费 ' + cost + ' CE）。'), ep);
  } else {
    g.facilities.push({ id: def.id, lv: 1, at: Date.now() });
    gaiaLog(g, (test ? '【测试模式】免费建造「' : '在星球建造「') + def.name + (test ? '」。' : '」（花费 ' + cost + ' CE）。'), ep);
  }
  writeGaia(g);
  return { ok: true, id: def.id, lv: cur ? cur.lv : 1, cost: cost, testMode: test, state: gaiaState() };
}

function gaiaRemoveFacility(id) {
  const g = readGaia();
  const k = clean(id);
  const idx = (g.facilities || []).findIndex(function (x) { return x.id === k; });
  if (idx < 0) return { ok: false, msg: '未建有该设施。' };
  const def = gaiaFacilityFind(k);
  g.facilities.splice(idx, 1);
  gaiaLog(g, '拆除了星球设施「' + (def ? def.name : k) + '」。', g.epoch);
  writeGaia(g);
  return { ok: true, state: gaiaState() };
}

/* 集团回合结算后自动吸纳星球与集团设施的回合 CE 产出 */
function gaiaTurnPulse(round) {
  const g = readGaia();
  if (!gaiaNamed(g)) return { ok: false, skip: true };
  const trAgg = gaiaTraitAgg(g);
  const glink = gaiaGroupLink();
  const facAgg = gaiaFacilityAgg(g);
  const rawCe = glink.cePerTurn + facAgg.cePerTurn;
  if (!(rawCe > 0)) return { ok: true, ce: 0 };
  const gain = Math.round(rawCe * (1 + trAgg.prodMult));
  g.ce = Math.round((g.ce + gain) * 100) / 100;
  gaiaLog(g, '回合共振（R' + (round || 0) + '）：星球设施与集团建筑回流 ' + gain + ' CE。', g.epoch);
  writeGaia(g);
  return { ok: true, ce: gain };
}

/* ---------- 充能 / 胎教 / 核心淬炼 ---------- */
function gaiaChargeCr(amount, couponRate) {
  const ce = Math.floor(Number(amount) || 0);
  if (!(ce > 0)) return { ok: false, msg: '至少要换 1 点创生能量。' };
  const rawNeed = ce * GAIA_CR_PER_CE;
  const disc = (couponRate && rawNeed > 0 && typeof couponPreview === 'function')
    ? couponPreview(rawNeed, couponRate)
    : { ok: true, used: false, raw: rawNeed, final: rawNeed, saved: 0, rate: 0 };
  if (!disc.ok) return { ok: false, msg: disc.msg };
  const need = disc.final;
  const L0 = readLedger();
  if ((Number(L0.money) || 0) < need) {
    return { ok: false, msg: 'CR 不够：' + ce + ' CE 需要 ' + fmtMoney(need) + ' CR，账上只有 ' + fmtMoney(L0.money) + ' CR。' };
  }
  L0.money = Math.round(((Number(L0.money) || 0) - need) * 100) / 100;
  const g = readGaia();
  g.ce = Math.round((g.ce + ce) * 100) / 100;
  g.charged += ce;
  gaiaLog(g, '投入 ' + fmtMoney(need) + ' CR，换得 ' + fmtQty(ce) + ' 创生能量。', g.epoch);
  const commitGaiaCr = function () {
    writeLedger(L0);
    writeGaia(g);
    if (disc.used && typeof couponConsume === 'function') couponConsume(disc.rate, disc.saved);
  };
  if (typeof batchVars === 'function') batchVars('chat', commitGaiaCr);
  else commitGaiaCr();
  return { ok: true, ce: ce, cr: need, rawCr: rawNeed, saved: disc.saved, couponRate: disc.rate, state: gaiaState() };
}

function gaiaChargeMat(mat, qty) {
  const name = clean(mat);
  if (!name) return { ok: false, msg: '先选一样物资。' };
  const g0 = readGroup();
  const have = g0.store[name];
  if (!have || !(Number(have.n) > 0)) return { ok: false, msg: '仓库里没有「' + name + '」。' };
  const raw = Number(qty);
  const n = (qty === '' || qty == null || !isFinite(raw)) ? Number(have.n) : raw;
  if (!(n > 0)) return { ok: false, msg: '数量要大于 0。' };
  if (n > Number(have.n)) {
    return { ok: false, msg: '仓库只有 ' + fmtQty(have.n) + (have.u ? ' ' + have.u : '') + '。' };
  }
  const price = groupMatPrice(name, have);
  const value = n * price;
  const ce = Math.floor((value / GAIA_CR_PER_CE) * GAIA_MAT_MULT);
  if (!(ce > 0)) {
    return { ok: false, msg: '这点物资只值 ' + fmtMoney(value) + ' CR，折不出 1 CE——多给一些，或者换点值钱的。' };
  }
  const tag = gaiaMatTag(name);
  g0.store[name].n = Math.round((Number(have.n) - n) * 1e6) / 1e6;
  if (!(g0.store[name].n > 0)) delete g0.store[name];
  writeGroup(g0);
  const g = readGaia();
  g.ce = Math.round((g.ce + ce) * 100) / 100;
  g.charged += ce;
  gaiaTiltAdd(g, tag, ce);
  gaiaLog(g, '献祭 ' + name + ' ' + fmtQty(n) + (have.u ? ' ' + have.u : '')
    + '（估值 ' + fmtMoney(value) + ' CR），换得 ' + fmtQty(ce) + ' 创生能量'
    + (tag === 'plain' ? '。' : '，倾向偏向「' + GAIA_TAG_LABEL[tag] + '」。'), g.epoch);
  writeGaia(g);
  return { ok: true, ce: ce, tag: tag, mat: name, n: n, value: value, state: gaiaState() };
}

function gaiaFeed(mat, qty) {
  const test = gaiaTestMode();
  let name = clean(mat);
  if (!name && test) name = '虚空灵粹（测试）';
  if (!name) return { ok: false, msg: '先选一样要融入核心的材料。' };
  const g = readGaia();
  if (!test && !gaiaCanFeed(g)) {
    if (gaiaBorn(g)) return { ok: false, msg: '核心已经彻底降诞/上线：孕育淬炼期已结束。' };
    return { ok: false, msg: '需要达到第 4 纪元「翠绿纪元」之后才能开始孕育胎教 / 星核淬炼。' };
  }
  if (test && gaiaBorn(g)) {
    return { ok: false, msg: '核心已经彻底降诞/上线：孕育淬炼期已结束。' };
  }
  const raw = Number(qty);
  const n = (qty === '' || qty == null || !isFinite(raw)) ? 1 : Math.floor(raw);
  if (!(n > 0)) return { ok: false, msg: '数量要大于 0。' };
  if (!test) {
    const g0 = readGroup();
    const have = g0.store[name];
    if (!have || !(Number(have.n) > 0)) return { ok: false, msg: '仓库里没有「' + name + '」。' };
    if (n > Number(have.n)) return { ok: false, msg: '仓库只有 ' + fmtQty(have.n) + (have.u ? ' ' + have.u : '') + '。' };
    g0.store[name].n = Math.round((Number(have.n) - n) * 1e6) / 1e6;
    if (!(g0.store[name].n > 0)) delete g0.store[name];
    writeGroup(g0);
  }
  g.god = Math.floor(g.god + n);
  g.feeds.push({ mat: name, n: n, at: Date.now() });
  if (g.feeds.length > 12) g.feeds = g.feeds.slice(-12);
  const tag = gaiaMatTag(name);
  gaiaTiltAdd(g, tag, n * 10);
  gaiaLog(g, (test ? '【测试模式】免耗融入 ' : (g.planet === 'dead' ? '星核淬炼：' : '神性胎教：') + '融入 ') + name + ' ' + fmtQty(n) + '，结晶 +' + n + '（共 ' + g.god + '）。', g.epoch);
  writeGaia(g);
  return { ok: true, god: g.god, n: n, testMode: test, state: gaiaState() };
}

/* ---------- 竣工之后：信仰 / 算力、奇观与赐福 ---------- */
function gaiaHarvest() {
  const g = readGaia();
  const test = gaiaTestMode();
  if (!test && !gaiaBorn(g)) return { ok: false, msg: '星球还没竣工，暂时没有产出可收。' };
  const pend = gaiaFaithPending(g);
  if (!test && !(pend > 0)) return { ok: false, msg: '才过了一会儿：现在还没有攒下新的份额。' };
  const n = pend > 0 ? pend : 100;
  g.faith = Math.round((g.faith + n) * 100) / 100;
  g.faithAt = Date.now();
  gaiaLog(g, (test && pend <= 0 ? '【测试模式】试收' : '收取') + (g.planet === 'dead' ? '战略算力 ' : '信仰 ') + fmtMoney(n) + '（累计 ' + fmtMoney(g.faith) + '）。', g.epoch);
  writeGaia(g);
  return { ok: true, got: n, testMode: test, state: gaiaState() };
}

function gaiaBuildWonder(id) {
  const g = readGaia();
  const test = gaiaTestMode();
  if (!test && !gaiaBorn(g)) return { ok: false, msg: '奇观 / 超级工程要等星球竣工之后才立得起来。' };
  const def = gaiaWonderFind(id);
  if (!def) return { ok: false, msg: '没有这座奇观。' };
  if (def.route !== g.planet) return { ok: false, msg: '该奇观不属于当前行星路线。' };
  if (!test && def.tilt && def.tilt !== gaiaTiltId(g)) return { ok: false, msg: '需要行星倾向为「' + (GAIA_TILT_LABEL[def.tilt] || def.tilt) + '」方可修建。' };
  if (g.wonders.some(function (w) { return w.id === def.id; })) return { ok: false, msg: '「' + def.name + '」已经建好了。' };
  const resName = g.planet === 'dead' ? '战略算力' : '信仰';
  if (!test && !(g.faith >= def.cost)) {
    return { ok: false, msg: resName + '不够：「' + def.name + '」要 ' + fmtMoney(def.cost) + '，现在只有 ' + fmtMoney(Math.floor(g.faith)) + '。' };
  }
  if (!test) g.faith = Math.round((g.faith - def.cost) * 100) / 100;
  g.wonders.push({ id: def.id, at: Date.now() });
  gaiaLog(g, (test ? '【测试模式】免费建成「' : '建成「') + def.name + '」，产出速率 +' + Math.round(def.rate * 100) + '%。', g.epoch);
  writeGaia(g);
  return { ok: true, wonder: def.name, id: def.id, testMode: test, state: gaiaState() };
}

function gaiaExchange() {
  const g = readGaia();
  const test = gaiaTestMode();
  if (!test && !(g.faith >= 1)) return { ok: false, msg: (g.planet === 'dead' ? '战略算力' : '信仰') + '不够 1 点。' };
  const amt = g.faith >= 1 ? g.faith : 10;
  const ce = Math.floor(amt * GAIA_FAITH_CE);
  const used = (test && g.faith < 1) ? 0 : (Math.round((ce / GAIA_FAITH_CE) * 100) / 100);
  if (used > 0) g.faith = Math.round((g.faith - used) * 100) / 100;
  g.ce = Math.round((g.ce + ce) * 100) / 100;
  gaiaLog(g, (used === 0 ? '【测试模式】凭空凝成 ' : '将 ' + fmtMoney(used) + ' 凝成 ') + fmtMoney(ce) + ' CE。', g.epoch);
  writeGaia(g);
  return { ok: true, ce: ce, used: used, testMode: test, state: gaiaState() };
}

function gaiaActivateBlessing(id) {
  const g = readGaia();
  const test = gaiaTestMode();
  if (!test && !gaiaBorn(g)) return { ok: false, msg: '需竣工成神国或要塞后才可施行。' };
  const def = gaiaBlessingFind(id);
  if (!def || def.route !== g.planet) return { ok: false, msg: '当前路线无此协议。' };
  const resName = g.planet === 'dead' ? '战略算力' : '信仰';
  if (!test && g.faith < def.cost) {
    return { ok: false, msg: resName + '不足：需要 ' + fmtMoney(def.cost) + '，现有 ' + fmtMoney(Math.floor(g.faith)) + '。' };
  }
  const cost = test ? 0 : def.cost;
  if (cost > 0) g.faith = Math.round((g.faith - cost) * 100) / 100;
  if (def.ceBack) g.ce = Math.round((g.ce + def.ceBack) * 100) / 100;
  const exist = (g.blessings || []).filter(function (b) { return b.id === def.id; })[0];
  if (exist) exist.at = Date.now();
  else g.blessings.push({ id: def.id, at: Date.now() });
  gaiaLog(g, (test ? '【测试模式】免费发动「' : '发动「') + def.name + '」（消耗 ' + cost + ' ' + resName + '）。', g.epoch);
  writeGaia(g);
  const text = '【' + (g.name || '亚空间私属行星') + ' · ' + def.name + '】' + GAIA_NL + def.brief;
  return { ok: true, id: def.id, name: def.name, text: text, testMode: test, state: gaiaState() };
}

/* ---------- 常驻战争星轮赐福（九维属性：外八+中枢意志） ---------- */
function gaiaWarBuffs() {
  const g = readGaia();
  const byStat = {};
  const list = [];
  let totalLv = 0;
  let sumMult = 0;
  GAIA_WAR_BLESSINGS.forEach(function (w) {
    const lv = Math.floor(gaiaNum(g.war && g.war[w.id]));
    const mult = 1 + lv * GAIA_WAR_STEP_RATE;
    const pct = Math.round(lv * GAIA_WAR_STEP_RATE * 100);
    byStat[w.stat] = { id: w.id, stat: w.stat, lv: lv, mult: mult, pct: pct, name: g.planet === 'dead' ? w.deadName : w.lifeName };
    totalLv += lv;
    sumMult += mult;
    if (lv > 0) list.push(byStat[w.stat]);
  });
  return {
    totalLv: totalLv,
    avgMult: sumMult / GAIA_WAR_BLESSINGS.length,
    byStat: byStat,
    active: list,
  };
}

function gaiaWarApplyStats(baseStats, fallbackPower) {
  const src = (baseStats && typeof baseStats === 'object') ? baseStats : {};
  const wb = gaiaWarBuffs();
  const outStats = {};
  let hasStats = false;
  const bonusMap = {};

  Object.keys(src).forEach(function (k) {
    const v = Number(src[k]);
    if (!isFinite(v)) return;
    hasStats = true;
    const info = wb.byStat[k];
    const mult = info ? info.mult : 1;
    const nv = mult > 1 ? Math.round(v * mult) : v;
    outStats[k] = nv;
    if (info && info.lv > 0) bonusMap[k] = { base: v, buffed: nv, pct: info.pct, lv: info.lv };
  });

  let basePow = 0;
  let power = 0;
  if (hasStats) {
    basePow = typeof calcUnitPower === 'function' ? calcUnitPower(src) : (Number(fallbackPower) || 0);
    power = typeof calcUnitPower === 'function' ? calcUnitPower(outStats) : basePow;
  } else {
    const fb = Number(fallbackPower) || 0;
    basePow = fb;
    power = wb.totalLv > 0 ? Math.round(fb * wb.avgMult) : fb;
  }

  return {
    basePower: Math.round(basePow),
    power: Math.round(power),
    stats: outStats,
    bonusMap: bonusMap,
    totalLv: wb.totalLv,
    avgMult: wb.avgMult,
  };
}

function gaiaUpgradeWar(id, steps) {
  const g = readGaia();
  const test = gaiaTestMode();
  if (!test && !gaiaBorn(g)) return { ok: false, msg: '需竣工成神国或要塞后才可祝圣战争星轮。' };
  const def = gaiaWarFind(id);
  if (!def) return { ok: false, msg: '未找到该项战争赐福。' };
  const n = clamp(Math.floor(Number(steps) || 1), 1, 50);
  const curLv = Math.floor(gaiaNum(g.war && g.war[def.id]));
  const totalCost = gaiaWarRangeCost(curLv, n);
  const resName = g.planet === 'dead' ? '战略算力' : '信仰';
  if (!test && g.faith < totalCost) {
    return { ok: false, msg: resName + '不足：连升 ' + n + ' 级需要 ' + fmtMoney(totalCost) + '，现有 ' + fmtMoney(Math.floor(g.faith)) + '。' };
  }
  const paid = test ? 0 : totalCost;
  if (paid > 0) g.faith = Math.round((g.faith - paid) * 100) / 100;
  if (!g.war || typeof g.war !== 'object') g.war = {};
  g.war[def.id] = curLv + n;
  const label = g.planet === 'dead' ? def.deadName : def.lifeName;
  const pct = Math.round(g.war[def.id] * GAIA_WAR_STEP_RATE * 100);
  gaiaLog(g, (test ? '【测试模式】免费祝圣「' : '祝圣「') + label + '（' + def.stat + '）」至 Lv.' + g.war[def.id]
    + '（总加成 +' + pct + '%，消耗 ' + paid + ' ' + resName + '）。', g.epoch);
  writeGaia(g);
  try { if (typeof gaiaWbSyncSoon === 'function') gaiaWbSyncSoon({}); } catch (e) { swallow('noisy', '同步盖亚世界书', e); }
  try { if (typeof unitSyncSoon === 'function') unitSyncSoon({}); } catch (e) { swallow('noisy', '同步自建单位世界书', e); }
  return {
    ok: true, id: def.id, stat: def.stat, name: label, lv: g.war[def.id], pct: pct,
    cost: paid, testMode: test, state: gaiaState(),
  };
}

function gaiaResetWar() {
  const g = readGaia();
  if (!gaiaTestMode()) return { ok: false, msg: '仅测试模式下支持一键清零战争赐福。' };
  g.war = {};
  gaiaLog(g, '【测试模式】已清零全部战争星轮赐福等级。', g.epoch);
  writeGaia(g);
  try { if (typeof gaiaWbSyncSoon === 'function') gaiaWbSyncSoon({}); } catch (e) { swallow('noisy', '同步盖亚世界书', e); }
  try { if (typeof unitSyncSoon === 'function') unitSyncSoon({}); } catch (e) { swallow('noisy', '同步自建单位世界书', e); }
  return { ok: true, state: gaiaState() };
}

/* ---------- 女神与死星主脑定制 ---------- */
function gaiaGoddessSet(patch) {
  const g = readGaia();
  const test = gaiaTestMode();
  if (g.planet !== 'life') return { ok: false, msg: '死星请使用星核主脑定制。' };
  const ep = gaiaEpochOf(g);
  if (!test && ep < 5) return { ok: false, msg: '她的样子要等第 5 纪元「盖亚纪元·灵脉构筑」星球意志成型后才定得下来。' };
  if (!test && ep >= GAIA_EPOCH_MAX) return { ok: false, msg: '她已经降诞了：模样定下，改不了了。' };
  const o = patch && typeof patch === 'object' ? patch : {};
  const cur = g.goddess || gaiaGoddessNorm({});
  const merged = {
    name: o.name != null ? String(o.name) : cur.name,
    persona: (o.persona != null && GAIA_PERSONA[o.persona]) ? o.persona : cur.persona,
    shape: o.shape != null ? String(o.shape) : cur.shape,
    voice: o.voice != null ? String(o.voice) : cur.voice,
    dress: o.dress != null ? String(o.dress) : cur.dress,
    look: cur.look,
    at: cur.at || 0,
  };
  if (o.look && typeof o.look === 'object') {
    const lk = {};
    GAIA_LOOK_KEYS.forEach(function (k) {
      lk[k] = o.look[k] != null ? String(o.look[k]) : (cur.look ? cur.look[k] : '');
      lk[k + 'C'] = o.look[k + 'C'] != null ? String(o.look[k + 'C']) : (cur.look ? cur.look[k + 'C'] : '');
    });
    merged.look = lk;
  }
  const next = gaiaGoddessNorm(merged);
  if (gaiaGoddessEmpty(next)) {
    g.goddess = null;
    writeGaia(g);
    return { ok: true, cleared: true, state: gaiaState() };
  }
  g.goddess = next;
  writeGaia(g);
  return { ok: true, goddess: next, state: gaiaState() };
}

function gaiaCoreSet(patch) {
  const g = readGaia();
  const test = gaiaTestMode();
  if (g.planet !== 'dead') return { ok: false, msg: '有生命行星请使用星球女神定制。' };
  const ep = gaiaEpochOf(g);
  if (!test && ep < 5) return { ok: false, msg: '星核主脑需在第 5 纪元阵列并联成型后才可定型。' };
  if (!test && ep >= GAIA_EPOCH_MAX) return { ok: false, msg: '天体要塞已合拢上线，核心规格已锁死。' };
  const o = patch && typeof patch === 'object' ? patch : {};
  const cur = g.core || gaiaCoreNorm({});
  const merged = {
    name: o.name != null ? String(o.name) : cur.name,
    persona: (o.persona != null && GAIA_CORE_PERSONA[o.persona]) ? o.persona : cur.persona,
    voice: o.voice != null ? String(o.voice) : cur.voice,
    note: o.note != null ? String(o.note) : cur.note,
    specs: cur.specs,
    at: cur.at || 0,
  };
  if (o.specs && typeof o.specs === 'object') {
    const sk = {};
    GAIA_CORE_SPEC_KEYS.forEach(function (k) {
      sk[k] = o.specs[k] != null ? String(o.specs[k]) : (cur.specs ? cur.specs[k] : '');
      sk[k + 'C'] = o.specs[k + 'C'] != null ? String(o.specs[k + 'C']) : (cur.specs ? cur.specs[k + 'C'] : '');
    });
    merged.specs = sk;
  }
  const next = gaiaCoreNorm(merged);
  if (gaiaCoreEmpty(next)) {
    g.core = null;
    writeGaia(g);
    return { ok: true, cleared: true, state: gaiaState() };
  }
  g.core = next;
  writeGaia(g);
  return { ok: true, core: next, state: gaiaState() };
}

/* ---------- 生态类型 / 倾向 / 重置 ---------- */
function gaiaSetPlanet(kind) {
  const g = readGaia();
  const test = gaiaTestMode();
  const k = String(kind) === 'dead' ? 'dead' : 'life';
  if (!test && gaiaBorn(g)) return { ok: false, msg: '星球已经竣工：生态类型定下了，改不了。' };
  if (!test && g.epoch > 0) return { ok: false, msg: '改造已经开始，生态类型改不了——重置改造可以重来。' };
  g.planet = k;
  if (k === 'dead') g.goddess = null;
  else g.core = null;
  gaiaLog(g, (test ? '【测试模式】切换' : '') + '行星路线定为「' + GAIA_PLANET[k] + '」。', g.epoch);
  writeGaia(g);
  return { ok: true, planet: k, testMode: test, state: gaiaState() };
}

function gaiaSetTilt(id) {
  const g = readGaia();
  const test = gaiaTestMode();
  const k = String(id || '');
  if (!test && g.tiltLock) return { ok: false, msg: '倾向在盖亚纪元末已经锁定，改不了。' };
  g.tiltManual = GAIA_TAGS.indexOf(k) >= 0 ? k : '';
  if (test && g.tiltLock) g.tiltLock = g.tiltManual;
  writeGaia(g);
  return { ok: true, tilt: g.tiltManual, testMode: test, state: gaiaState() };
}

function gaiaReset() {
  const cur = readGaia();
  const g = gaiaDefault();
  g.planet = cur.planet === 'dead' ? 'dead' : 'life';
  writeGaia(g);
  return { ok: true, state: gaiaState() };
}

function gaiaEventDone(id) {
  const g = readGaia();
  const k = String(id || '');
  const e = g.events.filter(function (x) { return x.id === k; })[0];
  if (!e) return { ok: false, msg: '没有这条事件。' };
  e.done = true;
  writeGaia(g);
  return { ok: true, state: gaiaState() };
}

function gaiaEventText() {
  const g = readGaia();
  const live = g.events.filter(function (e) { return !e.done; });
  if (!live.length) return '';
  const out = ['【星球事件 · 待处理】'];
  live.slice(-4).forEach(function (e) { out.push('- 「' + e.title + '」' + e.text); });
  return out.join('\n');
}

function gaiaHomeLabel() {
  const g = readGaia();
  return (g && g.name) ? ('亚空间私属行星「' + g.name + '」') : '亚空间私属行星（编号 000-未命名）';
}
