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

function normEntry(e) {
  if (!e || typeof e !== 'object') return null;
  const rawName = e.name != null ? e.name : (e.comment != null ? e.comment : '');
  const keys = (e.strategy && Array.isArray(e.strategy.keys)) ? e.strategy.keys
    : (Array.isArray(e.keys) ? e.keys : []);
  return {
    uid: e.uid,
    name: clean(rawName),
    content: e.content == null ? '' : String(e.content),
    enabled: e.enabled !== false && e.disable !== true,
    keys: keys,
    strategy: { keys: keys },
    _raw: e,
  };
}

function registeredNames() {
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
  return out;
}

/** 把用户给的名字解析成世界书条目；失败时返回可读原因，不抛。 */
async function readBook(name) {
  const want = clean(name);
  if (!want) return { ok: false, error: '世界书名字是空的' };
  const reg = registeredNames();
  const target = normName(want);
  // 候选顺序：原名 → 去掉/补上 .json → 归一化后同名的那本
  const cands = [want];
  const push = v => { const s = clean(v); if (s && cands.indexOf(s) < 0) cands.push(s); };
  push(want.replace(/\.json$/i, ''));
  push(want + '.json');
  reg.forEach(r => { if (normName(r) === target) push(r); });

  const errors = [];
  for (const c of cands) {
    try {
      const a = await getWorldbook(c);
      if (Array.isArray(a) && a.length) {
        const list = a.map(normEntry).filter(Boolean);
        if (list.length) return { ok: true, list: list, used: c };
      }
    } catch (e) { errors.push('getWorldbook("' + c + '") → ' + ((e && e.message) || e)); }
    try {
      if (typeof getLorebookEntries === 'function') {
        const b = await getLorebookEntries(c);
        if (Array.isArray(b) && b.length) {
          const list = b.map(normEntry).filter(Boolean);
          if (list.length) return { ok: true, list: list, used: c };
        }
      }
    } catch (e) { errors.push('getLorebookEntries("' + c + '") → ' + ((e && e.message) || e)); }
  }
  const tail = errors.length ? '（' + errors.slice(0, 2).join('；') + '）' : '';
  return { ok: false, error: '读不到世界书「' + want + '」，已试过 ' + cands.length + ' 种名字' + tail, tried: cands };
}

async function findRecruitWorldbook() {
  // 候选名字来自三个来源，任何一个能枚举到就行：
  //   1) getWorldbookNames()      —— 酒馆里所有世界书
  //   2) 全局 / 角色 / 聊天绑定   —— 有的版本这几个接口返回范围更宽
  //   3) 用户在终端里手动指定过的名字（上次成功的那个）
  // 因为 getWorldbookNames() 的语义在不同助手版本里有差异，单靠它会漏。
  const names = [];
  const seen = new Set();
  const push = n => {
    const v = clean(n);
    if (v && !seen.has(v)) { seen.add(v); names.push(v); }
  };

  const safe = fn => { try { return fn(); } catch (e) { return null; } };

  for (const n of (safe(() => getWorldbookNames()) || [])) push(n);
  for (const n of (safe(() => getGlobalWorldbookNames()) || [])) push(n);
  // getLorebooks() 有时候能列出 getWorldbookNames() 列不出来的书（两套名字来源）
  for (const n of (safe(() => getLorebooks()) || [])) push(n);
  const cb = safe(() => getCharWorldbookNames('current'));
  if (cb) { push(cb.primary); (cb.additional || []).forEach(push); }
  const gw = safe(() => getGlobalWorldbookNames());
  if (gw) gw.forEach(push);
  push(safe(() => getChatWorldbookName('current')));
  push(clean(readSettings().worldbook));

  let best = null;
  let bestScore = 0;
  const scanned = [];

  for (const name of names) {
    let list;
    let used = name;
    try {
      const got = await readBook(name);
      if (!got.ok) { scanned.push(name + '(读失败)'); continue; }
      list = got.list;
      used = got.used || name;
    } catch (e) {
      scanned.push(name + '(异常)' + ((e && e.message) || e));
      continue;
    }
    if (!Array.isArray(list)) continue;

    let unitHits = 0;
    for (const e of list) if (isUnitEntry(e)) unitHits++;
    scanned.push(name + '(' + unitHits + ')');
    if (!unitHits) continue;

    // 名字里带「招募」的优先，其次看命中条目数
    const score = (name.indexOf('招募') >= 0 ? 1000000 : 0) + unitHits;
    if (score > bestScore) {
      bestScore = score;
      // 记下真正读通的那个名字，后续 getWorldbook/刷新都沿用它
      best = { name: used, list: list, candidates: names.slice(), scanned: scanned.slice() };
    }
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
