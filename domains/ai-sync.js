/* ====================== 外部模型同步 ====================== */
/* 思路：主模型负责写故事，副模型只做一件事——读最近一段剧情，
   判断编制和资金发生了什么变化，吐一个 JSON。
   这里只管「拿到 JSON → 校验 → 落到账本 → 记日志（可撤销）」。

   两种送请求的方式：
   - 'http'：直连任意 OpenAI 兼容端点（自己填地址/密钥/模型）。
   - 'st'  ：走酒馆后端，也就是 generateRaw + custom_api，
             好处是能复用酒馆里已配好的源和代理预设，不受浏览器跨域限制。 */

const VAR_AI_LOG = 'zb_ai_log';
const AI_LOG_MAX = 20;

const AI_DEFAULTS = {
  enabled: true,
  mode: 'auto',            // auto = 直接应用；preview = 只算不写，等人点确认
  transport: 'http',       // http = 直连；st = 走酒馆 generateRaw
  apiurl: '',
  key: '',
  model: '',
  source: 'openai',
  proxyPreset: '',
  history: 8,
  timeout: 45000,
  maxTokens: 0,            // 副模型单次输出 token 上限，0 = 不设上限
  applyUnits: true,
  models: [],              // 上次拉取到的模型名缓存
};

function aiCfg() {
  const S = readSettings();
  const a = (S.ai && typeof S.ai === 'object') ? S.ai : {};
  const out = Object.assign({}, AI_DEFAULTS, a);
  out.enabled = !!out.enabled;
  out.mode = out.mode === 'preview' ? 'preview' : 'auto';
  out.transport = out.transport === 'st' ? 'st' : 'http';
  out.applyUnits = out.applyUnits !== false;
  out.history = clamp(Math.floor(Number(out.history) || 8), 1, 40);
  out.timeout = clamp(Math.floor(Number(out.timeout) || 45000), 5000, 180000);
  out.maxTokens = clamp(Math.floor(Number(out.maxTokens) || 0), 0, 32000);
  out.models = Array.isArray(out.models) ? out.models.filter(function (x) { return typeof x === 'string'; }) : [];
  return out;
}

function saveAiCfg(patch) {
  const S = readSettings();
  const next = Object.assign(aiCfg(), patch || {});
  // 白名单：别把面板传来的杂项写进设置里
  const clean = {
    enabled: !!next.enabled,
    mode: next.mode === 'preview' ? 'preview' : 'auto',
    transport: next.transport === 'st' ? 'st' : 'http',
    apiurl: String(next.apiurl || '').trim(),
    key: String(next.key || '').trim(),
    model: String(next.model || '').trim(),
    source: String(next.source || 'openai').trim(),
    proxyPreset: String(next.proxyPreset || '').trim(),
    history: clamp(Math.floor(Number(next.history) || 8), 1, 40),
    timeout: clamp(Math.floor(Number(next.timeout) || 45000), 5000, 180000),
    maxTokens: clamp(Math.floor(Number(next.maxTokens) || 0), 0, 32000),
    applyUnits: next.applyUnits !== false,
    models: Array.isArray(next.models)
      ? next.models.filter(function (x) { return typeof x === 'string' && x; }).slice(0, 300)
      : [],
  };
  S.ai = clean;
  writeSettings(S);
  return clean;
}

function readAiLog() {
  const raw = getVar('chat', VAR_AI_LOG);
  return Array.isArray(raw) ? raw : [];
}

function pushAiLog(entry) {
  const list = readAiLog();
  list.unshift(entry);
  while (list.length > AI_LOG_MAX) list.pop();
  try { setVar('chat', VAR_AI_LOG, list); } catch(e){ swallow('invariant', '写入存储', e); }
  return list;
}

/* ---------- 读上下文 ---------- */

