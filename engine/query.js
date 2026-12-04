  let idx = null;
  /* v3.13.0：库可以有多本。wbList 是真正载入的书（按勾选顺序），wbName 只是展示用的
     标签——单本时就是书名，多本时是「甲 + 乙」。 */
  let wbList = [];
  let wbName = null;
  let pending = null;
  // 上次在「结算校验」页选定的库；启动时优先用它，但读不到就退回自动探测
  let forcedWbs = (function () {
    try { return wbNameList(readSettings()); } catch (e) { return []; }
  })();

  async function inspectBook(name) {
    const got = await readBook(name);
    if (!got.ok) return got;
    const list = got.list;
    let hits = 0;
    for (const e of list) if (isUnitEntry(e)) hits++;
    if (!hits) return { ok: false, error: '世界书「' + clean(name) + '」里没有单位条目（共 ' + list.length + ' 条）' };
    return { ok: true, list: list, used: got.used };
  }

  async function load(opt) {
    const o = opt || {};
    const wanted = Array.isArray(o.names)
      ? wbNameList({ worldbooks: o.names })
      : (clean(o.name) ? [clean(o.name)] : forcedWbs);
    let books = [];
    let entries = [];
    if (wanted.length) {
      const results = wanted.length === 1
        ? [await inspectBook(wanted[0])]
        : await Promise.all(wanted.map(inspectBook));
      for (let i = 0; i < results.length; i += 1) {
        const got = results[i];
        if (!got.ok) {
          if (o.strict) throw new Error(got.error);
          // 上次选的库里有一本没了，静默退回自动探测，别把界面卡死
          books = []; entries = [];
          break;
        }
        // 书名读通了就用规范名，下次刷新不用再猜
        books.push(clean(got.used) || wanted[i]);
        entries = entries.concat(got.list);
      }
    }
    if (!books.length) {
      const picked = await findRecruitWorldbook();
      books = [picked.name];
      entries = picked.list;
    }
    wbList = books;
    wbName = wbLabel(books);
    idx = buildIndex(entries, classMapForList(books));
    if (!idx.units.length) throw new Error('世界书「' + wbName + '」里没有解析出可招募单位');
    try { writeSettings(Object.assign({}, readSettings(), { worldbooks: books.slice(), worldbook: books[0] || '' })); } catch(e){ swallow('invariant', '读写设置', e); }
    return idx;
  }

  function sources() {
    const safe = fn => { try { return fn(); } catch (e) { return null; } };
    const uniq = arr => {
      const s = new Set(), o = [];
      (arr || []).forEach(x => { const v = clean(x); if (v && !s.has(v)) { s.add(v); o.push(v); } });
      return o.sort(ZH_COLLATOR.compare);
    };
    const cb = safe(() => getCharWorldbookNames('current')) || {};
    const global = uniq(safe(() => getGlobalWorldbookNames()) || []);
    const books = uniq(global
      .concat(safe(() => getWorldbookNames()) || [])
      .concat(safe(() => getLorebooks()) || []));
    const savedList = wbNameList(readSettings());
    return {
      global: global,
      char: uniq([cb.primary].concat(cb.additional || [])),
      all: books,
      chat: clean(safe(() => getChatWorldbookName('current'))),
      current: wbName || '',
      currentList: wbList.slice(),
      saved: savedList.join(' + '),
      savedList: savedList,
      currentIsGlobal: wbList.length > 0 && wbList.every(n => global.indexOf(n) >= 0),
    };
  }

  async function switchWorldbook(names) {
    const wanted = Array.isArray(names)
      ? wbNameList({ worldbooks: names })
      : [clean(names)].filter(Boolean);
    if (!wanted.length) return { ok: false, error: '请先选择一个世界书' };
    const same = wanted.length === wbList.length && wanted.every((n, i) => n === wbList[i]);
    if (same && idx) return { ok: true, meta: meta(), unchanged: true };
    const books = [];
    let entries = [];
    const results = wanted.length === 1
      ? [await inspectBook(wanted[0])]
      : await Promise.all(wanted.map(inspectBook));
    for (let i = 0; i < results.length; i += 1) {
      const got = results[i];
      if (!got.ok) return { ok: false, error: got.error };
      books.push(clean(got.used) || wanted[i]);
      entries = entries.concat(got.list);
    }
    const next = buildIndex(entries, classMapForList(books));
    if (!next.units.length) {
      return { ok: false, error: (books.length > 1 ? '这些世界书' : '「' + books[0] + '」') + '里没有解析出可招募单位' };
    }
    idx = next;
    wbList = books;
    wbName = wbLabel(books);
    forcedWbs = books.slice();
    pending = null;
    lastError = null;
    retryAt = 0;
    try { writeSettings(Object.assign({}, readSettings(), { worldbooks: books.slice(), worldbook: books[0] || '' })); } catch(e){ swallow('invariant', '读写设置', e); }
    return { ok: true, meta: meta() };
  }

  function ensure() {
    if (idx) return Promise.resolve(idx);
    if (!pending) {
      pending = load().then(v => { pending = null; return v; }, e => { pending = null; throw e; });
    }
    return pending;
  }

  let lastError = null;
  let retryAt = 0;
  let retryGap = 2000;

  async function ready(opt) {
    const o = opt || {};
    if (idx) return { ok: true, meta: meta() };
    if (!o.force && Date.now() < retryAt) {
      return { ok: false, error: lastError ? String(lastError.message || lastError) : '索引尚未就绪', retryIn: retryAt - Date.now() };
    }
    try {
      await ensure();
      lastError = null;
      retryGap = 2000;
      return { ok: true, meta: meta() };
    } catch (e) {
      lastError = e;
      retryAt = Date.now() + retryGap;
      retryGap = Math.min(retryGap * 2, 30000);
      return { ok: false, error: String(e && e.message ? e.message : e), retryIn: retryGap };
    }
  }

  function diagnose() {
    return {
      version: VERSION,
      loaded: !!idx,
      worldbook: wbName,
      sources: sources(),
      lastError: lastError ? String(lastError.message || lastError) : '',
      scanned: lastError && lastError.zbScanned ? lastError.zbScanned : [],
      candidates: lastError && lastError.zbCandidates ? lastError.zbCandidates : [],
    };
  }

  function exportDiagnostics() {
    const base = diagnose();
    const caps = capabilities();
    const stores = {};
    for (const k of Object.keys(STORE_SCHEMA)) {
      stores[k] = { ver: storeVer(k), note: STORE_SCHEMA[k].note || '' };
    }
    const errs = errStats();
    return {
      at: new Date().toISOString(),
      version: VERSION,
      index: {
        loaded: base.loaded,
        worldbook: base.worldbook,
        sources: base.sources,
        lastError: base.lastError,
        scanned: base.scanned,
        candidates: base.candidates,
      },
      host: caps,
      lifecycle: lifecycleStats(),
      errors: errs,
      stores: stores,
      verdict: (function () {
        if (!base.loaded) return '索引还没就绪' + (base.lastError ? '：' + base.lastError : '（世界书可能没绑定）');
        if (!caps.context.available) return '拿不到酒馆上下文，注入与变量都走不了主路';
        if (errs.byKind.invariant > 0) return '有 ' + errs.byKind.invariant + ' 次数据不变量破坏，先看 errors.recent';
        if (!caps.context.setExtensionPrompt) return '宿主没给 setExtensionPrompt，摘要只能走助手注入的退路';
        return '未发现阻断性问题';
      })(),
    };
  }

  function search(opt) {
    return searchIndex(must(), opt);
  }

  function must() {
    if (!idx) throw new Error('索引尚未就绪，请稍候再试');
    return idx;
  }

  /* ---------- 查询（O(1) 索引直查） ---------- */
  function meta() {
    const d = must();
    const mc = d.metaCounts;
    return {
      version: VERSION,
      worldbook: wbName,
      worldbooks: wbList.slice(),
      unitCount: d.units.length,
      familyCount: mc ? mc.familyCount : d.families.filter(hasFamilyForms).length,
      formUnitCount: mc ? mc.formUnitCount : d.units.filter(u => u.form !== '原版').length,
      ruleCount: d.rules.length,
      works: d.works,
      types: d.types,
      forms: d.forms,
    };
  }

  function detail(i) {
    const d = must();
    const u = d.units[i];
    if (!u) throw new Error('条目不存在');

    const fKey = u._famKey || (u.work + '|' + u.family);
    const fam = d.byFamilyKey ? d.byFamilyKey.get(fKey) : d.families.find(f => f.key === fKey);
    const formRow = slot => {
      const x = d.units[slot];
      return {
        name: x.form, available: true, entryIndex: slot, unitName: x.name,
        type: x.type, price: x.price, power: x.power,
      };
    };
    const forms = fam
      ? d.forms.map(fn => {
          const slot = fam.forms.find(x => d.units[x].form === fn);
          return slot == null
            ? { name: fn, available: false, entryIndex: null, unitName: '', type: '', price: null, power: null }
            : formRow(slot);
        })
      : [formRow(i)];

    const warRes = typeof gaiaWarApplyStats === 'function'
      ? gaiaWarApplyStats(u.stats, u.power)
      : { basePower: u.power, power: u.power, stats: u.stats, bonusMap: {} };

    return {
      i: i,
      name: u.name, work: u.work, form: u.form, family: u.family,
      type: u.type, sub: u.sub, rank: u.rank || '', price: u.price, basePower: u.power, power: warRes.power,
      powerBreakdown: typeof calcUnitPowerBreakdown === 'function' ? calcUnitPowerBreakdown(warRes.stats) : null,
      baseStats: u.stats, stats: warRes.stats, warBonus: warRes.bonusMap,
      body: u.body, bg: u.bg,
      keys: atomicKeys(u),
      keysNeeded: activationKeys(u),
      content: u.content,
      imgs: u.imgs || [],
      forms: forms,
    };
  }

  /** 按单位名称查详情（优先当前世界书条目；找不到时回落自定义单位与编制/军团摘要）。 */
  function detailByName(name) {
    const nm = String(name || '').trim();
    if (!nm) throw new Error('单位名称为空');
    let d = null;
    try { d = must(); } catch (e) { d = null; }
    if (d) {
      const u = unitInIndex(d, nm);
      if (u) return detail(u.i);
    }
    const cu = typeof customUnitDef === 'function' ? customUnitDef(nm) : null;
    if (cu && typeof unitCalc === 'function') {
      const calc = unitCalc(cu);
      const test = typeof gaiaTestMode === 'function' ? gaiaTestMode() : false;
      const sc = typeof unitScaleDef === 'function' ? unitScaleDef(cu.scale) : null;
      const th = typeof unitThemeDef === 'function' ? unitThemeDef(cu.theme) : null;
      const tr = typeof unitTierDef === 'function' ? unitTierDef(cu.tier) : null;
      const rNames = (cu.roles || []).map(function (id) {
        const rd = typeof unitRoleDef === 'function' ? unitRoleDef(id) : null;
        return rd ? rd.name : '';
      }).filter(Boolean);
      const tagsText = (cu.tags || []).map(function (t) {
        return '· ' + t.name + (t.desc ? '：' + t.desc : '');
      }).join('\n');
      const linkNotes = [];
      if (cu.linkGun && typeof unitGunLinkInfo === 'function') {
        const gi = unitGunLinkInfo();
        if (gi && gi.line) linkNotes.push(gi.line);
      }
      if (cu.linkGaia && typeof unitGaiaLinkInfo === 'function') {
        const gai = unitGaiaLinkInfo();
        if (gai && gai.line) linkNotes.push(gai.line);
      }
      const fullParts = [
        tagsText ? '【特性与词条】\n' + tagsText : '',
        linkNotes.length ? '【横向联动】\n' + linkNotes.join('\n') : '',
      ].filter(Boolean);
      return {
        i: null, custom: true,
        name: cu.name, work: cu.origin || '自建编制', form: '原版', family: '',
        type: '自定义单位', sub: [sc && sc.name, th && th.name].filter(Boolean).join(' · '),
        rank: tr ? tr.name : '',
        price: test ? 0 : calc.price, basePower: calc.basePower, power: calc.power,
        powerBreakdown: { off: calc.off, def: calc.def, mainDpm: calc.mainDpm, mainDpmStat: '' },
        baseStats: calc.baseStats, stats: calc.stats, warBonus: calc.warBonus,
        body: rNames.join(' / '),
        bg: [cu.cry, cu.bio].filter(Boolean).join('\n\n') || '（暂无自定义背景介绍，可在「自定义单位」页补充）',
        keys: [], keysNeeded: [],
        content: fullParts.join('\n\n'),
        imgs: [], forms: [],
      };
    }
    const L = readLedger();
    const have = Number(L.roster[nm]) || 0;
    const S = readLegions();
    const assigned = S.list
      .map(function (lg) {
        const row = (lg.rows || []).find(function (r) { return r.name === nm; });
        return row ? ((lg.name || '未命名军团') + ' ×' + row.qty + (lg.leader === nm ? '（团长）' : '')) : '';
      })
      .filter(Boolean);
    const briefLines = [
      '当前已激活的世界书中未收录「' + nm + '」的原始设定条目（可能来自已切换的世界书或手动编入）。',
      '当前编制持有：' + have + ' 个',
    ];
    if (assigned.length) briefLines.push('所属军团：' + assigned.join('、'));
    return {
      i: null, missing: true,
      name: nm, work: '当前世界书未收录', form: '原版', family: '',
      type: '未知', sub: have ? ('持有 ×' + have) : '', rank: '',
      price: 0, basePower: 0, power: 0, powerBreakdown: null,
      baseStats: {}, stats: {}, warBonus: {}, body: '',
      bg: briefLines.join('\n'),
      keys: [], keysNeeded: [], content: '', imgs: [], forms: [],
    };
  }

  function hasFamilyForms(f) {
    return f.formList.length > 1 || f.formList[0] !== '原版';
  }

  function families(opt) {
    const d = must();
    const o = opt || {};
    const kw = String(o.q || '').trim().toLowerCase();
    const work = o.work || '';
    const pageSize = clamp(Number(o.pageSize) || 30, 1, 200);
    const page = Math.max(0, Math.floor(Number(o.page) || 0));
    const wantStart = page * pageSize;
    const wantEnd = wantStart + pageSize;

    const src = d.multiFamilies || d.families.filter(hasFamilyForms)
      .sort((a, b) => (a.price == null ? Infinity : a.price) - (b.price == null ? Infinity : b.price));

    let total = 0;
    let pageFams;
    if (!work && !kw) {
      total = src.length;
      const start = Math.min(wantStart, total);
      pageFams = src.slice(start, start + pageSize);
    } else {
      pageFams = [];
      for (let i = 0; i < src.length; i++) {
        const f = src[i];
        if (work && f.work !== work) continue;
        if (kw && f.tags.indexOf(kw) < 0) continue;
        if (total >= wantStart && total < wantEnd) pageFams.push(f);
        total++;
      }
    }

    const start = Math.min(wantStart, total);
    return {
      total: total,
      offset: start,
      items: pageFams.map(f => ({
        key: f.key, name: f.name, work: f.work, price: f.price, forms: f.formList,
      })),
    };
  }

  function familyByKey(key) {
    const d = must();
    const f = d.byFamilyKey ? d.byFamilyKey.get(key) : d.families.find(x => x.key === key);
    if (!f) return null;
    return {
      key: f.key,
      name: f.name,
      work: f.work,
      price: f.price,
      forms: f.forms.map(i => {
        const u = d.units[i];
        return { name: u.form, type: u.type, price: u.price, power: u.power, entryIndex: i, unitName: u.name };
      }),
    };
  }
