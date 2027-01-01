/* ---------- 下轮参考图发送（方案 B：手动下回合队列 + 单张图常驻锁定 + 可选自动补充识别） ----------
 * 放在 shell/prompt-injection.js 之后加载：
 *   1. 核心模式为「手动下回合待发队列」：用户在面板挑选下一回合要发给大模型的参考图；
 *      发完下一轮用户消息后自动清空非锁定项；带「📌 常驻锁定」的单张图会跨回合保留并持久化。
 *   2. 可选「自动补充识别输入框提及」（默认关闭）：开启后若手动队列未满上限，自动扫描本轮
 *      用户消息中提及的招募书单位/建筑/皮肤补齐空位（仍支持逐张开关与永久屏蔽名单）。
 *   3. 在酒馆输入框上方挂载实时参考图控制条（#zb-vision-bar），与面板「09 模型同步」双向联动：
 *      - 一键总开关、查看下轮待发缩略图
 *      - 单张直接点「📌」切换常驻锁定、点「×」移出队列、一键清空
 *   4. 仅临时注入到当轮 API 请求的 eventData.chat，不污染聊天记录、不进历史上下文重复计费。
 *   5. 自动跳过 dryRun 与副模型 quiet 静默请求；单条消息写「不带图」可临时跳过。
 */

const VISION_VAR_KEY = 'zb_vision';
const VISION_DEFAULT_CFG = {
  enabled: true,
  autoDetect: false,
  maxImages: 3,
  maxSide: 768,
  notify: true,
  showBar: true,
  blocked: [],
  pinned: [],
};
const VISION_CACHE_MAX = 40;
const VISION_FETCH_TIMEOUT = 6000;
const VISION_BAR_ID = 'zb-vision-bar';
const VISION_BAR_STYLE_ID = 'zb-vision-bar-style';

const _visionCache = new Map();               // url -> dataUrl
const _visionInflight = new Map();            // url -> Promise<string>
const _visionOverrides = Object.create(null); // url -> boolean (自动识别逐张覆写)
let _visionLastPromptSig = '';                // 最近一轮用户消息签名（用于重Roll/Swipe保持跳过状态）
let _visionLastOverrides = Object.create(null);
const _visionListeners = new Set();           // 面板订阅者，用于输入框/控制条联动实时刷新
let _visionQueue = [];                        // [{ url, name, skin, pinned }]
let _visionQueueHydrated = false;

function visionSubscribe(fn) {
  if (typeof fn !== 'function') return function () {};
  _visionListeners.add(fn);
  return function () { _visionListeners.delete(fn); };
}

function _visionNotifyListeners() {
  _visionListeners.forEach(function (fn) {
    try { fn(); } catch (e) {}
  });
}
const _visionLastState = {
  source: 'idle',      // 'draft' | 'sent' | 'idle'
  text: '',
  items: [],           // 自动识别候选 [{ url, name, skin, blocked, selected }]
  lastSent: [],        // [{ url, name, skin }]
  updatedAt: 0,
};

function _visionNormBlocked(list) {
  if (!Array.isArray(list)) return [];
  const out = [];
  const seen = Object.create(null);
  for (let i = 0; i < list.length; i += 1) {
    const nm = clean(list[i]);
    if (!nm || seen[nm]) continue;
    seen[nm] = 1;
    out.push(nm);
  }
  return out;
}

function _visionNormPinned(list) {
  if (!Array.isArray(list)) return [];
  const out = [];
  const seen = Object.create(null);
  for (let i = 0; i < list.length; i += 1) {
    const it = list[i];
    if (!it || typeof it !== 'object') continue;
    const url = String(it.url || '').trim();
    const name = clean(it.name || '');
    if (!url || !name || seen[url]) continue;
    seen[url] = 1;
    out.push({ url: url, name: name, skin: clean(it.skin || '') });
  }
  return out;
}

function visionReadCfg() {
  const out = Object.assign({}, VISION_DEFAULT_CFG, { blocked: [], pinned: [] });
  try {
    const raw = typeof getVar === 'function' ? getVar('global', VISION_VAR_KEY) : null;
    if (raw && typeof raw === 'object') {
      if (typeof raw.enabled === 'boolean') out.enabled = raw.enabled;
      if (typeof raw.autoDetect === 'boolean') out.autoDetect = raw.autoDetect;
      const mi = Math.floor(Number(raw.maxImages));
      if (isFinite(mi) && mi >= 1 && mi <= 8) out.maxImages = mi;
      const ms = Math.floor(Number(raw.maxSide));
      if (isFinite(ms) && ms >= 256 && ms <= 1536) out.maxSide = ms;
      if (typeof raw.notify === 'boolean') out.notify = raw.notify;
      if (typeof raw.showBar === 'boolean') out.showBar = raw.showBar;
      if (Array.isArray(raw.blocked)) out.blocked = _visionNormBlocked(raw.blocked);
      if (Array.isArray(raw.pinned)) out.pinned = _visionNormPinned(raw.pinned);
    }
  } catch (e) {}
  return out;
}

function visionWriteCfg(patch) {
  const cur = visionReadCfg();
  const next = Object.assign({}, cur, patch || {});
  next.enabled = !!next.enabled;
  next.autoDetect = !!next.autoDetect;
  next.notify = !!next.notify;
  next.showBar = !!next.showBar;
  const mi = Math.floor(Number(next.maxImages));
  next.maxImages = (isFinite(mi) && mi >= 1 && mi <= 8) ? mi : VISION_DEFAULT_CFG.maxImages;
  const ms = Math.floor(Number(next.maxSide));
  next.maxSide = (isFinite(ms) && ms >= 256 && ms <= 1536) ? ms : VISION_DEFAULT_CFG.maxSide;
  next.blocked = _visionNormBlocked(next.blocked);
  next.pinned = _visionNormPinned(next.pinned);
  try {
    if (typeof setVar === 'function') setVar('global', VISION_VAR_KEY, next);
  } catch (e) {}
  try { _visionRenderBar(); } catch (e) {}
  return next;
}

function _visionEnsureQueueHydrated() {
  if (_visionQueueHydrated) return;
  _visionQueueHydrated = true;
  const cfg = visionReadCfg();
  const pins = cfg.pinned || [];
  for (let i = 0; i < pins.length; i += 1) {
    const p = pins[i];
    if (!_visionQueue.some(function (q) { return q.url === p.url; })) {
      _visionQueue.push({ url: p.url, name: p.name, skin: p.skin, pinned: true });
    }
  }
}