function chatSlice(n) {
  const need = Math.max(2, Number(n) || 2);
  const out = [];
  try {
    const last = Number(getLastMessageId());
    if (!isFinite(last) || last < 0) return [];
    // 从聊天末尾按窗口向前取，避免旧聊天（上千楼）每次结算全量拉取 0-last
    let hi = last;
    let step = Math.max(need * 3, 24);
    while (hi >= 0 && out.length < need) {
      const lo = Math.max(0, hi - step + 1);
      const msgs = getChatMessages(lo + '-' + hi, { include_swipes: false }) || [];
      const chunk = [];
      for (let i = 0; i < msgs.length; i += 1) {
        const m = msgs[i];
        if (!m || m.is_system || m.role === 'system') continue;
        const text = String(m.message != null ? m.message : (m.mes != null ? m.mes : '')).trim();
        if (!text) continue;
        const isUser = m.role === 'user' || m.is_user === true;
        chunk.push({ role: isUser ? '用户' : '角色', text: text });
      }
      if (chunk.length) {
        for (let i = chunk.length - 1; i >= 0; i -= 1) out.unshift(chunk[i]);
      }
      hi = lo - 1;
      step = 60;
    }
  } catch(e){ swallow('noisy', '读聊天记录', e); }
  /* 至少留 2 条：一轮 = 玩家那一句 + 它的回复。回看设成 1 时如果真只取 1 条，
     留下的永远是 AI 自己那段，玩家本轮的指令（「招募单位」「让她出战」）反而被切掉，
     模型就只剩一堆旁白可依据——这正是把编制现状读成新招募的土壤之一。 */
  return out.slice(-need);
}

/* 把窗口拆成「本轮」与「前情」。
   结算是一层结一次（turnOnMessage），但窗口里还躺着上一层、上上层的招募正文。
   模型于是把同一件事按窗口顺序又结一遍：样本里 #8 只招募一次，
   之后每一层的模型都读到「支付 5380 招了两名」，就每层再 +2、再扣 5380。
   本轮 = 最近一条用户输入 + 它之后那条角色回复；更早的一律归前情，只供理解语境。 */
const ROUND_LIMIT = 0;       // 0 = 不截断本轮正文，完整传给副模型
const BEFORE_LIMIT = 1500;   // 前情正文的截断长度：只用来认人认地认局势

/** 从大模型回复里提取 <content>...</content> 之间的纯剧情；
 *  用户发言原样保留；若 AI 回复不含 <content> 标签，则退回剥离思考链与 style/script 后的正文。 */
function extractStoryContent(raw, isUser) {
  const s = String(raw == null ? '' : raw);
  if (!s.trim()) return '';
  if (isUser) return s.trim();
  const blocks = [];
  const re = /<content(?:\s[^>]*)?>([\s\S]*?)<\/content>/gi;
  let m;
  while ((m = re.exec(s)) !== null) {
    const body = String(m[1] || '').trim();
    if (body) blocks.push(body);
  }
  if (blocks.length) return blocks.join('\n\n');
  const open = /<content(?:\s[^>]*)?>([\s\S]*)$/i.exec(s);
  if (open) {
    const tail = String(open[1] || '').trim();
    if (tail) return tail;
  }
  return s
    .replace(/<think(?:\s[^>]*)?>[\s\S]*?<\/think>/gi, '')
    .replace(/<thinking(?:\s[^>]*)?>[\s\S]*?<\/thinking>/gi, '')
    .replace(/<style(?:\s[^>]*)?>[\s\S]*?<\/style>/gi, '')
    .replace(/<script(?:\s[^>]*)?>[\s\S]*?<\/script>/gi, '')
    .trim();
}

function splitRound(msgs) {
  const list = Array.isArray(msgs) ? msgs : [];
  if (!list.length) return { now: [], before: [] };
  let ai = -1;
  for (let i = list.length - 1; i >= 0; i--) {
    if (list[i] && list[i].role !== '用户') { ai = i; break; }
  }
  // 最后一条不是角色回复（刚发出指令、还没生成完）：本轮就只有这一条用户输入
  if (ai < 0) return { now: list.slice(-1), before: list.slice(0, -1) };
  let start = ai;
  for (let i = ai - 1; i >= 0; i--) {
    if (list[i] && list[i].role === '用户') { start = i; break; }
  }
  return { now: list.slice(start), before: list.slice(0, start) };
}

