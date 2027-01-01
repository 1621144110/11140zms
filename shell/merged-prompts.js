/* ---------- 合并成一次请求：账本 + 集团 ----------
   行情改由本地引擎每 10 秒推进（src/domains/stock.js），不再让副模型定涨跌，
   所以这里只剩 A 账本与 C 集团两段。 */
function mergedSystemText(market) {
  const m = market || readMarket();
  const bs = groupBuildings();
  const withGroup = bs.length > 0;
  const head = [
    '你是《异世界招募书》战役的结算引擎，以全知、客观的第三人称视角工作。',
    '你只需要在一次请求里做完' + (withGroup ? '两' : '一') + '件事，不续写剧情、不进行角色扮演、不输出任何解释。',
    'A. 结算账本：读最近一段剧情，判断玩家一方的资金与编制发生了哪些变化。',
  ];
  if (withGroup) head.push('B. 集团产能：按剧情判定集团里那些「产能随剧情」的建筑这回合出了多少货；'
    + '清单里标「产能数据缺失·待评估」的建筑，按正文给它一份 1 级单座产能评估。');
  const out = head.concat(['', '══════ A · 账本 ══════', promptOf('ledger', AI_SYSTEM_BASE)]);
  if (withGroup) out.push('', '══════ B · 集团产能 ══════', groupSystemText());
  out.push('', '══════ 合并输出 ══════');
  out.push('把各段的结果放进同一个 JSON 对象，只输出这一个对象。不要解释，不要代码块围栏：');
  out.push(withGroup
    ? '{"ledger": {A 的那套字段}, "building": {B 的那套字段}}'
    : '{"ledger": {A 的那套字段}}');
  out.push('· 每个键都必须有。账本这回合确实没有任何变动时，ledger 写 '
    + '{"money": null, "units": [], "reason": "", "confidence": 0}，不要省略这个键。');
  if (withGroup) {
    out.push('· building 里 days / halt / mult / produce / learn / lineQuota / take / realSale / notes 这些键按本轮剧情如实填写：没有就写空数组或空对象，'
      + '{"days": 1, "halt": [], "mult": {}, "produce": [], "learn": [], "lineQuota": [], "take": [], "realSale": [], "notes": ""}，不要省略。');
  }
  out.push('· JSON 之外不要写任何字。');
  return out.join('\n');
}

/** 合并请求的上下文：账本、市场、名单、集团、剧情各写一遍，三段共用同一份剧本。 */
/* ---------- 提示词清单：面板「系统提示词」那一屏就是照着它画的 ----------
   text 是当前生效的文本（有覆盖就是覆盖），def 是内置原文，custom 表示这段被改过。 */
function promptEntries() {
  const m = readMarket();
  const out = [];
  out.push({
    key: 'ledger', name: '账本结算', tag: 'A',
    when: '每轮回复后自动跑，也用于「立刻分析最新回复」',
    note: '只判断资金与编制变了多少；输出格式那段别删，模型得知道交什么 JSON。',
    def: AI_SYSTEM_BASE,
  });
  out.push({
    key: 'group', name: '集团产能', tag: 'C',
    when: '只有在集团里有建筑时才拼进合并请求',
    note: '定建筑的出货量；没建筑时这段不发送。',
    def: groupSystemTextRaw(),
  });
  out.push({
    key: 'classify', name: '分类解析', tag: '—',
    when: '「分类」页点「AI 解析分类」时单独发一条',
    note: '存在分类库里，和分类页那个「提示词」按钮是同一份，改哪边都生效。',
    def: CLASS_SYS,
    alt: { read: function () { return classPrompt(); }, write: function (t) { return classPromptSet(t); } },
  });
  return out.map(function (e) {
    const custom = e.alt ? !!promptOverrideClass() : !!promptOverride(e.key);
    const text = e.alt ? e.alt.read() : promptOf(e.key, e.def);
    return {
      key: e.key, name: e.name, tag: e.tag, when: e.when, note: e.note,
      def: e.def, text: text, custom: custom,
      chars: text.length, defChars: e.def.length, limit: PROMPT_LIMIT,
      active: !!e.active,
    };
  });
}

