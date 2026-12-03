function isUnitEntry(e) {
  if (!e || e.enabled === false) return false;
  const nm = clean(e.name);
  const ct = String(e.content || '');
  if (DLC_RE.test(nm)) return true;
  // 名字被改过也不怕：正文有「单位类型 + 价格」就是单位条目
  if (UNIT_BODY_RE.test(ct)) return true;
  // 正文为空的条目是章节标题（例如「中古战锤----《绿皮》-----」），不是单位
  if (!ct.trim()) return false;
  // 剩下两种要求正文里有独立的「价格：」行，免得规则条目里随口提一句价格就被当成单位
  if (!PRICE_LINE_RE.test(ct)) return false;
  // 书系二的主流写法：条目名尾部带「---价格：N」
  if (COMMENT_PRICE_RE.test(nm)) return true;
  // 兜底：条目名带「分类：」前缀，正文又有单位特征段
  return TYPE_PREFIX_RE.test(nm) && UNIT_HINT_RE.test(ct);
}

// 章节标题条目 → 作品名。「战锤40k----《人类帝国》--------《星界军》」取最后一个《》，
// 「中古战锤----《绿皮》-----」也取《》；没有《》就取第一段。
function sectionWork(name) {
  const nm = clean(name);
  const guillemets = nm.match(/《([^》]{1,24})》/g);
  if (guillemets && guillemets.length) {
    const last = guillemets[guillemets.length - 1].replace(/[《》]/g, '');
    if (last) return last;
  }
  const head = nm.split(/[-—–_]{2,}/)[0];
  const t = clean(head);
  return t && t.length <= 24 ? t : '';
}

// 条目名拆解：[分类：]名字[---价格：N]
function splitEntryName(raw) {
  let full = clean(raw);
  let typePrefix = '';
  let commentPrice = null;

  const pm = full.match(/[-—–_]{2,}\s*价格\s*[：:]?\s*([0-9][0-9,]*)\s*$/);
  if (pm) {
    commentPrice = parseNum(pm[1]);
    full = clean(full.slice(0, pm.index));
  }
  full = full.replace(/[-—–_]{3,}\s*$/, '').trim();

  const tp = full.match(/^\s*([^：:\s]{1,12})\s*[：:]\s*(\S[\s\S]*)$/);
  if (tp) {
    typePrefix = clean(tp[1]);
    full = clean(tp[2]);
  }
  return { full: full, typePrefix: typePrefix, commentPrice: commentPrice };
}

