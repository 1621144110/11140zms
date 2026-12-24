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

/** 格式化单条改装项的属性加成（如「攻击 +10%、士气 +15」）。 */
function briefFmtRefitStats(st) {
  if (!st || typeof st !== 'object') return '';
  const ks = Object.keys(st);
  if (!ks.length) return '';
  const parts = [];
  for (let i = 0; i < ks.length; i += 1) {
    const k = ks[i];
    const o = st[k];
    if (!o) continue;
    const bits = [];
    if (o.add) bits.push((o.add > 0 ? '+' : '-') + fmtMoney(Math.abs(o.add)));
    if (o.pct) bits.push((o.pct > 0 ? '+' : '-') + Math.abs(o.pct) + '%');
    if (bits.length) parts.push(k + ' ' + bits.join(' / '));
  }
  return parts.join('、');
}

/** 汇总当前在场单位（含随行军团成员与独立单位）的改装详情：按〔简称〕索引，共同改装全局去重仅写一次。 */
function briefRefitDetailsSection(rows, legions, idx) {
  if (typeof refitResolve !== 'function' || !idx) return null;
  const keys = [];
  const seenKey = Object.create(null);
  const addKey = function (nm) {
    if (!nm || nm.indexOf('〔') < 0 || seenKey[nm]) return;
    seenKey[nm] = 1;
    keys.push(nm);
  };
  (legions || []).forEach(function (lg) {
    (lg.rows || []).forEach(function (r) { if (r && r.name) addKey(r.name); });
  });
  (rows || []).forEach(function (r) { if (r && r.name) addKey(r.name); });
  if (!keys.length) return null;

  const sharedList = [];
  const sharedSeen = Object.create(null);
  const unitGroups = [];
  const unitGroupMap = Object.create(null);

  for (let i = 0; i < keys.length; i += 1) {
    const res = refitResolve(idx, keys[i]);
    if (!res || !res.isRefit || !Array.isArray(res.pickedItems) || !res.pickedItems.length) continue;
    const baseName = res.baseName || (res.u && res.u.name) || refitBaseName(keys[i]);
    for (let j = 0; j < res.pickedItems.length; j += 1) {
      const it = res.pickedItems[j];
      if (!it) continue;
      if (it.scope === 'shared') {
        const dk = (it.sourceLabel || it.scopeTarget || '') + '|' + it.slot + '|' + it.label;
        if (sharedSeen[dk]) continue;
        sharedSeen[dk] = 1;
        sharedList.push(it);
      } else {
        let grp = unitGroupMap[baseName];
        if (!grp) {
          grp = { baseName: baseName, items: [], seen: Object.create(null) };
          unitGroupMap[baseName] = grp;
          unitGroups.push(grp);
        }
        const dk = it.slot + '|' + it.label;
        if (grp.seen[dk]) continue;
        grp.seen[dk] = 1;
        grp.items.push(it);
      }
    }
  }

  if (!sharedList.length && !unitGroups.length) return null;

  const fmtItem = function (it, showTarget) {
    const shortTag = it.short || it.label;
    const head = (shortTag && shortTag !== it.label)
      ? ('〔' + shortTag + '〕' + it.label)
      : ('〔' + it.label + '〕');
    const meta = [];
    if (showTarget && it.scopeTarget) meta.push(it.scopeTarget);
    const stTxt = briefFmtRefitStats(it.stats);
    if (stTxt) meta.push(stTxt);
    const metaStr = meta.length ? ('（' + meta.join('｜') + '）') : '';
    const effStr = it.effect ? ('：' + it.effect) : '';
    return '  · ' + head + metaStr + effStr;
  };

  const sec = ['【改装详情】（按上文〔简称〕对应，共同改装仅列一次）'];
  if (sharedList.length) {
    sec.push('- 共同改装');
    for (let i = 0; i < sharedList.length; i += 1) {
      sec.push(fmtItem(sharedList[i], true));
    }
  }
  for (let i = 0; i < unitGroups.length; i += 1) {
    const grp = unitGroups[i];
    sec.push('- ' + grp.baseName + '专属改装');
    for (let j = 0; j < grp.items.length; j += 1) {
      sec.push(fmtItem(grp.items[j], false));
    }
  }
  return sec;
}

