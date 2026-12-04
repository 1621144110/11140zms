/* ====================== 个人定制共用世界书读取口 ======================
   个人定制下的多个世界书驱动子模块（义体 / 天柱 / 性奴淫纹 / 名器）共用同一套
   全局世界书选择与读取通道：
   - 书目名单存全局设置 S.customBooks（同步镜像至 S.mingqiBooks 以兼容旧存档）；
   - 仅列出「已挂全局」的世界书（Engine.sources().global），不混入角色卡/聊天绑定书；
   - 每次载入对勾选世界书仅读取一次，再按各自识别规则交由义体 / 天柱 / 淫纹 / 名器解析；
   - 写回开关沿用同一垫片 customWbWriter（updateWorldbookWith / setLorebookEntries），
     各子模块只改动属于自身 uid 的条目，绝不碰同书内的其他模块或规则条目。 */

let CUSTOM_WB_BUSY = null;

function customWbCleanBooks(raw) {
  const out = [];
  const seen = {};
  (Array.isArray(raw) ? raw : (raw ? [raw] : [])).forEach(function (n) {
    const s = clean(n);
    if (s && !seen[s]) { seen[s] = 1; out.push(s); }
  });
  return out;
}

/* 读取全局设置里已保存的个人定制共用世界书列表（兼容旧版的 mingqiBooks）。 */
function customWbBookNames() {
  try {
    const S = readSettings();
    const list = (Array.isArray(S.customBooks) && S.customBooks.length)
      ? S.customBooks
      : (Array.isArray(S.mingqiBooks) ? S.mingqiBooks : []);
    return customWbCleanBooks(list);
  } catch (e) { return []; }
}

function customWbSaveBooks(names) {
  const list = customWbCleanBooks(names);
  try {
    const S = readSettings();
    S.customBooks = list.slice();
    S.mingqiBooks = list.slice();
    writeSettings(S);
  } catch (e) { swallow('invariant', '读写聊天变量', e); }
  return list;
}

/* 共用读取口候选书：仅收「已挂全局」的世界书，并把名字含个人定制关键词的排到前面，
   其余全局世界书也可勾选用以扩展自建义体/淫纹/名器库；绝不放开角色卡或单聊书。 */
const CUSTOM_WB_SIG_RE = /个人定制|定制|义体|天柱|名器|淫纹/;
const CUSTOM_WB_AUTO_RE = /个人定制/;

function customWbCands() {
  let src = null;
  try { src = Engine.sources(); } catch (e) { src = null; }
  const glob = (src && src.global ? src.global : []).slice();
  const out = [];
  const seen = {};
  glob.forEach(function (n) {
    const s = clean(n);
    if (!s || seen[s]) return;
    seen[s] = 1;
    out.push({ name: s, global: true, match: CUSTOM_WB_SIG_RE.test(s), auto: CUSTOM_WB_AUTO_RE.test(s) });
  });
  out.sort(function (a, b) {
    if (a.match !== b.match) return a.match ? -1 : 1;
    return 0;
  });
  return out;
}

function customWbAutoPick() {
  return customWbCands().filter(function (c) { return c.auto; }).map(function (c) { return c.name; });
}

/* 解析当前应挂载的个人定制共用世界书：保留仍在全局中的已选书，并自动补入所有带「个人定制」的全局世界书。 */
function customWbResolveNames() {
  let src = null;
  try { src = Engine.sources(); } catch (e) { src = null; }
  const glob = (src && src.global ? src.global : []).map(clean).filter(Boolean);
  const globSet = {};
  glob.forEach(function (n) { globSet[n] = 1; });

  const saved = customWbBookNames();
  const auto = customWbAutoPick();
  const out = [];
  const seen = {};
  saved.forEach(function (n) {
    if (glob.length && !globSet[n]) return;
    if (!seen[n]) { seen[n] = 1; out.push(n); }
  });
  auto.forEach(function (n) {
    if (!seen[n]) { seen[n] = 1; out.push(n); }
  });
  return { names: out, auto: auto, saved: saved, glob: glob };
}

