/* ====================== 楼层快照与删楼/分支回溯（v6.7.0） ======================
   长线 RP 刚需保护：
   - 每次生成前 / 每回合结算后按楼层号记录聊天内全部 zb_* 运行时状态快照（最多保留 25 个）；
   - 监听 MESSAGE_DELETED 与 CHAT_CHANGED：若检测到聊天楼层回退或进入了较早楼层的分支，
     按模式自动（或提示手动）把账本、军团、集团、股市、星球、定制、在场态同步回溯到目标楼层；
   - 每次回溯都会先保存一份 1 步「回溯前急救现场（rescue）」，支持一键撤销误回溯。
   - 支持手动打点存档与 JSON 导出/导入。 */
const VAR_CHECKPOINTS = 'zb_checkpoints';
const CHECKPOINTS_MAX = 25;
const CHECKPOINT_MODES = ['auto', 'ask', 'off'];
const CHECKPOINT_CHAT_KEYS = [
  'zb_ledger', 'zb_legions', 'zb_group', 'zb_stock', 'zb_fx',
  'zb_gaia', 'zb_aug', 'zb_gun', 'zb_pillar', 'zb_crest', 'zb_mingqi', 'zb_units',
  'zb_presence', 'zb_skin_cycle', 'zb_refit', 'zb_cart', 'zb_cart_free', 'zb_cart_unit', 'zb_cart_done', 'zb_cart_paid',
  'zb_battle', 'zb_ai_log', 'zb_coupons',
];

let CP_DEL_TIMER = 0;
let CP_PENDING_REWIND = null;
let CP_LAST_AUTO_KEY = '';

function cpNormMode(m) {
  const s = String(m || '').trim();
  return (s === 'auto' || s === 'ask' || s === 'off') ? s : 'auto';
}

function cpSettingMode() {
  try {
    const S = readSettings();
    return cpNormMode(S && S.checkpointMode);
  } catch (e) { return 'auto'; }
}

function cpSetSettingMode(mode) {
  const m = cpNormMode(mode);
  try {
    const S = readSettings();
    S.checkpointMode = m;
    writeSettings(S);
  } catch (e) { swallow('invariant', '写入设置', e); }
  return m;
}

function cpNormEntry(e, idx, cloneState) {
  if (!e || typeof e !== 'object' || !e.state || typeof e.state !== 'object') return null;
  const floor = Math.floor(Number(e.floor));
  if (!isFinite(floor) || floor < 0) return null;
  let state;
  if (cloneState) {
    state = {};
    for (let i = 0; i < CHECKPOINT_CHAT_KEYS.length; i += 1) {
      const k = CHECKPOINT_CHAT_KEYS[i];
      if (Object.prototype.hasOwnProperty.call(e.state, k) && e.state[k] !== undefined) {
        state[k] = deepClone(e.state[k]);
      }
    }
  } else {
    state = e.state;
  }
  return {
    id: String(e.id || ('cp-' + floor + '-' + (idx || 0))).slice(0, 48),
    floor: floor,
    kind: String(e.kind || 'turn').slice(0, 16),
    ts: Number(e.ts) || Date.now(),
    note: String(e.note || '').slice(0, 80),
    preview: String(e.preview || '').slice(0, 80),
    money: Number(e.money) || 0,
    unitCount: Math.max(0, Math.floor(Number(e.unitCount) || 0)),
    gaiaEpoch: Math.max(0, Math.floor(Number(e.gaiaEpoch) || 0)),
    state: state,
  };
}

function readCheckpoints(cloneState) {
  const raw = unwrapStore(VAR_CHECKPOINTS, getVar('chat', VAR_CHECKPOINTS)).data;
  const o = raw && typeof raw === 'object' ? raw : {};
  const list = [];
  const src = Array.isArray(o.list) ? o.list : [];
  const lim = Math.min(src.length, CHECKPOINTS_MAX);
  for (let i = 0; i < lim; i += 1) {
    const n = cpNormEntry(src[i], i, cloneState);
    if (n) list.push(n);
  }
  const rescue = o.rescue && typeof o.rescue === 'object' ? cpNormEntry(o.rescue, 999, cloneState) : null;
  return {
    ver: 1,
    list: list,
    rescue: rescue,
  };
}

