/* ====================== 市场模式 ======================
   一本书一套行情。行情不再由模型给「这一轮涨多少」，而是本地引擎每 10 秒推进一根
   OHLC K 线：12 支股票、6 个阵营、4 个全局宏观因子，全部在这一个文件里算。
   模式只改赔率与手感——波动倍率、插针倍率、假新闻概率、色孽崩盘线、手续费与强平线。
   行情本身（价格、股数、持仓）完全不动，换模式不用重置存档，历史曲线也不会断。 */
const STOCK_MODE_DEFAULT = 'normal';

const DIFFICULTY = {
  heaven: {
    key: 'heaven', name: '天堂', tag: '宽松',
    blurb: '秩序阵营占优 · 新闻全真 · 强平线最宽容',
    volMultiplier: 0.70, wickMultiplier: 0.65, globalDriftBias: 0.0006,
    eventSpawnChance: 0.10, fakeNewsChance: 0, tzeentchCounterPower: 0,
    slaaneshCrashThreshold: 95, chaosDriftPerTick: -0.4,
    feeRate: 0.00008, liquidationRatio: 0.95,
    limit: 15, divRate: 0.012, marginCall: 1.05,
  },
  normal: {
    key: 'normal', name: '普通', tag: '均衡',
    blurb: '涨跌互现 · 奸奇偶尔放假消息 · 标准强平线',
    volMultiplier: 1.00, wickMultiplier: 1.00, globalDriftBias: 0,
    eventSpawnChance: 0.14, fakeNewsChance: 0.15, tzeentchCounterPower: 0.0025,
    slaaneshCrashThreshold: 85, chaosDriftPerTick: 0.1,
    feeRate: 0.00012, liquidationRatio: 0.90,
    limit: 15, divRate: 0.008, marginCall: 1.10,
  },
  hell: {
    key: 'hell', name: '地狱', tag: '严酷',
    blurb: '混沌腐化 · 假新闻横行 · 贪婪稍高即闪崩',
    volMultiplier: 1.45, wickMultiplier: 1.65, globalDriftBias: -0.0005,
    eventSpawnChance: 0.22, fakeNewsChance: 0.35, tzeentchCounterPower: 0.0065,
    slaaneshCrashThreshold: 75, chaosDriftPerTick: 0.6,
    feeRate: 0.00025, liquidationRatio: 0.82,
    limit: 15, divRate: 0.005, marginCall: 1.18,
  },
};

const STOCK_MODES = DIFFICULTY;

function stockModeKey(v) {
  const k = String(v || '');
  return STOCK_MODES[k] ? k : STOCK_MODE_DEFAULT;
}

function stockModeDef(mode) {
  return STOCK_MODES[stockModeKey(mode)];
}

/** 某模式下要用的旋钮 + 展示用的名字。所有取数都走这里，别到处 map。 */
function stockConf(mode) {
  const M = stockModeDef(mode);
  return {
    key: M.key, name: M.name, tag: M.tag, blurb: M.blurb,
    limit: M.limit, divRate: M.divRate, marginCall: M.marginCall,
    volMultiplier: M.volMultiplier, wickMultiplier: M.wickMultiplier,
    globalDriftBias: M.globalDriftBias, eventSpawnChance: M.eventSpawnChance,
    fakeNewsChance: M.fakeNewsChance, tzeentchCounterPower: M.tzeentchCounterPower,
    slaaneshCrashThreshold: M.slaaneshCrashThreshold, chaosDriftPerTick: M.chaosDriftPerTick,
    feeRate: M.feeRate, liquidationRatio: M.liquidationRatio,
    def: M,
  };
}

/* ====================== 阵营、股票与行为 ====================== */
const STOCK_FACTIONS = {
  khorne: { name: '恐虐', bias: '极端单边、暴力厮杀、拒绝花哨。厌恶魔法，魔法之风越盛它越难受。' },
  tzeentch: { name: '奸奇', bias: '诡谲莫测、假突破、玩弄人心。魔法之风是它的燃料，也最擅长制造假消息。' },
  nurgle: { name: '纳垢', bias: '粘稠滞涨、腐朽循环、打不死的小强。大盘越烂，慈父越稳。' },
  slaanesh: { name: '色孽', bias: '贪婪泡沫、极致诱惑、乐极生悲。贪婪越高，泡沫吹得越快，崩得越狠。' },
  empire: { name: '帝国', bias: '钢铁火药、稳健蓝筹、内忧外患。战火是军工的订单，也是国债的毒药。' },
  cathay: { name: '震旦', bias: '阴阳调和、秩序通道、宏观调控。和谐越高，慢牛越扎实。' },
};

const STOCK_BEHAVIORS = {
  momentum: '阶梯冲锋', pinbar: '天地针', trickster: '假突破收割', jump: '裂隙跃迁',
  plagueCycle: '瘟疫周期', undying: '铁底不死', bubble: '泡沫闪崩', addiction: '成瘾慢牛',
  trend: '规范趋势', bluechip: '蓝筹锚定', channel: '阴阳通道', regulated: '龙帝护盘',
};

/* 12 支股票。code 是给面板与存档用的短标识；baseVol 是单根 K 线的基础标准差。 */
const STOCK_PROFILES = {
  SKUL: {
    code: 'SKUL', name: '颅座黄铜矿业与军火联合', sector: '黄铜冶炼 · 战争军火',
    faction: 'khorne', basePrice: 120.0, baseVol: 0.013, behavior: 'momentum',
    biz: '黄铜矿脉、颅骨粉碎机与前线军械',
    bull: '战事烈度上升 / 边疆冲突 / 兵力消耗激增', bear: '停战协定 / 和平贸易繁荣 / 魔法板块大涨',
    macroSensitivity: { warfare: 0.9, magic: -0.5, greed: 0.1, harmony: -0.4 },
  },
  BLOD: {
    code: 'BLOD', name: '血神竞技场与战损清算行', sector: '死斗娱乐 · 战损清算',
    faction: 'khorne', basePrice: 65.0, baseVol: 0.016, behavior: 'pinbar',
    biz: '死斗赛季、角斗赔率与战损清算',
    bull: '角斗季开幕 / 各地叛乱频发 / 玩家爆仓（鲜血祭坛）', bear: '纳垢瘟疫导致竞技场封控停赛',
    macroSensitivity: { warfare: 0.7, magic: -0.3, greed: 0.4, harmony: -0.5 },
  },
  FATE: {
    code: 'FATE', name: '万变织命量化与预言基金', sector: '魔法金融 · 命运衍生品',
    faction: 'tzeentch', basePrice: 180.0, baseVol: 0.010, behavior: 'trickster',
    biz: '预言衍生品、命运对冲与内幕套利',
    bull: '魔法之风充沛 / 谣言与假新闻频发 / 市场剧烈分歧', bear: '恐虐反魔浪潮 / 震旦星象仪稳定魔法之风',
    macroSensitivity: { warfare: 0.1, magic: 0.85, greed: 0.3, harmony: -0.6 },
  },
  WARP: {
    code: 'WARP', name: '银塔以太能源与次元裂隙物流', sector: '奥术能源 · 裂隙传送',
    faction: 'tzeentch', basePrice: 95.0, baseVol: 0.014, behavior: 'jump',
    biz: '以太能源、裂隙传送与坐标保险',
    bull: '混沌裂隙扩张 / 银塔黑科技发布 / 双尾彗星', bear: '裂隙坍塌事故 / 魔法学院联合查封 / 自相矛盾的财报',
    macroSensitivity: { warfare: -0.1, magic: 0.95, greed: 0.2, harmony: -0.5 },
  },
  ROTT: {
    code: 'ROTT', name: '慈父花园生物医药与腐殖农业', sector: '生物制药 · 腐殖农业',
    faction: 'nurgle', basePrice: 50.0, baseVol: 0.006, behavior: 'plagueCycle',
    biz: '耐药真菌、腐殖肥与瘟疫疫苗',
    bull: '瘟疫 / 潮湿天气 / 饥荒爆发', bear: '西格玛圣水大净化 / 震旦玉石炼金特效药上市',
    macroSensitivity: { warfare: 0.2, magic: 0.1, greed: -0.4, harmony: -0.4 },
  },
  PLAG: {
    code: 'PLAG', name: '脓泡循环与永续废品再生所', sector: '灾后清理 · 腐化再生',
    faction: 'nurgle', basePrice: 40.0, baseVol: 0.0065, behavior: 'undying',
    biz: '灾后清理、腐化再生与战后收尸',
    bull: '洪水 / 废墟重建 / 城市卫生恶化 / 大战之后', bear: '火焰净化令 / 极端干旱',
    macroSensitivity: { warfare: 0.3, magic: 0.0, greed: -0.3, harmony: -0.3 },
  },
  LUST: {
    code: 'LUST', name: '极乐宫廷奢华消费与幻梦传媒', sector: '奢华消费 · 感官娱乐',
    faction: 'slaanesh', basePrice: 220.0, baseVol: 0.011, behavior: 'bubble',
    biz: '奢华消费、幻梦传媒与感官娱乐',
    bull: '贵族狂欢节 / 极乐演出季 / 消费税下调', bear: '帝国禁奢令 / 猎巫人扫黄打非 / 泡沫破裂',
    macroSensitivity: { warfare: -0.3, magic: 0.2, greed: 0.95, harmony: -0.2 },
  },
  SILK: {
    code: 'SILK', name: '欢愉丝绸与秘酿香料交易所', sector: '成瘾消费 · 精品贸易',
    faction: 'slaanesh', basePrice: 135.0, baseVol: 0.005, behavior: 'addiction',
    biz: '欢愉丝绸、秘酿香料与成瘾消费品',
    bull: '跨国商路畅通 / 上流社会流行新奇香料', bear: '海关查扣违禁品 / 高杠杆多头拥挤度超标',
    macroSensitivity: { warfare: -0.2, magic: 0.1, greed: 0.8, harmony: 0.2 },
  },
  NULN: {
    code: 'NULN', name: '努恩帝国重工与黑火药联合', sector: '军工制造 · 蒸汽机械',
    faction: 'empire', basePrice: 160.0, baseVol: 0.0075, behavior: 'trend',
    biz: '地狱风暴火箭炮、蒸汽机械与黑火药',
    bull: '帝国军费扩张 / 火箭炮量产 / 矮人原料降价 / 适度混沌威胁', bear: '兵工厂爆炸 / 选帝侯克扣军饷 / 混沌全面攻入腹地',
    macroSensitivity: { warfare: 0.55, magic: -0.1, greed: 0.1, harmony: 0.35 },
  },
  ALTD: {
    code: 'ALTD', name: '阿尔特道夫皇家信贷与选帝侯债券', sector: '皇家金融 · 帝国财政',
    faction: 'empire', basePrice: 100.0, baseVol: 0.004, behavior: 'bluechip',
    biz: '皇家信贷、选帝侯债券与帝国财政',
    bull: '选帝侯大会团结 / 西格玛信仰提升 / 税收增长 / 与震旦签署贸易协定', bear: '选帝侯内战 / 夺权丑闻 / 吸血鬼渗透 / 货币超发',
    macroSensitivity: { warfare: -0.5, magic: -0.2, greed: 0.15, harmony: 0.8 },
  },
  DRGN: {
    code: 'DRGN', name: '龙门天舟与象牙丝路航运', sector: '浮空航运 · 跨界物流',
    faction: 'cathay', basePrice: 118.0, baseVol: 0.006, behavior: 'channel',
    biz: '天舟航运、象牙丝路与跨界物流',
    bull: '象牙之路畅通 / 帝国消费旺盛 / 长垣稳固 / 新型天舟下水', bear: '食人魔劫掠 / 混沌叩关长垣 / 强风暴停航',
    macroSensitivity: { warfare: -0.45, magic: -0.1, greed: 0.25, harmony: 0.75 },
  },
  JADE: {
    code: 'JADE', name: '巍京玉石炼金与五行重工', sector: '玉石科技 · 炼金能源',
    faction: 'cathay', basePrice: 150.0, baseVol: 0.0055, behavior: 'regulated',
    biz: '玉石炼金、五行重工与龙庭能源订单',
    bull: '司天丞炼金突破 / 节庆能源订单 / 长垣修缮基建', bear: '五行失衡异象 / 天灾地震 / 玉石矿脉枯竭',
    macroSensitivity: { warfare: 0.1, magic: 0.2, greed: 0.0, harmony: 0.85 },
  },
};