function _visionSyncPinnedToCfg() {
  const pins = _visionQueue
    .filter(function (q) { return !!q.pinned; })
    .map(function (q) { return { url: q.url, name: q.name, skin: q.skin }; });
  visionWriteCfg({ pinned: pins });
}

function visionQueueAdd(item) {
  _visionEnsureQueueHydrated();
  if (!item || typeof item !== 'object') return visionGetState();
  const url = String(item.url || '').trim();
  const name = clean(item.name || '');
  const skin = clean(item.skin || '');
  if (!url || !name) return visionGetState();

  const cfg = visionReadCfg();
  const existing = _visionQueue.find(function (q) { return q.url === url; });
  if (existing) {
    if (typeof item.pinned === 'boolean') {
      existing.pinned = item.pinned;
      _visionSyncPinnedToCfg();
    }
    try { _visionRenderBar(); } catch (e) {}
    return visionGetState();
  }
  if (_visionQueue.length >= cfg.maxImages) {
    try {
      if (typeof toastr !== 'undefined' && toastr.warning) {
        toastr.warning('下轮待发已达上限（最多 ' + cfg.maxImages + ' 张），请先移除一张或调高上限');
      }
    } catch (e) {}
    return visionGetState();
  }
  const pinned = !!item.pinned;
  _visionQueue.push({ url: url, name: name, skin: skin, pinned: pinned });
  if (pinned) _visionSyncPinnedToCfg();
  else { try { _visionRenderBar(); } catch (e) {} }
  return visionGetState();
}

function visionQueueRemove(url) {
  _visionEnsureQueueHydrated();
  const key = String(url || '').trim();
  if (!key) return visionGetState();
  let hadPinned = false;
  _visionQueue = _visionQueue.filter(function (q) {
    if (q.url === key) {
      if (q.pinned) hadPinned = true;
      return false;
    }
    return true;
  });
  if (hadPinned) _visionSyncPinnedToCfg();
  else { try { _visionRenderBar(); } catch (e) {} }
  return visionGetState();
}

function visionQueueToggle(item) {
  _visionEnsureQueueHydrated();
  if (!item || !item.url) return visionGetState();
  const key = String(item.url || '').trim();
  const exists = _visionQueue.some(function (q) { return q.url === key; });
  return exists ? visionQueueRemove(key) : visionQueueAdd(item);
}

function visionQueuePin(url, on) {
  _visionEnsureQueueHydrated();
  const key = String(url || '').trim();
  if (!key) return visionGetState();
  const target = _visionQueue.find(function (q) { return q.url === key; });
  if (!target) return visionGetState();
  target.pinned = (typeof on === 'boolean') ? on : !target.pinned;
  _visionSyncPinnedToCfg();
  return visionGetState();
}

function visionQueueClear(includePinned) {
  _visionEnsureQueueHydrated();
  if (!_visionQueue.length) return visionGetState();
  const hasUnpinned = _visionQueue.some(function (q) { return !q.pinned; });
  if (includePinned || !hasUnpinned) {
    _visionQueue = [];
    _visionSyncPinnedToCfg();
  } else {
    _visionQueue = _visionQueue.filter(function (q) { return !!q.pinned; });
    try { _visionRenderBar(); } catch (e) {}
  }
  return visionGetState();
}

/** 从一条 chat message 的 content（字符串或多模态数组）提取纯文本 */
function _visionMsgText(content) {
  if (typeof content === 'string') return content;
  if (Array.isArray(content)) {
    return content
      .filter(function (p) { return p && p.type === 'text' && typeof p.text === 'string'; })
      .map(function (p) { return p.text; })
      .join('\n');
  }
  return '';
}

/** 为命中的单位挑选最合适的立绘 URL 与标签（支持用户句中点名皮肤 > 当前生效皮肤 > 默认首图） */
function visionPickUnitImage(u, userText) {
  if (!u) return null;
  const items = Array.isArray(u.imgItems) && u.imgItems.length
    ? u.imgItems
    : (Array.isArray(u.imgs) ? u.imgs.map(function (url) { return { url: url, label: '', kind: 'base', skinName: '' }; }) : []);
  if (!items.length) return null;

  const text = String(userText || '');

  // 1) 用户本轮明确提到了某个皮肤名
  if (text) {
    for (let i = 0; i < items.length; i += 1) {
      const it = items[i];
      const sn = clean(it && (it.skinName || it.label));
      if (it && it.url && sn && sn.length >= 2 && text.indexOf(sn) >= 0) {
        return { url: it.url, name: u.name, skin: sn };
      }
    }
  }

  // 2) 插件当前生效皮肤（skinCycleEffectiveSkin）
  let effSkin = '';
  try {
    if (typeof skinCycleEffectiveSkin === 'function') effSkin = clean(skinCycleEffectiveSkin(u.name));
  } catch (e) { effSkin = ''; }
  if (effSkin) {
    for (let i = 0; i < items.length; i += 1) {
      const it = items[i];
      if (!it || !it.url) continue;
      const sn = clean(it.skinName || it.label);
      if (sn && (sn === effSkin || sn.indexOf(effSkin) >= 0 || effSkin.indexOf(sn) >= 0)) {
        return { url: it.url, name: u.name, skin: effSkin };
      }
    }
  }

  // 3) 默认主图
  const first = items.find(function (it) { return it && it.url; });
  if (!first) return null;
  return { url: first.url, name: u.name, skin: clean(first.skinName || '') };
}

function _visionOwnedSet() {
  const ownedSet = Object.create(null);
  const mark = function (k) {
    const nm = clean(k);
    if (!nm) return;
    ownedSet[nm] = 1;
    if (typeof refitBaseName === 'function') {
      const base = clean(refitBaseName(nm));
      if (base) ownedSet[base] = 1;
    } else if (nm.indexOf('〔') > 0) {
      const stripped = clean(nm.replace(/〔[^〕]*〕/g, ''));
      if (stripped) ownedSet[stripped] = 1;
    }
  };
  try {
    if (typeof readLedger === 'function') {
      const L = readLedger();
      const roster = (L && L.roster) || {};
      Object.keys(roster).forEach(function (k) {
        if (Number(roster[k]) > 0) mark(k);
      });
    }
  } catch (e) {}
  try {
    if (typeof readGroup === 'function') {
      const g = readGroup();
      const store = (g && g.store) || {};
      Object.keys(store).forEach(function (k) {
        const rec = store[k];
        if (rec && Number(rec.n) > 0) mark(k);
      });
    }
  } catch (e) {}
  return ownedSet;
}

