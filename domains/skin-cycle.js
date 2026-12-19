/* ====================== 随行角色皮肤循环（代表换装索引 + 手动指定出场服装） ======================
   支持两套协作机制：
   1. 详情页手动单选出场服装（picks）：
      - 无论是否开启自动换装循环，均可为角色单选「默认形象」或任意独立皮肤作为出场服装；
      - 仅当角色已入编且处于「随行在场」时才点亮对应皮肤世界书蓝灯并注入出场指令；
   2. 自动换装循环（开启后按 1 / 3 / 5 / 10 回合轮换，0 为关闭）：
      - 初见回合（第 1 回合）：若未指定皮肤则保持默认立绘不注入指令；若已指定皮肤则直接穿所选皮肤出场并注入指令；
      - 每套服装连续穿着 N 回合后按「代表换装索引」顺序（或洗牌随机）切换下一套，轮完后再换回默认立绘；
      - 穿着独立皮肤期间，仅开启对应皮肤世界书蓝灯条目，其余皮肤条目保持蓝灯关闭；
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
        units[nm] = { met: !!r.met, idx: idx, stay: stay, firstFloor: firstFloor, lastFloor: lastFloor, bag: bag, picked: !!r.picked };
      });
      const rawPicks = raw.picks && typeof raw.picks === 'object' ? raw.picks : {};
      const picks = Object.create(null);
      Object.keys(rawPicks).forEach(function (k) {
        const nm = clean(k);
        const sk = clean(rawPicks[k]);
        if (nm && sk) picks[nm] = sk;
      });
      return { ver: 1, units: units, picks: picks };
    }
  } catch (e) { swallow('invariant', '读取皮肤循环状态', e); }
  return { ver: 1, units: Object.create(null), picks: Object.create(null) };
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
      picked: !!r.picked,
    };
  });
  const srcPicks = (S && S.picks && typeof S.picks === 'object') ? S.picks : {};
  const picks = {};
  Object.keys(srcPicks).forEach(function (k) {
    const nm = clean(k);
    const sk = clean(srcPicks[k]);
    if (nm && sk) picks[nm] = sk;
  });
  const out = { ver: 1, units: units, picks: picks };
  try { setVar('chat', VAR_SKIN_CYCLE, out); } catch (e) { swallow('invariant', '写入皮肤循环状态', e); }
  return out;
}

function skinCycleHasPicks() {
  try {
    const S = readSkinCycle();
    return Object.keys(S.picks || {}).length > 0;
  } catch (e) { return false; }
}

/** 在单位的独立皮肤条目中按名称匹配具体皮肤对象 */
function skinCycleFindSkin(u, skinName) {
  const want = clean(skinName);
  if (!u || !want) return null;
  const skins = Array.isArray(u.skins) ? u.skins : [];
  if (!skins.length) return null;
  const nk = _normSkinKey(want);
  for (let i = 0; i < skins.length; i += 1) {
    const sk = skins[i];
    if (sk && sk.name && _normSkinKey(sk.name) === nk) {
      return {
        name: clean(sk.name),
        uid: sk.uid != null ? sk.uid : null,
        book: clean(sk.book || u.book || ''),
        legend: clean(sk.legend || ''),
        entryName: clean(sk.entryName || ''),
      };
    }
  }
  for (let i = 0; i < skins.length; i += 1) {
    const sk = skins[i];
    const skn = _normSkinKey(sk && sk.name);
    if (skn && (skn.indexOf(nk) >= 0 || nk.indexOf(skn) >= 0)) {
      return {
        name: clean(sk.name),
        uid: sk.uid != null ? sk.uid : null,
        book: clean(sk.book || u.book || ''),
        legend: clean(sk.legend || ''),
        entryName: clean(sk.entryName || ''),
      };
    }
  }
  return null;
}

/** 在「代表换装索引」解析列表中查找指定皮肤的 1-based 序号（未命中返回 0） */
function skinCycleFindSkinIdx(skins, skinName) {
  const want = clean(skinName);
  if (!want || !Array.isArray(skins) || !skins.length) return 0;
  const nk = _normSkinKey(want);
  for (let i = 0; i < skins.length; i += 1) {
    const sk = skins[i];
    if (sk && sk.name && _normSkinKey(sk.name) === nk) return i + 1;
  }
  for (let i = 0; i < skins.length; i += 1) {
    const sk = skins[i];
    const skn = _normSkinKey(sk && sk.name);
    if (skn && (skn.indexOf(nk) >= 0 || nk.indexOf(skn) >= 0)) return i + 1;
  }
  return 0;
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

/** 当前编制中标识为「随行在场」的全部非建筑单位 */
function skinCycleRosterPresentAll() {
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
    out.push(u);
  }
  return out;
}

