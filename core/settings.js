/* ====================== 编制摘要（注入设置） ======================
   摘要正文默认每轮现拼（资金 + 在役数 + 前 24 项名单），面板上可以整段改成自己写的台词：
   `text` 非空就用它，空串＝每轮自动生成。
   位置 / 深度 / 顺序 / 身份也可以改，整包存进 zb_settings.brief。
   - 位置走酒馆原生那套（extension_prompt_types）：in_prompt=0、in_chat=1、before=2、none=-1。
     「不发给 AI」用 none，这时只有 should_scan 还在起作用（给世界书扫描器看）。
   - 顺序不是酒馆的参数：同一位置 + 同一深度 + 同一身份下的多段注入，酒馆按注入 id 的
     字典序拼接（public/script.js 的 getExtensionPrompt 先 .sort() 再 join）。所以顺序写进
     id 前缀，`zb-roster-030`，数字小的排在前面。
   - 深度只有 in_chat 有意义（0 = 最后一条消息之前）；换位置时仍然保留，不会丢。 */
const BRIEF_LIMIT = 12000;
const BRIEF_POS = { in_prompt: 0, in_chat: 1, before: 2, none: -1 };
const BRIEF_ROLE = { system: 0, user: 1, assistant: 2 };
const BRIEF_ORDER_DEFAULT = 30;
const BRIEF_DEFAULTS = {
  text: '', pos: 'in_chat', depth: 0, order: BRIEF_ORDER_DEFAULT, role: 'user', scan: true,
};
const BRIEF_POS_LABEL = {
  in_prompt: '提示词内', in_chat: '对话中', before: '故事之前', none: '不发给 AI（仅扫描）',
};

/* 每档位置「上一次真传下去、宿主怎么回的」记这里，只在本次会话内有效，不落盘。
   能力探针把它和类型声明对照着摆出来：声明归声明、实机归实机，两件事分开写。 */
const BRIEF_PROBE = {};

function briefPad(n) {
  let s = String(clamp(Math.floor(Number(n) || 0), 0, 999));
  while (s.length < 3) s = '0' + s;
  return s;
}

/* 注入 id：前缀固定，数字决定同槽位里的先后 */
function briefKey(order) {
  return 'zb-roster-' + briefPad(order);
}

function readBrief(raw) {
  const o = raw && typeof raw === 'object' ? raw : {};
  const pos = typeof o.pos === 'string' && BRIEF_POS[o.pos] != null ? o.pos : BRIEF_DEFAULTS.pos;
  const role = o.role === 'system' || o.role === 'assistant' || o.role === 'user' ? o.role : BRIEF_DEFAULTS.role;
  let depth = Math.floor(Number(o.depth));
  if (!isFinite(depth) || depth < 0) depth = BRIEF_DEFAULTS.depth;
  if (depth > 99) depth = 99;
  let order = Math.floor(Number(o.order));
  if (!isFinite(order) || order < 0) order = BRIEF_DEFAULTS.order;
  if (order > 999) order = 999;
  const text = typeof o.text === 'string' ? o.text.slice(0, BRIEF_LIMIT) : '';
  return { text: text, pos: pos, depth: depth, order: order, role: role, scan: o.scan !== false };
}

/* 设置里的数据库：v3.13.0 起 worldbooks 是数组（按勾选顺序），worldbook 只作
   「第一本」的快捷表示，也用来兼容旧存档。顺序有意义——合并库时同名单位先勾的优先。 */
function wbNameList(S) {
  const s = S || {};
  const out = [];
  const seen = new Set();
  const put = (v) => { const n = clean(v); if (n && !seen.has(n)) { seen.add(n); out.push(n); } };
  (Array.isArray(s.worldbooks) ? s.worldbooks : []).forEach(put);
  put(s.worldbook);
  return out;
}

function wbLabel(list) {
  return (list || []).map(clean).filter(Boolean).join(' + ');
}

