function numOrNull(v) {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(String(v).replace(/[,，\s]/g, ''));
  return isFinite(n) ? n : null;
}

function pickField(obj, names) {
  for (const n of names) {
    if (obj && Object.prototype.hasOwnProperty.call(obj, n) && obj[n] !== undefined) return obj[n];
  }
  return undefined;
}

/**
 * 把模型返回的原始对象，折算成「相对当前账本的差异」。
 * 不直接改数据——先算清楚给面板看，再由 apply 决定是否落盘。
 */
function normalizeDiff(obj) {
  let d;
  try { d = Engine.index(); } catch (e) { throw new Error('世界书索引还没就绪，无法校验单位名'); }

  const L = readLedger();   // 要的是 {name: qty} 的原始映射，不是 ledger() 的展示数组
  const moneyRaw = pickField(obj, ['money', 'money_after', 'moneyAfter', '资金', '金额']);
  let moneyAfter = null;
  if (moneyRaw !== undefined && moneyRaw !== null) {
    const m = numOrNull(moneyRaw);
    if (m !== null && m >= 0 && m <= 1e12) moneyAfter = Math.floor(m);
  }

  const unitRaw = pickField(obj, ['units', 'roster', '单位', '编制']);
  const changes = [];
  const unknown = [];
  const ignored = [];      // 建筑类：模型报了座数变化，一律不采信
  const seen = {};
  if (Array.isArray(unitRaw)) {
    for (const item of unitRaw) {
      if (!item) continue;
      const nm = String(pickField(item, ['name', 'unit', '单位', '名称']) || '').trim();
      if (!nm || seen[nm]) continue;
      const cRaw = numOrNull(pickField(item, ['count', 'qty', 'quantity', '数量', 'after', 'value']));
      if (cRaw === null) continue;
      const after = clamp(Math.floor(cRaw), 0, 99999);
      const u = unitInIndex(d, nm);
      if (!u) { unknown.push(nm); continue; }
      const before = Number(L.roster[nm]) || 0;
      if (before === after) continue;
      // 建筑座数只能由玩家在面板加减。模型每回合产出入库时很容易把「产物 N/回合」
      // 读成「座数 +N」，这里直接拦住并记进 ignored，交给面板显示给玩家看。
      if (isBuilding(u)) { ignored.push({ name: nm, before: before, after: after }); continue; }
      seen[nm] = true;
      changes.push({
        name: nm,
        before: before,
        after: after,
        delta: after - before,
        price: u.price || 0,
      });
    }
  }

  const moneyChanged = moneyAfter !== null && moneyAfter !== L.money;
  return {
    moneyBefore: L.money,
    moneyAfter: moneyAfter,
    moneyChanged: moneyChanged,
    moneyDelta: moneyChanged ? moneyAfter - L.money : 0,
    changes: changes,
    unknown: unknown,
    ignored: ignored,
    reason: String(pickField(obj, ['reason', 'note', '理由', '说明']) || '').slice(0, 200),
    confidence: (function () {
      const c = numOrNull(pickField(obj, ['confidence', '把握']));
      if (c === null) return null;
      return clamp(c, 0, 1);
    })(),
    empty: !moneyChanged && !changes.length,
  };
}

/* 这张卡最容易复发的一处旧账：发送时 cartCheckout() 已经扣款入编，
   摘要里又写着「本回合下单 N 件、合计 X CR」，副模型照着再扣一遍、再加一遍。
   判定的是「一模一样地重放这一单」，两种形状都算：
     · 甲（钱也重放了）：余额正好少了这一单的合计，单位若报了也必须正好是这一单；
     · 乙（只重放编制）：钱一分没动，却把这批人又往上加了一遍——购物车早就入过编了。
   两种都必须「增量正好等于当时买的件数」才削；增量为别的数（真又招了一批）一律放行，
   交给规则与模型去纠，宁可漏拦也不误伤真采购。
   凭据过期即视为旧账，不再拦。 */
function readCartPaid() {
  try {
    const r = getVar('chat', VAR_CART_PAID);
    if (!r || typeof r !== 'object') return null;
    const ts = Number(r.ts) || 0;
    if (!ts || (Date.now() - ts) > CART_PAID_TTL) return null;   // 过了窗口就是旧账，不拦
    return r;
  } catch (e) { return null; }
}

