/* ====================== 虚拟对战平台 ====================== */
/* 跨世界、跨体系、跨兵种的战力推演台：阵营和成员存聊天变量（换聊天不串），
   文案模板存脚本设置（一份文案所有聊天共用）。
   这里只负责「谁在哪一边」和「话怎么拼」，胜负交给模型按模板推演。 */
const VAR_BATTLE = 'zb_battle';
const BATTLE_CAMPS_MAX = 6;
const BATTLE_ROWS_MAX = 40;
const BATTLE_QTY_MAX = 9999;

const BATTLE_TEXT_DEFAULT = [
  '<虚拟对战平台>',
  '【推演规则】拟真生死博弈：场内痛觉、动能破坏、物质碎裂与死亡判定完全对标现实物理法则，双方倾尽所能厮杀，禁止留手，禁止消极避战或故意放水。',
  '【胜负标准】没有平局，没有点到为止：必须打到其中一方所有参战单位彻底全员阵亡，才宣告对抗结束并生成推演战报。',
  '【现实零干涉】场内战况再惨烈，伤亡、装备损耗、建筑毁坏与弹药倾泻皆为高维数据推演，对现实世界不产生任何物质损毁，也不波及现实中的人员健康与环境。',
  '',
  '【参战阵容】',
  '{camps}',
  '',
  '【推演要求】以客观的第三人称视角推进这场对抗：先交代地形与双方列阵，再逐段描写交战过程'
    + '（火力、机动、协同、伤亡、装备损耗都要落到具体兵种上），直到一方全员阵亡；'
    + '最后给出推演战报——双方损失明细、各兵种单兵质量与战术短板、以及胜负判定。',
  '</虚拟对战平台>',
].join(String.fromCharCode(10));

/** 默认阵营名：按顺序起名，删掉中间某个也不会撞车。 */
function battleCampDefault(ix) {
  if (ix === 0) return { name: '我方阵营', rows: [] };
  if (ix === 1) return { name: '敌方阵营', rows: [] };
  return { name: '阵营 ' + (ix + 1), rows: [] };
}

function readBattle() {
  const raw = getVar('chat', VAR_BATTLE);
  const o = raw && typeof raw === 'object' ? raw : {};
  const list = Array.isArray(o.camps) ? o.camps : [];
  const camps = [];
  for (const c of list.slice(0, BATTLE_CAMPS_MAX)) {
    if (!c || typeof c !== 'object') continue;
    const rows = [];
    for (const r of (Array.isArray(c.rows) ? c.rows : [])) {
      if (!r || typeof r !== 'object') continue;
      const name = String(r.name || '').trim();
      if (!name) continue;
      let qty = Math.floor(Number(r.qty));
      if (!isFinite(qty) || qty < 1) qty = 1;
      if (qty > BATTLE_QTY_MAX) qty = BATTLE_QTY_MAX;
      rows.push({ name: name, qty: qty });
      if (rows.length >= BATTLE_ROWS_MAX) break;
    }
    const name = String(c.name || '').trim().slice(0, 24) || ('阵营 ' + (camps.length + 1));
    camps.push({ name: name, rows: rows });
  }
  while (camps.length < 2) camps.push(battleCampDefault(camps.length));
  return { camps: camps };
}

function writeBattle(b) {
  const out = { camps: (b && b.camps ? b.camps : []).slice(0, BATTLE_CAMPS_MAX) };
  try { setVar('chat', VAR_BATTLE, out); } catch(e){ swallow('invariant', '写入存储', e); }
  return out;
}

