/* ====================== 世界书发现与索引 ====================== */
/* 酒馆里同一本书有三套名字在流通：
   - getWorldbookNames() / getGlobalWorldbookNames() 给的是显示名
   - getLorebooks() 给的可能是带 .json 的文件名
   - getWorldbook() 与 getLorebookEntries() 对名字的宽容度还不一样
   所以这里把两个 API、两套名字全试一遍，再把条目统一成 { name, content, enabled, keys }。 */
function normName(s) {
  return clean(s).replace(/\.json$/i, '').replace(/\s+/g, '')
    .replace(/[\uFF01-\uFF5E]/g, ch => String.fromCharCode(ch.charCodeAt(0) - 0xFEE0))
    .toLowerCase();
}

function normEntry(e, bookName) {
  if (!e || typeof e !== 'object') return null;
  const rawName = e.name != null ? e.name : (e.comment != null ? e.comment : '');
  const keys = (e.strategy && Array.isArray(e.strategy.keys)) ? e.strategy.keys
    : (Array.isArray(e.keys) ? e.keys : []);
  return {
    uid: e.uid,
    book: clean(bookName),
    name: clean(rawName),
    content: e.content == null ? '' : String(e.content),
    enabled: e.enabled !== false && e.disable !== true,
    keys: keys,
    strategy: { keys: keys },
    _raw: e,
  };
}

let _REG_NAMES_CACHE = null;
let _REG_NAMES_AT = 0;
const REG_NAMES_TTL_MS = 1500;

function registeredNames(force) {
  const now = Date.now();
  if (!force && _REG_NAMES_CACHE && (now - _REG_NAMES_AT) < REG_NAMES_TTL_MS) {
    return _REG_NAMES_CACHE;
  }
  const safe = fn => { try { const v = fn(); return Array.isArray(v) ? v : []; } catch (e) { return []; } };
  const all = safe(() => getWorldbookNames())
    .concat(safe(() => getLorebooks()))
    .concat(safe(() => getGlobalWorldbookNames()));
  const out = [];
  const seen = new Set();
  all.forEach(x => {
    const v = clean(x);
    if (v && !seen.has(v)) { seen.add(v); out.push(v); }
  });
  _REG_NAMES_CACHE = out;
  _REG_NAMES_AT = now;
  return out;
}

/** 把用户给的名字解析成世界书条目；失败时返回可读原因，不抛。优先直读原名，避免多余注册表遍历。 */
async function readBook(name, regHint) {
  const want = clean(name);
  if (!want) return { ok: false, error: '世界书名字是空的' };
  const errors = [];
  try {
    const a = await getWorldbook(want);
    if (Array.isArray(a) && a.length) {
      const list = a.map(e => normEntry(e, want)).filter(Boolean);
      if (list.length) return { ok: true, list: list, used: want };
    }
  } catch (e) { errors.push('getWorldbook("' + want + '") → ' + ((e && e.message) || e)); }

  const reg = Array.isArray(regHint) ? regHint : registeredNames();
  const target = normName(want);
  // 候选顺序：原名（试兜底 API）→ 去掉/补上 .json → 归一化后同名的那本
  const cands = [want];
  const push = v => { const s = clean(v); if (s && cands.indexOf(s) < 0) cands.push(s); };
  push(want.replace(/\.json$/i, ''));
  push(want + '.json');
  reg.forEach(r => { if (normName(r) === target) push(r); });

  for (let i = 0; i < cands.length; i += 1) {
    const c = cands[i];
    if (i > 0) {
      try {
        const a = await getWorldbook(c);
        if (Array.isArray(a) && a.length) {
          const list = a.map(e => normEntry(e, c)).filter(Boolean);
          if (list.length) return { ok: true, list: list, used: c };
        }
      } catch (e) { errors.push('getWorldbook("' + c + '") → ' + ((e && e.message) || e)); }
    }
    try {
      if (typeof getLorebookEntries === 'function') {
        const b = await getLorebookEntries(c);
        if (Array.isArray(b) && b.length) {
          const list = b.map(e => normEntry(e, c)).filter(Boolean);
          if (list.length) return { ok: true, list: list, used: c };
        }
      }
    } catch (e) { errors.push('getLorebookEntries("' + c + '") → ' + ((e && e.message) || e)); }
  }
  const tail = errors.length ? '（' + errors.slice(0, 2).join('；') + '）' : '';
  return { ok: false, error: '读不到世界书「' + want + '」，已试过 ' + cands.length + ' 种名字' + tail, tried: cands };
}