function customWbNeedsRefresh(loadedBooks) {
  try {
    const auto = customWbAutoPick();
    if (!auto.length) return false;
    const have = {};
    (loadedBooks || []).forEach(function (n) { have[clean(n)] = 1; });
    return auto.some(function (n) { return !have[n]; });
  } catch (e) { return false; }
}

/* 写世界书条目的统一垫片：新版 updateWorldbookWith（嵌套 strategy），旧版 setLorebookEntries（平铺 type）。
   写入前先比对现值，全部目标条目已处于期望状态时直接跳过写回（0 次 HTTP POST）。 */
function customWbWriter() {
  if (typeof updateWorldbookWith === 'function') {
    return async function (book, mine, want, setOn) {
      if (typeof getWorldbook === 'function') {
        try {
          const cur = await getWorldbook(book);
          if (Array.isArray(cur)) {
            let changed = false;
            let on = 0;
            for (let i = 0; i < cur.length; i += 1) {
              const e = cur[i];
              if (!e || !mine[e.uid]) continue;
              const live = !!want[e.uid];
              if (live) on += 1;
              if (!!e.enabled !== live || !(e.strategy && e.strategy.type === 'constant')) {
                changed = true;
                break;
              }
            }
            if (!changed) {
              setOn(on);
              return;
            }
          }
        } catch (e) { /* 读取失败时退回常规 updateWorldbookWith */ }
      }
      let on = 0;
      await updateWorldbookWith(book, function (list) {
        on = 0;
        return (list || []).map(function (e) {
          if (!mine[e.uid]) return e;
          const live = !!want[e.uid];
          if (live) on += 1;
          if (!!e.enabled === live && e.strategy && e.strategy.type === 'constant') return e;
          return Object.assign({}, e, {
            enabled: live,
            strategy: Object.assign({}, e.strategy, { type: 'constant' }),
          });
        });
      }, { render: 'debounced' });
      setOn(on);
    };
  }
  if (typeof setLorebookEntries === 'function') {
    return async function (book, mine, want, setOn) {
      const patch = Object.keys(mine).map(function (u) {
        return { uid: Number(u), enabled: !!want[u], type: 'constant' };
      });
      await setLorebookEntries(book, patch);
      let on = 0;
      Object.keys(want || {}).forEach(function (u) { if (mine[u]) on += 1; });
      setOn(on);
    };
  }
  return null;
}

/* 同书多模块合并写回队列：义体 / 天柱 / 淫纹 / 名器共用同一本「个人定制」世界书，
   切聊天时四个域同时触发同步，合并为 1 次读 + 差量判断 + 至多 1 次写回。 */
const _CWB_COALESCE = {};
function _cwbCoalesceWrite(writer, book, mine, want) {
  let slot = _CWB_COALESCE[book];
  if (!slot) {
    slot = { mine: Object.create(null), want: Object.create(null), waiters: [], timer: 0 };
    _CWB_COALESCE[book] = slot;
  }
  const keys = Object.keys(mine);
  for (let i = 0; i < keys.length; i += 1) {
    const u = keys[i];
    slot.mine[u] = 1;
    if (want[u]) slot.want[u] = 1;
    else delete slot.want[u];
  }
  return new Promise(function (resolve, reject) {
    slot.waiters.push({ mine: mine, want: want, resolve: resolve, reject: reject });
    if (slot.timer) return;
    slot.timer = setTimeout(async function () {
      const batch = _CWB_COALESCE[book];
      delete _CWB_COALESCE[book];
      if (!batch) return;
      try {
        await writer(book, batch.mine, batch.want, function () {});
        for (let i = 0; i < batch.waiters.length; i += 1) {
          const w = batch.waiters[i];
          let on = 0;
          const wk = Object.keys(w.mine);
          for (let j = 0; j < wk.length; j += 1) { if (w.want[wk[j]]) on += 1; }
          w.resolve(on);
        }
      } catch (err) {
        for (let i = 0; i < batch.waiters.length; i += 1) batch.waiters[i].reject(err);
      }
    }, 12);
  });
}

