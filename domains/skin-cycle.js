/* ====================== 随行角色皮肤循环（代表换装索引） ======================
   开启后，按设定间隔（1 / 3 / 5 / 10 回合，0 为关闭）自动为编制中标识为「随行在场」且世界书本体含「代表换装索引」的招募书角色轮换服装：
   - 初见回合（第 1 回合）：登记初见，保持默认立绘 / 默认服饰，不注入换装指令，所有皮肤条目蓝灯关闭；
   - 每套服装（含初见起穿的默认立绘）连续穿着 N 回合后按「代表换装索引」顺序切换下一套，轮完后再换回默认立绘；
     例：N=3 时，第 1~3 回合默认立绘（第 2~3 回合保持期照常要求输出默认图例），第 4~6 回合第 1 套，第 7~9 回合第 2 套……
   - 穿着独立皮肤期间（含切换回合与保持期），仅开启对应皮肤世界书蓝灯条目，其余皮肤条目保持蓝灯关闭；
   - 同楼层重生成 / Swipe 幂等保序不跳号；删楼 / 分支随时光快照（zb_skin_cycle）自动回溯；
   - 提示词指令要求主模型按世界书内「图例：」原始写法输出 [图例：路径]（无图例链接时免输出）。 */
const VAR_SKIN_CYCLE = 'zb_skin_cycle';
const SKIN_CYCLE_PROMPT_ID = 'zb-skin-cycle';
const SKIN_CYCLE_STOPS = [0, 1, 3, 5, 10];

function normSkinCycleStop(val, allowZero) {
  const n = Number(val);
  const stops = allowZero ? SKIN_CYCLE_STOPS : [1, 3, 5, 10];
  if (!isFinite(n)) return allowZero ? 0 : 1;
  if (stops.indexOf(n) >= 0) return n;
  let best = stops[0];
  let bestDist = Math.abs(n - best);
  for (let i = 1; i < stops.length; i += 1) {
    const d = Math.abs(n - stops[i]);
    if (d < bestDist) {
      best = stops[i];
      bestDist = d;
    }
  }
  return best;
}

function skinCycleEnabled() {
  try { return readSettings().skinCycle === true; } catch (e) { return false; }
}

function skinCycleRandomEnabled() {
  try {
    const S = readSettings();
    return S.skinCycle === true && S.skinCycleRandom === true;
  } catch (e) { return false; }
}

function skinCycleLastInterval() {
  try { return normSkinCycleStop(readSettings().skinCycleInterval, false); } catch (e) { return 1; }
}

function skinCycleInterval() {
  return skinCycleEnabled() ? skinCycleLastInterval() : 0;
}

function readSkinCycle() {
  try {
    const raw = unwrapStore(VAR_SKIN_CYCLE, getVar('chat', VAR_SKIN_CYCLE)).data;
    if (raw && typeof raw === 'object') {
      const src = raw.units && typeof raw.units === 'object' ? raw.units : {};
      const units = Object.create(null);
      Object.keys(src).forEach(function (k) {
        const nm = clean(k);
        const r = src[k];
        if (!nm || !r || typeof r !== 'object') return;
        const idx = Math.max(0, Math.floor(Number(r.idx) || 0));
        const stay = Math.max(1, Math.floor(Number(r.stay) || 1));
        const firstFloor = isFinite(Number(r.firstFloor)) ? Math.floor(Number(r.firstFloor)) : -1;
        const lastFloor = isFinite(Number(r.lastFloor)) ? Math.floor(Number(r.lastFloor)) : -1;
        const bag = Array.isArray(r.bag)
          ? r.bag.map(function (v) { return Math.floor(Number(v) || 0); }).filter(function (v, p, arr) { return v > 0 && arr.indexOf(v) === p; })
          : [];
        units[nm] = { met: !!r.met, idx: idx, stay: stay, firstFloor: firstFloor, lastFloor: lastFloor, bag: bag };
      });
      return { ver: 1, units: units };
    }
  } catch (e) { swallow('invariant', '读取皮肤循环状态', e); }
  return { ver: 1, units: Object.create(null) };
}

