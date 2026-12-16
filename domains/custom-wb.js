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
const CUSTOM_WB_SIG_RE = /个人定制|定制|义体|天柱|名器|淫纹|外观|装扮/;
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
  try { if (typeof playSyncSoon === 'function') playSyncSoon({}); } catch (e) { swallow('noisy', '同步玩法开关', e); }
  try { if (typeof outfitSyncSoon === 'function') outfitSyncSoon({}); } catch (e) { swallow('noisy', '同步外观开关', e); }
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
  let plInfo = { loaded: false, books: [], total: 0, catCount: 0, cats: [] };
  let ofInfo = { loaded: false, books: [], total: 0 };

  if (typeof augIngest === 'function') augInfo = augIngest(perBook, scope === 'all' || scope === 'aug');
  if (typeof pillarIngest === 'function') pilInfo = pillarIngest(perBook, scope === 'all' || scope === 'pillar');
  if (typeof crestIngest === 'function') crInfo = crestIngest(perBook, scope === 'all' || scope === 'crest');
  if (typeof mingqiIngest === 'function') mqInfo = mingqiIngest(perBook, scope === 'all' || scope === 'mingqi');
  if (typeof unitIngest === 'function') unInfo = unitIngest(perBook);
  if (typeof playIngest === 'function') plInfo = playIngest(perBook, scope === 'all' || scope === 'play');
  if (typeof outfitIngest === 'function') ofInfo = outfitIngest(perBook, scope === 'all' || scope === 'outfit');

  const total = (augInfo.total || 0) + (pilInfo.total || 0) + (crInfo.total || 0) + (mqInfo.total || 0) + (unInfo.total || 0) + (plInfo.total || 0) + (ofInfo.total || 0);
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
        play: plInfo,
        outfit: ofInfo,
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
    play: plInfo,
    outfit: ofInfo,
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
  const plLoaded = typeof playDbInfo === 'function' ? playDbInfo() : { loaded: false, books: [] };
  const ofLoaded = typeof outfitDbInfo === 'function' ? outfitDbInfo() : { loaded: false, books: [] };
  const cachedBooks = augLoaded.loaded ? augLoaded.books
    : (pilLoaded.loaded ? pilLoaded.books
      : (mqLoaded.loaded ? mqLoaded.books : (crLoaded.loaded ? crLoaded.books : (plLoaded.loaded ? plLoaded.books : (ofLoaded.loaded ? ofLoaded.books : [])))));
  const sameBooks = names.length > 0 && cachedBooks.length === names.length
    && names.every(function (n, i) { return n === cachedBooks[i]; });

  if (!force && (augLoaded.loaded || pilLoaded.loaded || crLoaded.loaded || mqLoaded.loaded || plLoaded.loaded || ofLoaded.loaded) && (!names.length || sameBooks)) {
    if (!o.noSave && names.length && (names.length !== resolved.saved.length || names.some(function (n, i) { return n !== resolved.saved[i]; }))) {
      customWbSaveBooks(names);
    }
    return {
      ok: true,
      cached: true,
      books: cachedBooks,
      total: (augLoaded.total || 0) + (pilLoaded.total || 0) + (crLoaded.total || 0) + (mqLoaded.total || 0) + (plLoaded.total || 0) + (ofLoaded.total || 0),
      aug: augLoaded,
      pillar: pilLoaded,
      crest: crLoaded,
      mingqi: mqLoaded,
      play: plLoaded,
      outfit: ofLoaded,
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
      play: plLoaded,
      outfit: ofLoaded,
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
  const pl = typeof playDbInfo === 'function' ? playDbInfo() : { loaded: false, books: [], total: 0, catCount: 0, cats: [] };
  const ofi = typeof outfitDbInfo === 'function' ? outfitDbInfo() : { loaded: false, books: [], total: 0 };
  const books = aug.loaded && aug.books.length ? aug.books
    : (pil.loaded && pil.books.length ? pil.books
      : (mq.loaded && mq.books.length ? mq.books
        : (cr.loaded && cr.books.length ? cr.books : (pl.loaded && pl.books.length ? pl.books : (ofi.loaded && ofi.books.length ? ofi.books : customWbBookNames())))));
  return {
    loaded: !!(aug.loaded || pil.loaded || cr.loaded || mq.loaded || pl.loaded || ofi.loaded),
    books: books,
    saved: customWbBookNames(),
    aug: aug,
    pillar: pil,
    crest: cr,
    mingqi: mq,
    play: pl,
    outfit: ofi,
    total: (aug.total || 0) + (pil.total || 0) + (cr.total || 0) + (mq.total || 0) + (pl.total || 0) + (ofi.total || 0),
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

/* ====================== 玩法（个人定制共用世界书驱动） ======================
   从个人定制共用世界书中读取含「玩法名称」与「主类」的条目：
   - 按世界书中出现的「主类」种类动态分组；
   - 多选开关，选中状态存聊天变量 zb_play；
   - 写回世界书沿用 customWbSyncDomain（默认全关，选中即以蓝灯常量开启）。 */
const VAR_PLAY = 'zb_play';
let PLAY_DB = null;
let PLAY_SYNC_T = 0;

function playCleanVal(s) {
  return clean(String(s == null ? '' : s)
    .replace(/^\*{1,2}|\*{1,2}$/g, '')
    .replace(/^[【\[<《「『]+|[】\]>》」』]+$/g, '')
    .trim());
}

function playResolveImg(raw) {
  let v = String(raw || '').trim();
  if (!v) return '';
  if (typeof extractImages === 'function') {
    const picked = extractImages(v);
    if (picked.length) return picked[0];
  }
  const md = v.match(/!\[[^\]]*\]\(([^)]+)\)/) || v.match(/\[[^\]]*\]\(([^)]+)\)/);
  if (md) v = md[1].trim();
  const tag = v.match(/src\s*=\s*["']([^"']+)["']/i);
  if (tag) v = tag[1].trim();
  v = v.replace(/^[*_`「『【\[("']+/, '').replace(/[*_`」』】\])"']+$/, '').trim();
  if (!v || /^(无|暂无|none|null|-|—)$/i.test(v)) return '';
  if (typeof normalizeImgUrl === 'function') {
    const norm = normalizeImgUrl(v);
    if (norm) return norm;
  }
  if (/^https?:\/\//i.test(v)) {
    return v.replace(/ /g, '%20').replace(/\t/g, '%09');
  }
  if (/^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(v)) return '';
  v = v.replace(/^\.\/+/, '').replace(/^\/+/, '').replace(/^file\//i, '');
  if (!v) return '';
  const base = (typeof IMG_REL_BASE === 'string' && IMG_REL_BASE) ? IMG_REL_BASE : 'https://tu.you2c.cyou/file/';
  return (base + v).replace(/ /g, '%20').replace(/\t/g, '%09');
}

