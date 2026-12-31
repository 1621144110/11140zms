/* ====================== AI 感知注入 ====================== */
/* ---------- 编制摘要：一整段战役快照 ---------- */

const BRIEF_TAG_OPEN = '<招募书摘要>';
const BRIEF_TAG_CLOSE = '</招募书摘要>';

/** 摘要正文外面那层壳。自定义正文没写壳的话自动补上，模型永远只认这一种标记。 */
function briefWrap(body) {
  const txt = String(body == null ? '' : body).replace(/\s+$/, '');
  if (!txt) return '';
  if (txt.indexOf(BRIEF_TAG_OPEN) === 0 && txt.lastIndexOf(BRIEF_TAG_CLOSE) > 0) return txt;
  return BRIEF_TAG_OPEN + '\n' + txt + '\n' + BRIEF_TAG_CLOSE;
}

/** 存盘前把外壳脱掉：正文只存用户真正写的那几行，读的时候再统一加壳。 */
function briefUnwrap(body) {
  let t = String(body == null ? '' : body).replace(/\s+$/, '').replace(/^\s+/, '');
  if (t.indexOf(BRIEF_TAG_OPEN) === 0) t = t.slice(BRIEF_TAG_OPEN.length);
  const at = t.lastIndexOf(BRIEF_TAG_CLOSE);
  if (at >= 0 && at + BRIEF_TAG_CLOSE.length === t.length) t = t.slice(0, at);
  return t.replace(/^\s+/, '').replace(/\s+$/, '');
}

/** 第一段：当前编制（直接复用 Engine.index().byName O(1) 查找，不再每次重建全量映射）。 */
function briefRosterPart() {
  let L = null;
  try { L = Engine.ledger(); } catch (e) { return []; }
  if (!L || !L.count) return [];
  let idx = null;
  try { idx = Engine.index(); } catch (e) { idx = null; }
  const isB = function (r) {
    const u = idx ? unitInIndex(idx, r.name) : unitByName(r.name);
    return !!(u && isBuilding(u));
  };
  const all = (L.roster || []).filter(function (r) { return r && (Number(r.qty) || 0) > 0; });
  const units = [], blds = [];
  all.forEach(function (r) { (isB(r) ? blds : units).push(r); });
  let nUnit = 0, nBld = 0;
  units.forEach(function (r) { nUnit += Number(r.qty) || 0; });
  blds.forEach(function (r) { nBld += Number(r.qty) || 0; });
  if (!units.length && !blds.length) return [];
  const out = [];
  out.push('【当前编制】在役 ' + fmtMoney(nUnit) + ' 个，资金 ' + fmtMoney(L.money) + ' CR。'
    + (nBld > 0 ? '（另有 ' + fmtMoney(nBld) + ' 座建筑，都在亚空间行星上，已归入集团建筑段）' : ''));
  if (!units.length) {
    out.push('- 暂无战斗/辅助单位，编制里只有建筑。');
    return out;
  }

  const filtered = typeof presenceIsFiltered === 'function' && presenceIsFiltered();
  const fmtUnitLine = function (r) {
    const meta = r.custom
      ? ['自建编制', '单价 ' + fmtMoney(r.price)]
      : [r.work, r.form, '单价 ' + fmtMoney(r.price)].filter(Boolean);
    let line = '- ' + r.name + ' ×' + r.qty + '（' + meta.join('，') + '）';
    const hasRefitBonus = !!(r.isRefit && r.refitDetail && r.refitBonus && Object.keys(r.refitBonus).length);
    const hasWarBonus = !!(!r.custom && r.warBonus && Object.keys(r.warBonus).length);
    if (r.isRefit && r.refitDetail) {
      line += '｜改装：' + r.refitDetail;
      if (hasRefitBonus) {
        const rbTxt = Object.keys(r.refitBonus).map(function (k) {
          const b = r.refitBonus[k];
          const sgn = b.delta >= 0 ? '+' : '';
          return k + ' ' + fmtMoney(b.after) + '(' + sgn + fmtMoney(b.delta) + ')';
        }).join(' / ');
        line += (hasWarBonus ? '｜综合战力 ' : '｜改装战力 ') + fmtMoney(r.power) + (rbTxt ? ('｜' + rbTxt) : '');
      }
    }
    if (hasWarBonus) {
      const bTxt = Object.keys(r.warBonus).map(function (k) {
        return k + ' ' + fmtMoney(r.warBonus[k].buffed) + '(+' + r.warBonus[k].pct + '%)';
      }).join(' / ');
      line += (hasRefitBonus ? '｜赐福：' : ('｜受福战力 ' + fmtMoney(r.power) + (bTxt ? '｜' : ''))) + bTxt;
    }
    return line;
  };

  if (!filtered) {
    const top = units.slice(0, 200);
    top.forEach(function (r) { out.push(fmtUnitLine(r)); });
    if (units.length > top.length) out.push('- ……另有 ' + (units.length - top.length) + ' 种单位');
    return out;
  }

  const pRows = [], gRows = [], sRows = [];
  units.forEach(function (r) {
    const st = typeof presenceOfUnit === 'function' ? presenceOfUnit(r.name) : 'present';
    if (st === 'standby') sRows.push(r);
    else if (st === 'garrison') gRows.push(r);
    else pRows.push(r);
  });

  if (pRows.length) {
    pRows.slice(0, 200).forEach(function (r) { out.push(fmtUnitLine(r)); });
    if (pRows.length > 200) out.push('- ……另有 ' + (pRows.length - 200) + ' 种随行单位');
  } else {
    out.push('- 当前场景无独立随行单位。');
  }

  if (gRows.length) {
    let gCnt = 0;
    gRows.forEach(function (r) { gCnt += Number(r.qty) || 0; });
    const gTxt = gRows.slice(0, 24).map(function (r) { return r.name + '×' + r.qty; }).join('、')
      + (gRows.length > 24 ? ' 等' : '');
    out.push('- 【战区驻防（留守后方/前线，不在玩家当前身边）】' + gTxt + '（共 ' + fmtMoney(gCnt) + ' 个）');
  }
  if (sRows.length) {
    let sCnt = 0;
    sRows.forEach(function (r) { sCnt += Number(r.qty) || 0; });
    out.push('- 【亚空间待命（休眠封存，不参与当前场景）】共 ' + sRows.length + ' 种 / ' + fmtMoney(sCnt) + ' 个单位');
  }
  return out;
}

