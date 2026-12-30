  const api = {
    version: VERSION,
    buildId: typeof BUILD_ID !== 'undefined' ? BUILD_ID : '',
    versionInfo: function () {
      const base = (typeof VERSION_INFO !== 'undefined' && VERSION_INFO && typeof VERSION_INFO === 'object') ? VERSION_INFO : { version: VERSION, build: '' };
      const rt = (typeof _zbHotSwapInfo !== 'undefined' && _zbHotSwapInfo) ? _zbHotSwapInfo : {};
      return Object.assign({}, base, {
        hotSwapped: !!rt.hotSwapped,
        previousVersion: rt.previousVersion || '',
      });
    },
    ready: ready,
    sources: sources,
    switchWorldbook: switchWorldbook,
    index: must,
    unitKeys: (name) => activationKeys(unitByName(name)),
    keyScan: rosterKeyScan,
    diagnose: diagnose,
    capabilities: capabilities,
    // 一次性导出全部诊断：索引 / 宿主 / 监听 / 异常 / 存储版本
    exportDiagnostics: exportDiagnostics,
    // 被吞掉的异常分类计数，验收与排障时看它
    errors: errStats,
    // 浮窗/悬浮球现在挂着多少监听，验收时用来对照「开合多次后有没有涨」
    lifecycle: lifecycleStats,
    meta: meta, search: search, detail: detail, detailByName: detailByName, families: families, family: familyByKey,
    ledger: ledger, ledgerQuick: ledgerQuick, recruit: recruit, recruitByName: recruitByName, refund: refund,
    refit: {
      preview: refitPreview,
      convert: refitConvert,
      baseName: refitBaseName,
      prune: refitPrune,
    },
    legions: {
      state: legionState, create: legionCreate, rename: legionRename, remove: legionRemove,
      add: legionAdd, setQty: legionSetQty, setLeader: legionSetLeader, prune: legionPrune,
      setCmd: legionSetCmd, cmdMax: function () { return LEGION_CMD_MAX; },
      leaderOk: function (name) { return legionLeaderOk(unitByName(name)); },
    },
    lucky: luckyDraw, luckyDraw: luckyDraw, luckyCost: LUCKY_COST,
    luckySend: luckyAndSend, luckyText: luckyText,
    cart: {
      list: cartList, add: cartAdd, set: cartSet, remove: cartRemove,
      clear: cartClear, checkout: cartCheckout, resolve: cartResolve,
      send: cartAndSend, text: cartText, autoSettle: autoSettleCart, gate: cartGate,
      addFree: cartAddFree, setFree: cartSetFree, freeList: cartFreeList,
      pickToRoster: storePickToRoster,
      addUnit: cartAddUnit, setUnit: cartSetUnit, removeUnit: cartRemoveUnit,
      unitList: cartUnitList, unitPrice: function (name) { return (name && typeof customUnitPrice === 'function') ? customUnitPrice(name) : CUSTOM_UNIT_PRICE; },
      tpl: cartTextTpl, setText: setCartTextTpl, fill: cartTextFill,
      defaultText: function () { return CART_TEXT_DEFAULT; },
    },
    battle: {
      state: battleState, pool: battlePool, prompt: function () { return battleFill(battleTextTpl(), battleState()); },
      addCamp: battleAddCamp, delCamp: battleDelCamp, rename: battleRename,
      addRow: battleAddRow, setRow: battleSetRow, delRow: battleDelRow, clear: battleClear,
      send: battleSend, fill: battleFill,
      tpl: battleTextTpl, setText: setBattleTextTpl,
      defaultText: function () { return BATTLE_TEXT_DEFAULT; },
    },
    stock: {
      state: stockState, buy: buyStock, sell: sellStock, ipo: stockIpo,
      take: takeStock, shares: fmtShares,
      lever: leverageBuy, sellAll: sellAllStock,
      // 杠杆档位 / 买满一股数 / 布局 / 实时跳动（每 10 秒一次的小更新）
      lev: function () { return STOCK_LEV.slice(); },
      maxQty: stockMaxQty,
      layout: function (n) { return n === undefined ? stockLayoutKey(readMarket().layout) : stockSetLayout(n); },
      layouts: function () { return STOCK_LAYOUTS.slice(); },
      live: function (on) { return on === undefined ? readMarket().live !== false : stockSetLive(on); },
      tickMs: function () { return STOCK_TICK_MS; },
      index: function () { return stockIndex(readMarket()); },
      pulse: stockPulse,
      round: stockTick, reset: stockReset,
      auto: function (on) { return on === undefined ? readSettings().stockAuto : setStockAuto(on); },
      tick: stockPulse,
      macro: function () { return stockState().macro; },
      events: function () { return stockState().events; },
      // 这两个用函数包一层：Engine 对象在模块顶部就求值了，而 STOCK_SEED 是后面的 const，
      // 直接写进去会踩暂时性死区（Cannot access 'STOCK_SEED' before initialization）。
      seedNames: function () { return STOCK_SEED.map(function (c) { return c.name; }); },
      profiles: function () { return STOCK_PROFILES; },
      ipoPrice: function () { return STOCK_IPO_PRICE; },
      ipoCost: function () { return IPO_COST; },
      cats: function () {
        return Object.keys(STOCK_CATS).map(function (k) {
          return { key: k, name: STOCK_CATS[k].name, bias: STOCK_CATS[k].bias };
        });
      },
      // 结算文案：填输入框不发；模板可改
      settle: stockSettle, settleSend: stockSettleSend,
      text: stockTextFill, fill: stockTextFill, fav: stockFav, buyMax: buyMaxStock,
      tpl: stockTextTpl, setText: setStockTextTpl,
      defaultText: function () { return STOCK_TEXT_DEFAULT; },
      // 盘面：mode() 读当前，mode('hell') 切换；只改波动与风控，不再生成提示词
      mode: function (v) { return v === undefined ? stockState().mode.key : setStockMode(v); },
      modes: function () { return STOCK_MODES; },
      raw: function () { return stockState(); },
      // 排序：sort() 读当前档，sort('price') 切档（同档再点=翻转），sort('price', 1) 强制升序；
      // order([...codes]) 存一次拖出来的自定义顺序
      sort: function (k, d) { return k === undefined ? stockState().sort : setStockSort(k, d); },
      order: setStockOrder,
      sorts: function () { return STOCK_SORTS; },
      chg10: function (code) {
        const m = readMarket();
        const c = stockFind(m, code);
        return c ? stockChg10(c, m.round) : 0;
      },
    },
    stockState: stockState, stockTick: stockTick,
    // 集团系统：建筑从账本派生，仓库与流水存聊天变量
    group: {
      state: groupState,
      buildings: groupBuildings,
      pick: storePickToRoster,
      turn: groupTurn,
      reset: groupReset,
      auto: function (on) { return on === undefined ? readGroup().on : setGroupAuto(on); },
      // 手动把某栋建筑的库存清零（拆仓、清点用）
      clear: function (mat) {
        const g = readGroup();
        const k = clean(mat);
        if (k && g.store[k]) { delete g.store[k]; writeGroup(g); }
        return groupState();
      },
      // 进货：读最新一条回复，判出剧情缴获 / 外购的物资（只出候选，不动仓库）
      scanBuy: function () { return groupBuyScan(); },
      // 玩家勾完之后才真入仓
      commitBuy: function (list) { return groupBuyCommit(list); },
      // 直接给仓库进货（剧情缴获、外购），面板上手动加一笔用
      add: function (mat, n, unit) {
        const k = clean(mat);
        const v = Number(String(n == null ? '' : n).replace(/[,，\s]/g, ''));
        if (!k || !isFinite(v) || v === 0) return { ok: false, msg: '要一个物资名和一个数量' };
        // 货币不进货：进货就等于开一个绕过 1:1 的后门（老版本正是它把「资金」塞进了仓库）
        if (isCurrencyMat(k)) {
          return { ok: false, currency: true, mat: k, msg: '「' + k + '」是货币，直接记余额就行，不进仓库' };
        }
        const g = readGroup();
        const rec = g.store[k] || { n: 0, u: clean(unit) || '', cap: 0 };
        rec.n = Math.max(0, (Number(rec.n) || 0) + v);
        if (unit) rec.u = clean(unit);
        const cap = Number(rec.cap) || 0;
        let capped = false;
        if (cap > 0 && rec.n > cap) { rec.n = cap; capped = true; }
        if (rec.n > 0) g.store[k] = rec; else delete g.store[k];
        writeGroup(g);
        return { ok: true, n: rec.n || 0, capped: capped };
      },
      mats: function () { return Object.keys(GROUP_PROD); },
      prod: function (name) { return groupDef(clean(name)); },
      defs: function () { return GROUP_PROD; },
      // 产线改写：换产物 / 还原原文产线
      setLine: function (name, mat, n, unit) { return groupSetLine(name, mat, n, unit); },
      // 一栋建筑多条产线：rows = [{mat, n, unit}]，空数组 = 还原原文
      setLines: function (name, rows) { return groupSetLines(name, rows); },
      // 面板的产物选择器用：所有可产的单位（名字 + 作品 + 类型 + 单价），含分类
      linePool: function () {
        let d = null;
        try { d = Engine.index(); } catch (e) { return { works: [], types: [], units: [] }; }
        const works = [], types = [];
        const units = d.units.map(function (u) {
          if (works.indexOf(u.work) < 0) works.push(u.work);
          if (types.indexOf(u.type) < 0) types.push(u.type);
          return {
            name: u.name, work: u.work, type: u.type,
            form: u.form, price: Number(u.price) || 0, inRoster: false,
          };
        });
        return { works: works, types: types, units: units };
      },
      lineOf: function (name) { return groupLineOf(readGroup(), clean(name)); },
      lineMax: function () { return GROUP_LINE_MAX; },
      // 建筑等级：升到 want 级，花 单价 × 目标等级 × 座数
      upgrade: function (name, want) { return groupUpgrade(name, want); },
      levelOf: function (name) { return groupLevelOf(readGroup(), clean(name)); },
      levelCost: function (name, want) {
        const b = groupBuildings().find(function (x) { return x.name === clean(name); });
        if (!b) return null;
        return groupLevelCost(b.price, b.qty, b.level, Number(want) || b.level + 1);
      },
      // 等级上限用函数形式返回：GROUP_LEVEL_MAX 是 const，api 对象在它初始化之前就建好了
      levelMax: function () { return GROUP_LEVEL_MAX; },
      // 分销渠道：把某样物资本回合新产的部分挂到自己的上市公司名下按比例折现
      setSale: function (mat, firm, ratio) { return groupSetSale(mat, firm, ratio); },
      // 出售：直接从仓库存量里卖 n 个单位换 CR（n 不填/<=0 = 全卖）
      sell: function (mat, n) { return groupSell(mat, n); },
      currency: isCurrencyMat,
      matPrice: groupMatPrice,
      firms: function () {
        try {
          return readMarket().list.filter(function (c) { return c.mine; }).map(function (c) {
            return { code: c.code, name: c.name, price: c.price, cat: c.cat || '', catName: stockCatName(c.cat) };
          });
        } catch (e) { return []; }
      },
      systemText: groupSystemText,
      ctxText: groupCtxText,
      plan: parseGroupPlan,
      block: parseGroupBlock,
      log: function () { return groupState().log; },
    },
    groupState: groupState, groupTurn: groupTurn,
    cartList: cartList, cartAdd: cartAdd, cartCheckout: cartCheckout,
    spermLoan: spermLoan, spermLoanCost: SPERM_LOAN,
    spermSend: spermLoanAndSend, spermText: spermLoanText,
    setSpermText: setSpermLoanText, persona: personaName,
    loanTimes: function () { return (readLedger().loans || []).length; },
    setMoney: setMoney, addMoney: addMoney, clearRoster: clearRoster,
    exportRoster: exportRoster, verify: verify, resync: resync, reload: reload,
    settings: settings, setInject: setInject, applyTheme: applyTheme,
    // v3.7.0 界面偏好：密度与性能档，存在全局设置里，换聊天不丢
    uiPref: function () { const S = readSettings(); return { density: S.density, perf: S.perf }; },
    setUiPref: setUiPref,
    // 编制摘要：看 / 改 / 试注入。brief() 给面板渲染，save 只改传进来的字段，
    // inj() 是「立刻按当前设置塞一次」，面板上改完想马上生效又不想等下一轮生成时用。
    brief: function () { return briefState(); },
    briefSave: function (patch) { return briefSave(patch); },
    briefReset: function () { return briefReset(); },
    briefInject: function () { return injectBrief(briefState()); },
    briefWithdraw: function () { return withdrawBrief(); },
    briefOnce: function () { return { text: rosterBrief(), keyScan: rosterKeyScan(), tag: BRIEF_TAG_OPEN.slice(1, -1) }; },
    book: function () { return wbName || ''; },
    recruitWb: {
      auto: function (on) {
        const v = recruitWbAuto(on);
        if (on !== undefined && v) recruitWbSyncSoon({});
        return v;
      },
      sync: recruitWbSync,
      syncSoon: recruitWbSyncSoon,
      allOff: function () { return recruitWbSync({ allOff: true, force: true }); },
    },
    skinCycle: {
      state: skinCycleState,
      enabled: skinCycleEnabled,
      random: skinCycleRandomEnabled,
      interval: skinCycleInterval,
      set: setSkinCycleEnabled,
      setRandom: setSkinCycleRandom,
      setInterval: setSkinCycleInterval,
      pick: setUnitSkinPick,
      getPick: skinCycleEffectiveSkin,
      reset: resetSkinCycle,
      onGeneration: skinCycleOnGeneration,
    },
    classify: {
      state: classState, mode: setClassMode, run: aiClassify, clear: clearClass,
      log: classLog, prompt: classPrompt, setPrompt: classPromptSet, defaultPrompt: function () { return CLASS_SYS; },
      importFile: importClass,
      template: function (kind) { return kind === 'json' ? CLASS_TPL_JSON : CLASS_TPL_CSV; },
    },
    ai: {
      cfg: aiCfg, save: saveAiCfg, analyze: aiAnalyze, apply: applyAiDiff,
      undo: undoAiEntry, log: readAiLog, ready: aiTransportReady, revert: revertForMessage,
      models: aiModels,
      // 落盘前的最后一道防线：把模型报的 diff 判成「重放购物车那一单」就削成空变化。
      // 单独开出来是为了能在离线验收里直接喂假 diff 验它，不必真发一次请求。
      guard: cartPaidGuard,
      clearLog: function () {
        try { setVar('chat', VAR_AI_LOG, []); } catch(e){ swallow('invariant', '写入存储', e); }
      },
    },
    // 系统提示词：副模型实际会发的每一段都在这里，能看能改（写空＝用内置原文）
    prompts: {
      list: promptEntries,
      set: promptSave,
      reset: promptReset,
      merged: promptMerged,
      text: function (key) {
        const it = promptEntries().filter(function (x) { return x.key === key; })[0];
        return it ? it.text : '';
      },
    },
    // 每回合那一次合并请求：账本 + 行情一起交，手动「立刻结算这一楼」也走这里
    turn: {
      settle: turnSettle, once: turnOnMessage,
      prompt: function () { return { system: mergedSystemText(readMarket()), user: mergedContextText(aiCfg()) }; },
      group: function () { return { system: groupSystemText(), ctx: groupCtxText() }; },
    },
    // 下轮参考图发送（方案 B）：手动待发队列、单张图常驻锁定、图鉴选图与可选自动补充识别
    vision: {
      state: function () { return typeof visionGetState === 'function' ? visionGetState() : null; },
      setCfg: function (patch) { return typeof visionWriteCfg === 'function' ? visionWriteCfg(patch) : null; },
      catalog: function (q, onlyRoster) { return typeof visionCatalog === 'function' ? visionCatalog(q, onlyRoster) : { total: 0, items: [] }; },
      queueAdd: function (item) { return typeof visionQueueAdd === 'function' ? visionQueueAdd(item) : null; },
      queueRemove: function (url) { return typeof visionQueueRemove === 'function' ? visionQueueRemove(url) : null; },
      queueToggle: function (item) { return typeof visionQueueToggle === 'function' ? visionQueueToggle(item) : null; },
      queuePin: function (url, on) { return typeof visionQueuePin === 'function' ? visionQueuePin(url, on) : null; },
      queueClear: function (includePinned) { return typeof visionQueueClear === 'function' ? visionQueueClear(includePinned) : null; },
      toggle: function (url, on) { return typeof visionToggleItem === 'function' ? visionToggleItem(url, on) : null; },
      setAll: function (on) { return typeof visionSetAll === 'function' ? visionSetAll(on) : null; },
      block: function (name) { return typeof visionBlockName === 'function' ? visionBlockName(name) : null; },
      unblock: function (name) { return typeof visionUnblockName === 'function' ? visionUnblockName(name) : null; },
      clearBlocked: function () { return typeof visionClearBlocked === 'function' ? visionClearBlocked() : null; },
      refresh: function (txt) { return typeof visionRefreshDraft === 'function' ? visionRefreshDraft(txt) : null; },
      onChange: function (fn) { return typeof visionSubscribe === 'function' ? visionSubscribe(fn) : function () {}; },
    },
  };
  /* 编制变动后同步悬浮球上的徽标。放在这里而不是面板里，
     是因为脚本按钮、楼层形态、悬浮窗都走同一批入口。 */
  const syncFab_ = typeof syncFab === 'function' ? syncFab : function () {};
  ['recruit', 'recruitByName', 'refund', 'setMoney', 'addMoney', 'clearRoster'].forEach(function (k) {
    const raw = api[k];
    api[k] = function () {
      const r = raw.apply(null, arguments);
      try { syncFab_(); } catch(e){ swallow('noisy', '摆放浮窗', e); }
      return r;
    };
  });

  return api;
