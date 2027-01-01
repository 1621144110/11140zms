const ZH_COLLATOR = typeof Intl !== 'undefined' && Intl.Collator
  ? new Intl.Collator('zh')
  : { compare: (a, b) => String(a).localeCompare(String(b), 'zh') };

function isUnitEntry(e) {
  if (!e) return false;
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
  const baseForms = ['原版'].concat(FORM_SUFFIXES);
  const baseFormSet = new Set(baseForms);
  const extraFormSet = new Set();

  const workSet = new Set();
  const typeSet = new Set();
  const rankSet = new Set();
  const workTypeSets = Object.create(null);
  const workRankSets = Object.create(null);
  const famMap = new Map();
  const byName = new Map();
  const byUid = new Map();
  const baseUnits = [];
  const hay = new Array(units.length);
  const py = new Array(units.length);
  const pyCache = new Map();
  const pyCached = s => {
    let v = pyCache.get(s);
    if (!v) { v = pyOf(s); pyCache.set(s, v); }
    return v;
  };

  let formUnitCount = 0;
  for (let i = 0; i < units.length; i++) {
    const u = units[i];
    u.i = i;
    u._isBase = false;
    workSet.add(u.work);
    typeSet.add(u.type);
    if (u.rank) rankSet.add(u.rank);
    if (u.form && !baseFormSet.has(u.form)) extraFormSet.add(u.form);
    if (u.form === '原版') {
      u._isBase = true;
      baseUnits.push(u);
      if (!workTypeSets[u.work]) workTypeSets[u.work] = new Set();
      workTypeSets[u.work].add(u.type);
      if (u.rank) {
        if (!workRankSets[u.work]) workRankSets[u.work] = new Set();
        workRankSets[u.work].add(u.rank);
      }
    }
    else formUnitCount++;

    const key = u.work + '|' + u.family;
    u._famKey = key;
    let fam = famMap.get(key);
    if (!fam) {
      fam = { key: key, name: u.family, work: u.work, forms: [], sharedEntry: null };
      famMap.set(key, fam);
    }
    if (!fam.sharedEntry && u.sharedEntry) fam.sharedEntry = u.sharedEntry;
    fam.forms.push(i);

    if (u.name != null && !byName.has(u.name)) byName.set(u.name, u);
    if (u.uid != null && !byUid.has(u.uid)) byUid.set(u.uid, u);

    hay[i] = (u.name + ' ' + u.work + ' ' + u.family + ' ' + (u.form && u.form !== '原版' ? u.form + ' ' : '')
      + u.type + ' ' + u.sub + ' ' + (u.rank || '') + ' ' + (u.bg || '') + ' ' + (u.keys || []).join(' ')).toLowerCase();

    const n = pyOf(u.name), w = pyCached(u.work), f = pyCached(u.family);
    py[i] = {
      full: n.full + '|' + w.full + '|' + f.full,
      ini: n.ini + '|' + w.ini + '|' + f.ini,
    };
  }

  const extraForms = Array.from(extraFormSet).sort((a, b) => {
    if (a === '标准型') return -1;
    if (b === '标准型') return 1;
    return ZH_COLLATOR.compare(a, b);
  });
  const forms = baseForms.concat(extraForms);
  const formRank = new Map();
  for (let i = 0; i < forms.length; i++) formRank.set(forms[i], i);

  const families = Array.from(famMap.values());
  const famN = Object.create(null);
  const multiFamilies = [];

  for (let fi = 0; fi < families.length; fi++) {
    const f = families[fi];
    if (f.forms.length > 1) {
      f.forms.sort((a, b) => (formRank.get(units[a].form) ?? 9999) - (formRank.get(units[b].form) ?? 9999));
    }
    let hasOrig = false;
    let origPrice = null;
    let minPrice = Infinity;
    const formList = new Array(f.forms.length);
    const tagSet = new Set();
    for (let j = 0; j < f.forms.length; j++) {
      const u = units[f.forms[j]];
      formList[j] = u.form;
      if (u.form === '原版') hasOrig = true;
      if (origPrice == null && (u.form === '原版' || u.form === '标准型')) origPrice = u.price;
      if (u.price != null && u.price < minPrice) minPrice = u.price;
      tagSet.add(u.work + ' ' + u.family + ' ' + (u.form && u.form !== '原版' ? u.form + ' ' : '')
        + u.type + ' ' + u.sub + ' ' + (u.rank || '') + ' ' + u.bg + ' ' + (u.keys || []).join(' '));
    }
    // 无「原版」条目的纯形制家族：推举首位形制（优先标准型）进入默认列表，避免整族被隐藏
    if (!hasOrig && f.forms.length) {
      const rep = units[f.forms[0]];
      if (rep && !rep._isBase) {
        rep._isBase = true;
        baseUnits.push(rep);
        if (!workTypeSets[rep.work]) workTypeSets[rep.work] = new Set();
        workTypeSets[rep.work].add(rep.type);
        if (rep.rank) {
          if (!workRankSets[rep.work]) workRankSets[rep.work] = new Set();
          workRankSets[rep.work].add(rep.rank);
        }
      }
    }
    f.price = origPrice != null ? origPrice : (minPrice < Infinity ? minPrice : null);
    f.formList = formList;
    f.tags = Array.from(tagSet).join(' ').toLowerCase();
    famN[f.key] = f.forms.length;
    // 各形制独立保留自身 hay，避免搜索特定形制时误命中标准型/原版
    if (formList.length > 1 || formList[0] !== '原版') multiFamilies.push(f);
  }
  multiFamilies.sort((a, b) => (a.price == null ? Infinity : a.price) - (b.price == null ? Infinity : b.price));

  const works = Array.from(workSet).sort(ZH_COLLATOR.compare);
  const types = Array.from(typeSet).sort(ZH_COLLATOR.compare);
  const sortRanks = arr => {
    const order = (typeof ELITE_RANKS !== 'undefined' && Array.isArray(ELITE_RANKS)) ? ELITE_RANKS : [];
    return arr.slice().sort((a, b) => {
      const ia = order.indexOf(a), ib = order.indexOf(b);
      if (ia >= 0 && ib >= 0) return ia - ib;
      if (ia >= 0) return -1;
      if (ib >= 0) return 1;
      return ZH_COLLATOR.compare(a, b);
    });
  };
  const ranks = sortRanks(Array.from(rankSet));
  const typesByWork = Object.create(null);
  const ranksByWork = Object.create(null);
  for (let wi = 0; wi < works.length; wi++) {
    const wk = works[wi];
    typesByWork[wk] = workTypeSets[wk] ? Array.from(workTypeSets[wk]).sort(ZH_COLLATOR.compare) : [];
    ranksByWork[wk] = workRankSets[wk] ? sortRanks(Array.from(workRankSets[wk])) : [];
  }

  for (let i = 0; i < units.length; i++) {
    units[i]._formN = famN[units[i]._famKey] || 1;
  }

  /* 预排序池 + 按作品倒排索引：searchIndex 查询时零 .sort()，翻页与筛选达百倍提速 */
  const rankOrd = u => {
    const idx = ELITE_RANKS.indexOf(u && u.rank ? u.rank : '');
    return idx >= 0 ? idx : -1;
  };
  const cmpRankDesc = (a, b) => {
    const rd = rankOrd(b) - rankOrd(a);
    if (rd !== 0) return rd;
    const pd = (b.price || 0) - (a.price || 0);
    if (pd !== 0) return pd;
    return ZH_COLLATOR.compare(a.name, b.name);
  };
  const makeSorted = arr => {
    const byRank = arr.slice().sort(cmpRankDesc);
    return {
      'price-asc': arr.slice().sort((a, b) => a.price - b.price),
      'price-desc': arr.slice().sort((a, b) => b.price - a.price),
      'rank-desc': byRank,
      'power-desc': byRank,
      'name': arr.slice().sort((a, b) => ZH_COLLATOR.compare(a.name, b.name)),
    };
  };
  const sortedBase = makeSorted(baseUnits);
  const sortedAll = makeSorted(units);

  const byWorkBase = Object.create(null);
  for (let wi = 0; wi < works.length; wi++) {
    byWorkBase[works[wi]] = { 'price-asc': [], 'price-desc': [], 'rank-desc': [], 'power-desc': [], 'name': [] };
  }
  const sortKeys = ['price-asc', 'price-desc', 'rank-desc', 'name'];
  for (let wi = 0; wi < works.length; wi++) {
    byWorkBase[works[wi]]['power-desc'] = byWorkBase[works[wi]]['rank-desc'];
  }
  for (let sk = 0; sk < sortKeys.length; sk++) {
    const sKey = sortKeys[sk];
    const arr = sortedBase[sKey];
    for (let i = 0; i < arr.length; i++) {
      const bucket = byWorkBase[arr[i].work];
      if (bucket) bucket[sKey].push(arr[i]);
    }
  }

  return {
    units: units, families: families, works: works, types: types, ranks: ranks, typesByWork: typesByWork, ranksByWork: ranksByWork, forms: forms, rules: rules,
    hay: hay, py: py, byName: byName, byUid: byUid,
    byFamilyKey: famMap, famN: famN, multiFamilies: multiFamilies,
    sortedBase: sortedBase, sortedAll: sortedAll, byWorkBase: byWorkBase,
    metaCounts: { familyCount: multiFamilies.length, formUnitCount: formUnitCount },
  };
}