async function findRecruitWorldbook() {
  // 候选名字按高命中优先级排序：已存书名 → 含「招募」→ 角色/聊天绑定 → 全局 → 其余全部
  const names = [];
  const seen = new Set();
  const push = n => {
    const v = clean(n);
    if (v && !seen.has(v)) { seen.add(v); names.push(v); }
  };

  const safe = fn => { try { return fn(); } catch (e) { return null; } };
  const reg = registeredNames(true);
  const savedWb = clean(readSettings().worldbook);
  const cb = safe(() => getCharWorldbookNames('current'));
  const chatWb = safe(() => getChatWorldbookName('current'));
  const gw = safe(() => getGlobalWorldbookNames()) || [];

  if (savedWb) push(savedWb);
  for (const n of reg) { if (n.indexOf('招募') >= 0) push(n); }
  if (cb) { push(cb.primary); (cb.additional || []).forEach(push); }
  push(chatWb);
  for (const n of gw) push(n);
  for (const n of reg) push(n);

  let best = null;
  let bestScore = 0;
  const scanned = [];

  async function probeOne(name) {
    try {
      const got = await readBook(name, reg);
      if (!got.ok) return { name: name, ok: false, tag: name + '(读失败)' };
      const list = got.list;
      if (!Array.isArray(list)) return { name: name, ok: false, tag: name + '(空)' };
      let unitHits = 0;
      for (let i = 0; i < list.length; i += 1) if (isUnitEntry(list[i])) unitHits++;
      return { name: name, ok: true, used: got.used || name, list: list, hits: unitHits, tag: name + '(' + unitHits + ')' };
    } catch (e) {
      return { name: name, ok: false, tag: name + '(异常)' + ((e && e.message) || e) };
    }
  }

  // 第一阶段：并发探测高优先候选（已存书 + 所有含「招募」的书）；若含「招募」书已命中单位，直接短路返回
  const priority = [];
  const rest = [];
  for (let i = 0; i < names.length; i += 1) {
    const n = names[i];
    if (n === savedWb || n.indexOf('招募') >= 0) priority.push(n);
    else rest.push(n);
  }

  const processBatch = function (rows) {
    for (let i = 0; i < rows.length; i += 1) {
      const r = rows[i];
      scanned.push(r.tag);
      if (!r.ok || !r.hits) continue;
      const score = (r.name.indexOf('招募') >= 0 ? 1000000 : 0) + r.hits;
      if (score > bestScore) {
        bestScore = score;
        best = { name: r.used, list: r.list, candidates: names.slice(), scanned: scanned.slice() };
      }
    }
  };

  if (priority.length) {
    processBatch(await Promise.all(priority.map(probeOne)));
    // 已有「招募」前缀书命中时，不可能被其余非「招募」书反超（+1000000 权重），直接短路
    if (best && bestScore >= 1000000) return best;
  }

  // 第二阶段：其余世界书按每批 6 本并发探测
  for (let i = 0; i < rest.length; i += 6) {
    const chunk = rest.slice(i, i + 6);
    processBatch(await Promise.all(chunk.map(probeOne)));
  }
  if (best) return best;

  // 全都扑空时，把「扫过哪些世界书、各有多少条」带回去，方便定位问题
  const err = new Error(
    names.length
      ? '在 ' + names.length + ' 本世界书里都没有找到单位条目（扫描：' + scanned.join('、') + '）'
      : '酒馆里没有枚举到任何世界书，请确认招募书世界书已导入'
  );
  err.zbCandidates = names.slice();
  err.zbScanned = scanned.slice();
  throw err;
}