/** 供面板选图器使用：列出带图单位（优先已入编），标记当前是否在下轮队列/常驻 */
function visionCatalog(query, onlyRoster) {
  _visionEnsureQueueHydrated();
  let idx = null;
  try { idx = typeof Engine !== 'undefined' && Engine && typeof Engine.index === 'function' ? Engine.index() : null; } catch (e) { idx = null; }
  const units = (idx && Array.isArray(idx.units)) ? idx.units : [];
  const ownedSet = _visionOwnedSet();
  const qMap = Object.create(null);
  for (let i = 0; i < _visionQueue.length; i += 1) {
    qMap[_visionQueue[i].url] = _visionQueue[i];
  }

  const kw = clean(query || '').toLowerCase();
  const list = [];
  for (let i = 0; i < units.length; i += 1) {
    const u = units[i];
    if (!u || !u.name) continue;
    const hasImg = (Array.isArray(u.imgItems) && u.imgItems.length > 0) || (Array.isArray(u.imgs) && u.imgs.length > 0);
    if (!hasImg) continue;
    const inRoster = !!ownedSet[u.name];
    if (onlyRoster && !inRoster) continue;

    if (kw) {
      const hay = [
        u.name,
        u.family || '',
        u.work || '',
        u.type || '',
        Array.isArray(u.keys) ? u.keys.join(' ') : '',
      ].join(' ').toLowerCase();
      if (hay.indexOf(kw) < 0) continue;
    }

    const picked = visionPickUnitImage(u, '');
    if (!picked || !picked.url) continue;
    const q = qMap[picked.url];
    list.push({
      url: picked.url,
      name: picked.name,
      skin: picked.skin,
      family: u.family || '',
      work: u.work || '',
      inRoster: inRoster,
      queued: !!q,
      pinned: !!(q && q.pinned),
    });
  }

  list.sort(function (a, b) {
    if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
    if (a.queued !== b.queued) return a.queued ? -1 : 1;
    if (a.inRoster !== b.inRoster) return a.inRoster ? -1 : 1;
    return a.name.localeCompare(b.name, 'zh-CN');
  });

  const cap = onlyRoster ? 60 : (kw ? 48 : 36);
  return {
    total: list.length,
    items: list.slice(0, cap),
  };
}

/**
 * 扫描本轮用户消息中提及的候选参考图（仅在开启 autoDetect 时供自动补充与控制条预览使用）。
 */
function visionScanCandidates(userText, cfgOpt) {
  const cfg = cfgOpt || visionReadCfg();
  const txt = clean(userText || '');
  const limit = Math.max(1, Math.min(8, Number(cfg.maxImages) || 3));
  const scanCap = Math.max(limit * 2, 8);
  if (!txt || /[\[【(（]?\s*不带图\s*[\]】)）]?/.test(txt)) return [];

  let idx = null;
  try { idx = typeof Engine !== 'undefined' && Engine && typeof Engine.index === 'function' ? Engine.index() : null; } catch (e) { idx = null; }
  const units = (idx && Array.isArray(idx.units)) ? idx.units : [];
  const ownedSet = _visionOwnedSet();

  const blockedSet = Object.create(null);
  (cfg.blocked || []).forEach(function (nm) { if (nm) blockedSet[nm] = 1; });

  const candidates = [];
  for (let i = 0; i < units.length; i += 1) {
    const u = units[i];
    if (!u || !u.name) continue;
    if (!ownedSet[u.name]) continue;
    const hasImg = (Array.isArray(u.imgItems) && u.imgItems.length > 0) || (Array.isArray(u.imgs) && u.imgs.length > 0);
    if (!hasImg) continue;

    let matchScore = 0;
    let matchPos = 1e9;
    const normTxt = txt.replace(/（/g, '(').replace(/）/g, ')').replace(/\s+/g, '').toLowerCase();
    const checkTerm = function (term, bonus) {
      const t = clean(term);
      if (!t || t.length < 2) return;
      let pos = txt.indexOf(t);
      if (pos < 0) {
        const nt = t.replace(/（/g, '(').replace(/）/g, ')').replace(/\s+/g, '').toLowerCase();
        if (!nt || nt.length < 2) return;
        pos = normTxt.indexOf(nt);
        if (pos < 0) return;
      }
      const sc = bonus + Math.min(20, t.length);
      if (sc > matchScore || (sc === matchScore && pos < matchPos)) {
        matchScore = sc;
        matchPos = pos;
      }
    };

    checkTerm(u.name, 100);
    if (u.family && u.family !== u.name) checkTerm(u.family, 70);
    if (Array.isArray(u.keys)) {
      for (let k = 0; k < u.keys.length; k += 1) {
        checkTerm(u.keys[k], 50);
      }
    }

    if (matchScore <= 0) continue;
    const picked = visionPickUnitImage(u, txt);
    if (!picked || !picked.url) continue;

    const isOwned = !!ownedSet[u.name];
    candidates.push({
      url: picked.url,
      name: picked.name,
      skin: picked.skin,
      blocked: !!blockedSet[picked.name],
      score: matchScore + (isOwned ? 40 : 0),
      pos: matchPos,
    });
  }

  candidates.sort(function (a, b) {
    if (a.blocked !== b.blocked) return a.blocked ? 1 : -1;
    if (b.score !== a.score) return b.score - a.score;
    return a.pos - b.pos;
  });

  const out = [];
  const seenUrl = Object.create(null);
  const seenName = Object.create(null);
  let autoCount = 0;
  for (let i = 0; i < candidates.length && out.length < scanCap; i += 1) {
    const c = candidates[i];
    if (seenUrl[c.url] || seenName[c.name]) continue;
    seenUrl[c.url] = 1;
    seenName[c.name] = 1;

    let selected = false;
    if (!c.blocked) {
      if (Object.prototype.hasOwnProperty.call(_visionOverrides, c.url)) {
        selected = !!_visionOverrides[c.url];
      } else if (autoCount < limit) {
        selected = true;
        autoCount += 1;
      }
    }
    out.push({
      url: c.url,
      name: c.name,
      skin: c.skin,
      blocked: c.blocked,
      selected: selected,
    });
  }
  return out;
}

/**
 * 汇总本轮实际会被发送的参考图列表：
 * 手动队列（含常驻锁定）优先，若开启 autoDetect 且未达上限，再用输入框提及项补位。
 */
