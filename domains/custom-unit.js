/* ====================== 个人定制（自定义单位工坊 · v6.8.0） ======================
   全题材自定义兵种工坊（取代旧版 40K 专用 15 栏填表器）：
   - 最多 12 个自建单位槽位，自动兼容继承 v1（40K 15 栏）老存档；
   - 7 种题材风味 + 5 档编制量级 + 8 档精英度评级（常备→终焉） + 7 类战术定位 + 自由增删武装特性词条；
   - 九维面板按精英度系数 K 与定位/词条生成，单体战力与招募档案统一走「进攻分(OFF) × 生存分(DEF)」公式，支持手动覆写；
   - 横向联动「专属枪械」「亚空间星球」配装，接入共用世界书蓝灯常驻同步与全局测试模式。 */
const VAR_UNITS = 'zb_units';
const VAR_UNITS_SAVED = 'zb_units_saved';
const UNIT_VER = 2;
const UNITS_MAX = 12;
const UNIT_NAME_MAX = 28;
const UNIT_ORIGIN_MAX = 28;
const UNIT_CRY_MAX = 32;
const UNIT_TEXT_MAX = 600;
const UNIT_TAG_MAX = 12;
const UNIT_TAG_NAME_MAX = 24;
const UNIT_TAG_DESC_MAX = 120;
const UNIT_ROLES_MAX = 2;

const UNIT_THEMES = [
  { id: 'any', name: '泛次元 / 通用' },
  { id: 'fantasy', name: '剑与魔法' },
  { id: 'xianxia', name: '东方玄幻' },
  { id: 'cyber', name: '赛博科幻' },
  { id: 'warhammer', name: '战锤星海' },
  { id: 'modern', name: '现代特战' },
  { id: 'abyss', name: '深渊奇诡' },
];

const UNIT_SCALES = [
  { id: 'hero', name: '独立英雄 / 强敌', sub: '1 人单体', basePower: 1504, basePrice: 45000,
    baseStats: { 火力: 2000, 力量: 16, 体质: 18, 速度: 18, 护甲: 30, 反应: 18, 感知: 18, 意志: 18, 智力: 16 } },
  { id: 'squad', name: '精锐特遣班', sub: '3~8 人小队', basePower: 966, basePrice: 30000,
    baseStats: { 火力: 1800, 力量: 12, 体质: 13, 速度: 12, 护甲: 25, 反应: 13, 感知: 13, 意志: 13, 智力: 11 } },
  { id: 'company', name: '建制战团 / 连队', sub: '20~50 人集群', basePower: 2496, basePrice: 75000,
    baseStats: { 火力: 3200, 力量: 18, 体质: 20, 速度: 15, 护甲: 45, 反应: 15, 感知: 16, 意志: 18, 智力: 14 } },
  { id: 'mech', name: '战车 / 巨兽 / 机甲', sub: '重型平台', basePower: 11620, basePrice: 120000,
    baseStats: { 火力: 6000, 力量: 45, 体质: 50, 速度: 18, 护甲: 150, 反应: 15, 感知: 18, 意志: 20, 智力: 16 } },
  { id: 'colossus', name: '决战巨构 / 泰坦', sub: '战略级单位', basePower: 117340, basePrice: 420000,
    baseStats: { 火力: 24000, 力量: 160, 体质: 180, 速度: 12, 护甲: 400, 反应: 12, 感知: 24, 意志: 35, 智力: 28 } },
];

const UNIT_TIERS = [
  { id: 't1', name: '常备', k: 1, priceMult: 1, hint: 'K=1 · 常规常备战力 / 普通成年个体' },
  { id: 't2', name: '精锐', k: 3, priceMult: 3, hint: 'K=3 · 精锐骨干 / 老练超凡个体' },
  { id: 't3', name: '王牌', k: 8, priceMult: 8, hint: 'K=8 · 军团王牌 / 战场核心战力' },
  { id: 't4', name: '史诗', k: 25, priceMult: 25, hint: 'K=25 · 史诗强者 / 战略级单兵威慑' },
  { id: 't5', name: '神话', k: 100, priceMult: 100, hint: 'K=100 · 神话伟力 / 单兵匹敌重装集团军' },
  { id: 't6', name: '灾厄', k: 500, priceMult: 500, hint: 'K=500 · 移动灾厄 / 覆灭城邦与战区级' },
  { id: 't7', name: '禁忌', k: 2500, priceMult: 2500, hint: 'K=2500 · 禁忌存在 / 大陆与地壳改变级' },
  { id: 't8', name: '终焉', k: 10000, priceMult: 10000, hint: 'K=10000 · 终焉级 / 行星生态与法则级' },
];

const UNIT_ROLES = [
  { id: 'tank', name: '抗线盾卫' },
  { id: 'ranged', name: '火力压制' },
  { id: 'vanguard', name: '突击攻坚' },
  { id: 'assassin', name: '斩首渗透' },
  { id: 'caster', name: '灵能·法术' },
  { id: 'support', name: '指挥·协同' },
  { id: 'siege', name: '攻城·反甲' },
];

/* 精选 28 条跨题材代表性词条（含 40K 精选词条），供随手点选，也可无限手填替换 */
const UNIT_POOL_TAGS = [
  { id: 'wh_bolter', t: 'warhammer', name: '爆弹枪与链锯剑', desc: '大口径爆燃突击火力与高转速破甲肉搏武装' },
  { id: 'wh_ceramite', t: 'warhammer', name: '陶钢动力装甲', desc: '全封闭抗弹陶瓷护甲与维生伺服骨骼' },
  { id: 'wh_plasma', t: 'warhammer', name: '等离子与热熔武器', desc: '高能过载射流，专司熔穿重装甲与巨型构造体' },
  { id: 'wh_warp', t: 'warhammer', name: '亚空间灵能与信仰光环', desc: '引导灵魂闪电、预言偏折或狂热护佑战阵' },
  { id: 'wh_gauss', t: 'warhammer', name: '高斯分解与活体再生', desc: '分子剥皮光束打击，战损躯壳原地重组复苏' },
  { id: 'wh_swarm', t: 'warhammer', name: '突触狂潮意志', desc: '群体无畏同步协同，越是混战攻势越凶猛' },

  { id: 'fan_holy', t: 'fantasy', name: '圣光咏唱与魔力障壁', desc: '咏唱神术重构防线并偏折物理与元素冲击' },
  { id: 'fan_dragon', t: 'fantasy', name: '龙炎吐息与破阵骑枪', desc: '高速重甲冲锋同时伴随范围灼烧打击' },
  { id: 'fan_necro', t: 'fantasy', name: '禁忌死灵复生术', desc: '将战死残骸就地拉起为不灭亡灵继续参战' },
  { id: 'fan_mythril', t: 'fantasy', name: '秘银附魔破魔兵装', desc: '镌刻符文的锋刃，大幅提高对魔抗护盾与甲壳穿透力' },

  { id: 'xx_sword', t: 'xianxia', name: '御剑剑阵与护体罡气', desc: '飞剑凌空齐射并生成周天自动反震气罩' },
  { id: 'xx_thunder', t: 'xianxia', name: '引雷大阵与回元丹药', desc: '呼唤天雷范围轰杀，战间隙快速补全真元气血' },
  { id: 'xx_demon', t: 'xianxia', name: '血煞吞噬魔功', desc: '每击溃敌阵即掠夺精气临时拔高修为与凶威' },

  { id: 'cy_sandevistan', t: 'cyber', name: '斯安威斯坦神经超频', desc: '短时极限加速反射神经，实现残影级绕后绝杀' },
  { id: 'cy_cloak', t: 'cyber', name: '光学迷彩与电磁脉冲', desc: '热光学隐形潜入并释放瘫痪电子系统的 EMP 冲击' },
  { id: 'cy_nanite', t: 'cyber', name: '纳米蜂群自愈装甲', desc: '内置纳米维修单元，受损瞬间快速缝合装甲与器官' },
  { id: 'cy_railgun', t: 'cyber', name: '轨道磁轨贯通阵列', desc: '超音速电磁弹丸贯穿掩体与载具装甲板' },

  { id: 'mod_nvg', t: 'modern', name: '全天候热成像夜战协同', desc: '无视黑夜烟幕的高精度点射与数据链实时共享' },
  { id: 'mod_airdrop', t: 'modern', name: '外骨骼与战术机降', desc: '全地形高负荷机动，支持低空伞降与闪电破门' },
  { id: 'mod_drone', t: 'modern', name: '蜂群无人机侦察打击', desc: '自动滞空索敌标定并投放自杀式巡飞弹药' },

  { id: 'ab_whisper', t: 'abyss', name: '不可名状精神低语', desc: '持续侵蚀敌军理智与士气，令脆弱个体陷入混乱' },
  { id: 'ab_acid', t: 'abyss', name: '血肉畸变与强酸溶蚀', desc: '异化肢体疯狂反扑并喷溅溶解金属护甲的体液' },
  { id: 'ab_blink', t: 'abyss', name: '维度折跃突袭', desc: '无视地形阻挡自阴影裂缝中突然闪现接敌' },

  { id: 'any_mortal', t: 'any', name: '真实伤害穿透', desc: '核心攻击可绕过常规护甲与偏折护盾直接造成毁伤' },
  { id: 'any_fearless', t: 'any', name: '钢铁无畏意志', desc: '绝对服从且免疫恐慌、溃逃与精神动摇' },
  { id: 'any_guard', t: 'any', name: '战术护卫协议', desc: '自动优先拦截指向友方统帅或后排脆皮的致命一击' },
  { id: 'any_artillery', t: 'any', name: '超视距曲射洗地', desc: '在敌方交火视野外提前倾泻覆盖弹幕压制阵地' },
  { id: 'any_cheap', t: 'any', name: '快速动员消耗编制', desc: '极简战备流程，适合高频补充与高强度拉锯消耗' },
];