/* 同步一个模块的条目开关到世界书。各域提供 ownByBook / wantedMap / autoSettingKey。 */
async function customWbSyncDomain(opts, readAuto, getByBook, getWanted, domainLabel) {
  const o = opts || {};
  const auto = !!readAuto();
  if (!auto && !o.force) return { ok: false, skip: true, msg: '「自动同步对应世界书条目」未启用' };
  const by = getByBook();
  const books = Object.keys(by);
  if (!books.length) return { ok: false, msg: '尚未载入「' + domainLabel + '」条目，世界书无从同步' };
  const writer = customWbWriter();
  if (!writer) return { ok: false, msg: '当前酒馆助手版本不支持写世界书（updateWorldbookWith / setLorebookEntries 均不可用）' };
  const want = o.allOff ? {} : getWanted(o.picks);
  const out = [];
  for (let i = 0; i < books.length; i += 1) {
    const book = books[i];
    const mine = by[book];
    const w = want[book] || {};
    let on = 0;
    try {
      if (o.force) {
        await writer(book, mine, w, function (n) { on = n; });
      } else {
        on = await _cwbCoalesceWrite(writer, book, mine, w);
      }
      out.push({ book: book, total: Object.keys(mine).length, on: on });
    } catch (e) {
      out.push({ book: book, total: Object.keys(mine).length, on: 0, error: String((e && e.message) || e) });
    }
  }
  const bad = out.filter(function (x) { return x.error; });
  return {
    ok: !bad.length,
    books: out,
    on: out.reduce(function (a, x) { return a + (x.on || 0); }, 0),
    msg: bad.map(function (x) { return '「' + x.book + '」：' + x.error; }).join('；'),
  };
}

function customWbSyncSoonAll() {
  try { if (typeof augSyncSoon === 'function') augSyncSoon({}); } catch (e) { swallow('noisy', '同步义体开关', e); }
  try { if (typeof pillarSyncSoon === 'function') pillarSyncSoon({}); } catch (e) { swallow('noisy', '同步天柱开关', e); }
  try { if (typeof crestSyncSoon === 'function') crestSyncSoon({}); } catch (e) { swallow('noisy', '同步淫纹开关', e); }
  try { if (typeof mingqiSyncSoon === 'function') mingqiSyncSoon({}); } catch (e) { swallow('noisy', '同步名器开关', e); }
  try { if (typeof unitSyncSoon === 'function') unitSyncSoon({}); } catch (e) { swallow('noisy', '同步自定义单位开关', e); }
}

/* 一次读入勾选的全局世界书，同时分发给 义体 / 天柱 / 性奴淫纹 / 名器 解析并建库。
   opts.syncScope：'all'（默认，共用入口载入时四者各自对齐）、'aug'、'pillar'、'crest'、'mingqi' */