function transcriptOf(msgs, limit) {
  return (Array.isArray(msgs) ? msgs : []).map(function (m) {
    const role = (m && m.role) ? m.role : '角色';
    const raw = String(m && m.text != null ? m.text : '');
    const body = extractStoryContent(raw, role === '用户');
    const t = (limit > 0 && body.length > limit) ? (body.slice(0, limit) + '…（截断）') : body;
    return '[' + role + '] ' + t;
  }).join('\n\n');
}

function rosterText() {
  let L;
  try { L = Engine.ledger(); } catch (e) { return '（账本还没就绪）'; }
  const lines = ['资金：' + fmtMoney(L.money) + ' CR', '在役单位合计 ' + L.count + ' 个'];
  if (!L.roster.length) {
    lines.push('编制：空');
  } else {
    lines.push('编制（单位名 → 数量）：');
    L.roster.slice(0, 60).forEach(function (r) {
      lines.push('- ' + r.name + ' × ' + r.qty);
    });
    if (L.roster.length > 60) lines.push('- …（还有 ' + (L.roster.length - 60) + ' 种未列出）');
  }
  return lines.join('\n');
}

/* 把「剧情里真的出现了的单位名」挑出来给模型当候选，
   避免它把名字写得似是而非，也省得把 778 条全塞进提示词。 */
function nameCandidates(text, limit) {
  let d;
  try { d = Engine.index(); } catch (e) { return []; }
  const hay = String(text || '');
  const hits = [];
  for (const u of d.units) {
    if (hay.indexOf(u.name) >= 0) hits.push(u);
    if (hits.length >= (limit || 40)) break;
  }
  return hits;
}

function buildContextText(cfg) {
  const parts = [];
  const msgs = chatSlice(cfg.history);
  parts.push('【当前账本】\n' + rosterText());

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

  parts.push('【任务】只输出一个 JSON 对象，字段见系统提示。');
  return parts.join('\n\n');
}

/* 账本判定规则（1–7）与字段说明单独拎出来：每回合合并成一次请求时，
   这套规则要和当前市场的行情规则拼进同一份系统提示，两边共用一份原文。 */
const AI_LEDGER_RULES = [
  '1. 只统计剧情里**已经明确发生**的增减：新招募、战损、遣散、缴获、购买、赔付、赏金、补给消耗等。',
  '   计划、假设、威胁、梦境、回忆、未定事项，一律不计。',
  '2. money 写「结算后的持有资金绝对值」，不是增减量；没有资金变动就省略这个字段。',
  '3. units 只列出**数量发生变化**的单位，写结算后的绝对值；没变化的不要列，也不要重复列出全部编制。',
  '4. 单位名必须原样取自【当前账本】或【可招募名录】。拿不准就省略，宁可漏记也不要编。',
  '5. 招募要花钱：以单价买入 n 个，money 应当减少 单价×n。遣散/战死不退款。',
  '6. 不得创造记载中没有的单位，不得虚构剧情，不得输出负数数量。',
  '7. 【建筑】座数只由玩家在面板自己增减，units 里**绝不允许**出现建筑（【集团建筑】段里的那些）的座数变化。',
  '   建筑一律落在这颗亚空间私属行星上，不在玩家当前所在的世界：剧情写到它们的位置时以此为准。',
  '   建筑每回合产出入库、财报好看、工厂扩建完毕，都不等于座数 +1；需要扩产能就写进 reason，别动 units。',
  '8. 只结算【本轮】里发生的事。【前情】是上一轮及更早的旧账，**那一轮已经结算过、已经写进账本了**：',
  '   前情里出现过的招募、购买、战损，不得在这里再算一次；【本轮】里没写新进展，就输出空变化。',
  '9. 【当前账本】是**结算前的既成事实**，不是本回合的待办：编制里已经有「某某 × N」，说明这几个早就入编了。',
  '   只有当【本轮】正文明确写出"又招募/新增/增补 N 个"时，才把它的数量往上加；复述单位名、调度它出战、',
  '   给它下命令、剧情里提到它——都不产生任何数量变化。没有真实变化时，units 必须是空数组 []。',
  '10. 【购物结算】段若说本回合已下单并扣款，那笔支出**已经落账**，理由是【当前账本】的资金已经扣过了：',
  '    不要再把同样的钱从 money 里扣第二遍，也不要重复把同样的单位再加一遍。',
];