const UNIT_PRESETS = [
  {
    id: 'pre_fantasy', name: '圣辉银月骑士团', theme: 'fantasy', scale: 'company', tier: 't3',
    origin: '银月圣殿议会', roles: ['vanguard', 'tank'],
    cry: '以银月之辉，涤净尘世长夜！',
    bio: '身着秘银板甲与光辉披风的精锐骑士战团，擅长重装冲锋并随军咏唱圣光障壁。',
    tags: ['圣光咏唱与魔力障壁', '龙炎吐息与破阵骑枪', '秘银附魔破魔兵装', '钢铁无畏意志'],
  },
  {
    id: 'pre_xianxia', name: '青云御剑卫', theme: 'xianxia', scale: 'squad', tier: 't3',
    origin: '东洲青云仙宗', roles: ['ranged', 'caster'],
    cry: '万剑归宗，诛邪避易！',
    bio: '由内门剑修结成的五人小队，以飞剑结阵远近兼修，阵起之时风雷相随。',
    tags: ['御剑剑阵与护体罡气', '引雷大阵与回元丹药', '钢铁无畏意志'],
  },
  {
    id: 'pre_cyber', name: '夜之城暴恐特勤组', theme: 'cyber', scale: 'squad', tier: 't2',
    origin: '新美利坚联合安保部', roles: ['assassin', 'vanguard'],
    cry: '目标已锁死，清除倒计时三秒。',
    bio: '全员军用级满装赛博义体改造，专治失控赛博精神病与高危企业武装的突击班。',
    tags: ['斯安威斯坦神经超频', '光学迷彩与电磁脉冲', '纳米蜂群自愈装甲'],
  },
  {
    id: 'pre_warhammer', name: '阿斯塔特老兵突击班', theme: 'warhammer', scale: 'squad', tier: 't3',
    origin: '极限星域某战团连队', roles: ['vanguard', 'tank'],
    cry: '为了神圣泰拉与人类疆域！',
    bio: '历经百年星海征战的基因强化重甲老兵，手持爆弹枪与动力武装突入最烈战火。',
    tags: ['爆弹枪与链锯剑', '陶钢动力装甲', '等离子与热熔武器', '钢铁无畏意志'],
  },
  {
    id: 'pre_modern', name: '幽灵低空特战排', theme: 'modern', scale: 'squad', tier: 't2',
    origin: '联合战术特种司令部', roles: ['assassin', 'support'],
    cry: '静默接敌，零失误清场。',
    bio: '配属外骨骼与蜂群无人机的全天候特种部队，擅长夜间纵深破袭与精准引导打击。',
    tags: ['全天候热成像夜战协同', '外骨骼与战术机降', '蜂群无人机侦察打击'],
  },
  {
    id: 'pre_abyss', name: '深渊低语行者', theme: 'abyss', scale: 'hero', tier: 't4',
    origin: '无名裂隙外环', roles: ['caster', 'assassin'],
    cry: '凝视深渊者，终为余音所缚……',
    bio: '自虚空裂隙踏出的独行异端个体，擅长穿过空间死角收割敌方中枢并散布混乱。',
    tags: ['不可名状精神低语', '维度折跃突袭', '真实伤害穿透'],
  },
];

/* v1（40K 15 栏）老存档迁移翻译表：确保升级后老单位词条无损转入标签列表 */
const UNIT_V1_LABELS = {
  astartes: '阿斯塔特修会', guard: '星界军', mechanicus: '机械修会', sororitas: '战斗修女',
  custodes: '帝皇禁军', inquisition: '异端审判庭', imperial_knight: '帝国骑士家族',
  csm: '混沌星际战士', khorne: '恐虐狂战群', tzeentch: '奸奇千子', nurgle: '纳垢死亡守卫',
  slaanesh: '色孽欢愉军', dark_mech: '黑暗机械教', craftworld: '方舟灵族', drukhari: '科摩罗暗灵族',
  harlequin: '丑角剧团', goff: '戈夫兽人', badmoon: '恶月兽人', royal_court: '死灵王庭',
  legion: '死灵不朽者', fire_caste: '钛帝国火氏族', swarm: '泰伦虫海', synapse: '泰伦突触节点',
  astartes_gene: '阿斯塔特基因体魄', cyborg: '重度机械义体', living_metal: '活体金属躯壳',
  warp_entity: '亚空间能量实体', wraithbone: '灵骨构造体', fungus: '绿皮真菌共生体', chitin: '泰伦生物甲壳',
  flak: '防弹护甲', carapace: '甲壳护甲', power_armor: '陶钢动力装甲', terminator: '终结者重甲',
  auramite: '禁军金甲', rune_armor: '灵族符文甲', xv_armor: 'XV 战斗装甲', living_shell: '活体金属外壳',
  iron_halo: '铁光环偏折力场', storm_shield: '风暴盾', holo_field: '全息力场',
  quantum_shield: '量子偏折盾', waaagh_field: '俺寻思力场', warp_boon: '亚空间恶魔豁免',
  lasgun: '帝国激光枪', hellgun: '地狱激光枪', bolter: '爆弹枪', storm_bolter: '风暴爆弹枪',
  plasma: '等离子枪炮', melta: '热熔枪炮', lascannon: '激光炮', flamer: '火焰喷射器',
  shuriken: '星镖弹射器', pulse: '钛帝国脉冲步枪', gauss: '高斯剥皮枪', shoota: '兽人达卡枪',
  chainsword: '链锯剑', power_sword: '动力剑戟', power_fist: '动力拳套', thunder_hammer: '雷霆锤',
  choppa: '兽人砍刀', hyperphase: '超相位剑', rending_claw: '泰伦撕裂利爪', khorne_axe: '恐虐链锯斧',
  jump: '跳跃背包', hover: '反重力悬浮', teleport: '传送阵列空降', drop_pod: '空投舱突击',
  ap: '高穿甲破甲', mortal: '真实致命伤', blast: '范围爆破', fearless: '星际战士级无畏',
  reanimation: '死灵重组协议', mob_rule: '兽人暴民法则',
};

let UNIT_WB_DB = [];
let UNIT_WB_BOOKS = [];
let UNIT_WB_PRESETS = [];
let UNIT_WB_SYNC_T = null;

