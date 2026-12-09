/* ====================== 在场态分层与场景预设（v6.7.0） ======================
   解决长线 RP 后期「几百种单位全塞进摘要、进卧室也跟着五百名星际战士」的问题：
   - 每个在役单位 / 军团各自拥有三档在场态：
       present（随行在场）：此刻在玩家身边，完整写入 <招募书摘要> 并参与世界书关键词扫描；
       garrison（战区驻防）：留守驻地或前线防区，摘要仅作单行简报，不打扰当前场景；
       standby（亚空间待命）：休眠封存，仅在摘要计入储备总数且不触发世界书关键词。
   - 五套一键场景预设（全员展开 / 微服日常 / 潜行渗透 / 正面会战 / 私密寝宫）+ 自定义部署；
   - 默认模式为 full（全员展开），确保既有存档与未开启过滤时的行为 100% 兼容。 */
const VAR_PRESENCE = 'zb_presence';

const PRESENCE_STATES = ['present', 'garrison', 'standby'];

const PRESENCE_META = {
  present: {
    id: 'present', name: '随行在场', short: '随行',
    hint: '此刻在当前场景与你同行：完整写入 <招募书摘要> 并参与世界书扫描',
  },
  garrison: {
    id: 'garrison', name: '战区驻防', short: '驻防',
    hint: '留守驻地/前线：摘要仅作单行简报，不在玩家当前身边',
  },
  standby: {
    id: 'standby', name: '亚空间待命', short: '待命',
    hint: '休眠封存中：摘要仅计入储备总数，不触发世界书条目',
  },
};

const SCENE_MODES = [
  { id: 'full', name: '全员展开', short: '全员', desc: '兼容全量模式：全部在役单位与军团完整写入摘要' },
  { id: 'daily', name: '微服日常', short: '日常', desc: '仅保留贴身护卫/小队在场，重装部队驻防或待命' },
  { id: 'stealth', name: '潜行渗透', short: '潜行', desc: '仅保留刺客/潜行/特勤单位随行，其余休眠待命' },
  { id: 'battle', name: '正面会战', short: '会战', desc: '全部成建制军团与战斗单位在场，后勤留守驻防' },
  { id: 'intimate', name: '私密寝宫', short: '寝宫', desc: '清空军团与重兵在场，还原纯粹私人空间' },
  { id: 'custom', name: '自定义', short: '自定义', desc: '按手动指定的各单位/军团在场态输出摘要' },
];

const SCENE_MODE_MAP = (function () {
  const m = Object.create(null);
  SCENE_MODES.forEach(function (x) { m[x.id] = x; });
  return m;
})();

const PRESENCE_HEAVY_RE = /泰坦|战舰|驱逐舰|巡洋舰|无畏|巨兽|坦克|机甲|轰炸|火炮|飞船|堡垒|要塞|巨构|列车|炮艇/;
const PRESENCE_ESCORT_RE = /护卫|侍卫|女仆|随从|骑士|游侠|保镖|刺客|特工|影|英雄|领主/;
const PRESENCE_STEALTH_RE = /刺客|暗影|潜行|忍者|特工|侦察|影|渗透|幽灵|魅魔|夜|谍/;

function normPresenceState(v, fallback) {
  const s = String(v || '').trim();
  if (s === 'present' || s === 'garrison' || s === 'standby') return s;
  return fallback || 'present';
}

function normPresenceMap(src) {
  const out = Object.create(null);
  if (!src || typeof src !== 'object') return out;
  Object.keys(src).forEach(function (k) {
    const nm = String(k || '').trim();
    if (!nm) return;
    const st = normPresenceState(src[k], '');
    if (st) out[nm] = st;
  });
  return out;
}

function readPresence() {
  const raw = unwrapStore(VAR_PRESENCE, getVar('chat', VAR_PRESENCE)).data;
  const o = raw && typeof raw === 'object' ? raw : {};
  const mode = SCENE_MODE_MAP[o.mode] ? o.mode : 'full';
  const presets = Object.create(null);
  if (o.presets && typeof o.presets === 'object') {
    ['daily', 'stealth', 'battle', 'intimate'].forEach(function (m) {
      const p = o.presets[m];
      if (p && typeof p === 'object') {
        presets[m] = {
          units: normPresenceMap(p.units),
          legions: normPresenceMap(p.legions),
        };
      }
    });
  }
  return {
    mode: mode,
    units: normPresenceMap(o.units),
    legions: normPresenceMap(o.legions),
    presets: presets,
  };
}