/** 军团段：紧跟在【当前编制】后面，让模型知道哪几支成建制、谁带的队。 */
function briefLegionPart() {
  let st = null;
  try { st = Engine.legions.state(); } catch (e) { return []; }
  if (!st || !st.list.length) return [];

  const fmtLegion = function (lg) {
    const head = '- 「' + lg.name + '」'
      + (lg.leader ? '团长 ' + lg.leader + (lg.leaderOk ? '' : '（非英雄/领主/史诗+）') : '团长未指定')
      + (lg.cmd ? '｜指令：' + lg.cmd : '');
    const bits = lg.rows.map(function (r) {
      return r.name + '×' + r.qty + (r.missing ? '（世界书里查不到）' : '');
    });
    return head + '：' + (bits.length ? bits.join('、') : '（空）')
      + '｜共 ' + lg.count + ' 个单位，战力 ' + fmtMoney(lg.power);
  };

  const filtered = typeof presenceIsFiltered === 'function' && presenceIsFiltered();
  if (!filtered) {
    const out = ['【军团】' + st.count + ' 支，编入 ' + fmtMoney(st.totalUnits) + ' 个单位，战力合计 '
      + fmtMoney(st.totalPower) + '。'];
    st.list.forEach(function (lg) { out.push(fmtLegion(lg)); });
    return out;
  }

  const pList = [], gList = [], sList = [];
  st.list.forEach(function (lg) {
    const pst = typeof presenceOfLegion === 'function' ? presenceOfLegion(lg.id) : 'present';
    if (pst === 'standby') sList.push(lg);
    else if (pst === 'garrison') gList.push(lg);
    else pList.push(lg);
  });

  let pUnits = 0, pPower = 0;
  pList.forEach(function (lg) { pUnits += lg.count; pPower += lg.power; });
  const out = ['【军团】随行 ' + pList.length + ' 支（' + fmtMoney(pUnits) + ' 单位，战力 ' + fmtMoney(pPower) + '）'
    + (gList.length ? ' · 驻防 ' + gList.length + ' 支' : '')
    + (sList.length ? ' · 待命 ' + sList.length + ' 支' : '') + '。'];
  pList.forEach(function (lg) { out.push(fmtLegion(lg)); });
  if (gList.length) {
    out.push('- 【驻防军团（留守驻地，未随行）】' + gList.map(function (lg) {
      return '「' + lg.name + '」(' + lg.count + ' 单位' + (lg.cmd ? '｜' + lg.cmd : '') + ')';
    }).join('、'));
  }
  if (sList.length) {
    let sUnits = 0;
    sList.forEach(function (lg) { sUnits += lg.count; });
    out.push('- 【待命军团（亚空间休眠，不参与当前场景）】共 ' + sList.length + ' 支 / ' + fmtMoney(sUnits) + ' 个单位');
  }
  return out;
}