function unitThemeDef(id) {
  const k = clean(id);
  for (let i = 0; i < UNIT_THEMES.length; i += 1) if (UNIT_THEMES[i].id === k) return UNIT_THEMES[i];
  return UNIT_THEMES[0];
}
function unitScaleDef(id) {
  const k = clean(id);
  for (let i = 0; i < UNIT_SCALES.length; i += 1) if (UNIT_SCALES[i].id === k) return UNIT_SCALES[i];
  return UNIT_SCALES[1];
}
function unitTierDef(id) {
  const k = clean(id);
  for (let i = 0; i < UNIT_TIERS.length; i += 1) if (UNIT_TIERS[i].id === k) return UNIT_TIERS[i];
  return UNIT_TIERS[1];
}
function unitRoleDef(id) {
  const k = clean(id);
  for (let i = 0; i < UNIT_ROLES.length; i += 1) if (UNIT_ROLES[i].id === k) return UNIT_ROLES[i];
  return null;
}

/* ---------- 战力与单价计算（统一 OFF×DEF 公式 + 手动覆写 + 神国九维战争赐福） ---------- */
function unitBaseStats9(u) {
  const obj = u || {};
  const sc = unitScaleDef(obj.scale);
  const tr = unitTierDef(obj.tier);
  const kMult = Number(tr && tr.k) || 1;
  const seed = (sc && sc.baseStats) || UNIT_SCALES[1].baseStats;
  const mults = { 火力: 1, 力量: 1, 体质: 1, 速度: 1, 护甲: 1, 反应: 1, 感知: 1, 意志: 1, 智力: 1 };
  const roles = Array.isArray(obj.roles) ? obj.roles : [];
  roles.forEach(function (rk) {
    if (rk === 'ranged') { mults['火力'] *= 1.35; mults['感知'] *= 1.2; }
    else if (rk === 'tank') { mults['体质'] *= 1.25; mults['护甲'] *= 1.35; }
    else if (rk === 'vanguard') { mults['力量'] *= 1.3; mults['速度'] *= 1.2; }
    else if (rk === 'assassin') { mults['速度'] *= 1.3; mults['反应'] *= 1.3; mults['感知'] *= 1.15; }
    else if (rk === 'caster') { mults['智力'] *= 1.3; mults['意志'] *= 1.25; mults['火力'] *= 1.15; }
    else if (rk === 'support') { mults['意志'] *= 1.25; mults['智力'] *= 1.25; }
    else if (rk === 'siege') { mults['火力'] *= 1.35; mults['力量'] *= 1.25; }
  });
  const tags = Array.isArray(obj.tags) ? obj.tags : [];
  const linkStat = (obj.linkGun ? 0.072 : 0) + (obj.linkGaia ? 0.072 : 0);
  const statTagMult = 1 + Math.min(tags.length, UNIT_TAG_MAX) * 0.06 + linkStat;
  const out = {};
  STAT_ORDER.forEach(function (key) {
    const base = Number(seed[key]) || 10;
    out[key] = Math.max(0, Math.round(base * kMult * mults[key] * statTagMult));
  });
  return out;
}

function unitCalc(u) {
  const obj = u || {};
  const sc = unitScaleDef(obj.scale);
  const tr = unitTierDef(obj.tier);
  const tags = Array.isArray(obj.tags) ? obj.tags : [];
  const linkBonus = (obj.linkGun ? 0.15 : 0) + (obj.linkGaia ? 0.15 : 0);
  const tagMult = 1 + Math.min(tags.length, UNIT_TAG_MAX) * 0.12 + linkBonus;

  const baseStats = unitBaseStats9(obj);
  const autoPower = typeof calcUnitPower === 'function' ? calcUnitPower(baseStats) : 0;
  const autoPrice = Math.max(1000, Math.round((sc.basePrice * (tr.priceMult || 1) * tagMult) / 100) * 100);

  const hasMPow = obj.powerManual !== null && obj.powerManual !== undefined && obj.powerManual !== '' && isFinite(Number(obj.powerManual)) && Number(obj.powerManual) >= 0;
  const hasMPrice = obj.priceManual !== null && obj.priceManual !== undefined && obj.priceManual !== '' && isFinite(Number(obj.priceManual)) && Number(obj.priceManual) >= 0;

  const basePower = hasMPow ? Math.floor(Number(obj.powerManual)) : autoPower;
  const price = hasMPrice ? Math.floor(Number(obj.priceManual)) : autoPrice;
  const applied = typeof gaiaWarApplyStats === 'function'
    ? gaiaWarApplyStats(baseStats, basePower)
    : { basePower: autoPower, power: autoPower, stats: baseStats, bonusMap: {}, totalLv: 0, avgMult: 1 };

  let finalPower = applied.power;
  if (hasMPow) {
    if (applied.totalLv > 0) {
      const ratio = applied.basePower > 0 ? (applied.power / applied.basePower) : applied.avgMult;
      finalPower = Math.round(basePower * ratio);
    } else {
      finalPower = basePower;
    }
  }
  const bd = typeof calcUnitPowerBreakdown === 'function'
    ? calcUnitPowerBreakdown(applied.stats)
    : { off: 0, def: 0, mainDpm: 0, dps: 0, power: finalPower };

  return {
    autoPower: autoPower,
    autoPrice: autoPrice,
    basePower: basePower,
    power: finalPower,
    price: price,
    off: bd.off,
    def: bd.def,
    mainDpm: bd.mainDpm,
    dps: bd.dps,
    baseStats: baseStats,
    stats: applied.stats,
    warBonus: applied.bonusMap,
    warPct: basePower > 0 ? Math.max(0, Math.round(((finalPower - basePower) / basePower) * 100)) : 0,
    powerOverride: hasMPow,
    priceOverride: hasMPrice,
  };
}

function customUnitDef(name) {
  const nm = clean(name);
  if (!nm) return null;
  try {
    const root = unitRoot();
    for (let i = 0; i < root.list.length; i += 1) {
      if (root.list[i] && root.list[i].name === nm) return root.list[i];
    }
  } catch (e) { swallow('noisy', '自定义单位', e); }
  return null;
}

function customUnitPrice(target) {
  const u = (target && typeof target === 'object') ? target : customUnitDef(target);
  if (!u) return CUSTOM_UNIT_PRICE;
  return unitCalc(u).price;
}

function customUnitPower(target) {
  const u = (target && typeof target === 'object') ? target : customUnitDef(target);
  if (!u) return 0;
  return unitCalc(u).power;
}

/* ---------- 横向联动摘要（专属枪械 / 亚空间星球） ---------- */
function unitGunLinkInfo() {
  try {
    if (typeof gunRead !== 'function' || typeof gunReady !== 'function') return { ready: false, name: '', line: '' };
    const g = gunRead();
    if (!gunReady(g)) return { ready: false, name: '', line: '' };
    const cat = typeof gunCatDef === 'function' ? gunCatDef(g.cat).name : '';
    const ammo = typeof gunAmmoDef === 'function' ? gunAmmoDef(g.ammo) : null;
    const parts = [g.name, cat, ammo ? (ammo.code + ' ' + ammo.name) : ''].filter(Boolean);
    return { ready: true, name: g.name, line: '配发制式专属枪械「' + parts.join(' · ') + '」' };
  } catch (e) { return { ready: false, name: '', line: '' }; }
}

function unitGaiaLinkInfo() {
  try {
    if (typeof readGaia !== 'function' || typeof gaiaNamed !== 'function') return { ready: false, name: '', line: '' };
    const g = readGaia();
    if (!gaiaNamed(g)) return { ready: false, name: '', line: '' };
    const dead = g.planet === 'dead';
    const label = dead ? '天体要塞直属机械/轨道协防序列' : '亚空间神国圣域直属卫戍序列';
    return { ready: true, name: g.name, line: '隶属亚空间行星「' + g.name + '」' + label };
  } catch (e) { return { ready: false, name: '', line: '' }; }
}

/* ---------- 数据结构与 v1 无损兼容升级 ---------- */
function unitBlank() {
  return {
    id: '',
    name: '',
    origin: '',
    cry: '',
    bio: '',
    theme: 'any',
    scale: 'squad',
    tier: 't2',
    roles: [],
    tags: [],
    linkGun: false,
    linkGaia: false,
    priceManual: null,
    powerManual: null,
    wbSync: false,
  };
}

function unitRootDefault() {
  return { v: UNIT_VER, list: [], cur: '', nextId: 1 };
}