const STOCK_SEED = Object.keys(STOCK_PROFILES).map(function (k) { return STOCK_PROFILES[k]; });

/* 随机新闻库。immediateShock 是触发当拍的瞬时跳空，driftPerTick 是持续期间每一拍的漂移；
   macroDelta 在触发时直接改四个宏观因子；canBeFake 的条目在普通/地狱可能被奸奇反转。 */
const NEWS_EVENTS = [
  {
    id: 'khorne_brass_crusade', title: '【战报】黄铜要塞开启血祭远征',
    desc: '北方荒原战鼓雷动，黄铜兵器与军备订单暴增，但法系市场遭猛烈抵制。',
    faction: 'khorne', durationTicks: 6,
    immediateShock: { SKUL: 0.032, BLOD: 0.025, FATE: -0.018 },
    driftPerTick: { SKUL: 0.007, BLOD: 0.004, NULN: 0.003, ALTD: -0.003 },
    macroDelta: { warfare: 18, magic: -10, harmony: -12 },
  },
  {
    id: 'khorne_arena_massacre', title: '【快讯】血神大竞技场冠军连斩百人',
    desc: '地下赔率飙升，血神清算行手续费收入创历史新高。',
    faction: 'khorne', durationTicks: 4,
    immediateShock: { BLOD: 0.038, SKUL: 0.01 },
    driftPerTick: { BLOD: 0.005 },
    macroDelta: { warfare: 8, greed: 6 },
  },
  {
    id: 'tzeentch_prophecy_leak', title: '【传闻】银塔大预言师泄露下季财报',
    desc: '市场疯狂涌入魔法衍生品，但消息来源的真实性无人能担保……',
    faction: 'tzeentch', durationTicks: 5, canBeFake: true,
    immediateShock: { FATE: 0.030, WARP: 0.024 },
    driftPerTick: { FATE: 0.006, WARP: 0.005, SKUL: -0.004 },
    macroDelta: { magic: 16, harmony: -8 },
  },
  {
    id: 'tzeentch_rift_accident', title: '【异象】次元传送门坐标偏离至海底',
    desc: '银塔三批高价值以太货柜凭空消失，次元物流板块剧烈震荡。',
    faction: 'tzeentch', durationTicks: 4, canBeFake: true,
    immediateShock: { WARP: -0.042, DRGN: 0.015 },
    driftPerTick: { WARP: -0.006, DRGN: 0.003 },
    macroDelta: { magic: 10 },
  },
  {
    id: 'nurgle_green_pox', title: '【疫情】旧世界南部爆发「慈父绿痘」',
    desc: '商贸活动受阻、竞技场停摆，但腐殖制药与废品回收迎来逆势增长。',
    faction: 'nurgle', durationTicks: 8,
    immediateShock: { ROTT: 0.020, PLAG: 0.015, BLOD: -0.022, LUST: -0.018 },
    driftPerTick: { ROTT: 0.006, PLAG: 0.004, DRGN: -0.003, SILK: -0.003 },
    macroDelta: { harmony: -10, greed: -12 },
  },
  {
    id: 'nurgle_sigmar_purge', title: '【净化】西格玛圣火大队焚毁腐化贫民窟',
    desc: '纳垢系资产遭遇政策重创，帝国信仰与秩序信心显著回升。',
    faction: 'nurgle', durationTicks: 5,
    immediateShock: { ROTT: -0.028, PLAG: -0.022, ALTD: 0.015 },
    driftPerTick: { ROTT: -0.005, ALTD: 0.003 },
    macroDelta: { harmony: 12, warfare: 5 },
  },
  {
    id: 'slaanesh_grand_gala', title: '【狂欢】极乐宫廷举办七日不夜幻梦盛典',
    desc: '全大陆贵族疯狂消费与举债买醉，奢华与香料板块情绪彻底沸腾！',
    faction: 'slaanesh', durationTicks: 5,
    immediateShock: { LUST: 0.035, SILK: 0.022 },
    driftPerTick: { LUST: 0.008, SILK: 0.005 },
    macroDelta: { greed: 22, harmony: -6 },
  },
  {
    id: 'slaanesh_witch_hunter_raid', title: '【突发】帝国猎巫人突袭查抄秘酿走私仓',
    desc: '大批成瘾香料被当街焚毁，高杠杆多头恐慌踩踏！',
    faction: 'slaanesh', durationTicks: 4,
    immediateShock: { SILK: -0.055, LUST: -0.025 },
    driftPerTick: { SILK: -0.004, ALTD: 0.002 },
    macroDelta: { greed: -15, harmony: 8 },
  },
  {
    id: 'empire_helstorm_order', title: '【军工】帝国议会追加 500 门地狱风暴火箭炮订单',
    desc: '努恩兵工厂产能全开，蒸汽与火药供应链全线飘红。',
    faction: 'empire', durationTicks: 6,
    immediateShock: { NULN: 0.026, ALTD: -0.006 },
    driftPerTick: { NULN: 0.005, SKUL: 0.002 },
    macroDelta: { warfare: 10, harmony: 6 },
  },
  {
    id: 'empire_elector_feud', title: '【政局】两位选帝侯因边境关税险些爆发内战',
    desc: '帝国国债遭抛售，避险资金流向震旦与纳垢防御板块。',
    faction: 'empire', durationTicks: 6,
    immediateShock: { ALTD: -0.024, NULN: -0.012, JADE: 0.010 },
    driftPerTick: { ALTD: -0.005, ROTT: 0.003 },
    macroDelta: { harmony: -15, warfare: 8 },
  },
  {
    id: 'empire_nuln_explosion', title: '【事故】努恩三号黑火药库发生剧烈爆炸',
    desc: '厂区停产整顿，帝国重工遭遇短期重挫，黄铜军火商趁机抢单。',
    faction: 'empire', durationTicks: 4,
    immediateShock: { NULN: -0.045, SKUL: 0.018 },
    driftPerTick: { NULN: -0.004 },
    macroDelta: { warfare: 4 },
  },
  {
    id: 'cathay_ivory_boom', title: '【贸易】象牙之路大商队平安抵达阿尔特道夫',
    desc: '帝国与震旦贸易额再创新高，天舟航运、皇家信贷与丝绸贸易三方共赢。',
    faction: 'cathay', durationTicks: 6,
    immediateShock: { DRGN: 0.025, ALTD: 0.014, SILK: 0.012 },
    driftPerTick: { DRGN: 0.004, ALTD: 0.003, JADE: 0.002 },
    macroDelta: { harmony: 16, greed: 8, warfare: -8 },
  },
  {
    id: 'cathay_bastion_siege', title: '【告急】混沌大军集结叩关震旦长垣！',
    desc: '北方防线进入最高战备，民用天舟被征调运兵，玉石能源优先供给炮台。',
    faction: 'cathay', durationTicks: 6,
    immediateShock: { DRGN: -0.028, JADE: 0.012, SKUL: 0.024 },
    driftPerTick: { DRGN: -0.004, JADE: 0.003, SKUL: 0.005, PLAG: 0.003 },
    macroDelta: { warfare: 20, harmony: -12 },
  },
  {
    id: 'cathay_dragon_intervention', title: '【调控】天龙朝廷宣布「平准基金」入市护盘',
    desc: '震旦官方强力维稳市场阴阳秩序，玉石与天舟板块获强支撑。',
    faction: 'cathay', durationTicks: 5,
    immediateShock: { JADE: 0.020, DRGN: 0.015 },
    driftPerTick: { JADE: 0.004, DRGN: 0.003, FATE: -0.003 },
    macroDelta: { harmony: 18, greed: -6 },
  },
  {
    id: 'global_twin_tailed_comet', title: '【天象】双尾彗星划破夜空！全市场剧烈分歧',
    desc: '西格玛信徒视作吉兆，魔法师视作魔风大盛，混沌则蠢蠢欲动。',
    faction: 'global', durationTicks: 5,
    immediateShock: { ALTD: 0.018, FATE: 0.022, WARP: 0.025 },
    driftPerTick: { NULN: 0.003, FATE: 0.004 },
    macroDelta: { magic: 20, harmony: 5, warfare: 10 },
  },
  {
    id: 'hell_end_times_omen', title: '【终焉】四神罕见达成短暂共谋',
    desc: '秩序阵营全线暴跌，混沌板块进入疯狂拉升与极端巨震！',
    faction: 'global', durationTicks: 7, minDifficulty: 'hell',
    immediateShock: {
      ALTD: -0.055, DRGN: -0.050, NULN: -0.035, JADE: -0.030,
      SKUL: 0.045, FATE: 0.040, ROTT: 0.035, LUST: 0.045,
    },
    driftPerTick: { ALTD: -0.006, DRGN: -0.006, SKUL: 0.006, BLOD: 0.007, WARP: 0.006 },
    macroDelta: { warfare: 30, magic: 25, harmony: -35 },
  },
];

function stockRandNormal() {
  const u1 = Math.max(1e-7, Math.random());
  const u2 = Math.random();
  return Math.sqrt(-2.0 * Math.log(u1)) * Math.cos(2.0 * Math.PI * u2);
}

function stockClamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

/** 价格统一收成两位小数、不小于 1。 */
function stockPrice(v, fallback) {
  let n = Number(v);
  if (!isFinite(n)) n = Number(fallback);
  if (!isFinite(n) || n <= 0) n = 1;
  n = Math.round(n * 100) / 100;
  return n < 1 ? 1 : n;
}

function fmtShares(n) {
  const v = Math.max(0, Math.floor(Number(n) || 0));
  if (v >= 1e8) return (v / 1e8).toFixed(2) + ' 亿';
  if (v >= 1e4) return (v / 1e4).toFixed(2) + ' 万';
  return String(v);
}

function fmtPrice(p) {
  return stockPrice(p, 0).toFixed(2);
}

function stockShares() {
  const span = STOCK_SHARD_MAX - STOCK_SHARD_MIN;
  const n = STOCK_SHARD_MIN + Math.random() * span;
  return Math.max(1e10 + 1e6, Math.round(n / 1e6) * 1e6);
}

