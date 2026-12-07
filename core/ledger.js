/* ====================== 账本与设置 ====================== */
/* roster 记 { 单位名: 数量 }；drawn 单独记这些数量里有几个是靠抽奖来的。
   两者分开是因为抽奖实付 500/个、按设定价 2980 的货，退款时必须按实付退，
   否则 500 抽一下再退货就是无限刷钱。 */
function readLedger() {
  try {
    // 过一层读时迁移：现在所有存储都是 ver 1（裸写），这层是恒等变换；
    // 字段真要改形状时，只在这个入口后面加迁移，业务代码不用动。
    const raw = unwrapStore(VAR_LEDGER, getVar('chat', VAR_LEDGER)).data;
    if (raw && typeof raw === 'object') {
      return {
        money: Number(raw.money) || 0,
        spent: Number(raw.spent) || 0,
        roster: raw.roster && typeof raw.roster === 'object' ? raw.roster : {},
        drawn: raw.drawn && typeof raw.drawn === 'object' ? raw.drawn : {},
        loans: Array.isArray(raw.loans) ? raw.loans.filter(x => isFinite(Number(x))) : [],
      };
    }
  } catch(e){ swallow('invariant', '读写聊天变量', e); }
  return { money: DEFAULT_MONEY, spent: 0, roster: {}, drawn: {}, loans: [] };
}

/** 某个单位里「抽奖来的」数量（不会超过持有量） */
function drawnOf(L, name) {
  const n = Number(L.drawn && L.drawn[name]) || 0;
  return clamp(n, 0, Number(L.roster[name]) || 0);
}

/** 记一笔抽奖库存；数量归零时一起清掉，别留脏键 */
function bumpDrawn(L, name, delta) {
  if (!L.drawn) L.drawn = {};
  const next = (Number(L.drawn[name]) || 0) + delta;
  if (next > 0) L.drawn[name] = next;
  else delete L.drawn[name];
}

/**
 * 写一个变量（与 core/util.js 的变量包缓存与 batchVars 联动）。
 *
 * 这里必须用 replaceVariables —— insertOrAssignVariables 是「读出来 → lodash 深合并 → 写回去」，
 * 深合并意味着写成 `{}` 或删掉某个键都不会真的删掉旧值：购物车清空后仍然有点击无反应、编制清空后
 * 还残留旧条目，都是这个原因。replaceVariables 是整表替换，删掉的东西才会真的消失。
 */
function setVar(type, key, value) {
  try {
    const bag = _readVarBag(type);
    // 写之前按该存储当前版本套形状：ver 1 原样裸写（与 v3.4.2 逐字节一致），
    // 以后某条存储提到 ver 2 时，这里自动打上 { schemaVersion, data } 信封。
    bag[key] = wrapStore(key, value);
    _VAR_BAG_AT[type] = Date.now();
    if (_VAR_BATCH_DEPTH[type] > 0) {
      _VAR_BATCH_DIRTY[type] = true;
      return true;
    }
    if (typeof replaceVariables === 'function') {
      replaceVariables(bag, { type });
      return true;
    }
  } catch(e){
    invalidateVarCache(type);
    swallow('invariant', '读写聊天变量', e);
  }
  try {
    invalidateVarCache(type);
    insertOrAssignVariables({ [key]: wrapStore(key, value) }, { type });
    return false;
  } catch(e){ swallow('invariant', '读写聊天变量', e); }
  return false;
}

function writeLedger(L) {
  setVar('chat', VAR_LEDGER, L);
}