function unitTagNorm(raw) {
  if (!raw) return null;
  if (typeof raw === 'string') {
    const nm = clean(raw).slice(0, UNIT_TAG_NAME_MAX);
    return nm ? { name: nm, desc: '' } : null;
  }
  if (typeof raw === 'object') {
    const nm = clean(raw.name || raw.label || raw.title).slice(0, UNIT_TAG_NAME_MAX);
    const ds = clean(raw.desc || raw.note || raw.effect).slice(0, UNIT_TAG_DESC_MAX);
    return nm ? { name: nm, desc: ds } : null;
  }
  return null;
}

function unitMigrateV1(raw) {
  const u = unitBlank();
  u.id = clean(raw.id).slice(0, 24);
  u.name = clean(raw.name).slice(0, UNIT_NAME_MAX);
  u.origin = clean(raw.origin).slice(0, UNIT_ORIGIN_MAX);
  u.bio = clean(raw.bio).slice(0, UNIT_TEXT_MAX);
  u.cry = clean(raw.cry).slice(0, UNIT_CRY_MAX);

  const f = raw.f || {};
  const fac = clean(f.faction && f.faction.sel);
  u.theme = (fac && fac !== 'cus') ? 'warhammer' : 'any';
  const sc = clean(f.scale && f.scale.sel);
  if (sc === 'hero') u.scale = 'hero';
  else if (sc === 'horde') u.scale = 'company';
  else if (sc === 'light_mech' || sc === 'vehicle' || sc === 'monster') u.scale = 'mech';
  else if (sc === 'titan') u.scale = 'colossus';
  else u.scale = 'squad';
  u.tier = (sc === 'hero' || sc === 'titan') ? 't3' : 't2';

  const roleMap = { hq: 'support', battleline: 'tank', elites: 'vanguard', fast_attack: 'assassin', heavy_support: 'ranged', transport: 'support', lord_of_war: 'siege', assassin: 'assassin', fortification: 'tank' };
  const rSrc = (f.role && Array.isArray(f.role.sel)) ? f.role.sel : [];
  rSrc.forEach(function (id) {
    const nr = roleMap[id];
    if (nr && u.roles.indexOf(nr) < 0 && u.roles.length < UNIT_ROLES_MAX) u.roles.push(nr);
  });

  const tagSeen = {};
  ['sub', 'body', 'armorPhys', 'armorField', 'ranged', 'melee', 'mobility', 'traits', 'psy', 'morale'].forEach(function (k) {
    const g = f[k];
    if (!g || typeof g !== 'object') return;
    const ids = Array.isArray(g.sel) ? g.sel : (g.sel ? [g.sel] : []);
    ids.forEach(function (id) {
      if (!id || id === 'none' || id === 'custom') return;
      const lbl = UNIT_V1_LABELS[id] || id;
      if (lbl && !tagSeen[lbl] && u.tags.length < UNIT_TAG_MAX) {
        tagSeen[lbl] = 1;
        u.tags.push({ name: lbl.slice(0, UNIT_TAG_NAME_MAX), desc: '' });
      }
    });
    const tx = clean(g.txt).slice(0, UNIT_TAG_NAME_MAX);
    if (tx && !tagSeen[tx] && u.tags.length < UNIT_TAG_MAX) {
      tagSeen[tx] = 1;
      u.tags.push({ name: tx, desc: '' });
    }
  });
  return u;
}

function unitNorm(raw) {
  if (!raw || typeof raw !== 'object') return unitBlank();
  if (raw.f && typeof raw.f === 'object' && !raw.tags && !raw.theme) {
    return unitMigrateV1(raw);
  }
  const u = unitBlank();
  u.id = clean(raw.id).slice(0, 24);
  u.name = clean(raw.name).slice(0, UNIT_NAME_MAX);
  u.origin = clean(raw.origin).slice(0, UNIT_ORIGIN_MAX);
  u.cry = clean(raw.cry).slice(0, UNIT_CRY_MAX);
  u.bio = clean(raw.bio).slice(0, UNIT_TEXT_MAX);

  const th = clean(raw.theme);
  u.theme = UNIT_THEMES.some(function (x) { return x.id === th; }) ? th : 'any';
  const sc = clean(raw.scale);
  u.scale = UNIT_SCALES.some(function (x) { return x.id === sc; }) ? sc : 'squad';
  const tr = clean(raw.tier);
  u.tier = UNIT_TIERS.some(function (x) { return x.id === tr; }) ? tr : 't2';

  const roles = Array.isArray(raw.roles) ? raw.roles : [];
  roles.forEach(function (r) {
    const rk = clean(r);
    if (unitRoleDef(rk) && u.roles.indexOf(rk) < 0 && u.roles.length < UNIT_ROLES_MAX) u.roles.push(rk);
  });

  const seenTag = {};
  (Array.isArray(raw.tags) ? raw.tags : []).forEach(function (t) {
    if (u.tags.length >= UNIT_TAG_MAX) return;
    const tg = unitTagNorm(t);
    if (tg && !seenTag[tg.name]) { seenTag[tg.name] = 1; u.tags.push(tg); }
  });

  u.linkGun = !!raw.linkGun;
  u.linkGaia = !!raw.linkGaia;
  u.wbSync = !!raw.wbSync;

  const pm = raw.priceManual;
  u.priceManual = (pm !== null && pm !== undefined && pm !== '' && isFinite(Number(pm)) && Number(pm) >= 0)
    ? Math.floor(Number(pm)) : null;
  const wm = raw.powerManual;
  u.powerManual = (wm !== null && wm !== undefined && wm !== '' && isFinite(Number(wm)) && Number(wm) >= 0)
    ? Math.floor(Number(wm)) : null;
  return u;
}

function unitRoot() {
  const out = unitRootDefault();
  let raw = null;
  try { raw = getVariables({ type: 'chat' })[VAR_UNITS]; } catch (e) { raw = null; }
  if (!raw || typeof raw !== 'object') {
    const u0 = unitBlank();
    u0.id = 'u1';
    out.list = [u0];
    out.cur = 'u1';
    out.nextId = 2;
    return out;
  }
  const list = Array.isArray(raw.list) ? raw.list : [];
  const seen = {};
  list.forEach(function (x) {
    if (out.list.length >= UNITS_MAX) return;
    const u = unitNorm(x);
    if (!u.id || seen[u.id]) return;
    seen[u.id] = 1;
    out.list.push(u);
  });
  out.nextId = Math.max(1, Number(raw.nextId) || 1);
  if (!out.list.length) {
    const u = unitBlank();
    u.id = 'u' + (out.nextId++);
    out.list.push(u);
  }
  out.cur = clean(raw.cur);
  const hit = out.list.filter(function (u) { return u.id === out.cur; })[0];
  out.cur = hit ? hit.id : out.list[0].id;
  return out;
}

function unitRootWrite(root) {
  root.v = UNIT_VER;
  setVar('chat', VAR_UNITS, root);
}

function unitCur() {
  const root = unitRoot();
  const hit = root.list.filter(function (u) { return u.id === root.cur; })[0];
  return { root: root, unit: hit || root.list[0] };
}

function unitRosterMap() {
  try {
    if (typeof readLedger === 'function') return readLedger().roster || {};
  } catch (e) {}
  return {};
}