function writeCheckpoints(cp) {
  const src = (cp && Array.isArray(cp.list)) ? cp.list : [];
  const list = [];
  for (let i = 0; i < src.length && list.length < CHECKPOINTS_MAX; i += 1) {
    const n = cpNormEntry(src[i], i, false);
    if (n) list.push(n);
  }
  const rescue = (cp && cp.rescue) ? cpNormEntry(cp.rescue, 999, false) : null;
  const out = { ver: 1, list: list, rescue: rescue };
  try { setVar('chat', VAR_CHECKPOINTS, out); } catch (e) { swallow('invariant', '写入存储', e); }
  return out;
}

/** 当前聊天的有效最大楼层号；空聊天（无消息或测试空桩）返回 -1。只取尾楼 O(1)，避免旧聊天全量扫 0-last。 */
function cpChatTip() {
  try {
    const last = typeof getLastMessageId === 'function' ? Number(getLastMessageId()) : -1;
    if (!isFinite(last) || last < 0) return -1;
    if (typeof getChatMessages === 'function') {
      const range = String(last) + '-' + String(last);
      const msgs = getChatMessages(range, { include_swipes: false });
      if (!Array.isArray(msgs) || !msgs.length) return -1;
      const m = msgs[msgs.length - 1];
      if (m && m.message_id != null && isFinite(Number(m.message_id))) return Number(m.message_id);
      return last;
    }
    return last;
  } catch (e) { return -1; }
}

function cpFloorPreview(floor) {
  try {
    if (typeof getChatMessages !== 'function' || floor < 0) return '';
    const msgs = getChatMessages(String(floor) + '-' + String(floor), { include_swipes: false });
    const m = Array.isArray(msgs) && msgs[0] ? msgs[0] : null;
    if (!m || !m.message) return '';
    return String(m.message).replace(/\s+/g, ' ').trim().slice(0, 48);
  } catch (e) { return ''; }
}

function cpGrabState() {
  let bag = {};
  try {
    bag = (typeof _readVarBag === 'function' ? _readVarBag('chat') : getVariables({ type: 'chat' })) || {};
  } catch (e) { bag = {}; }
  const state = {};
  for (let i = 0; i < CHECKPOINT_CHAT_KEYS.length; i += 1) {
    const k = CHECKPOINT_CHAT_KEYS[i];
    if (Object.prototype.hasOwnProperty.call(bag, k) && bag[k] !== undefined) {
      state[k] = deepClone(bag[k]);
    }
  }
  let money = 0, unitCount = 0, gaiaEpoch = 0;
  try {
    const L = (Engine.ledgerQuick ? Engine.ledgerQuick() : Engine.ledger());
    money = Number(L && L.money) || 0;
    unitCount = Number(L && L.count) || 0;
  } catch (e) { swallow('noisy', '统计快照编制摘要', e); }
  try {
    const G = Engine.gaia && Engine.gaia.state ? Engine.gaia.state() : null;
    gaiaEpoch = G && G.on ? (Number(G.epoch) || 0) : 0;
  } catch (e) { swallow('noisy', '统计快照盖亚纪元', e); }
  return { state: state, money: money, unitCount: unitCount, gaiaEpoch: gaiaEpoch };
}

function cpApplyState(state) {
  let bag = {};
  try {
    bag = (typeof _readVarBag === 'function' ? _readVarBag('chat') : getVariables({ type: 'chat' })) || {};
  } catch (e) { bag = {}; }
  const next = Object.assign({}, bag);
  for (let i = 0; i < CHECKPOINT_CHAT_KEYS.length; i += 1) {
    const k = CHECKPOINT_CHAT_KEYS[i];
    if (state && Object.prototype.hasOwnProperty.call(state, k) && state[k] !== undefined) {
      next[k] = deepClone(state[k]);
    } else {
      delete next[k];
    }
  }
  // 清除楼层锁定/认领状态，确保回溯后重新生成能正常触发结算
  delete next.zb_floor_lock;
  delete next.zb_turn_claim;
  try {
    if (typeof replaceVariables === 'function') {
      replaceVariables(next, { type: 'chat' });
      if (typeof invalidateVarCache === 'function') invalidateVarCache('chat');
    } else {
      CHECKPOINT_CHAT_KEYS.forEach(function (k) { setVar('chat', k, next[k] === undefined ? null : next[k]); });
    }
  } catch (e) { swallow('invariant', '恢复快照变量', e); return false; }

  // 清除内存中的楼层防重缓存并重同步各世界书蓝灯开关
  try {
    if (typeof stockAutoSeen === 'object' && stockAutoSeen) {
      Object.keys(stockAutoSeen).forEach(function (k) { delete stockAutoSeen[k]; });
    }
  } catch (e) { swallow('noisy', '清理股市防重缓存', e); }
  try { if (Engine.augment && Engine.augment.syncSoon) Engine.augment.syncSoon({}); } catch (e) { swallow('noisy', '回溯同步肉体改造书', e); }
  try { if (Engine.pillar && Engine.pillar.syncSoon) Engine.pillar.syncSoon({}); } catch (e) { swallow('noisy', '回溯同步天柱书', e); }
  try { if (Engine.mingqi && Engine.mingqi.syncSoon) Engine.mingqi.syncSoon({}); } catch (e) { swallow('noisy', '回溯同步名器书', e); }
  try { if (Engine.crest && Engine.crest.syncSoon) Engine.crest.syncSoon({}); } catch (e) { swallow('noisy', '回溯同步淫纹书', e); }
  try { if (Engine.units && Engine.units.syncSoon) Engine.units.syncSoon({}); } catch (e) { swallow('noisy', '回溯同步自建单位书', e); }
  try { if (Engine.gaia && Engine.gaia.wbSyncSoon) Engine.gaia.wbSyncSoon({}); } catch (e) { swallow('noisy', '回溯同步盖亚书', e); }
  try { if (Engine.recruitWb && Engine.recruitWb.syncSoon) Engine.recruitWb.syncSoon({}); } catch (e) { swallow('noisy', '回溯同步招募世界书', e); }
  try { if (typeof syncFab === 'function') syncFab(); } catch (e) { swallow('noisy', '摆放浮窗', e); }
  try { emitPanelRefresh(); } catch (e) { swallow('noisy', '刷新界面', e); }
  return true;
}