function writePresence(P) {
  const mode = SCENE_MODE_MAP[P && P.mode] ? P.mode : 'full';
  const presets = {};
  if (P && P.presets && typeof P.presets === 'object') {
    ['daily', 'stealth', 'battle', 'intimate'].forEach(function (m) {
      const p = P.presets[m];
      if (p && typeof p === 'object') {
        presets[m] = {
          units: normPresenceMap(p.units),
          legions: normPresenceMap(p.legions),
        };
      }
    });
  }
  const out = {
    mode: mode,
    units: normPresenceMap(P && P.units),
    legions: normPresenceMap(P && P.legions),
    presets: presets,
  };
  try { setVar('chat', VAR_PRESENCE, out); } catch (e) { swallow('invariant', '写入存储', e); }
  try {
    const needSkinSync = (typeof skinCycleEnabled === 'function' && skinCycleEnabled())
      || (typeof skinCycleHasPicks === 'function' && skinCycleHasPicks());
    if (needSkinSync && typeof skinCycleSyncWbSoon === 'function') {
      skinCycleSyncWbSoon({});
    }
  } catch (e) { swallow('noisy', '同步皮肤世界书开关', e); }
  return out;
}

/** 当前模式的默认在场态：未显式登记的新单位落到这个档位。 */
function presenceModeDefault(mode) {
  if (mode === 'full' || mode === 'battle' || mode === 'custom') return 'present';
  if (mode === 'daily') return 'garrison';
  return 'standby'; // stealth / intimate
}

/** 构造在役非建筑单位 + 当前军团清单（供推荐和批量操作使用）。 */
function presenceRosterSnapshot() {
  let L = null;
  try { L = Engine.ledger(); } catch (e) { L = null; }
  let byName = null;
  try {
    byName = Object.create(null);
    Engine.index().units.forEach(function (u) { byName[u.name] = u; });
  } catch (e) { byName = null; }

  const units = [];
  ((L && L.roster) || []).forEach(function (r) {
    if (!r || !(Number(r.qty) > 0)) return;
    const u = byName ? byName[r.name] : (typeof unitByName === 'function' ? unitByName(r.name) : null);
    if (u && typeof isBuilding === 'function' && isBuilding(u)) return;
    units.push({
      name: r.name,
      qty: Number(r.qty) || 0,
      type: (u && u.type) || r.type || '',
      family: (u && u.family) || '',
    });
  });

  let legions = [];
  try {
    const ls = Engine.legions && Engine.legions.state ? Engine.legions.state() : null;
    legions = (ls && Array.isArray(ls.list)) ? ls.list : [];
  } catch (e) { legions = []; }

  return { units: units, legions: legions };
}

/** 按场景预设自动推荐一套合理的随行/驻防/待命配置。 */
function presenceRecommend(mode) {
  const snap = presenceRosterSnapshot();
  const units = Object.create(null);
  const legions = Object.create(null);

  if (mode === 'full') {
    snap.units.forEach(function (r) { units[r.name] = 'present'; });
    snap.legions.forEach(function (lg) { legions[lg.id] = 'present'; });
    return { units: units, legions: legions };
  }

  if (mode === 'intimate') {
    snap.units.forEach(function (r) { units[r.name] = 'standby'; });
    snap.legions.forEach(function (lg) { legions[lg.id] = 'standby'; });
    return { units: units, legions: legions };
  }

  if (mode === 'battle') {
    snap.units.forEach(function (r) { units[r.name] = 'present'; });
    snap.legions.forEach(function (lg) { legions[lg.id] = 'present'; });
    return { units: units, legions: legions };
  }

  if (mode === 'stealth') {
    snap.legions.forEach(function (lg) { legions[lg.id] = 'standby'; });
    snap.units.forEach(function (r) {
      const text = [r.name, r.type, r.family].join(' ');
      if (!PRESENCE_HEAVY_RE.test(text) && PRESENCE_STEALTH_RE.test(text)) {
        units[r.name] = 'present';
      } else {
        units[r.name] = 'standby';
      }
    });
    return { units: units, legions: legions };
  }

  // daily：微服日常，保留最多 2 类贴身护卫/小股精锐在场，其余驻防或重装待命
  snap.legions.forEach(function (lg) { legions[lg.id] = 'garrison'; });
  let escorts = 0;
  snap.units.forEach(function (r) {
    const text = [r.name, r.type, r.family].join(' ');
    if (PRESENCE_HEAVY_RE.test(text)) {
      units[r.name] = 'standby';
      return;
    }
    if (escorts < 2 && (PRESENCE_ESCORT_RE.test(text) || r.qty <= 3)) {
      units[r.name] = 'present';
      escorts += 1;
    } else {
      units[r.name] = 'garrison';
    }
  });
  return { units: units, legions: legions };
}

