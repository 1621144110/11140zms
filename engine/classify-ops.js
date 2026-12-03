  /* ---------- AI 分类 ---------- */
  function classState() {
    const st = classStore();
    const recFile = classRecordForList(wbList, 'file');
    const recAi = classRecordForList(wbList, 'ai');
    const rec = st.mode === 'file' ? recFile : (st.mode === 'ai' ? recAi : null);
    const uniq = new Set();
    if (idx) idx.units.forEach((u) => { uniq.add(u.name); });
    let covered = 0;
    const miss = [];
    uniq.forEach((n) => {
      if (rec && Object.prototype.hasOwnProperty.call(rec.map, n)) covered++;
      else if (miss.length < 20) miss.push(n);
    });
    return {
      mode: st.mode,
      source: rec ? String(rec.src || (st.mode === 'file' ? 'file' : 'ai')) : '',
      file: rec && rec.file ? String(rec.file) : '',
      // 两种来源各自有没有结果，角标要一直看得见，不能因为切了方式就装作没有
      aiAvailable: !!(recAi && recAi.works.length),
      fileAvailable: !!(recFile && recFile.works.length),
      fileName: recFile && recFile.file ? String(recFile.file) : '',
      worldbook: wbName || '',
      available: !!(rec && rec.works.length),
      units: rec ? Object.keys(rec.map).length : 0,
      works: rec ? rec.works.slice(0, 40) : [],
      workCount: rec ? rec.works.length : 0,
      unknown: rec ? countWork(rec, CLASS_UNKNOWN) : 0,
      at: rec ? Number(rec.at) || 0 : 0,
      model: rec ? String(rec.model || '') : '',
      covered: covered,
      total: uniq.size,
      missingSample: miss,
    };
  }

  function countWork(rec, name) {
    let n = 0;
    Object.keys(rec.map).forEach((k) => { if (rec.works[rec.map[k]] === name) n++; });
    return n;
  }

  async function setClassMode(mode) {
    const want = mode === 'ai' ? 'ai' : (mode === 'file' ? 'file' : 'builtin');
    if (want !== 'builtin') {
      // 索引可能还没建好，先把书名定下来，才知道该查哪本书的分类记录
      if (!wbName) { try { await ensure(); } catch(e){ swallow('noisy', '打开终端', e); } }
      if (!classRecordForList(wbList, want)) {
        return {
          ok: false, mode: classStore().mode, rebuilt: false,
          error: want === 'ai'
            ? '这本书还没做 AI 分类，先点「AI 解析分类」'
            : '这本书还没导入分类文件，先点「导入分类文件」',
        };
      }
    }
    const st = classStore();
    st.mode = want;
    writeClassStore(st);
    if (!wbName) return { ok: true, mode: want, rebuilt: false };
    try {
      idx = null;
      await reload();
    } catch (e) {
      return { ok: false, mode: want, rebuilt: false, error: String(e && e.message ? e.message : e) };
    }
    return { ok: true, mode: want, rebuilt: true, meta: meta() };
  }

  async function clearClass() {
    const st = classStore();
    const was = st.mode !== 'builtin';
    // 这本书的 AI 结果和导入结果一起清掉，避免「清了一个、另一个还在偷偷生效」
    // 载入的每本都要清；标签那条记录（多本时的「甲 + 乙」）也一起清掉
    wbList.forEach((n) => { delete st.books[n]; delete st.files[n]; });
    if (wbName) { delete st.books[wbName]; delete st.files[wbName]; }
    st.mode = 'builtin';
    writeClassStore(st);
    // 刚才用的不是内建作品名，光删记录不够，索引也得按内建方式重建一遍
    if (was) {
      try { idx = null; await reload(); }
      catch (e) { console.warn('[招募书助手] 清除分类后重建索引失败：' + (e && e.message ? e.message : e)); }
    }
    return { ok: true, mode: st.mode };
  }

  /** 读解析记录（新的在前）；clear=true 时顺手清空 */
  function classLog(clear) {
    const st = classStore();
    const logs = (st.logs || []).slice();
    if (clear) {
      st.logs = [];
      writeClassStore(st);
    }
    return logs;
  }

  /** 读/写自定义分类提示词；传空字符串等于恢复默认 */
  function classPromptSet(text) {
    const st = classStore();
    const t = typeof text === 'string' ? text.trim().slice(0, 8000) : '';
    st.prompt = t;
    writeClassStore(st);
    return { ok: true, custom: !!t, prompt: t || CLASS_SYS };
  }

  /**
   * 导入一份整理好的分类文件（CSV / TSV / JSON）。
   * 只覆盖「作品」，其余字段一概不动；单位名必须和书里的条目名一致，
   * 对不上的丢掉并报数，文件里漏掉的单位退回内建作品名（面板会提示覆盖度）。
   */
  async function importClass(text, filename) {
    const fname = String(filename || '');
    if (!idx) {
      try { await reload(); } catch (e) { return { ok: false, error: '世界书还没就绪：' + (e && e.message) }; }
    }
    const book = wbName || '';
    if (!book) return { ok: false, error: '还没选定世界书，无法导入分类' };

    const names = new Set();
    idx.units.forEach((u) => { if (u.name) names.add(u.name); });

    /* 世界书条目名是「震旦帝国DLC·龙帝禁军·镇岳卫」，索引里的单位名则是
       前缀剥掉之后的「龙帝禁军·镇岳卫」。用户照世界书原样整理文件时带前缀，
       照面板显示抄的时候不带——两种都得认，所以这里做一次后缀匹配。 */
    const resolve = (raw) => {
      const s = classCell(raw);
      if (!s) return '';
      if (names.has(s)) return s;
      if (s.indexOf('·') < 0) return '';
      let hit = '';
      names.forEach((n) => {
        if (n.length <= hit.length) return;
        if (s.length > n.length + 1 && s.slice(-(n.length + 1)) === '·' + n) hit = n;
      });
      return hit;
    };

    let parsed;
    try {
      parsed = classFileParse(text, { known: names, match: (n) => !!resolve(n) });
    } catch (e) {
      const msg = String(e && e.message ? e.message : e);
      classLogPush({ ok: false, kind: 'file', ts: Date.now(), worldbook: book, file: fname, model: '文件导入', error: msg, elapsed: 0 });
      return { ok: false, error: msg };
    }

    const map = {};
    const dropped = [];
    Object.keys(parsed.map).forEach((raw) => {
      const n = resolve(raw);
      if (!n) { if (dropped.length < 5) dropped.push(raw); return; }
      if (!Object.prototype.hasOwnProperty.call(map, n)) map[n] = parsed.map[raw];
    });
    const droppedCount = Object.keys(parsed.map).length - Object.keys(map).length;
    if (!Object.keys(map).length) {
      const msg = '文件里的 ' + droppedCount + ' 个单位名在这本书里一个都对不上'
        + (dropped.length ? '（例如：' + dropped.join('、') + '）' : '')
        + '，检查一下书名有没有换、单位名有没有改过';
      classLogPush({ ok: false, kind: 'file', ts: Date.now(), worldbook: book, file: fname, model: '文件导入', error: msg, elapsed: 0 });
      return { ok: false, error: msg, dropped: droppedCount };
    }

    const packed = packClassMap(map);
    const units = Object.keys(map).length;
    const st = classStore();
    st.files[book] = {
      at: Date.now(), src: 'file', model: '文件导入',
      file: fname.slice(0, 120),
      count: units, works: packed.works, map: packed.map,
    };
    st.mode = 'file';
    writeClassStore(st);

    // 立刻按新分类重建索引，界面刷新就能看到
    let rebuilt = false;
    const errors = [];
    try { idx = null; await reload(); rebuilt = true; }
    catch (e) { errors.push('重建索引失败：' + (e && e.message ? e.message : e)); }

    classLogPush({
      ok: true, kind: 'file', ts: Date.now(), worldbook: book,
      file: fname, model: '文件导入', names: parsed.rows,
      units: units, workCount: packed.works.length, works: packed.works.slice(0, 12),
      unknown: 0, dropped: droppedCount, conflicts: parsed.conflicts || 0, elapsed: 0,
    });

    return {
      ok: true, worldbook: book, file: fname, format: parsed.format,
      units: units, workCount: packed.works.length, works: packed.works.slice(0, 30),
      dropped: droppedCount, droppedSample: dropped,
      conflicts: parsed.conflicts || 0, conflictSample: parsed.conflictSample || [],
      skipped: parsed.skipped || 0, rebuilt: rebuilt, errors: errors,
      meta: rebuilt ? meta() : null,
    };
  }

  /**
   * 让副模型把整本书的单位按作品归类。
   * 一次发完：只发名字（不发正文），七百多个名字也就一万多字符，
   * 现在的主力模型一口吃得下，省掉分批拼接、合并、去重的麻烦。
   */
  async function aiClassify(opt) {
    const o = opt || {};
    const cfg = aiCfg();
    const guard = aiTransportReady(cfg);
    if (guard) return { ok: false, error: guard };
    if (!idx) {
      try { await reload(); } catch (e) { return { ok: false, error: '世界书还没就绪：' + (e && e.message) } }
    }
    const book = wbName || '';

    // 同名条目（多形制）只送一次，省 token
    const seen = new Set();
    const names = [];
    idx.units.forEach((u) => { if (!seen.has(u.name)) { seen.add(u.name); names.push(u.name); } });
    if (!names.length) return { ok: false, error: '这本书里没有可分类的单位' };

    const sys = classPrompt();
    const isCustom = !!clean(classStore().prompt);
    const user = '单位清单（共 ' + names.length + ' 条）：\n' + names.join('\n');
    // 一条一行的 JSON 输出，按条数估预算；推理模型还要额外留思考空间
    const maxTokens = Math.max(2000, Math.min(32000, Math.round(names.length * 14) + 2000));
    const model = cfg.model || cfg.proxyPreset || '(酒馆后端)';
    const promptTag = isCustom ? 'custom' : 'default';

    if (typeof o.onProgress === 'function') {
      try { o.onProgress({ phase: 'send', count: names.length }); } catch(e){ swallow('noisy', 'o.onProgress({ phase: \'sen', e); }
    }

    const t0 = Date.now();
    let raw = '';
    let err = null;
    try {
      // 分类要一次吐出整本书的映射，不受「副模型单次输出上限」约束
      raw = cfg.transport === 'st'
        ? await aiViaSt(cfg, sys, user, { maxTokens: maxTokens, cap: false })
        : await aiFetch(cfg, sys, user, { maxTokens: maxTokens, cap: false });
    } catch (e) {
      err = e;
    }

    const base = {
      ts: t0, worldbook: book, model: model, names: names.length,
      elapsed: Date.now() - t0, prompt: promptTag, maxTokens: maxTokens,
    };

    if (err) {
      const msg = String(err && err.message ? err.message : err);
      classLogPush(Object.assign({}, base, { ok: false, error: msg }));
      return { ok: false, error: msg, elapsed: base.elapsed };
    }

    let map = {};
    let perr = null;
    try { map = parseClassReply(parseJsonLoose(raw), names); }
    catch (e) { perr = e; }

    const mapped = Object.keys(map).length;
    if (!mapped) {
      const msg = '模型一条都没分类成功。' + (perr ? perr.message : '返回里没有能对上的单位名');
      classLogPush(Object.assign({}, base, { ok: false, error: msg, raw: String(raw).slice(0, 800) }));
      return { ok: false, error: msg, raw: String(raw).slice(0, 1200) };
    }

    // 模型漏掉的，统一记「未识别」，面板上看得见，也好再点一次
    names.forEach((n) => { if (!map[n]) map[n] = CLASS_UNKNOWN; });

    // 压成「作品数组 + 序号」，比每个单位存一遍作品名省一个数量级
    const packed = packClassMap(map);
    const works = packed.works;
    const count = packed.count;

    const st = classStore();
    st.books[book] = { at: Date.now(), src: 'ai', model: model, count: mapped, works: works, map: packed.map };
    st.mode = 'ai';
    writeClassStore(st);

    // 立刻按新分类重建索引，界面刷新就能看到
    let rebuilt = false;
    const errors = [];
    try { idx = null; await reload(); rebuilt = true; } catch (e) { errors.push('重建索引失败：' + (e && e.message)); }

    classLogPush(Object.assign({}, base, {
      ok: true, units: mapped, unknown: count[CLASS_UNKNOWN] || 0,
      workCount: works.length, works: works.slice(0, 12),
    }));

    return {
      ok: true,
      worldbook: book,
      units: mapped,
      unknown: count[CLASS_UNKNOWN] || 0,
      workCount: works.length,
      works: works.slice(0, 30),
      model: model,
      batches: 1,
      errors: errors,
      rebuilt: rebuilt,
      elapsed: base.elapsed,
      meta: rebuilt ? meta() : null,
    };
  }