async function customWbLoad(names, opts) {
  const o = opts || {};
  let want = customWbCleanBooks(names);
  if (!want.length) want = customWbBookNames();
  if (!want.length) {
    return { ok: false, need: true, msg: '请先在「个人定制世界书」读取口勾选并载入全局世界书' };
  }
  const perBook = [];
  const errs = [];
  const loaded = await Promise.all(want.map(function (name) {
    return readBook(name).catch(function (e) {
      return { ok: false, error: String((e && e.message) || e) };
    });
  }));
  for (let i = 0; i < want.length; i += 1) {
    const r = loaded[i];
    if (!r || !r.ok) { errs.push('「' + want[i] + '」：' + ((r && r.error) || '读取失败')); continue; }
    perBook.push({ book: r.used || want[i], list: r.list || [] });
  }
  if (!perBook.length) return { ok: false, msg: errs.join('；') || '所选世界书均未能读取' };

  const scope = o.syncScope || 'all';
  let augInfo = { loaded: false, books: [], total: 0 };
  let pilInfo = { loaded: false, books: [], total: 0, cats: {} };
  let crInfo = { loaded: false, books: [], total: 0, sets: 0 };
  let mqInfo = { loaded: false, books: [], total: 0, cats: [] };
  let unInfo = { loaded: false, books: [], total: 0 };

  if (typeof augIngest === 'function') augInfo = augIngest(perBook, scope === 'all' || scope === 'aug');
  if (typeof pillarIngest === 'function') pilInfo = pillarIngest(perBook, scope === 'all' || scope === 'pillar');
  if (typeof crestIngest === 'function') crInfo = crestIngest(perBook, scope === 'all' || scope === 'crest');
  if (typeof mingqiIngest === 'function') mqInfo = mingqiIngest(perBook, scope === 'all' || scope === 'mingqi');
  if (typeof unitIngest === 'function') unInfo = unitIngest(perBook);

  const total = (augInfo.total || 0) + (pilInfo.total || 0) + (crInfo.total || 0) + (mqInfo.total || 0) + (unInfo.total || 0);
  if (scope === 'mingqi' && !(mqInfo.total || 0) && !total) {
    return {
      ok: false,
      msg: '所选世界书中未识别到名器条目：类别认 comment 的「类别-名字」或「类别名器·名字」，也认正文的「分类：」行',
    };
  }
  if (scope === 'crest' && !(crInfo.total || 0) && !total) {
    return {
      ok: false,
      msg: '所选世界书中未识别到淫纹条目：comment 认「部位淫纹-名字」或「淫纹套装X·套名-部位-名字」，正文认 <crest_setting>',
    };
  }
  if (scope === 'aug' && !(augInfo.total || 0) && !total) {
    return {
      ok: false,
      msg: '所选世界书中未识别到义体条目：格式请参照 docs/义体模板.txt（含 comment「义体-槽位-名字」或 <aug_setting>）',
    };
  }
  if (scope === 'pillar' && !(pilInfo.total || 0) && !total) {
    return {
      ok: false,
      msg: '所选世界书中未识别到天柱条目：格式请参照 docs/天柱模板.txt（含 comment「龙阳天柱·分类：名称」或「当前「龙阳天柱」…」正文）',
    };
  }
  if (!total) {
    if (o.autoMount) {
      const books = perBook.map(function (r) { return clean(r.book); }).filter(Boolean);
      if (!o.noSave) customWbSaveBooks(books);
      return {
        ok: true,
        empty: true,
        books: books,
        total: 0,
        aug: augInfo,
        pillar: pilInfo,
        crest: crInfo,
        mingqi: mqInfo,
        unit: unInfo,
        tips: errs,
      };
    }
    return {
      ok: false,
      msg: '所选世界书中未识别出义体、天柱、淫纹或名器条目；请核对条目命名与正文格式',
    };
  }

  const books = perBook.map(function (r) { return clean(r.book); }).filter(Boolean);
  if (!o.noSave) customWbSaveBooks(books);

  return {
    ok: true,
    books: books,
    total: total,
    aug: augInfo,
    pillar: pilInfo,
    crest: crInfo,
    mingqi: mqInfo,
    unit: unInfo,
    tips: errs,
  };
}

