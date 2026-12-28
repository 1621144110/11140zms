/* ---------- 本轮提及自动带图给大模型（Multimodal Vision Injection） ----------
 * 放在 shell/prompt-injection.js 之后加载：
 *   1. 监听 MESSAGE_SENT 提前预热缓存，监听 CHAT_COMPLETION_PROMPT_READY 在发给大模型前注入参考图
 *   2. 扫描本轮用户消息中提及的招募书单位/建筑/皮肤（优先已入编单位与精确名称，每轮默认最多 3 张）
 *   3. 自动联动当前生效皮肤（skinCycleEffectiveSkin）或用户句中点名的特定皮肤
 *   4. 前端拉取图床图片并用 canvas 缩放到最长边 <= 768px 转 data URL，内存缓存免重复下载
 *   5. 仅临时注入到当轮 API 请求的 eventData.chat，不污染聊天记录、不进历史上下文重复计费
 *   6. 自动跳过 dryRun 与副模型 quiet 静默请求；单条消息写「不带图」可临时跳过
 */

const VISION_VAR_KEY = 'zb_vision';
const VISION_DEFAULT_CFG = { enabled: true, maxImages: 3, maxSide: 768, notify: true };
const VISION_CACHE_MAX = 40;
const VISION_FETCH_TIMEOUT = 6000;
const _visionCache = new Map();        // url -> dataUrl
const _visionInflight = new Map();     // url -> Promise<string>

function visionReadCfg() {
  const out = Object.assign({}, VISION_DEFAULT_CFG);
  try {
    const raw = typeof getVar === 'function' ? getVar('global', VISION_VAR_KEY) : null;
    if (raw && typeof raw === 'object') {
      if (typeof raw.enabled === 'boolean') out.enabled = raw.enabled;
      const mi = Math.floor(Number(raw.maxImages));
      if (isFinite(mi) && mi >= 1 && mi <= 8) out.maxImages = mi;
      const ms = Math.floor(Number(raw.maxSide));
      if (isFinite(ms) && ms >= 256 && ms <= 1536) out.maxSide = ms;
      if (typeof raw.notify === 'boolean') out.notify = raw.notify;
    }
  } catch (e) {}
  return out;
}