/* ---------- 面板完整状态视图 ---------- */
function unitState() {
  const r = unitCur();
  const u = r.unit;
  const calc = unitCalc(u);
  const test = typeof gaiaTestMode === 'function' ? gaiaTestMode() : false;
  const roster = unitRosterMap();
  const owned = u.name ? (Number(roster[u.name]) || 0) : 0;
  const gunLink = unitGunLinkInfo();
  const gaiaLink = unitGaiaLinkInfo();
  const wbBooks = typeof customWbBookNames === 'function' ? customWbBookNames() : [];

  return {
    on: true,
    ver: UNIT_VER,
    cur: u.id,
    name: u.name,
    origin: u.origin,
    cry: u.cry,
    bio: u.bio,
    theme: u.theme,
    themeName: unitThemeDef(u.theme).name,
    scale: u.scale,
    scaleName: unitScaleDef(u.scale).name,
    scaleSub: unitScaleDef(u.scale).sub,
    tier: u.tier,
    tierName: unitTierDef(u.tier).name,
    roles: u.roles.slice(),
    roleNames: u.roles.map(function (id) { const d = unitRoleDef(id); return d ? d.name : ''; }).filter(Boolean),
    tags: u.tags.map(function (t) { return { name: t.name, desc: t.desc }; }),
    linkGun: !!u.linkGun,
    linkGaia: !!u.linkGaia,
    gunInfo: gunLink,
    gaiaInfo: gaiaLink,
    price: test ? 0 : calc.price,
    calcPrice: calc.price,
    autoPrice: calc.autoPrice,
    priceManual: u.priceManual,
    priceOverride: calc.priceOverride,
    basePower: calc.basePower,
    power: calc.power,
    autoPower: calc.autoPower,
    off: calc.off,
    def: calc.def,
    mainDpm: calc.mainDpm,
    dps: calc.dps,
    baseStats: calc.baseStats,
    stats: calc.stats,
    warBonus: calc.warBonus,
    warPct: calc.warPct,
    powerManual: u.powerManual,
    powerOverride: calc.powerOverride,
    wbSync: !!u.wbSync,
    wbAuto: unitWbAuto(),
    wbBooks: wbBooks,
    wbPresets: UNIT_WB_PRESETS.slice(),
    owned: owned,
    testMode: test,
    tabs: r.root.list.map(function (x) {
      const xc = unitCalc(x);
      return {
        id: x.id,
        name: x.name || '未命名',
        themeName: unitThemeDef(x.theme).name,
        tierName: unitTierDef(x.tier).name,
        power: xc.power,
        owned: x.name ? (Number(roster[x.name]) || 0) : 0,
        wbActive: !!(x.wbSync || (x.name && Number(roster[x.name]) > 0)),
        on: x.id === r.root.cur,
      };
    }),
    full: r.root.list.length >= UNITS_MAX,
    max: UNITS_MAX,
    themes: UNIT_THEMES.slice(),
    scales: UNIT_SCALES.slice(),
    tiers: UNIT_TIERS.slice(),
    roleDefs: UNIT_ROLES.slice(),
    tagPool: UNIT_POOL_TAGS.slice(),
    presets: UNIT_PRESETS.slice(),
  };
}

/* ---------- 增删改与一键操作 ---------- */
function unitNew() {
  const root = unitRoot();
  if (root.list.length >= UNITS_MAX) return { ok: false, msg: '最多 ' + UNITS_MAX + ' 个槽位。请先删除或覆盖现有单位。' };
  const u = unitBlank();
  u.id = 'u' + (root.nextId++);
  u.name = '新编单位 ' + root.list.length;
  root.list.push(u);
  root.cur = u.id;
  unitRootWrite(root);
  return { ok: true, id: u.id, state: unitState() };
}

function unitCopy(id) {
  const root = unitRoot();
  if (root.list.length >= UNITS_MAX) return { ok: false, msg: '槽位已满（' + UNITS_MAX + '/' + UNITS_MAX + '）。' };
  const tid = clean(id) || root.cur;
  const src = root.list.filter(function (x) { return x.id === tid; })[0];
  if (!src) return { ok: false, msg: '找不到要复制的单位。' };
  const copy = unitNorm(JSON.parse(JSON.stringify(src)));
  copy.id = 'u' + (root.nextId++);
  copy.name = (src.name ? (src.name + ' Ⅱ') : '复制单位').slice(0, UNIT_NAME_MAX);
  copy.wbSync = false;
  root.list.push(copy);
  root.cur = copy.id;
  unitRootWrite(root);
  return { ok: true, id: copy.id, state: unitState() };
}

function unitDelete(id) {
  const root = unitRoot();
  const tid = clean(id) || root.cur;
  if (root.list.length <= 1) {
    const blank = unitBlank();
    blank.id = root.list[0].id || 'u1';
    root.list = [blank];
    root.cur = blank.id;
    unitRootWrite(root);
    unitSyncSoon({});
    return { ok: true, cleared: true, state: unitState() };
  }
  const idx = root.list.findIndex(function (x) { return x.id === tid; });
  if (idx < 0) return { ok: false, msg: '找不到要删除的单位。' };
  root.list.splice(idx, 1);
  if (root.cur === tid) root.cur = (root.list[idx] || root.list[idx - 1] || root.list[0]).id;
  unitRootWrite(root);
  unitSyncSoon({});
  return { ok: true, state: unitState() };
}

function unitRename(name, id) {
  const nm = clean(name).slice(0, UNIT_NAME_MAX);
  if (!nm) return { ok: false, msg: '单位名不能为空。' };
  const root = unitRoot();
  const tid = clean(id) || root.cur;
  const hit = root.list.filter(function (x) { return x.id === tid; })[0];
  if (!hit) return { ok: false, msg: '找不到该槽位。' };
  hit.name = nm;
  unitRootWrite(root);
  unitSyncSoon({});
  return { ok: true, state: unitState() };
}

function unitSet(patch) {
  const r = unitCur();
  const root = r.root;
  const u = r.unit;
  const p = (patch && typeof patch === 'object') ? patch : {};

  if (p.cur !== undefined) {
    const tid = clean(p.cur);
    if (root.list.some(function (x) { return x.id === tid; })) {
      root.cur = tid;
      unitRootWrite(root);
      return { ok: true, state: unitState() };
    }
    return { ok: false, msg: '没有这个槽位。' };
  }

  if (p.name !== undefined) u.name = clean(p.name).slice(0, UNIT_NAME_MAX);
  if (p.origin !== undefined) u.origin = clean(p.origin).slice(0, UNIT_ORIGIN_MAX);
  if (p.cry !== undefined) u.cry = clean(p.cry).slice(0, UNIT_CRY_MAX);
  if (p.bio !== undefined) u.bio = clean(p.bio).slice(0, UNIT_TEXT_MAX);
  if (p.theme !== undefined && UNIT_THEMES.some(function (x) { return x.id === clean(p.theme); })) u.theme = clean(p.theme);
  if (p.scale !== undefined && UNIT_SCALES.some(function (x) { return x.id === clean(p.scale); })) u.scale = clean(p.scale);
  if (p.tier !== undefined && UNIT_TIERS.some(function (x) { return x.id === clean(p.tier); })) u.tier = clean(p.tier);

  if (p.roles !== undefined) {
    const nextR = [];
    (Array.isArray(p.roles) ? p.roles : []).forEach(function (rk) {
      const k = clean(rk);
      if (unitRoleDef(k) && nextR.indexOf(k) < 0 && nextR.length < UNIT_ROLES_MAX) nextR.push(k);
    });
    u.roles = nextR;
  }
  if (p.toggleRole !== undefined) {
    const k = clean(p.toggleRole);
    if (unitRoleDef(k)) {
      const at = u.roles.indexOf(k);
      if (at >= 0) u.roles.splice(at, 1);
      else {
        while (u.roles.length >= UNIT_ROLES_MAX) u.roles.shift();
        u.roles.push(k);
      }
    }
  }

  if (p.tags !== undefined) {
    const seen = {};
    const nextT = [];
    (Array.isArray(p.tags) ? p.tags : []).forEach(function (t) {
      if (nextT.length >= UNIT_TAG_MAX) return;
      const tg = unitTagNorm(t);
      if (tg && !seen[tg.name]) { seen[tg.name] = 1; nextT.push(tg); }
    });
    u.tags = nextT;
  }
  if (p.addTag !== undefined) {
    const tg = unitTagNorm(p.addTag);
    if (tg) {
      const idx = u.tags.findIndex(function (x) { return x.name === tg.name; });
      if (idx >= 0) u.tags[idx] = tg;
      else {
        if (u.tags.length >= UNIT_TAG_MAX) return { ok: false, msg: '特性词条最多保留 ' + UNIT_TAG_MAX + ' 条。' };
        u.tags.push(tg);
      }
    }
  }
  if (p.toggleTag !== undefined) {
    const tg = unitTagNorm(p.toggleTag);
    if (tg) {
      const idx = u.tags.findIndex(function (x) { return x.name === tg.name; });
      if (idx >= 0) u.tags.splice(idx, 1);
      else {
        while (u.tags.length >= UNIT_TAG_MAX) u.tags.shift();
        u.tags.push(tg);
      }
    }
  }
  if (p.removeTag !== undefined) {
    const rm = clean(p.removeTag);
    u.tags = u.tags.filter(function (x) { return x.name !== rm; });
  }

  if (p.linkGun !== undefined) u.linkGun = !!p.linkGun;
  if (p.linkGaia !== undefined) u.linkGaia = !!p.linkGaia;
  if (p.wbSync !== undefined) u.wbSync = !!p.wbSync;

  if (p.priceManual !== undefined) {
    const v = p.priceManual;
    u.priceManual = (v === null || v === '' || v === undefined || !isFinite(Number(v)) || Number(v) < 0)
      ? null : Math.floor(Number(v));
  }
  if (p.powerManual !== undefined) {
    const v = p.powerManual;
    u.powerManual = (v === null || v === '' || v === undefined || !isFinite(Number(v)) || Number(v) < 0)
      ? null : Math.floor(Number(v));
  }

  unitRootWrite(root);
  unitSyncSoon({});
  return { ok: true, state: unitState() };
}

