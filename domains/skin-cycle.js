/* ====================== 随行角色皮肤循环（代表换装索引） ======================
   开启后，每回合自动为编制中标识为「随行在场」且世界书本体含「代表换装索引」的招募书角色：
   - 初见回合：标记已初见，不触发换装（保持默认立绘 / 默认服饰，所有皮肤条目蓝灯关闭）；
   - 第 2 ~ N+1 回合：按「代表换装索引」顺序循环切换第 1 ~ N 套皮肤，开启对应皮肤世界书蓝灯条目；
   - 第 N+2 回合：换回默认立绘（所有皮肤条目蓝灯关闭），之后再从第 1 套重新循环；
   - 同楼层重生成 / Swipe 幂等保序不跳号；删楼 / 分支随时光快照（zb_skin_cycle）自动回溯；
   - 提示词指令要求主模型按世界书内「图例：」原始写法输出 [图例：路径]（无图例链接时免输出）。 */
const VAR_SKIN_CYCLE = 'zb_skin_cycle';
const SKIN_CYCLE_PROMPT_ID = 'zb-skin-cycle';

function skinCycleEnabled() {
  try { return readSettings().skinCycle === true; } catch (e) { return false; }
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
        const firstFloor = isFinite(Number(r.firstFloor)) ? Math.floor(Number(r.firstFloor)) : -1;
        const lastFloor = isFinite(Number(r.lastFloor)) ? Math.floor(Number(r.lastFloor)) : -1;
        units[nm] = { met: !!r.met, idx: idx, firstFloor: firstFloor, lastFloor: lastFloor };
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
      firstFloor: isFinite(Number(r.firstFloor)) ? Math.floor(Number(r.firstFloor)) : -1,
      lastFloor: isFinite(Number(r.lastFloor)) ? Math.floor(Number(r.lastFloor)) : -1,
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
function skinCycleAdvanceForTurn() {
  if (!skinCycleEnabled()) return { text: '', items: [] };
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
      // 初见回合：只登记初见，不换装
      rec = { met: true, idx: 0, firstFloor: targetFloor, lastFloor: targetFloor };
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

    if (targetFloor > rec.lastFloor) {
      rec.idx = (rec.idx + 1) % cycleLen;
      rec.lastFloor = targetFloor;
      dirty = true;
    } else if (targetFloor < rec.lastFloor) {
      rec.lastFloor = targetFloor;
      dirty = true;
    }

    if (rec.idx === 0) {
      const lg = clean(u.baseLegend || '');
      lines.push(
        '- ' + u.name + '：换回「默认立绘（默认服饰）」｜'
        + (lg ? ('必出图例：[图例：' + lg + ']') : '设定中无图例链接，本回合无需输出图例')
      );
      items.push({ name: u.name, skin: '默认立绘', idx: 0, total: skins.length, legend: lg });
    } else {
      const sk = skins[rec.idx - 1];
      const lg = clean(sk && sk.legend || '');
      lines.push(
        '- ' + u.name + '：切换为「' + sk.name + '」（第 ' + rec.idx + '/' + skins.length + ' 套）｜'
        + (lg ? ('必出图例：[图例：' + lg + ']') : '设定中无图例链接，本回合无需输出图例')
      );
      items.push({ name: u.name, skin: sk.name, idx: rec.idx, total: skins.length, legend: lg });
    }
  }

  if (dirty) writeSkinCycle(S);
  if (!lines.length) return { text: '', items: items };

  const text = [
    '<本回合强制换装指令>',
    '以下随行在场的招募书角色本回合务必按指定服装出场并自然描写其着装；凡给出必出图例者，必须在正文中原样输出该图例标记（勿自行改写路径或补全域名）；标注无图例链接者无需输出图例：',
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
    writeSettings(S);
  } catch (e) { swallow('invariant', '保存皮肤循环开关', e); }
  if (!next) {
    withdrawSkinCyclePrompt();
  }
  skinCycleSyncWbSoon({ immediate: true });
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

function skinCycleState() {
  const enabled = skinCycleEnabled();
  const list = skinCyclePresentUnits();
  const S = readSkinCycle();
  const items = list.map(function (it) {
    const rec = S.units[it.unit.name];
    const idx = rec && rec.met ? Math.min(rec.idx, it.skins.length) : 0;
    const curName = (!rec || !rec.met) ? '待初见' : (idx === 0 ? '默认立绘' : it.skins[idx - 1].name);
    return {
      name: it.unit.name,
      met: !!(rec && rec.met),
      idx: idx,
      total: it.skins.length,
      current: curName,
    };
  });
  return {
    enabled: enabled,
    presentCount: list.length,
    items: items,
  };
}