function playParseEntry(e) {
  if (!e || e.uid == null) return null;
  const body = String(e.content != null ? e.content : (e.text != null ? e.text : '')).replace(/\r\n/g, '\n');
  if (!body) return null;
  const mn = body.match(/^[\s#*>【\[·\-*]*玩法名称\s*[:：]\s*(.+)$/m);
  const mc = body.match(/^[\s#*>【\[·\-*]*主类\s*[:：]\s*(.+)$/m);
  if (!mn || !mc) return null;
  const name = playCleanVal(mn[1]);
  const cat = playCleanVal(mc[1]);
  if (!name || !cat) return null;
  const mi = body.match(/^[\s#*>【\[·\-*]*图例\s*[:：]\s*(.+)$/m);
  let img = mi ? playResolveImg(mi[1]) : '';
  if (!mi && !img && typeof extractImages === 'function') {
    const imgs = extractImages(body);
    if (imgs.length) img = imgs[0];
  }
  return { name: name, cat: cat, img: img };
}

function playItemId(e, bi) {
  const u = (e && e.uid != null) ? String(e.uid) : 'x';
  return 'p' + u + (bi ? 'b' + bi : '');
}

function playBuild(perBook) {
  const books = [];
  const cats = [];
  const catMap = Object.create(null);
  const map = Object.create(null);
  const byBook = Object.create(null);
  const seenKey = Object.create(null);
  let total = 0;

  (perBook || []).forEach(function (pack, bi) {
    const book = clean(pack && pack.book);
    if (!book) return;
    books.push(book);
    const list = Array.isArray(pack.list) ? pack.list : [];
    for (let i = 0; i < list.length; i += 1) {
      const e = list[i];
      const parsed = playParseEntry(e);
      if (!parsed) continue;
      const dedup = parsed.cat + '\0' + parsed.name;
      if (seenKey[dedup]) continue;
      seenKey[dedup] = 1;
      const id = playItemId(e, bi);
      const item = {
        id: id,
        uid: e.uid,
        book: book,
        name: parsed.name,
        cat: parsed.cat,
        img: parsed.img || '',
        off: e.enabled === false,
      };
      if (!catMap[parsed.cat]) {
        catMap[parsed.cat] = { key: parsed.cat, items: [] };
        cats.push(catMap[parsed.cat]);
      }
      catMap[parsed.cat].items.push(item);
      map[id] = item;
      if (!byBook[book]) byBook[book] = Object.create(null);
      byBook[book][e.uid] = 1;
      total += 1;
    }
  });

  return { v: 1, books: books, cats: cats, map: map, byBook: byBook, total: total, at: Date.now() };
}

function playDbInfo() {
  if (!PLAY_DB) return { loaded: false, books: [], total: 0, catCount: 0, cats: [] };
  return {
    loaded: true,
    books: PLAY_DB.books.slice(),
    total: PLAY_DB.total,
    catCount: PLAY_DB.cats.length,
    cats: PLAY_DB.cats.map(function (c) { return { key: c.key, count: c.items.length }; }),
    at: PLAY_DB.at,
  };
}

function playNormRandMap(raw) {
  const out = Object.create(null);
  if (!raw || typeof raw !== 'object') return out;
  Object.keys(raw).forEach(function (k) {
    const cat = clean(k);
    const r = raw[k];
    if (!cat || !r || typeof r !== 'object' || !r.on) return;
    const bag = [];
    const seen = Object.create(null);
    (Array.isArray(r.bag) ? r.bag : []).forEach(function (x) {
      const id = clean(x);
      if (id && !seen[id]) { seen[id] = 1; bag.push(id); }
    });
    out[cat] = {
      on: true,
      id: clean(r.id || ''),
      floor: isFinite(Number(r.floor)) ? Math.floor(Number(r.floor)) : -1,
      fresh: !!r.fresh,
      bag: bag,
    };
  });
  return out;
}

function playRead() {
  try {
    const raw = getVar('chat', VAR_PLAY);
    const o = raw && typeof raw === 'object' ? raw : {};
    const picks = [];
    const seen = Object.create(null);
    (Array.isArray(o.picks) ? o.picks : []).forEach(function (x) {
      const id = clean(x);
      if (id && !seen[id]) { seen[id] = 1; picks.push(id); }
    });
    return { v: 1, picks: picks, rand: playNormRandMap(o.rand), at: Number(o.at) || 0 };
  } catch (e) {
    return { v: 1, picks: [], rand: Object.create(null), at: 0 };
  }
}

function playWrite(bag) {
  try {
    const srcRand = playNormRandMap(bag && bag.rand);
    const rand = {};
    Object.keys(srcRand).forEach(function (k) {
      const r = srcRand[k];
      rand[k] = {
        on: true,
        id: r.id,
        floor: r.floor,
        fresh: !!r.fresh,
        bag: r.bag.slice(),
      };
    });
    setVar('chat', VAR_PLAY, {
      v: 1,
      picks: Array.isArray(bag && bag.picks) ? bag.picks.slice() : [],
      rand: rand,
      at: Date.now(),
    });
  } catch (e) { swallow('invariant', '读写聊天变量', e); }
}

function playAuto(v) {
  if (v === undefined) {
    try { return readSettings().playAuto !== false; } catch (e) { return true; }
  }
  try {
    const S = readSettings();
    S.playAuto = !!v;
    writeSettings(S);
  } catch (e) { swallow('invariant', '读写聊天变量', e); }
  return !!v;
}

function playByBook() {
  return (PLAY_DB && PLAY_DB.byBook) ? PLAY_DB.byBook : {};
}

function playWanted(picksOverride) {
  const out = {};
  if (!PLAY_DB) return out;
  const picks = Array.isArray(picksOverride) ? picksOverride : playRead().picks;
  for (let i = 0; i < picks.length; i += 1) {
    const it = PLAY_DB.map[picks[i]];
    if (!it || it.uid == null || !it.book) continue;
    if (!out[it.book]) out[it.book] = Object.create(null);
    out[it.book][it.uid] = 1;
  }
  return out;
}

function playSync(opts) {
  return customWbSyncDomain(opts, function () { return playAuto(); }, playByBook, playWanted, '玩法');
}

function playSyncSoon(opts) {
  const o = opts || {};
  try { if (PLAY_SYNC_T) clearTimeout(PLAY_SYNC_T); } catch (e) { PLAY_SYNC_T = 0; }
  PLAY_SYNC_T = 0;
  if (o.immediate) {
    try {
      const p = playSync(o);
      if (p && typeof p.catch === 'function') p.catch(function (e) { swallow('noisy', '同步玩法开关', e); });
    } catch (e) { swallow('noisy', '同步玩法开关', e); }
    return { ok: true, queued: false };
  }
  PLAY_SYNC_T = setTimeout(function () {
    PLAY_SYNC_T = 0;
    try {
      const p = playSync(o);
      if (p && typeof p.catch === 'function') p.catch(function (e) { swallow('noisy', '同步玩法开关', e); });
    } catch (e) { swallow('noisy', '同步玩法开关', e); }
  }, 180);
  return { ok: true, queued: true };
}

function playIngest(perBook, doSync) {
  PLAY_DB = playBuild(perBook || []);
  if (doSync && PLAY_DB.total) playSyncSoon({});
  return playDbInfo();
}

function playFindCat(catKey) {
  const k = clean(catKey);
  if (!k || !PLAY_DB || !Array.isArray(PLAY_DB.cats)) return null;
  for (let i = 0; i < PLAY_DB.cats.length; i += 1) {
    if (PLAY_DB.cats[i].key === k) return PLAY_DB.cats[i];
  }
  return null;
}

/** 洗牌不放回抽取该主类下一条玩法（避开手动已勾条目，轮完自动重置防连抽） */
function playPickRandomId(catObj, rec, manualSet) {
  if (!catObj || !Array.isArray(catObj.items) || !catObj.items.length) return '';
  const validSet = Object.create(null);
  for (let i = 0; i < catObj.items.length; i += 1) {
    validSet[catObj.items[i].id] = 1;
  }
  const cur = (rec && rec.id && validSet[rec.id]) ? rec.id : '';
  const seen = Object.create(null);
  const cleanBag = [];
  const rawBag = Array.isArray(rec && rec.bag) ? rec.bag : [];
  for (let i = 0; i < rawBag.length; i += 1) {
    const id = clean(rawBag[i]);
    if (id && validSet[id] && !seen[id]) {
      seen[id] = 1;
      cleanBag.push(id);
    }
  }
  if (cur && !seen[cur]) {
    seen[cur] = 1;
    cleanBag.push(cur);
  }
  const isManual = function (id) { return !!(manualSet && manualSet[id]); };
  let pool = [];
  for (let i = 0; i < catObj.items.length; i += 1) {
    const id = catObj.items[i].id;
    if (!seen[id] && !isManual(id)) pool.push(id);
  }
  let nextBag = cleanBag;
  if (!pool.length) {
    nextBag = [];
    for (let i = 0; i < catObj.items.length; i += 1) {
      const id = catObj.items[i].id;
      if (id !== cur && !isManual(id)) pool.push(id);
    }
  }
  if (!pool.length && cur && !isManual(cur)) {
    pool.push(cur);
  }
  if (!pool.length) {
    if (rec) rec.bag = nextBag;
    return '';
  }
  const next = pool[Math.floor(Math.random() * pool.length)];
  nextBag.push(next);
  if (rec) rec.bag = nextBag;
  return next;
}

function playBuildManualSet(picks, excludeId) {
  const out = Object.create(null);
  (Array.isArray(picks) ? picks : []).forEach(function (id) {
    if (id && id !== excludeId) out[id] = 1;
  });
  return out;
}

function playRemovePick(picks, id) {
  if (!id || !Array.isArray(picks)) return;
  const at = picks.indexOf(id);
  if (at >= 0) picks.splice(at, 1);
}

function playRandToggle(cat, onOpt) {
  const key = clean(cat);
  const catObj = playFindCat(key);
  if (!catObj) return { ok: false, msg: '未找到该玩法主类' };
  const bag = playRead();
  const prev = bag.rand[key];
  const nextOn = onOpt === undefined ? !(prev && prev.on) : !!onOpt;
  if (nextOn) {
    const prevId = prev && prev.id ? prev.id : '';
    const manualSet = playBuildManualSet(bag.picks, prevId);
    if (prevId) playRemovePick(bag.picks, prevId);
    const rec = {
      on: true,
      id: prevId,
      floor: -1,
      fresh: true,
      bag: (prev && Array.isArray(prev.bag)) ? prev.bag.slice() : [],
    };
    const pickedId = playPickRandomId(catObj, rec, manualSet);
    rec.id = pickedId;
    if (pickedId && bag.picks.indexOf(pickedId) < 0) bag.picks.push(pickedId);
    bag.rand[key] = rec;
    playWrite(bag);
    playSyncSoon({ immediate: true });
    return { ok: true, cat: key, on: true, id: pickedId, state: playState() };
  }
  if (prev && prev.id) playRemovePick(bag.picks, prev.id);
  delete bag.rand[key];
  playWrite(bag);
  playSyncSoon({ immediate: true });
  return { ok: true, cat: key, on: false, id: '', state: playState() };
}

/** GENERATION_AFTER_COMMANDS 入口：按新回合轮换各主类随机玩法（同楼层重生成/Swipe 幂等不跳号） */
function playRandomOnGeneration() {
  if (!PLAY_DB || !Array.isArray(PLAY_DB.cats) || !PLAY_DB.cats.length) {
    return { ok: false, changed: false };
  }
  const bag = playRead();
  const randKeys = Object.keys(bag.rand || {});
  if (!randKeys.length) return { ok: true, changed: false };
  const tip = typeof cpChatTip === 'function' ? cpChatTip() : -1;
  const targetFloor = tip >= 0 ? (tip + 1) : 1;
  let dirty = false;
  let wbDirty = false;

  for (let i = 0; i < randKeys.length; i += 1) {
    const catKey = randKeys[i];
    const rec = bag.rand[catKey];
    if (!rec || !rec.on) continue;
    const catObj = playFindCat(catKey);
    if (!catObj || !catObj.items.length) continue;

    if (rec.fresh) {
      rec.fresh = false;
      rec.floor = targetFloor;
      dirty = true;
      continue;
    }
    if (targetFloor > rec.floor) {
      const prevId = rec.id || '';
      const manualSet = playBuildManualSet(bag.picks, prevId);
      if (prevId) playRemovePick(bag.picks, prevId);
      const nextId = playPickRandomId(catObj, rec, manualSet);
      rec.id = nextId;
      if (nextId && bag.picks.indexOf(nextId) < 0) bag.picks.push(nextId);
      rec.floor = targetFloor;
      dirty = true;
      wbDirty = true;
    } else if (targetFloor < rec.floor) {
      rec.floor = targetFloor;
      dirty = true;
    }
  }

  if (dirty) playWrite(bag);
  if (wbDirty) {
    playSyncSoon({ immediate: true });
    try { emitPanelRefresh(); } catch (e) { swallow('noisy', '刷新界面', e); }
  }
  return { ok: true, changed: wbDirty };
}

function playState() {
  const bag = playRead();
  const pickedSet = Object.create(null);
  bag.picks.forEach(function (id) { pickedSet[id] = 1; });
  const loaded = !!PLAY_DB;
  let pickedCount = 0;
  const cats = loaded ? PLAY_DB.cats.map(function (c) {
    let onCount = 0;
    const rec = bag.rand && bag.rand[c.key];
    const randOn = !!(rec && rec.on);
    const randId = randOn ? (rec.id || '') : '';
    const items = c.items.map(function (it) {
      const on = !!pickedSet[it.id];
      if (on) { onCount += 1; pickedCount += 1; }
      return { id: it.id, name: it.name, cat: it.cat, img: it.img || '', on: on, rand: !!(on && randId && it.id === randId) };
    });
    return { key: c.key, count: items.length, onCount: onCount, randOn: randOn, randId: randId, items: items };
  }) : [];
  return {
    loaded: loaded,
    books: loaded ? PLAY_DB.books.slice() : [],
    total: loaded ? PLAY_DB.total : 0,
    catCount: cats.length,
    pickedCount: pickedCount,
    wbAuto: playAuto(),
    cats: cats,
  };
}

function playToggle(id) {
  const key = clean(id);
  if (!PLAY_DB || !PLAY_DB.map[key]) return { ok: false, msg: '未找到该玩法条目' };
  const bag = playRead();
  const at = bag.picks.indexOf(key);
  let on = true;
  if (at >= 0) {
    bag.picks.splice(at, 1);
    on = false;
    const it = PLAY_DB.map[key];
    if (it && bag.rand && bag.rand[it.cat] && bag.rand[it.cat].id === key) {
      bag.rand[it.cat].id = '';
    }
  } else {
    bag.picks.push(key);
  }
  playWrite(bag);
  playSyncSoon({});
  return { ok: true, id: key, on: on, state: playState() };
}

function playClear(cat) {
  const bag = playRead();
  const key = clean(cat);
  if (key && PLAY_DB) {
    bag.picks = bag.picks.filter(function (id) {
      const it = PLAY_DB.map[id];
      return !it || it.cat !== key;
    });
    if (bag.rand && bag.rand[key]) bag.rand[key].id = '';
  } else {
    bag.picks = [];
    Object.keys(bag.rand || {}).forEach(function (k) {
      if (bag.rand[k]) bag.rand[k].id = '';
    });
  }
  playWrite(bag);
  playSyncSoon({});
  return { ok: true, state: playState() };
}

async function playEnsure(opts) {
  const force = !!(opts && opts.force);
  if (!force && PLAY_DB) {
    const needAuto = typeof customWbNeedsRefresh === 'function' && customWbNeedsRefresh(PLAY_DB.books);
    if (!needAuto) return { ok: true, cached: true, db: playDbInfo(), state: playState() };
  }
  const r = await customWbEnsure({ force: force, syncScope: 'play' });
  if (!r || !r.ok) return { ok: false, msg: (r && r.msg) || '尚未载入个人定制世界书', need: !!(r && r.need), state: playState() };
  return { ok: true, cached: !!r.cached, db: playDbInfo(), state: playState() };
}

const playApi = {
  state: playState,
  db: playDbInfo,
  ensure: playEnsure,
  toggle: playToggle,
  randToggle: playRandToggle,
  onGeneration: playRandomOnGeneration,
  clear: playClear,
  sync: playSync,
  syncSoon: playSyncSoon,
  allOff: function () { return playSync({ allOff: true, force: true }); },
  auto: playAuto,
};