function unitApplyPreset(presetId) {
  let src = UNIT_PRESETS.filter(function (x) { return x.id === presetId; })[0];
  if (!src) src = UNIT_WB_PRESETS.filter(function (x) { return x.id === presetId; })[0];
  if (!src) return { ok: false, msg: '未找到该兵种原型预设。' };

  const r = unitCur();
  const u = r.unit;
  u.name = clean(src.name).slice(0, UNIT_NAME_MAX);
  u.origin = clean(src.origin).slice(0, UNIT_ORIGIN_MAX);
  u.cry = clean(src.cry).slice(0, UNIT_CRY_MAX);
  u.bio = clean(src.bio).slice(0, UNIT_TEXT_MAX);
  if (src.theme && UNIT_THEMES.some(function (x) { return x.id === src.theme; })) u.theme = src.theme;
  if (src.scale && UNIT_SCALES.some(function (x) { return x.id === src.scale; })) u.scale = src.scale;
  if (src.tier && UNIT_TIERS.some(function (x) { return x.id === src.tier; })) u.tier = src.tier;
  u.roles = (Array.isArray(src.roles) ? src.roles : []).filter(function (k) { return !!unitRoleDef(k); }).slice(0, UNIT_ROLES_MAX);
  u.tags = (Array.isArray(src.tags) ? src.tags : []).map(function (t) {
    if (typeof t === 'string') {
      const hit = UNIT_POOL_TAGS.filter(function (p) { return p.name === t; })[0];
      return hit ? { name: hit.name, desc: hit.desc } : { name: clean(t).slice(0, UNIT_TAG_NAME_MAX), desc: '' };
    }
    return unitTagNorm(t);
  }).filter(Boolean).slice(0, UNIT_TAG_MAX);
  u.priceManual = src.priceManual != null ? src.priceManual : null;
  u.powerManual = src.powerManual != null ? src.powerManual : null;

  unitRootWrite(r.root);
  unitSyncSoon({});
  return { ok: true, name: u.name, state: unitState() };
}

/* ---------- 测试模式快捷试装 & 直接入编 ---------- */
function unitTestRecruit(qty) {
  const test = typeof gaiaTestMode === 'function' ? gaiaTestMode() : false;
  if (!test) return { ok: false, msg: '请先开启页面右上角的「测试模式」总开关。' };
  const r = unitCur();
  const u = r.unit;
  if (!clean(u.name)) {
    const demo = UNIT_PRESETS[0];
    unitApplyPreset(demo.id);
  }
  const u2 = unitCur().unit;
  const n = Math.max(1, Math.min(999, Math.floor(Number(qty) || 1)));
  if (typeof readLedger === 'function' && typeof writeLedger === 'function') {
    const L = readLedger();
    L.roster[u2.name] = (Number(L.roster[u2.name]) || 0) + n;
    writeLedger(L);
    try { if (typeof syncFab === 'function') syncFab(); } catch (e) {}
  }
  unitSyncSoon({});
  return { ok: true, name: u2.name, qty: n, cost: 0, testMode: true, state: unitState() };
}

/* ---------- 全局图鉴保存与导入导出 ---------- */
function unitSavedRead() {
  let raw = null;
  try { raw = getVariables({ type: 'script' })[VAR_UNITS_SAVED]; } catch (e) { raw = null; }
  if (!raw || typeof raw !== 'object') return { v: UNIT_VER, at: 0, list: [] };
  const out = { v: UNIT_VER, at: Number(raw.at) || 0, list: [] };
  (Array.isArray(raw.list) ? raw.list : []).forEach(function (x) {
    if (out.list.length >= UNITS_MAX) return;
    out.list.push(unitNorm(x));
  });
  return out;
}

function unitSave() {
  const root = unitRoot();
  const bag = unitSavedRead();
  bag.v = UNIT_VER;
  bag.at = Date.now();
  bag.list = root.list.map(function (x) { return unitNorm(JSON.parse(JSON.stringify(x))); });
  setVar('script', VAR_UNITS_SAVED, bag);
  return { ok: true, count: bag.list.length, at: bag.at, state: unitState() };
}

function unitLoadSaved() {
  const bag = unitSavedRead();
  if (!bag.list.length) return { ok: false, msg: '还没有全局存档，先点一次「保存图鉴」。' };
  const root = unitRoot();
  root.list = bag.list.map(function (x) { return unitNorm(JSON.parse(JSON.stringify(x))); });
  root.nextId = 1;
  root.list.forEach(function (u) {
    if (!u.id) u.id = 'u' + (root.nextId++);
    else {
      const n = Number(String(u.id).replace(/^u/, '')) || 0;
      if (n >= root.nextId) root.nextId = n + 1;
    }
  });
  root.cur = root.list[0].id;
  unitRootWrite(root);
  unitSyncSoon({});
  return { ok: true, count: root.list.length, state: unitState() };
}

function unitExport() {
  const root = unitRoot();
  return JSON.stringify({ v: UNIT_VER, at: Date.now(), list: root.list }, null, 2);
}

function unitImport(text) {
  let data = null;
  try { data = parseJsonLoose(String(text || '')); } catch (e) { data = null; }
  if (!data) return { ok: false, msg: '这段文字不是可识别的 JSON。' };
  const arr = Array.isArray(data) ? data : (Array.isArray(data.list) ? data.list : null);
  if (!arr) return { ok: false, msg: 'JSON 中未找到 list 数组。' };
  const root = unitRoot();
  root.list = [];
  root.nextId = 1;
  arr.forEach(function (x) {
    if (root.list.length >= UNITS_MAX) return;
    const u = unitNorm(x);
    u.id = 'u' + (root.nextId++);
    root.list.push(u);
  });
  if (!root.list.length) return { ok: false, msg: 'JSON 中没有可用的单位条目。' };
  root.cur = root.list[0].id;
  unitRootWrite(root);
  unitSyncSoon({});
  return { ok: true, count: root.list.length, state: unitState() };
}

/* ---------- 副模型自然语言自由生成 ---------- */
function unitGenPrompt(wish) {
  const r = unitCur();
  const u = r.unit;
  const th = unitThemeDef(u.theme);
  const lines = [
    '你在为一个跨次元战略招募系统设计自定义作战单位。只输出一个合法 JSON 对象，不要代码块、不要多余解释。',
    '当前预设风味参考：' + th.name + (u.origin ? ('，所属势力：' + u.origin) : ''),
    '可用字段规格：',
    '- name：单位番号（4~24字，有画面感与番号感）',
    '- origin：所属势力/阵营/出处（2~20字）',
    '- cry：战吼或作战格言（6~28字）',
    '- bio：60~140字背景履历，写出战法特色与代表战绩',
    '- theme：枚举 [' + UNIT_THEMES.map(function (x) { return x.id; }).join(', ') + ']',
    '- scale：枚举 [hero(单体英雄), squad(精锐班), company(建制连队), mech(载具巨兽), colossus(决战巨构)]',
    '- tier：枚举 [t1(常备), t2(精锐), t3(王牌), t4(史诗), t5(神话), t6(灾厄), t7(禁忌), t8(终焉)]',
    '- roles：从 [' + UNIT_ROLES.map(function (x) { return x.id; }).join(', ') + '] 中选 1~2 个',
    '- tags：3~6 个对象数组 [{"name":"武装或特性短名(4~14字)","desc":"一句话实战机制效果(10~45字)"}]',
  ];
  if (wish) lines.push('玩家需求：' + wish);
  return lines.join('\n');
}