function presenceIsFiltered(P) {
  const cur = P || readPresence();
  if (cur.mode !== 'full') return true;
  const uKeys = Object.keys(cur.units || {});
  for (let i = 0; i < uKeys.length; i++) {
    if (cur.units[uKeys[i]] !== 'present') return true;
  }
  const lKeys = Object.keys(cur.legions || {});
  for (let i = 0; i < lKeys.length; i++) {
    if (cur.legions[lKeys[i]] !== 'present') return true;
  }
  return false;
}

function presenceOfUnit(name, P) {
  const cur = P || readPresence();
  if (cur.mode === 'full') return 'present';
  const nm = String(name || '').trim();
  if (nm && cur.units && cur.units[nm]) return normPresenceState(cur.units[nm], presenceModeDefault(cur.mode));
  return presenceModeDefault(cur.mode);
}

function presenceOfLegion(id, P) {
  const cur = P || readPresence();
  if (cur.mode === 'full') return 'present';
  const key = String(id || '').trim();
  if (key && cur.legions && cur.legions[key]) return normPresenceState(cur.legions[key], presenceModeDefault(cur.mode));
  return presenceModeDefault(cur.mode);
}

/** 同步当前预设档位里的快照（非 full/custom 模式变动时记住用户针对该场景的微调）。 */
function presenceRememberPreset(P) {
  if (!P || !P.mode) return;
  if (P.mode === 'daily' || P.mode === 'stealth' || P.mode === 'battle' || P.mode === 'intimate') {
    if (!P.presets) P.presets = {};
    P.presets[P.mode] = {
      units: Object.assign({}, P.units),
      legions: Object.assign({}, P.legions),
    };
  }
}

function presenceSetMode(modeId) {
  const id = SCENE_MODE_MAP[modeId] ? modeId : 'full';
  const P = readPresence();
  P.mode = id;

  if (id === 'full') {
    writePresence(P);
    try { emitPanelRefresh(); } catch (e) { swallow('noisy', '刷新界面', e); }
    return presenceState();
  }

  if (id === 'custom') {
    const snap = presenceRosterSnapshot();
    const uNext = {};
    const lNext = {};
    snap.units.forEach(function (r) { uNext[r.name] = presenceOfUnit(r.name, P); });
    snap.legions.forEach(function (lg) { lNext[lg.id] = presenceOfLegion(lg.id, P); });
    P.units = uNext;
    P.legions = lNext;
    writePresence(P);
    try { emitPanelRefresh(); } catch (e) { swallow('noisy', '刷新界面', e); }
    return presenceState();
  }

  const saved = P.presets && P.presets[id];
  const snap = presenceRosterSnapshot();
  const def = presenceModeDefault(id);
  if (saved && (Object.keys(saved.units || {}).length || Object.keys(saved.legions || {}).length)) {
    const uNext = {};
    const lNext = {};
    snap.units.forEach(function (r) {
      uNext[r.name] = (saved.units && saved.units[r.name]) ? normPresenceState(saved.units[r.name], def) : def;
    });
    snap.legions.forEach(function (lg) {
      lNext[lg.id] = (saved.legions && saved.legions[lg.id]) ? normPresenceState(saved.legions[lg.id], def) : def;
    });
    P.units = uNext;
    P.legions = lNext;
  } else {
    const rec = presenceRecommend(id);
    P.units = rec.units;
    P.legions = rec.legions;
    presenceRememberPreset(P);
  }
  writePresence(P);
  try { emitPanelRefresh(); } catch (e) { swallow('noisy', '刷新界面', e); }
  return presenceState();
}

function presenceResetPreset(modeId) {
  const P = readPresence();
  const id = SCENE_MODE_MAP[modeId] ? modeId : P.mode;
  if (id === 'full' || id === 'custom') return presenceSetMode(id);
  const rec = presenceRecommend(id);
  P.mode = id;
  P.units = rec.units;
  P.legions = rec.legions;
  presenceRememberPreset(P);
  writePresence(P);
  try { emitPanelRefresh(); } catch (e) { swallow('noisy', '刷新界面', e); }
  return presenceState();
}

function presenceEnsureCustomFromFull(P) {
  if (P.mode !== 'full') return;
  const snap = presenceRosterSnapshot();
  P.mode = 'custom';
  const uNext = {};
  const lNext = {};
  snap.units.forEach(function (r) { uNext[r.name] = 'present'; });
  snap.legions.forEach(function (lg) { lNext[lg.id] = 'present'; });
  P.units = uNext;
  P.legions = lNext;
}

function presenceSetUnit(name, state) {
  const nm = String(name || '').trim();
  if (!nm) return { ok: false, msg: '缺少单位名称' };
  const st = normPresenceState(state, '');
  if (!st) return { ok: false, msg: '无效的在场态：' + state };
  const P = readPresence();
  if (P.mode === 'full' && st !== 'present') {
    presenceEnsureCustomFromFull(P);
  }
  P.units[nm] = st;
  presenceRememberPreset(P);
  writePresence(P);
  return { ok: true, name: nm, status: st, state: presenceState() };
}