/** 格式化单条单位行：去掉默认形制（原版/标准型）与单价，保留作品、非默认形制、改装战力与战神受福；具体改装内容统一归入【改装详情】。 */
function briefFmtUnitLine(r) {
  const meta = [];
  if (r.work) meta.push(r.work);
  if (r.form && r.form !== '原版' && r.form !== '标准型') meta.push(r.form);
  let line = '- ' + r.name + ' ×' + r.qty + (meta.length ? ('（' + meta.join(' · ') + '）') : '');
  if (r.isRefit && r.power > 0) {
    line += '｜改装战力 ' + fmtMoney(r.power);
  }
  if (!r.custom && r.warBonus && Object.keys(r.warBonus).length) {
    const bTxt = Object.keys(r.warBonus).map(function (k) {
      return k + ' ' + fmtMoney(r.warBonus[k].buffed) + '(+' + r.warBonus[k].pct + '%)';
    }).join(' / ');
    line += '｜受福战力 ' + fmtMoney(r.power) + (bTxt ? ('｜' + bTxt) : '');
  }
  return line;
}

/** 格式化单支军团（两行：首行团长与战力，次行成员），兼顾人类扫读与模型解析。 */
function briefFmtLegionLines(lg) {
  const leaderTxt = lg.leader
    ? ('团长：' + lg.leader + (lg.leaderOk ? '' : '（非英雄/领主/史诗+）'))
    : '团长未指定';
  const head = '- 「' + lg.name + '」' + leaderTxt
    + '｜战力 ' + fmtMoney(lg.power) + '（' + fmtMoney(lg.count) + ' 单位）'
    + (lg.cmd ? ('｜指令：' + lg.cmd) : '');
  const bits = (lg.rows || []).map(function (r) {
    return r.name + ' ×' + r.qty + (r.missing ? '（世界书里查不到）' : '');
  });
  return [head, '  成员：' + (bits.length ? bits.join('、') : '（空）')];
}

/** 从单位行列表里扣除已归入指定军团集合的数量，返回剩余的独立散编单位与总数。 */
function briefSubtractLegionUnits(rows, legions) {
  const used = Object.create(null);
  (legions || []).forEach(function (lg) {
    (lg.rows || []).forEach(function (r) {
      if (!r || !r.name) return;
      used[r.name] = (used[r.name] || 0) + (Number(r.qty) || 0);
    });
  });
  const free = [];
  let freeCnt = 0;
  (rows || []).forEach(function (r) {
    const q = Number(r.qty) || 0;
    const take = used[r.name] || 0;
    const left = q - take;
    if (left > 0) {
      free.push(left === q ? r : Object.assign({}, r, { qty: left }));
      freeCnt += left;
    }
  });
  return { rows: free, count: freeCnt };
}