function stockSeed(c) {
  const price = stockPrice(c.basePrice != null ? c.basePrice : c.price, 100);
  return {
    code: c.code, name: c.name, sector: c.sector || '',
    cat: c.faction || c.cat || 'empire',
    faction: c.faction || c.cat || 'empire',
    behavior: c.behavior || 'trend',
    basePrice: price, baseVol: Number(c.baseVol) > 0 ? Number(c.baseVol) : 0.0075,
    sensitivity: c.macroSensitivity || { warfare: 0, magic: 0, greed: 0, harmony: 0 },
    biz: c.biz || '', bull: c.bull || '', bear: c.bear || '',
    price: price, prev: price, ref: price, bias: 0, momentum: 0,
    cyclePhase: Math.random() * Math.PI * 2, bubbleHeat: 20,
    changePct: 0, mine: false, hold: 0, hold0: 0, cost: 0, at: 0, events: [],
    shares: stockShares(), owned: false, div: 0, hist: [], candles: [], ticks: [],
  };
}

/** 阵营显示名。自定义上市公司沿用所选阵营。 */
function stockCatName(key) {
  const c = STOCK_FACTIONS[key];
  return c ? c.name : '自有';
}

function stockBehaviorName(key) {
  return STOCK_BEHAVIORS[key] || '规范趋势';
}

function stockFactionOf(c) {
  return (c && (c.faction || c.cat)) || 'empire';
}

function stockReseed(m) {
  let proceeds = 0;
  (m.list || []).forEach(function (c) {
    proceeds += stockPrice(c.price, STOCK_IPO_PRICE) * Math.max(0, Number(c.hold) || 0);
  });
  proceeds = Math.round(proceeds * 100) / 100;
  const debt = Math.max(0, Math.round((Number(m.debt) || 0) * 100) / 100);
  const repaid = Math.round(Math.min(debt, proceeds) * 100) / 100;
  const left = Math.round((proceeds - repaid) * 100) / 100;
  if (left > 0) stockSetCash(stockCash() + left);
  m.debt = Math.round((debt - repaid) * 100) / 100;

  const keep = [];
  (m.list || []).forEach(function (c) {
    if (!c.mine) return;
    keep.push({
      code: c.code, name: c.name, sector: c.sector || '',
      cat: c.cat || 'empire', faction: c.faction || c.cat || 'empire',
      behavior: c.behavior || 'trend',
      basePrice: stockPrice(c.basePrice != null ? c.basePrice : c.price, STOCK_IPO_PRICE),
      baseVol: Number(c.baseVol) > 0 ? Number(c.baseVol) : 0.0075,
      sensitivity: c.sensitivity || { warfare: 0, magic: 0, greed: 0, harmony: 0 },
      biz: c.biz || '', bull: c.bull || '', bear: c.bear || '',
      price: stockPrice(c.price, STOCK_IPO_PRICE),
      prev: stockPrice(c.prev != null ? c.prev : c.price, STOCK_IPO_PRICE),
      ref: stockPrice(c.ref != null ? c.ref : c.price, STOCK_IPO_PRICE),
      mine: true, hold: 0, cost: 0, at: c.at || 0, events: [],
      shares: c.shares || stockShares(), owned: false, div: 0,
      momentum: 0, cyclePhase: 0, bubbleHeat: 20, changePct: 0,
      hist: Array.isArray(c.hist) ? c.hist.slice(-STOCK_HIST_MAX) : [],
      candles: Array.isArray(c.candles) ? c.candles.slice(-24) : [],
      ticks: Array.isArray(c.ticks) ? c.ticks.slice(-FX_TICK_MAX) : [],
    });
  });
  m.list = keep;
  STOCK_SEED.forEach(function (s) { m.list.push(stockSeed(s)); });
  m.tick = 0;
  m.round = 0;
  m.log = [];
  m.events = [];
  m.news = [{
    text: left > 0
      ? '交易所改组：旧上市名单退市，持仓按现价清算 ' + fmtPrice(left) + ' CR 入账'
        + (repaid > 0 ? '（先还融资 ' + fmtPrice(repaid) + ' CR）' : '')
      : '交易所改组：旧上市名单退市，新一批 ' + STOCK_SEED.length + ' 家挂牌',
    t: m.date || '',
  }];
  return m;
}
/* ====================== 排序 ====================== */
const STOCK_SORT_DEFAULT = 'custom';
const STOCK_SORTS = {
  custom: { key: 'custom', name: '自定义', hint: '按住条目上下拖动，排出自己的顺序' },
  price: { key: 'price', name: '股价', hint: '按最新股价排' },
  chg: { key: 'chg', name: '涨跌幅·10根', hint: '按最近 10 根 K 线的涨跌幅排' },
};

function stockSortKey(k) {
  return STOCK_SORTS[k] ? k : STOCK_SORT_DEFAULT;
}

function stockSortDef(k) {
  return STOCK_SORTS[stockSortKey(k)] || STOCK_SORTS[STOCK_SORT_DEFAULT];
}

function stockChg10(c, tick) {
  const h = (Array.isArray(c && c.hist) ? c.hist : []).filter(function (p) {
    return p && isFinite(Number(p.price)) && Number(p.price) > 0;
  });
  if (h.length < 2) return 0;
  const base = (Number(tick) || 0) - 10;
  let start = h[0];
  for (let i = 0; i < h.length; i++) {
    if (Number(h[i].round) <= base) start = h[i];
    else break;
  }
  const a = Number(start.price) || 0;
  const b = Number(h[h.length - 1].price) || 0;
  if (a <= 0) return 0;
  return Math.round((b / a - 1) * 10000) / 100;
}

/* ====================== 读写行情 ====================== */
function stockDefaultMacro() {
  return { warfare: 40, magic: 40, greed: 45, harmony: 60 };
}

function readMarket() {
  const m = {
    round: 0, tick: 0, at: 0, date: '', mode: STOCK_MODE_DEFAULT, list: [], log: [], news: [],
    events: [], macro: stockDefaultMacro(), lastLiq: -1, winStreak: 0,
    autoAt: 0, debt: 0, flow: 0, ops: [], favs: [], cash0: null,
    sort: { key: STOCK_SORT_DEFAULT, dir: -1 }, order: [],
    layout: STOCK_LAYOUTS[0], live: true, idxPrev: null, idxHist: [], trend: null,
    warHist: [],
  };
  let dirty = false;
  let raw = null;
  try {
    const bag = getVariables({ type: 'chat' });
    raw = bag ? bag[VAR_STOCKS] : null;
  } catch(e){ swallow('invariant', '读写聊天变量', e); }

  if (raw && typeof raw === 'object') {
    m.tick = Math.max(0, Math.floor(Number(raw.tick) || 0));
    m.round = Math.max(0, Math.floor(Number(raw.round) || m.tick));
    m.mode = stockModeKey(raw.mode);
    if (String(raw.mode == null ? '' : raw.mode) !== m.mode) dirty = true;
    if (raw.macro && typeof raw.macro === 'object') {
      ['warfare', 'magic', 'greed', 'harmony'].forEach(function (k) {
        const v = Number(raw.macro[k]);
        m.macro[k] = isFinite(v) ? stockClamp(v, 0, 100) : m.macro[k];
      });
    }
    if (Array.isArray(raw.events)) {
      m.events = raw.events.filter(function (e) {
        return e && e.id && Number(e.remaining) > 0;
      }).slice(0, 2).map(function (e) {
        return { id: String(e.id), remaining: Math.floor(Number(e.remaining) || 0), fake: !!e.fake };
      });
    }
    m.lastLiq = Number.isFinite(Number(raw.lastLiq)) ? Number(raw.lastLiq) : -1;
    m.winStreak = Math.max(0, Math.floor(Number(raw.winStreak) || 0));
    if (raw.sort && typeof raw.sort === 'object') {
      m.sort = { key: stockSortKey(raw.sort.key), dir: Number(raw.sort.dir) === 1 ? 1 : -1 };
    }
    if (Array.isArray(raw.order)) {
      m.order = raw.order.filter(function (x) { return typeof x === 'string' && x; }).slice(0, 200);
    }
    m.layout = stockLayoutKey(raw.layout);
    if (String(raw.layout == null ? '' : raw.layout) !== String(m.layout)) dirty = true;
    m.live = raw.live === false ? false : true;
    m.idxPrev = Number(raw.idxPrev) > 0 ? Math.round(Number(raw.idxPrev) * 100) / 100 : null;
    m.warHist = Array.isArray(raw.warHist) ? raw.warHist.map(Number).filter(isFinite).slice(-8) : [];
    m.idxHist = Array.isArray(raw.idxHist) ? raw.idxHist.filter(function (x) {
      return x && Number(x.v) > 0;
    }).slice(-STOCK_IDX_HIST).map(function (x) {
      return {
        ts: Number(x.ts) || 0,
        round: Math.max(0, Math.floor(Number(x.round) || 0)),
        v: Math.round(Number(x.v) * 100) / 100,
      };
    }) : [];
    if (raw.trend && typeof raw.trend === 'object') {
      m.trend = {
        round: Math.max(0, Math.floor(Number(raw.trend.round) || 0)),
        pct: Math.round((Number(raw.trend.pct) || 0) * 100) / 100,
        bias: Math.max(-1, Math.min(1, Number(raw.trend.bias) || 0)),
        at: Number(raw.trend.at) || 0,
      };
    }
    m.debt = Math.max(0, Math.round((Number(raw.debt) || 0) * 100) / 100);
    m.flow = Math.round((Number(raw.flow) || 0) * 100) / 100;
    m.ops = Array.isArray(raw.ops) ? raw.ops.slice(-40) : [];
    m.favs = Array.isArray(raw.favs) ? raw.favs.filter(function (x) { return typeof x === 'string'; }).slice(0, 40) : [];
    m.cash0 = raw.cash0 == null ? null : Math.round((Number(raw.cash0) || 0) * 100) / 100;
    m.at = Number(raw.at) || 0;
    m.date = String(raw.date || '');
    m.autoAt = Number(raw.autoAt) || 0;
    m.log = Array.isArray(raw.log) ? raw.log.slice(-60) : [];
    m.news = Array.isArray(raw.news) ? raw.news.slice(0, 20) : [];
    if (Array.isArray(raw.list)) {
      raw.list.forEach(function (x) {
        if (!x || !x.code) return;
        m.list.push({
          code: String(x.code),
          name: String(x.name || x.code),
          sector: String(x.sector || ''),
          cat: String(x.faction || x.cat || 'empire'),
          faction: String(x.faction || x.cat || 'empire'),
          behavior: String(x.behavior || 'trend'),
          basePrice: stockPrice(x.basePrice != null ? x.basePrice : x.price, 100),
          baseVol: Number(x.baseVol) > 0 ? Number(x.baseVol) : 0.0075,
          sensitivity: (x.sensitivity && typeof x.sensitivity === 'object')
            ? {
              warfare: Number(x.sensitivity.warfare) || 0,
              magic: Number(x.sensitivity.magic) || 0,
              greed: Number(x.sensitivity.greed) || 0,
              harmony: Number(x.sensitivity.harmony) || 0,
            }
            : { warfare: 0, magic: 0, greed: 0, harmony: 0 },
          biz: String(x.biz || ''),
          bull: String(x.bull || ''),
          bear: String(x.bear || ''),
          price: stockPrice(x.price, 100),
          prev: stockPrice(x.prev != null ? x.prev : x.price, 100),
          ref: (function () {
            const r0 = Number(x.ref);
            if (r0 > 0) return stockPrice(r0, 100);
            dirty = true;
            const h0 = (Array.isArray(x.hist) && x.hist.length) ? Number(x.hist[0].price) : 0;
            return stockPrice(h0 > 0 ? h0 : x.price, 100);
          })(),
          bias: Math.max(-1, Math.min(1, Number(x.bias) || 0)),
          momentum: Number(x.momentum) || 0,
          cyclePhase: Number(x.cyclePhase) || 0,
          bubbleHeat: isFinite(Number(x.bubbleHeat)) ? stockClamp(Number(x.bubbleHeat), 0, 100) : 20,
          changePct: Number(x.changePct) || 0,
          mine: !!x.mine,
          hold: Math.max(0, Math.floor(Number(x.hold) || 0)),
          hold0: Math.max(0, Math.floor(Number(x.hold0) || 0)),
          cost: Math.max(0, Number(x.cost) || 0),
          at: Number(x.at) || 0,
          events: Array.isArray(x.events) ? x.events.slice(0, 6) : [],
          shares: (function () {
            const n = Math.floor(Number(x.shares) || 0);
            if (n > 0) return n;
            dirty = true;
            return stockShares();
          })(),
          owned: !!x.owned,
          div: Math.max(0, Number(x.div) || 0),
          hist: Array.isArray(x.hist) ? x.hist.slice(-STOCK_HIST_MAX) : [],
          candles: Array.isArray(x.candles) ? x.candles.slice(-24) : [],
          ticks: fxTicks(x),
        });
      });
    }
  }

  if (raw && typeof raw === 'object' && Math.max(0, Math.floor(Number(raw.seedV) || 0)) < STOCK_SEED_V) {
    stockReseed(m);
    dirty = true;
  }

  STOCK_SEED.forEach(function (s) {
    if (!m.list.some(function (c) { return c.code === s.code; })) {
      m.list.push(stockSeed(s));
      dirty = true;
    }
  });
  if (m.cash0 == null) { m.cash0 = Math.round(stockCash() * 100) / 100; dirty = true; }
  if (dirty) writeMarket(m);
  return m;
}