/**
 * 按名字取单位——「拿名字找单位」这件事全项目有十几处（进货、编制、对战、
 * 关键词扫描），统一走这里。
 */
function unitInIndex(d, name) {
  if (!d || !Array.isArray(d.units)) return null;
  let hit = null;
  if (d.byName && typeof d.byName.get === 'function') hit = d.byName.get(name) || null;
  else hit = d.units.find(function (u) { return u.name === name; }) || null;
  if (!hit && typeof name === 'string' && name.indexOf('〔') >= 0 && typeof refitBaseName === 'function') {
    const base = refitBaseName(name);
    if (base && base !== name) {
      if (d.byName && typeof d.byName.get === 'function') hit = d.byName.get(base) || null;
      else hit = d.units.find(function (u) { return u.name === base; }) || null;
    }
  }
  return hit;
}

/** 名字在不在库里。同上，走表或走扫，语义一致。 */
function hasUnitInIndex(d, name) {
  return !!unitInIndex(d, name);
}

const _SKIN_DOT_RE = /[·・•∙⋅﹒．.‧]/g;
const _SKIN_BOUND_RE = /[·\-—–_/:：\s（(【\[]/g;
const _SKIN_WRAP_RE = /^[（(【\[\s·・•∙⋅﹒．.‧＿_\-\u2014\u2013/:：]+|[）)】\]\s]+$/g;
const _SKIN_TAIL_PRICE_RE = /[-—–_]{2,}\s*价格\s*[：:]?\s*[0-9][0-9,]*\s*$/;
const _OUTFIT_ENTRY_TAIL_RE = /(?:[·•・\-—–_:：\s\/]|^)代表换装索引\s*$/;

function _normSkinKey(s) {
  return clean(s).replace(_SKIN_DOT_RE, '·').toLowerCase();
}

/** 将「单位条目名·皮肤名」等皮肤条目里的图例链接归并到对应单位 */
function attachSkinImages(units, skinCands) {
  const byRaw = new Map();
  const byName = new Map();
  for (let i = 0; i < units.length; i += 1) {
    const u = units[i];
    u.skins = [];
    const rawBase = clean((u.rawName || '').replace(_SKIN_TAIL_PRICE_RE, ''));
    if (rawBase) {
      const rk = _normSkinKey(rawBase);
      if (rk && !byRaw.has(rk)) byRaw.set(rk, u);
    }
    const nk = _normSkinKey(u.name || '');
    if (nk) {
      if (!byName.has(nk)) byName.set(nk, u);
      else byName.set(nk, null);
    }
  }

  for (let i = 0; i < skinCands.length; i += 1) {
    const cand = skinCands[i];
    const norm = _normSkinKey(cand.name);
    if (!norm) continue;
    const bounds = [];
    _SKIN_BOUND_RE.lastIndex = 0;
    let bm;
    while ((bm = _SKIN_BOUND_RE.exec(norm))) {
      if (bm.index > 0) bounds.push(bm.index);
    }
    if (!bounds.length && !cand.ownerHint) continue;

    let target = null;
    let cutAt = -1;
    for (let bi = bounds.length - 1; bi >= 0; bi -= 1) {
      const pos = bounds[bi];
      const prefix = clean(norm.slice(0, pos));
      if (!prefix) continue;
      const u = byRaw.get(prefix);
      if (u) { target = u; cutAt = pos; break; }
    }
    if (!target) {
      for (let bi = bounds.length - 1; bi >= 0; bi -= 1) {
        const pos = bounds[bi];
        const prefix = clean(norm.slice(0, pos));
        if (!prefix) continue;
        const u = byName.get(prefix);
        if (u) { target = u; cutAt = pos; break; }
      }
    }
    if (!target && cand.ownerHint) {
      const ok = _normSkinKey(cand.ownerHint);
      const u = byName.get(ok) || byRaw.get(ok) || null;
      if (u) {
        target = u;
        cutAt = 0;
        if (ok) {
          let searchFrom = 0;
          while (searchFrom < norm.length) {
            const pos = norm.indexOf(ok, searchFrom);
            if (pos < 0) break;
            const after = pos + ok.length;
            if (after < norm.length && _SKIN_BOUND_RE.test(norm.charAt(after))) {
              _SKIN_BOUND_RE.lastIndex = 0;
              cutAt = after;
              break;
            }
            _SKIN_BOUND_RE.lastIndex = 0;
            searchFrom = pos + 1;
          }
        }
        if (!cutAt) {
          const lastDot = norm.lastIndexOf('·');
          if (lastDot > 0) cutAt = lastDot;
          else if (bounds.length) cutAt = bounds[bounds.length - 1];
        }
      }
    }
    if (!target || cutAt < 0) continue;

    const skinName = clean(cutAt > 0 ? cand.name.slice(cutAt) : cand.name).replace(_SKIN_WRAP_RE, '').trim();
    if (!skinName) continue;
    target.skins.push({
      name: skinName,
      imgs: cand.imgs.slice(),
      legend: cand.legend || '',
      uid: cand.uid,
      book: cand.book || '',
      entryName: cand.name,
    });
  }

  for (let i = 0; i < units.length; i += 1) {
    const u = units[i];
    const merged = [];
    const items = [];
    const seen = Object.create(null);
    const pushOne = function (url, label, kind, skinName) {
      if (!url) return;
      const key = url.replace(/#.*$/, '');
      if (seen[key]) return;
      seen[key] = 1;
      merged.push(url);
      items.push({
        url: url,
        label: label || '',
        kind: kind || 'base',
        skinName: skinName || '',
      });
    };
    const baseImgs = Array.isArray(u.imgs) ? u.imgs : [];
    for (let j = 0; j < baseImgs.length; j += 1) pushOne(baseImgs[j], '', 'base', '');
    for (let s = 0; s < u.skins.length; s += 1) {
      const sk = u.skins[s];
      for (let j = 0; j < sk.imgs.length; j += 1) pushOne(sk.imgs[j], sk.name, 'skin', sk.name);
    }
    u.imgs = merged;
    u.imgItems = items;
  }
}

/** 将独立的「……·代表换装索引」条目归并到对应单位的 u.outfitIndex（兼容主条目内嵌与独立蓝灯关闭条目） */
function attachOutfitIndexes(units, outfitCands) {
  if (!outfitCands || !outfitCands.length) return;
  const byRaw = new Map();
  const byName = new Map();
  for (let i = 0; i < units.length; i += 1) {
    const u = units[i];
    const rawBase = clean((u.rawName || '').replace(_SKIN_TAIL_PRICE_RE, ''));
    if (rawBase) {
      const rk = _normSkinKey(rawBase);
      if (rk && !byRaw.has(rk)) byRaw.set(rk, u);
    }
    const nk = _normSkinKey(u.name || '');
    if (nk) {
      if (!byName.has(nk)) byName.set(nk, u);
      else byName.set(nk, null);
    }
  }

  for (let i = 0; i < outfitCands.length; i += 1) {
    const cand = outfitCands[i];
    if (!cand || !Array.isArray(cand.list) || !cand.list.length) continue;
    let target = null;

    if (cand.ownerHint) {
      const ok = _normSkinKey(cand.ownerHint);
      target = byName.get(ok) || byRaw.get(ok) || null;
    }
    if (!target && cand.name) {
      const base = clean(cand.name.replace(_OUTFIT_ENTRY_TAIL_RE, ''));
      const nb = _normSkinKey(base);
      if (nb) {
        target = byRaw.get(nb) || byName.get(nb) || null;
        if (!target) {
          const parts = nb.split('·').map(clean).filter(Boolean);
          for (let pi = parts.length - 1; pi >= 0 && !target; pi -= 1) {
            target = byName.get(parts[pi]) || byRaw.get(parts[pi]) || null;
          }
        }
      }
    }
    if (!target) continue;

    const existing = Array.isArray(target.outfitIndex) ? target.outfitIndex : [];
    const seen = Object.create(null);
    const merged = [];
    for (let j = 0; j < existing.length; j += 1) {
      const nm = clean(existing[j]);
      if (!nm || seen[nm]) continue;
      seen[nm] = 1;
      merged.push(nm);
    }
    for (let j = 0; j < cand.list.length; j += 1) {
      const nm = clean(cand.list[j]);
      if (!nm || seen[nm]) continue;
      seen[nm] = 1;
      merged.push(nm);
    }
    target.outfitIndex = merged;
  }
}

/** 将「形制公共基座 / 共用设定」条目绑定到对应原型的全部形制单位，并补全缺失的公共摘要字段 */
function attachSharedBaseEntries(units, sharedCands) {
  if (!sharedCands || !sharedCands.length) return;
  const byWorkFam = new Map();
  const byFam = new Map();
  for (let i = 0; i < sharedCands.length; i += 1) {
    const c = sharedCands[i];
    if (!c || !c.family) continue;
    const fk = _normSkinKey(c.family);
    if (!fk) continue;
    if (c.work) {
      const wk = _normSkinKey(c.work) + '|' + fk;
      if (!byWorkFam.has(wk)) byWorkFam.set(wk, c);
    }
    if (!byFam.has(fk)) byFam.set(fk, c);
  }
  for (let i = 0; i < units.length; i += 1) {
    const u = units[i];
    if (!u || !u.family) continue;
    const fk = _normSkinKey(u.family);
    if (!fk) continue;
    const wk = u.work ? (_normSkinKey(u.work) + '|' + fk) : '';
    const cand = (wk && byWorkFam.get(wk)) || byFam.get(fk) || null;
    if (!cand) continue;
    u.sharedEntry = {
      name: cand.name,
      uid: cand.uid,
      book: cand.book || '',
      content: cand.content || '',
      family: cand.family || u.family || '',
    };
    if (!u.body && cand.body) u.body = cand.body;
    if (!u.bg && cand.bg) u.bg = cand.bg;
    if (!u.unique && cand.unique) u.unique = true;
    if (!u.org && cand.org) u.org = cand.org;
  }
}

/** 规范化改装目标名（去空白、小写、统一中点） */
function _normRefitTarget(s) {
  return _normSkinKey(s || '');
}

/** 拆分单位类型/子类型标签集合，供【XXX共同改装：】按单位类型命中 */
function _unitTypeTags(u) {
  const tags = Object.create(null);
  const addParts = function (raw) {
    const s = clean(raw || '');
    if (!s) return;
    tags[_normRefitTarget(s)] = 1;
    s.split(/[·•・/、，,\s（()）]+/).forEach(function (p) {
      const k = _normRefitTarget(p);
      if (k) tags[k] = 1;
    });
  };
  addParts(u.type);
  addParts(u.sub);
  return tags;
}

/**
 * 将独立关闭世界书条目中解析出的【XXX改装：】与【XXX共同改装：】挂载到匹配单位。
 * 规则：
 * - 【XXX改装：】精确匹配单单位 u.name（支持可选「作品/单位名」前缀消歧，并支持「、」「,」「，」「|」列举多个单位共用专属改装）
 * - 【XXX共同改装：】按 形制(u.family) / 单位类型(u.type, u.sub) / 兵种层级(u.rank) / IP作品(u.work) 挂载共享可选改装池；
 *   支持「、」「,」「，」「|」多目标并集（OR）、「/」「+」「·」多条件交集（AND）及「!」整块排除（如【震旦大兵、震旦姐妹共同改装：】、【震旦帝国/主战坦克、心灵终结/重型坦克/!河童悬浮坦克共同改装：】），
 *   选项行支持「| 排除=单位1,单位2」按单位过滤单个改装项（过滤后无可选改项的单选槽自动隐藏），
 *   且单单位专属槽位会自动覆盖共同改装中的同名槽位。
 *   （面板里每个命中单位依然各自独立选装、独立计费、独立生成变体）
 */
function attachExternalRefits(units, refitBlocks) {
  if (!refitBlocks || !refitBlocks.length || !units || !units.length) return;

  const matchSingleDim = function (m, k) {
    if (!k) return '';
    if (m.famKey && m.famKey === k) return 'family';
    if (m.typeTags[k]) return 'type';
    if (m.rankKey && m.rankKey === k) return 'rank';
    if (m.workKey && m.workKey === k) return 'work';
    return '';
  };

  const matchExcludeToken = function (m, rawToken) {
    const k = _normRefitTarget(rawToken);
    if (!k) return false;
    if (m.nameKey && m.nameKey === k) return true;
    return !!matchSingleDim(m, k);
  };

  const cloneSlotForUnit = function (sl, matchedBy, m, displayTarget) {
    const opts = [];
    const srcOpts = sl.options || [];
    for (let oi = 0; oi < srcOpts.length; oi += 1) {
      const o = srcOpts[oi];
      if (m && Array.isArray(o.exclude) && o.exclude.length) {
        let excluded = false;
        for (let ei = 0; ei < o.exclude.length; ei += 1) {
          if (matchExcludeToken(m, o.exclude[ei])) {
            excluded = true;
            break;
          }
        }
        if (excluded) continue;
      }
      opts.push({
        label: o.label,
        short: o.short,
        cost: o.cost,
        isDefault: !!o.isDefault,
        stats: o.stats || null,
        effect: o.effect || '',
      });
    }
    if (!opts.length) return null;
    if (sl.mode === 'single') {
      // 过滤后若只剩标配项（没有任何可改选项），自动隐藏该槽位
      const hasNonDefault = opts.some(function (o) { return !o.isDefault; });
      if (!hasNonDefault) return null;
      const hasDef = opts.some(function (o) { return o.isDefault; });
      if (!hasDef) {
        const zeroIdx = opts.findIndex(function (o) { return o.cost === 0; });
        opts[zeroIdx >= 0 ? zeroIdx : 0].isDefault = true;
      }
    }
    return {
      title: sl.title,
      slotKey: sl.slotKey || sl.title,
      mode: sl.mode,
      scope: sl.scope || 'unit',
      scopeTarget: displayTarget != null ? displayTarget : (sl.scopeTarget || ''),
      sourceLabel: sl.sourceLabel || '',
      matchedBy: matchedBy || (sl.scope === 'shared' ? 'shared' : 'unit'),
      options: opts,
    };
  };

  const bucketForDim = function (m, dim) {
    if (dim === 'family') return m.famSlots;
    if (dim === 'type' || dim === 'rank') return m.typeSlots;
    if (dim === 'work') return m.workSlots;
    return null;
  };

  const dimRank = { family: 3, type: 2, rank: 2, work: 1 };

  const unitMeta = units.map(function (u) {
    return {
      u: u,
      nameKey: _normRefitTarget(u.name),
      famKey: _normRefitTarget(u.family),
      workKey: _normRefitTarget(u.work),
      rankKey: _normRefitTarget(u.rank),
      typeTags: _unitTypeTags(u),
      unitSlots: Array.isArray(u.refits) ? u.refits.slice() : [],
      famSlots: [],
      typeSlots: [],
      workSlots: [],
      seenKeys: Object.create(null),
    };
  });
  for (let i = 0; i < unitMeta.length; i += 1) {
    const m = unitMeta[i];
    for (let j = 0; j < m.unitSlots.length; j += 1) {
      const sk = m.unitSlots[j].slotKey || m.unitSlots[j].title;
      if (sk) m.seenKeys[sk] = 1;
    }
  }

  const parseUnitTarget = function (raw) {
    let workFilter = '';
    let targetName = clean(raw);
    const slashAt = targetName.indexOf('/');
    if (slashAt > 0 && slashAt < targetName.length - 1) {
      workFilter = _normRefitTarget(targetName.slice(0, slashAt));
      targetName = clean(targetName.slice(slashAt + 1));
    }
    const tk = _normRefitTarget(targetName);
    return tk ? { workFilter: workFilter, tk: tk } : null;
  };

  const applyUnitTarget = function (spec, blk) {
    if (!spec) return 0;
    let hits = 0;
    for (let i = 0; i < unitMeta.length; i += 1) {
      const m = unitMeta[i];
      if (m.nameKey !== spec.tk) continue;
      if (spec.workFilter && m.workKey !== spec.workFilter) continue;
      hits += 1;
      for (let si = 0; si < blk.slots.length; si += 1) {
        const sl = cloneSlotForUnit(blk.slots[si], 'unit', m, blk.slots[si].scopeTarget);
        if (!sl || m.seenKeys[sl.slotKey]) continue;
        m.seenKeys[sl.slotKey] = 1;
        m.unitSlots.push(sl);
      }
    }
    return hits;
  };

  const parseSharedClause = function (rawClause) {
    const raw = clean(rawClause);
    if (!raw) return null;
    const hasNeg = /[!！]/.test(raw);
    const exactKey = hasNeg ? '' : _normRefitTarget(raw);
    const rawParts = raw.split(/[\/／+＋·•・]+/).map(clean).filter(Boolean);
    const includeDisplay = [];
    const includeKeys = [];
    const excludeKeys = [];
    for (let pi = 0; pi < rawParts.length; pi += 1) {
      const rp = rawParts[pi];
      if (/^[!！]/.test(rp)) {
        const ek = _normRefitTarget(rp.replace(/^[!！]+/, ''));
        if (ek) excludeKeys.push(ek);
      } else {
        const ik = _normRefitTarget(rp);
        if (ik) {
          includeKeys.push(ik);
          includeDisplay.push(rp);
        }
      }
    }
    if (!includeKeys.length && excludeKeys.length) {
      return { globalExcludeOnly: true, excludeKeys: excludeKeys };
    }
    if (!includeKeys.length) return null;
    return {
      globalExcludeOnly: false,
      exactKey: exactKey,
      includeKeys: includeKeys,
      excludeKeys: excludeKeys,
      display: excludeKeys.length ? includeDisplay.join('/') : raw,
      hasNeg: hasNeg,
    };
  };

  const matchSharedClause = function (m, clause, globalExcludes) {
    if (!clause || clause.globalExcludeOnly) return null;
    let bestDim = '';
    let isComposite = false;
    if (clause.exactKey) {
      const exactDim = matchSingleDim(m, clause.exactKey);
      if (exactDim) bestDim = exactDim;
    }
    if (!bestDim) {
      let allMatched = true;
      for (let pi = 0; pi < clause.includeKeys.length; pi += 1) {
        const dim = matchSingleDim(m, clause.includeKeys[pi]);
        if (!dim) {
          allMatched = false;
          break;
        }
        if (!bestDim || (dimRank[dim] || 0) > (dimRank[bestDim] || 0)) bestDim = dim;
      }
      if (!allMatched || !bestDim) return null;
      if (clause.includeKeys.length > 1 || clause.excludeKeys.length) isComposite = true;
    }
    const exAll = globalExcludes.length ? clause.excludeKeys.concat(globalExcludes) : clause.excludeKeys;
    for (let ei = 0; ei < exAll.length; ei += 1) {
      if (matchExcludeToken(m, exAll[ei])) return null;
    }
    if (globalExcludes.length) isComposite = true;
    return { dim: bestDim, tag: isComposite ? 'composite' : bestDim };
  };

  for (let bi = 0; bi < refitBlocks.length; bi += 1) {
    const blk = refitBlocks[bi];
    if (!blk || !blk.target || !Array.isArray(blk.slots) || !blk.slots.length) continue;

    if (blk.kind === 'unit') {
      // 先按完整目标名精确匹配；若未命中且含并集分隔符，再按「、」「,」「，」「|」拆分多单位共用专属
      const wholeHits = applyUnitTarget(parseUnitTarget(blk.target), blk);
      if (!wholeHits && /[、,，|｜]/.test(String(blk.target || ''))) {
        const parts = String(blk.target || '').split(/[、,，|｜]+/).map(clean).filter(Boolean);
        for (let pi = 0; pi < parts.length; pi += 1) {
          applyUnitTarget(parseUnitTarget(parts[pi]), blk);
        }
      }
      continue;
    }

    // shared: 先尝试单目标精确匹配（保护含「·」「/」「,」的完整名称）
    const rawTarget = String(blk.target || '');
    const hasNeg = /[!！]/.test(rawTarget);
    const tk = _normRefitTarget(rawTarget);
    if (!tk) continue;
    let exactHits = 0;
    if (!hasNeg) {
      for (let i = 0; i < unitMeta.length; i += 1) {
        const m = unitMeta[i];
        const dim = matchSingleDim(m, tk);
        if (!dim) continue;
        exactHits += 1;
        const bucket = bucketForDim(m, dim);
        for (let si = 0; si < blk.slots.length; si += 1) {
          const sl = cloneSlotForUnit(blk.slots[si], dim, m, blk.slots[si].scopeTarget);
          if (!sl || m.seenKeys[sl.slotKey]) continue;
          m.seenKeys[sl.slotKey] = 1;
          bucket.push(sl);
        }
      }
      if (exactHits > 0) continue;
    }

    // 按「、」「,」「，」「|」「｜」拆分为多组 OR 并集子句；每组内再按「/」「+」「·」做 AND 交集与「!」排除
    const rawClauses = rawTarget.split(/[、,，|｜]+/).map(clean).filter(Boolean);
    const clauses = [];
    const globalExcludes = [];
    for (let ci = 0; ci < rawClauses.length; ci += 1) {
      const parsed = parseSharedClause(rawClauses[ci]);
      if (!parsed) continue;
      if (parsed.globalExcludeOnly) {
        for (let ei = 0; ei < parsed.excludeKeys.length; ei += 1) globalExcludes.push(parsed.excludeKeys[ei]);
      } else {
        clauses.push(parsed);
      }
    }
    if (!clauses.length) continue;

    const anyExcluded = globalExcludes.length > 0 || clauses.some(function (c) { return c.excludeKeys.length > 0; });
    const cleanScopeTarget = (anyExcluded || clauses.length > 1)
      ? clauses.map(function (c) { return c.display; }).join('、')
      : null;

    for (let i = 0; i < unitMeta.length; i += 1) {
      const m = unitMeta[i];
      let bestMatch = null;
      for (let ci = 0; ci < clauses.length; ci += 1) {
        const hit = matchSharedClause(m, clauses[ci], globalExcludes);
        if (!hit) continue;
        if (!bestMatch || (dimRank[hit.dim] || 0) > (dimRank[bestMatch.dim] || 0)) {
          bestMatch = hit;
        }
      }
      if (!bestMatch) continue;
      const bucket = bucketForDim(m, bestMatch.dim);
      const matchedTag = clauses.length > 1 ? 'composite' : bestMatch.tag;
      for (let si = 0; si < blk.slots.length; si += 1) {
        const sl = cloneSlotForUnit(blk.slots[si], matchedTag, m, cleanScopeTarget);
        if (!sl || m.seenKeys[sl.slotKey]) continue;
        m.seenKeys[sl.slotKey] = 1;
        bucket.push(sl);
      }
    }
  }

  // 合并顺序：单单位专属 → 形制共同 → 单位类型/层级/组合共同 → IP共同
  // 单单位专属若与共同改装槽位同名，则专属槽位直接覆盖共同槽位
  for (let i = 0; i < unitMeta.length; i += 1) {
    const m = unitMeta[i];
    const unitTitles = Object.create(null);
    for (let j = 0; j < m.unitSlots.length; j += 1) {
      const t = _normRefitTarget(m.unitSlots[j].title);
      if (t) unitTitles[t] = 1;
    }
    const keepShared = function (sl) {
      const t = _normRefitTarget(sl.title);
      return !(t && unitTitles[t]);
    };
    m.u.refits = m.unitSlots.concat(
      m.famSlots.filter(keepShared),
      m.typeSlots.filter(keepShared),
      m.workSlots.filter(keepShared)
    );
  }
}

function buildIndex(entries, classMap) {
  const units = [];
  const rules = [];
  const skinCands = [];
  const outfitCands = [];
  const sharedCands = [];
  const refitBlocks = [];
  let curWork = '';

  for (const e of entries) {
    const name = clean(e.name);
    if (!isUnitEntry(e)) {
      // 正文为空的条目多半是章节标题，顺手记下当前作品，给后面的精简条目用
      const w = String(e.content || '').trim() ? '' : sectionWork(name);
      if (w) curWork = w;
      rules.push({ name: name, uid: e.uid });
      if (String(e.content || '').trim()) {
        const extRefits = typeof parseExternalRefitBlocks === 'function' ? parseExternalRefitBlocks(e.content) : [];
        if (extRefits.length) {
          for (let ri = 0; ri < extRefits.length; ri += 1) refitBlocks.push(extRefits[ri]);
          continue;
        }
      }
      if (name && String(e.content || '').trim()) {
        const sharedInfo = typeof parseSharedBaseEntry === 'function' ? parseSharedBaseEntry(e.content, name) : null;
        if (sharedInfo) {
          sharedCands.push({
            name: name,
            uid: e.uid,
            book: clean(e.book || ''),
            content: String(e.content || ''),
            family: sharedInfo.family,
            work: sharedInfo.work,
            body: sharedInfo.body,
            bg: sharedInfo.bg,
            unique: sharedInfo.unique,
            org: sharedInfo.org || null,
          });
          continue;
        }
        const outfitList = parseOutfitIndex(e.content);
        if (outfitList.length || _OUTFIT_ENTRY_TAIL_RE.test(name)) {
          if (outfitList.length) {
            outfitCands.push({
              name: name,
              ownerHint: extractSkinOwner(e.content),
              list: outfitList,
            });
          }
          continue;
        }
        const imgs = extractImages(e.content);
        const legend = extractRawLegend(e.content);
        const ownerHint = extractSkinOwner(e.content);
        skinCands.push({
          name: name,
          uid: e.uid,
          book: clean(e.book || ''),
          imgs: imgs,
          legend: legend,
          ownerHint: ownerHint,
        });
      }
      continue;
    }

    const u = parseUnit(e.content, name, curWork);
    if (u.price == null) {
      if (String(e.content || '').trim()) {
        const extRefits2 = typeof parseExternalRefitBlocks === 'function' ? parseExternalRefitBlocks(e.content) : [];
        if (extRefits2.length) {
          for (let ri = 0; ri < extRefits2.length; ri += 1) refitBlocks.push(extRefits2[ri]);
          continue;
        }
      }
      if (name && String(e.content || '').trim()) {
        const sharedInfo = typeof parseSharedBaseEntry === 'function' ? parseSharedBaseEntry(e.content, name) : null;
        if (sharedInfo) {
          sharedCands.push({
            name: name,
            uid: e.uid,
            book: clean(e.book || ''),
            content: String(e.content || ''),
            family: sharedInfo.family,
            work: sharedInfo.work,
            body: sharedInfo.body,
            bg: sharedInfo.bg,
            unique: sharedInfo.unique,
            org: sharedInfo.org || null,
          });
          continue;
        }
        const outfitList = Array.isArray(u.outfitIndex) && u.outfitIndex.length ? u.outfitIndex : parseOutfitIndex(e.content);
        if (outfitList.length || _OUTFIT_ENTRY_TAIL_RE.test(name)) {
          if (outfitList.length) {
            outfitCands.push({
              name: name,
              ownerHint: extractSkinOwner(e.content),
              list: outfitList,
            });
          }
          continue;
        }
        skinCands.push({
          name: name,
          uid: e.uid,
          book: clean(e.book || ''),
          imgs: Array.isArray(u.imgs) ? u.imgs : [],
          legend: u.baseLegend || '',
          ownerHint: extractSkinOwner(e.content),
        });
      }
      continue;
    }

    u.rawName = name;
    u.uid = e.uid;
    u.book = clean(e.book || '');
    u.enabled = e.enabled !== false;
    u.keys = (e.strategy && e.strategy.keys ? e.strategy.keys : []).map(clean).filter(Boolean);
    // AI 分类覆盖：只改「作品」，其余解析照旧。分类表按条目名索引，
    // 换书/改书后旧条目对不上就自然退回内建结果。
    if (classMap && Object.prototype.hasOwnProperty.call(classMap, u.name)) {
      const w = clean(classMap[u.name]);
      if (w) u.work = w;
    }
    units.push(u);
  }

  attachSkinImages(units, skinCands);
  attachOutfitIndexes(units, outfitCands);
  attachSharedBaseEntries(units, sharedCands);
  attachExternalRefits(units, refitBlocks);
  return assemble(units, rules);
}