/** 核心编制与部署段：统一输出场景总览、随行军团、独立随行、战区驻防与亚空间待命，各段独立成块、零重复。 */
function briefDeploymentSections() {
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

  const bldNote = nBld > 0 ? ('（另有 ' + fmtMoney(nBld) + ' 座建筑部署于亚空间行星）') : '';
  if (!units.length) {
    return [[
      '【当前编制】在役 0 单位｜资金 ' + fmtMoney(L.money) + ' CR' + bldNote,
      '- 暂无战斗/辅助单位，编制里只有建筑。',
    ]];
  }

  let lgState = null;
  try { lgState = Engine.legions.state(); } catch (e) { lgState = null; }
  const allLegions = (lgState && Array.isArray(lgState.list)) ? lgState.list : [];
  const filtered = typeof presenceIsFiltered === 'function' && presenceIsFiltered();

  const sections = [];

  if (!filtered) {
    const headSec = ['【当前编制】在役 ' + fmtMoney(nUnit) + ' 单位｜资金 ' + fmtMoney(L.money) + ' CR' + bldNote];
    if (!allLegions.length) {
      units.slice(0, 200).forEach(function (r) { headSec.push(briefFmtUnitLine(r)); });
      if (units.length > 200) headSec.push('- ……另有 ' + (units.length - 200) + ' 种单位');
      sections.push(headSec);
      const refSec0 = briefRefitDetailsSection(units, [], idx);
      if (refSec0) sections.push(refSec0);
      return sections;
    }
    sections.push(headSec);

    const lgSec = [
      allLegions.length === 1
        ? '【军团】'
        : ('【军团】' + allLegions.length + ' 支｜共 ' + fmtMoney(lgState.totalUnits) + ' 单位｜总战力 ' + fmtMoney(lgState.totalPower)),
    ];
    allLegions.forEach(function (lg) {
      briefFmtLegionLines(lg).forEach(function (ln) { lgSec.push(ln); });
    });
    sections.push(lgSec);

    const solo = briefSubtractLegionUnits(units, allLegions);
    if (solo.rows.length) {
      const soloSec = ['【独立单位】' + fmtMoney(solo.count) + ' 单位'];
      solo.rows.slice(0, 200).forEach(function (r) { soloSec.push(briefFmtUnitLine(r)); });
      if (solo.rows.length > 200) soloSec.push('- ……另有 ' + (solo.rows.length - 200) + ' 种单位');
      sections.push(soloSec);
    }
    const refSec1 = briefRefitDetailsSection(solo.rows, allLegions, idx);
    if (refSec1) sections.push(refSec1);
    return sections;
  }

  // 分层在场态模式（自定义 / 微服日常 / 潜行渗透 / 正面会战 / 私密寝宫）
  const pRows = [], gRows = [], sRows = [];
  let pCnt = 0, gCnt = 0, sCnt = 0;
  units.forEach(function (r) {
    const q = Number(r.qty) || 0;
    const st = typeof presenceOfUnit === 'function' ? presenceOfUnit(r.name) : 'present';
    if (st === 'standby') { sRows.push(r); sCnt += q; }
    else if (st === 'garrison') { gRows.push(r); gCnt += q; }
    else { pRows.push(r); pCnt += q; }
  });

  const pList = [], gList = [], sList = [];
  allLegions.forEach(function (lg) {
    const pst = typeof presenceOfLegion === 'function' ? presenceOfLegion(lg.id) : 'present';
    if (pst === 'standby') sList.push(lg);
    else if (pst === 'garrison') gList.push(lg);
    else pList.push(lg);
  });

  let modeName = '自定义';
  try {
    const ps = typeof presenceState === 'function' ? presenceState() : null;
    if (ps) modeName = (ps.modeMeta ? ps.modeMeta.name : ps.mode) || modeName;
  } catch (e) {}

  const buckets = [];
  if (pCnt > 0) buckets.push('随行 ' + fmtMoney(pCnt));
  if (gCnt > 0) buckets.push('驻防 ' + fmtMoney(gCnt));
  if (sCnt > 0) buckets.push('待命 ' + fmtMoney(sCnt));
  const headSec = [
    '【当前部署】' + modeName
      + '｜在役 ' + fmtMoney(nUnit) + ' 单位' + (buckets.length ? ('（' + buckets.join(' · ') + '）') : '')
      + '｜资金 ' + fmtMoney(L.money) + ' CR' + bldNote,
  ];
  if (!pRows.length && !pList.length) {
    headSec.push('- 当前场景无随行单位或军团。');
  }
  sections.push(headSec);

  if (pList.length) {
    let pLgUnits = 0, pLgPower = 0;
    pList.forEach(function (lg) { pLgUnits += lg.count; pLgPower += lg.power; });
    const lgSec = [
      pList.length === 1
        ? '【随行军团】'
        : ('【随行军团】' + pList.length + ' 支｜共 ' + fmtMoney(pLgUnits) + ' 单位｜总战力 ' + fmtMoney(pLgPower)),
    ];
    pList.forEach(function (lg) {
      briefFmtLegionLines(lg).forEach(function (ln) { lgSec.push(ln); });
    });
    sections.push(lgSec);
  }

  const solo = briefSubtractLegionUnits(pRows, pList);
  if (solo.rows.length) {
    const soloTitle = pList.length ? '【独立随行】' : '【随行单位】';
    const soloSec = [soloTitle + fmtMoney(solo.count) + ' 单位'];
    solo.rows.slice(0, 200).forEach(function (r) { soloSec.push(briefFmtUnitLine(r)); });
    if (solo.rows.length > 200) soloSec.push('- ……另有 ' + (solo.rows.length - 200) + ' 种随行单位');
    sections.push(soloSec);
  }

  const refSecP = briefRefitDetailsSection(solo.rows, pList, idx);
  if (refSecP) sections.push(refSecP);

  if (gRows.length || gList.length) {
    const gSec = ['【战区驻防】' + fmtMoney(gCnt) + ' 单位（留守后方/前线，不在当前身边）'];
    gList.forEach(function (lg) {
      gSec.push('- 军团「' + lg.name + '」' + fmtMoney(lg.count) + ' 单位' + (lg.cmd ? ('｜指令：' + lg.cmd) : ''));
    });
    const gSolo = briefSubtractLegionUnits(gRows, gList);
    if (gSolo.rows.length <= 6) {
      gSolo.rows.forEach(function (r) { gSec.push('- ' + r.name + ' ×' + r.qty); });
    } else if (gSolo.rows.length > 6) {
      const gTxt = gSolo.rows.slice(0, 24).map(function (r) { return r.name + ' ×' + r.qty; }).join('、')
        + (gSolo.rows.length > 24 ? ' 等' : '');
      gSec.push('- ' + gTxt);
    }
    sections.push(gSec);
  }

  if (sRows.length || sList.length) {
    const sBits = [];
    if (sRows.length) sBits.push('共 ' + sRows.length + ' 种 / ' + fmtMoney(sCnt) + ' 单位');
    if (sList.length) sBits.push('待命军团 ' + sList.length + ' 支');
    sections.push(['【亚空间待命】休眠封存，不参与当前场景：' + sBits.join('，')]);
  }

  return sections;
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
      out.push('- ' + it.name + ' ×' + it.qty + '（' + it.work + '，' + it.form
        + (it.isRefit && it.refitSummary ? ('，改装：' + it.refitSummary) : '')
        + '，单价 ' + fmtMoney(it.price) + '，小计 ' + fmtMoney(it.cost) + '）');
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
      return k + ' ' + fmtQty(qtyAt[k]) + u + '/回合';
    });
    if (cash > 0) bits.push('货币 ' + fmtMoney(cash) + ' CR/回合');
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
  return ['【集团建筑】' + bs.length + ' 种 / 合计 ' + totalQty + ' 座 · 全部部署在' + gaiaHomeLabel() + '（不在玩家当前所在的世界）'].concat(rows);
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
    hasGroup = (g.log || []).length > 0;
    const last = (g.log || [])[(g.log || []).length - 1];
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