function writeSkinCycle(S) {
  const src = (S && S.units && typeof S.units === 'object') ? S.units : {};
  const units = {};
  Object.keys(src).forEach(function (k) {
    const nm = clean(k);
    const r = src[k];
    if (!nm || !r || typeof r !== 'object') return;
    units[nm] = {
      met: !!r.met,
      idx: Math.max(0, Math.floor(Number(r.idx) || 0)),
      stay: Math.max(1, Math.floor(Number(r.stay) || 1)),
      firstFloor: isFinite(Number(r.firstFloor)) ? Math.floor(Number(r.firstFloor)) : -1,
      lastFloor: isFinite(Number(r.lastFloor)) ? Math.floor(Number(r.lastFloor)) : -1,
      bag: Array.isArray(r.bag)
        ? r.bag.map(function (v) { return Math.floor(Number(v) || 0); }).filter(function (v, p, arr) { return v > 0 && arr.indexOf(v) === p; })
        : [],
    };
  });
  const out = { ver: 1, units: units };
  try { setVar('chat', VAR_SKIN_CYCLE, out); } catch (e) { swallow('invariant', '写入皮肤循环状态', e); }
  return out;
}

/** 将单位本体的「代表换装索引」依次匹配到其独立皮肤世界书条目 */
function skinCycleResolveEntries(u) {
  if (!u || !Array.isArray(u.outfitIndex) || !u.outfitIndex.length) return [];
  const skins = Array.isArray(u.skins) ? u.skins : [];
  const byNorm = Object.create(null);
  for (let i = 0; i < skins.length; i += 1) {
    const sk = skins[i];
    if (!sk || !sk.name) continue;
    const nk = _normSkinKey(sk.name);
    if (nk && !byNorm[nk]) byNorm[nk] = sk;
  }
  const out = [];
  for (let i = 0; i < u.outfitIndex.length; i += 1) {
    const name = clean(u.outfitIndex[i]);
    if (!name) continue;
    const nk = _normSkinKey(name);
    let hit = byNorm[nk] || null;
    if (!hit) {
      for (let j = 0; j < skins.length; j += 1) {
        const sk = skins[j];
        const skn = _normSkinKey(sk && sk.name);
        if (skn && (skn.indexOf(nk) >= 0 || nk.indexOf(skn) >= 0)) {
          hit = sk;
          break;
        }
      }
    }
    out.push({
      name: name,
      uid: hit && hit.uid != null ? hit.uid : null,
      book: hit ? clean(hit.book || u.book || '') : clean(u.book || ''),
      legend: hit ? clean(hit.legend || '') : '',
      entryName: hit ? clean(hit.entryName || '') : '',
    });
  }
  return out;
}

/** 当前编制中标识为「随行在场」且具备「代表换装索引」的单位列表 */
function skinCyclePresentUnits() {
  let L = null;
  try { L = Engine.ledger(); } catch (e) { L = null; }
  if (!L || !Array.isArray(L.roster) || !L.roster.length) return [];
  let d = null;
  try { d = Engine.index(); } catch (e) { d = null; }
  if (!d) return [];
  const P = typeof readPresence === 'function' ? readPresence() : null;
  const out = [];
  for (let i = 0; i < L.roster.length; i += 1) {
    const r = L.roster[i];
    if (!r || !(Number(r.qty) > 0)) continue;
    const u = unitInIndex(d, r.name);
    if (!u) continue;
    if (typeof isBuilding === 'function' && isBuilding(u)) continue;
    if (typeof presenceOfUnit === 'function' && presenceOfUnit(r.name, P) !== 'present') continue;
    const skins = skinCycleResolveEntries(u);
    if (!skins.length) continue;
    out.push({ unit: u, skins: skins });
  }
  return out;
}

/** 收集当前需要保持蓝灯开启的皮肤条目 { [book]: { [uid]: 1 } } */
function skinCycleActiveUids() {
  const out = Object.create(null);
  if (!skinCycleEnabled()) return out;
  const S = readSkinCycle();
  const list = skinCyclePresentUnits();
  for (let i = 0; i < list.length; i += 1) {
    const item = list[i];
    const u = item.unit;
    const rec = S.units[u.name];
    if (!rec || !rec.met) continue;
    if (rec.idx <= 0 || rec.idx > item.skins.length) continue;
    const sk = item.skins[rec.idx - 1];
    if (!sk || sk.uid == null) continue;
    const b = clean(sk.book || u.book || '');
    if (!b) continue;
    if (!out[b]) out[b] = Object.create(null);
    out[b][sk.uid] = 1;
  }
  return out;
}