function writeMarket(m) {
  setVar('chat', VAR_STOCKS, {
    seedV: STOCK_SEED_V,
    round: m.round, tick: m.tick, at: m.at, autoAt: m.autoAt, date: m.date || '',
    mode: stockModeKey(m.mode),
    macro: m.macro || stockDefaultMacro(),
    events: (m.events || []).slice(0, 2),
    lastLiq: Number(m.lastLiq) || -1,
    winStreak: Math.max(0, Math.floor(Number(m.winStreak) || 0)),
    debt: Math.round((Number(m.debt) || 0) * 100) / 100,
    flow: Math.round((Number(m.flow) || 0) * 100) / 100,
    ops: (m.ops || []).slice(-40),
    favs: (m.favs || []).slice(0, 40),
    cash0: m.cash0 == null ? null : Math.round((Number(m.cash0) || 0) * 100) / 100,
    sort: { key: stockSortKey(m.sort && m.sort.key), dir: (m.sort && Number(m.sort.dir) === 1) ? 1 : -1 },
    order: (m.order || []).slice(0, 200),
    layout: stockLayoutKey(m.layout), live: m.live === false ? false : true,
    idxPrev: m.idxPrev == null ? null : Math.round(Number(m.idxPrev) * 100) / 100,
    warHist: (m.warHist || []).slice(-8),
    idxHist: (m.idxHist || []).slice(-STOCK_IDX_HIST),
    trend: m.trend || null,
    list: m.list, log: (m.log || []).slice(-60), news: (m.news || []).slice(0, 20),
  });
}

function stockPushOp(m, op) {
  if (!m || !op) return;
  const m2 = m;
  m2.ops = (m2.ops || []).concat([{
    ts: Date.now(), round: m2.round, k: op.k, code: op.code, name: op.name,
    qty: op.qty == null ? 0 : op.qty, price: op.price == null ? 0 : op.price,
    cost: op.cost == null ? 0 : op.cost, gain: op.gain == null ? 0 : op.gain,
    repaid: op.repaid == null ? 0 : op.repaid,
    financed: op.financed == null ? 0 : op.financed, mult: op.mult == null ? 0 : op.mult,
  }]);
  if (m2.ops.length > 40) m2.ops = m2.ops.slice(-40);
}

function stockOpLine(op) {
  const o = op || {};
  const nm = '「' + (o.name || o.code || '?') + '」';
  if (o.k === 'buy') {
    return '买入' + nm + ' ' + fmtShares(o.qty) + ' 股 × ' + fmtPrice(o.price) + ' CR，动用 ' + fmtMoney(o.cost) + ' CR';
  }
  if (o.k === 'lever') {
    return k0(o.mult) + 'X 杠杆' + nm + ' ' + fmtShares(o.qty) + ' 股 × ' + fmtPrice(o.price) + ' CR，动用 '
      + fmtMoney(o.cost) + ' CR' + (o.financed > 0 ? '（其中融资 ' + fmtMoney(o.financed) + ' CR）' : '');
  }
  if (o.k === 'sell') {
    return '卖出' + nm + ' ' + fmtShares(o.qty) + ' 股 × ' + fmtPrice(o.price) + ' CR，回款 '
      + fmtMoney(o.gain) + ' CR' + (o.repaid > 0 ? '（先还融资 ' + fmtMoney(o.repaid) + ' CR）' : '');
  }
  if (o.k === 'take') {
    return '收购' + nm + ' 剩余 ' + fmtShares(o.qty) + ' 股，作价 ' + fmtMoney(o.cost) + ' CR，成为全资子公司';
  }
  if (o.k === 'ipo') {
    return nm + '挂牌上市，首发 ' + fmtPrice(o.price) + ' CR/股';
  }
  return '';
}
function k0(n) { return String(Math.round(Number(n) || 0)); }

function stockOpsText(ops) {
  const list = Array.isArray(ops) ? ops : [];
  const lines = list.map(stockOpLine).filter(function (x) { return !!x; });
  if (!lines.length) return '（本轮没有操作）';
  return lines.map(function (x) { return '· ' + x; }).join('\n');
}

function stockFind(m, key) {
  const k = String(key == null ? '' : key).trim();
  if (!k) return null;
  const list = (m && Array.isArray(m.list)) ? m.list
    : ((m && Array.isArray(m.rows)) ? m.rows : []);
  let hit = list.find(function (c) { return c.code === k; });
  if (hit) return hit;
  hit = list.find(function (c) { return c.name === k; });
  if (hit) return hit;
  hit = list.find(function (c) { return k.indexOf(c.code) >= 0 || c.name.indexOf(k) >= 0; });
  if (hit) return hit;
  return list.find(function (c) { return k.length >= 2 && c.name.indexOf(k.slice(0, 2)) >= 0; }) || null;
}

function stockCash() {
  return Number(readLedger().money) || 0;
}

function stockSetCash(v) {
  const L = readLedger();
  L.money = Math.max(0, Math.round(Number(v) * 100) / 100);
  writeLedger(L);
  return L.money;
}

/* ====================== 交易 ====================== */
function buyStock(code, qty) {
  const n = Math.floor(Number(qty));
  if (!isFinite(n) || n <= 0) return { ok: false, msg: '买入数量要大于 0' };
  const m = readMarket();
  const c = stockFind(m, code);
  if (!c) return { ok: false, msg: '没有这只股票：' + code };
  const room = Math.max(0, (c.shares || 0) - c.hold);
  if (room <= 0) return { ok: false, msg: '「' + c.name + '」总共只有 ' + fmtShares(c.shares) + ' 股，已经全在你手里了' };
  if (n > room) {
    return {
      ok: false,
      msg: '「' + c.name + '」总共 ' + fmtShares(c.shares) + ' 股，你还能买 ' + fmtShares(room) + ' 股',
      max: room,
    };
  }
  const cost = Math.round(c.price * n * 100) / 100;
  const cash = stockCash();
  if (cash < cost) {
    return { ok: false, msg: '资金不够，还差 ' + fmtMoney(cost - cash) + ' CR', need: cost, have: cash };
  }
  stockSetCash(cash - cost);
  c.hold += n;
  c.cost = Math.round((c.cost + cost) * 100) / 100;
  c.at = Date.now();
  m.flow = Math.round(((Number(m.flow) || 0) + cost) * 100) / 100;
  stockPushOp(m, { k: 'buy', code: c.code, name: c.name, qty: n, price: c.price, cost: cost });
  writeMarket(m);
  try { syncFab(); } catch(e){ swallow('noisy', '摆放浮窗', e); }
  return {
    ok: true, code: c.code, name: c.name, qty: n, price: c.price, cost: cost,
    hold: c.hold, money: stockCash(),
  };
}

function sellStock(code, qty) {
  const m = readMarket();
  const c = stockFind(m, code);
  if (!c) return { ok: false, msg: '没有这只股票：' + code };
  if (c.owned) return { ok: false, msg: '「' + c.name + '」已经是全资子公司，不能卖，只能等着拿分红' };
  let n = (qty == null || qty === '') ? c.hold : Math.floor(Number(qty));
  if (!isFinite(n) || n <= 0) return { ok: false, msg: '卖出数量要大于 0' };
  if (!c.hold) return { ok: false, msg: '你没有这只股票' };
  n = Math.min(n, c.hold);
  const avg = c.hold ? c.cost / c.hold : 0;
  const gain = Math.round(c.price * n * 100) / 100;
  c.cost = Math.max(0, Math.round((c.cost - avg * n) * 100) / 100);
  c.hold -= n;
  if (!c.hold) c.cost = 0;
  c.at = Date.now();
  const debt = Math.round((Number(m.debt) || 0) * 100) / 100;
  const repaid = Math.min(debt, gain);
  m.debt = Math.round((debt - repaid) * 100) / 100;
  stockSetCash(stockCash() + (gain - repaid));
  if (repaid > 0) {
    m.log.push({ ts: c.at, round: m.round, code: c.code, pct: 0, note: '卖出回款先还融资 ' + fmtMoney(repaid) + ' CR' });
  }
  m.flow = Math.round(((Number(m.flow) || 0) - gain) * 100) / 100;
  stockPushOp(m, { k: 'sell', code: c.code, name: c.name, qty: n, price: c.price, gain: gain, repaid: repaid });
  writeMarket(m);
  return {
    ok: true, code: c.code, name: c.name, qty: n, price: c.price, gain: gain,
    repaid: repaid, debt: m.debt,
    pnl: Math.round((c.price - avg) * n * 100) / 100, hold: c.hold, money: stockCash(),
  };
}

