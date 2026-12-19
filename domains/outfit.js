/* ====================== 外观 / user 装扮（个人定制共用世界书驱动） ======================
   从个人定制共用世界书中读取含「user装扮名称：」的条目：
   - 图片解析与单位/玩法一致：优先「图例：」行，支持相对路径自动拼接 IMG_REL_BASE，
     兜底调用 extractImages(body)；
   - 解锁（CR 付费，支持折扣券与测试模式）与穿戴（单选互斥、免费切换）状态分离，
     存聊天变量 zb_outfit；
   - 写回世界书沿用 customWbSyncDomain（仅当前穿戴条目为蓝灯常量开启，其余关闭）。 */
const VAR_OUTFIT = 'zb_outfit';
let OUTFIT_DB = null;
let OUTFIT_SYNC_T = 0;

function outfitCleanVal(s) {
  return clean(String(s == null ? '' : s)
    .replace(/^\*{1,2}|\*{1,2}$/g, '')
    .replace(/^[【\[<《「『]+|[】\]>》」』]+$/g, '')
    .trim());
}

function outfitResolveImg(raw) {
  if (typeof playResolveImg === 'function') return playResolveImg(raw);
  let v = String(raw || '').trim();
  if (!v) return '';
  if (typeof extractImages === 'function') {
    const picked = extractImages(v);
    if (picked.length) return picked[0];
  }
  if (/^https?:\/\//i.test(v)) return v.replace(/ /g, '%20').replace(/\t/g, '%09');
  v = v.replace(/^\.\/+/, '').replace(/^\/+/, '').replace(/^file\//i, '');
  if (!v) return '';
  const base = (typeof IMG_REL_BASE === 'string' && IMG_REL_BASE) ? IMG_REL_BASE : 'https://tu.you2c.cyou/file/';
  return (base + v).replace(/ /g, '%20').replace(/\t/g, '%09');
}

function outfitParsePrice(body) {
  const m = body.match(/^[\s#*>【\[·\-*]*(?:解锁金额|解锁价格|解锁费用|价格|金额|费用)\s*[:：]\s*([0-9][0-9,]*)/im);
  if (m) return Math.max(0, Math.round(parseNum(m[1]) || 0));
  return 0;
}

function outfitParseDesc(body) {
  const md = body.match(/^[\s#*>【\[·\-*]*(?:装扮介绍|外观介绍|装扮描述|外观描述|介绍|简介|描述)\s*[:：]\s*([\s\S]+?)(?=\n[\s#*>【\[·\-*]*(?:user\s*装扮名称|图例|解锁金额|解锁价格|解锁费用|价格|金额|费用|风格|分类|系列|主类|标签)\s*[:：]|$)/im);
  if (md && clean(md[1])) return md[1].trim();
  const lines = String(body || '').split('\n');
  const kept = [];
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    if (/^[\s#*>【\[·\-*]*(?:user\s*装扮名称|图例|解锁金额|解锁价格|解锁费用|价格|金额|费用|风格|分类|系列|主类|标签)\s*[:：]/i.test(line)) {
      continue;
    }
    kept.push(line);
  }
  return kept.join('\n').replace(/^\n+|\n+$/g, '').trim();
}

function outfitParseEntry(e) {
  if (!e || e.uid == null) return null;
  const body = String(e.content != null ? e.content : (e.text != null ? e.text : '')).replace(/\r\n/g, '\n');
  if (!body) return null;
  const mn = body.match(/^[\s#*>【\[·\-*]*user\s*装扮名称\s*[:：]\s*(.+)$/im);
  if (!mn) return null;
  const name = outfitCleanVal(mn[1]);
  if (!name) return null;

  const mc = body.match(/^[\s#*>【\[·\-*]*(?:风格|系列|分类|主类|标签)\s*[:：]\s*(.+)$/im);
  const cat = mc ? outfitCleanVal(mc[1]) : '';

  const mi = body.match(/^[\s#*>【\[·\-*]*图例\s*[:：]\s*(.+)$/im);
  let img = mi ? outfitResolveImg(mi[1]) : '';
  if (!mi && !img && typeof extractImages === 'function') {
    const imgs = extractImages(body);
    if (imgs.length) img = imgs[0];
  }

  const price = outfitParsePrice(body);
  const desc = outfitParseDesc(body);

  return {
    name: name,
    cat: cat,
    img: img,
    price: price,
    desc: desc,
  };
}

function outfitItemId(e, bi) {
  const u = (e && e.uid != null) ? String(e.uid) : 'x';
  return 'o' + u + (bi ? 'b' + bi : '');
}

function outfitBuild(perBook) {
  const books = [];
  const items = [];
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
      const parsed = outfitParseEntry(e);
      if (!parsed) continue;
      const dedup = parsed.name;
      if (seenKey[dedup]) continue;
      seenKey[dedup] = 1;
      const id = outfitItemId(e, bi);
      const item = {
        id: id,
        uid: e.uid,
        book: book,
        name: parsed.name,
        cat: parsed.cat || '',
        img: parsed.img || '',
        price: parsed.price || 0,
        desc: parsed.desc || '',
        off: e.enabled === false,
      };
      items.push(item);
      map[id] = item;
      if (!byBook[book]) byBook[book] = Object.create(null);
      byBook[book][e.uid] = 1;
      total += 1;
    }
  });

  return { v: 1, books: books, items: items, map: map, byBook: byBook, total: total, at: Date.now() };
}

function outfitDbInfo() {
  if (!OUTFIT_DB) return { loaded: false, books: [], total: 0 };
  return {
    loaded: true,
    books: OUTFIT_DB.books.slice(),
    total: OUTFIT_DB.total,
    at: OUTFIT_DB.at,
  };
}

function outfitRead() {
  try {
    const raw = getVar('chat', VAR_OUTFIT);
    const o = raw && typeof raw === 'object' ? raw : {};
    const unlocked = [];
    const seen = Object.create(null);
    (Array.isArray(o.unlocked) ? o.unlocked : []).forEach(function (x) {
      const id = clean(x);
      if (id && !seen[id]) { seen[id] = 1; unlocked.push(id); }
    });
    const equipped = clean(o.equipped || '');
    return { v: 1, unlocked: unlocked, equipped: equipped, at: Number(o.at) || 0 };
  } catch (e) {
    return { v: 1, unlocked: [], equipped: '', at: 0 };
  }
}

function outfitWrite(bag) {
  try {
    setVar('chat', VAR_OUTFIT, {
      v: 1,
      unlocked: Array.isArray(bag && bag.unlocked) ? bag.unlocked.slice() : [],
      equipped: clean(bag && bag.equipped ? bag.equipped : ''),
      at: Date.now(),
    });
  } catch (e) { swallow('invariant', '读写聊天变量', e); }
}

function outfitAuto(v) {
  if (v === undefined) {
    try { return readSettings().outfitAuto !== false; } catch (e) { return true; }
  }
  try {
    const S = readSettings();
    S.outfitAuto = !!v;
    writeSettings(S);
  } catch (e) { swallow('invariant', '读写聊天变量', e); }
  return !!v;
}

function outfitByBook() {
  return (OUTFIT_DB && OUTFIT_DB.byBook) ? OUTFIT_DB.byBook : {};
}

function outfitWanted(equippedOverride) {
  const out = {};
  if (!OUTFIT_DB) return out;
  const eqId = equippedOverride !== undefined ? clean(equippedOverride) : outfitRead().equipped;
  if (!eqId) return out;
  const it = OUTFIT_DB.map[eqId];
  if (!it || it.uid == null || !it.book) return out;
  out[it.book] = Object.create(null);
  out[it.book][it.uid] = 1;
  return out;
}

function outfitSync(opts) {
  return customWbSyncDomain(opts, function () { return outfitAuto(); }, outfitByBook, outfitWanted, '外观');
}

function outfitSyncSoon(opts) {
  const o = opts || {};
  try { if (OUTFIT_SYNC_T) clearTimeout(OUTFIT_SYNC_T); } catch (e) { OUTFIT_SYNC_T = 0; }
  OUTFIT_SYNC_T = setTimeout(function () {
    OUTFIT_SYNC_T = 0;
    try {
      const p = outfitSync(o);
      if (p && typeof p.catch === 'function') p.catch(function (e) { swallow('noisy', '同步外观开关', e); });
    } catch (e) { swallow('noisy', '同步外观开关', e); }
  }, 180);
  return { ok: true, queued: true };
}

function outfitIngest(perBook, doSync) {
  OUTFIT_DB = outfitBuild(perBook || []);
  if (doSync && OUTFIT_DB.total) outfitSyncSoon({});
  return outfitDbInfo();
}

function outfitTestMode() {
  try {
    if (typeof augTest === 'function') return !!augTest();
    const S = readSettings();
    return !!(S.gaiaTest || S.augTest);
  } catch (e) { return false; }
}

function outfitState() {
  const bag = outfitRead();
  const unlockedSet = Object.create(null);
  bag.unlocked.forEach(function (id) { unlockedSet[id] = 1; });
  const loaded = !!OUTFIT_DB;
  const testMode = outfitTestMode();
  let money = 0;
  try { money = Number(readLedger().money) || 0; } catch (e) { money = 0; }

  let unlockedCount = 0;
  let equippedItem = null;
  const items = loaded ? OUTFIT_DB.items.map(function (it) {
    const free = !(it.price > 0);
    const unlocked = free || !!unlockedSet[it.id];
    if (unlocked) unlockedCount += 1;
    const equipped = unlocked && bag.equipped === it.id;
    const row = {
      id: it.id,
      name: it.name,
      cat: it.cat || '',
      img: it.img || '',
      price: it.price || 0,
      desc: it.desc || '',
      free: free,
      unlocked: unlocked,
      equipped: equipped,
    };
    if (equipped) equippedItem = row;
    return row;
  }) : [];

  return {
    loaded: loaded,
    books: loaded ? OUTFIT_DB.books.slice() : [],
    total: loaded ? OUTFIT_DB.total : 0,
    unlockedCount: unlockedCount,
    equippedId: equippedItem ? equippedItem.id : '',
    equippedItem: equippedItem,
    testMode: testMode,
    wbAuto: outfitAuto(),
    money: money,
    items: items,
  };
}

function outfitUnlock(id, opts) {
  const key = clean(id);
  if (!OUTFIT_DB || !OUTFIT_DB.map[key]) return { ok: false, msg: '未找到该装扮条目' };
  const it = OUTFIT_DB.map[key];
  const o = opts || {};
  const bag = outfitRead();
  const already = !(it.price > 0) || bag.unlocked.indexOf(key) >= 0;
  if (already) {
    if (o.autoEquip !== false) {
      bag.equipped = key;
      outfitWrite(bag);
      outfitSyncSoon({});
    }
    return { ok: true, already: true, item: it, price: 0, rawPrice: it.price || 0, saved: 0, state: outfitState() };
  }

  const testMode = outfitTestMode();
  const rawPrice = Math.max(0, Math.round(Number(it.price) || 0));
  let finalPrice = testMode ? 0 : rawPrice;
  let saved = 0;
  let usedRate = 0;

  if (!testMode && rawPrice > 0) {
    const reqRate = o.couponRate ? Number(o.couponRate) : 0;
    if (reqRate && typeof couponPreview === 'function') {
      const cp = couponPreview(rawPrice, reqRate);
      if (!cp.ok) return { ok: false, msg: cp.msg || '折扣券不可用' };
      finalPrice = cp.final;
      saved = cp.saved;
      usedRate = cp.used ? cp.rate : 0;
    }
    const L = readLedger();
    if (L.money < finalPrice) {
      return { ok: false, msg: '资金不足：需要 ' + fmtMoney(finalPrice) + ' CR，持有 ' + fmtMoney(L.money) + ' CR' };
    }
    const commit = function () {
      L.money = Math.max(0, Math.round((L.money - finalPrice) * 100) / 100);
      writeLedger(L);
      if (usedRate && typeof couponConsume === 'function') couponConsume(usedRate, saved);
      if (bag.unlocked.indexOf(key) < 0) bag.unlocked.push(key);
      if (o.autoEquip !== false) bag.equipped = key;
      outfitWrite(bag);
    };
    if (typeof batchVars === 'function') batchVars('chat', commit);
    else commit();
  } else {
    if (bag.unlocked.indexOf(key) < 0) bag.unlocked.push(key);
    if (o.autoEquip !== false) bag.equipped = key;
    outfitWrite(bag);
  }

  outfitSyncSoon({});
  try { if (typeof syncFab === 'function') syncFab(); } catch (e) { swallow('noisy', '摆放浮窗', e); }

  return {
    ok: true,
    item: it,
    price: finalPrice,
    rawPrice: rawPrice,
    saved: saved,
    couponRate: usedRate,
    testMode: testMode,
    state: outfitState(),
  };
}

function outfitEquip(id) {
  const key = clean(id);
  const bag = outfitRead();
  if (!key) {
    bag.equipped = '';
    outfitWrite(bag);
    outfitSyncSoon({});
    return { ok: true, equipped: '', item: null, state: outfitState() };
  }
  if (!OUTFIT_DB || !OUTFIT_DB.map[key]) return { ok: false, msg: '未找到该装扮条目' };
  const it = OUTFIT_DB.map[key];
  const unlocked = !(it.price > 0) || bag.unlocked.indexOf(key) >= 0;
  if (!unlocked) return { ok: false, needUnlock: true, msg: '请先花费 CR 解锁该装扮' };
  bag.equipped = key;
  outfitWrite(bag);
  outfitSyncSoon({});
  return { ok: true, equipped: key, item: it, state: outfitState() };
}

async function outfitEnsure(opts) {
  const force = !!(opts && opts.force);
  if (!force && OUTFIT_DB) {
    const needAuto = typeof customWbNeedsRefresh === 'function' && customWbNeedsRefresh(OUTFIT_DB.books);
    if (!needAuto) return { ok: true, cached: true, db: outfitDbInfo(), state: outfitState() };
  }
  const r = await customWbEnsure({ force: force, syncScope: 'outfit' });
  if (!r || !r.ok) return { ok: false, msg: (r && r.msg) || '尚未载入个人定制世界书', need: !!(r && r.need), state: outfitState() };
  return { ok: true, cached: !!r.cached, db: outfitDbInfo(), state: outfitState() };
}

const outfitApi = {
  state: outfitState,
  db: outfitDbInfo,
  ensure: outfitEnsure,
  unlock: outfitUnlock,
  equip: outfitEquip,
  unequip: function () { return outfitEquip(''); },
  sync: outfitSync,
  syncSoon: outfitSyncSoon,
  allOff: function () { return outfitSync({ allOff: true, force: true }); },
  auto: outfitAuto,
};