function injectSkinCyclePrompt(text) {
  const body = String(text || '').trim();
  const ctx = stContext();
  if (ctx && typeof ctx.setExtensionPrompt === 'function') {
    try {
      ctx.setExtensionPrompt(
        SKIN_CYCLE_PROMPT_ID,
        body,
        body ? BRIEF_POS.in_chat : BRIEF_POS.none,
        0,
        false,
        BRIEF_ROLE.system
      );
      return true;
    } catch (e) { swallow('noisy', '注入皮肤循环指令', e); }
  }
  try {
    if (!body) {
      if (typeof uninjectPrompts === 'function') uninjectPrompts([SKIN_CYCLE_PROMPT_ID]);
      return false;
    }
    if (typeof injectPrompts === 'function') {
      injectPrompts([{
        id: SKIN_CYCLE_PROMPT_ID,
        position: 'in_chat',
        depth: 0,
        role: 'system',
        content: body,
        should_scan: false,
      }], { once: true });
      return true;
    }
  } catch (e2) { swallow('noisy', '注入皮肤循环指令', e2); }
  return false;
}

function withdrawSkinCyclePrompt() {
  return injectSkinCyclePrompt('');
}

function skinCycleSyncWbSoon(opts) {
  try {
    if (!Engine || !Engine.recruitWb || !Engine.recruitWb.syncSoon) return;
    const o = Object.assign({}, opts || {});
    if (Engine.recruitWb.auto && !Engine.recruitWb.auto()) o.skinsOnly = true;
    Engine.recruitWb.syncSoon(o);
  } catch (e) { swallow('noisy', '同步皮肤世界书开关', e); }
}

/** 回合推进与注入拼装（同一目标楼层重生成/Swipe 幂等不跳号） */
/** 洗牌袋随机抽取下一套皮肤索引（1..skinCount，不放回防连抽，轮完自动重置） */
function pickNextRandomSkinIdx(rec, skinCount) {
  if (!(skinCount > 0)) return 0;
  if (skinCount === 1) {
    rec.bag = [1];
    return 1;
  }
  const cur = (rec && rec.idx >= 1 && rec.idx <= skinCount) ? rec.idx : 0;
  const rawBag = Array.isArray(rec && rec.bag) ? rec.bag : [];
  const seen = Object.create(null);
  const cleanBag = [];
  for (let i = 0; i < rawBag.length; i += 1) {
    const v = Math.floor(Number(rawBag[i]) || 0);
    if (v >= 1 && v <= skinCount && !seen[v]) {
      seen[v] = 1;
      cleanBag.push(v);
    }
  }
  if (cur && !seen[cur]) {
    seen[cur] = 1;
    cleanBag.push(cur);
  }
  let pool = [];
  for (let k = 1; k <= skinCount; k += 1) {
    if (!seen[k]) pool.push(k);
  }
  let nextBag = cleanBag;
  if (!pool.length) {
    nextBag = [];
    for (let k = 1; k <= skinCount; k += 1) {
      if (k !== cur) pool.push(k);
    }
  }
  const next = pool[Math.floor(Math.random() * pool.length)];
  nextBag.push(next);
  rec.bag = nextBag;
  return next;
}