/** 把阵容挂上世界书里的价格/战力，顺手算合计。 */
function battleCampStats(camp) {
  let d = null;
  try { d = Engine.index(); } catch (e) { d = null; }
  const roster = battleRosterMap();
  const rows = (camp.rows || []).map(function (r) {
    const ref = (d && typeof refitResolve === 'function') ? refitResolve(d, r.name) : null;
    const u = ref ? ref.u : (d ? unitInIndex(d, r.name) : null);
    /* 自定义单位不在世界书里，但它确实在编制里：给一口价，别标成「世界书里没有」。 */
    const cu = u ? null : customUnitDef(r.name);
    const cuPrice = cu ? (typeof customUnitPrice === 'function' ? customUnitPrice(cu) : CUSTOM_UNIT_PRICE) : 0;
    const cuPower = cu ? (typeof customUnitPower === 'function' ? customUnitPower(cu) : 0) : 0;
    const uPower = ref ? ref.power : (u ? (typeof gaiaWarApplyStats === 'function' ? gaiaWarApplyStats(u.stats, u.power).power : u.power) : 0);
    return {
      name: r.name, qty: r.qty,
      price: ref ? ref.price : (u ? u.price : cuPrice), power: u ? uPower : cuPower,
      type: u ? u.type : (cu ? '自定义单位' : '未知'),
      rank: u ? (u.rank || '') : '',
      work: u ? u.work : (cu ? (cu.origin || '自建编制') : '（世界书里没有）'),
      form: u ? u.form : '原版', missing: !u && !cu,
      have: Number(roster[r.name]) || 0,
    };
  });
  let count = 0, power = 0, value = 0;
  for (const r of rows) {
    count += r.qty;
    power += (r.power || 0) * r.qty;
    value += (r.price || 0) * r.qty;
  }
  return { name: camp.name, rows: rows, count: count, power: power, value: value };
}

function battleState() {
  const b = readBattle();
  const camps = b.camps.map(battleCampStats);
  let count = 0, power = 0, value = 0;
  for (const c of camps) {
    count += c.count;
    power += c.power;
    value += c.value;
  }
  const ready = camps.length >= 2 && camps.every(function (c) { return c.count > 0; });
  let why = '';
  if (!ready) {
    why = camps.length < 2 ? '至少需要配置两个参战阵营' : '每个参战阵营需至少放一个单位';
  }
  return {
    camps: camps, count: count, power: power, value: value,
    ready: ready, why: why,
    text: battleTextTpl(), defaultText: BATTLE_TEXT_DEFAULT,
    maxCamps: BATTLE_CAMPS_MAX,
  };
}

/** 一个阵营在文案里长什么样：标题行 + 每行「名称 ×数量（作品 · 类型）」。 */
function battleCampText(c, ix) {
  const NL = String.fromCharCode(10);
  const lines = ['【第 ' + (ix + 1) + ' 阵营：' + c.name + '】'
    + c.rows.length + ' 类单位 / 共 ' + c.count + ' 个 / 估值 ' + fmtMoney(c.value) + ' CR'];
  for (const r of c.rows) {
    const bits = [r.work, r.type, r.rank].filter(Boolean).join(' · ');
    const form = (r.form && r.form !== '原版') ? '（' + r.form + '）' : '';
    lines.push('· ' + r.name + form + ' ×' + r.qty + (bits ? '（' + bits + '）' : '')
      + (r.missing ? '［世界书里查不到，按名字推演］' : ''));
  }
  if (!c.rows.length) lines.push('·（空）');
  return lines.join(NL);
}

function battleTextTpl() {
  try {
    const S = readSettings();
    if (S && typeof S.battleText === 'string' && S.battleText.trim()) return S.battleText;
  } catch(e){ swallow('invariant', '读写设置', e); }
  return BATTLE_TEXT_DEFAULT;
}

function setBattleTextTpl(t) {
  const S = readSettings();
  const v = String(t == null ? '' : t).trim();
  S.battleText = (v === BATTLE_TEXT_DEFAULT.trim()) ? '' : v.slice(0, 8000);
  writeSettings(S);
  return battleTextTpl();
}

/**
 * 把模板填成正文。占位符：{camps}/{list}/{rows} 各阵营明细、{n} 阵营数、
 * {count} 单位总数、{power} 战力合计、{value} 估值、{user} 角色名。
 * 模板里没写阵容占位符就把阵容接在后面——宁可排版不合心意，也不能把名单弄丢。
 */
