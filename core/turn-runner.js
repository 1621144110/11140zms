const TURN_CLAIM_ID = Math.random().toString(36).slice(2) + '.' + (Date.now() % 1000000);
const TURN_CLAIM_TTL = 300000;
let stockFailAt = 0;

function turnClaimRead() {
  const c = getVar('chat', 'zb_turn_claim');
  return c && typeof c === 'object' ? c : null;
}

function turnClaimWrite(key) {
  try {
    insertOrAssignVariables({ zb_turn_claim: { key: key, by: TURN_CLAIM_ID, ts: Date.now() } }, { type: 'chat' });
    if (typeof invalidateVarCache === 'function') invalidateVarCache('chat');
  } catch(e){ swallow('invariant', '读写聊天变量', e); }
}

function turnClaimClear(key) {
  const c = turnClaimRead();
  if (!c || c.key !== key || c.by !== TURN_CLAIM_ID) return;
  try {
    insertOrAssignVariables({ zb_turn_claim: { key: '', by: '', ts: 0 } }, { type: 'chat' });
    if (typeof invalidateVarCache === 'function') invalidateVarCache('chat');
  } catch(e){ swallow('invariant', '读写聊天变量', e); }
}

/* 只拦「同一把钥匙被另一个页面认领、且还没过期」；别的认领一律不拦。 */
function turnClaimLost(key) {
  const c = turnClaimRead();
  if (!c || c.key !== key || !c.by || c.by === TURN_CLAIM_ID) return false;
  return Date.now() - (Number(c.ts) || 0) < TURN_CLAIM_TTL;
}

/* 楼层锁：一个楼层只结一次，不管哪个事件来的、正文有没有变。
   上面那把「钥匙」是正文指纹，正文一变（滑动、重生成、别的脚本改写楼层）钥匙就变了，
   同一楼于是被当成新的再结一遍——用户看到的「一回合两次」就是这么来的。
   所以再加一道按楼层号的锁：只有明确的重结事件（swipe / regenerate / continue）
   才允许同一楼再结一次，其余事件一律当迟到事件丢掉。锁写在 chat 变量里，
   刷新页面、开第二个页面也认同一把锁。 */
const TURN_FLOOR_TTL = 1800000;
const TURN_RE_EVENTS = { swipe: 1, regenerate: 1, continue: 1 };

function turnFloorRead() {
  const f = getVar('chat', 'zb_floor_lock');
  return f && typeof f === 'object' ? f : null;
}

function turnFloorLocked(id) {
  if (id == null || id === '') return false;
  const f = turnFloorRead();
  if (!f || String(f.id) !== String(id)) return false;
  return Date.now() - (Number(f.ts) || 0) < TURN_FLOOR_TTL;
}

function turnFloorLock(id) {
  if (id == null || id === '') return;
  try {
    insertOrAssignVariables({ zb_floor_lock: { id: String(id), ts: Date.now(), by: TURN_CLAIM_ID } }, { type: 'chat' });
    if (typeof invalidateVarCache === 'function') invalidateVarCache('chat');
  } catch(e){ swallow('invariant', '读写聊天变量', e); }
}

function turnFloorUnlock(id) {
  if (!turnFloorLocked(id)) return;
  try {
    insertOrAssignVariables({ zb_floor_lock: { id: '', ts: 0, by: '' } }, { type: 'chat' });
    if (typeof invalidateVarCache === 'function') invalidateVarCache('chat');
  } catch(e){ swallow('invariant', '读写聊天变量', e); }
}