function stockIpo(name, opt) {
  const o = (opt && typeof opt === 'object') ? opt : {};
  const nm = String(name == null ? '' : name).trim().replace(/\s+/g, ' ');
  if (!nm) return { ok: false, msg: '先给你的公司起个名字' };
  if (nm.length > 28) return { ok: false, msg: '名称最多 28 个字' };
  const m = readMarket();
  if (m.list.some(function (c) { return c.name === nm || c.code === nm; })) {
    return { ok: false, msg: '已经有一家叫「' + nm + '」的公司了' };
  }
  const mine = m.list.filter(function (c) { return c.mine; });
  if (mine.length >= STOCK_HOLD_MAX) {
    return { ok: false, msg: '最多同时上市 ' + STOCK_HOLD_MAX + ' 家自己的公司' };
  }

  const cat = Object.prototype.hasOwnProperty.call(STOCK_FACTIONS, o.cat) ? o.cat : 'empire';
  const behavior = Object.prototype.hasOwnProperty.call(STOCK_BEHAVIORS, o.behavior) ? o.behavior : 'trend';
  const biz = String(o.biz == null ? '' : o.biz).trim().replace(/\s+/g, ' ').slice(0, 40);

  const cash = stockCash();
  if (cash < IPO_COST) {
    return {
      ok: false, need: IPO_COST, have: cash,
      msg: '上市需缴纳 ' + fmtMoney(IPO_COST) + ' CR，还差 ' + fmtMoney(IPO_COST - cash) + ' CR',
    };
  }

  const code = '自有' + (mine.length + 1);
  const shares = stockShares();
  stockSetCash(cash - IPO_COST);
  const c = {
    code: code, name: nm, sector: '自有势力', cat: cat, faction: cat,
    behavior: behavior, biz: biz, bull: '', bear: '',
    basePrice: STOCK_IPO_PRICE, baseVol: 0.0075,
    sensitivity: { warfare: 0, magic: 0, greed: 0, harmony: 0 },
    price: STOCK_IPO_PRICE, prev: STOCK_IPO_PRICE, ref: STOCK_IPO_PRICE, bias: 0,
    momentum: 0, cyclePhase: 0, bubbleHeat: 20, changePct: 0,
    mine: true, hold: shares, hold0: shares, cost: IPO_COST, at: Date.now(), events: [],
    shares: shares, owned: true, div: 0, hist: [], candles: [], ticks: [],
  };
  m.list.push(c);
  m.flow = Math.round(((Number(m.flow) || 0) + IPO_COST) * 100) / 100;
  stockPushOp(m, { k: 'ipo', code: code, name: nm, price: STOCK_IPO_PRICE, cost: IPO_COST, qty: shares });
  m.log.push({
    ts: c.at, round: m.round, code: code, pct: 0,
    note: '挂牌上市（缴纳 ' + fmtMoney(IPO_COST) + ' CR），全资持有 ' + fmtShares(shares) + ' 股',
  });
  m.log = m.log.slice(-60);
  m.news.unshift({
    ts: c.at, round: m.round, t: m.date || '',
    text: '「' + nm + '」挂牌上市，主营' + (biz || '未披露') + '，' + stockCatName(cat)
      + '阵营 · ' + stockBehaviorName(behavior) + '走势，首发 ' + STOCK_IPO_PRICE + ' CR/股',
  });
  m.news = m.news.slice(0, 20);
  writeMarket(m);
  return {
    ok: true, code: code, name: nm, price: STOCK_IPO_PRICE, round: m.round,
    cat: cat, catName: stockCatName(cat), behavior: behavior, biz: biz, shares: shares,
    owned: true, cost: IPO_COST, money: stockCash(),
  };
}

function leverageBuy(code, mult) {
  const k = Number(mult);
  if (STOCK_LEV.indexOf(k) < 0) return { ok: false, msg: '杠杆只有 ' + STOCK_LEV.join('X / ') + 'X 这几档' };
  const m = readMarket();
  const c = stockFind(m, code);
  if (!c) return { ok: false, msg: '没有这只股票：' + code };
  if (c.owned) return { ok: false, msg: '「' + c.name + '」已经是全资子公司了，不用再买' };
  const cash = stockCash();
  if (!(cash > 0)) return { ok: false, msg: '资金是 0，加杠杆也得有本金' };
  const room = Math.max(0, (c.shares || 0) - c.hold);
  if (room <= 0) return { ok: false, msg: '「' + c.name + '」总共只有 ' + fmtShares(c.shares) + ' 股，已经全在你手里了' };
  const power = Math.round(cash * k * 100) / 100;
  const want = Math.floor(power / c.price);
  const n = Math.min(want, room);
  if (n <= 0) return { ok: false, msg: '这点本金还不够买一股「' + c.name + '」' };
  const cost = Math.round(c.price * n * 100) / 100;
  const financed = Math.max(0, Math.round((cost - cash) * 100) / 100);
  stockSetCash(cash + financed - cost);
  c.hold += n;
  c.cost = Math.round((c.cost + cost) * 100) / 100;
  c.at = Date.now();
  m.debt = Math.round(((Number(m.debt) || 0) + financed) * 100) / 100;
  m.flow = Math.round(((Number(m.flow) || 0) + cost) * 100) / 100;
  stockPushOp(m, { k: 'lever', code: c.code, name: c.name, qty: n, price: c.price, cost: cost, financed: financed, mult: k });
  m.log.push({
    ts: c.at, round: m.round, code: c.code, pct: 0,
    note: '杠杆 ' + k + 'X 买入 ' + fmtShares(n) + ' 股，动用 ' + fmtMoney(cost) + ' CR'
      + (financed > 0 ? '（其中融资 ' + fmtMoney(financed) + ' CR）' : ''),
  });
  if (financed > 0) {
    m.news.unshift({
      ts: c.at, round: m.round, t: m.date || '',
      text: '「' + c.name + '」被 ' + k + 'X 杠杆扫货，融资 ' + fmtMoney(financed) + ' CR',
    });
    m.news = m.news.slice(0, 20);
  }
  writeMarket(m);
  try { syncFab(); } catch(e){ swallow('noisy', '摆放浮窗', e); }
  return {
    ok: true, code: c.code, name: c.name, qty: n, price: c.price, cost: cost,
    financed: financed, debt: m.debt, mult: k,
    hold: c.hold, money: stockCash(),
  };
}

function sellAllStock(code) {
  const m = readMarket();
  const c = stockFind(m, code);
  if (!c) return { ok: false, msg: '没有这只股票：' + code };
  if (c.owned) return { ok: false, msg: '「' + c.name + '」已经是全资子公司，不能卖，只能等着拿分红' };
  if (!c.hold) return { ok: false, msg: '你没有「' + c.name + '」的股票' };
  return sellStock(c.code, c.hold);
}

function takeStock(code) {
  const m = readMarket();
  const conf = stockConf(m.mode);
  const c = stockFind(m, code);
  if (!c) return { ok: false, msg: '没有这只股票：' + code };
  if (c.owned) return { ok: false, msg: '「' + c.name + '」已经是你的全资子公司了' };
  const ratio = c.shares ? c.hold / c.shares : 0;
  if (ratio < STOCK_TAKE_RATIO) {
    return {
      ok: false,
      msg: '持股份额要到 ' + Math.round(STOCK_TAKE_RATIO * 100) + '% 才能收购，现在只有 '
        + (ratio * 100).toFixed(4) + '%',
      pct: Math.round(ratio * 1000000) / 10000,
    };
  }
  const rest = Math.max(0, c.shares - c.hold);
  const cost = Math.round(c.price * rest * 100) / 100;
  const cash = stockCash();
  if (cash < cost) {
    return {
      ok: false,
      msg: '收购剩余 ' + fmtShares(rest) + ' 股需要 ' + fmtMoney(cost) + ' CR，还差 ' + fmtMoney(cost - cash) + ' CR',
      need: cost, have: cash,
    };
  }
  stockSetCash(cash - cost);
  c.hold = c.shares;
  c.cost = Math.round((c.cost + cost) * 100) / 100;
  c.owned = true;
  c.at = Date.now();
  m.flow = Math.round(((Number(m.flow) || 0) + cost) * 100) / 100;
  stockPushOp(m, { k: 'take', code: c.code, name: c.name, qty: rest, price: c.price, cost: cost });
  m.log.push({ ts: c.at, round: m.round, code: c.code, pct: 0, note: '完成收购，成为全资子公司（' + fmtMoney(cost) + ' CR）' });
  m.news.unshift({
    ts: c.at, round: m.round, t: m.date || '',
    text: '「' + c.name + '」被整体收购，作价 ' + fmtMoney(cost) + ' CR',
  });
  m.news = m.news.slice(0, 20);
  writeMarket(m);
  try { syncFab(); } catch(e){ swallow('noisy', '摆放浮窗', e); }
  return {
    ok: true, code: c.code, name: c.name, qty: rest, cost: cost,
    hold: c.hold, shares: c.shares, money: stockCash(),
    dividend: Math.round(c.price * c.shares * conf.divRate * 100) / 100,
  };
}

function stockLayoutKey(v) {
  const n = Math.round(Number(v) || 0);
  return STOCK_LAYOUTS.indexOf(n) >= 0 ? n : STOCK_LAYOUTS[0];
}

function stockIndex(m) {
  const mm = m || readMarket();
  let cap = 0, base = 0, up = 0, down = 0, flat = 0;
  (mm.list || []).forEach(function (c) {
    const px = Number(c.price) || 0;
    const ref = Number(c.ref) > 0 ? Number(c.ref) : px;
    const sh = Number(c.shares) || 0;
    cap += px * sh;
    base += ref * sh;
    const pv = Number(c.prev) || px;
    if (px > pv) up += 1;
    else if (px < pv) down += 1;
    else flat += 1;
  });
  const v = base > 0 ? Math.round(STOCK_IDX_BASE * cap / base * 100) / 100 : STOCK_IDX_BASE;
  const ref0 = Number(mm.idxPrev) > 0 ? Number(mm.idxPrev) : STOCK_IDX_BASE;
  const hist = (mm.idxHist || []).slice(-STOCK_IDX_HIST);
  return {
    code: 'ZBI', name: '招募书综合指数',
    v: v, base: STOCK_IDX_BASE,
    ref: Math.round(ref0 * 100) / 100,
    pct: ref0 > 0 ? Math.round((v / ref0 - 1) * 1000) / 10 : 0,
    high: hist.length ? Math.max.apply(null, hist.map(function (x) { return x.v; })) : v,
    low: hist.length ? Math.min.apply(null, hist.map(function (x) { return x.v; })) : v,
    up: up, down: down, flat: flat,
    hist: hist, at: hist.length ? hist[hist.length - 1].ts : 0,
  };
}

function stockTrendLabel(trend) {
  const t = trend || {};
  const pct = Number(t.pct) || 0;
  const bias = Number(t.bias) || 0;
  if (Math.abs(pct) < 0.4) return '横盘';
  const strong = Math.abs(pct) >= 3;
  if (bias >= 0) return strong ? '强势偏多' : '偏多';
  return strong ? '强势偏空' : '偏空';
}

function stockMaxQty(code) {
  const m = readMarket();
  const c = stockFind(m, code);
  if (!c) return { ok: false, qty: 0, msg: '没有这只股票：' + code };
  const price = Number(c.price) || 0;
  if (!(price > 0)) return { ok: false, qty: 0, msg: '「' + c.name + '」没有报价' };
  const cash = stockCash();
  const room = Math.max(0, Math.floor((Number(c.shares) || 0) - (Number(c.hold) || 0)));
  const qty = Math.max(0, Math.min(Math.floor(cash / price), room));
  return {
    ok: qty > 0, qty: qty, price: price, room: room,
    cash: Math.round(cash * 100) / 100,
    cost: Math.round(price * qty * 100) / 100,
    msg: qty > 0 ? '' : (room <= 0 ? '流通股已经全在你手里了' : '现金还买不满一股'),
  };
}

