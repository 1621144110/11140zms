/* ====================== 基础工具 ====================== */
const clean = s => String(s == null ? '' : s).replace(ZERO_WIDTH, '').trim();

function parseNum(s) {
  const n = Number(String(s).replace(/[,，\s]/g, ''));
  return Number.isFinite(n) ? n : null;
}

/** 金额：两位小数 + 千分位。0.99 CR 的零头显示成「1 CR」会让人以为账算错了。 */
function fmtAmount(n) {
  const v = Math.round((Number(n) || 0) * 100) / 100;
  const abs = Math.abs(v);
  const s = abs.toFixed(2);
  const dot = s.indexOf('.');
  return (v < 0 ? '−' : '') + s.slice(0, dot).replace(/\B(?=(\d{3})+(?!\d))/g, ',') + s.slice(dot);
}

function fmtMoney(n) {
  return Number(Math.round(n || 0)).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

/* ---------- 货币类物资 ----------
   货币本来就是钱：1 单位 = 1 CR，永远不进仓库、不能挂分销。
   模型走 produce 报「资金」「通用货币」的时候，要是当物资入库，折现就会落到兜底价
   50 CR/单位（GROUP_MAT_PRICE_FALLBACK）——那就是一台 50 倍印钞机，这套判定为它兜底。
   比较前统一去空白 + 转小写（中文按原样），'CR' / 'cr' / '资金 ' / '资 金' 都算同一个。 */
const CURRENCY_MATS = ['货币', '资金', 'CR', '现金', '通用货币', '金币', '信用点'];
const matKey = s => clean(s).replace(/[\s\u3000]+/g, '').toLowerCase();
const CURRENCY_KEYS = CURRENCY_MATS.map(matKey);

/** 这个名字是不是货币类物资（全引擎唯一的判定入口） */
function isCurrencyMat(name) {
  const k = matKey(name);
  return !!k && CURRENCY_KEYS.indexOf(k) >= 0;
}

/* ---------- 条目里的外观图链接 ----------
   世界书条目正文常常顺手贴一张图（`https://files.catbox.moe/xxxx.webp`），
   方便人看这个单位长什么样。这里把正文里的图片直链挑出来，
   面板只负责显示，判定和清洗都在引擎里做完。 */
const IMG_REL_BASE = 'https://tu.you2c.cyou/file/';
const IMG_URL_RE = /https?:\/\/[^\s"'<>，。；、！？）】」』》]+/gi;
const IMG_URL_SPACE_RE = /https?:\/\/(?:(?!https?:\/\/)[^\r\n\u3000"'<>，。；、）】」』》])+?\.(?:png|jpe?g|gif|webp|bmp|avif|svg)(?:\?[^\s"'<>，。；、！？）】」』》]*)?(?:#[^\s"'<>，。；、！？）】」』》]*)?/gi;
const IMG_REL_RE = /(?:^|[\s"'<>:：，。；、！？【】（）「」『』《》(\[])((?:\/?[^\s"'<>:：，。；、！？【】（）「」『』《》\/]+\/)+(?:(?!https?:\/\/)[^\r\n\u3000"'<>:：，。；、）】」』》])+?\.(?:png|jpe?g|gif|webp|bmp|avif|svg)(?:\?[^\s"'<>，。；、！？）】」』》]*)?(?:#[^\s"'<>，。；、！？）】」』》]*)?)/gi;
const IMG_LEGEND_LINE_RE = /(?:^|\n)\s*图例\s*[：:]\s*([^\r\n]+)/g;
const IMG_LEGEND_SPLIT_RE = /(\.(?:png|jpe?g|gif|webp|bmp|avif|svg)(?:\?[^\s"'<>；;|、，,]*)?(?:#[^\s"'<>；;|、，,]*)?)(?:\s*[；;|、，,]\s*|\s+(?=(?:https?:\/\/|[^\s"'<>；;|、，,\/]+\/)))/gi;
const IMG_MD_RE = /!\[[^\]]*\]\(\s*(?:<([^>\r\n]+)>|([^\r\n()]+(?:\([^)\r\n]*\)[^\r\n()]*)*))\s*\)/g;
const IMG_HTML_RE = /<img\b[^>]*?\bsrc\s*=\s*(?:"([^"\r\n]+)"|'([^'\r\n]+)')/gi;
const IMG_EXT_RE = /\.(?:png|jpe?g|gif|webp|bmp|avif|svg)(?:[?#]|$)/i;
const IMG_HAS_EXT_RE = /\.(?:png|jpe?g|gif|webp|bmp|avif|svg)(?![a-z0-9])/i;
const IMG_HOST_RE = /^https?:\/\/(?:files\.catbox\.moe|catbox\.moe|i\.imgur\.com|imgur\.com|cdn\.discordapp\.com|media\.discordapp\.net|pbs\.twimg\.com|images\.unsplash\.com|i\.ibb\.co|ibb\.co|postimg\.cc|i\.postimg\.cc|g\.imgur\.com|pic\.uiuc\.xyz|img\.pixiv\.net|i\.pixiv\.net|raw\.githubusercontent\.com|cdn\.jsdelivr\.net|files\.slack-edge\.com|pbs\.twimg\.com)\//i;
/* 从句尾剥掉这些：中文标点、英式右括号、超链接常带的多余尾巴。
   写成字符串而不是正则：正则字符类里的 ] 要转义，这种转义在构建链路里容易被吃掉，
   而字符串里 indexOf 判断一目了然。 */
const IMG_TRIM_CHARS = ")]}>.,;:!?，。；：！？、）】」』》";

function trimUrl(u) {
  let s = String(u || '');
  for (let i = 0; i < 8 && s; i++) {
    const last = s.slice(-1);
    if (IMG_TRIM_CHARS.indexOf(last) < 0) break;
    // 右括号只有「多出来的」才剥：「.../a_(b).png」里的 ) 是文件名的一部分
    if (last === ')' && (s.split('(').length - 1) >= (s.split(')').length - 1)) break;
    s = s.slice(0, -1);
  }
  return s;
}

/** 规范化图片链接：支持完整 URL 与相对路径（<IP名>/<图片名>.webp 自动补全图床前缀）；tu.you2c.cyou 图床空格与英文括号规范为下划线，其余外链编码为 %20 */
function normalizeImgUrl(raw) {
  let s = String(raw || '').trim();
  if (!s) return '';
  s = s.replace(/\s+(?:"[^"]*"|'[^']*')\s*$/, '');
  s = trimUrl(s.trim());
  if (!s) return '';
  if (!/^https?:\/\//i.test(s)) {
    if (/^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(s)) return '';
    s = s.replace(/^["'「『【\[(]+/, '').replace(/["'」』】\])]+$/, '').trim();
    s = s.replace(/^\.\/+/, '').replace(/^\/+/, '').replace(/^file\//i, '');
    if (!s || s.indexOf('/') < 0 || !IMG_EXT_RE.test(s)) return '';
    s = IMG_REL_BASE + s;
  }
  if (s.toLowerCase().indexOf(IMG_REL_BASE.toLowerCase()) === 0) {
    const rest = s.slice(IMG_REL_BASE.length);
    const qIdx = rest.search(/[?#]/);
    const pathPart = qIdx >= 0 ? rest.slice(0, qIdx) : rest;
    const tailPart = qIdx >= 0 ? rest.slice(qIdx) : '';
    if (/[ \t'()]/.test(pathPart)) {
      const fixedPath = pathPart.replace(/[ \t']+/g, '_').replace(/[()]/g, '_');
      s = s.slice(0, IMG_REL_BASE.length) + fixedPath + tailPart;
    }
  } else if (/[ \t]/.test(s)) {
    s = s.replace(/ /g, '%20').replace(/\t/g, '%09');
  }
  return s;
}

/** 这条链接是不是「一张图」。扩展名、图床域名、查询串里带 image 参数都算 */
function looksImageUrl(u) {
  if (!/^https?:\/\//i.test(u)) return false;
  if (IMG_EXT_RE.test(u)) return true;
  if (IMG_HOST_RE.test(u)) return true;
  return /[?&](?:format|fm|type)=image/i.test(u);
}

function pushImg(out, seen, raw, force) {
  const u = normalizeImgUrl(raw);
  if (!u || u.length > 800) return;
  // Markdown 的 ![](url) 或 <img src> 已经明说是图了，域名再冷门也认
  if (!force && !looksImageUrl(u)) return;
  // 去掉 #片段：同一张图带不同锚点不该算两张
  const key = u.replace(/#.*$/, '');
  if (seen[key]) return;
  seen[key] = 1;
  out.push(u);
}

function maskRange(str, start, len) {
  return str.slice(0, start) + ' '.repeat(len) + str.slice(start + len);
}

/** 正文里所有看起来是图的链接（支持完整 URL、相对路径 <IP>/<文件>.ext 及含空格路径），去重、保序 */
function extractImages(text) {
  const s = String(text || '');
  const hasHttp = s.indexOf('http') >= 0 || s.indexOf('HTTP') >= 0;
  const hasMd = s.indexOf('![') >= 0;
  const hasHtml = s.indexOf('<img') >= 0 || s.indexOf('<IMG') >= 0;
  const hasRel = s.indexOf('/') >= 0 && IMG_HAS_EXT_RE.test(s);
  const hasLegend = s.indexOf('图例') >= 0;
  if (!hasHttp && !hasMd && !hasHtml && !hasRel && !hasLegend) return [];
  const hits = [];
  let rest = s;
  let m;
  // 1) Markdown 图片语法 ![](url)：支持含空格、括号及相对路径
  if (hasMd) {
    IMG_MD_RE.lastIndex = 0;
    while ((m = IMG_MD_RE.exec(s))) {
      hits.push({ idx: m.index, url: m[1] || m[2], force: true });
      rest = maskRange(rest, m.index, m[0].length);
    }
  }
  // 2) HTML <img src="...">：引号内天然支持空格与相对路径
  if (hasHtml) {
    IMG_HTML_RE.lastIndex = 0;
    while ((m = IMG_HTML_RE.exec(rest))) {
      hits.push({ idx: m.index, url: m[1] || m[2], force: true });
      rest = maskRange(rest, m.index, m[0].length);
    }
  }
  // 2.5) 显式「图例：路径」整行提取：兼容文件名含空格、！、？、，、。等全角标点，
  //      并在图片扩展名后遇到 ；/; / | / 、 / ， / , 或新路径前空白时拆分为多张图
  if (hasLegend) {
    IMG_LEGEND_LINE_RE.lastIndex = 0;
    while ((m = IMG_LEGEND_LINE_RE.exec(rest))) {
      let raw = String(m[1] || '').trim();
      raw = raw.replace(/^\[图例\s*[：:]\s*/i, '').replace(/\]$/, '').trim();
      if (!raw || /^(?:无|暂无|none|null|—|-)$/i.test(raw)) continue;
      const parts = raw.replace(IMG_LEGEND_SPLIT_RE, '$1\n').split('\n');
      const off = m.index + m[0].indexOf(m[1]);
      let anyHit = false;
      for (let pi = 0; pi < parts.length; pi += 1) {
        const seg = String(parts[pi] || '').trim().replace(/^\[图例\s*[：:]\s*/i, '').replace(/\]$/, '').trim();
        if (seg && normalizeImgUrl(seg)) {
          hits.push({ idx: off + pi * 0.001, url: seg, force: false });
          anyHit = true;
        }
      }
      if (anyHit) {
        rest = maskRange(rest, off, m[1].length);
      }
    }
  }
  // 3) 带图片扩展名的完整裸链接：允许路径/文件名中含空格（如 Marie Rose 01.png）
  if (hasHttp) {
    IMG_URL_SPACE_RE.lastIndex = 0;
    while ((m = IMG_URL_SPACE_RE.exec(rest))) {
      hits.push({ idx: m.index, url: m[0], force: false });
      rest = maskRange(rest, m.index, m[0].length);
    }
    // 4) 无扩展名的常见图床链接
    IMG_URL_RE.lastIndex = 0;
    while ((m = IMG_URL_RE.exec(rest))) {
      hits.push({ idx: m.index, url: m[0], force: false });
      rest = maskRange(rest, m.index, m[0].length);
    }
  }
  // 5) 省略图床前缀的相对图例路径（如 死或生/穗香-默认.webp）
  if (hasRel) {
    IMG_REL_RE.lastIndex = 0;
    while ((m = IMG_REL_RE.exec(rest))) {
      const rel = m[1];
      const off = m.index + m[0].indexOf(rel);
      hits.push({ idx: off, url: rel, force: false });
      rest = maskRange(rest, off, rel.length);
    }
  }
  hits.sort(function (a, b) { return a.idx - b.idx; });
  const out = [];
  const seen = Object.create(null);
  for (let i = 0; i < hits.length; i += 1) {
    pushImg(out, seen, hits[i].url, hits[i].force);
  }
  return out;
}

/* ---------- 通用数值、深拷贝、变量读取缓存与世界书同步工具 ---------- */

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function deepClone(v) {
  if (v == null || typeof v !== 'object') return v;
  try {
    if (typeof structuredClone === 'function') return structuredClone(v);
  } catch (e) {}
  try { return JSON.parse(JSON.stringify(v)); } catch (e) { return null; }
}

/* ---------- 宿主变量包短周期读缓存 + 事务批量写 ---------- */
const _VAR_BAG_CACHE = { chat: null, script: null };
const _VAR_BAG_AT = { chat: 0, script: 0 };
const _VAR_BATCH_DEPTH = { chat: 0, script: 0 };
const _VAR_BATCH_DIRTY = { chat: false, script: false };
const VAR_BAG_TTL_MS = 250;

function invalidateVarCache(type) {
  if (type) {
    _VAR_BAG_CACHE[type] = null;
    _VAR_BAG_AT[type] = 0;
  } else {
    _VAR_BAG_CACHE.chat = null;
    _VAR_BAG_CACHE.script = null;
    _VAR_BAG_AT.chat = 0;
    _VAR_BAG_AT.script = 0;
  }
}

function _readVarBag(type) {
  const now = Date.now();
  if (_VAR_BAG_CACHE[type] && (_VAR_BATCH_DEPTH[type] > 0 || (now - _VAR_BAG_AT[type]) < VAR_BAG_TTL_MS)) {
    return _VAR_BAG_CACHE[type];
  }
  const bag = getVariables({ type }) || {};
  _VAR_BAG_CACHE[type] = bag;
  _VAR_BAG_AT[type] = now;
  return bag;
}

/** 读取单个聊天/脚本变量（与 core/ledger.js 中的 setVar 成对） */
function getVar(type, key, fallback) {
  try {
    const bag = _readVarBag(type);
    if (bag && bag[key] !== undefined) return bag[key];
  } catch (e) {
    swallow('invariant', '读写聊天变量', e);
  }
  return arguments.length >= 3 ? fallback : null;
}

/** 批量写变量：将事务内多次 setVar 合并为 1 次 replaceVariables */
function batchVars(type, fn) {
  _VAR_BATCH_DEPTH[type] = (_VAR_BATCH_DEPTH[type] || 0) + 1;
  try {
    return fn();
  } finally {
    _VAR_BATCH_DEPTH[type] -= 1;
    if (_VAR_BATCH_DEPTH[type] === 0 && _VAR_BATCH_DIRTY[type]) {
      _VAR_BATCH_DIRTY[type] = false;
      const bag = _VAR_BAG_CACHE[type];
      if (bag && typeof replaceVariables === 'function') {
        try {
          replaceVariables(bag, { type });
          _VAR_BAG_AT[type] = Date.now();
        } catch (e) {
          invalidateVarCache(type);
          swallow('invariant', '批量写入聊天变量', e);
        }
      }
    }
  }
}

// 切聊天时立刻清空 chat 变量缓存，避免跨聊天脏读
try {
  if (typeof eventOn === 'function' && typeof tavern_events !== 'undefined' && tavern_events.CHAT_CHANGED) {
    eventOn(tavern_events.CHAT_CHANGED, () => invalidateVarCache('chat'));
  }
} catch (e) {}

/** 宽松 JSON 解析：先原样解析，失败再修尾逗号和中文引号 */
function parseJsonBody(body, errMsg) {
  try {
    return JSON.parse(body);
  } catch (e) {
    const fixed = String(body || '')
      .replace(/[，,]\s*([}\]])/g, '$1')
      .replace(/[‘’]/g, "'")
      .replace(/[“”]/g, '"');
    try { return JSON.parse(fixed); } catch (e2) {
      throw new Error(typeof errMsg === 'function' ? errMsg(body) : (errMsg || ('JSON 解析失败：' + String(body || '').slice(0, 120))));
    }
  }
}

/** 规范化 { people, act, at } 角色列表结构（crest / mingqi 共用） */
function applyPeopleState(target, raw, maxPeople, maxName, mapRow) {
  const rows = Array.isArray(raw.people) ? raw.people.slice(0, maxPeople) : [];
  const kept = [];
  const used = {};
  rows.forEach(function (row) {
    if (!row || typeof row !== 'object') return;
    let id = clean(row.id);
    if (!id || used[id]) {
      let n = 1;
      while (used['p' + n]) n += 1;
      id = 'p' + n;
    }
    used[id] = 1;
    const base = {
      id: id,
      name: String(row.name == null ? '' : row.name).replace(/\s+/g, ' ').trim().slice(0, maxName),
    };
    kept.push(mapRow ? mapRow(base, row) : base);
  });
  if (kept.length) target.people = kept;
  const act = Math.floor(Number(raw.act));
  target.act = (act >= 0 && act < target.people.length) ? act : 0;
  target.at = Number(raw.at) || 0;
  return target;
}

/** 按世界书列表构建去重 ID 索引（augment / pillar 共用） */
function wbBuildIndex(perBook, prefix, parseItem, onItem) {
  const items = [];
  const books = [];
  const map = {};
  const seen = {};
  const many = (perBook || []).length > 1;
  (perBook || []).forEach(function (row, bi) {
    const book = clean(row && row.book);
    if (book && books.indexOf(book) < 0) books.push(book);
    ((row && row.list) || []).forEach(function (e, ei) {
      const it = parseItem(e, book, bi, ei);
      if (!it) return;
      let id = prefix + (it.uid == null ? ('x' + bi + '_' + items.length) : it.uid) + (many ? ('b' + (bi + 1)) : '');
      while (seen[id]) id += '_';
      seen[id] = 1;
      it.id = id;
      items.push(it);
      map[id] = it;
      if (onItem) onItem(it, bi, ei);
    });
  });
  return { books: books, items: items, map: map };
}

/** 构造一条默认启用的世界书蓝灯条目 */
function wbConstantEntry(uid, name, content, order, extra) {
  return {
    uid: uid,
    name: name,
    enabled: true,
    strategy: { type: 'constant', keys: [], keys_secondary: { logic: 'and_any', keys: [] }, scan_depth: 'same_as_global' },
    position: { type: 'before_character_definition', role: 'system', depth: 4, order: order },
    content: content,
    probability: 100,
    recursion: { prevent_incoming: false, prevent_outgoing: false, delay_until: null },
    effect: { sticky: null, cooldown: null, delay: null },
    extra: extra || {},
  };
}

function _wbEntryEq(a, b) {
  if (a === b) return true;
  if (!a || !b) return false;
  if (a.uid !== b.uid || a.name !== b.name || !!a.enabled !== !!b.enabled) return false;
  if (String(a.content || '') !== String(b.content || '')) return false;
  const stA = (a.strategy && a.strategy.type) || '';
  const stB = (b.strategy && b.strategy.type) || '';
  if (stA !== stB) return false;
  const ordA = a.position ? a.position.order : undefined;
  const ordB = b.position ? b.position.order : undefined;
  if (ordA !== ordB) return false;
  const exA = a.extra, exB = b.extra;
  if (exA !== exB) {
    try { if (JSON.stringify(exA || {}) !== JSON.stringify(exB || {})) return false; } catch (e) { return false; }
  }
  return true;
}

function _wbListSame(orig, next) {
  if (!Array.isArray(orig) || !Array.isArray(next) || orig.length !== next.length) return false;
  for (let i = 0; i < orig.length; i += 1) {
    if (!_wbEntryEq(orig[i], next[i])) return false;
  }
  return true;
}

/** 批量同步多本世界书中的蓝灯条目并汇总结果（gaia-sync / custom-unit 共用）。无变更时直接跳过写回。 */
async function wbSyncConstantBooks(books, mutateList) {
  const results = [];
  for (let i = 0; i < books.length; i += 1) {
    const book = books[i];
    try {
      let onCount = 0;
      let skipped = false;
      if (typeof getWorldbook === 'function') {
        try {
          const orig = await getWorldbook(book);
          if (Array.isArray(orig)) {
            const arr = orig.slice();
            let maxUid = 0;
            for (let j = 0; j < arr.length; j += 1) {
              const u = Number(arr[j] && arr[j].uid);
              if (isFinite(u) && u > maxUid) maxUid = u;
            }
            const ctx = {
              nextUid: function () { maxUid += 1; return maxUid; },
              bumpOn: function () { onCount += 1; },
            };
            const next = mutateList(arr, ctx, book);
            if (_wbListSame(orig, next)) {
              skipped = true;
            }
          }
        } catch (e) { skipped = false; }
      }
      if (!skipped) {
        onCount = 0;
        await updateWorldbookWith(book, function (list) {
          const arr = (list || []).slice();
          let maxUid = 0;
          for (let j = 0; j < arr.length; j += 1) {
            const u = Number(arr[j] && arr[j].uid);
            if (isFinite(u) && u > maxUid) maxUid = u;
          }
          const ctx = {
            nextUid: function () { maxUid += 1; return maxUid; },
            bumpOn: function () { onCount += 1; },
          };
          return mutateList(arr, ctx, book);
        }, { render: 'debounced' });
      }
      results.push({ book: book, ok: true, on: onCount, skipped: skipped });
    } catch (e) {
      results.push({ book: book, ok: false, error: String((e && e.message) || e) });
    }
  }
  const bad = results.filter(function (r) { return !r.ok; });
  return {
    ok: !bad.length,
    books: results,
    on: results.reduce(function (a, r) { return a + (r.on || 0); }, 0),
    msg: bad.map(function (r) { return '「' + r.book + '」：' + r.error; }).join('；'),
  };
}