function visionFindMentionedImages(userText, maxImages) {
  _visionEnsureQueueHydrated();
  const cfg = visionReadCfg();
  const limit = (maxImages !== undefined && maxImages !== null)
    ? Math.max(1, Math.min(8, Number(maxImages) || 3))
    : cfg.maxImages;
  const txt = clean(userText || '');
  if (/[\[【(（]?\s*不带图\s*[\]】)）]?/.test(txt)) return [];

  const picks = [];
  const seenUrl = Object.create(null);
  const seenName = Object.create(null);

  for (let i = 0; i < _visionQueue.length && picks.length < limit; i += 1) {
    const q = _visionQueue[i];
    if (!q || !q.url || seenUrl[q.url]) continue;
    seenUrl[q.url] = 1;
    seenName[q.name] = 1;
    picks.push({ url: q.url, name: q.name, skin: q.skin });
  }

  if (cfg.autoDetect && picks.length < limit && txt) {
    const autoCfg = Object.assign({}, cfg, { maxImages: limit });
    const autoList = visionScanCandidates(txt, autoCfg);
    for (let i = 0; i < autoList.length && picks.length < limit; i += 1) {
      const it = autoList[i];
      if (!it.selected || it.blocked || seenUrl[it.url] || seenName[it.name]) continue;
      seenUrl[it.url] = 1;
      seenName[it.name] = 1;
      picks.push({ url: it.url, name: it.name, skin: it.skin });
    }
  }
  return picks;
}

function _visionClearOverrides() {
  Object.keys(_visionOverrides).forEach(function (k) { delete _visionOverrides[k]; });
}

function _visionHostDoc() {
  try {
    const W = typeof stWin === 'function' ? stWin() : null;
    if (W && W.document) return W.document;
  } catch (e) {}
  try {
    if (typeof window !== 'undefined' && window.parent && window.parent !== window && window.parent.document) {
      return window.parent.document;
    }
  } catch (e) {}
  return typeof document !== 'undefined' ? document : null;
}

function _visionReadTextareaText() {
  try {
    const doc = _visionHostDoc();
    const ta = doc ? doc.getElementById('send_textarea') : null;
    return ta ? String(ta.value || '') : '';
  } catch (e) { return ''; }
}

function visionRefreshDraft(customText) {
  _visionEnsureQueueHydrated();
  const cfg = visionReadCfg();
  if (!cfg.autoDetect) {
    _visionLastState.source = _visionLastState.lastSent.length ? 'sent' : 'idle';
    _visionLastState.text = '';
    _visionLastState.items = [];
    _visionLastState.updatedAt = Date.now();
    try { _visionRenderBar(); } catch (e) {}
    return visionGetState();
  }
  const txt = customText !== undefined ? String(customText || '') : _visionReadTextareaText();
  const trimmed = clean(txt);
  if (trimmed) {
    _visionLastState.source = 'draft';
    _visionLastState.text = txt;
    _visionLastState.items = visionScanCandidates(txt, cfg);
    _visionLastState.updatedAt = Date.now();
  } else {
    _visionLastState.source = _visionLastState.lastSent.length ? 'sent' : 'idle';
    _visionLastState.text = '';
    _visionLastState.items = [];
    _visionLastState.updatedAt = Date.now();
  }
  try { _visionRenderBar(); } catch (e) {}
  return visionGetState();
}

function visionToggleItem(url, on) {
  const key = String(url || '');
  if (!key) return visionGetState();
  const curList = _visionLastState.items || [];
  let curSel = true;
  for (let i = 0; i < curList.length; i += 1) {
    if (curList[i].url === key) { curSel = !!curList[i].selected; break; }
  }
  const nextSel = (typeof on === 'boolean') ? on : !curSel;
  _visionOverrides[key] = nextSel;
  if (_visionLastState.text) {
    _visionLastState.items = visionScanCandidates(_visionLastState.text, visionReadCfg());
  } else {
    for (let i = 0; i < curList.length; i += 1) {
      if (curList[i].url === key) curList[i].selected = nextSel;
    }
  }
  try { _visionRenderBar(); } catch (e) {}
  return visionGetState();
}

function visionSetAll(on) {
  const flag = !!on;
  const list = _visionLastState.items || [];
  for (let i = 0; i < list.length; i += 1) {
    if (list[i].blocked) continue;
    _visionOverrides[list[i].url] = flag;
    list[i].selected = flag;
  }
  try { _visionRenderBar(); } catch (e) {}
  return visionGetState();
}

function visionBlockName(name) {
  const nm = clean(name);
  if (!nm) return visionGetState();
  const cfg = visionReadCfg();
  if (cfg.blocked.indexOf(nm) < 0) {
    cfg.blocked.push(nm);
    visionWriteCfg({ blocked: cfg.blocked });
  }
  if (_visionLastState.text && cfg.autoDetect) {
    _visionLastState.items = visionScanCandidates(_visionLastState.text, visionReadCfg());
  }
  try { _visionRenderBar(); } catch (e) {}
  return visionGetState();
}

function visionUnblockName(name) {
  const nm = clean(name);
  if (!nm) return visionGetState();
  const cfg = visionReadCfg();
  const next = cfg.blocked.filter(function (x) { return x !== nm; });
  visionWriteCfg({ blocked: next });
  if (_visionLastState.text && cfg.autoDetect) {
    _visionLastState.items = visionScanCandidates(_visionLastState.text, visionReadCfg());
  }
  try { _visionRenderBar(); } catch (e) {}
  return visionGetState();
}

function visionClearBlocked() {
  visionWriteCfg({ blocked: [] });
  const cfg = visionReadCfg();
  if (_visionLastState.text && cfg.autoDetect) {
    _visionLastState.items = visionScanCandidates(_visionLastState.text, cfg);
  }
  try { _visionRenderBar(); } catch (e) {}
  return visionGetState();
}

function visionGetState() {
  _visionEnsureQueueHydrated();
  const cfg = visionReadCfg();
  const queue = _visionQueue.map(function (q) { return Object.assign({}, q); });
  const pinnedCount = queue.filter(function (q) { return !!q.pinned; }).length;
  const items = cfg.autoDetect
    ? (_visionLastState.items || []).map(function (it) { return Object.assign({}, it); })
    : [];
  const selectedCount = items.filter(function (it) { return it.selected && !it.blocked; }).length;
  return {
    cfg: cfg,
    queue: queue,
    queueCount: queue.length,
    pinnedCount: pinnedCount,
    source: _visionLastState.source,
    items: items,
    selectedCount: selectedCount,
    lastSent: (_visionLastState.lastSent || []).map(function (it) { return Object.assign({}, it); }),
    blocked: cfg.blocked.slice(),
    updatedAt: _visionLastState.updatedAt,
  };
}

function _visionCacheSet(url, dataUrl) {
  if (_visionCache.has(url)) _visionCache.delete(url);
  _visionCache.set(url, dataUrl);
  while (_visionCache.size > VISION_CACHE_MAX) {
    const oldest = _visionCache.keys().next().value;
    _visionCache.delete(oldest);
  }
}