/** 当前编制中标识为「随行在场」且具备「代表换装索引」的单位列表 */
function skinCyclePresentUnits() {
  const all = skinCycleRosterPresentAll();
  const out = [];
  for (let i = 0; i < all.length; i += 1) {
    const u = all[i];
    const skins = skinCycleResolveEntries(u);
    if (!skins.length) continue;
    out.push({ unit: u, skins: skins });
  }
  return out;
}

/** 查询某个单位当前生效的出场皮肤名（'' 表示默认形象） */
function skinCycleEffectiveSkin(unitName) {
  const nm = clean(unitName);
  if (!nm) return '';
  const S = readSkinCycle();
  const pick = clean((S.picks && S.picks[nm]) || '');
  const rec = S.units && S.units[nm];
  if (skinCycleEnabled() && rec && rec.met) {
    let u = null;
    try {
      const d = Engine.index();
      u = d ? unitInIndex(d, nm) : null;
    } catch (e) { u = null; }
    if (u) {
      const skins = skinCycleResolveEntries(u);
      if (skins.length) {
        if (rec.idx > 0 && rec.idx <= skins.length) return skins[rec.idx - 1].name;
        if (rec.idx === 0 && pick && !skinCycleFindSkinIdx(skins, pick)) return pick;
        return '';
      }
    }
  }
  return pick;
}

/** 手动指定角色出场服装（空字符串表示默认形象）；开启自动换装时同步切到该套并重计停留回合 */
function setUnitSkinPick(unitName, skinName) {
  const nm = clean(unitName);
  if (!nm) return { ok: false, unit: '', skin: '' };
  let want = clean(skinName);
  let u = null;
  try {
    const d = Engine.index();
    u = d ? unitInIndex(d, nm) : null;
  } catch (e) { u = null; }
  if (want && u) {
    const hit = skinCycleFindSkin(u, want);
    if (hit && hit.name) want = hit.name;
  }

  const S = readSkinCycle();
  if (!S.picks) S.picks = Object.create(null);
  if (want) S.picks[nm] = want;
  else delete S.picks[nm];

  const rec = S.units && S.units[nm];
  if (rec && rec.met) {
    const skins = u ? skinCycleResolveEntries(u) : [];
    if (!want) {
      rec.idx = 0;
      rec.stay = 1;
      rec.picked = true;
    } else {
      const hitIdx = skinCycleFindSkinIdx(skins, want);
      if (hitIdx > 0) {
        rec.idx = hitIdx;
        rec.stay = 1;
        rec.picked = true;
        if (!Array.isArray(rec.bag)) rec.bag = [];
        if (rec.bag.indexOf(hitIdx) < 0) rec.bag.push(hitIdx);
      } else {
        rec.idx = 0;
        rec.stay = 1;
        rec.picked = true;
      }
    }
  }

  writeSkinCycle(S);
  skinCycleSyncWbSoon({ immediate: true });
  try { emitPanelRefresh(); } catch (e) { swallow('noisy', '刷新界面', e); }
  return { ok: true, unit: nm, skin: want };
}