function battleFill(tpl, st) {
  const s = st || battleState();
  const NL = String.fromCharCode(10);
  const camps = s.camps.map(battleCampText).join(NL + NL);
  let out = String(tpl || BATTLE_TEXT_DEFAULT);
  if (out.indexOf('{camps}') < 0 && out.indexOf('{list}') < 0 && out.indexOf('{rows}') < 0) {
    out += NL + '{camps}';
  }
  out = out
    .replace(/\{n\}/gi, String(s.camps.length))
    .replace(/\{campcount\}|\{campscount\}/gi, String(s.camps.length))
    .replace(/\{count\}/gi, String(s.count))
    .replace(/\{power\}/gi, String(s.power))
    .replace(/\{value\}|\{cost\}/gi, fmtMoney(s.value))
    .replace(/\{(?:camps|list|rows)\}/gi, camps)
    .replace(/\{user\}|\{\{user\}\}|<user>/gi, personaName());
  return out;
}

/** 面板那一排下拉框的候选：在役的排前面，其余按名字排。 */
function battleRosterMap() {
  const map = Object.create(null);
  let L = null;
  try { L = Engine.ledger(); } catch (e) { L = null; }
  const ros = (L && L.roster) ? L.roster : [];
  if (Array.isArray(ros)) {
    for (const r of ros) {
      if (!r || !r.name) continue;
      map[r.name] = (map[r.name] || 0) + (Number(r.qty) || 0);
    }
  } else {
    for (const n of Object.keys(ros)) map[n] = Number(ros[n]) || 0;
  }
  return map;
}

function battlePool() {
  let d = null;
  try { d = Engine.index(); } catch (e) { d = null; }
  const roster = battleRosterMap();
  const out = [];
  const seen = Object.create(null);
  for (const n of Object.keys(roster)) {
    const q = Number(roster[n]) || 0;
    if (q <= 0) continue;
    const u = d ? unitInIndex(d, n) : null;
    const cu = u ? null : customUnitDef(n);
    const cuPr = cu ? (typeof customUnitPrice === 'function' ? customUnitPrice(cu) : CUSTOM_UNIT_PRICE) : 0;
    seen[n] = true;
    out.push({
      name: n, inRoster: true, qty: q,
      label: n + (u && u.form !== '原版' ? '（' + u.form + '）' : (cu ? '（自建单位）' : '')) + ' · 在役 ' + q,
      type: u ? u.type : (cu ? '自定义单位' : ''), work: u ? u.work : (cu ? (cu.origin || '自建编制') : ''), form: u ? u.form : '原版', price: u ? u.price : cuPr,
    });
  }
  try {
    const uList = (typeof unitRoot === 'function' ? unitRoot().list : []) || [];
    uList.forEach(function (cu) {
      if (!cu || !cu.name || seen[cu.name]) return;
      seen[cu.name] = true;
      const cuPr = typeof customUnitPrice === 'function' ? customUnitPrice(cu) : CUSTOM_UNIT_PRICE;
      out.push({
        name: cu.name, inRoster: false, qty: 0,
        label: cu.name + '（自建单位）',
        type: '自定义单位', work: cu.origin || '自建编制', form: '原版', price: cuPr,
      });
    });
  } catch (e) { swallow('noisy', '读取自建单位列表', e); }
  if (d) {
    const rest = d.units.filter(function (u) { return !seen[u.name]; })
      .slice()
      .sort(function (a, b) { return String(a.name).localeCompare(String(b.name), 'zh'); });
    for (const u of rest) {
      out.push({
        name: u.name, inRoster: false, qty: 0,
        label: u.name + (u.form !== '原版' ? '（' + u.form + '）' : '') + ' · ' + u.type,
        type: u.type, work: u.work, form: u.form, price: u.price,
      });
    }
  }
  return out;
}

/** 加一行时先挑一个还没在这边出现过的单位：在役优先，其次全世界书第一个。 */
function battlePickUnit(camp) {
  let d = null;
  try { d = Engine.index(); } catch (e) { d = null; }
  if (!d) return '';
  const used = Object.create(null);
  for (const r of (camp.rows || [])) used[r.name] = true;
  const roster = battleRosterMap();
  for (const n of Object.keys(roster)) {
    if ((Number(roster[n]) || 0) > 0 && !used[n]) return n;
  }
  for (const u of d.units) {
    if (!used[u.name]) return u.name;
  }
  return '';
}

function battleAddCamp() {
  const b = readBattle();
  if (b.camps.length >= BATTLE_CAMPS_MAX) {
    return { ok: false, msg: '最多 ' + BATTLE_CAMPS_MAX + ' 个阵营' };
  }
  b.camps.push(battleCampDefault(b.camps.length));
  writeBattle(b);
  return { ok: true, state: battleState() };
}