const AI_LEDGER_FIELDS = [
  '字段说明：',
  '- money：结算后的资金绝对值（整数，单位 CR）。无变化可省略或写 null。',
  '- units：数组，每项 {"name": 单位名, "count": 结算后数量}。数量为 0 表示已全部减员。',
  '  建筑（【集团建筑】段里的）不要写进 units——座数由玩家在面板维护，模型改了也会被丢弃。',
  '- reason：一句话说明依据（中文，40 字以内）。',
  '- confidence：0 到 1 的把握程度。',
];

const AI_SYSTEM_BASE = [
  '你是《异世界招募书》战役的结算引擎，以全知、客观的第三人称视角工作。',
  '你只需要在一次请求里你要做完两件事，不续写剧情、不进行角色扮演、不输出任何解释。',
  '',
  '【判定规则】',
].concat(AI_LEDGER_RULES, [
  '11. 只能输出 JSON，不要解释，不要代码块围栏，不要多余文字。',
  '',
  '【输出格式】',
  '{"money": 9988000, "units": [{"name": "龙帝禁军·镇岳卫", "count": 4}], "reason": "简短中文说明", "confidence": 0.8}',
  '',
]).concat(AI_LEDGER_FIELDS).join('\n');

/* ---------- 送请求 ---------- */

function aiTransportReady(cfg) {
  if (cfg.transport === 'st') {
    if (!cfg.proxyPreset && !cfg.apiurl && !cfg.model) {
      return '走酒馆后端时需要填「模型名」，或选一个代理预设';
    }
    return '';
  }
  if (!cfg.apiurl) return '尚未配置 API 地址';
  if (!cfg.model) return '尚未指定模型名称';
  return '';
}

function openAiEndpoint(url) {
  const base = String(url || '').trim().replace(/\/+$/, '');
  if (!base) return '';
  if (/\/chat\/completions$/i.test(base)) return base;
  return base + '/chat/completions';
}

/* 由 chat 地址反推 models 地址：
   https://x/v1/chat/completions → https://x/v1/models
   https://x/v1                  → https://x/v1/models
   https://x                     → https://x/models  */
function modelsEndpoint(url) {
  const base = String(url || '').trim().replace(/\/+$/, '').replace(/\/chat\/completions$/i, '');
  if (!base) return '';
  if (/\/models$/i.test(base)) return base;
  return base + '/models';
}

/* 各家的 /models 返回形状不太一样，这里都认 */
function pickModelIds(j) {
  const out = [];
  const push = function (v) {
    const s = String(v == null ? '' : v).trim();
    if (s && out.indexOf(s) < 0) out.push(s);
  };
  if (!j) return out;
  const arr = Array.isArray(j) ? j
    : (Array.isArray(j.data) ? j.data
      : (Array.isArray(j.models) ? j.models : null));
  if (arr) {
    for (const it of arr) {
      if (typeof it === 'string') push(it);
      else if (it && typeof it === 'object') push(it.id || it.name || it.model);
    }
  }
  return out.sort(function (a, b) { return a.localeCompare(b); });
}

/**
 * 用地址 + 密钥把可用模型拉下来，供面板做下拉选择。
 * 优先走酒馆后端（getModelList，不受浏览器跨域限制），拿不到再直连 /models。
 */