function cartPaidGuard(diff) {
  if (!diff || diff.empty) return null;
  const r = readCartPaid();
  if (!r) return null;
  const total = Number(r.total) || 0;

  const qty = {};
  let paidCount = 0;
  (Array.isArray(r.items) ? r.items : []).forEach(function (it) {
    if (!it || !it.name) return;
    const q = Number(it.qty) || 0;
    if (!(q > 0)) return;
    qty[String(it.name)] = (qty[String(it.name)] || 0) + q;
    paidCount += q;
  });
  if (!paidCount) return null;

  const changes = Array.isArray(diff.changes) ? diff.changes : [];
  /* 单位侧判定：报了单位，就必须**每一个**都是这一单里的、增量正好等于当时件数，
     且种类不比这一单多。全中 → 1（是重放）；一项对不上 → -1（按真事处理）；
     根本没报单位 → 0（样本 #8 的「编制已为 N 未变」，只重扣钱）。 */
  let unitsMatch = changes.length ? 1 : 0;
  if (unitsMatch === 1) {
    for (const c of changes) {
      const q = qty[c.name];
      if (!(q > 0) || c.delta !== q) { unitsMatch = -1; break; }
    }
    if (unitsMatch === 1 && changes.length > Object.keys(qty).length) unitsMatch = -1;
  }
  if (unitsMatch < 0) return null;

  const names = Object.keys(qty);
  // 甲：钱与单位都在重放这一单（样本 #8 是「钱重放了、单位没报」）
  const moneyReplay = !!diff.moneyChanged && total > 0
    && Math.abs((Number(diff.moneyBefore) - Number(diff.moneyAfter)) - total) < 1;
  // 乙：钱一分没动，却把这批人又入编一遍。购物车早就入过编了，这一支同样是重放。
  const rosterReplay = !diff.moneyChanged && unitsMatch === 1;
  if (!moneyReplay && !rosterReplay) return null;

  const out = Object.assign({}, diff, {
    moneyAfter: moneyReplay ? null : diff.moneyAfter,
    moneyChanged: false,
    moneyDelta: 0,
    changes: [],
  });
  out.empty = true;
  out.guard = {
    kind: rosterReplay ? 'cart-paid-roster' : 'cart-paid',
    total: total,
    dropped: names.map(function (n) { return n + ' ×' + qty[n]; }),
  };
  return out;
}
/* ---------- 落盘 / 撤销 ---------- */

function applyAiDiff(diff) {
  if (!diff || diff.empty) return { ok: true, changed: false, msg: '没有需要变更的内容' };

  const L = readLedger();
  const before = {
    money: L.money,
    spent: L.spent,
    roster: Object.assign({}, L.roster),
  };

  if (diff.moneyChanged) {
    const paid = L.money - diff.moneyAfter;
    L.money = Math.max(0, Math.floor(diff.moneyAfter));
    if (paid > 0) L.spent += paid;             // 花出去的钱计入累计支出
  }

  if (!aiCfg().applyUnits) {
    // 设置里关掉「允许调整编制」时，只结算资金
    writeLedger(L);
    return { ok: true, changed: true, before: before, unitsSkipped: true };
  }

  // 第二道防线：normalizeDiff 已经把建筑挑出去了，但面板同步、旧日志重放等路径
  // 仍可能递进来一份手搓的 changes。建筑座数只归玩家，这里再挡一次。
  const blocked = [];
  let bset = null;
  try {
    bset = {};
    Engine.index().units.forEach(function (x) { if (isBuilding(x)) bset[x.name] = true; });
  } catch (e) { bset = null; /* 索引没就绪就只能靠上一道 */ }

  for (const c of diff.changes) {
    if (bset && bset[c.name]) { blocked.push(c.name); continue; }
    if (c.after <= 0) delete L.roster[c.name];
    else L.roster[c.name] = c.after;
  }

  writeLedger(L);
  try { if (Engine.recruitWb && Engine.recruitWb.syncSoon) Engine.recruitWb.syncSoon({}); } catch (e) { swallow('noisy', '同步招募世界书开关', e); }
  return { ok: true, changed: true, before: before, blockedBuildings: blocked };
}

/* 同一条楼层重跑（swipe / regenerate）时，先把上一次的结算撤掉，
   否则同一次招募会被算两遍。 */
function revertForMessage(msgId) {
  if (msgId === null || msgId === undefined) return false;
  const list = readAiLog();
  const hit = list.find(function (x) {
    return x && x.messageId === msgId && x.applied && !x.undone;
  });
  if (!hit) return false;
  undoAiEntry(hit.ts);
  return true;
}

function undoAiEntry(ts) {
  const list = readAiLog();
  const hit = list.find(function (x) { return x && x.ts === ts && x.applied && !x.undone; });
  if (!hit) return { ok: false, msg: '没有可撤销的记录' };
  const L = readLedger();
  L.money = Number(hit.before.money) || 0;
  L.spent = Number(hit.before.spent) || 0;
  L.roster = Object.assign({}, hit.before.roster || {});
  writeLedger(L);
  try { if (Engine.recruitWb && Engine.recruitWb.syncSoon) Engine.recruitWb.syncSoon({}); } catch (e) { swallow('noisy', '同步招募世界书开关', e); }
  hit.undone = true;
  try { setVar('chat', VAR_AI_LOG, list); } catch(e){ swallow('invariant', '写入存储', e); }
  return { ok: true, money: L.money };
}