function cpCapture(opt) {
  const o = opt || {};
  const mode = cpSettingMode();
  if (mode === 'off' && !o.manual) return { ok: false, skipped: true };

  let floor = o.floor != null && isFinite(Number(o.floor)) ? Math.floor(Number(o.floor)) : cpChatTip();
  if (floor < 0) floor = 0;

  const kind = String(o.kind || (o.manual ? 'manual' : 'turn'));
  const snap = cpGrabState();
  const ts = Date.now();
  const id = 'cp-' + floor + '-' + ts.toString(36) + '-' + Math.random().toString(36).slice(2, 5);
  const preview = o.preview != null ? String(o.preview) : cpFloorPreview(floor);
  const note = o.note != null ? String(o.note) : (
    kind === 'manual' ? ('手动存档 #' + floor)
      : (kind === 'pre' ? ('生成前 #' + floor)
        : (kind === 'init' ? ('基线 #' + floor) : ('回合 #' + floor)))
  );

  const entry = cpNormEntry({
    id: id,
    floor: floor,
    kind: kind,
    ts: ts,
    note: note,
    preview: preview,
    money: snap.money,
    unitCount: snap.unitCount,
    gaiaEpoch: snap.gaiaEpoch,
    state: snap.state,
  });

  const cp = readCheckpoints();
  // 同楼层的自动快照（pre/turn/init）只保留最新一份；manual 快照独立保留
  if (kind !== 'manual') {
    cp.list = cp.list.filter(function (x) {
      return !(x.floor === floor && x.kind !== 'manual');
    });
  }
  cp.list.unshift(entry);
  cp.list.sort(function (a, b) {
    if (b.floor !== a.floor) return b.floor - a.floor;
    return b.ts - a.ts;
  });
  cp.list = cp.list.slice(0, CHECKPOINTS_MAX);
  writeCheckpoints(cp);
  CP_PENDING_REWIND = null;
  return { ok: true, entry: entry, count: cp.list.length };
}

function cpRestore(id, opt) {
  const o = opt || {};
  const cp = readCheckpoints();
  const hit = cp.list.find(function (x) { return x.id === String(id || ''); });
  if (!hit) return { ok: false, msg: '找不到指定的快照' };

  // 先把当前现场存入 rescue，允许撤销本次回溯
  const tipNow = Math.max(0, cpChatTip());
  const curSnap = cpGrabState();
  const rescue = cpNormEntry({
    id: 'rescue-' + Date.now().toString(36),
    floor: tipNow,
    kind: 'rescue',
    ts: Date.now(),
    note: '回溯前现场（可撤销）',
    preview: cpFloorPreview(tipNow),
    money: curSnap.money,
    unitCount: curSnap.unitCount,
    gaiaEpoch: curSnap.gaiaEpoch,
    state: curSnap.state,
  }, 999);

  if (!cpApplyState(hit.state)) return { ok: false, msg: '恢复快照变量失败' };

  if (o.pruneAfter) {
    cp.list = cp.list.filter(function (x) { return x.floor <= hit.floor || x.id === hit.id; });
  }
  cp.rescue = rescue;
  writeCheckpoints(cp);
  CP_PENDING_REWIND = null;
  return { ok: true, restored: hit, hasRescue: !!rescue };
}