async function aiModels(opt) {
  const o = opt || {};
  const cfg = Object.assign(aiCfg(), o);
  const url = String(cfg.apiurl || '').trim();
  let stErr = '';

  if (!o.directOnly && typeof getModelList === 'function') {
    try {
      const list = await getModelList({ apiurl: url, key: cfg.key || '' });
      const ids = pickModelIds(list);
      if (ids.length) {
        try { saveAiCfg({ models: ids }); } catch(e2){ swallow('noisy', '副模型控制', e2); }
        return { ok: true, list: ids, via: 'st' };
      }
      stErr = '酒馆后端返回了空列表';
    } catch (e) {
      stErr = String(e && e.message ? e.message : e);
    }
  }

  if (!url) {
    return {
      ok: false,
      error: stErr ? ('酒馆后端读取失败：' + stErr + '；直连模式需预先填写 API 地址') : '尚未配置 API 地址',
    };
  }

  const ep = modelsEndpoint(url);
  const ctl = typeof AbortController === 'function' ? new AbortController() : null;
  const timer = setTimeout(function () {
    if (ctl) { try { ctl.abort(); } catch(e){ swallow('noisy', '副模型控制', e); } }
  }, Math.min(cfg.timeout, 20000));
  const headers = {};
  if (cfg.key) headers.Authorization = 'Bearer ' + cfg.key;

  try {
    const res = await fetch(ep, { method: 'GET', headers: headers, signal: ctl ? ctl.signal : undefined });
    const txt = await res.text();
    if (!res.ok) throw new Error('接口返回 ' + res.status + '：' + String(txt || '').slice(0, 160));
    let j = null;
    try { j = JSON.parse(txt); } catch (e) {
      throw new Error('/models 返回的不是 JSON（' + ep + '）');
    }
    const ids = pickModelIds(j);
    if (!ids.length) throw new Error('/models 里没解析到模型名（' + ep + '）');
    try { saveAiCfg({ models: ids }); } catch(e){ swallow('noisy', '副模型控制', e); }
    return { ok: true, list: ids, via: 'http' };
  } catch (e) {
    const msg = String(e && e.message ? e.message : e);
    return { ok: false, error: stErr ? ('酒馆后端：' + stErr + '；直连：' + msg) : msg };
  } finally {
    clearTimeout(timer);
  }
}

/* 从一条 chat.completion 的 choice 里抠出正文。
   要兼容的情况：
   - message.content 是字符串（最常见）
   - message.content 是分片数组 [{type:'text',text}]（多模态接口）
   - 推理模型把正文全塞进 reasoning_content，content 是空的
   - 直接给了 text（补全接口的老写法） */
function pickMessageText(pick) {
  if (!pick) return '';
  const m = pick.message || {};
  const flat = (v) => {
    if (typeof v === 'string') return v;
    if (Array.isArray(v)) {
      return v.map((p) => (typeof p === 'string' ? p : (p && (p.text || p.content)) || '')).join('');
    }
    return '';
  };
  const main = flat(m.content) || flat(pick.text);
  if (main) return main;
  // 推理模型：正文可能只落在 reasoning 里
  const think = flat(m.reasoning_content) || flat(m.reasoning) || flat(pick.reasoning_content);
  return think || '';
}

/* 副模型单次输出上限：设置里填了就封顶；调用方自己报的更小预算仍然生效。
   o.cap === false 表示这次调用不受上限约束（分类解析这种要长输出的）。 */
function aiCapTokens(cfg, want, o) {
  const cap = (o && o.cap === false) ? 0
    : clamp(Math.floor(Number(cfg && cfg.maxTokens) || 0), 0, 32000);
  const base = (want === 0 || want == null) ? 0
    : clamp(Number(want) || 0, 64, 32000);
  if (!cap) return base;
  return base ? Math.min(base, cap) : cap;
}