/* ---------- 对外流程 ---------- */

/* 一次账本结算的落盘逻辑：手动「立刻分析最新回复」与每回合那次合并请求共用这一份，
   免得两条路的 entry 字段、pending 判定、重跑撤销慢慢分叉。 */
function settleLedger(diff, msgId, cfg, opt) {
  const o = opt || {};
  const t0 = Number(o.ts) || Date.now();
  // 挡在落盘之前：购物车那一单已经扣过款、入过编，副模型再报一遍不能算第二笔
  diff = cartPaidGuard(diff) || diff;
  const entry = {
    ts: t0,
    messageId: msgId == null ? null : msgId,
    mid: msgId == null ? null : String(msgId),
    ev: o.ev || '',
    ver: VERSION,
    model: cfg.model || cfg.proxyPreset || '(酒馆后端)',
    ok: true,
    raw: String(o.raw || '').slice(0, 1200),
    diff: diff,
    reason: diff.reason,
    confidence: diff.confidence,
    applied: false,
    elapsed: Date.now() - t0,
  };

  if (diff.empty) {
    entry.applied = false;
    entry.note = diff.guard
      ? ('购物车已成交过这一单，模型报的是重放：' + (diff.guard.dropped || []).join('、'))
      : '剧情里没有可结算的变动';
    if (diff.guard) entry.guard = diff.guard;
    pushAiLog(entry);
    return { ok: true, diff: diff, entry: entry, changed: false };
  }

  if (o.apply === false || (!o.force && cfg.mode === 'preview')) {
    entry.pending = true;
    pushAiLog(entry);
    return { ok: true, diff: diff, entry: entry, pending: true };
  }

  if (o.revert !== false) revertForMessage(msgId);
  const res = applyAiDiff(diff);
  entry.applied = true;
  if (res.before) entry.before = res.before;
  pushAiLog(entry);
  try { syncFab(); } catch(e){ swallow('noisy', '摆放浮窗', e); }
  return { ok: true, diff: diff, entry: entry, applied: true };
}

async function aiAnalyze(opt) {
  const o = opt || {};
  const cfg = aiCfg();
  const guard = aiTransportReady(cfg);
  if (guard && !o.dryRun) throw new Error(guard);

  let msgId = o.messageId;
  if (msgId == null) {
    try {
      let hi = Number(getLastMessageId());
      while (isFinite(hi) && hi >= 0 && msgId == null) {
        const lo = Math.max(0, hi - 19);
        const msgs = getChatMessages(lo + '-' + hi, { include_swipes: false }) || [];
        for (let i = msgs.length - 1; i >= 0; i--) {
          const mm = msgs[i];
          if (mm && mm.role !== 'user' && mm.role !== 'system' && !mm.is_user && !mm.is_system) { msgId = mm.message_id; break; }
        }
        hi = lo - 1;
      }
    } catch(e){ swallow('noisy', '读聊天记录', e); }
  }

  await Engine.ready();
  const sys = promptOf('ledger', AI_SYSTEM_BASE);
  const user = buildContextText(cfg);

  const t0 = Date.now();
  let raw = '';
  let err = null;
  try {
    raw = cfg.transport === 'st' ? await aiViaSt(cfg, sys, user) : await aiFetch(cfg, sys, user);
  } catch (e) {
    err = e;
  }

  if (err) {
    const entry = {
      ts: t0, messageId: msgId == null ? null : msgId, model: cfg.model || cfg.proxyPreset || '(酒馆后端)',
      ok: false, error: String(err && err.message ? err.message : err), applied: false,
      elapsed: Date.now() - t0,
    };
    pushAiLog(entry);
    return { ok: false, error: entry.error, entry: entry };
  }

  let diff;
  try {
    diff = normalizeDiff(parseJsonLoose(raw));
  } catch (e) {
    const entry = {
      ts: t0, messageId: msgId == null ? null : msgId, model: cfg.model || cfg.proxyPreset || '(酒馆后端)',
      ok: false, error: String(e.message || e), raw: String(raw || '').slice(0, 1200), applied: false,
      elapsed: Date.now() - t0,
    };
    pushAiLog(entry);
    return { ok: false, error: entry.error, raw: raw, entry: entry };
  }

  const settled = settleLedger(diff, msgId, cfg, { ts: t0, raw: raw, force: o.force, apply: o.apply, revert: o.revert, ev: o.ev });

  if (settled.pending) return { ok: true, diff: diff, entry: settled.entry, pending: true };
  if (settled.changed === false) return { ok: true, diff: diff, entry: settled.entry, changed: false };
  return { ok: true, diff: diff, entry: settled.entry, applied: true };
}