/** 收集当前需要保持蓝灯开启的皮肤条目 { [book]: { [uid]: 1 } } */
function skinCycleActiveUids() {
  const out = Object.create(null);
  const enabled = skinCycleEnabled();
  const S = readSkinCycle();
  const hasPicks = Object.keys(S.picks || {}).length > 0;
  if (!enabled && !hasPicks) return out;

  const addUid = function (sk, fallbackBook) {
    if (!sk || sk.uid == null) return;
    const b = clean(sk.book || fallbackBook || '');
    if (!b) return;
    if (!out[b]) out[b] = Object.create(null);
    out[b][sk.uid] = 1;
  };

  const all = skinCycleRosterPresentAll();
  for (let i = 0; i < all.length; i += 1) {
    const u = all[i];
    const pick = clean((S.picks && S.picks[u.name]) || '');
    if (enabled) {
      const skins = skinCycleResolveEntries(u);
      if (skins.length) {
        const rec = S.units[u.name];
        if (rec && rec.met) {
          if (rec.idx > 0 && rec.idx <= skins.length) {
            addUid(skins[rec.idx - 1], u.book);
          } else if (rec.idx === 0 && pick && !skinCycleFindSkinIdx(skins, pick)) {
            addUid(skinCycleFindSkin(u, pick), u.book);
          }
        } else if (pick) {
          const hitIdx = skinCycleFindSkinIdx(skins, pick);
          addUid(hitIdx > 0 ? skins[hitIdx - 1] : skinCycleFindSkin(u, pick), u.book);
        }
        continue;
      }
    }
    if (pick) {
      addUid(skinCycleFindSkin(u, pick), u.book);
    }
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

/** 回合推进与注入拼装（同一目标楼层重生成/Swipe 幂等不跳号；兼顾自动换装与手动指定出场服装） */
function skinCycleAdvanceForTurn() {
  const interval = skinCycleInterval();
  const S = readSkinCycle();
  const allPresent = skinCycleRosterPresentAll();
  const lines = [];
  const items = [];
  const handled = Object.create(null);
  let dirty = false;

  const pushPickedLine = function (u, pickName) {
    const sk = skinCycleFindSkin(u, pickName);
    const label = (sk && sk.name) ? sk.name : pickName;
    const lg = clean(sk && sk.legend || '');
    lines.push(
      '- ' + u.name + '：身着指定服装「' + label + '」｜'
      + (lg ? ('必出图例：[图例：' + lg + ']') : '设定中无图例链接，本回合无需输出图例')
    );
    items.push({ name: u.name, skin: label, idx: -1, stay: 1, interval: interval, switched: false, total: (u.skins && u.skins.length) || 0, legend: lg });
  };

  if (interval > 0) {
    const tip = typeof cpChatTip === 'function' ? cpChatTip() : -1;
    const targetFloor = tip >= 0 ? (tip + 1) : 1;

    for (let i = 0; i < allPresent.length; i += 1) {
      const u = allPresent[i];
      const skins = skinCycleResolveEntries(u);
      if (!skins.length) continue;
      handled[u.name] = 1;

      const cycleLen = skins.length + 1; // 0 = 默认立绘，1..N = 代表换装索引顺序
      const pick = clean((S.picks && S.picks[u.name]) || '');
      let rec = S.units[u.name];

      if (!rec || !rec.met) {
        if (pick) {
          const pickIdx = skinCycleFindSkinIdx(skins, pick);
          if (pickIdx > 0) {
            rec = { met: true, idx: pickIdx, stay: 1, firstFloor: targetFloor, lastFloor: targetFloor, bag: [pickIdx], picked: false };
            S.units[u.name] = rec;
            dirty = true;
            const sk0 = skins[pickIdx - 1];
            const lg0 = clean(sk0 && sk0.legend || '');
            lines.push(
              '- ' + u.name + '：初次登场身着指定服装「' + sk0.name + '」（第 ' + pickIdx + '/' + skins.length + ' 套）｜'
              + (lg0 ? ('必出图例：[图例：' + lg0 + ']') : '设定中无图例链接，本回合无需输出图例')
            );
            items.push({ name: u.name, skin: sk0.name, idx: pickIdx, stay: 1, interval: interval, switched: true, total: skins.length, legend: lg0 });
          } else {
            rec = { met: true, idx: 0, stay: 1, firstFloor: targetFloor, lastFloor: targetFloor, bag: [], picked: false };
            S.units[u.name] = rec;
            dirty = true;
            pushPickedLine(u, pick);
          }
          continue;
        }
        // 初见回合未指定皮肤：登记初见并计作默认立绘第 1 回合，本回合不注入换装指令
        rec = { met: true, idx: 0, stay: 1, firstFloor: targetFloor, lastFloor: targetFloor, bag: [], picked: false };
        S.units[u.name] = rec;
        dirty = true;
        continue;
      }

      if (rec.idx >= cycleLen) {
        rec.idx = rec.idx % cycleLen;
        dirty = true;
      }

      if (rec.firstFloor === targetFloor && !rec.picked) {
        // 初见回合内重新生成/Swipe：若初见穿指定皮肤则幂等重发，若穿默认立绘则保持不注入
        if (rec.idx > 0 && rec.idx <= skins.length) {
          const skF = skins[rec.idx - 1];
          const lgF = clean(skF && skF.legend || '');
          lines.push(
            '- ' + u.name + '：初次登场身着指定服装「' + skF.name + '」（第 ' + rec.idx + '/' + skins.length + ' 套）｜'
            + (lgF ? ('必出图例：[图例：' + lgF + ']') : '设定中无图例链接，本回合无需输出图例')
          );
          items.push({ name: u.name, skin: skF.name, idx: rec.idx, stay: 1, interval: interval, switched: true, total: skins.length, legend: lgF });
        } else if (rec.idx === 0 && pick && !skinCycleFindSkinIdx(skins, pick)) {
          pushPickedLine(u, pick);
        }
        continue;
      }

      let switched = false;
      const curStay = Math.max(1, Math.floor(Number(rec.stay) || 1));
      if (rec.picked) {
        rec.picked = false;
        rec.stay = 1;
        rec.lastFloor = targetFloor;
        switched = true;
        dirty = true;
      } else if (targetFloor > rec.lastFloor) {
        const nextStay = curStay + 1;
        if (nextStay > interval) {
          rec.idx = skinCycleRandomEnabled()
            ? pickNextRandomSkinIdx(rec, skins.length)
            : ((rec.idx + 1) % cycleLen);
          rec.stay = 1;
          switched = true;
          if (S.picks && S.picks[u.name]) delete S.picks[u.name];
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
      const curPick = clean((S.picks && S.picks[u.name]) || '');
      if (rec.idx === 0) {
        if (curPick && !skinCycleFindSkinIdx(skins, curPick)) {
          pushPickedLine(u, curPick);
        } else {
          const lg = clean(u.baseLegend || '');
          const act = switched
            ? '换回「默认立绘（默认服饰）」'
            : ('当前仍身着「默认立绘（默认服饰）」（第 ' + stayNow + '/' + interval + ' 回合）');
          lines.push(
            '- ' + u.name + '：' + act + '｜'
            + (lg ? ('必出图例：[图例：' + lg + ']') : '设定中无图例链接，本回合无需输出图例')
          );
          items.push({ name: u.name, skin: '默认立绘', idx: 0, stay: stayNow, interval: interval, switched: switched, total: skins.length, legend: lg });
        }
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
  }

  // 未开启自动换装，或无「代表换装索引」但手动指定了出场服装的随行角色
  for (let i = 0; i < allPresent.length; i += 1) {
    const u = allPresent[i];
    if (handled[u.name]) continue;
    const pick = clean((S.picks && S.picks[u.name]) || '');
    if (!pick) continue;
    pushPickedLine(u, pick);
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
  const enabled = skinCycleEnabled();
  const hasPicks = skinCycleHasPicks();
  if (!enabled && !hasPicks) {
    withdrawSkinCyclePrompt();
    return { ok: true, enabled: false, count: 0 };
  }
  const res = skinCycleAdvanceForTurn();
  injectSkinCyclePrompt(res.text);
  skinCycleSyncWbSoon({ immediate: true });
  return { ok: true, enabled: enabled, count: res.items.length };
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
  if (!next && !skinCycleHasPicks()) {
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
  const prev = readSkinCycle();
  writeSkinCycle({ ver: 1, units: {}, picks: prev.picks || {} });
  if (!skinCycleHasPicks()) withdrawSkinCyclePrompt();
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
    const pick = clean((S.picks && S.picks[it.unit.name]) || '');
    const met = !!(rec && rec.met);
    const idx = met ? Math.min(rec.idx, it.skins.length) : 0;
    const stay = met ? Math.max(1, Math.floor(Number(rec.stay) || 1)) : 0;
    const curName = !met
      ? (pick ? ('初见：' + pick) : '待初见')
      : (idx === 0 ? (pick && !skinCycleFindSkinIdx(it.skins, pick) ? pick : '默认立绘') : it.skins[idx - 1].name);
    let remainTurns = 0;
    let nextFloors = [];
    if (enabled && interval > 0) {
      remainTurns = met ? (rec.picked ? interval : Math.max(1, interval - stay + 1)) : (interval + 1);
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