function skinCycleAdvanceForTurn() {
  const interval = skinCycleInterval();
  if (!(interval > 0)) return { text: '', items: [] };
  const tip = typeof cpChatTip === 'function' ? cpChatTip() : -1;
  const targetFloor = tip >= 0 ? (tip + 1) : 1;
  const S = readSkinCycle();
  const list = skinCyclePresentUnits();
  const lines = [];
  const items = [];
  let dirty = false;

  for (let i = 0; i < list.length; i += 1) {
    const u = list[i].unit;
    const skins = list[i].skins;
    const cycleLen = skins.length + 1; // 0 = 默认立绘，1..N = 代表换装索引顺序
    let rec = S.units[u.name];

    if (!rec || !rec.met) {
      // 初见回合：登记初见并计作默认立绘第 1 回合，本回合不注入换装指令
      rec = { met: true, idx: 0, stay: 1, firstFloor: targetFloor, lastFloor: targetFloor };
      S.units[u.name] = rec;
      dirty = true;
      continue;
    }

    if (rec.idx >= cycleLen) {
      rec.idx = rec.idx % cycleLen;
      dirty = true;
    }

    if (rec.firstFloor === targetFloor) {
      // 初见回合内重新生成/Swipe：仍保持初见不换装
      continue;
    }

    let switched = false;
    const curStay = Math.max(1, Math.floor(Number(rec.stay) || 1));
    if (targetFloor > rec.lastFloor) {
      const nextStay = curStay + 1;
      if (nextStay > interval) {
        rec.idx = skinCycleRandomEnabled()
          ? pickNextRandomSkinIdx(rec, skins.length)
          : ((rec.idx + 1) % cycleLen);
        rec.stay = 1;
        switched = true;
      } else {
        rec.stay = nextStay;
      }
      rec.lastFloor = targetFloor;
      dirty = true;
    } else {
      if (targetFloor < rec.lastFloor) {
        rec.lastFloor = targetFloor;
        dirty = true;
      }
      switched = (curStay === 1);
    }

    const stayNow = Math.max(1, Math.floor(Number(rec.stay) || 1));
    if (rec.idx === 0) {
      const lg = clean(u.baseLegend || '');
      const act = switched
        ? '换回「默认立绘（默认服饰）」'
        : ('当前仍身着「默认立绘（默认服饰）」（第 ' + stayNow + '/' + interval + ' 回合）');
      lines.push(
        '- ' + u.name + '：' + act + '｜'
        + (lg ? ('必出图例：[图例：' + lg + ']') : '设定中无图例链接，本回合无需输出图例')
      );
      items.push({ name: u.name, skin: '默认立绘', idx: 0, stay: stayNow, interval: interval, switched: switched, total: skins.length, legend: lg });
    } else {
      const sk = skins[rec.idx - 1];
      const lg = clean(sk && sk.legend || '');
      const act = switched
        ? ('切换为「' + sk.name + '」（第 ' + rec.idx + '/' + skins.length + ' 套）')
        : ('当前仍身着「' + sk.name + '」（第 ' + rec.idx + '/' + skins.length + ' 套，保持第 ' + stayNow + '/' + interval + ' 回合）');
      lines.push(
        '- ' + u.name + '：' + act + '｜'
        + (lg ? ('必出图例：[图例：' + lg + ']') : '设定中无图例链接，本回合无需输出图例')
      );
      items.push({ name: u.name, skin: sk.name, idx: rec.idx, stay: stayNow, interval: interval, switched: switched, total: skins.length, legend: lg });
    }
  }

  if (dirty) writeSkinCycle(S);
  if (!lines.length) return { text: '', items: items };

  const text = [
    '<本回合强制换装指令>',
    '以下随行在场的招募书角色本回合务必按指定服装出场并自然描写其着装（换装或保持均以本表为准）；凡给出必出图例者，必须在正文中原样输出该图例标记（勿自行改写路径或补全域名）；标注无图例链接者无需输出图例：',
  ].concat(lines).concat(['</本回合强制换装指令>']).join('\n');

  return { text: text, items: items };
}

/** GENERATION_AFTER_COMMANDS 入口：推进皮肤索引、同步蓝灯条目、注入本回合换装指令 */
function skinCycleOnGeneration() {
  if (!skinCycleEnabled()) {
    withdrawSkinCyclePrompt();
    return { ok: true, enabled: false };
  }
  const res = skinCycleAdvanceForTurn();
  injectSkinCyclePrompt(res.text);
  skinCycleSyncWbSoon({ immediate: true });
  return { ok: true, enabled: true, count: res.items.length };
}

function setSkinCycleEnabled(on) {
  const next = !!on;
  try {
    const S = readSettings();
    S.skinCycle = next;
    if (!next) S.skinCycleRandom = false;
    S.skinCycleInterval = normSkinCycleStop(S.skinCycleInterval, false);
    writeSettings(S);
  } catch (e) { swallow('invariant', '保存皮肤循环开关', e); }
  if (!next) {
    withdrawSkinCyclePrompt();
  }
  skinCycleSyncWbSoon({ immediate: true });
  try { emitPanelRefresh(); } catch (e) { swallow('noisy', '刷新界面', e); }
  return skinCycleState();
}

function setSkinCycleInterval(val) {
  const stop = normSkinCycleStop(val, true);
  if (stop === 0) {
    return setSkinCycleEnabled(false);
  }
  try {
    const S = readSettings();
    S.skinCycle = true;
    S.skinCycleInterval = stop;
    writeSettings(S);
  } catch (e) { swallow('invariant', '保存皮肤循环回合数', e); }
  skinCycleSyncWbSoon({ immediate: true });
  try { emitPanelRefresh(); } catch (e) { swallow('noisy', '刷新界面', e); }
  return skinCycleState();
}