function readSettings() {
  try {
    let raw = unwrapStore(VAR_SETTINGS, getVar('global', VAR_SETTINGS)).data;
    if (!raw || typeof raw !== 'object') {
      const legacy = unwrapStore(VAR_SETTINGS, getVar('script', VAR_SETTINGS)).data;
      if (legacy && typeof legacy === 'object') {
        raw = legacy;
        try { setVar('global', VAR_SETTINGS, legacy); } catch (e2) { swallow('invariant', '迁移全局设置', e2); }
      }
    }
    if (raw && typeof raw === 'object') {
      return {
        inject: raw.inject !== false,
        worldbook: typeof raw.worldbook === 'string' ? raw.worldbook : '',
        /* v3.13.0：多选数据库。顺序就是勾选顺序，合并同名单位时先勾的优先。
           worldbook 仍只记第一本，老版本读它不会一本都认不出。 */
        worldbooks: Array.isArray(raw.worldbooks) ? raw.worldbooks.filter(n => typeof n === 'string') : [],
        win: raw.win && typeof raw.win === 'object' ? raw.win : null,
        theme: typeof raw.theme === 'string' && raw.theme ? raw.theme : 'obsidian',
        themeCss: typeof raw.themeCss === 'string' ? raw.themeCss : '',
        themeScheme: (raw.theme === 'porcelain') ? 'light' : (raw.themeScheme === 'light' ? 'light' : 'dark'),
        style: '',
        ai: raw.ai && typeof raw.ai === 'object' ? raw.ai : null,
        classify: raw.classify && typeof raw.classify === 'object' ? raw.classify : null,
        prompts: readPromptBag(raw.prompts),
        loanText: typeof raw.loanText === 'string' ? raw.loanText : '',
        stockText: typeof raw.stockText === 'string' ? raw.stockText : '',
        cartText: typeof raw.cartText === 'string' ? raw.cartText : '',
        stockAuto: raw.stockAuto !== false,
        brief: readBrief(raw.brief),
        battleText: typeof raw.battleText === 'string' ? raw.battleText.slice(0, 8000) : '',
        /* v4.9.0 个人定制共用世界书读取口：优先读 customBooks，向下兼容旧版的 mingqiBooks。 */
        customBooks: Array.isArray(raw.customBooks) && raw.customBooks.length
          ? raw.customBooks.filter(n => typeof n === 'string' && n)
          : (Array.isArray(raw.mingqiBooks) ? raw.mingqiBooks.filter(n => typeof n === 'string' && n) : []),
        mingqiBooks: Array.isArray(raw.customBooks) && raw.customBooks.length
          ? raw.customBooks.filter(n => typeof n === 'string' && n)
          : (Array.isArray(raw.mingqiBooks) ? raw.mingqiBooks.filter(n => typeof n === 'string' && n) : []),
        augAuto: raw.augAuto !== false,
        gaiaTest: raw.gaiaTest === true || raw.augTest === true,
        augTest: raw.gaiaTest === true || raw.augTest === true,
        pillarAuto: raw.pillarAuto !== false,
        mingqiAuto: raw.mingqiAuto !== false,
        crestAuto: raw.crestAuto !== false,
        unitsAuto: raw.unitsAuto !== false,
        playAuto: raw.playAuto !== false,
        gaiaBooks: Array.isArray(raw.gaiaBooks) ? raw.gaiaBooks.filter(n => typeof n === 'string' && n) : [],
        gaiaAuto: raw.gaiaAuto !== false,
        recruitWbAuto: raw.recruitWbAuto !== false,
        skinCycle: raw.skinCycle === true,
        skinCycleRandom: raw.skinCycle === true && raw.skinCycleRandom === true,
        skinCycleInterval: ([1, 3, 5, 10].indexOf(Number(raw.skinCycleInterval)) >= 0 ? Number(raw.skinCycleInterval) : 1),
        /* v3.7.0 界面偏好：密度与性能档。
           存在设置里而不是聊天变量里——换聊天以后界面手感不该跟着变。 */
        density: raw.density === 'compact' ? 'compact' : 'comfortable',
        perf: (raw.perf === 'standard' || raw.perf === 'saver') ? raw.perf : 'auto',
        checkpointMode: (raw.checkpointMode === 'ask' || raw.checkpointMode === 'off') ? raw.checkpointMode : 'auto',
      };
    }
  } catch(e){ swallow('invariant', '读写聊天变量', e); }
  return { inject: true, worldbook: '', worldbooks: [], win: null, theme: 'obsidian', themeCss: '', themeScheme: 'dark', style: '', ai: null, classify: null, prompts: {}, loanText: '', cartText: '', stockText: '', stockAuto: true, brief: readBrief(null), battleText: '', customBooks: [], mingqiBooks: [], augAuto: true, gaiaTest: false, augTest: false, pillarAuto: true, mingqiAuto: true, crestAuto: true, unitsAuto: true, playAuto: true, gaiaBooks: [], gaiaAuto: true, recruitWbAuto: true, skinCycle: false, skinCycleRandom: false, skinCycleInterval: 1, density: 'comfortable', perf: 'auto', checkpointMode: 'auto' };
}

/* v3.7.0：只写界面偏好，别的字段原样带回去。
   单独开一个函数是为了让面板能「点一下立刻生效」，不用把整包设置搬来搬去。 */
function setUiPref(patch) {
  const S = readSettings();
  const o = patch || {};
  if (o.density === 'compact' || o.density === 'comfortable') S.density = o.density;
  if (o.perf === 'auto' || o.perf === 'standard' || o.perf === 'saver') S.perf = o.perf;
  writeSettings(S);
  return { density: S.density, perf: S.perf };
}

function writeSettings(S) {
  setVar('global', VAR_SETTINGS, S);
}

/* ====================== 系统提示词（自动发送，可覆盖） ======================
   副模型每轮只发一条合并请求，system 由几段拼起来：
     A 账本（AI_SYSTEM_BASE）· C 集团产能（groupSystemText）；股市行情改由本地引擎推进，不再进提示词
   另外还有一条独立的「分类解析」（CLASS_SYS，存在分类库里）。
   每一段都留了一个覆盖位：空串＝用内置原文，非空＝整段替换。
   覆盖值存进全局设置（和主题同一个地方），换聊天也还在。 */
const PROMPT_LIMIT = 20000;

function readPromptBag(raw) {
  const out = {};
  if (!raw || typeof raw !== 'object') return out;
  Object.keys(raw).forEach(function (k) {
    const v = raw[k];
    if (typeof v === 'string' && v.trim()) out[k] = v.slice(0, PROMPT_LIMIT);
  });
  return out;
}

function promptOverride(key) {
  try {
    const bag = readSettings().prompts || {};
    const v = bag[key];
    return typeof v === 'string' && v.trim() ? v : '';
  } catch (e) { return ''; }
}

/* 有覆盖用覆盖，没有就用内置那一段 */
function promptOf(key, def) {
  return promptOverride(key) || def;
}