/** 购物结算：只活一回合——结算那一刻挂到会话变量上，摘要注入成功就清掉。 */
function readCartDone() {
  const r = getVar('chat', VAR_CART_DONE);
  return (r && typeof r === 'object') ? r : null;
}

function clearCartDone() {
  try { setVar('chat', VAR_CART_DONE, null); } catch(e){ swallow('invariant', '写入存储', e); }
}

function briefCartPart() {
  let live = null;
  try { live = Engine.cart.list(); } catch (e) { live = null; }
  if (live && live.count > 0 && Array.isArray(live.items) && live.items.length) {
    const after = live.money - live.total;
    const out = [];
    const cpNote = (live.couponRate && live.rawTotal > live.total)
      ? ('（' + (live.couponRate / 10) + '折券，原价 ' + fmtMoney(live.rawTotal) + ' CR）')
      : '';
    out.push('【购物结算】购物车待结算 ' + fmtMoney(live.count) + ' 件，合计 ' + fmtMoney(live.total) + ' CR' + cpNote + '；'
      + '余额 ' + fmtMoney(live.money) + ' CR'
      + (after < 0 ? '，发送后会透支到 ' + fmtMoney(after) + ' CR' : '，发送后结余 ' + fmtMoney(after) + ' CR') + '。');
    live.items.slice(0, 24).forEach(function (it) {
      if (it.free) {
        out.push('- ' + it.name + ' ×' + it.qty + '（仓库提取' + (it.unit ? '，' + it.unit : '') + '，0 CR）');
        return;
      }
      const cMeta = it.custom
        ? ['自建编制']
        : [it.work, it.form].filter(Boolean);
      if (it.isRefit && it.refitSummary) cMeta.push('改装：' + it.refitSummary);
      cMeta.push('单价 ' + fmtMoney(it.price), '小计 ' + fmtMoney(it.cost));
      out.push('- ' + it.name + ' ×' + it.qty + '（' + cMeta.join('，') + '）');
    });
    if (live.items.length > 24) out.push('- ……另有 ' + (live.items.length - 24) + ' 种');
    return out;
  }

  const r = readCartDone();
  const rows = (r && Array.isArray(r.rows)) ? r.rows.filter(x => typeof x === 'string' && x) : [];
  if (!rows.length) return [];
  const out = [];
  const doneCp = (r.couponRate && r.rawTotal > r.total)
    ? ('（' + (r.couponRate / 10) + '折券，原价 ' + fmtMoney(r.rawTotal) + ' CR）')
    : '';
  out.push('【购物结算】本回合下单 ' + fmtMoney(r.count || 0) + ' 件，合计 ' + fmtMoney(r.total || 0) + ' CR' + doneCp
    + (r.money == null ? '' : '；结余 ' + fmtMoney(r.money) + ' CR') + '。');
  rows.slice(0, 24).forEach(function (x) { out.push('- ' + x); });
  if (rows.length > 24) out.push('- 另有 ' + (rows.length - 24) + ' 项');
  return out;
}