function turnOnMessage(messageId, type) {
  const t = type == null ? '' : String(type);
  if (t === 'command') return;                 // 斜杠命令不是剧情，不结
  if (t === 'quiet') return;                   // 副模型自己那次静默生成不是剧情，不结

  let cfg;
  try { cfg = aiCfg(); } catch (e) { return; }
  // 行情由本地引擎每 10 秒推进，不再挂在这个事件上；这里只结账本与集团。
  const wantGroup = (function () {
    try { return readGroup().on && groupBuildings().length > 0; } catch (e) { return false; }
  })();

  const last = stockLastAi();                  // 只认最后一条 AI 回复
  if (!cfg.enabled && !wantGroup) {
    if (last.text && last.id != null && typeof cpCapture === 'function') {
      try {
        cpCapture({ floor: last.id, kind: 'turn', preview: last.text.slice(0, 48) });
        emitPanelRefresh();
      } catch (e) { swallow('noisy', '记录回合快照', e); }
    }
    return;
  }

  if (!last.text) return;
  const key = stockAiKey(last);
  if (stockAutoSeen[key]) return;              // 这条回复已经结过
  if (turnPendingKey === key) return;          // 正在结的就是这一条

  const floorId = last.id == null ? '' : String(last.id);
  const reEvent = !!TURN_RE_EVENTS[t];
  if (!reEvent && turnFloorLocked(floorId)) {
    // 这一楼已经结过：正文变了也不重结（正文指纹会把改写后的楼层当成新的一楼）
    console.log('[招募书助手] 跳过 #' + floorId + ' 的 ' + (t || 'assistant') + ' 事件：这一楼已结过');
    return;
  }

  // 回复里自带 <集团> 块：停产/减产/随剧情产量直接采信
  const gblock = parseGroupBlock(last.text);

  if (turnBusy) { turnQueued = key; return; }
  turnBusy = true;
  turnPendingKey = key;
  stockAutoMark(key);                          // 先记账再发请求：迟到的同类事件从这里起就进不来
  turnClaimWrite(key);                         // 跨页面认领，写早一点，抢在别的页面之前
  turnFloorLock(floorId);                      // 按楼层号上锁：正文再变，这一楼也不重结
  console.log('[招募书助手] 结算 #' + floorId + ' 事件 ' + (t || 'assistant') + ' 钥匙 ' + key);

  const finish = function (ok) {
    turnBusy = false;
    turnPendingKey = '';
    /* ok = 这一条已经结了（成功，或模型明确给了失败结论，都算结过）；
       只有「请求根本没发出去」才退回认领，让下一个事件还能重试。 */
    if (!ok) { stockAutoUnmark(key); turnFloorUnlock(floorId); }
    turnClaimClear(key);
    const q = turnQueued;
    turnQueued = null;
    if (q && q !== key) setTimeout(function () { turnOnMessage(null, 'queued'); }, 200);
  };

  // 让主生成彻底收尾（酒馆还在刷 UI）再发请求
  setTimeout(function () {
    // 跨页面：钥匙被另一个装了同一脚本的页面抢走就让路，别两边各发一次
    if (turnClaimLost(key)) { finish(true); return; }
    // 副模型没开：只把集团里「原文写死了产量」那几栋结掉，别的都等模型
    if (!cfg.enabled) {
      /* 副模型没开：只做不依赖它的那部分——回复自带的 <集团> 块，
         以及集团里写死产量的建筑。没有可确定性结算的东西就安静收工。 */
      let rg = null;
      if (gblock) { try { rg = groupTurn({ plan: gblock }); } catch (e) { rg = null; } }
      else if (wantGroup) { try { rg = groupTurn({ plan: { halt: [], mult: {}, produce: [] } }); } catch (e) { rg = null; } }
      if (rg) reportTurn({ ok: true, group: rg, blockOnly: true });
      else console.log('[招募书助手] 未启用每轮结算：这条回复没有自带集团块，跳过');
      try {
        if (typeof cpCapture === 'function' && last.id != null) {
          cpCapture({ floor: last.id, kind: 'turn', preview: last.text.slice(0, 48) });
        }
      } catch (e) { swallow('noisy', '记录回合快照', e); }
      finish(true);
      return;
    }
    let rg0 = null;
    if (gblock) { try { rg0 = groupTurn({ plan: gblock }); } catch (e) { rg0 = null; } }
    const work = turnSettle({ messageId: last.id, rawText: last.text, ev: t || 'assistant' }).then(function (r) {
      let rg = rg0;
      // 账本请求里已带 C 段时用它；没有 <集团> 块但集团里有随剧情的建筑，仍要入库
      if (!rg && r && r.group) rg = r.group;
      if (!rg && groupBuildings().some(function (b) { return b.def && b.def.scale; })) {
        try { rg = groupTurn({ plan: { halt: [], mult: {}, produce: [] } }); } catch (e) { rg = null; }
      }
      return {
        ok: !!(r && r.ok),
        msg: (r && r.msg) || '',
        ledger: (r && r.ledger) || null,
        group: rg,
        problems: (r && r.problems) || [],
        blockOnly: !!(gblock && r && !r.ok),
      };
    });

    work.then(function (r) {
      try {
        if (typeof cpCapture === 'function' && last.id != null) {
          cpCapture({ floor: last.id, kind: 'turn', preview: last.text.slice(0, 48) });
        }
      } catch (e) { swallow('noisy', '记录回合快照', e); }
      try {
        reportTurn(r);
      } catch (e) {
        console.warn('[招募书助手] 回合结算提示异常', e);
      } finally {
        finish(true);                            // 结论已出（成功或失败结论都算结过），确保永不死锁 turnBusy
      }
    }, function (e) {
      try {
        reportTurn({ ok: false, msg: String(e && e.message ? e.message : e) });
      } catch (e2) {
        console.warn('[招募书助手] 回合结算失败提示异常', e2);
      } finally {
        finish(false);
      }
    });
  }, 600);
}