function cpUndoRescue() {
  const cp = readCheckpoints();
  if (!cp.rescue) return { ok: false, msg: '没有可撤销的回溯现场' };
  const target = cp.rescue;
  if (!cpApplyState(target.state)) return { ok: false, msg: '恢复回溯前现场失败' };
  cp.rescue = null;
  writeCheckpoints(cp);
  CP_PENDING_REWIND = null;
  return { ok: true, restored: target };
}

function cpDelete(id) {
  const cp = readCheckpoints();
  const before = cp.list.length;
  cp.list = cp.list.filter(function (x) { return x.id !== String(id || ''); });
  if (cp.list.length === before) return { ok: false, msg: '快照不存在' };
  writeCheckpoints(cp);
  return { ok: true, count: cp.list.length };
}

function cpClear() {
  writeCheckpoints({ ver: 1, list: [], rescue: null });
  CP_PENDING_REWIND = null;
  return { ok: true };
}

function cpExport(id) {
  if (id) {
    const cp = readCheckpoints();
    const hit = cp.list.find(function (x) { return x.id === String(id); });
    if (!hit) return { ok: false, msg: '快照不存在' };
    return { ok: true, json: JSON.stringify({ zb_checkpoint: 1, entry: hit }, null, 2) };
  }
  const tip = Math.max(0, cpChatTip());
  const snap = cpGrabState();
  return {
    ok: true,
    json: JSON.stringify({
      zb_checkpoint: 1,
      entry: {
        floor: tip, kind: 'manual', ts: Date.now(), note: '导出存档 #' + tip,
        money: snap.money, unitCount: snap.unitCount, gaiaEpoch: snap.gaiaEpoch, state: snap.state,
      },
    }, null, 2),
  };
}

function cpImport(rawText, applyNow) {
  let obj = null;
  try { obj = JSON.parse(String(rawText || '')); } catch (e) {
    return { ok: false, msg: 'JSON 解析失败：' + e.message };
  }
  const src = (obj && obj.entry && typeof obj.entry === 'object') ? obj.entry : obj;
  const entry = cpNormEntry(Object.assign({}, src, {
    id: 'cp-imp-' + Date.now().toString(36),
    kind: 'manual',
    note: (src && src.note) ? ('导入: ' + src.note) : '外部导入快照',
  }), 0, true);
  if (!entry) return { ok: false, msg: '快照格式不正确（缺少 state 或 floor）' };
  const cp = readCheckpoints();
  cp.list.unshift(entry);
  cp.list = cp.list.slice(0, CHECKPOINTS_MAX);
  writeCheckpoints(cp);
  if (applyNow) {
    return cpRestore(entry.id, { pruneAfter: false });
  }
  try { emitPanelRefresh(); } catch (e) { swallow('noisy', '刷新界面', e); }
  return { ok: true, entry: entry };
}