/** 第二段：集团建筑。产物按「产线 × 座数 × 等级 × 每回合天数」算，同种建筑合并成总产量。 */
function briefBuildingPart() {
  let bs = [];
  try { bs = groupBuildings(); } catch (e) { return []; }
  if (!bs.length) return [];
  const g = readGroup();
  const rows = [];
  let totalQty = 0;
  bs.forEach(function (b) {
    const qty = Number(b.qty) || 0;
    if (qty <= 0) return;
    totalQty += qty;
    const lv = Number(b.lvMult) > 0 ? Number(b.lvMult) : 1;
    let def = null;
    try { def = groupLineOf(g, b.name); } catch (e) { def = null; }
    const names = [], qtyAt = {}, unitAt = {};
    let cash = 0;
    if (def && !def.none) {
      (def.items || []).forEach(function (it) {
        const n = (Number(it.n) || 0) * qty * lv * GROUP_DAYS_PER_TURN;
        if (!(n > 0)) return;
        if (qtyAt[it.name] == null) { qtyAt[it.name] = 0; names.push(it.name); }
        qtyAt[it.name] += n;
        if (it.unit) unitAt[it.name] = String(it.unit);
      });
      cash = (Number(def.cur) || 0) * qty * lv * GROUP_DAYS_PER_TURN;
    }
    const bits = names.map(function (k) {
      const u = unitAt[k] ? ' ' + unitAt[k] : '';
      return k + ' ' + fmtQty(qtyAt[k]) + u + '/日';
    });
    if (cash > 0) bits.push('货币 ' + fmtMoney(cash) + ' CR/日');
    if (!bits.length) {
      if (!def) bits.push('无产能数据');
      else if (def.none) bits.push('不产物资');
      else bits.push(def.scale ? '产量随剧情' : '无产能数据');
    } else if (def && def.scale) {
      bits.push('产量随剧情浮动');
    }
    rows.push('- ' + b.name + ' ×' + qty + (lv > 1 ? '（Lv' + lv + '）' : '') + ' · ' + bits.join(' · '));
  });
  if (!rows.length) return [];
  const pausedTag = (g && g.on === false) ? ' · 已暂停自动入库' : '';
  return ['【集团建筑】' + rows.length + ' 种 / 合计 ' + totalQty + ' 座' + pausedTag + ' · 全部部署在' + gaiaHomeLabel() + '（不在玩家当前所在的世界）'].concat(rows);
}

/** 第三段：集团收益。 */
function briefIncomePart() {
  let div = 0;
  let sold = 0;
  const soldList = [];
  let hasMarket = false;
  let hasGroup = false;
  try {
    const m = readMarket();
    hasMarket = (Number(m.round) || 0) > 0;
    (m.list || []).forEach(function (c) {
      if (c.owned) div += Number(c.div) || 0;
    });
    if (!(div > 0) && hasMarket) {
      (m.log || []).forEach(function (x) {
        if ((Number(x.round) || 0) !== (Number(m.round) || 0)) return;
        const hit = /分红到账\s*([\d,]+(?:\.\d+)?)/.exec(String(x.note || ''));
        if (hit) div += Number(String(hit[1]).replace(/,/g, '')) || 0;
      });
    }
  } catch(e){ swallow('invariant', '读行情存档', e); }
  try {
    const g = readGroup();
    const logs = g.log || [];
    hasGroup = logs.length > 0;
    let last = null;
    for (let i = logs.length - 1; i >= 0; i -= 1) {
      const e = logs[i];
      if (!e) continue;
      const isTakeOnly = (e.days === 0 || String(e.notes || '').indexOf('指令提取：') === 0)
        && !(Number(e.proceeds) > 0) && !(Array.isArray(e.sold) && e.sold.length)
        && !(Array.isArray(e.added) && e.added.length);
      if (!isTakeOnly) { last = e; break; }
    }
    if (last) {
      sold = Number(last.proceeds) || 0;
      (last.sold || []).forEach(function (x) {
        soldList.push(x.mat + ' ' + fmtQty(x.n) + '（' + fmtMoney(x.gain) + ' CR）');
      });
    }
  } catch(e){ swallow('invariant', '读业务存档', e); }
  if (!hasMarket && !hasGroup) return [];
  div = Math.round(div * 100) / 100;
  sold = Math.round(sold * 100) / 100;
  const out = ['【集团收益】'];
  out.push('- 分红 ' + fmtMoney(div) + ' CR');
  let line = '- 分销所得 ' + fmtMoney(sold) + ' CR';
  if (soldList.length) {
    line += '（' + soldList.slice(0, 6).join('、') + (soldList.length > 6 ? ' 等' : '') + '）';
  }
  out.push(line);
  return out;
}