/** 将 Blob 缩放到最长边 <= maxSide 并转为 data URL（优先 WebP 保留透明通道，退回 JPEG） */
async function _visionBlobToDataUrl(blob, maxSide) {
  const limit = Math.max(256, Number(maxSide) || 768);
  const blobUrl = URL.createObjectURL(blob);
  try {
    const img = await new Promise(function (resolve, reject) {
      const el = new Image();
      el.onload = function () { resolve(el); };
      el.onerror = function () { reject(new Error('image decode failed')); };
      el.src = blobUrl;
    });
    const w = img.naturalWidth || img.width || 0;
    const h = img.naturalHeight || img.height || 0;
    if (!w || !h) return '';

    const scale = Math.min(1, limit / Math.max(w, h));
    const tw = Math.max(1, Math.round(w * scale));
    const th = Math.max(1, Math.round(h * scale));
    const canvas = document.createElement('canvas');
    canvas.width = tw;
    canvas.height = th;
    const ctx = canvas.getContext('2d');
    if (!ctx) return '';
    ctx.drawImage(img, 0, 0, tw, th);

    let dataUrl = '';
    try { dataUrl = canvas.toDataURL('image/webp', 0.84); } catch (e) { dataUrl = ''; }
    if (!dataUrl || dataUrl.indexOf('data:image/webp') !== 0) {
      dataUrl = canvas.toDataURL('image/jpeg', 0.85);
    }
    return dataUrl;
  } finally {
    try { URL.revokeObjectURL(blobUrl); } catch (e) {}
  }
}

/** 拉取图床图片并压缩为 data URL（带内存缓存与 6s 超时保护） */
async function visionFetchDataUrl(url, maxSide) {
  if (!url) return '';
  if (url.indexOf('data:image/') === 0) return url;
  if (_visionCache.has(url)) return _visionCache.get(url);
  if (_visionInflight.has(url)) return _visionInflight.get(url);

  const task = (async function () {
    const ctrl = typeof AbortController === 'function' ? new AbortController() : null;
    const timer = ctrl ? setTimeout(function () { try { ctrl.abort(); } catch (e) {} }, VISION_FETCH_TIMEOUT) : null;
    try {
      const resp = await fetch(url, {
        mode: 'cors',
        credentials: 'omit',
        signal: ctrl ? ctrl.signal : undefined,
      });
      if (!resp || !resp.ok) return '';
      const blob = await resp.blob();
      if (!blob || !blob.size) return '';
      const dataUrl = await _visionBlobToDataUrl(blob, maxSide);
      if (dataUrl) _visionCacheSet(url, dataUrl);
      return dataUrl;
    } catch (e) {
      return '';
    } finally {
      if (timer) clearTimeout(timer);
      _visionInflight.delete(url);
    }
  })();

  _visionInflight.set(url, task);
  return task;
}

/**
 * 注入到 CHAT_COMPLETION_PROMPT_READY 的 eventData.chat 中（仅对本轮请求生效）。
 * 发完后自动清空未锁定的手动队列项，保留已开启「📌 常驻锁定」的单张图。
 */
async function visionInjectPromptReady(eventData, fetcher) {
  _visionEnsureQueueHydrated();
  if (!eventData || typeof eventData !== 'object') return { ok: false, count: 0 };
  if (eventData.dryRun || eventData.quiet) return { ok: false, count: 0, skipped: 'dry_or_quiet' };
  const chat = eventData.chat;
  if (!Array.isArray(chat) || !chat.length) return { ok: false, count: 0 };

  const cfg = visionReadCfg();
  if (!cfg.enabled) return { ok: false, count: 0, skipped: 'disabled' };

  let lastUserIdx = -1;
  for (let i = chat.length - 1; i >= 0; i -= 1) {
    if (chat[i] && chat[i].role === 'user') { lastUserIdx = i; break; }
  }
  if (lastUserIdx < 0) return { ok: false, count: 0 };

  const userMsg = chat[lastUserIdx];
  const userText = _visionMsgText(userMsg.content);
  const promptSig = String(lastUserIdx) + ':' + userText;
  // 若为同一楼层的重新生成 / Swipe 且当前未重新手动覆写，沿用该轮的跳过覆写
  if (promptSig === _visionLastPromptSig && Object.keys(_visionOverrides).length === 0) {
    Object.keys(_visionLastOverrides).forEach(function (k) {
      _visionOverrides[k] = _visionLastOverrides[k];
    });
  }
  const picks = visionFindMentionedImages(userText, cfg.maxImages);
  // 留存本轮覆写快照供同楼重Roll复用，再清空当前单轮覆写并清掉未常驻队列项
  _visionLastPromptSig = promptSig;
  _visionLastOverrides = Object.assign(Object.create(null), _visionOverrides);
  _visionClearOverrides();
  _visionQueue = _visionQueue.filter(function (q) { return !!q.pinned; });

  if (!picks.length) {
    _visionLastState.lastSent = [];
    _visionLastState.items = [];
    _visionLastState.source = 'idle';
    _visionLastState.updatedAt = Date.now();
    try { _visionRenderBar(); } catch (e) {}
    return { ok: true, count: 0 };
  }

  const loadFn = typeof fetcher === 'function' ? fetcher : visionFetchDataUrl;
  const resolved = await Promise.all(picks.map(async function (p) {
    const dataUrl = await loadFn(p.url, cfg.maxSide);
    return dataUrl ? { url: p.url, name: p.name, skin: p.skin, dataUrl: dataUrl } : null;
  }));
  const ready = resolved.filter(Boolean);
  if (!ready.length) {
    try { _visionRenderBar(); } catch (e) {}
    return { ok: false, count: 0, skipped: 'fetch_failed' };
  }

  const labelList = ready.map(function (r) {
    return r.skin ? (r.name + '（' + r.skin + '）') : r.name;
  }).join('、');
  const caption = '[招募书参考图：' + labelList + '——请结合附图外观、服饰与装备细节进行描写]';

  const parts = Array.isArray(userMsg.content)
    ? userMsg.content.slice()
    : [{ type: 'text', text: String(userMsg.content || '') }];
  parts.push({ type: 'text', text: caption });
  ready.forEach(function (r) {
    parts.push({
      type: 'image_url',
      image_url: { url: r.dataUrl, detail: 'auto' },
    });
  });
  userMsg.content = parts;

  _visionLastState.lastSent = ready.map(function (r) {
    return { url: r.url, name: r.name, skin: r.skin };
  });
  _visionLastState.source = 'sent';
  _visionLastState.items = [];
  _visionLastState.updatedAt = Date.now();
  try { _visionRenderBar(); } catch (e) {}

  if (cfg.notify) {
    try { toastr.info('本轮已附带 ' + ready.length + ' 张参考图：' + labelList); } catch (e) {}
  }
  return { ok: true, count: ready.length, names: ready.map(function (r) { return r.name; }) };
}