async function unitGen(req) {
  const cfg = aiCfg();
  if (!cfg.enabled) return { ok: false, msg: '副模型接口未启用：请先在「系统 → 模型同步」启用，或直接套用下方题材原型。' };
  const guard = aiTransportReady(cfg);
  if (guard) return { ok: false, msg: guard };
  const sys = '你是全题材战略单位设计师，只输出严格 JSON，禁止输出 markdown 代码块或额外解释。';
  const prompt = unitGenPrompt(clean(req).slice(0, 400));
  let raw = '';
  try {
    raw = cfg.transport === 'st'
      ? await aiViaSt(cfg, sys, prompt, { maxTokens: 1600, cap: false })
      : await aiFetch(cfg, sys, prompt, { maxTokens: 1600, cap: false });
  } catch (e) {
    return { ok: false, msg: String(e && e.message ? e.message : e) };
  }
  let data = null;
  try { data = parseJsonLoose(raw); } catch (e) { data = null; }
  if (!data || typeof data !== 'object') return { ok: false, msg: '副模型未能返回有效 JSON，请重试。' };

  const r = unitCur();
  const u = r.unit;
  if (clean(data.name)) u.name = clean(data.name).slice(0, UNIT_NAME_MAX);
  if (clean(data.origin)) u.origin = clean(data.origin).slice(0, UNIT_ORIGIN_MAX);
  if (clean(data.cry)) u.cry = clean(data.cry).slice(0, UNIT_CRY_MAX);
  if (clean(data.bio)) u.bio = clean(data.bio).slice(0, UNIT_TEXT_MAX);
  if (clean(data.theme) && UNIT_THEMES.some(function (x) { return x.id === clean(data.theme); })) u.theme = clean(data.theme);
  if (clean(data.scale) && UNIT_SCALES.some(function (x) { return x.id === clean(data.scale); })) u.scale = clean(data.scale);
  if (clean(data.tier) && UNIT_TIERS.some(function (x) { return x.id === clean(data.tier); })) u.tier = clean(data.tier);
  if (Array.isArray(data.roles)) {
    u.roles = data.roles.map(clean).filter(function (k) { return !!unitRoleDef(k); }).slice(0, UNIT_ROLES_MAX);
  }
  if (Array.isArray(data.tags)) {
    u.tags = data.tags.map(unitTagNorm).filter(Boolean).slice(0, UNIT_TAG_MAX);
  }
  u.priceManual = null;
  u.powerManual = null;
  unitRootWrite(r.root);
  unitSyncSoon({});
  return { ok: true, state: unitState() };
}

/* ---------- 共用世界书：预设识别 + 蓝灯常驻同步 ---------- */

function unitWbAuto(on) {
  if (on === undefined) {
    try { return readSettings().unitsAuto !== false; } catch (e) { return true; }
  }
  try {
    const S = readSettings();
    S.unitsAuto = !!on;
    writeSettings(S);
  } catch (e) { swallow('invariant', '读写设置', e); }
  return !!on;
}

function unitWbManagedEntry(e) {
  if (!e || typeof e !== 'object') return false;
  if (e.extra && e.extra.zbUnitManaged) return true;
  const nm = clean(e.name || e.comment || '');
  return nm.indexOf('【个人定制·自建单位：') === 0;
}

function unitParseWbPreset(e, book) {
  if (unitWbManagedEntry(e)) return null;
  const comment = clean((e && (e.comment || e.name)) || '');
  const content = String((e && e.content) || '').replace(/\r\n/g, '\n');
  const hasSig = /<unit_preset>/i.test(content) || /^(?:自建)?单位(?:预设|模板)\s*[-—:：]/.test(comment);
  if (!hasSig) return null;
  const lines = content.split('\n').map(clean).filter(Boolean);
  const pick = function (lbl) {
    const re = new RegExp('^(?:' + lbl + ')\\s*[:：]\\s*(.+)$');
    for (let i = 0; i < lines.length; i += 1) {
      const m = re.exec(lines[i]);
      if (m) return clean(m[1]);
    }
    return '';
  };
  const name = pick('番号|名称|单位名|名字') || comment.replace(/^(?:自建)?单位(?:预设|模板)\s*[-—:：]\s*/, '');
  if (!name) return null;
  const thStr = pick('题材|风味');
  const scStr = pick('量级|规模');
  const trStr = pick('评级|阶位');
  const tagStr = pick('武装|特性|词条');
  const findBy = function (arr, s, fb) {
    if (!s) return fb;
    const hit = arr.filter(function (x) { return x.id === s || x.name.indexOf(s) >= 0 || s.indexOf(x.name) >= 0; })[0];
    return hit ? hit.id : fb;
  };
  const tierId = (function () {
    const tHit = findBy(UNIT_TIERS, trStr, '');
    if (tHit) return tHit;
    if (/天灾/.test(trStr)) return 't6';
    return 't2';
  })();
  return {
    id: 'uwb_' + book + '_' + (e.uid != null ? e.uid : name),
    book: book,
    name: name.slice(0, UNIT_NAME_MAX),
    origin: pick('所属|势力|出身').slice(0, UNIT_ORIGIN_MAX),
    theme: findBy(UNIT_THEMES, thStr, 'any'),
    scale: findBy(UNIT_SCALES, scStr, 'squad'),
    tier: tierId,
    cry: pick('战吼|口号').slice(0, UNIT_CRY_MAX),
    bio: pick('档案|简介|背景').slice(0, UNIT_TEXT_MAX),
    tags: tagStr ? tagStr.split(/[、,，;；|]+/).map(function (s) { return unitTagNorm(s); }).filter(Boolean).slice(0, UNIT_TAG_MAX) : [],
  };
}

function unitIngest(perBook) {
  const presets = [];
  const books = [];
  (perBook || []).forEach(function (item) {
    if (!item || !item.book) return;
    books.push(item.book);
    (item.list || []).forEach(function (e) {
      const pr = unitParseWbPreset(e, item.book);
      if (pr) presets.push(pr);
    });
  });
  UNIT_WB_PRESETS = presets;
  UNIT_WB_BOOKS = books;
  return { loaded: true, books: books, total: presets.length };
}

function unitLoreText(u) {
  const calc = unitCalc(u);
  const th = unitThemeDef(u.theme).name;
  const sc = unitScaleDef(u.scale);
  const tr = unitTierDef(u.tier).name;
  const roles = u.roles.map(function (k) { const d = unitRoleDef(k); return d ? d.name : ''; }).filter(Boolean);
  const out = [];
  out.push('【自建作战单位 · ' + u.name + '】');
  out.push('基本规格：' + th + ' · ' + sc.name + '（' + sc.sub + '） · ' + tr
    + ' · 有效战力 ' + fmtMoney(calc.power)
    + '（进攻 ' + calc.off + ' × 生存 ' + calc.def + '）'
    + (calc.power > calc.basePower ? ('（原 ' + fmtMoney(calc.basePower) + '，神国赐福 +' + calc.warPct + '%）') : '')
    + ' · 造价 ' + fmtMoney(calc.price) + ' CR');
  if (calc.stats) {
    out.push('九维面板：' + STAT_ORDER.map(function (k) {
      const b = calc.warBonus && calc.warBonus[k];
      return k + ' ' + fmtMoney(calc.stats[k]) + (b ? ('(原' + fmtMoney(b.base) + ',+' + b.pct + '%)') : '');
    }).join(' / '));
  }
  if (u.origin) out.push('所属势力：' + u.origin);
  if (roles.length) out.push('战场定位：' + roles.join(' / '));
  if (u.tags.length) {
    out.push('核心武装与特性：' + u.tags.map(function (t) {
      return t.desc ? (t.name + '（' + t.desc + '）') : t.name;
    }).join('；'));
  }
  if (u.linkGun) {
    const gl = unitGunLinkInfo();
    if (gl.ready) out.push('制式军械：' + gl.line);
  }
  if (u.linkGaia) {
    const ga = unitGaiaLinkInfo();
    if (ga.ready) out.push('星域协同：' + ga.line);
  }
  if (u.bio) out.push('背景档案：' + u.bio);
  if (u.cry) out.push('战吼铭文：「' + u.cry + '」');
  return out.join('\n');
}