async function customWbEnsure(opts) {
  const o = opts || {};
  const force = !!o.force;
  const resolved = customWbResolveNames();
  const names = resolved.names;
  const augLoaded = typeof augDbInfo === 'function' ? augDbInfo() : { loaded: false, books: [] };
  const pilLoaded = typeof pillarDbInfo === 'function' ? pillarDbInfo() : { loaded: false, books: [] };
  const crLoaded = typeof crestDbInfo === 'function' ? crestDbInfo() : { loaded: false, books: [] };
  const mqLoaded = typeof mingqiDbInfo === 'function' ? mingqiDbInfo() : { loaded: false, books: [] };
  const cachedBooks = augLoaded.loaded ? augLoaded.books
    : (pilLoaded.loaded ? pilLoaded.books
      : (mqLoaded.loaded ? mqLoaded.books : (crLoaded.loaded ? crLoaded.books : [])));
  const sameBooks = names.length > 0 && cachedBooks.length === names.length
    && names.every(function (n, i) { return n === cachedBooks[i]; });

  if (!force && (augLoaded.loaded || pilLoaded.loaded || crLoaded.loaded || mqLoaded.loaded) && (!names.length || sameBooks)) {
    if (!o.noSave && names.length && (names.length !== resolved.saved.length || names.some(function (n, i) { return n !== resolved.saved[i]; }))) {
      customWbSaveBooks(names);
    }
    return {
      ok: true,
      cached: true,
      books: cachedBooks,
      total: (augLoaded.total || 0) + (pilLoaded.total || 0) + (crLoaded.total || 0) + (mqLoaded.total || 0),
      aug: augLoaded,
      pillar: pilLoaded,
      crest: crLoaded,
      mingqi: mqLoaded,
    };
  }
  if (CUSTOM_WB_BUSY) return CUSTOM_WB_BUSY;
  if (!names.length) {
    return {
      ok: false,
      need: true,
      msg: '尚未载入个人定制世界书',
      books: [],
      total: 0,
      aug: augLoaded,
      pillar: pilLoaded,
      crest: crLoaded,
      mingqi: mqLoaded,
    };
  }
  CUSTOM_WB_BUSY = customWbLoad(names, {
    syncScope: o.syncScope || 'all',
    noSave: !!o.noSave,
    autoMount: !!o.autoMount || resolved.auto.length > 0,
  });
  let r = null;
  try { r = await CUSTOM_WB_BUSY; } finally { CUSTOM_WB_BUSY = null; }
  return r;
}

async function customWbAutoMount(opts) {
  const o = opts || {};
  const auto = customWbAutoPick();
  const saved = customWbBookNames();
  if (!auto.length && !saved.length) {
    return { ok: false, skipped: true, need: true, books: [], msg: '未检测到含「个人定制」的全局世界书' };
  }
  return customWbEnsure(Object.assign({}, o, {
    syncScope: o.syncScope || 'all',
    autoMount: true,
  }));
}

function customWbState() {
  const aug = typeof augDbInfo === 'function' ? augDbInfo() : { loaded: false, books: [], total: 0 };
  const pil = typeof pillarDbInfo === 'function' ? pillarDbInfo() : { loaded: false, books: [], total: 0, cats: {} };
  const cr = typeof crestDbInfo === 'function' ? crestDbInfo() : { loaded: false, books: [], total: 0, sets: 0 };
  const mq = typeof mingqiDbInfo === 'function' ? mingqiDbInfo() : { loaded: false, books: [], total: 0, cats: [] };
  const books = aug.loaded && aug.books.length ? aug.books
    : (pil.loaded && pil.books.length ? pil.books
      : (mq.loaded && mq.books.length ? mq.books
        : (cr.loaded && cr.books.length ? cr.books : customWbBookNames())));
  return {
    loaded: !!(aug.loaded || pil.loaded || cr.loaded || mq.loaded),
    books: books,
    saved: customWbBookNames(),
    aug: aug,
    pillar: pil,
    crest: cr,
    mingqi: mq,
    total: (aug.total || 0) + (pil.total || 0) + (cr.total || 0) + (mq.total || 0),
  };
}

const customWbApi = {
  state: customWbState,
  books: customWbCands,
  saved: customWbBookNames,
  autoPick: customWbAutoPick,
  autoMount: customWbAutoMount,
  load: function (names) { return customWbLoad(names, { syncScope: 'all' }); },
  ensure: function (opts) { return customWbEnsure(Object.assign({}, opts || {}, { syncScope: 'all' })); },
  syncAll: function () { customWbSyncSoonAll(); return { ok: true, queued: true }; },
};