/** 第四段：余额、股市市值、本回合股市盈亏。 */
function briefMoneyPart() {
  let money = 0;
  try { money = Number(readLedger().money) || 0; } catch (e) { money = 0; }
  let who = '';
  try { who = personaName(); } catch (e) { who = ''; }
  if (!who || who.indexOf('{{') === 0) who = '你';
  const out = ['【' + who + ' 的资金】'];
  out.push('- 招募书余额：' + fmtMoney(money) + ' CR');
  let st = null;
  try { st = stockState(); } catch (e) { st = null; }
  if (st) {
    const debtNote = (Number(st.debt) || 0) > 0 ? ('，融资负债 ' + fmtMoney(st.debt) + ' CR') : '';
    out.push('- 股市市值：' + fmtMoney(st.value) + ' CR（持仓 ' + (st.held || 0) + ' 只' + debtNote + '）');
    let pnl = 0;
    try {
      const m = readMarket();
      if ((Number(m.round) || 0) > 0) {
        let value0 = 0;
        (st.rows || []).forEach(function (r) {
          const h0 = Math.max(0, Number(r.hold0) || 0);
          const p0 = Number(r.prev) || Number(r.price) || 0;
          value0 += p0 * h0;
        });
        pnl = (Number(st.value) || 0) - value0 - (Number(st.flow) || 0);
        pnl = Math.round(pnl * 100) / 100;
      }
    } catch (e) { pnl = 0; }
    const sign = pnl < 0 ? '−' : (pnl > 0 ? '+' : '');
    out.push('- 本回合股市盈亏：' + sign + fmtMoney(Math.abs(pnl)) + ' CR');
  }
  return out;
}

/** 第五段：这一轮的股市结算。 */
function briefStockPart() {
  let st = null;
  try { st = stockState(); } catch (e) { return []; }
  const moved = (st.ops || []).length > 0 || Math.abs(Number(st.flow) || 0) > 0;
  if (!moved) return [];
  let txt = '';
  try { txt = stockTextFill('', st); } catch (e) { txt = ''; }
  if (!txt) return [];
  return ['【股市结算】'].concat(String(txt).replace(/\s+$/, '').split('\n'));
}

/** 集团仓库：已经入到手、还没卖掉的物资。 */
function briefStorePart() {
  let g = null;
  try { g = readGroup(); } catch (e) { return []; }
  const keys = Object.keys((g && g.store) || {});
  if (!keys.length) return [];
  const rows = [];
  let total = 0;
  keys.forEach(function (k) {
    const s = g.store[k];
    const n = Number(s && s.n) || 0;
    if (!(n > 0)) return;
    const price = groupMatPrice(k, s);
    total += n * price;
    rows.push({ name: k, n: n, unit: (s && s.u) || '', price: price, value: n * price });
  });
  if (!rows.length) return [];
  rows.sort(function (a, b) { return b.value - a.value; });
  const out = ['【集团仓库】' + rows.length + ' 种物资，估值约 ' + fmtMoney(Math.round(total)) + ' CR。'];
  rows.slice(0, 120).forEach(function (r) {
    out.push('- ' + r.name + ' ' + fmtQty(r.n) + (r.unit ? ' ' + r.unit : '')
      + '（单价 ' + fmtMoney(r.price) + '，估值 ' + fmtMoney(Math.round(r.value)) + '）');
  });
  if (rows.length > 120) out.push('- ……另有 ' + (rows.length - 120) + ' 种');
  return out;
}