function presenceCycleUnit(name) {
  const P = readPresence();
  const cur = presenceOfUnit(name, P);
  const ix = PRESENCE_STATES.indexOf(cur);
  const next = PRESENCE_STATES[(ix + 1) % PRESENCE_STATES.length];
  return presenceSetUnit(name, next);
}

function presenceSetLegion(id, state) {
  const key = String(id || '').trim();
  if (!key) return { ok: false, msg: '缺少军团 ID' };
  const st = normPresenceState(state, '');
  if (!st) return { ok: false, msg: '无效的在场态：' + state };
  const P = readPresence();
  if (P.mode === 'full' && st !== 'present') {
    presenceEnsureCustomFromFull(P);
  }
  P.legions[key] = st;
  presenceRememberPreset(P);
  writePresence(P);
  return { ok: true, id: key, status: st, state: presenceState() };
}

function presenceCycleLegion(id) {
  const P = readPresence();
  const cur = presenceOfLegion(id, P);
  const ix = PRESENCE_STATES.indexOf(cur);
  const next = PRESENCE_STATES[(ix + 1) % PRESENCE_STATES.length];
  return presenceSetLegion(id, next);
}

function presenceApplyAll(state) {
  const st = normPresenceState(state, '');
  if (!st) return { ok: false, msg: '无效的在场态' };
  const P = readPresence();
  if (st === 'present' && (P.mode === 'full' || P.mode === 'custom')) {
    return presenceSetMode('full');
  }
  if (P.mode === 'full') P.mode = 'custom';
  const snap = presenceRosterSnapshot();
  snap.units.forEach(function (r) { P.units[r.name] = st; });
  snap.legions.forEach(function (lg) { P.legions[lg.id] = st; });
  presenceRememberPreset(P);
  writePresence(P);
  return { ok: true, state: presenceState() };
}

function presencePrune() {
  const P = readPresence();
  const snap = presenceRosterSnapshot();
  const uKeep = Object.create(null);
  const lKeep = Object.create(null);
  snap.units.forEach(function (r) { uKeep[r.name] = 1; });
  snap.legions.forEach(function (lg) { lKeep[lg.id] = 1; });
  let changed = false;
  Object.keys(P.units).forEach(function (k) {
    if (!uKeep[k]) { delete P.units[k]; changed = true; }
  });
  Object.keys(P.legions).forEach(function (k) {
    if (!lKeep[k]) { delete P.legions[k]; changed = true; }
  });
  if (changed) writePresence(P);
  return changed;
}

function presenceState() {
  const P = readPresence();
  const snap = presenceRosterSnapshot();
  const unitMap = Object.create(null);
  const legionMap = Object.create(null);
  const counts = {
    units: { present: 0, garrison: 0, standby: 0, total: 0 },
    legions: { present: 0, garrison: 0, standby: 0, total: 0 },
    kinds: { present: 0, garrison: 0, standby: 0, total: snap.units.length },
  };

  snap.units.forEach(function (r) {
    const st = presenceOfUnit(r.name, P);
    unitMap[r.name] = st;
    counts.units[st] += r.qty;
    counts.units.total += r.qty;
    counts.kinds[st] += 1;
  });

  snap.legions.forEach(function (lg) {
    const st = presenceOfLegion(lg.id, P);
    legionMap[lg.id] = st;
    counts.legions[st] += 1;
    counts.legions.total += 1;
  });

  return {
    mode: P.mode,
    modeMeta: SCENE_MODE_MAP[P.mode] || SCENE_MODE_MAP.full,
    modes: SCENE_MODES.slice(),
    states: PRESENCE_STATES.map(function (k) { return PRESENCE_META[k]; }),
    filtered: presenceIsFiltered(P),
    units: unitMap,
    legions: legionMap,
    counts: counts,
  };
}

const presenceApi = {
  state: presenceState,
  mode: function (id) { return id === undefined ? readPresence().mode : presenceSetMode(id); },
  setMode: presenceSetMode,
  resetPreset: presenceResetPreset,
  unit: function (name, st) { return st === undefined ? presenceOfUnit(name) : presenceSetUnit(name, st); },
  setUnit: presenceSetUnit,
  cycleUnit: presenceCycleUnit,
  legion: function (id, st) { return st === undefined ? presenceOfLegion(id) : presenceSetLegion(id, st); },
  setLegion: presenceSetLegion,
  cycleLegion: presenceCycleLegion,
  applyAll: presenceApplyAll,
  prune: presencePrune,
  modes: function () { return SCENE_MODES.slice(); },
  meta: function () { return Object.assign({}, PRESENCE_META); },
};
