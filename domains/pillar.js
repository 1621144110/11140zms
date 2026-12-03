/* ====================== 个人定制（龙阳天柱 · 世界书驱动） ======================
   皇家工部·神品定制「龙阳天柱」——心智魔方阴茎义体系统（v4.11.0 起改为世界书驱动）。
   不再内置任何预设天柱设定条目：全部规格（长度 / 粗度与尺寸 / 形态与表面 /
   粉嫩甜心 / 高维精流 / 超现实功能）均通过「个人定制共用世界书读取口」从全局世界书读取。

   - 不吃 CREDITS、不吃材料、也不占义体那 12 个槽位；
   - 选中条目后按 uid 精确同步世界书蓝灯常驻（strategy.type = 'constant'），
     未选条目自动关闭；绝不误改同书内的义体 / 名器 / 淫纹或规则条目；
   - 当前聊天选中的配置与条目快照存聊天变量 `zb_pillar`，每个聊天各自独立。 */
const VAR_PILLAR = 'zb_pillar';
const PILLAR_CATS = ['len', 'girth', 'form', 'cute', 'semen', 'func'];

let PILLAR_DB = null;   /* { v, books, cats:{len,girth,form,cute,semen,func}, items, total, at, map } */
let PILLAR_MAP = {};    /* id -> item */
let PILLAR_SYNC_T = 0;

function pillarCatFromHint(text) {
  const s = clean(text);
  if (!s) return '';
  if (/phallus_length_/i.test(s) || /长度/.test(s)) return 'len';
  if (/phallus_girth_/i.test(s) || /粗度|尺寸/.test(s)) return 'girth';
  if (/phallus_cute_/i.test(s) || /可爱|粉嫩|甜心/.test(s)) return 'cute';
  if (/phallus_form_/i.test(s) || /形态|表面/.test(s)) return 'form';
  if (/semen_/i.test(s) || /精流|精液/.test(s)) return 'semen';
  if (/func_/i.test(s) || /超现实|特殊功能|功能/.test(s)) return 'func';
  return '';
}

function pillarCleanBody(content) {
  const lines = String(content == null ? '' : content).replace(/\r\n/g, '\n').split('\n');
  const out = [];
  for (let i = 0; i < lines.length; i += 1) {
    const t = String(lines[i] || '').trim();
    if (!t) continue;
    if (/^<\/?[A-Za-z_][^<>]*>$/.test(t)) continue;
    out.push(t);
  }
  return out;
}