function promptOverrideClass() {
  try {
    const st = classStore();
    return !!(st && typeof st.prompt === 'string' && st.prompt.trim());
  } catch (e) { return false; }
}

function promptSave(key, text) {
  const k = String(key || '');
  if (!k) return { ok: false, error: '没指定是哪一段' };
  const t = typeof text === 'string' ? text.slice(0, PROMPT_LIMIT) : '';
  if (k === 'classify') {
    // 分类提示词存在分类库里（历史原因），走引擎那个口子写，别另开一份存储
    try {
      const r = Engine.classify.setPrompt(t);
      return { ok: true, key: k, custom: !!r.custom };
    } catch (e) {
      return { ok: false, error: String(e && e.message ? e.message : e) };
    }
  }
  const S = readSettings();
  const bag = Object.assign({}, S.prompts || {});
  if (t.trim()) bag[k] = t; else delete bag[k];
  S.prompts = bag;
  writeSettings(S);
  return { ok: true, key: k, custom: !!bag[k] };
}

function promptReset(key) {
  return promptSave(key, '');
}

/* 实际会发出去的那条 system：合并请求全文 + 各段长度，用来让人核对 */
function promptMerged(mode) {
  const m = readMarket();
  if (mode) m.mode = stockModeKey(mode);
  let system = '';
  let err = '';
  try { system = mergedSystemText(m); }
  catch (e) { err = String(e && e.message ? e.message : e); }
  return {
    ok: !err, error: err, system: system, chars: system.length,
    lines: system ? system.split('\n').length : 0,
    parts: promptEntries().filter(function (e) { return !e.alt; })
      .map(function (e) { return { key: e.key, name: e.name, custom: e.custom, chars: e.text.length }; }),
  };
}

function mergedContextText(cfg) {
  const c = cfg || aiCfg();
  const parts = [];

  parts.push('【当前账本】\n' + rosterText());
  if (groupBuildings().length) parts.push(groupCtxText());

  const msgs = chatSlice(c.history);
  const cut = splitRound(msgs);
  const nowText = transcriptOf(cut.now, ROUND_LIMIT);
  const beforeText = transcriptOf(cut.before, BEFORE_LIMIT);
  if (nowText) parts.push('【本轮】\n' + nowText);
  if (beforeText) parts.push('【前情（只用来理解语境，这里发生过的事上一轮已经结算过，不得再次结算）】\n' + beforeText);

  const cands = nameCandidates(nowText + '\n' + beforeText, 40);
  if (cands.length) {
    parts.push('【可招募名录（剧情中出现过的，单位名以此为准）】\n'
      + cands.map(function (u) { return '- ' + u.name + '（' + u.type + '，单价 ' + fmtMoney(u.price) + ' CR）'; }).join('\n'));
  }

  parts.push('【任务】只输出一个 JSON 对象 '
    + (groupBuildings().length ? '{"ledger": …, "building": …}' : '{"ledger": …}')
    + '，各段字段见系统提示。');
  return parts.join('\n\n');
}

/* 一次请求，两段结算：ledger 与 stock 各解析各的、各校验各的、各落各的盘。
   一段坏不连累另一段——账本解析失败行情照样更新，行情空了账本照样结；
   两段都拿不到，才整条算失败。 */