function assemble(units, rules) {
  const forms = ['原版'].concat(FORM_SUFFIXES);
  units.forEach((u, i) => { u.i = i; });

  const works = Array.from(new Set(units.map(u => u.work))).sort((a, b) => a.localeCompare(b, 'zh'));
  const types = Array.from(new Set(units.map(u => u.type))).sort((a, b) => a.localeCompare(b, 'zh'));

  const famMap = new Map();
  units.forEach((u, i) => {
    const key = u.work + '|' + u.family;
    if (!famMap.has(key)) famMap.set(key, { key: key, name: u.family, work: u.work, forms: [] });
    famMap.get(key).forms.push(i);
  });

  const families = Array.from(famMap.values());
  for (const f of families) {
    f.forms.sort((a, b) => forms.indexOf(units[a].form) - forms.indexOf(units[b].form));
    const orig = f.forms.find(i => units[i].form === '原版');
    const prices = f.forms.map(i => units[i].price).filter(p => p != null);
    f.price = orig != null ? units[orig].price : (prices.length ? Math.min.apply(null, prices) : null);
    f.formList = f.forms.map(i => units[i].form);
    f.tags = Array.from(new Set(f.forms.map(i => {
      const u = units[i];
      return u.work + ' ' + u.family + ' ' + u.type + ' ' + u.sub + ' ' + (u.rank || '') + ' ' + u.bg + ' ' + (u.keys || []).join(' ');
    }))).join(' ').toLowerCase();
  }

  const hay = units.map(u =>
    (u.name + ' ' + u.work + ' ' + u.family + ' ' + u.type + ' ' + u.sub + ' ' + (u.rank || '') + ' '
      + (u.bg || '') + ' ' + (u.keys || []).join(' ')).toLowerCase()
  );

  /* 按名字 / 按 uid 的两张查找表。
     原来「拿名字找单位」全靠 units.find(...) 线性扫，而这个动作遍布进货、编制、
     对战、关键词扫描各处，几千个单位时一次点击要扫几遍。这里建一次表，后面 O(1)。

     两个刻意的保守选择：
     1. 同名只留第一条。units 里同一个名字可能有多条形制，原来的 find 返回的
        是最先出现的那条——Map 用 has 判一下就复刻了这个语义，不会悄悄换人。
     2. 只是「额外的索引」，units 数组本身一个字段都没动，所有按 units 遍历的
        旧代码照旧。真要回退，把这些 Map 从返回值里去掉即可。 */
  const byName = new Map();
  const byUid = new Map();
  units.forEach(u => {
    if (u.name != null && !byName.has(u.name)) byName.set(u.name, u);
    if (u.uid != null && !byUid.has(u.uid)) byUid.set(u.uid, u);
  });

  // 拼音索引：名称、作品、家族各存一份全拼与首字母。检索时只在查询串
  // 全是字母数字时才启用，中文查询完全走原来的 hay。
  const py = units.map(u => {
    const n = pyOf(u.name), w = pyOf(u.work), f = pyOf(u.family);
    return {
      full: n.full + '|' + w.full + '|' + f.full,
      ini: n.ini + '|' + w.ini + '|' + f.ini,
    };
  });

  return {
    units: units, families: families, works: works, types: types, forms: forms, rules: rules,
    hay: hay, py: py, byName: byName, byUid: byUid,
  };
}

/**
 * 按名字取单位——「拿名字找单位」这件事全项目有十几处（进货、编制、对战、
 * 关键词扫描），统一走这里。
 *
 * 索引里有 byName 就直接查表（O(1)）；没有就走原来的线性扫描。后者是给
 * 「手搓一份索引对象」的测试用的：那些对象没有 byName，行为必须与原来一致。
 * 表存在时不再回退线性扫——表是从 units 一次建成的，两者不会不同步，
 * 而每次找不到都全表扫一遍，正好把优化花掉（自定义单位就不在世界书里）。
 */
function unitInIndex(d, name) {
  if (!d || !Array.isArray(d.units)) return null;
  if (d.byName && typeof d.byName.get === 'function') return d.byName.get(name) || null;
  return d.units.find(function (u) { return u.name === name; }) || null;
}

/** 名字在不在库里。同上，走表或走扫，语义一致。 */
function hasUnitInIndex(d, name) {
  if (!d || !Array.isArray(d.units)) return false;
  if (d.byName && typeof d.byName.has === 'function') return d.byName.has(name);
  return d.units.some(function (u) { return u.name === name; });
}

function buildIndex(entries, classMap) {
  const units = [];
  const rules = [];
  let curWork = '';

  for (const e of entries) {
    const name = clean(e.name);
    if (!isUnitEntry(e)) {
      // 正文为空的条目多半是章节标题，顺手记下当前作品，给后面的精简条目用
      const w = String(e.content || '').trim() ? '' : sectionWork(name);
      if (w) curWork = w;
      rules.push({ name: name, uid: e.uid });
      continue;
    }

    const u = parseUnit(e.content, name, curWork);
    if (u.price == null) continue;

    u.uid = e.uid;
    u.keys = (e.strategy && e.strategy.keys ? e.strategy.keys : []).map(clean).filter(Boolean);
    // AI 分类覆盖：只改「作品」，其余解析照旧。分类表按条目名索引，
    // 换书/改书后旧条目对不上就自然退回内建结果。
    if (classMap && Object.prototype.hasOwnProperty.call(classMap, u.name)) {
      const w = clean(classMap[u.name]);
      if (w) u.work = w;
    }
    units.push(u);
  }

  return assemble(units, rules);
}