function briefScenePart() {
  try {
    if (typeof presenceState !== 'function') return [];
    const ps = presenceState();
    if (!ps || !ps.filtered) return [];
    const u = ps.counts && ps.counts.units ? ps.counts.units : { present: 0, garrison: 0, standby: 0 };
    const lg = ps.counts && ps.counts.legions ? ps.counts.legions : { present: 0, garrison: 0, standby: 0 };
    return ['【当前场景】' + (ps.modeMeta ? ps.modeMeta.name : ps.mode)
      + '（随行在场 ' + fmtMoney(u.present) + ' 单位' + (lg.present ? ('/' + lg.present + ' 军团') : '')
      + ' · 战区驻防 ' + fmtMoney(u.garrison)
      + ' · 亚空间待命 ' + fmtMoney(u.standby) + '）'];
  } catch (e) { return []; }
}

/** 自动摘要正文（已包壳）。九段里没有内容的段自动省略，全空就返回空串。 */
function rosterBrief() {
  try {
    const sections = [
      briefScenePart(),
      briefRosterPart(),
      briefLegionPart(),
      briefCartPart(),
      briefBuildingPart(),
      briefStorePart(),
      briefIncomePart(),
      briefMoneyPart(),
      briefStockPart(),
      briefGaiaPart(),
      briefAugPart(),
      briefGunPart(),
      briefPillarPart(),
      briefCrestPart(),
      briefMingqiPart(),
      unitBrief(),
      briefFxPart(),
    ].map(function (arr) {
      return Array.isArray(arr) && arr.length ? arr.join('\n') : '';
    }).filter(Boolean);
    if (!sections.length) return '';
    return briefWrap(sections.join('\n\n'));
  } catch (e) {
    return '';
  }
}

function setKeysPrompt(text) {
  const body = text || '';
  const ctx = stContext();
  if (ctx && typeof ctx.setExtensionPrompt === 'function') {
    try {
      ctx.setExtensionPrompt('zb-keys', body, BRIEF_POS.none, 0, true, BRIEF_ROLE.system);
      return true;
    } catch(e){ swallow('noisy', '提示词注入', e); }
  }
  try {
    if (!body) {
      if (typeof uninjectPrompts === 'function') uninjectPrompts(['zb-keys']);
      return false;
    }
    injectPrompts([{
      id: 'zb-keys',
      position: 'none',
      depth: 0,
      role: 'system',
      content: body,
      should_scan: true,
    }], { once: true });
    return true;
  } catch (e2) {
    return false;
  }
}

eventOn(tavern_events.GENERATION_AFTER_COMMANDS, () => {
  try {
    try { if (Engine.cart.autoSettle()) emitPanelRefresh(); } catch(e){ swallow('noisy', '刷新界面', e); }
    try {
      if (typeof cpCapture === 'function' && typeof cpChatTip === 'function') {
        const tip = cpChatTip();
        if (tip >= 0) cpCapture({ floor: tip, kind: 'pre' });
      }
    } catch (e) { swallow('noisy', '记录生成前快照', e); }
    setKeysPrompt(rosterKeyScan());
    try { if (typeof skinCycleOnGeneration === 'function') skinCycleOnGeneration(); } catch(e){ swallow('noisy', '皮肤循环注入', e); }
    try { if (typeof playRandomOnGeneration === 'function') playRandomOnGeneration(); } catch(e){ swallow('noisy', '玩法随机轮换', e); }

    if (!Engine.settings().inject) { withdrawBrief(); return; }
    const s = briefState();
    if (!s.text) { withdrawBrief(); return; }
    const r = injectBrief(s);
    if (r && r.ok) clearCartDone();
  } catch(e){ swallow('noisy', '刷新界面', e); }
});

function briefState() {
  const S = readSettings();
  const b = S.brief;
  const auto = rosterBrief();
  const raw = b.text && b.text.trim() ? b.text : '';
  const custom = raw ? briefWrap(raw) : '';
  const text = custom || auto;
  return {
    text: text,
    auto: auto,
    custom: custom,
    pos: b.pos,
    posLabel: BRIEF_POS_LABEL[b.pos] || b.pos,
    depth: b.depth,
    order: b.order,
    role: b.role,
    scan: b.scan !== false,
    key: briefKey(b.order),
    limit: BRIEF_LIMIT,
    inject: S.inject !== false,
  };
}