function stockSetLayout(n) {
  const lay = stockLayoutKey(n);
  const m = readMarket();
  m.layout = lay;
  writeMarket(m);
  return { ok: true, layout: lay, layouts: STOCK_LAYOUTS.slice() };
}

function stockSetLive(on) {
  const m = readMarket();
  m.live = !!on;
  writeMarket(m);
  return { ok: true, live: m.live };
}
/* ====================== 行情引擎 ====================== */
function stockClockName(t) {
  const sec = 9 * 3600 + 30 * 60 + ((Math.max(1, t) - 1) % 60) * 10;
  const hh = String(Math.floor(sec / 3600) % 24).padStart(2, '0');
  const mm = String(Math.floor((sec % 3600) / 60)).padStart(2, '0');
  const ss = String(sec % 60).padStart(2, '0');
  return hh + ':' + mm + ':' + ss;
}

function stockLogicalTime(t) {
  const tick = Math.max(1, Math.floor(Number(t) || 1));
  const day = Math.floor((tick - 1) / 60) + 1;
  return '第 ' + day + ' 日 · ' + stockClockName(tick);
}

function stockUpRatio(m) {
  const list = (m && m.list) || [];
  if (!list.length) return 0.5;
  let up = 0;
  list.forEach(function (c) {
    const cd = c.candles && c.candles.length ? c.candles[c.candles.length - 1] : null;
    if (cd ? Number(cd.c) >= Number(cd.o) : Number(c.price) >= Number(c.prev)) up += 1;
  });
  return up / list.length;
}

/** 玩家状态：FX 持仓方向、杠杆、上一拍是否爆仓。四神的特殊联动都读这一份。 */
function stockPlayerContext(m) {
  const ctx = {
    netExposure: {}, justLiquidated: false,
    winStreak: Math.max(0, Math.floor(Number(m && m.winStreak) || 0)), avgLeverage: 0,
  };
  try {
    const f = fxRead();
    let levSum = 0, levN = 0;
    (f.pos || []).forEach(function (p) {
      const dir = p.dir === 'short' ? -1 : 1;
      const size = Math.min(1, (Number(p.notional) || 0) / 5e9);
      ctx.netExposure[p.code] = stockClamp((ctx.netExposure[p.code] || 0) + dir * size, -1, 1);
      levSum += Number(p.lev) || 1;
      levN += 1;
    });
    ctx.avgLeverage = levN ? levSum / levN : 0;
  } catch(e){ swallow('noisy', '读杠杆持仓', e); }
  ctx.justLiquidated = (Number(m && m.lastLiq) || -1) === Math.max(0, (Number(m && m.tick) || 0) - 1);
  return ctx;
}

function stockMacroTick(m, conf) {
  const ctx = stockPlayerContext(m);
  const drift = function (val, bias) {
    return stockClamp(val + (50 - val) * 0.03 + stockRandNormal() * 2.5 + bias, 0, 100);
  };
  m.macro.warfare = drift(Number(m.macro.warfare) || 40, conf.chaosDriftPerTick);
  m.macro.magic = drift(Number(m.macro.magic) || 40, conf.chaosDriftPerTick);
  m.macro.harmony = drift(Number(m.macro.harmony) || 60, -conf.chaosDriftPerTick);
  const greedPush = (ctx.winStreak || 0) * 1.2 + (ctx.avgLeverage > 20 ? 1.5 : 0);
  m.macro.greed = drift(Number(m.macro.greed) || 45, greedPush);
}

function stockEventById(id) {
  return NEWS_EVENTS.find(function (e) { return e.id === id; }) || null;
}

function stockSpawnNews(m, conf) {
  if ((m.events || []).length >= 2) return null;
  if (Math.random() > conf.eventSpawnChance) return null;
  const rank = { heaven: 0, normal: 1, hell: 2 };
  const active = {};
  (m.events || []).forEach(function (e) { active[e.id] = 1; });
  const pool = NEWS_EVENTS.filter(function (e) {
    if (active[e.id]) return false;
    if (e.minDifficulty && rank[conf.key] < rank[e.minDifficulty]) return false;
    return true;
  });
  if (!pool.length) return null;
  const tpl = pool[Math.floor(Math.random() * pool.length)];
  if (tpl.macroDelta) {
    ['warfare', 'magic', 'greed', 'harmony'].forEach(function (k) {
      if (tpl.macroDelta[k]) m.macro[k] = stockClamp((m.macro[k] || 0) + tpl.macroDelta[k], 0, 100);
    });
  }
  const fake = !!(tpl.canBeFake && Math.random() < conf.fakeNewsChance);
  m.events.push({ id: tpl.id, remaining: tpl.durationTicks, fake: fake });
  m.news.unshift({
    ts: Date.now(), round: m.round, t: m.date || '',
    title: tpl.title, text: tpl.desc, fake: fake,
  });
  m.news = (m.news || []).slice(0, 20);
  return { id: tpl.id, title: tpl.title, desc: tpl.desc, fake: fake };
}

/**
 * 推进一根 K 线。每 10 秒由面板调一次，也可以在面板上手动「推进一根」。
 * 所有价格都在本地算：宏观 → 新闻 → 行为算法 → 限幅 → 带影线 OHLC。
 */
function stockTick() {
  const m = readMarket();
  if (m.live === false) return { ok: false, live: false, msg: '实时行情已暂停' };
  const conf = stockConf(m.mode);
  const now = Date.now();
  m.tick = Math.max(0, Math.floor(Number(m.tick) || 0)) + 1;
  m.round = m.tick;
  m.at = now;
  m.date = stockLogicalTime(m.tick);

  stockMacroTick(m, conf);
  const prevIx = stockIndex(m).v;
  const spawned = stockSpawnNews(m, conf);

  const upRatio = stockUpRatio(m);
  const laggedWarfare = (Array.isArray(m.warHist) && m.warHist.length >= 8)
    ? Number(m.warHist[0]) : Number(m.macro.warfare);
  const player = stockPlayerContext(m);
  const alerts = [];
  const news = spawned ? [spawned] : [];
  const candles = {};

  (m.list || []).forEach(function (c) {
    const open = Number(c.price) || 1;
    const base = Number(c.basePrice) > 0 ? Number(c.basePrice) : (Number(c.ref) > 0 ? Number(c.ref) : open);
    const sens = c.sensitivity || {};
    let ret = stockRandNormal() * (Number(c.baseVol) || 0.0075) * conf.volMultiplier + conf.globalDriftBias;

    const macroScore =
      ((m.macro.warfare - 50) / 50) * (Number(sens.warfare) || 0) +
      ((m.macro.magic - 50) / 50) * (Number(sens.magic) || 0) +
      ((m.macro.greed - 50) / 50) * (Number(sens.greed) || 0) +
      ((m.macro.harmony - 50) / 50) * (Number(sens.harmony) || 0);
    ret += macroScore * 0.0022;

    (m.events || []).forEach(function (ev) {
      const tpl = stockEventById(ev.id);
      if (!tpl) return;
      const sign = ev.fake ? -1 : 1;
      if (Number(ev.remaining) === Number(tpl.durationTicks) && tpl.immediateShock[c.code]) {
        ret += tpl.immediateShock[c.code] * sign;
      }
      if (tpl.driftPerTick[c.code]) ret += tpl.driftPerTick[c.code] * sign;
    });

    let extraWick = 1;
    const rel = base > 0 ? open / base : 1;
    switch (c.behavior) {
      case 'momentum':
        ret += (Number(c.momentum) || 0) * 0.45;
        break;
      case 'pinbar':
        extraWick = 2.6;
        if (player.justLiquidated) ret += 0.025;
        if (Math.random() < 0.18) ret += (Math.random() < 0.5 ? -1 : 1) * 0.04;
        break;
      case 'trickster':
        if (Math.abs(Number(c.momentum) || 0) > 0.012 && Math.random() < 0.45) {
          ret -= (Number(c.momentum) || 0) * 1.4;
        }
        ret -= (player.netExposure[c.code] || 0) * conf.tzeentchCounterPower;
        break;
      case 'jump': {
        const jumpProb = conf.key === 'hell' ? 0.16 : 0.09;
        if (Math.random() < jumpProb) {
          ret += (Math.random() < 0.5 ? -1 : 1) * (0.025 + Math.random() * 0.035);
        }
        break;
      }
      case 'plagueCycle':
        c.cyclePhase = (Number(c.cyclePhase) || 0) + 0.18;
        ret += Math.sin(c.cyclePhase) * 0.0045;
        if (upRatio < 0.35) ret += 0.004;
        break;
      case 'undying':
        if (rel < 0.82) ret += (0.82 - rel) * 0.25;
        if (laggedWarfare > 65) ret += 0.0045;
        break;
      case 'bubble':
        c.bubbleHeat = stockClamp(
          (Number(c.bubbleHeat) || 20) + (m.macro.greed - 48) * 0.12 + (ret > 0 ? 3 : -2),
          0, 100
        );
        if (c.bubbleHeat > conf.slaaneshCrashThreshold) {
          ret -= 0.07 + Math.random() * 0.05;
          c.bubbleHeat = 20;
          m.macro.greed = Math.max(20, m.macro.greed - 25);
          alerts.push('【色孽崩盘】' + c.name + ' 泡沫破裂，高倍多头惨遭血洗！');
        } else if (c.bubbleHeat > 60) {
          ret += 0.0065;
        }
        break;
      case 'addiction': {
        const crashChance = player.avgLeverage > 20 ? 0.09 : 0.04;
        if (Math.random() < crashChance) ret -= 0.045 + Math.random() * 0.035;
        else ret += 0.0032;
        break;
      }
      case 'trend':
        ret += (Number(c.momentum) || 0) * 0.22;
        break;
      case 'bluechip':
        ret += (1 - rel) * 0.04;
        break;
      case 'channel':
        if (rel > 1.12) ret -= 0.007;
        else if (rel < 0.88) ret += 0.007;
        break;
      case 'regulated': {
        const harmonyPerfection = 1 - Math.abs(upRatio - 0.5) * 2;
        ret += harmonyPerfection * 0.003;
        if (ret > 0.02) ret *= 0.65;
        if (ret < -0.02) ret *= 0.55;
        break;
      }
      default:
        break;
    }

    ret = stockClamp(ret, -0.15, 0.15);
    const close = stockPrice(stockClamp(open * (1 + ret), base * 0.20, base * 3.50), open);
    const bodyHigh = Math.max(open, close);
    const bodyLow = Math.min(open, close);
    const wickBase = open * (Number(c.baseVol) || 0.0075) * conf.volMultiplier * conf.wickMultiplier * extraWick;
    const upper = Math.abs(stockRandNormal()) * wickBase * 0.65;
    const lower = Math.abs(stockRandNormal()) * wickBase * 0.65;
    const high = Math.max(bodyHigh, Math.round((bodyHigh + upper) * 100) / 100);
    const low = Math.max(0.01, Math.min(bodyLow, Math.round((bodyLow - lower) * 100) / 100));

    const pct = open > 0 ? (close / open - 1) * 100 : 0;
    const candle = { t: m.tick, time: stockClockName(m.tick), o: open, h: high, l: low, c: close };
    c.prev = open;
    c.price = close;
    c.at = now;
    c.changePct = base > 0 ? Math.round((close / base - 1) * 10000) / 100 : 0;
    c.momentum = (Number(c.momentum) || 0) * 0.55 + (pct / 100) * 0.45;
    c.bias = stockClamp(pct / 15, -1, 1);
    c.hist = (c.hist || []).concat([{ round: m.tick, price: close }]).slice(-STOCK_HIST_MAX);
    c.candles = (c.candles || []).concat([candle]).slice(-24);
    candles[c.code] = candle;
  });

  m.events.forEach(function (ev) { ev.remaining = Math.max(0, Number(ev.remaining) - 1); });
  m.events = (m.events || []).filter(function (ev) { return ev.remaining > 0; });
  m.warHist = (Array.isArray(m.warHist) ? m.warHist : []).concat([Number(m.macro.warfare) || 0]).slice(-8);

  try { fxRecTick(m); } catch(e){ swallow('noisy', '记录 K 线点', e); }
  let stop = null, liq = null;
  try { stop = fxStopCheck(m); } catch(e){ swallow('noisy', '止盈止损', e); }
  try { liq = fxLiquidate(m); } catch(e){ swallow('noisy', '强制平仓', e); }
  if (liq && liq.n) {
    m.lastLiq = m.tick;
    alerts.push('【强制平仓】' + liq.n + ' 笔杠杆仓位被打穿保证金');
  }

  m.idxPrev = Math.round(prevIx * 100) / 100;
  const ix = stockIndex(m);
  m.idxHist = (m.idxHist || []).concat([{ ts: now, round: m.tick, v: ix.v }]).slice(-STOCK_IDX_HIST);
  const ixPct = prevIx > 0 ? (ix.v / prevIx - 1) * 100 : 0;
  m.trend = {
    round: m.tick, at: now, pct: Math.round(ixPct * 100) / 100,
    bias: stockClamp(ixPct / 3, -1, 1),
  };
  if (alerts.length) {
    alerts.forEach(function (s) {
      m.news.unshift({ ts: now, round: m.tick, t: m.date, title: '【系统】', text: s, fake: false });
    });
    m.news = m.news.slice(0, 20);
  }
  writeMarket(m);
  return {
    ok: true, tick: m.tick, round: m.tick, at: now, candles: candles,
    news: news, alerts: alerts, index: ix, macro: m.macro,
    stop: stop && stop.n ? stop : null, liq: liq && liq.n ? liq : null,
  };
}