async function turnSettle(opt) {
  const o = opt || {};
  const cfg = aiCfg();
  if (!cfg.enabled) return { ok: false, msg: '副模型还没启用：去「模型同步」里打开' };
  const guard = aiTransportReady(cfg);
  if (guard) return { ok: false, msg: guard };

  const market = readMarket();
  const sys = mergedSystemText(market);
  const user = mergedContextText(cfg);

  const t0 = Date.now();
  const logTurnFail = function (msg, rawTxt) {
    try {
      pushAiLog({
        ts: t0,
        messageId: o.messageId == null ? null : o.messageId,
        mid: o.messageId == null ? null : String(o.messageId),
        ev: o.ev || '',
        ver: VERSION,
        model: cfg.model || cfg.proxyPreset || '(酒馆后端)',
        ok: false,
        error: String(msg || '未知错误'),
        raw: rawTxt ? String(rawTxt).slice(0, 1200) : '',
        applied: false,
        elapsed: Date.now() - t0,
      });
    } catch (e) { swallow('noisy', '写入同步失败日志', e); }
  };

  let raw = '';
  try {
    raw = cfg.transport === 'st'
      ? await aiViaSt(cfg, sys, user)
      : await aiFetch(cfg, sys, user);
  } catch (e) {
    const errMsg = '请求失败：' + String(e && e.message ? e.message : e);
    logTurnFail(errMsg, '');
    return { ok: false, msg: errMsg };
  }
  stockLastRaw = String(raw || '');

  let obj = null;
  try { obj = parseJsonLoose(raw); } catch (e) { obj = null; }
  if (!obj || typeof obj !== 'object') {
    const parseMsg = '模型返回没法解析（' + String(raw || '').trim().slice(0, 80) + '）';
    logTurnFail(parseMsg, raw);
    return {
      ok: false,
      msg: parseMsg,
      raw: String(raw || '').slice(0, 400),
    };
  }

  // 正常是 {"ledger":…,"building":…}；模型偷懒时退一步，在顶层找账本字段。
  // building 还要认 {"group":…} / {"gang":…} 这类换名字的写法，以及模型把 C 段的
  // halt/mult/produce 直接摊在顶层的情况。
  const ledgerSrc = (obj.ledger && typeof obj.ledger === 'object') ? obj.ledger
    : ((obj.money !== undefined || obj.units) ? obj : null);
  let groupSrc = null;
  if (obj.building && typeof obj.building === 'object') groupSrc = obj.building;
  else if (obj.group && typeof obj.group === 'object') groupSrc = obj.group;
  else if (obj.factory && typeof obj.factory === 'object') groupSrc = obj.factory;
  else if (obj.halt !== undefined || obj.produce !== undefined || obj.mult !== undefined
    || obj.days !== undefined || obj.take !== undefined || obj.lineQuota !== undefined || obj.realSale !== undefined) {
    // 摊在顶层：把集团键摘出来当 C 段，别让它们污染账本判定
    groupSrc = {
      days: obj.days, halt: obj.halt, mult: obj.mult, produce: obj.produce,
      learn: obj.learn, lineQuota: obj.lineQuota, take: obj.take, realSale: obj.realSale, notes: obj.notes,
    };
  }

  const problems = [];
  let ledger = null;
  let group = null;

  if (ledgerSrc) {
    try {
      const diff = normalizeDiff(ledgerSrc);
      ledger = settleLedger(diff, o.messageId == null ? null : o.messageId, cfg, { ts: t0, raw: raw, force: !!o.force, ev: o.ev });
    } catch (e) {
      problems.push('账本 ' + String(e && e.message ? e.message : e));
    }
  } else {
    problems.push('模型没给 ledger');
  }

  // 集团排在账本之后：这回合刚招进来的建筑，从下一回合才开工（这回合的产量按回合初的编制算）
  if (groupSrc) {
    try {
      group = groupTurn({ plan: parseGroupPlan(groupSrc) });
    } catch (e) {
      problems.push('集团 ' + String(e && e.message ? e.message : e));
    }
  }

  if (!ledger && !(group && group.ok)) {
    const emptyMsg = problems.join('；') || '这一回合什么都没结算';
    logTurnFail(emptyMsg, raw);
    return { ok: false, msg: emptyMsg, raw: String(raw || '').slice(0, 400) };
  }

  try { syncFab(); } catch(e){ swallow('noisy', '摆放浮窗', e); }
  return { ok: true, ledger: ledger, group: group, problems: problems, raw: String(raw || '').slice(0, 400) };
}

/* 每回合 AI 回复后的合并结算入口。
   以前这里是两条独立的副模型请求（一条结账本、一条定行情），一回合两道调用、
   两条提示，慢一倍，还经常一条成一条败。现在一次请求把三件事一起交了。 */
let turnBusy = false;
let turnQueued = null;
let turnPendingKey = '';

/* 跨页面认领：同一个聊天在别的页面也装了这份脚本时，两边内存里的钥匙表互不相通，
   所以把「这一条我正在结」写进 chat 变量，600ms 后回读，被别的页面盖掉就让路。
   认领只用来去重：读不到、写不进都当作没有认领（fail-open），不能挡住正常结算。 */