/* ---------- 酒馆输入框上方「下轮参考图」实时队列与控制条 ---------- */
const _VISION_BAR_CSS = [
  '#' + VISION_BAR_ID + '{display:flex;align-items:center;gap:6px;padding:4px 8px;margin:0 0 4px 0;border-radius:9px;',
  'background:rgba(18,21,28,.82);border:1px solid rgba(255,255,255,.12);color:#e6eaf2;font-size:12px;line-height:1.2;',
  'backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px);overflow-x:auto;scrollbar-width:thin;max-width:100%;box-sizing:border-box;}',
  '#' + VISION_BAR_ID + '.zb-vis-hidden{display:none!important;}',
  '#' + VISION_BAR_ID + ' .zbv-master{flex:0 0 auto;display:inline-flex;align-items:center;gap:4px;padding:3px 8px;border-radius:999px;',
  'border:1px solid rgba(255,255,255,.16);background:rgba(255,255,255,.06);color:#cfd6e4;cursor:pointer;font-size:11.5px;white-space:nowrap;transition:all .15s;}',
  '#' + VISION_BAR_ID + ' .zbv-master.on{background:rgba(45,179,138,.2);border-color:rgba(66,211,164,.55);color:#aef5dc;}',
  '#' + VISION_BAR_ID + ' .zbv-help{flex:0 0 auto;width:20px;height:20px;padding:0;border-radius:50%;display:inline-flex;align-items:center;justify-content:center;border:1px solid rgba(255,255,255,.22);background:rgba(255,255,255,.06);color:#cfd6e4;cursor:pointer;font-size:12px;font-weight:700;line-height:1;transition:all .15s;}',
  '#' + VISION_BAR_ID + ' .zbv-help:hover{border-color:rgba(66,211,164,.7);background:rgba(45,179,138,.22);color:#aef5dc;}',
  '#' + VISION_BAR_ID + ' .zbv-count{flex:0 0 auto;font-size:11px;color:#9aa6ba;white-space:nowrap;}',
  '#' + VISION_BAR_ID + ' .zbv-items{display:flex;align-items:center;gap:6px;min-width:0;flex:1 1 auto;overflow-x:auto;padding:1px 0;}',
  '#' + VISION_BAR_ID + ' .zbv-chip{flex:0 0 auto;display:inline-flex;align-items:center;gap:5px;padding:2px 6px 2px 3px;border-radius:7px;',
  'border:1px solid rgba(66,211,164,.5);background:rgba(45,179,138,.14);color:#eefaf5;user-select:none;transition:all .15s;}',
  '#' + VISION_BAR_ID + ' .zbv-chip.pinned{border-color:rgba(240,196,98,.72);background:rgba(240,196,98,.16);color:#fff4d2;}',
  '#' + VISION_BAR_ID + ' .zbv-chip.auto{cursor:pointer;border-style:dashed;}',
  '#' + VISION_BAR_ID + ' .zbv-chip.off{border-color:rgba(255,255,255,.14);background:rgba(255,255,255,.04);color:#8f9bb0;opacity:.62;}',
  '#' + VISION_BAR_ID + ' .zbv-chip.off .zbv-nm{text-decoration:line-through;}',
  '#' + VISION_BAR_ID + ' .zbv-chip.blocked{border-color:rgba(229,115,115,.35);background:rgba(229,115,115,.08);color:#d79a9a;opacity:.55;}',
  '#' + VISION_BAR_ID + ' .zbv-thumb{width:26px;height:26px;border-radius:4px;object-fit:cover;background:#111;flex:0 0 auto;}',
  '#' + VISION_BAR_ID + ' .zbv-nm{max-width:130px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:11.5px;}',
  '#' + VISION_BAR_ID + ' .zbv-st{font-size:10.5px;padding:1px 4px;border-radius:4px;background:rgba(66,211,164,.22);color:#aef5dc;}',
  '#' + VISION_BAR_ID + ' .zbv-chip.off .zbv-st{background:rgba(255,255,255,.08);color:#9aa6ba;}',
  '#' + VISION_BAR_ID + ' .zbv-pin{border:none;background:transparent;color:#9aa6ba;cursor:pointer;padding:0 2px;font-size:12px;line-height:1;opacity:.65;}',
  '#' + VISION_BAR_ID + ' .zbv-pin.on{color:#f6cf6b;opacity:1;}',
  '#' + VISION_BAR_ID + ' .zbv-pin:hover{opacity:1;}',
  '#' + VISION_BAR_ID + ' .zbv-blk{border:none;background:transparent;color:#9aa6ba;cursor:pointer;padding:0 2px;font-size:12px;line-height:1;}',
  '#' + VISION_BAR_ID + ' .zbv-blk:hover{color:#ff8a80;}',
  '#' + VISION_BAR_ID + ' .zbv-act{flex:0 0 auto;border:1px solid rgba(255,255,255,.14);background:rgba(255,255,255,.05);color:#cbd4e2;',
  'border-radius:6px;padding:2px 6px;font-size:11px;cursor:pointer;white-space:nowrap;}',
  '#' + VISION_BAR_ID + ' .zbv-act:hover{background:rgba(255,255,255,.12);}',
  '#' + VISION_BAR_ID + ' .zbv-hint{font-size:11px;color:#8f9bb0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}',
].join('');