/** 面板每 10 秒调它一次；名字保留旧接口，行为已经是本地引擎。 */
function stockPulse() {
  return stockTick();
}

/* ====================== 状态汇总 ====================== */
function stockState() {
  const m = readMarket();
  const conf = stockConf(m.mode);
  const cash = stockCash();
  const fxNow = fxRead();
  const fxSpeed = Math.max(1, Number(fxNow && fxNow.speed) || 1);
  let value = 0, cost = 0, pnl = 0, held = 0;
  const rows = m.list.map(function (c) {
    const v = Math.round(c.price * c.hold * 100) / 100;
    const p = Math.round((v - c.cost) * 100) / 100;
    value += v;
    cost += c.cost;
    pnl += p;
    if (c.hold > 0) held += 1;
    const ratio = c.shares ? c.hold / c.shares : 0;
    return {
      code: c.code, name: c.name, sector: c.sector, cat: c.cat || '',
      catName: stockCatName(c.cat), faction: stockFactionOf(c),
      factionName: stockCatName(stockFactionOf(c)),
      behavior: c.behavior, behaviorName: stockBehaviorName(c.behavior),
      biz: c.biz || '',
      price: c.price, prev: c.prev,
      pct: c.basePrice ? Math.round((c.price / c.basePrice - 1) * 10000) / 100 : 0,
      chg10: stockChg10(c, m.tick),
      mine: c.mine, hold: c.hold, hold0: Math.max(0, Math.floor(Number(c.hold0) || 0)),
      avg: c.hold > 0 ? Math.round((c.cost / c.hold) * 100) / 100 : 0,
      cost: Math.round(c.cost * 100) / 100,
      fav: (m.favs || []).indexOf(c.code) >= 0,
      value: v, pnl: p, at: c.at, events: c.events,
      shares: c.shares, pctOwn: Math.round(ratio * 100 * 1e6) / 1e6,
      owned: !!c.owned, div: Number(c.div) || 0,
      hist: (c.hist || []).slice(-STOCK_HIST_MAX),
      candles: (c.candles || []).slice(-24),
      basePrice: c.basePrice, baseVol: c.baseVol,
      bubbleHeat: Math.round(Number(c.bubbleHeat) || 0),
    };
  });
  const logRound = m.round;
  const debt = Math.round((Number(m.debt) || 0) * 100) / 100;
  return {
    ok: true, round: m.round, tick: m.tick, at: m.at, cash: cash, date: m.date || '',
    time: m.date || '',
    debt: debt,
    marginRatio: debt > 0 ? Math.round((value / debt) * 100) / 100 : null,
    marginCall: conf.marginCall,
    mode: {
      key: conf.key, name: conf.name, tag: conf.tag, blurb: conf.blurb,
      limit: conf.limit, divRate: conf.divRate, marginCall: conf.marginCall,
      volMultiplier: conf.volMultiplier, wickMultiplier: conf.wickMultiplier,
      feeRate: conf.feeRate, liquidationRatio: conf.liquidationRatio,
      fakeNewsChance: conf.fakeNewsChance, eventSpawnChance: conf.eventSpawnChance,
      crashThreshold: conf.slaaneshCrashThreshold,
      list: Object.keys(STOCK_MODES).map(function (k) {
        const x = STOCK_MODES[k];
        return { key: x.key, name: x.name, tag: x.tag, blurb: x.blurb, limit: x.limit };
      }),
    },
    leverage: STOCK_LEV.slice(),
    ipoCost: IPO_COST,
    cats: Object.keys(STOCK_FACTIONS).map(function (k) {
      return { key: k, name: STOCK_FACTIONS[k].name, bias: STOCK_FACTIONS[k].bias };
    }),
    sort: {
      key: stockSortKey(m.sort && m.sort.key),
      dir: (m.sort && Number(m.sort.dir) === 1) ? 1 : -1,
      name: stockSortDef(m.sort && m.sort.key).name,
    },
    sorts: Object.keys(STOCK_SORTS).map(function (k) {
      const s = STOCK_SORTS[k];
      return { key: s.key, name: s.name, hint: s.hint };
    }),
    order: (m.order || []).slice(),
    layout: stockLayoutKey(m.layout), layouts: STOCK_LAYOUTS.slice(),
    live: m.live !== false,
    tickMs: Math.max(1000, Math.round(STOCK_TICK_MS / fxSpeed)),
    speed: fxSpeed,
    paused: !!(fxNow && fxNow.paused),
    index: (function () {
      const ix = stockIndex(m);
      ix.trend = m.trend ? {
        pct: Number(m.trend.pct) || 0, bias: Number(m.trend.bias) || 0,
        label: stockTrendLabel(m.trend), round: m.trend.round,
      } : null;
      return ix;
    })(),
    macro: {
      warfare: Math.round(Number(m.macro.warfare) || 0),
      magic: Math.round(Number(m.macro.magic) || 0),
      greed: Math.round(Number(m.macro.greed) || 0),
      harmony: Math.round(Number(m.macro.harmony) || 0),
    },
    events: (m.events || []).map(function (e) {
      const tpl = stockEventById(e.id) || {};
      return {
        id: e.id, remaining: e.remaining, fake: !!e.fake,
        title: tpl.title || e.id, desc: tpl.desc || '',
      };
    }),
    rows: rows, held: held, value: Math.round(value * 100) / 100,
    cost: Math.round(cost * 100) / 100, pnl: Math.round(pnl * 100) / 100,
    total: Math.round((cash + value) * 100) / 100,
    log: (m.log || []).filter(function (x) { return (x.round || 0) === logRound; }).slice().reverse(),
    news: (m.news || []).filter(function (x) {
      return (x.round || 0) >= logRound - 9;
    }),
    takeRatio: STOCK_TAKE_RATIO, divRate: conf.divRate,
    flow: Math.round((Number(m.flow) || 0) * 100) / 100,
    ops: (m.ops || []).slice(-40),
    opsText: stockOpsText(m.ops),
    favs: (m.favs || []).slice(),
    cash0: m.cash0 == null ? cash : m.cash0,
    chgText: stockChangeText(m, cash),
  };
}

function buyMaxStock(code) {
  const m = readMarket();
  const c = stockFind(m, code);
  if (!c) return { ok: false, msg: '没有这只股票：' + code };
  const cash = stockCash();
  const room = Math.max(0, (c.shares || 0) - c.hold);
  const afford = Math.floor(cash / c.price);
  const n = Math.min(room, afford);
  if (n <= 0) {
    return { ok: false, msg: '现金 ' + fmtAmount(cash) + ' CR，买不满一股（现价 ' + fmtAmount(c.price) + ' CR）' };
  }
  const r = buyStock(c.code, n);
  if (r.ok) {
    r.max = true;
    r.cashAfter = stockCash();
    r.dust = r.cashAfter > 0 && r.cashAfter < c.price;
  }
  return r;
}

function setStockSort(key, dir) {
  const k = stockSortKey(key);
  const m = readMarket();
  const cur = { key: stockSortKey(m.sort && m.sort.key), dir: (m.sort && Number(m.sort.dir) === 1) ? 1 : -1 };
  let nextDir;
  if (dir === 1 || dir === -1) nextDir = dir;
  else if (cur.key === k) nextDir = cur.dir === -1 ? 1 : -1;
  else nextDir = -1;
  m.sort = { key: k, dir: nextDir };
  writeMarket(m);
  try { emitPanelRefresh(); } catch(e){ swallow('noisy', '刷新界面', e); }
  return {
    ok: true, key: k, dir: nextDir, name: stockSortDef(k).name,
    same: cur.key === k && cur.dir === nextDir,
    msg: stockSortDef(k).name + (k === 'custom' ? '（拖动条目排序）' : (nextDir === -1 ? '：从高到低' : '：从低到高')),
  };
}

function setStockOrder(codes) {
  const m = readMarket();
  const known = {};
  (m.list || []).forEach(function (c) { known[c.code] = 1; });
  const seen = {};
  const out = [];
  (Array.isArray(codes) ? codes : []).forEach(function (x) {
    const s = String(x == null ? '' : x);
    if (!s || !known[s] || seen[s]) return;
    seen[s] = 1;
    out.push(s);
  });
  m.order = out;
  m.sort = { key: 'custom', dir: (m.sort && Number(m.sort.dir) === 1) ? 1 : -1 };
  writeMarket(m);
  try { emitPanelRefresh(); } catch(e){ swallow('noisy', '刷新界面', e); }
  return { ok: true, count: out.length, order: out, msg: '自定义顺序已保存（' + out.length + ' 条）' };
}