function setSkinCycleRandom(on) {
  const next = skinCycleEnabled() ? !!on : false;
  try {
    const S = readSettings();
    S.skinCycleRandom = S.skinCycle === true && next;
    writeSettings(S);
  } catch (e) { swallow('invariant', '保存随机皮肤开关', e); }
  try { emitPanelRefresh(); } catch (e) { swallow('noisy', '刷新界面', e); }
  return skinCycleState();
}

function resetSkinCycle() {
  writeSkinCycle({ ver: 1, units: {} });
  withdrawSkinCyclePrompt();
  skinCycleSyncWbSoon({ immediate: true });
  try { emitPanelRefresh(); } catch (e) { swallow('noisy', '刷新界面', e); }
  return skinCycleState();
}

/** 读取当前聊天尾楼号及尾楼是否为用户消息（用于按一问一答 +2 楼/回合推算下两次换装楼数） */
function skinCycleTipInfo() {
  const tip = typeof cpChatTip === 'function' ? cpChatTip() : -1;
  if (!(tip >= 0)) return { tip: -1, tailIsUser: false };
  let tailIsUser = false;
  try {
    if (typeof getChatMessages === 'function') {
      const msgs = getChatMessages(String(tip) + '-' + String(tip), { include_swipes: false });
      const m = Array.isArray(msgs) && msgs.length ? msgs[msgs.length - 1] : null;
      if (m) tailIsUser = (m.is_user === true || m.role === 'user');
    }
  } catch (e) { swallow('invariant', '读取尾楼角色', e); }
  return { tip: tip, tailIsUser: tailIsUser };
}

function skinCycleState() {
  const enabled = skinCycleEnabled();
  const lastInterval = skinCycleLastInterval();
  const interval = enabled ? lastInterval : 0;
  const list = skinCyclePresentUnits();
  const S = readSkinCycle();
  const tipInfo = (enabled && interval > 0 && list.length > 0)
    ? skinCycleTipInfo()
    : { tip: -1, tailIsUser: false };
  const items = list.map(function (it) {
    const rec = S.units[it.unit.name];
    const met = !!(rec && rec.met);
    const idx = met ? Math.min(rec.idx, it.skins.length) : 0;
    const stay = met ? Math.max(1, Math.floor(Number(rec.stay) || 1)) : 0;
    const curName = !met ? '待初见' : (idx === 0 ? '默认立绘' : it.skins[idx - 1].name);
    let remainTurns = 0;
    let nextFloors = [];
    if (enabled && interval > 0) {
      remainTurns = met ? Math.max(1, interval - stay + 1) : (interval + 1);
      if (tipInfo.tip >= 0) {
        const f1 = tipInfo.tip + (remainTurns * 2) - (tipInfo.tailIsUser ? 1 : 0);
        const f2 = f1 + (interval * 2);
        nextFloors = [f1, f2];
      }
    }
    return {
      name: it.unit.name,
      met: met,
      idx: idx,
      stay: stay,
      total: it.skins.length,
      current: curName,
      remainTurns: remainTurns,
      nextFloors: nextFloors,
    };
  });
  let countdown = null;
  if (enabled && interval > 0 && items.length > 0) {
    let minRemain = items[0].remainTurns;
    let synced = true;
    const floorSet = Object.create(null);
    const allFloors = [];
    for (let i = 0; i < items.length; i += 1) {
      const r = items[i].remainTurns;
      if (r < minRemain) minRemain = r;
      if (r !== items[0].remainTurns) synced = false;
      const nfs = items[i].nextFloors;
      for (let j = 0; j < nfs.length; j += 1) {
        const f = nfs[j];
        if (!floorSet[f]) {
          floorSet[f] = 1;
          allFloors.push(f);
        }
      }
    }
    allFloors.sort(function (a, b) { return a - b; });
    countdown = {
      remainTurns: minRemain,
      synced: synced,
      nextFloors: allFloors.slice(0, 2),
    };
  }
  return {
    enabled: enabled,
    random: skinCycleRandomEnabled(),
    interval: interval,
    lastInterval: lastInterval,
    stops: SKIN_CYCLE_STOPS.slice(),
    presentCount: list.length,
    tip: tipInfo.tip,
    countdown: countdown,
    items: items,
  };
}