function aiFetch(cfg, sys, user, opt) {
  const o = opt || {};
  // 0 = 不设上限（行情那种长输出用）；其余调用仍给 1500，账本结算不需要更长预算
  // 默认不设上限（0 = 不发 max_tokens 字段）；只有调用方自己报了预算才照办
  const maxTokens = aiCapTokens(cfg, o.maxTokens, o);
  const url = openAiEndpoint(cfg.apiurl);
  const ctl = typeof AbortController === 'function' ? new AbortController() : null;
  let timedOut = false;
  const timer = setTimeout(function () {
    timedOut = true;
    if (ctl) { try { ctl.abort(); } catch(e){ swallow('noisy', '副模型控制', e); } }
  }, cfg.timeout);

  const headers = { 'Content-Type': 'application/json' };
  if (cfg.key) headers.Authorization = 'Bearer ' + cfg.key;

  const body = {
    model: cfg.model,
    messages: [
      { role: 'system', content: sys },
      { role: 'user', content: user },
    ],
    temperature: 0.1,
    stream: false,
  };
  // 0 表示不设上限：字段干脆不发，交给服务端按自己的默认来
  if (maxTokens) body.max_tokens = maxTokens;

  return fetch(url, {
    method: 'POST',
    headers: headers,
    body: JSON.stringify(body),
    signal: ctl ? ctl.signal : undefined,
  }).then(function (res) {
    return res.text().then(function (txt) {
      clearTimeout(timer);
      if (!res.ok) {
        throw new Error('接口返回 ' + res.status + '：' + String(txt || '').slice(0, 220));
      }
      let j = null;
      try { j = JSON.parse(txt); } catch (e) { throw new Error('接口返回的不是 JSON：' + String(txt).slice(0, 160)); }
      const pick = j && j.choices && j.choices[0];
      const content = pickMessageText(pick);
      if (!content) {
        // 空回复十有八九是推理模型把预算全烧在思考上了，把线索说清楚
        const fr = pick && pick.finish_reason;
        let hint = '';
        if (fr === 'length') hint = '（输出被 ' + (maxTokens ? ('max_tokens=' + maxTokens) : '服务端上限') + ' 截断了，多半是推理模型把预算花在思考上，换非推理模型或调大超时）';
        else if (fr) hint = '（finish_reason=' + fr + '）';
        else if (j && j.choices && !j.choices.length) hint = '（choices 是空的）';
        throw new Error('接口没有返回内容' + hint + '：' + String(txt).slice(0, 200));
      }
      return content;
    });
  }, function (err) {
    clearTimeout(timer);
    if (timedOut) throw new Error('请求超时（' + Math.round(cfg.timeout / 1000) + ' 秒）');
    throw err;
  });
}

async function aiViaSt(cfg, sys, user, opt) {
  if (typeof generateRaw !== 'function') {
    throw new Error('当前酒馆助手版本没有 generateRaw，请更新酒馆助手，或改用「直连」传输方式');
  }
  const o = opt || {};
  const custom = { source: cfg.source || 'openai' };
  if (cfg.proxyPreset) custom.proxy_preset = cfg.proxyPreset;
  if (cfg.apiurl) custom.apiurl = cfg.apiurl;
  if (cfg.key) custom.key = cfg.key;
  if (cfg.model) custom.model = cfg.model;
  // 推理模型不给足预算就只吐思考、不吐正文
  const stMax = aiCapTokens(cfg, o.maxTokens, o);
  if (stMax) custom.max_tokens = stMax;

  const gid = 'zb-ai-' + Date.now() + '-' + Math.random().toString(36).slice(2, 7);
  let timedOut = false;
  const timer = setTimeout(function () {
    timedOut = true;
    try { if (typeof stopGenerationById === 'function') stopGenerationById(gid); } catch(e){ swallow('noisy', '副模型控制', e); }
  }, cfg.timeout);

  try {
    const out = await generateRaw({
      user_input: user,
      ordered_prompts: [
        { role: 'system', content: sys },
        'user_input',
      ],
      custom_api: custom,
      should_silence: true,
      generation_id: gid,
      max_chat_history: 0,
    });
    const txt = typeof out === 'string' ? out : String((out && out.content) || '');
    if (!txt) throw new Error('酒馆后端返回了空内容（可能是推理模型把预算花在思考上，换非推理模型试试）');
    return txt;
  } catch (e) {
    if (timedOut) throw new Error('请求超时（' + Math.round(cfg.timeout / 1000) + ' 秒）');
    throw e;
  } finally {
    clearTimeout(timer);
  }
}

/* ---------- 解析与校验 ---------- */

function stripFence(text) {
  let s = String(text || '').trim();
  s = s.replace(/^```[a-zA-Z]*\s*/m, '').replace(/```\s*$/, '').trim();
  return s;
}

function pickJson(text) {
  const s = stripFence(text);
  const a = s.indexOf('{');
  const b = s.lastIndexOf('}');
  if (a < 0 || b <= a) throw new Error('模型没有返回 JSON：' + String(text || '').slice(0, 160));
  return s.slice(a, b + 1);
}

function parseJsonLoose(text) {
  return parseJsonBody(pickJson(text), function (body) {
    return '模型返回的 JSON 解析失败：' + body.slice(0, 160);
  });
}
