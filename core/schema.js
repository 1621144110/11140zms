/* ====================== 存储 schema 与迁移 ======================
   聊天变量是本脚本唯一的持久层：账本、购物车、军团、股市、集团、改造终端……
   一共有十几种键，每一处都各自做默认值和容错。字段一改，旧聊天里的数据就
   变成了兼容风险——而且这种风险不会立刻暴露，要等到某个玩家点开某一页才炸。

   这里做两件事：
     1) 登记每个存储「现在是什么版本」，集中放在一张表里，不再散落各处；
     2) 提供统一的读时迁移入口 unwrapStore()。

   关于信封：理想形态是 { schemaVersion: n, data: {...} }，但**本版不改变任何
   存储的实际形状**。STORE_SCHEMA 里所有条目都还是 ver 1，而 ver 1 按约定就是
   「裸写」——不加信封，写下去的样子与 v3.4.2 逐字节一致。于是：
     · 现在升级脚本，不会因为格式变化让旧聊天读不出来；
     · 下个版本真要改字段时，把某条目的 ver 提到 2、在 STORE_MIGRATIONS 里
       登记一行 1→2，读的时候自动迁移，写的时候自动套信封，不必再改业务代码；
     · 降级回旧版也安全：ver 1 的存储从来没套过信封。

   迁移的三条硬要求（写在这里，改的人一眼能看到）：
     · 幂等：同一个输入跑两遍，结果一样；
     · 不丢弃未知字段：别人/旧版写进去的键，原样带着走；
     · 失败时保留原始值：迁移抛错就把原文返回，宁可这版功能降级，也不许
       把玩家的存档洗成默认值。 */

/* 每个存储一项。ver 就是「写到磁盘上时采用第几版形状」。
   别人往这条里加版本之前，先在 STORE_MIGRATIONS 里补一条对应的迁移函数。 */
const STORE_SCHEMA = {
  zb_ledger: { ver: 1, note: '资金 / 支出 / 编制 / 抽奖份额 / 贷款次数' },
  zb_settings: { ver: 1, note: '全局设置：注入开关、世界书、主题风格、AI、分类、文案模板' },
  zb_cart: { ver: 1, note: '购物车：{ 单位名: 数量 }' },
  zb_cart_free: { ver: 1, note: '从集团仓库提取的物资：{ 物资名: 数量 }' },
  zb_cart_unit: { ver: 1, note: '自定义单位购物车：{ 单位名: 数量 }' },
  zb_cart_done: { ver: 1, note: '本回合已结算的购物车，并入摘要后即清' },
  zb_cart_paid: { ver: 1, note: '购物车成交凭据：副模型据此不再重复扣款、重复入编' },
  zb_legions: { ver: 1, note: '军团编组' },
  zb_group: { ver: 1, note: '集团：仓库 / 回合 / 流水 / 产线 / 出售渠道' },
  zb_stock: { ver: 1, note: '股市持仓与行情' },
  zb_battle: { ver: 1, note: '虚拟对战平台状态' },
  zb_ai_log: { ver: 1, note: '副模型调用记录' },
  zb_gaia: { ver: 1, note: '星球改造进度（自带独立版本号 GAIA_VER=3，兼容继承 v2）' },
  zb_aug: { ver: 1, note: '义体改造' },
  zb_gun: { ver: 1, note: '专属枪械' },
  zb_pillar: { ver: 1, note: '龙阳天柱' },
  zb_units: { ver: 1, note: '自定义单位（自带独立版本号 UNIT_VER=2，兼容继承 v1）' },
  zb_units_saved: { ver: 1, note: '自定义单位模板（脚本变量，自带 UNIT_VER=2）' },
  zb_fx: { ver: 1, note: '股市 FX 终端' },
  zb_presence: { ver: 1, note: '场景预设与在场态分层（随行在场 / 战区驻防 / 亚空间待命）' },
  zb_checkpoints: { ver: 1, note: '楼层快照与删楼/分支回溯存档' },
};

/* 迁移登记表：{ 存储名: { 起始版本: (原始值) => 新值 } }。
   本版一条都没有——所有存储都是 ver 1，没有旧版本需要迁移。
   加版本时的写法：
     zb_ledger: { 1: (raw) => Object.assign({}, raw, { 新字段: 默认值 }) } */
const STORE_MIGRATIONS = {};

/** 某个存储当前的版本号；没登记的按 1 算（新加的存储先用裸写跑起来） */
function storeVer(name) {
  const s = STORE_SCHEMA[name];
  return s && isFinite(Number(s.ver)) ? Number(s.ver) : 1;
}

/**
 * 把一条存储拆成 { data, ver }。
 *
 * 认两种形态：
 *   · 裸写（ver 1）：整块就是数据本身
 *   · 信封（ver >= 2）：{ schemaVersion: n, data: {...} }
 * 认不出来的（null / 数组 / 非对象）一律当空，交给调用方的默认值兜底。
 */
function unwrapStore(name, raw) {
  const cur = storeVer(name);
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { data: null, ver: cur, from: 0, migrated: false };
  }
  // 信封判定要严：光有 data 字段不算，得同时有可用的 schemaVersion，
  // 否则业务数据里正好有个叫 schemaVersion 的键就会被误认。
  const envelope = (typeof raw.schemaVersion === 'number' && raw.data && typeof raw.data === 'object')
    ? { ver: raw.schemaVersion, data: raw.data }
    : null;

  let data = envelope ? envelope.data : raw;
  const from = envelope ? envelope.ver : 1;
  let migrated = false;

  const chain = STORE_MIGRATIONS[name] || {};
  let v = from;
  while (v < cur) {
    const step = chain[v];
    if (typeof step !== 'function') break;   // 没有这一步就停在原地，别硬来
    try {
      // 每次都传一份浅拷贝：迁移函数直接改入参也不会污染调用方手里的原值
      data = step(Object.assign({}, data));
      migrated = true;
    } catch (e) {
      // 迁移失败保留原始值——宁可这版功能降级，也不许把存档洗成默认值
      return { data: envelope ? envelope.data : raw, ver: from, from: from, migrated: false, error: String(e && e.message ? e.message : e) };
    }
    v++;
  }
  return { data: data, ver: from, from: from, migrated: migrated };
}

/** 把数据按当前版本打成要写下去的形状。ver 1 = 原样裸写，与旧版一致。 */
function wrapStore(name, data) {
  const cur = storeVer(name);
  if (cur <= 1) return data;
  return { schemaVersion: cur, data: data };
}

/** 读一份存储并保证拿到对象（拿不到就给空对象，调用方再填默认值） */
function readStore(name, type) {
  try {
    const bag = getVariables({ type: type || 'chat' });
    const got = unwrapStore(name, bag ? bag[name] : null);
    return got.data && typeof got.data === 'object' ? got.data : {};
  } catch (e) { return {}; }
}