function briefSave(patch) {
  const o = patch && typeof patch === 'object' ? patch : {};
  const S = readSettings();
  const cur = S.brief || readBrief(null);
  const next = {
    text: typeof o.text === 'string' ? briefUnwrap(o.text).slice(0, BRIEF_LIMIT) : cur.text,
    pos: typeof o.pos === 'string' && BRIEF_POS[o.pos] != null ? o.pos : cur.pos,
    depth: o.depth == null ? cur.depth : o.depth,
    order: o.order == null ? cur.order : o.order,
    role: typeof o.role === 'string' && BRIEF_ROLE[o.role] != null ? o.role : cur.role,
    scan: o.scan == null ? cur.scan : !!o.scan,
  };
  S.brief = readBrief(next);
  writeSettings(S);
  return briefState();
}

function briefReset() {
  const S = readSettings();
  const cur = S.brief || readBrief(null);
  S.brief = readBrief({
    text: '', pos: cur.pos, depth: cur.depth, order: cur.order, role: cur.role, scan: true,
  });
  writeSettings(S);
  return briefState();
}

function clearBriefPrompts(keep) {
  let n = 0;
  try {
    const ctx = stContext();
    if (!ctx || !ctx.extensionPrompts || typeof ctx.setExtensionPrompt !== 'function') return 0;
    Object.keys(ctx.extensionPrompts).forEach(function (k) {
      if (k === keep) return;
      if (k.indexOf('zb-roster') !== 0) return;
      try { ctx.setExtensionPrompt(k, '', -1, 0); n++; } catch(e){ swallow('noisy', '提示词注入', e); }
    });
  } catch(e){ swallow('noisy', '提示词注入', e); }
  return n;
}

function injectBrief(st) {
  const s = st || briefState();
  const pos = BRIEF_POS[s.pos] != null ? BRIEF_POS[s.pos] : BRIEF_POS.in_chat;
  const role = BRIEF_ROLE[s.role] != null ? BRIEF_ROLE[s.role] : BRIEF_ROLE.user;
  const out = {
    ok: false, via: 'none', key: s.key, text: s.text || '',
    pos: s.pos, posId: pos, depth: s.depth, order: s.order, role: s.role, scan: s.scan !== false,
    cleared: 0,
  };
  const ctx = stContext();
  if (ctx && typeof ctx.setExtensionPrompt === 'function') {
    out.cleared = clearBriefPrompts(s.key);
    try {
      ctx.setExtensionPrompt(s.key, out.text, pos, s.depth, out.scan, role);
      out.ok = true; out.via = 'st';
    } catch (e) {
      out.error = e && e.message ? e.message : String(e);
    }
    recordBriefProbe(s.pos, out);
    return out;
  }
  try {
    if (typeof injectPrompts !== 'function') return out;
    out.cleared = clearBriefPrompts(s.key);
    injectPrompts([{
      id: s.key,
      position: s.pos === 'none' ? 'none' : 'in_chat',
      depth: s.depth,
      role: s.role,
      content: out.text,
      should_scan: out.scan,
    }], { once: true });
    out.ok = true; out.via = 'helper';
    if (s.pos === 'in_prompt' || s.pos === 'before') {
      out.degraded = true;
      out.effectivePos = 'in_chat';
    }
  } catch (e2) {
    out.error = e2 && e2.message ? e2.message : String(e2);
  }
  recordBriefProbe(s.pos, out);
  return out;
}

function recordBriefProbe(posId, out) {
  if (!posId) return;
  BRIEF_PROBE[posId] = {
    ok: !!out.ok,
    via: out.via || 'none',
    value: out.posId,
    effective: out.effectivePos || out.posId,
    degraded: !!out.degraded,
    error: out.error || '',
    at: new Date().toISOString(),
  };
}

function withdrawBrief() {
  const b = readSettings().brief;
  const n = clearBriefPrompts('');
  try {
    const ctx = stContext();
    if (ctx && typeof ctx.setExtensionPrompt === 'function') {
      ctx.setExtensionPrompt(briefKey(b.order), '', BRIEF_POS.none, 0);
    }
  } catch(e){ swallow('noisy', '提示词注入', e); }
  return n;
}