function pillarDocItem(e, book, bi) {
  const comment = clean((e && (e.comment || e.name)) || '');
  const content = String((e && e.content) || '').replace(/\r\n/g, '\n');
  if (!comment && !content.trim()) return null;

  /* 严格排除其他模块与纯规则条目；注意天柱超现实功能里含「淫纹蚀刻」，不得误伤。 */
  if (/<(?:aug|cyber|crest)_setting>/i.test(content)) return null;
  if (/^(?:义体|规则|写作规则|绝对协议)/.test(comment)) return null;
  if (/(?:名器|淫纹|绝对协议)/.test(comment) && !/天柱/.test(comment)) return null;

  const hasCommentSig = /天柱/.test(comment);
  const hasBodySig = /「龙阳天柱」/.test(content)
    || /<(?:phallus|semen|func|pillar)_[a-z0-9_]+>/i.test(content)
    || /<pillar_setting>/i.test(content);
  if (!hasCommentSig && !hasBodySig) return null;

  const lines = pillarCleanBody(content);
  const pickLine = function (lbl) {
    const re = new RegExp('^\\s*[-*·•#>*【]*(?:' + lbl + ')\\s*[:：]\\s*(.+)$');
    for (let i = 0; i < lines.length; i += 1) {
      const m = re.exec(lines[i]);
      if (m) return clean(m[1]);
    }
    return '';
  };

  let cat = '';
  for (let i = 0; i < lines.length; i += 1) {
    const hm = /激活的([^【\n]*?)为【([^】]+)】/.exec(lines[i]);
    if (hm) { cat = pillarCatFromHint(hm[1]); break; }
  }
  if (!cat) {
    const tagMatch = /<((?:phallus_length|phallus_girth|phallus_form|phallus_cute|semen|func)_[a-z0-9_]+)>/i.exec(content);
    if (tagMatch) cat = pillarCatFromHint(tagMatch[1]);
  }
  if (!cat) {
    const catLine = pickLine('分类|类别|类型|分组');
    if (catLine) cat = pillarCatFromHint(catLine);
  }
  if (!cat) cat = pillarCatFromHint(comment);
  if (!cat) return null;

  let name = '';
  let spec = '';
  let headerIdx = -1;
  for (let i = 0; i < lines.length; i += 1) {
    const hm = /激活的[^【\n]*?为【([^】]+)】/.exec(lines[i]);
    if (hm) {
      headerIdx = i;
      const parts = String(hm[1] || '').split(/[·・|｜]/).map(clean).filter(Boolean);
      name = parts[0] || '';
      spec = parts.slice(1).join(' · ');
      break;
    }
  }
  if (!name) name = pickLine('名称|名字').replace(/^[<【](.*)[>】]$/, '$1');
  if (!spec) spec = pickLine('规格|副标题|定位');
  if (!name && comment) {
    const tail = comment.indexOf('：') >= 0
      ? comment.split('：').pop()
      : (comment.indexOf(':') >= 0 ? comment.split(':').pop() : comment.split(/[-—·・|｜/]+/).pop());
    name = clean(tail);
  }
  name = clean(name).slice(0, 24);
  spec = clean(spec).slice(0, 48);
  if (!name) return null;

  const descLines = [];
  for (let i = 0; i < lines.length; i += 1) {
    if (i === headerIdx) continue;
    const t = lines[i];
    if (/^[-*·•#>*【]*(?:名称|名字|分类|类别|类型|分组|规格|副标题|定位)\s*[:：]/.test(t)) continue;
    const bm = /^简介\s*[:：]\s*(.*)$/.exec(t);
    if (bm) {
      if (clean(bm[1])) descLines.push(clean(bm[1]));
    } else {
      descLines.push(t);
    }
  }
  const desc = descLines.join('\n').trim();
  const body = lines.join('\n').trim();

  const sm = /(\d+)\s*[：:]/.exec(comment);
  const seq = sm ? Number(sm[1]) : 1e9;
  const order = (e && e.position && e.position.order != null)
    ? Number(e.position.order)
    : (e && e.order != null ? Number(e.order) : 1e9);
  const uid = e && e.uid != null ? Number(e.uid) : null;

  return {
    id: '',
    uid: uid,
    book: clean(book),
    off: !!(e && e.enabled === false),
    cat: cat,
    name: name,
    spec: spec,
    desc: desc,
    body: body,
    seq: isFinite(seq) ? seq : 1e9,
    order: isFinite(order) ? order : 1e9,
  };
}

function pillarBuild(perBook) {
  const cats = {};
  PILLAR_CATS.forEach(function (k) { cats[k] = []; });
  const items = [];
  const books = [];
  const map = {};
  const seen = {};
  const many = (perBook || []).length > 1;
  (perBook || []).forEach(function (row, bi) {
    const book = clean(row && row.book);
    if (book && books.indexOf(book) < 0) books.push(book);
    ((row && row.list) || []).forEach(function (e, ei) {
      const it = pillarDocItem(e, book, bi);
      if (!it) return;
      let id = 'pwb_' + (it.uid == null ? ('x' + bi + '_' + items.length) : it.uid) + (many ? ('b' + (bi + 1)) : '');
      while (seen[id]) id += '_';
      seen[id] = 1;
      it.id = id;
      it._idx = ei;
      it._bi = bi;
      items.push(it);
      cats[it.cat].push(it);
      map[id] = it;
    });
  });
  PILLAR_CATS.forEach(function (k) {
    cats[k].sort(function (a, b) {
      if (a._bi !== b._bi) return a._bi - b._bi;
      if (a.seq !== b.seq) return a.seq - b.seq;
      if (a.order !== b.order) return a.order - b.order;
      return a._idx - b._idx;
    });
  });
  return { v: 1, books: books, cats: cats, items: items, total: items.length, at: Date.now(), map: map };
}

function pillarDbInfo() {
  if (!PILLAR_DB) return { loaded: false, books: [], total: 0, cats: {} };
  const counts = {};
  PILLAR_CATS.forEach(function (k) { counts[k] = (PILLAR_DB.cats[k] || []).length; });
  return { loaded: true, books: PILLAR_DB.books.slice(), total: PILLAR_DB.total, cats: counts };
}

function pillarFindInDb(cat, id, snap) {
  const k = clean(id);
  if (!PILLAR_DB || !k) return null;
  const hit = PILLAR_MAP[k];
  if (hit && (!cat || hit.cat === cat)) return hit;
  if (snap && typeof snap === 'object') {
    const pool = cat ? (PILLAR_DB.cats[cat] || []) : PILLAR_DB.items;
    if (snap.uid != null && snap.book) {
      for (let i = 0; i < pool.length; i += 1) {
        if (pool[i].uid === Number(snap.uid) && pool[i].book === clean(snap.book)) return pool[i];
      }
    }
    if (snap.name) {
      for (let i = 0; i < pool.length; i += 1) {
        if (pool[i].name === clean(snap.name)) return pool[i];
      }
    }
  }
  return null;
}

function pillarSnapNorm(src, catHint) {
  if (!src || typeof src !== 'object') return null;
  const id = clean(src.id);
  const name = clean(src.name);
  const cat = PILLAR_CATS.indexOf(src.cat) >= 0 ? src.cat : (PILLAR_CATS.indexOf(catHint) >= 0 ? catHint : '');
  if (!id || !name || !cat) return null;
  const uid = src.uid != null && isFinite(Number(src.uid)) ? Number(src.uid) : null;
  return {
    id: id,
    uid: uid,
    book: clean(src.book).slice(0, 80),
    cat: cat,
    name: name.slice(0, 24),
    spec: clean(src.spec).slice(0, 48),
    desc: String(src.desc == null ? '' : src.desc).trim().slice(0, 1200),
  };
}

function pillarResolve(p, cat, id) {
  const k = clean(id);
  if (!k) return null;
  const snap = p && p.items && p.items[k] ? p.items[k] : null;
  const live = pillarFindInDb(cat, k, snap);
  if (live) return live;
  if (snap && (!cat || snap.cat === cat)) return snap;
  return null;
}

function pillarDefault() {
  return { v: 2, len: '', girth: '', form: '', cute: '', semen: '', funcs: [], items: {}, at: 0 };
}

/* 「形态与表面」和「粉嫩甜心」同一时刻最多只能生效一边；两格同时有值时以粉嫩甜心为准。 */
function pillarNormalize(p) {
  if (p.form && p.cute) p.form = '';
  return p;
}

function pillarRebuildSnaps(p) {
  const next = {};
  const keep = function (cat, id) {
    if (!id) return '';
    const d = pillarResolve(p, cat, id);
    if (!d) return '';
    next[d.id] = pillarSnapNorm(d, cat);
    return d.id;
  };
  p.len = keep('len', p.len);
  p.girth = keep('girth', p.girth);
  p.form = keep('form', p.form);
  p.cute = keep('cute', p.cute);
  p.semen = keep('semen', p.semen);
  const keptFuncs = [];
  const seenF = {};
  (Array.isArray(p.funcs) ? p.funcs : []).forEach(function (fid) {
    const rid = keep('func', fid);
    if (rid && !seenF[rid]) { seenF[rid] = 1; keptFuncs.push(rid); }
  });
  if (PILLAR_DB && PILLAR_DB.cats.func.length) {
    const ordered = [];
    PILLAR_DB.cats.func.forEach(function (x) { if (seenF[x.id]) ordered.push(x.id); });
    keptFuncs.forEach(function (id) { if (ordered.indexOf(id) < 0) ordered.push(id); });
    p.funcs = ordered;
  } else {
    p.funcs = keptFuncs;
  }
  p.items = next;
  return p;
}

function pillarRead() {
  const p = pillarDefault();
  let raw = null;
  try { raw = getVariables({ type: 'chat' })[VAR_PILLAR]; } catch (e) { raw = null; }
  if (!raw || typeof raw !== 'object') return p;
  const rawItems = (raw.items && typeof raw.items === 'object') ? raw.items : {};
  Object.keys(rawItems).forEach(function (k) {
    const s = pillarSnapNorm(rawItems[k], '');
    if (s) p.items[s.id] = s;
  });
  const resolveRaw = function (cat, id) {
    const k = clean(id);
    if (!k) return '';
    const snap = p.items[k] || null;
    if (PILLAR_DB) {
      const hit = pillarFindInDb(cat, k, snap);
      return hit ? hit.id : (snap ? k : '');
    }
    return snap ? k : '';
  };
  p.len = resolveRaw('len', raw.len);
  p.girth = resolveRaw('girth', raw.girth);
  p.form = resolveRaw('form', raw.form);
  p.cute = resolveRaw('cute', raw.cute);
  p.semen = resolveRaw('semen', raw.semen);
  pillarNormalize(p);
  const want = Array.isArray(raw.funcs) ? raw.funcs : [];
  const seen = {};
  want.forEach(function (x) {
    const rid = resolveRaw('func', x);
    if (rid && !seen[rid]) { seen[rid] = 1; p.funcs.push(rid); }
  });
  pillarRebuildSnaps(p);
  p.at = Number(raw.at) || 0;
  return p;
}

function pillarWrite(p) { setVar('chat', VAR_PILLAR, p); }

/* 三格选齐才算成形：长度、粗度，以及「形态与表面」／「粉嫩甜心」二选一（若世界书两类外观都为空则只验长度与粗度）。 */
function pillarReady(p) {
  if (!p || !p.len || !p.girth) return false;
  const L = pillarResolve(p, 'len', p.len);
  const G = pillarResolve(p, 'girth', p.girth);
  if (!L || !G) return false;
  const hasLookCatalog = PILLAR_DB
    ? ((PILLAR_DB.cats.form || []).length > 0 || (PILLAR_DB.cats.cute || []).length > 0)
    : true;
  if (!hasLookCatalog) return true;
  const F = pillarResolve(p, 'form', p.form);
  const C = pillarResolve(p, 'cute', p.cute);
  return !!(F || C);
}

function pillarWhy(p) {
  if (!PILLAR_DB && !(p && (p.len || p.girth || p.form || p.cute || p.semen || (p.funcs && p.funcs.length)))) {
    return '尚未载入个人定制世界书：请在上方「个人定制共用世界书」或「系统 → 结算校验 → 个人定制数据库」勾选并载入全局世界书。';
  }
  const miss = [];
  if (!p || !pillarResolve(p, 'len', p.len)) miss.push('长度');
  if (!p || !pillarResolve(p, 'girth', p.girth)) miss.push('粗度与尺寸');
  const hasLookCatalog = PILLAR_DB
    ? ((PILLAR_DB.cats.form || []).length > 0 || (PILLAR_DB.cats.cute || []).length > 0)
    : true;
  if (hasLookCatalog && (!p || (!pillarResolve(p, 'form', p.form) && !pillarResolve(p, 'cute', p.cute)))) {
    miss.push('外观定制（形态与表面 / 粉嫩甜心）');
  }
  return miss.length ? ('待补全必要参数：' + miss.join('、') + '。') : '';
}

function pillarListRows(cat, selectedId) {
  const list = PILLAR_DB ? (PILLAR_DB.cats[cat] || []) : [];
  return list.map(function (x) {
    const on = x.id === selectedId;
    return {
      id: x.id,
      uid: x.uid,
      book: x.book,
      name: x.name,
      spec: x.spec,
      desc: x.desc,
      off: !!x.off && !on,
      on: on,
    };
  });
}

function pillarAuto(v) {
  if (v === undefined) { try { return readSettings().pillarAuto !== false; } catch (e) { return true; } }
  try {
    const S = readSettings();
    S.pillarAuto = !!v;
    writeSettings(S);
  } catch (e) { swallow('invariant', '读写聊天变量', e); }
  return !!v;
}

function pillarState() {
  const p = pillarRead();
  const L = pillarResolve(p, 'len', p.len);
  const G = pillarResolve(p, 'girth', p.girth);
  const F = pillarResolve(p, 'form', p.form);
  const C = pillarResolve(p, 'cute', p.cute);
  const S = pillarResolve(p, 'semen', p.semen);
  const onFunc = {};
  p.funcs.forEach(function (id) { onFunc[id] = 1; });
  const dbFuncs = PILLAR_DB ? (PILLAR_DB.cats.func || []) : [];
  const funcList = dbFuncs.map(function (x) {
    const on = !!onFunc[x.id];
    return { id: x.id, uid: x.uid, book: x.book, name: x.name, spec: x.spec, desc: x.desc, off: !!x.off && !on, on: on };
  });
  const out = {
    on: pillarReady(p),
    loaded: !!PILLAR_DB,
    db: pillarDbInfo(),
    wbAuto: pillarAuto(),
    len: L ? L.id : '', lenName: L ? L.name : '', lenSpec: L ? L.spec : '', lenDesc: L ? L.desc : '',
    girth: G ? G.id : '', girthName: G ? G.name : '', girthSpec: G ? G.spec : '', girthDesc: G ? G.desc : '',
    form: F ? F.id : '', formName: F ? F.name : '', formSpec: F ? F.spec : '', formDesc: F ? F.desc : '',
    cute: C ? C.id : '', cuteName: C ? C.name : '', cuteSpec: C ? C.spec : '', cuteDesc: C ? C.desc : '',
    semen: S ? S.id : '', semenName: S ? S.name : '', semenSpec: S ? S.spec : '', semenDesc: S ? S.desc : '',
    look: C ? 'cute' : (F ? 'form' : ''),
    lookName: C ? C.name : (F ? F.name : ''),
    funcs: p.funcs.slice(),
    funcCount: p.funcs.length,
    funcMax: dbFuncs.length,
    lens: pillarListRows('len', p.len),
    girths: pillarListRows('girth', p.girth),
    forms: pillarListRows('form', p.form),
    cutes: pillarListRows('cute', p.cute),
    semens: pillarListRows('semen', p.semen),
    funcList: funcList,
    at: p.at,
  };
  out.why = out.on ? '' : pillarWhy(p);
  return out;
}

function pillarSet(patch) {
  const p = pillarRead();
  const o = patch && typeof patch === 'object' ? patch : {};
  const setSingle = function (cat, field, val) {
    const k = clean(val);
    if (!k) { p[field] = ''; return; }
    const hit = pillarFindInDb(cat, k, p.items[k]);
    if (hit) {
      p[field] = hit.id;
      p.items[hit.id] = pillarSnapNorm(hit, cat);
    } else if (!PILLAR_DB && p.items[k] && p.items[k].cat === cat) {
      p[field] = k;
    } else {
      p[field] = '';
    }
  };
  if (Object.prototype.hasOwnProperty.call(o, 'len')) setSingle('len', 'len', o.len);
  if (Object.prototype.hasOwnProperty.call(o, 'girth')) setSingle('girth', 'girth', o.girth);
  const hasForm = Object.prototype.hasOwnProperty.call(o, 'form');
  const hasCute = Object.prototype.hasOwnProperty.call(o, 'cute');
  if (hasForm) {
    setSingle('form', 'form', o.form);
    if (p.form) p.cute = '';
  }
  if (hasCute) {
    setSingle('cute', 'cute', o.cute);
    if (p.cute) p.form = '';
  }
  if (hasForm && hasCute && p.form && p.cute) p.form = '';
  if (Object.prototype.hasOwnProperty.call(o, 'semen')) setSingle('semen', 'semen', o.semen);
  if (Object.prototype.hasOwnProperty.call(o, 'funcs')) {
    const want = Array.isArray(o.funcs) ? o.funcs : [];
    const seen = {};
    const kept = [];
    want.forEach(function (x) {
      const k = clean(x);
      if (!k) return;
      const hit = pillarFindInDb('func', k, p.items[k]);
      if (hit) {
        if (!seen[hit.id]) {
          seen[hit.id] = 1;
          kept.push(hit.id);
          p.items[hit.id] = pillarSnapNorm(hit, 'func');
        }
      } else if (!PILLAR_DB && p.items[k] && p.items[k].cat === 'func' && !seen[k]) {
        seen[k] = 1;
        kept.push(k);
      }
    });
    p.funcs = kept;
  }
  pillarRebuildSnaps(p);
  if (pillarReady(p) && !p.at) p.at = Date.now();
  pillarWrite(p);
  pillarSyncSoon({});
  return { ok: true, state: pillarState() };
}

function pillarReset() {
  pillarWrite(pillarDefault());
  pillarSyncSoon({});
  return { ok: true, state: pillarState() };
}

/* ====================== 世界书开关与共用读取口 ====================== */
function pillarByBook() {
  const out = {};
  if (!PILLAR_DB) return out;
  PILLAR_DB.items.forEach(function (it) {
    const b = clean(it.book);
    if (!b || it.uid == null) return;
    if (!out[b]) out[b] = {};
    out[b][it.uid] = 1;
  });
  return out;
}

function pillarWanted(p) {
  const out = {};
  const bag = p || pillarRead();
  if (!PILLAR_DB) return out;
  const pick = function (cat, id) {
    if (!id) return;
    const hit = pillarFindInDb(cat, id, bag.items && bag.items[id]);
    if (!hit || !hit.book || hit.uid == null) return;
    const b = clean(hit.book);
    if (!out[b]) out[b] = {};
    out[b][hit.uid] = 1;
  };
  pick('len', bag.len);
  pick('girth', bag.girth);
  if (bag.cute) pick('cute', bag.cute);
  else if (bag.form) pick('form', bag.form);
  pick('semen', bag.semen);
  (bag.funcs || []).forEach(function (fid) { pick('func', fid); });
  return out;
}

async function pillarSync(opts) {
  return customWbSyncDomain(opts, function () { return pillarAuto(); }, pillarByBook, pillarWanted, '天柱');
}

function pillarSyncSoon(opts) {
  try { if (PILLAR_SYNC_T) clearTimeout(PILLAR_SYNC_T); } catch (e) { PILLAR_SYNC_T = 0; }
  PILLAR_SYNC_T = setTimeout(function () {
    PILLAR_SYNC_T = 0;
    try {
      const p = pillarSync(opts || {});
      if (p && typeof p.catch === 'function') p.catch(function (e) { swallow('noisy', '同步天柱世界书开关', e); });
    } catch (e) { swallow('noisy', '同步天柱世界书开关', e); }
  }, 260);
  return { ok: true, queued: true };
}

function pillarIngest(perBook, doSync) {
  const db = pillarBuild(perBook || []);
  PILLAR_DB = db;
  PILLAR_MAP = db.map;
  if (doSync && db.total) pillarSyncSoon({});
  return pillarDbInfo();
}

async function pillarLoad(names) {
  const r = await customWbLoad(names, { syncScope: 'pillar' });
  if (!r || !r.ok) return r;
  return { ok: true, db: pillarDbInfo(), state: pillarState(), tips: r.tips };
}

async function pillarEnsure(opts) {
  const force = !!(opts && opts.force);
  if (!force && PILLAR_DB) {
    const needAuto = typeof customWbNeedsRefresh === 'function' && customWbNeedsRefresh(PILLAR_DB.books);
    if (!needAuto) return { ok: true, cached: true, db: pillarDbInfo(), state: pillarState() };
  }
  const r = await customWbEnsure({ force: force, syncScope: 'pillar' });
  if (!r || !r.ok) return { ok: false, need: !!(r && r.need), msg: (r && r.msg) || '尚未载入个人定制世界书', db: pillarDbInfo(), state: pillarState() };
  return { ok: true, cached: !!r.cached, db: pillarDbInfo(), state: pillarState() };
}

/* 转录：把选中的几组规格铺成一段可以直接发进对话的描写。 */
function pillarNarrate() {
  const p = pillarRead();
  if (!pillarReady(p)) return '';
  const L = pillarResolve(p, 'len', p.len);
  const G = pillarResolve(p, 'girth', p.girth);
  const F = pillarResolve(p, 'form', p.form);
  const C = pillarResolve(p, 'cute', p.cute);
  const S = pillarResolve(p, 'semen', p.semen);
  const fmtOne = function (d) {
    const head = '【' + d.name + (d.spec ? (' · ' + d.spec) : '') + '】';
    return head + (d.desc ? ('：' + d.desc.replace(/\n+/g, ' ')) : '');
  };
  const bits = [];
  bits.push('我解开「龙阳天柱」的封条——皇家工部神品定制，心智魔方阴茎义体系统。');
  if (L) bits.push('· 长度' + fmtOne(L));
  if (G) bits.push('· 粗度与尺寸' + fmtOne(G));
  if (C) bits.push('· 粉嫩甜心' + fmtOne(C));
  else if (F) bits.push('· 形态与表面' + fmtOne(F));
  if (S) bits.push('· 高维精流' + fmtOne(S));
  else bits.push('· 高维精流：未启用，射出来就是普通的白浊。');
  if (p.funcs.length) {
    const fnRows = p.funcs.map(function (id) { return pillarResolve(p, 'func', id); }).filter(Boolean);
    const totalF = PILLAR_DB ? PILLAR_DB.cats.func.length : fnRows.length;
    bits.push('· 已挂载的特殊功能（' + fnRows.length + '/' + totalF + '）：');
    fnRows.forEach(function (x) {
      bits.push('　—' + fmtOne(x));
    });
  } else {
    bits.push('· 特殊功能：未挂载任何超现实功能。');
  }
  return bits.join('\n');
}

/* 结算摘要里的一段：只报选中规格名称与简标（条目完整设定正文由世界书蓝灯常驻直接注入，不重复灌入摘要）。 */
function briefPillarPart() {
  let p = null;
  try { p = pillarRead(); } catch (e) { return []; }
  if (!pillarReady(p)) return [];
  const L = pillarResolve(p, 'len', p.len);
  const G = pillarResolve(p, 'girth', p.girth);
  const F = pillarResolve(p, 'form', p.form);
  const C = pillarResolve(p, 'cute', p.cute);
  const S = pillarResolve(p, 'semen', p.semen);
  const label = function (d) { return d.name + (d.spec ? (' · ' + d.spec) : ''); };
  const out = [];
  out.push('【龙阳天柱】皇家工部 · 神品定制 · 心智魔方阴茎义体系统');
  if (L) out.push('- 长度：' + label(L));
  if (G) out.push('- 粗度与尺寸：' + label(G));
  if (C) out.push('- 粉嫩甜心：' + label(C));
  else if (F) out.push('- 形态与表面：' + label(F));
  if (S) out.push('- 高维精流：' + label(S));
  if (p.funcs.length) {
    const fnRows = p.funcs.map(function (id) { return pillarResolve(p, 'func', id); }).filter(Boolean);
    if (fnRows.length) {
      out.push('- 特殊功能（' + fnRows.length + '）：' + fnRows.map(function (x) { return x.name; }).join('、'));
    }
  }
  return [out.join('\n')];
}

const pillarApi = {
  state: pillarState,
  db: pillarDbInfo,
  books: function () { return typeof customWbCands === 'function' ? customWbCands() : []; },
  load: pillarLoad,
  ensure: pillarEnsure,
  sync: pillarSync,
  syncSoon: pillarSyncSoon,
  allOff: function () { return pillarSync({ allOff: true, force: true }); },
  auto: pillarAuto,
  lens: function () { return pillarListRows('len', ''); },
  girths: function () { return pillarListRows('girth', ''); },
  forms: function () { return pillarListRows('form', ''); },
  cutes: function () { return pillarListRows('cute', ''); },
  semens: function () { return pillarListRows('semen', ''); },
  funcs: function () { return pillarListRows('func', ''); },
  set: pillarSet,
  reset: pillarReset,
  narrate: pillarNarrate,
  fill: function (text) { return fillBox(text); },
};