/** 第四段：余额、股市市值、本回合股市盈亏（顶部部署段已含资金时避免重复报余额）。 */
function briefMoneyPart(hasRosterHeader) {
  let money = 0;
  try { money = Number(readLedger().money) || 0; } catch (e) { money = 0; }
  let who = '';
  try { who = personaName(); } catch (e) { who = ''; }
  if (!who || who.indexOf('{{') === 0) who = '你';
  let st = null;
  try { st = stockState(); } catch (e) { st = null; }
  let pnl = 0;
  if (st) {
    try {
      const m = readMarket();
      if ((Number(m.round) || 0) > 0) {
        const cash0 = m.cash0 == null ? Number(st.cash) || 0 : Number(m.cash0) || 0;
        let value0 = 0;
        (st.rows || []).forEach(function (r) {
          const h0 = Math.max(0, Number(r.hold0) || 0);
          const p0 = Number(r.prev) || Number(r.price) || 0;
          value0 += p0 * h0;
        });
        pnl = (Number(st.cash) || 0) + (Number(st.value) || 0) - cash0 - value0;
        pnl = Math.round(pnl * 100) / 100;
      }
    } catch (e) { pnl = 0; }
  }
  const hasStock = !!(st && ((Number(st.value) || 0) > 0 || (Number(st.held) || 0) > 0 || pnl !== 0));
  if (hasRosterHeader && !hasStock) return [];

  const out = ['【' + who + ' 的资金】'];
  if (!hasRosterHeader) out.push('- 招募书余额：' + fmtMoney(money) + ' CR');
  if (hasStock) {
    out.push('- 股市市值：' + fmtMoney(st.value) + ' CR（持仓 ' + (st.held || 0) + ' 只）');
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

/** 自动摘要正文（已包壳）。各非空段之间以空行分隔，空段自动省略，全空就返回空串。 */
function rosterBrief() {
  try {
    const deploySecs = briefDeploymentSections();
    const hasRosterHeader = deploySecs.length > 0;
    const rawSections = deploySecs.concat([
      briefCartPart(),
      briefBuildingPart(),
      briefStorePart(),
      briefIncomePart(),
      briefMoneyPart(hasRosterHeader),
      briefStockPart(),
      briefGaiaPart(),
      briefAugPart(),
      briefGunPart(),
      briefPillarPart(),
      briefCrestPart(),
      briefMingqiPart(),
      unitBrief(),
      briefFxPart(),
    ]);
    const blocks = [];
    rawSections.forEach(function (sec) {
      if (!Array.isArray(sec) || !sec.length) return;
      const cleaned = sec.filter(function (ln) { return typeof ln === 'string' && ln !== ''; });
      if (cleaned.length) blocks.push(cleaned.join('\n'));
    });
    if (!blocks.length) return '';
    return briefWrap(blocks.join('\n\n'));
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