function _visionEsc(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function _visionEnsureBar() {
  try {
    const doc = _visionHostDoc();
    if (!doc || !doc.body) return null;
    if (!doc.getElementById(VISION_BAR_STYLE_ID)) {
      const st = doc.createElement('style');
      st.id = VISION_BAR_STYLE_ID;
      st.textContent = _VISION_BAR_CSS;
      (doc.head || doc.documentElement).appendChild(st);
    }
    let bar = doc.getElementById(VISION_BAR_ID);
    if (bar) return bar;

    const sendForm = doc.getElementById('send_form');
    const formSheld = doc.getElementById('form_sheld');
    const host = formSheld || (sendForm && sendForm.parentNode);
    if (!host) return null;

    bar = doc.createElement('div');
    bar.id = VISION_BAR_ID;
    bar.setAttribute('aria-label', '下轮参考图发送控制');
    if (sendForm && sendForm.parentNode === host) {
      host.insertBefore(bar, sendForm);
    } else {
      host.insertBefore(bar, host.firstChild);
    }

    bar.addEventListener('click', function (ev) {
      const target = ev.target && ev.target.closest ? ev.target.closest('[data-zbv]') : null;
      if (!target) return;
      ev.preventDefault();
      ev.stopPropagation();
      const act = target.getAttribute('data-zbv');
      if (act === 'master') {
        const cur = visionReadCfg();
        visionWriteCfg({ enabled: !cur.enabled });
      } else if (act === 'triggers') {
        if (typeof inputSuggestToggleHelp === 'function') inputSuggestToggleHelp();
      } else if (act === 'q-pin') {
        visionQueuePin(target.getAttribute('data-url') || '');
      } else if (act === 'q-remove') {
        visionQueueRemove(target.getAttribute('data-url') || '');
      } else if (act === 'q-clear') {
        visionQueueClear(false);
      } else if (act === 'toggle') {
        visionToggleItem(target.getAttribute('data-url') || '');
      } else if (act === 'block') {
        visionBlockName(target.getAttribute('data-name') || '');
      } else if (act === 'unblock') {
        visionUnblockName(target.getAttribute('data-name') || '');
      }
    });
    return bar;
  } catch (e) {
    return null;
  }
}

function _visionRenderBar() {
  const bar = _visionEnsureBar();
  if (!bar) { _visionNotifyListeners(); return; }
  const st = visionGetState();
  const cfg = st.cfg;
  if (!cfg.showBar) {
    bar.classList.add('zb-vis-hidden');
    _visionNotifyListeners();
    return;
  }
  bar.classList.remove('zb-vis-hidden');

  const html = [];
  html.push(
    '<button type="button" class="zbv-master' + (cfg.enabled ? ' on' : '') + '" data-zbv="master" title="点击切换参考图发送总开关">'
    + '📷 发图 ' + (cfg.enabled ? '开' : '关') + '</button>'
  );
  html.push(
    '<button type="button" class="zbv-help" data-zbv="triggers" title="查看输入栏快捷触发词（点击可快速弹出窗口）" aria-label="查看输入栏快捷触发词">!</button>'
  );

  if (!cfg.enabled) {
    html.push('<span class="zbv-hint">已暂停附带参考图（点击左侧按钮恢复）</span>');
  } else {
    const qUrls = Object.create(null);
    st.queue.forEach(function (q) { qUrls[q.url] = 1; });
    const extraAuto = cfg.autoDetect
      ? st.items.filter(function (it) { return !qUrls[it.url]; })
      : [];
    const totalShown = st.queue.length + extraAuto.length;

    if (totalShown) {
      const autoSel = extraAuto.filter(function (it) { return it.selected && !it.blocked; }).length;
      const sendCount = Math.min(cfg.maxImages, st.queue.length + autoSel);
      html.push('<span class="zbv-count">下轮 ' + sendCount + '/' + cfg.maxImages + '</span>');
      html.push('<div class="zbv-items">');
      for (let i = 0; i < st.queue.length; i += 1) {
        const q = st.queue[i];
        const label = q.skin ? (q.name + '·' + q.skin) : q.name;
        html.push(
          '<span class="zbv-chip' + (q.pinned ? ' pinned' : '') + '" title="' + (q.pinned ? '常驻锁定（每轮都会发送）' : '仅下一回合发送') + '">'
          + '<img class="zbv-thumb" src="' + _visionEsc(q.url) + '" alt="" loading="lazy">'
          + '<span class="zbv-nm">' + _visionEsc(label) + '</span>'
          + '<button type="button" class="zbv-pin' + (q.pinned ? ' on' : '') + '" data-zbv="q-pin" data-url="' + _visionEsc(q.url) + '" title="' + (q.pinned ? '取消常驻锁定' : '常驻锁定（发完不清空）') + '">📌</button>'
          + '<button type="button" class="zbv-blk" data-zbv="q-remove" data-url="' + _visionEsc(q.url) + '" title="移出待发队列">×</button>'
          + '</span>'
        );
      }
      for (let j = 0; j < extraAuto.length; j += 1) {
        const it = extraAuto[j];
        const label = it.skin ? (it.name + '·' + it.skin) : it.name;
        if (it.blocked) {
          html.push(
            '<span class="zbv-chip blocked" title="已永久屏蔽：' + _visionEsc(it.name) + '（点右侧恢复）">'
            + '<img class="zbv-thumb" src="' + _visionEsc(it.url) + '" alt="" loading="lazy">'
            + '<span class="zbv-nm">' + _visionEsc(label) + '</span>'
            + '<button type="button" class="zbv-blk" data-zbv="unblock" data-name="' + _visionEsc(it.name) + '" title="移出永久屏蔽">↩</button>'
            + '</span>'
          );
        } else {
          const cls = it.selected ? 'zbv-chip auto' : 'zbv-chip auto off';
          html.push(
            '<span class="' + cls + '" data-zbv="toggle" data-url="' + _visionEsc(it.url) + '" title="自动识别命中：点击切换本轮是否发送">'
            + '<img class="zbv-thumb" src="' + _visionEsc(it.url) + '" alt="" loading="lazy">'
            + '<span class="zbv-nm">' + _visionEsc(label) + '</span>'
            + '<span class="zbv-st">' + (it.selected ? '自动' : '不发') + '</span>'
            + '<button type="button" class="zbv-blk" data-zbv="block" data-name="' + _visionEsc(it.name) + '" title="永久不自动带此图">⊘</button>'
            + '</span>'
          );
        }
      }
      html.push('</div>');
      if (st.queue.length) {
        html.push('<button type="button" class="zbv-act" data-zbv="q-clear" title="清空未锁定队列（若全为常驻则一并清空）">清空</button>');
      }
    } else if (st.lastSent.length) {
      const names = st.lastSent.map(function (x) { return x.name; }).join('、');
      html.push('<span class="zbv-hint">上轮已带 ' + st.lastSent.length + ' 张：' + _visionEsc(names) + '（在「09 模型同步」挑选下轮附图）</span>');
    } else {
      html.push('<span class="zbv-hint">在终端「09 模型同步」挑选下一回合发送的参考图' + (cfg.autoDetect ? '，或输入单位名自动补位' : '') + '</span>');
    }
  }

  bar.innerHTML = html.join('');
  _visionNotifyListeners();
}

/* ---------- 挂接酒馆事件：输入框实时预览 + MESSAGE_SENT 预热 + CHAT_COMPLETION_PROMPT_READY 注入 ---------- */
let _visionDisposeFn = null;
let _visionMountFn = null;
function visionDispose() {
  try { if (typeof _visionDisposeFn === 'function') _visionDisposeFn(); } catch (e) {}
}
function visionMount() {
  try { if (typeof _visionMountFn === 'function') _visionMountFn(); } catch (e) {}
}

(function () {
  function getStCtx() {
    try {
      const W = typeof stWin === 'function' ? stWin() : (typeof window !== 'undefined' ? window : null);
      if (typeof SillyTavern !== 'undefined' && SillyTavern.getContext) return SillyTavern.getContext();
      if (W && W.SillyTavern && W.SillyTavern.getContext) return W.SillyTavern.getContext();
    } catch (e) {}
    return null;
  }

  let _draftTimer = null;
  let _initTimers = [];
  let _boundTa = null;
  let _boundOnInput = null;
  let _evRemovers = [];
  let _disposed = false;

  function unbindTextarea() {
    if (_draftTimer) { clearTimeout(_draftTimer); _draftTimer = null; }
    if (_boundTa && _boundOnInput) {
      try { _boundTa.removeEventListener('input', _boundOnInput); } catch (e) {}
      try { _boundTa.removeEventListener('change', _boundOnInput); } catch (e) {}
      try { _boundTa.removeEventListener('focus', _boundOnInput); } catch (e) {}
      try { delete _boundTa.__zbVisionBound; } catch (e) { try { _boundTa.__zbVisionBound = false; } catch (e2) {} }
    }
    _boundTa = null;
    _boundOnInput = null;
  }

  function bindTextarea() {
    if (_disposed) return;
    try {
      const doc = _visionHostDoc();
      if (!doc) return;
      const ta = doc.getElementById('send_textarea');
      if (!ta) return;
      if (_boundTa === ta && ta.__zbVisionBound) return;
      if (_boundTa && _boundTa !== ta) unbindTextarea();
      ta.__zbVisionBound = true;
      const onInput = function () {
        if (_disposed) return;
        if (!visionReadCfg().autoDetect) return;
        if (_draftTimer) clearTimeout(_draftTimer);
        _draftTimer = setTimeout(function () {
          _draftTimer = null;
          if (!_disposed && visionReadCfg().autoDetect) visionRefreshDraft(ta.value);
        }, 180);
      };
      _boundTa = ta;
      _boundOnInput = onInput;
      ta.addEventListener('input', onInput);
      ta.addEventListener('change', onInput);
      ta.addEventListener('focus', onInput);
      _visionRenderBar();
    } catch (e) {}
  }

  function registerEvent(evSource, name, fn) {
    if (evSource && typeof evSource.on === 'function') {
      evSource.on(name, fn);
      _evRemovers.push(function () {
        try {
          if (typeof evSource.removeListener === 'function') evSource.removeListener(name, fn);
          else if (typeof evSource.off === 'function') evSource.off(name, fn);
        } catch (e) {}
      });
      return true;
    }
    return false;
  }

  _visionDisposeFn = function () {
    if (_disposed) return;
    _disposed = true;
    _visionListeners.clear();
    for (let i = 0; i < _initTimers.length; i += 1) {
      try { clearTimeout(_initTimers[i]); } catch (e) {}
    }
    _initTimers = [];
    unbindTextarea();
    while (_evRemovers.length) {
      const fn = _evRemovers.pop();
      try { fn(); } catch (e) {}
    }
    try {
      const doc = _visionHostDoc();
      if (doc) {
        const bar = doc.getElementById(VISION_BAR_ID);
        if (bar && bar.parentNode) bar.parentNode.removeChild(bar);
        const stEl = doc.getElementById(VISION_BAR_STYLE_ID);
        if (stEl && stEl.parentNode) stEl.parentNode.removeChild(stEl);
        const ta = doc.getElementById('send_textarea');
        if (ta) { try { delete ta.__zbVisionBound; } catch (e) { ta.__zbVisionBound = false; } }
      }
    } catch (e) {}
  };

  try {
    const ctx = getStCtx();
    const evTypes = (ctx && ctx.event_types) || (typeof tavern_events !== 'undefined' ? tavern_events : {});
    const EV_READY = evTypes.CHAT_COMPLETION_PROMPT_READY || 'chat_completion_prompt_ready';
    const EV_SENT = evTypes.MESSAGE_SENT || 'message_sent';
    const EV_CHAT = evTypes.CHAT_CHANGED || 'chat_id_changed';

    const onReady = async function (eventData) {
      if (_disposed) return;
      try { await visionInjectPromptReady(eventData); } catch (e) {
        if (typeof swallow === 'function') swallow('noisy', '本轮参考图注入', e);
      }
    };

    if (!registerEvent(ctx && ctx.eventSource, EV_READY, onReady) && typeof eventOn === 'function') {
      eventOn(EV_READY, onReady);
    }

    const onSent = function () {
      if (_disposed) return;
      try {
        const cfg = visionReadCfg();
        if (!cfg.enabled) return;
        const c = getStCtx();
        const chat = (c && c.chat) || [];
        let lastText = '';
        for (let i = chat.length - 1; i >= 0; i -= 1) {
          const m = chat[i];
          if (!m || !m.is_user || m.is_system) continue;
          lastText = String(m.mes || '');
          break;
        }
        const picks = visionFindMentionedImages(lastText, cfg.maxImages);
        picks.forEach(function (p) { visionFetchDataUrl(p.url, cfg.maxSide); });
      } catch (e) {}
    };

    const onChatChanged = function () {
      if (_disposed) return;
      _visionClearOverrides();
      _visionLastPromptSig = '';
      _visionLastOverrides = Object.create(null);
      _visionLastState.lastSent = [];
      _visionLastState.items = [];
      _visionLastState.source = 'idle';
      bindTextarea();
      _visionRenderBar();
    };

    if (typeof eventOn === 'function') {
      eventOn(EV_SENT, onSent);
      eventOn(EV_CHAT, onChatChanged);
    } else if (ctx && ctx.eventSource) {
      registerEvent(ctx.eventSource, EV_SENT, onSent);
      registerEvent(ctx.eventSource, EV_CHAT, onChatChanged);
    }

    if (typeof wiredEvents !== 'undefined' && Array.isArray(wiredEvents)) {
      wiredEvents.push(String(EV_READY));
    }

    // 由 lifecycle-boot 在完成旧版本热卸载后调用 visionMount() 挂载控制条
    _visionMountFn = function () {
      if (_disposed) return;
      _visionEnsureQueueHydrated();
      bindTextarea();
      if (typeof setTimeout === 'function') {
        _initTimers.push(setTimeout(bindTextarea, 800));
        _initTimers.push(setTimeout(bindTextarea, 2500));
      }
    };
  } catch (e) {
    console.warn('[招募书助手] 参考图视觉注入事件注册失败：', e);
  }
})();