/** 检查是否发生退楼或进入了较早楼层的分支，并按模式执行自动回溯或标记待确认。 */
function cpCheckRewind(reason, preTip, preCp) {
  const mode = cpSettingMode();
  if (mode === 'off') return { checked: true, rewound: false, reason: 'off' };
  const tip = (preTip != null && isFinite(preTip)) ? preTip : cpChatTip();
  if (tip < 0) return { checked: true, rewound: false, reason: 'empty-chat' };
  const cp = preCp || readCheckpoints();
  if (!cp.list.length) return { checked: true, rewound: false, reason: 'no-checkpoints' };

  const maxFloor = cp.list.reduce(function (m, x) { return Math.max(m, x.floor); }, -1);
  if (maxFloor <= tip) {
    CP_PENDING_REWIND = null;
    return { checked: true, rewound: false, tip: tip, maxFloor: maxFloor };
  }

  // 存在高于当前楼层的快照：说明用户删楼了，或者切进了更早楼层的分支聊天
  const candidates = cp.list.filter(function (x) { return x.floor <= tip; })
    .sort(function (a, b) {
      if (b.floor !== a.floor) return b.floor - a.floor;
      return b.ts - a.ts;
    });
  const target = candidates[0] || null;
  if (!target) {
    CP_PENDING_REWIND = { tip: tip, maxFloor: maxFloor, target: null, reason: reason || '' };
    return { checked: true, rewound: false, missingTarget: true, tip: tip, maxFloor: maxFloor };
  }

  const key = reason + ':' + tip + ':' + maxFloor + ':' + target.id;
  if (mode === 'ask') {
    CP_PENDING_REWIND = {
      tip: tip, maxFloor: maxFloor, targetId: target.id, targetFloor: target.floor,
      note: target.note, reason: reason || '',
    };
    try {
      toastr.warning('检测到楼层回退/分支（当前 #' + tip + '，曾记录 #' + maxFloor + '），可在「模型同步 → 时光快照」一键回溯至 #' + target.floor);
    } catch (e) { swallow('cap', '弹出回退提示', e); }
    try { emitPanelRefresh(); } catch (e) { swallow('noisy', '刷新界面', e); }
    return { checked: true, rewound: false, pending: CP_PENDING_REWIND };
  }

  if (CP_LAST_AUTO_KEY === key) return { checked: true, rewound: false, dedup: true };
  CP_LAST_AUTO_KEY = key;
  const r = cpRestore(target.id, { pruneAfter: true });
  if (r && r.ok) {
    try {
      toastr.info('检测到' + (reason === 'branch' ? '分支回退' : '删楼') + '（当前 #' + tip + '），已自动回溯至 #' + target.floor + ' 快照');
    } catch (e) { swallow('cap', '弹出自动回溯提示', e); }
  }
  return { checked: true, rewound: !!(r && r.ok), target: target, result: r };
}

function cpScheduleDeleteCheck() {
  if (CP_DEL_TIMER) clearTimeout(CP_DEL_TIMER);
  CP_DEL_TIMER = setTimeout(function () {
    CP_DEL_TIMER = 0;
    cpCheckRewind('delete');
  }, 380);
}

/** 首次进入已有聊天（尚未有任何快照）时自动补一颗基线快照。 */
function cpEnsureBaseline(preTip, preCp) {
  if (cpSettingMode() === 'off') return false;
  const tip = (preTip != null && isFinite(preTip)) ? preTip : cpChatTip();
  if (tip < 0) return false;
  const cp = preCp || readCheckpoints();
  if (cp.list.length) return false;
  cpCapture({ floor: tip, kind: 'init', note: '基线快照 #' + tip });
  return true;
}

/** 切聊天合并入口：单次读 tip + 单次读 checkpoints，同时完成回退检测与基线补录。 */
function cpOnChatChanged(reason) {
  const mode = cpSettingMode();
  if (mode === 'off') return { checked: true, rewound: false, reason: 'off' };
  const tip = cpChatTip();
  if (tip < 0) return { checked: true, rewound: false, reason: 'empty-chat' };
  const cp = readCheckpoints();
  if (!cp.list.length) {
    cpCapture({ floor: tip, kind: 'init', note: '基线快照 #' + tip });
    return { checked: true, rewound: false, baseline: true, tip: tip };
  }
  return cpCheckRewind(reason || 'branch', tip, cp);
}

function cpState() {
  const cp = readCheckpoints();
  return {
    mode: cpSettingMode(),
    modes: CHECKPOINT_MODES.slice(),
    max: CHECKPOINTS_MAX,
    tip: cpChatTip(),
    count: cp.list.length,
    list: cp.list.map(function (x) {
      return {
        id: x.id, floor: x.floor, kind: x.kind, ts: x.ts,
        note: x.note, preview: x.preview,
        money: x.money, unitCount: x.unitCount, gaiaEpoch: x.gaiaEpoch,
      };
    }),
    hasRescue: !!cp.rescue,
    rescue: cp.rescue ? {
      floor: cp.rescue.floor, ts: cp.rescue.ts, note: cp.rescue.note,
      money: cp.rescue.money, unitCount: cp.rescue.unitCount,
    } : null,
    pending: CP_PENDING_REWIND ? Object.assign({}, CP_PENDING_REWIND) : null,
  };
}

const checkpointsApi = {
  state: cpState,
  mode: function (m) { return m === undefined ? cpSettingMode() : cpSetSettingMode(m); },
  capture: cpCapture,
  restore: cpRestore,
  undoRescue: cpUndoRescue,
  del: cpDelete,
  clear: cpClear,
  exportText: cpExport,
  importText: cpImport,
  checkRewind: cpCheckRewind,
  ensureBaseline: cpEnsureBaseline,
  onChatChanged: cpOnChatChanged,
  keys: function () { return CHECKPOINT_CHAT_KEYS.slice(); },
};