function stockFav(code) {
  const m = readMarket();
  const c = stockFind(m, code);
  if (!c) return { ok: false, msg: '没有这只股票' };
  const at = (m.favs || []).indexOf(c.code);
  if (at >= 0) m.favs = m.favs.filter(function (x) { return x !== c.code; });
  else m.favs = (m.favs || []).concat([c.code]).slice(-40);
  writeMarket(m);
  return { ok: true, fav: at < 0, code: c.code, name: c.name, favs: m.favs.slice() };
}

function stockChangeText(m, cash) {
  const now = cash == null ? stockCash() : cash;
  const before = m.cash0 == null ? now : m.cash0;
  const lines = [];
  let moved = 0;
  (m.list || []).forEach(function (c) {
    const h0 = Math.max(0, Math.floor(Number(c.hold0) || 0));
    const h1 = Math.max(0, Math.floor(Number(c.hold) || 0));
    if (h0 === h1) return;
    moved += 1;
    let bought = 0, sold = 0;
    (m.ops || []).forEach(function (o) {
      if (!o || o.code !== c.code) return;
      if (o.k === 'buy' || o.k === 'lever') bought += Number(o.qty) || 0;
      if (o.k === 'sell') sold += Number(o.qty) || 0;
    });
    const d = h1 - h0;
    const tail = (bought && sold) ? '，本轮 买 ' + bought + ' / 卖 ' + sold + ' 股' : '';
    lines.push('· 「' + c.name + '」' + h0 + ' → ' + h1 + ' 股（' + (d > 0 ? '净买入 ' + d + ' 股' : '净卖出 ' + (-d) + ' 股') + tail + '）');
  });
  if (!moved) lines.push('· 持仓没有变化');
  const diff = Math.round((now - before) * 100) / 100;
  let floorPrice = 0;
  (m.list || []).forEach(function (c) {
    const hit = (m.ops || []).some(function (o) { return o && o.code === c.code; });
    if (!hit) return;
    if (floorPrice === 0 || c.price < floorPrice) floorPrice = c.price;
  });
  if (floorPrice === 0) {
    floorPrice = (m.list || []).reduce(function (a, c) {
      return (a === 0 || c.price < a) ? c.price : a;
    }, 0);
  }
  const dust = (now > 0 && floorPrice > 0 && now < floorPrice) ? '（买不满一股的零头）' : '';
  lines.push('· 净收入 ' + (diff >= 0 ? '+' : '−') + fmtAmount(Math.abs(diff)) + ' CR（余额 '
    + fmtAmount(before) + ' → ' + fmtAmount(now) + '）' + dust);
  return lines.join('\n');
}
/* ====================== 自动结算去重 ====================== */
let stockLastRaw = '';
/* 认领表挂在页面对象上：同一楼层的多个事件（消息事件 + 生成结束）只结算一次。 */
const stockSeenHost = (function () {
  try { return stWin() || {}; } catch (e) { return {}; }
})();
const stockAutoSeen = stockSeenHost.__zbStockAutoSeen || (stockSeenHost.__zbStockAutoSeen = {});

function stockLastAi() {
  try {
    const W = stWin();
    const ctx = (typeof SillyTavern !== 'undefined' && SillyTavern.getContext)
      ? SillyTavern.getContext()
      : (W && W.SillyTavern && W.SillyTavern.getContext ? W.SillyTavern.getContext() : null);
    const chat = (ctx && ctx.chat) || [];
    for (let i = chat.length - 1; i >= 0; i -= 1) {
      const msg = chat[i];
      if (!msg || msg.is_user || msg.is_system) continue;
      return { id: i, text: String(msg.mes || '') };
    }
  } catch(e){ swallow('noisy', '读取聊天', e); }
  return { id: null, text: '' };
}

function stockAiKey(last) {
  const t = String((last && last.text) || '');
  return String(last && last.id) + '|' + t.length + '|' + t.slice(-24);
}

function stockAutoMark(key) { if (key) stockAutoSeen[key] = Date.now(); }
function stockAutoUnmark(key) { if (key) delete stockAutoSeen[key]; }

/* ====================== 重置 / 模式 / 结算 ====================== */
function stockReset(mode) {
  const keep = stockModeKey(mode == null ? stockModeKey(readMarket().mode) : mode);
  try { setVar('chat', VAR_STOCKS, null); } catch(e){ swallow('invariant', '写入存储', e); }
  try { setVar('chat', VAR_FX, null); } catch(e){ swallow('invariant', '写入存储', e); }
  stockSetCash(DEFAULT_MONEY);
  const m = readMarket();
  m.mode = keep;
  m.news = [{
    ts: Date.now(), round: 0, code: '', pct: 0,
    title: '【开市】', text: '交易所重新开市：旧行情与持仓全部作废，资金回到开局的一笔', t: '',
  }];
  m.cash0 = DEFAULT_MONEY;
  writeMarket(m);
  return stockState();
}

function setStockMode(mode) {
  const key = String(mode || '');
  if (!STOCK_MODES[key]) {
    return { ok: false, msg: '没有这个市场模式：' + key + '（可选 ' + Object.keys(STOCK_MODES).join(' / ') + '）' };
  }
  const m = readMarket();
  const from = stockModeDef(m.mode);
  const to = STOCK_MODES[key];
  if (from.key === to.key) return { ok: true, same: true, msg: '已经是' + to.name + '模式了', state: stockState() };
  m.mode = to.key;
  m.news.unshift({
    ts: Date.now(), round: m.round, code: '', pct: 0,
    title: '【切换】', text: '市场风格切换：「' + from.name + '」→「' + to.name + '」（' + to.blurb + '）',
    t: m.date || '',
  });
  m.news = m.news.slice(0, 20);
  writeMarket(m);
  try { emitPanelRefresh(); } catch(e){ swallow('noisy', '刷新界面', e); }
  return {
    ok: true, from: from.key, to: to.key,
    msg: '已切到' + to.name + '模式（' + to.tag + '）：波动 ' + to.volMultiplier + 'x，'
      + '假新闻 ' + Math.round(to.fakeNewsChance * 100) + '%，崩盘线 ' + to.slaaneshCrashThreshold,
    state: stockState(),
  };
}

function setStockAuto(on) {
  const S = readSettings();
  S.stockAuto = on !== false;
  writeSettings(S);
  return S.stockAuto;
}

/** 兼容旧接口：每轮自动推进一根 K 线。 */
function stockAutoTick() {
  const S = readSettings();
  if (S.stockAuto === false) return { ok: false, msg: '自动更新已关闭' };
  return stockTick();
}

const STOCK_TEXT_DEFAULT = '该回合<user>在招募书股市的最终操作，仅为说明用途，禁止在正文中出现相关内容。' + "\n" + '{chg}';

function stockTextTpl() {
  const t = readSettings().stockText;
  return typeof t === 'string' && t.trim() ? t : STOCK_TEXT_DEFAULT;
}

function setStockTextTpl(t) {
  const S = readSettings();
  const v = String(t == null ? '' : t);
  S.stockText = v.trim() ? v.slice(0, 2000) : '';
  writeSettings(S);
  return stockTextTpl();
}

function stockTextFill(tpl, st) {
  const s = st || stockState();
  const t = (tpl == null || tpl === '') ? stockTextTpl() : String(tpl);
  const flow = Math.round(Number(s.flow || 0) * 100) / 100;
  const money = s.money == null ? stockCash() : s.money;
  const chg = s.chgText == null ? stockChangeText(readMarket(), money) : s.chgText;
  const value = s.value == null ? 0 : s.value;
  const map = {
    ops: s.opsText == null ? stockOpsText(s.ops) : s.opsText,
    steps: s.opsText == null ? stockOpsText(s.ops) : s.opsText,
    chg: chg,
    change: chg,
    invest: fmtMoney(Math.abs(flow)),
    flow: (flow < 0 ? '−' : '') + fmtMoney(Math.abs(flow)),
    verb: flow < 0 ? '取出' : '投入',
    balance: fmtAmount(money),
    money: fmtAmount(money),
    cash: fmtAmount(money),
    value: fmtAmount(value),
    held: String(s.held == null ? 0 : s.held),
    pnl: (s.pnl < 0 ? '−' : '') + fmtMoney(Math.abs(Number(s.pnl || 0))),
    debt: fmtMoney(Number(s.debt || 0)),
    round: String(s.round || 0),
    date: s.date || '（未记录）',
    user: personaName(),
  };
  const out = t.replace(/\{(ops|steps|chg|change|invest|flow|verb|balance|money|cash|value|held|pnl|debt|round|date|user)\}/gi, function (m, k) {
    const v = map[String(k).toLowerCase()];
    return v == null ? m : v;
  });
  if (!/\{(ops|steps|chg|change)\}/i.test(t)) return out.replace(/\s+$/, '') + '\n' + chg;
  return out;
}

function stockSettle(opt) {
  const o = opt || {};
  const s = stockState();
  const text = stockTextFill(o.tpl, s);
  let key = '';
  try { key = briefKey(briefState().order); } catch (e) { key = ''; }
  return { ok: true, text: text, via: 'brief', key: key, flow: s.flow, money: s.cash, round: s.round };
}

function stockSettleSend(opt) {
  const r = stockSettle(opt);
  return Object.assign({}, r, { sent: false, msg: '本回合股市结算已并入编制摘要，不再单独发送' });
}

function personaName() {
  try {
    if (typeof SillyTavern !== 'undefined' && SillyTavern.getContext) {
      const c = SillyTavern.getContext();
      if (c && c.name1) return String(c.name1);
    }
  } catch(e){ swallow('noisy', '取宿主上下文', e); }
  try {
    const W = stWin();
    if (W) {
      if (W.SillyTavern && W.SillyTavern.getContext) {
        const c = W.SillyTavern.getContext();
        if (c && c.name1) return String(c.name1);
      }
      if (W.name1) return String(W.name1);
    }
  } catch(e){ swallow('noisy', '取宿主上下文', e); }
  return '{{user}}';
}

const SPERM_TEXT_DEFAULT = '{user}提交榨精贷款并被秒批审核，招募书余额+1亿,下一轮剧情强制为：'
  + '当天晚上，2名貌美的暗精与高精小姐姐从传送门传送到{user}房间联合榨精；榨精就是还款';

/** 当前生效的贷款文案（可在面板里改，存在脚本设置里）。 */
function spermLoanText() {
  let tpl = SPERM_TEXT_DEFAULT;
  try {
    const S = readSettings();
    if (S && typeof S.loanText === 'string' && S.loanText.trim()) tpl = S.loanText;
  } catch(e){ swallow('invariant', '读写设置', e); }
  return tpl.replace(/\{user\}|\{\{user\}\}|<user>/gi, personaName());
}

function setSpermLoanText(t) {
  const S = readSettings();
  S.loanText = String(t == null ? '' : t).slice(0, 2000);
  writeSettings(S);
  return spermLoanText();
}

/** 借一个亿，然后把这段强制剧情填进输入框发出去。 */
async function spermLoanAndSend() {
  const r = Engine.spermLoan();
  if (!r.ok) return r;
  const sent = await fillAndSend(r.text);
  return Object.assign({}, r, { sent: sent });
}
