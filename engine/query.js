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
    for (const want of wanted) {
      const got = await inspectBook(want);
      if (!got.ok) {
        if (o.strict) throw new Error(got.error);
        // 上次选的库里有一本没了，静默退回自动探测，别把界面卡死
        books = []; entries = [];
        break;
      }
      // 书名读通了就用规范名，下次刷新不用再猜
      books.push(clean(got.used) || want);
      entries = entries.concat(got.list);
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

  /**
   * 拉取酒馆里的世界书清单（「选择数据库」的来源）。
   *
   * 只列**全局世界书**：结算校验读的是「当前全局世界书」里的单位条目，
   * 把角色绑定书、聊天书也摆进下拉，等于让用户挑一本不该被这里读的书，
   * 选完还会覆盖 settings.worldbook，下次启动就按那本找——越选越偏。
   * 所以候选只取 getGlobalWorldbookNames()，取不到就给空，由界面说清楚原因。
   *
   * 仍然返回 all / char / chat 三项（其他调用方与诊断信息在用），
   * 但界面只认 global，见 fillWbPick()。
   */
  function sources() {
    const safe = fn => { try { return fn(); } catch (e) { return null; } };
    const uniq = arr => {
      const s = new Set(), o = [];
      (arr || []).forEach(x => { const v = clean(x); if (v && !s.has(v)) { s.add(v); o.push(v); } });
      return o.sort((a, b) => a.localeCompare(b, 'zh'));
    };
    const cb = safe(() => getCharWorldbookNames('current')) || {};
    const global = uniq(safe(() => getGlobalWorldbookNames()) || []);
    const books = uniq(global
      .concat(safe(() => getWorldbookNames()) || [])
      .concat(safe(() => getLorebooks()) || []));
    return {
      global: global,
      char: uniq([cb.primary].concat(cb.additional || [])),
      all: books,
      chat: clean(safe(() => getChatWorldbookName('current'))),
      current: wbName || '',
      currentList: wbList.slice(),
      saved: wbNameList(readSettings()).join(' + '),
      savedList: wbNameList(readSettings()),
      /* 当前载入的这几本是否都在全局清单里——只要有一本不在就是历史遗留（早先可以选别的书），
         界面对它只提示、不再把它塞回候选。 */
      currentIsGlobal: wbList.length > 0 && wbList.every(n => global.indexOf(n) >= 0),
    };
  }

  /**
   * 换数据库：先完整加载并解析，成功才替换现有索引，
   * 失败则保留原索引，用户pick错书不会把界面搞死。
   */
  async function switchWorldbook(names) {
    const wanted = Array.isArray(names)
      ? wbNameList({ worldbooks: names })
      : [clean(names)].filter(Boolean);
    if (!wanted.length) return { ok: false, error: '请先选择一个世界书' };
    const same = wanted.length === wbList.length && wanted.every((n, i) => n === wbList[i]);
    if (same && idx) return { ok: true, meta: meta(), unchanged: true };
    const books = [];
    let entries = [];
    for (const n of wanted) {
      const got = await inspectBook(n);
      if (!got.ok) return { ok: false, error: got.error };
      // 用真正读通的那个名字，避免用户填了带 .json / 多余空格的变体后，
      // 下次刷新又要重新猜一遍；分类表也按这个规范名去查
      books.push(clean(got.used) || n);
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

  /**
   * 可重试的就绪探测：面板显示「空」时不该是永久死亡，
   * 世界书晚一点绑定 / 用户后补开关 都应该能自己活过来。
   */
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

  /** 诊断信息：面板「结算校验」页和报错文案都用它 */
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

  /**
   * 诊断导出：把「现在这台机器上到底什么情况」压成一份可以直接贴给人的 JSON。
   *
   * 为什么要有它：以前出问题，用户只能说「不好使了」，我得回一堆问题去问——
   * 是索引没加载？宿主没给能力？存档版本不对？还是某个地方悄悄吞了异常？
   * 这些答案本来就在内存里，只是散在四处（diagnose / capabilities / lifecycle /
   * 异常计数）。这里把它们合成一份，用户点一下导出、贴给我，就不用猜了。
   *
   * 只读：不触发索引重建、不写变量、不调 setExtensionPrompt。
   * 索引没就绪时照常导出，只是 loaded 为 false —— 那本身就是有用的信息。
   */
  function exportDiagnostics() {
    const base = diagnose();
    const caps = capabilities();

    /* 存储版本：把登记表连当前值一起列出来。
       不读实际数据（那要遍历所有变量，且可能很大），只报「这个键按第几版解读」。 */
    const stores = {};
    for (const k of Object.keys(STORE_SCHEMA)) {
      stores[k] = { ver: storeVer(k), note: STORE_SCHEMA[k].note || '' };
    }

    const errs = errStats();

    return {
      at: new Date().toISOString(),
      version: VERSION,
      // 索引与世界书：这一块来自 diagnose，保持它原本的形状，不在这里加工
      index: {
        loaded: base.loaded,
        worldbook: base.worldbook,
        sources: base.sources,
        lastError: base.lastError,
        scanned: base.scanned,
        candidates: base.candidates,
      },
      // 宿主给了什么：直接复用能力探针，避免两套口径
      host: caps,
      // 浮窗/悬浮球现在挂着多少监听与节点：验收「开合多次不涨」靠它
      lifecycle: lifecycleStats(),
      // 被吞掉的异常：分类计数 + 最近几条
      errors: errs,
      // 各存储按第几版读写
      stores: stores,
      // 一句话结论：把最可能出问题的那件事放最前面
      verdict: (function () {
        if (!base.loaded) return '索引还没就绪' + (base.lastError ? '：' + base.lastError : '（世界书可能没绑定）');
        if (!caps.context.available) return '拿不到酒馆上下文，注入与变量都走不了主路';
        if (errs.byKind.invariant > 0) return '有 ' + errs.byKind.invariant + ' 次数据不变量破坏，先看 errors.recent';
        if (!caps.context.setExtensionPrompt) return '宿主没给 setExtensionPrompt，摘要只能走助手注入的退路';
        return '未发现阻断性问题';
      })(),
    };
  }

  /* briefPositionVerdict 与 capabilities 一起搬去了 core/diagnostics.js。
     这里不再保留副本：拼装后两处同名函数声明，先声明的那份会被后声明的覆盖，
     留着只是让人以为「改这里有用」。 */

  /* 检索实现搬到 catalog/search.js 了，这里留一层壳：对外仍然叫 Engine.search(opt)，
     签名与返回结构一个字节没变。索引由这里取，实现那边只认参数、不碰 Engine 状态，
     于是「筛选条件对不对」可以脱离一整本世界书单独验证。 */
  function search(opt) {
    return searchIndex(must(), opt);
  }

  function must() {
    if (!idx) throw new Error('索引尚未就绪，请稍候再试');
    return idx;
  }

  /* ---------- 查询 ---------- */
  function meta() {
    const d = must();
    return {
      version: VERSION,
      worldbook: wbName,
      worldbooks: wbList.slice(),
      unitCount: d.units.length,
      // 只数「形制图谱里真能点开对比」的家族，和 families() 的口径保持一致
      familyCount: d.families.filter(hasFamilyForms).length,
      formUnitCount: d.units.filter(u => u.form !== '原版').length,
      ruleCount: d.rules.length,
      works: d.works,
      types: d.types,
      forms: d.forms,
    };
  }

  /* 招募档案只列原版单位：各形制（α / 【β靛】/【γ阳】…）不进列表，
     要看同家族的其它形制，去单位详情的 FORMS 里点。
     o.allForms = true 时才把形制单位也吐出来（内部/测试用，面板不传）。 */

  function detail(i) {
    const d = must();
    const u = d.units[i];
    if (!u) throw new Error('条目不存在');

    const fam = d.families.find(f => f.key === u.work + '|' + u.family);
    // FORMS 是详情页里的形制对比表：除了名字，还带上类型/价格/战力，
    // 不用再跳「形制图谱」那一页。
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

  /* 「有家族的」才算形制图谱里的条目：同一基础单位至少有两条形制，
     或者唯一那条不是原版（全书只有「马格努斯α」这种没有底版的数据缺口，
     不放进来它就哪儿都点不到了）。其余单体单位不进图谱。 */
  function hasFamilyForms(f) {
    return f.formList.length > 1 || f.formList[0] !== '原版';
  }

  function families(opt) {
    const d = must();
    const o = opt || {};
    const kw = String(o.q || '').trim().toLowerCase();
    const work = o.work || '';
    const pageSize = Math.max(1, Math.min(200, Number(o.pageSize) || 30));

    const hits = d.families.filter(f => {
      if (!hasFamilyForms(f)) return false;
      if (work && f.work !== work) return false;
      if (kw && f.tags.indexOf(kw) < 0) return false;
      return true;
    }).sort((a, b) => (a.price == null ? Infinity : a.price) - (b.price == null ? Infinity : b.price));

    const total = hits.length;
    const page = Math.max(0, Math.floor(Number(o.page) || 0));
    const start = Math.min(page * pageSize, total);

    return {
      total: total,
      offset: start,
      items: hits.slice(start, start + pageSize).map(f => ({
        key: f.key, name: f.name, work: f.work, price: f.price, forms: f.formList,
      })),
    };
  }

  function familyByKey(key) {
    const d = must();
    const f = d.families.find(x => x.key === key);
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
