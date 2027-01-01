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
    let refitHits = 0;
    for (const e of list) {
      if (isUnitEntry(e)) hits++;
      else if (typeof parseExternalRefitBlocks === 'function' && parseExternalRefitBlocks(e.content).length) refitHits++;
    }
    if (!hits && !refitHits) return { ok: false, error: '世界书「' + clean(name) + '」里没有单位或改装条目（共 ' + list.length + ' 条）' };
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
    try { recruitWbSyncSoon({}); } catch(e){ swallow('noisy', '同步招募世界书开关', e); }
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
    try { recruitWbSyncSoon({}); } catch(e){ swallow('noisy', '同步招募世界书开关', e); }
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
      ranks: d.ranks || [],
      typesByWork: d.typesByWork || {},
      ranksByWork: d.ranksByWork || {},
      forms: d.forms,
    };
  }

  function detail(i, opt) {
    const d = must();
    const u = d.units[i];
    if (!u) throw new Error('条目不存在');

    const fKey = u._famKey || (u.work + '|' + u.family);
    const fam = d.byFamilyKey ? d.byFamilyKey.get(fKey) : d.families.find(f => f.key === fKey);
    const formRow = slot => {
      const x = d.units[slot];
      return {
        name: x.form, available: true, entryIndex: slot, unitName: x.name,
        type: x.type, sub: x.sub || '', rank: x.rank || '', unique: !!x.unique,
        price: x.price, power: x.power,
        img: (x.imgs && x.imgs.length) ? x.imgs[0] : '',
      };
    };
    const forms = fam && fam.forms.length
      ? fam.forms.map(formRow)
      : [formRow(i)];

    const refOpt = opt && typeof opt === 'object' ? opt : null;
    const ref = typeof refitCalc === 'function' ? refitCalc(u, refOpt ? refOpt.picks : null) : null;
    const warRes = ref
      ? { basePower: ref.basePower, power: ref.power, stats: ref.stats, bonusMap: ref.warBonus }
      : (typeof gaiaWarApplyStats === 'function'
        ? gaiaWarApplyStats(u.stats, u.power)
        : { basePower: u.power, power: u.power, stats: u.stats, bonusMap: {} });

    const activeKey = (refOpt && refOpt.variantKey) ? refOpt.variantKey : (ref ? ref.key : u.name);

    return {
      i: i,
      name: activeKey,
      baseName: u.name,
      work: u.work, form: u.form, family: u.family,
      type: u.type, sub: u.sub, rank: u.rank || '', unique: !!u.unique, org: u.org || null,
      basePrice: u.price,
      price: ref ? ref.price : u.price,
      origPower: u.power,
      basePower: warRes.basePower,
      power: warRes.power,
      powerBreakdown: ref ? ref.powerBreakdown : (typeof calcUnitPowerBreakdown === 'function' ? calcUnitPowerBreakdown(warRes.stats) : null),
      baseStats: u.stats, stats: warRes.stats, ratings: Array.isArray(u.ratings) ? u.ratings : [], warBonus: warRes.bonusMap,
      refits: Array.isArray(u.refits) ? u.refits : [],
      isRefit: !!(ref && ref.isRefit),
      refitKey: activeKey,
      refitPicks: ref ? ref.picks : {},
      refitCost: ref ? ref.refitCost : 0,
      refitSummary: ref ? ref.summary : '',
      refitBonus: ref ? ref.refitBonus : {},
      body: u.body, bg: u.bg,
      keys: atomicKeys(u),
      keysNeeded: activationKeys(u),
      content: u.content,
      sharedEntry: u.sharedEntry ? {
        name: u.sharedEntry.name,
        uid: u.sharedEntry.uid,
        book: u.sharedEntry.book || '',
        content: u.sharedEntry.content || '',
      } : null,
      imgs: u.imgs || [],
      imgItems: Array.isArray(u.imgItems) ? u.imgItems : (u.imgs || []).map(url => ({ url: url, label: '', kind: 'base', skinName: '' })),
      skins: Array.isArray(u.skins) ? u.skins : [],
      selectedSkin: typeof skinCycleEffectiveSkin === 'function' ? skinCycleEffectiveSkin(u.name) : '',
      forms: forms,
    };
  }

  function refitPreview(unitRef, picks) {
    const d = must();
    const u = (typeof unitRef === 'number' || /^\d+$/.test(String(unitRef)))
      ? d.units[Number(unitRef)]
      : unitInIndex(d, String(unitRef || ''));
    if (!u) return { ok: false, msg: '条目不存在' };
    if (typeof refitCalc !== 'function') return { ok: false, msg: '改装模块未就绪' };
    const r = refitCalc(u, picks);
    return {
      ok: true,
      key: r.key,
      baseName: r.baseName,
      isRefit: r.isRefit,
      picks: r.picks,
      pickedItems: r.pickedItems,
      basePrice: r.basePrice,
      refitCost: r.refitCost,
      price: r.price,
      origPower: r.origPower,
      basePower: r.basePower,
      power: r.power,
      powerBreakdown: r.powerBreakdown,
      stats: r.stats,
      refitBonus: r.refitBonus,
      warBonus: r.warBonus,
      summary: r.summary,
      detailSummary: r.detailSummary,
    };
  }

  /** 按单位名称查详情（优先当前世界书条目；找不到时回落自定义单位与编制/军团摘要）。 */
  function detailByName(name) {
    const nm = String(name || '').trim();
    if (!nm) throw new Error('单位名称为空');
    let d = null;
    try { d = must(); } catch (e) { d = null; }
    if (d) {
      const v = typeof refitGetVariant === 'function' ? refitGetVariant(nm) : null;
      const u = unitInIndex(d, v ? v.base : nm);
      if (u) return detail(u.i, v ? { variantKey: nm, picks: v.picks } : null);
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
        const gi = unitGunLinkInfo(cu.linkGunId);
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
        imgs: [], imgItems: [], skins: [], forms: [],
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
      keys: [], keysNeeded: [], content: '', imgs: [], imgItems: [], skins: [], forms: [],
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

  /* ---------- 招募档案 · 世界书单位条目开关同步 ---------- */
  let RECRUIT_WB_SYNC_T = 0;

  function recruitWbAuto(v) {
    if (v === undefined) {
      try { return readSettings().recruitWbAuto !== false; } catch (e) { return true; }
    }
    try {
      const S = readSettings();
      S.recruitWbAuto = !!v;
      writeSettings(S);
    } catch (e) { swallow('invariant', '读写设置', e); }
    return !!v;
  }

  /** 收集当前已载入单位库中按世界书分组的独立皮肤条目 uid 集合 */
  function recruitWbSkinsByBook() {
    const out = {};
    if (!idx || !Array.isArray(idx.units)) return out;
    for (let i = 0; i < idx.units.length; i += 1) {
      const u = idx.units[i];
      if (!u || !Array.isArray(u.skins) || !u.skins.length) continue;
      const fallbackBook = clean(u.book || (wbList.length === 1 ? wbList[0] : ''));
      for (let j = 0; j < u.skins.length; j += 1) {
        const sk = u.skins[j];
        if (!sk || sk.uid == null) continue;
        const b = clean(sk.book || fallbackBook);
        if (!b) continue;
        if (!out[b]) out[b] = {};
        out[b][sk.uid] = 1;
      }
    }
    return out;
  }

  /** 收集当前已载入单位库中按世界书分组的受管条目 uid 集合（含单位本体 + 独立皮肤条目，不碰规则/章节条目） */
  function recruitWbByBook() {
    const out = recruitWbSkinsByBook();
    if (!idx || !Array.isArray(idx.units)) return out;
    for (let i = 0; i < idx.units.length; i += 1) {
      const u = idx.units[i];
      if (!u || u.uid == null) continue;
      const b = clean(u.book || (wbList.length === 1 ? wbList[0] : ''));
      if (!b) continue;
      if (!out[b]) out[b] = {};
      out[b][u.uid] = 1;
      if (u.sharedEntry && u.sharedEntry.uid != null) {
        const sb = clean(u.sharedEntry.book || b);
        if (sb) {
          if (!out[sb]) out[sb] = {};
          out[sb][u.sharedEntry.uid] = 1;
        }
      }
    }
    return out;
  }

  /** 收集当前聊天已招募（编制数量 > 0，含抽奖单位）以及皮肤循环当前命中的世界书条目 uid 集合 */
  function recruitWbWanted(ledgerOverride) {
    const out = {};
    if (!idx || !Array.isArray(idx.units)) return out;
    const L = ledgerOverride || readLedger();
    const roster = (L && L.roster && typeof L.roster === 'object') ? L.roster : {};
    const names = Object.keys(roster);
    for (let i = 0; i < names.length; i += 1) {
      const nm = names[i];
      if (!(Number(roster[nm]) > 0)) continue;
      const u = unitInIndex(idx, nm);
      if (!u || u.uid == null) continue;
      const b = clean(u.book || (wbList.length === 1 ? wbList[0] : ''));
      if (!b) continue;
      if (!out[b]) out[b] = {};
      out[b][u.uid] = 1;
      if (u.sharedEntry && u.sharedEntry.uid != null) {
        const sb = clean(u.sharedEntry.book || b);
        if (sb) {
          if (!out[sb]) out[sb] = {};
          out[sb][u.sharedEntry.uid] = 1;
        }
      }
    }
    if (typeof skinCycleActiveUids === 'function') {
      const activeSkins = skinCycleActiveUids();
      const sBooks = Object.keys(activeSkins);
      for (let i = 0; i < sBooks.length; i += 1) {
        const b = sBooks[i];
        const uids = Object.keys(activeSkins[b] || {});
        if (!uids.length) continue;
        if (!out[b]) out[b] = {};
        for (let j = 0; j < uids.length; j += 1) out[b][uids[j]] = 1;
      }
    }
    return out;
  }

  /** 写回世界书开关垫片：控制单位条目 enabled 并统一设为蓝灯常量（constant），非单位条目不动 */
  function recruitWbWriter() {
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
                if (!e || e.uid == null || !mine[e.uid]) continue;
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
            if (!e || e.uid == null || !mine[e.uid]) return e;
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
        const uids = Object.keys(mine);
        const patch = uids.map(function (u) {
          return { uid: Number(u), enabled: !!want[u], type: 'constant' };
        });
        await setLorebookEntries(book, patch);
        let on = 0;
        for (let i = 0; i < uids.length; i += 1) {
          if (want[uids[i]]) on += 1;
        }
        setOn(on);
      };
    }
    return null;
  }

  async function recruitWbSync(opts) {
    const o = opts || {};
    const auto = recruitWbAuto();
    const skinsOnly = !!o.skinsOnly && !auto && !o.force;
    if (!auto && !o.force && !o.skinsOnly) return { ok: false, skip: true, msg: '「招募即开世界书单位条目」未启用' };
    const by = skinsOnly ? recruitWbSkinsByBook() : recruitWbByBook();
    const books = Object.keys(by);
    if (!books.length) return { ok: false, skip: true, msg: '尚未载入单位世界书，无从同步' };
    const writer = recruitWbWriter();
    if (!writer) return { ok: false, msg: '当前酒馆助手版本不支持写世界书（updateWorldbookWith / setLorebookEntries 均不可用）' };
    const want = o.allOff
      ? {}
      : (skinsOnly
        ? (typeof skinCycleActiveUids === 'function' ? skinCycleActiveUids() : {})
        : recruitWbWanted(o.ledger));
    const out = [];
    for (let i = 0; i < books.length; i += 1) {
      const book = books[i];
      const mine = by[book];
      const w = want[book] || {};
      let on = 0;
      try {
        await writer(book, mine, w, function (n) { on = n; });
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
      total: out.reduce(function (a, x) { return a + (x.total || 0); }, 0),
      msg: bad.map(function (x) { return '「' + x.book + '」：' + x.error; }).join('；'),
    };
  }

  function recruitWbSyncSoon(opts) {
    const o = opts || {};
    try { if (RECRUIT_WB_SYNC_T) clearTimeout(RECRUIT_WB_SYNC_T); } catch (e) { RECRUIT_WB_SYNC_T = 0; }
    RECRUIT_WB_SYNC_T = 0;
    const run = function () {
      try {
        const p = recruitWbSync(o);
        if (p && typeof p.catch === 'function') p.catch(function (e) { swallow('noisy', '同步招募世界书开关', e); });
      } catch (e) { swallow('noisy', '同步招募世界书开关', e); }
    };
    if (o.immediate) {
      run();
      return { ok: true, queued: false };
    }
    RECRUIT_WB_SYNC_T = setTimeout(function () {
      RECRUIT_WB_SYNC_T = 0;
      run();
    }, 180);
    return { ok: true, queued: true };
  }