function battleDelCamp(ix) {
  const b = readBattle();
  const i = Math.floor(Number(ix));
  if (!(i >= 0 && i < b.camps.length)) return { ok: false, msg: '阵营不存在' };
  if (b.camps.length <= 2) return { ok: false, msg: '最少留两个阵营' };
  b.camps.splice(i, 1);
  writeBattle(b);
  return { ok: true, state: battleState() };
}

function battleRename(ix, name) {
  const b = readBattle();
  const i = Math.floor(Number(ix));
  if (!(i >= 0 && i < b.camps.length)) return { ok: false, msg: '阵营不存在' };
  const v = String(name == null ? '' : name).trim().slice(0, 24);
  if (v) b.camps[i].name = v;
  writeBattle(b);
  return { ok: true, state: battleState() };
}

function battleAddRow(ix) {
  const b = readBattle();
  const i = Math.floor(Number(ix));
  if (!(i >= 0 && i < b.camps.length)) return { ok: false, msg: '阵营不存在' };
  if (b.camps[i].rows.length >= BATTLE_ROWS_MAX) {
    return { ok: false, msg: '一个阵营最多 ' + BATTLE_ROWS_MAX + ' 类单位' };
  }
  const nm = battlePickUnit(b.camps[i]);
  if (!nm) return { ok: false, msg: '世界书里没有可选的单位' };
  b.camps[i].rows.push({ name: nm, qty: 1 });
  writeBattle(b);
  return { ok: true, state: battleState() };
}

function battleSetRow(ix, ri, patch) {
  const b = readBattle();
  const i = Math.floor(Number(ix));
  const j = Math.floor(Number(ri));
  if (!(i >= 0 && i < b.camps.length)) return { ok: false, msg: '阵营不存在' };
  if (!(j >= 0 && j < b.camps[i].rows.length)) return { ok: false, msg: '这一行已经没了' };
  const p = patch && typeof patch === 'object' ? patch : {};
  const row = b.camps[i].rows[j];
  if (typeof p.name === 'string' && p.name.trim()) {
    const nm = p.name.trim();
    // 同一个阵营里同一单位只能出现一次：撞了就把数量并过去
    const dup = b.camps[i].rows.findIndex(function (r, k) { return k !== j && r.name === nm; });
    if (dup >= 0) {
      b.camps[i].rows[dup].qty = Math.min(BATTLE_QTY_MAX, b.camps[i].rows[dup].qty + row.qty);
      b.camps[i].rows.splice(j, 1);
      writeBattle(b);
      return { ok: true, state: battleState() };
    }
    row.name = nm;
  }
  if (p.qty != null) {
    let q = Math.floor(Number(p.qty));
    if (!isFinite(q) || q < 1) q = 1;
    if (q > BATTLE_QTY_MAX) q = BATTLE_QTY_MAX;
    row.qty = q;
  }
  writeBattle(b);
  return { ok: true, state: battleState() };
}

function battleDelRow(ix, ri) {
  const b = readBattle();
  const i = Math.floor(Number(ix));
  const j = Math.floor(Number(ri));
  if (!(i >= 0 && i < b.camps.length)) return { ok: false, msg: '阵营不存在' };
  if (!(j >= 0 && j < b.camps[i].rows.length)) return { ok: false, msg: '这一行已经没了' };
  b.camps[i].rows.splice(j, 1);
  writeBattle(b);
  return { ok: true, state: battleState() };
}

function battleClear() {
  writeBattle({ camps: [battleCampDefault(0), battleCampDefault(1)] });
  return battleState();
}

/** 拼好文案，直接填进输入框发出去。阵容不完整就不发。 */
async function battleSend() {
  const st = battleState();
  if (!st.ready) return { ok: false, msg: st.why };
  const text = battleFill(battleTextTpl(), st);
  const sent = await fillAndSend(text);
  if (!sent || !sent.ok) {
    return { ok: false, msg: '发送失败：' + ((sent && sent.error) || '未知原因'), text: text };
  }
  return { ok: true, text: text, sent: sent };
}
