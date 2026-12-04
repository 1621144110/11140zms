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
const IMG_URL_RE = /https?:\/\/[^\s"'<>，。；、！？）】」』》]+/gi;
const IMG_EXT_RE = /\.(?:png|jpe?g|gif|webp|bmp|avif|svg)(?:[?#]|$)/i;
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

/** 这条链接是不是「一张图」。扩展名、图床域名、查询串里带 image 参数都算 */
function looksImageUrl(u) {
  if (!/^https?:\/\//i.test(u)) return false;
  if (IMG_EXT_RE.test(u)) return true;
  if (IMG_HOST_RE.test(u)) return true;
  return /[?&](?:format|fm|type)=image/i.test(u);
}

function pushImg(out, seen, raw, force) {
  const u = trimUrl(raw);
  if (!u || u.length > 800) return;
  if (!/^https?:\/\//i.test(u)) return;
  // Markdown 的 ![](url) 已经明说是图了，域名再冷门也认
  if (!force && !looksImageUrl(u)) return;
  // 去掉 #片段：同一张图带不同锚点不该算两张
  const key = u.replace(/#.*$/, '');
  if (seen[key]) return;
  seen[key] = 1;
  out.push(u);
}

/** 正文里所有看起来是图的 http(s) 链接，去重、保序 */
function extractImages(text) {
  const out = [];
  const seen = {};
  const s = String(text || '');
  IMG_URL_RE.lastIndex = 0;
  let m;
  while ((m = IMG_URL_RE.exec(s))) pushImg(out, seen, m[0]);
  // Markdown 图片语法 ![](url)：有些图床地址没有扩展名，靠这里才认得出来
  const md = /!\[[^\]]*\]\(\s*<?([^\s)>]+)>?\s*\)/g;
  while ((m = md.exec(s))) pushImg(out, seen, m[1], true);
  return out;
}

/* ---------- 通用数值、深拷贝、变量读取与世界书同步工具 ---------- */

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function deepClone(v) {
  try { return JSON.parse(JSON.stringify(v)); } catch (e) { return null; }
}

/** 读取单个聊天/脚本变量（与 core/ledger.js 中的 setVar 成对） */
function getVar(type, key, fallback) {
  try {
    const bag = getVariables({ type });
    if (bag && bag[key] !== undefined) return bag[key];
  } catch (e) {
    swallow('invariant', '读写聊天变量', e);
  }
  return arguments.length >= 3 ? fallback : null;
}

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

/** 批量同步多本世界书中的蓝灯条目并汇总结果（gaia-sync / custom-unit 共用） */
async function wbSyncConstantBooks(books, mutateList) {
  const results = [];
  for (let i = 0; i < books.length; i += 1) {
    const book = books[i];
    try {
      let onCount = 0;
      await updateWorldbookWith(book, function (list) {
        const arr = (list || []).slice();
        let maxUid = 0;
        arr.forEach(function (e) {
          const u = Number(e && e.uid);
          if (isFinite(u) && u > maxUid) maxUid = u;
        });
        const ctx = {
          nextUid: function () { maxUid += 1; return maxUid; },
          bumpOn: function () { onCount += 1; },
        };
        return mutateList(arr, ctx, book);
      }, { render: 'debounced' });
      results.push({ book: book, ok: true, on: onCount });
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