function visionWriteCfg(patch) {
  const cur = visionReadCfg();
  const next = Object.assign({}, cur, patch || {});
  try {
    if (typeof setVar === 'function') setVar('global', VISION_VAR_KEY, next);
  } catch (e) {}
  return next;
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

/**
 * 扫描本轮用户消息中提及的单位/建筑，返回去重后的参考图列表（最多 maxImages 张）。
 */
function visionFindMentionedImages(userText, maxImages) {
  const txt = clean(userText || '');
  const limit = Math.max(1, Math.min(8, Number(maxImages) || 3));
  if (!txt || /[\[【(（]?\s*不带图\s*[\]】)）]?/.test(txt)) return [];

  let idx = null;
  try { idx = typeof Engine !== 'undefined' && Engine && typeof Engine.index === 'function' ? Engine.index() : null; } catch (e) { idx = null; }
  const units = (idx && Array.isArray(idx.units)) ? idx.units : [];

  // 已入编单位集合（用于同名/多命中时优先带已拥有的单位图）
  const ownedSet = Object.create(null);
  try {
    if (typeof readLedger === 'function') {
      const L = readLedger();
      const roster = (L && L.roster) || {};
      Object.keys(roster).forEach(function (k) {
        if (!(Number(roster[k]) > 0)) return;
        ownedSet[k] = 1;
        if (typeof refitBaseName === 'function') ownedSet[refitBaseName(k)] = 1;
      });
    }
  } catch (e) {}

  const candidates = [];
  for (let i = 0; i < units.length; i += 1) {
    const u = units[i];
    if (!u || !u.name) continue;
    const hasImg = (Array.isArray(u.imgItems) && u.imgItems.length > 0) || (Array.isArray(u.imgs) && u.imgs.length > 0);
    if (!hasImg) continue;

    let matchScore = 0;
    let matchPos = 1e9;
    const checkTerm = function (term, bonus) {
      const t = clean(term);
      if (!t || t.length < 2) return;
      const pos = txt.indexOf(t);
      if (pos < 0) return;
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
      score: matchScore + (isOwned ? 40 : 0),
      pos: matchPos,
    });
  }

  // 按命中分降序、出现位置升序排序
  candidates.sort(function (a, b) {
    if (b.score !== a.score) return b.score - a.score;
    return a.pos - b.pos;
  });

  const out = [];
  const seenUrl = Object.create(null);
  const seenName = Object.create(null);
  for (let i = 0; i < candidates.length && out.length < limit; i += 1) {
    const c = candidates[i];
    if (seenUrl[c.url] || seenName[c.name]) continue;
    seenUrl[c.url] = 1;
    seenName[c.name] = 1;
    out.push({ url: c.url, name: c.name, skin: c.skin });
  }
  return out;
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
 * 依赖可注入 fetcher 参数，方便本地自动化测试。
 */
async function visionInjectPromptReady(eventData, fetcher) {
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
  const picks = visionFindMentionedImages(userText, cfg.maxImages);
  if (!picks.length) return { ok: true, count: 0 };

  const loadFn = typeof fetcher === 'function' ? fetcher : visionFetchDataUrl;
  const resolved = await Promise.all(picks.map(async function (p) {
    const dataUrl = await loadFn(p.url, cfg.maxSide);
    return dataUrl ? { name: p.name, skin: p.skin, dataUrl: dataUrl } : null;
  }));
  const ready = resolved.filter(Boolean);
  if (!ready.length) return { ok: false, count: 0, skipped: 'fetch_failed' };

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

  if (cfg.notify) {
    try { toastr.info('本轮已附带 ' + ready.length + ' 张参考图：' + labelList); } catch (e) {}
  }
  return { ok: true, count: ready.length, names: ready.map(function (r) { return r.name; }) };
}

/* ---------- 挂接酒馆事件：MESSAGE_SENT 预热缓存 + CHAT_COMPLETION_PROMPT_READY 注入 ---------- */
(function () {
  function getStCtx() {
    try {
      const W = typeof stWin === 'function' ? stWin() : (typeof window !== 'undefined' ? window : null);
      if (typeof SillyTavern !== 'undefined' && SillyTavern.getContext) return SillyTavern.getContext();
      if (W && W.SillyTavern && W.SillyTavern.getContext) return W.SillyTavern.getContext();
    } catch (e) {}
    return null;
  }

  try {
    const ctx = getStCtx();
    const evTypes = (ctx && ctx.event_types) || (typeof tavern_events !== 'undefined' ? tavern_events : {});
    const EV_READY = evTypes.CHAT_COMPLETION_PROMPT_READY || 'chat_completion_prompt_ready';
    const EV_SENT = evTypes.MESSAGE_SENT || 'message_sent';

    const onReady = async function (eventData) {
      try { await visionInjectPromptReady(eventData); } catch (e) {
        if (typeof swallow === 'function') swallow('noisy', '本轮参考图注入', e);
      }
    };

    // 优先挂到原生 eventSource.on，确保 SillyTavern await 我们的异步拉图逻辑
    if (ctx && ctx.eventSource && typeof ctx.eventSource.on === 'function') {
      ctx.eventSource.on(EV_READY, onReady);
    } else if (typeof eventOn === 'function') {
      eventOn(EV_READY, onReady);
    }

    // 发消息瞬间预热图片缓存，降低生成前等待时间
    const onSent = function () {
      try {
        const cfg = visionReadCfg();
        if (!cfg.enabled) return;
        const c = getStCtx();
        const chat = (c && c.chat) || [];
        for (let i = chat.length - 1; i >= 0; i -= 1) {
          const m = chat[i];
          if (!m || !m.is_user || m.is_system) continue;
          const picks = visionFindMentionedImages(String(m.mes || ''), cfg.maxImages);
          picks.forEach(function (p) { visionFetchDataUrl(p.url, cfg.maxSide); });
          break;
        }
      } catch (e) {}
    };

    if (typeof eventOn === 'function') {
      eventOn(EV_SENT, onSent);
    } else if (ctx && ctx.eventSource && typeof ctx.eventSource.on === 'function') {
      ctx.eventSource.on(EV_SENT, onSent);
    }

    if (typeof wiredEvents !== 'undefined' && Array.isArray(wiredEvents)) {
      wiredEvents.push(String(EV_READY));
    }
  } catch (e) {
    console.warn('[招募书助手] 参考图视觉注入事件注册失败：', e);
  }
})();