function unitActiveEntriesSpec() {
  const root = unitRoot();
  const roster = unitRosterMap();
  const active = [];
  root.list.forEach(function (u) {
    if (!u || !clean(u.name)) return;
    const owned = Number(roster[u.name]) || 0;
    if (u.wbSync || owned > 0) {
      active.push({
        slot: u.id,
        name: '【个人定制·自建单位：' + u.name + '】',
        content: unitLoreText(u),
        enabled: true,
      });
    }
  });
  return active;
}

async function unitWbSync(opts) {
  const o = opts || {};
  const auto = unitWbAuto();
  if (!auto && !o.force) return { ok: false, skip: true, msg: '自建单位自动同步未启用' };
  const books = typeof customWbBookNames === 'function' ? customWbBookNames() : [];
  if (!books.length) return { ok: false, skip: true, msg: '尚未选定「个人定制共用世界书」' };
  if (typeof updateWorldbookWith !== 'function') {
    return { ok: false, msg: '当前环境不支持 updateWorldbookWith，无法自动写蓝灯世界书' };
  }
  const specs = o.allOff ? [] : unitActiveEntriesSpec();
  const bySlot = {};
  specs.forEach(function (s) { bySlot[s.slot] = s; });

  const results = [];
  for (let i = 0; i < books.length; i += 1) {
    const book = books[i];
    try {
      let maxUid = 0;
      let onCount = 0;
      await updateWorldbookWith(book, function (list) {
        const arr = (list || []).slice();
        const handled = {};
        arr.forEach(function (e) {
          const u = Number(e && e.uid);
          if (isFinite(u) && u > maxUid) maxUid = u;
        });
        for (let j = 0; j < arr.length; j += 1) {
          const e = arr[j];
          if (!unitWbManagedEntry(e)) continue;
          const slot = e.extra && e.extra.zbUnitSlot ? String(e.extra.zbUnitSlot) : '';
          const hit = slot ? bySlot[slot] : null;
          if (hit) {
            handled[slot] = 1;
            onCount += 1;
            arr[j] = Object.assign({}, e, {
              name: hit.name,
              enabled: true,
              content: hit.content,
              strategy: Object.assign({}, e.strategy, { type: 'constant' }),
              extra: Object.assign({}, e.extra, { zbUnitManaged: true, zbUnitSlot: slot }),
            });
          } else {
            arr[j] = Object.assign({}, e, { enabled: false });
          }
        }
        specs.forEach(function (s) {
          if (handled[s.slot]) return;
          maxUid += 1;
          onCount += 1;
          arr.push({
            uid: maxUid,
            name: s.name,
            enabled: true,
            strategy: { type: 'constant', keys: [], keys_secondary: { logic: 'and_any', keys: [] }, scan_depth: 'same_as_global' },
            position: { type: 'before_character_definition', role: 'system', depth: 4, order: 108 },
            content: s.content,
            probability: 100,
            recursion: { prevent_incoming: false, prevent_outgoing: false, delay_until: null },
            effect: { sticky: null, cooldown: null, delay: null },
            extra: { zbUnitManaged: true, zbUnitSlot: s.slot },
          });
        });
        return arr;
      }, { render: 'debounced' });
      results.push({ book: book, ok: true, on: onCount });
    } catch (e) {
      results.push({ book: book, ok: false, error: String((e && e.message) || e) });
    }
  }
  const bad = results.filter(function (r) { return !r.ok; });
  return {
    ok: !bad.length,
    books: results,
    on: results.reduce(function (a, r) { return a + (r.on || 0); }, 0),
    msg: bad.map(function (r) { return '「' + r.book + '」：' + r.error; }).join('；'),
  };
}

function unitWbHasActiveSync() {
  const books = typeof customWbBookNames === 'function' ? customWbBookNames() : [];
  return unitWbAuto() && books.length > 0;
}

function unitSyncSoon(opts) {
  try { clearTimeout(UNIT_WB_SYNC_T); } catch (e) {}
  UNIT_WB_SYNC_T = setTimeout(function () {
    unitWbSync(opts || {}).catch(function (e) { swallow('noisy', '同步自定义单位开关', e); });
  }, 180);
}

/* ---------- 文本导出与 <招募书摘要> 瘦身 ---------- */
function unitNarrate() {
  const r = unitCur();
  const u = r.unit;
  if (!clean(u.name)) return '';
  return unitLoreText(u);
}

function unitBrief() {
  const root = unitRoot();
  const roster = unitRosterMap();
  const wbActive = unitWbHasActiveSync();
  const rows = [];
  let shownCount = 0;

  root.list.forEach(function (u) {
    if (!u || !clean(u.name)) return;
    const owned = Number(roster[u.name]) || 0;
    const pinned = !!u.wbSync;
    if (!owned && !pinned && root.list.some(function (x) { return x && clean(x.name) && (x.wbSync || roster[x.name] > 0); })) {
      return;
    }
    const pst = (owned > 0 && !pinned && typeof presenceIsFiltered === 'function' && presenceIsFiltered()
      && typeof presenceOfUnit === 'function')
      ? presenceOfUnit(u.name)
      : 'present';
    if (pst === 'standby') return;
    shownCount += 1;
    const calc = unitCalc(u);
    const th = unitThemeDef(u.theme).name;
    const sc = unitScaleDef(u.scale).name;
    const tr = unitTierDef(u.tier).name;
    const syncedHere = wbActive && (pinned || owned > 0);
    let line = '- 「' + u.name + '」[' + th + ' · ' + sc + ' · ' + tr + ']';
    if (owned > 0) line += ' ×' + owned;
    if (pst === 'garrison') {
      rows.push(line + ' · 战区驻防（未随行）');
      return;
    }
    line += ' · 战力 ' + fmtMoney(calc.power) + (calc.power > calc.basePower ? ('(赐福+' + calc.warPct + '%)') : '');
    if (syncedHere) {
      line += ' · 详见蓝灯世界书';
      rows.push(line);
      return;
    }
    rows.push(line);
    const tags = u.tags.map(function (t) { return t.name; });
    if (u.linkGun) {
      const gl = unitGunLinkInfo();
      if (gl.ready) tags.push('制式枪:' + gl.name);
    }
    if (u.linkGaia) {
      const ga = unitGaiaLinkInfo();
      if (ga.ready) tags.push('星域:' + ga.name);
    }
    if (tags.length) rows.push('  · 武装与特性：' + tags.join('、'));
    if (u.bio) rows.push('  · 档案：' + u.bio);
    if (u.cry) rows.push('  · 战吼：「' + u.cry + '」');
  });

  if (!rows.length) return [];
  return ['【自定义单位】' + shownCount + ' 种\n' + rows.join('\n')];
}

const unitsApi = {
  state: unitState,
  themes: function () { return UNIT_THEMES.slice(); },
  scales: function () { return UNIT_SCALES.slice(); },
  tiers: function () { return UNIT_TIERS.slice(); },
  roles: function () { return UNIT_ROLES.slice(); },
  tagPool: function () { return UNIT_POOL_TAGS.slice(); },
  presets: function () { return UNIT_PRESETS.slice(); },
  wbPresets: function () { return UNIT_WB_PRESETS.slice(); },
  calc: unitCalc,
  newUnit: unitNew,
  copy: unitCopy,
  del: unitDelete,
  rename: unitRename,
  set: unitSet,
  applyPreset: unitApplyPreset,
  testRecruit: unitTestRecruit,
  save: unitSave,
  load: unitLoadSaved,
  saved: function () { const b = unitSavedRead(); return { at: b.at, count: b.list.length }; },
  dump: unitExport,
  loadText: unitImport,
  gen: unitGen,
  auto: function (on) { const v = unitWbAuto(on); if (on !== undefined) unitSyncSoon({}); return v; },
  sync: unitWbSync,
  syncSoon: unitSyncSoon,
  narrate: unitNarrate,
  brief: unitBrief,
  fill: function (text) { return fillBox(text); },
  cartAdd: function (name, n) { return Engine.cart.addUnit(name, n); },
  cartSet: function (name, n) { return Engine.cart.setUnit(name, n); },
  cartRemove: function (name) { return Engine.cart.removeUnit(name); },
  cartList: function () { return Engine.cart.unitList(); },
  price: function (name) { return customUnitPrice(name || unitCur().unit); },
  power: function (name) { return customUnitPower(name || unitCur().unit); },
};