/* 一条提示说清这一回合结了什么，不再一条一条往外弹。 */
function reportTurn(r) {
  if (!r) return;
  if (r.ok === false) {
    /* 失败原因常常在子结果里：合并结算那一路把账本/行情/集团各自的对象带回来，
       顶层 msg 经常是空的——以前直接印成「未知原因」，等于什么都没说。 */
    const why = String((r.msg
      || (r.ledger && r.ledger.msg)
      || (r.group && r.group.msg)
      || '')).trim();
    if (!why) {
      console.warn('[招募书助手] 这一回合没结算，但结果里没有原因', r);
      return;
    }
    const now = Date.now();
    if (now - stockFailAt > 30000) {
      stockFailAt = now;
      try { toastr.warning('这一回合没结算：' + why); } catch(e){ swallow('user', '提示用户', e); }
    }
    try { emitPanelRefresh(); } catch(e){ swallow('noisy', '刷新界面', e); }
    return;
  }
  const bits = [];
  const L = r.ledger;
  if (L && L.pending) bits.push('账本待确认（「模型同步」页）');
  else if (L && L.applied) bits.push('账本 ' + (L.diff && L.diff.reason ? L.diff.reason : ('资金 ' + fmtMoney(L.diff.moneyAfter))));
  else if (L && L.changed === false && L.entry) bits.push('账本无变动');
  const S = r.stock;
  if (S && S.ok && S.round != null) bits.push('行情第 ' + S.round + ' 轮');
  const G = r.group;
  if (G && G.ok && !G.idle && G.round != null) {
    const n = (G.added || []).length;
    const extra = [];
    if (G.cash > 0) extra.push('货币 ' + fmtMoney(G.cash));
    if (n) extra.push(n + ' 种物资');
    bits.push('集团第 ' + G.round + ' 回合' + (extra.length ? '（' + extra.join('·') + '）' : ''));
  }
  if (!bits.length) {
    if (r.msg) try { toastr.info(r.msg); } catch(e){ swallow('user', '提示用户', e); }
  } else {
    try { toastr.success(bits.join('｜')); } catch(e){ swallow('user', '提示用户', e); }
  }
  try { emitPanelRefresh(); } catch(e){ swallow('noisy', '刷新界面', e); }
}

function emitPanelRefresh() {
  try { if (typeof syncFloatOnRefresh === 'function') syncFloatOnRefresh(); } catch(e){ swallow('noisy', '同步悬浮窗', e); }
  try { if (typeof eventEmit === 'function') eventEmit('zb:refresh'); } catch(e){ swallow('noisy', '刷新界面', e); }
}

/* 每轮 AI 回复后：账本与行情合并成一次副模型请求，一次结算 */
// 挂上了哪些事件——查「自动更新没反应」时先看这里，比猜快得多
const wiredEvents = [];
try {
  const EV_MR = (tavern_events && tavern_events.MESSAGE_RECEIVED) || 'message_received';
  const EV_GE = (tavern_events && tavern_events.GENERATION_ENDED) || 'generation_ended';
  eventOn(EV_MR, (messageId, type) => {
    try { turnOnMessage(messageId, type); } catch (e) { console.warn('[招募书助手] 每回合结算异常', e); }
  });
  wiredEvents.push(String(EV_MR));
  // 再挂一道生成结束：有些触发路径（/trigger、重新生成、滑动）不走 MESSAGE_RECEIVED，
  // 而 GENERATION_ENDED 一定会来；两处都进，靠 stockAiKey 那把钥匙去重。
  eventOn(EV_GE, () => {
    try { turnOnMessage(null, 'assistant'); } catch(e){ swallow('noisy', '脚本按钮与事件', e); }
  });
  wiredEvents.push(String(EV_GE));
  const EV_SW = (tavern_events && tavern_events.MESSAGE_SWIPED) || 'message_swiped';
  eventOn(EV_SW, (messageId) => {
    try { turnOnMessage(messageId, 'swipe'); } catch(e){ swallow('noisy', '滑动重结事件', e); }
  });
  wiredEvents.push(String(EV_SW));
  const EV_MD = (tavern_events && tavern_events.MESSAGE_DELETED) || 'message_deleted';
  eventOn(EV_MD, () => {
    try { if (typeof cpScheduleDeleteCheck === 'function') cpScheduleDeleteCheck(); } catch (e) { swallow('noisy', '删楼快照回溯', e); }
  });
  wiredEvents.push(String(EV_MD));
} catch (e) {
  // 这里以前是静默吞掉的：事件没挂上，自动结算和自动行情就永远不会触发，而且没人知道
  console.warn('[招募书助手] 事件注册失败，自动结算与自动行情都不会触发：', e);
}
