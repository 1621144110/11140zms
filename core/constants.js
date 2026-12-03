/* ====================== 常量 ====================== */
const FORM_SUFFIXES = ['【β绯】', '【β靛】', '【β翠】', '【β堇】', '【γ阳】', '【γ阴】', 'α'];
const STAT_ORDER = ['火力', '力量', '体质', '速度', '护甲', '反应', '感知', '意志', '智力'];
const EXTRA_DPM_STATS = ['酸蚀', '寒冷', '火焰', '力场', '闪电', '黯蚀', '毒素', '心灵', '光耀', '雷鸣'];
const ALL_STAT_ORDER = STAT_ORDER.concat(EXTRA_DPM_STATS);
const ELITE_RANKS = ['常备', '精锐', '王牌', '史诗', '神话', '灾厄', '禁忌', '终焉'];
const ZERO_WIDTH = /[\u200b\u200c\u200d\ufeff]/g;

const DLC_RE = /DLC\s*[·・•∙⋅﹒．.‧＿_\-\u2014\u2013]?\s*/i;
// 正文特征：真正的单位条目一定同时有「单位类型」和「价格」。
const UNIT_BODY_RE = /【单位类型】[\s\S]*价格[：:]\s*[0-9,]/;
// —— 第二套书系（《异世界单位召唤书》）的写法 ——
// 那一本没有 DLC 前缀，条目名是「[分类：]名字---价格：N」，正文里只有一部分
// 带【单位类型】；精简条目只写体型数据 + 价格。所以识别再加两条：
const COMMENT_PRICE_RE = /[-—–_]{2,}\s*价格\s*[：:]?\s*[0-9]/;   // 条目名尾部带「---价格」
const PRICE_LINE_RE = /(?:^|\n)\s*价格\s*[：:]?\s*[0-9]/;          // 正文里有独立的价格行
const TYPE_PREFIX_RE = /^\s*([^：:\s]{1,12})\s*[：:]\s*\S/;        // 条目名开头的「分类：」
const UNIT_HINT_RE = /单位名称|体型数据|基础属性面板|武器装备|被动技能|核心能力|物理防护|兵种定位|兵种层级|制式主武器|制式外貌/;
const TYPE_WORD_RE = /兵种|单位|英雄|领主|史诗|神话|灾厄|禁忌|终焉|直升机|战斗机|机甲|种族|生物|兽|种$/;

const VAR_LEDGER = 'zb_ledger';
const VAR_SETTINGS = 'zb_settings';
/* 军团：编制下面的一层编组，存聊天变量（每个聊天各一份）。
   结构 {list:[{id, name, leader, rows:[{name, qty}]}]}，只引用账本里的单位，不改账本。 */
const VAR_LEGIONS = 'zb_legions';
const LEGIONS_MAX = 12;
const LEGION_ROWS_MAX = 40;
const LEGION_LEADER_TYPES = ['英雄', '领主', '史诗', '神话', '灾厄', '禁忌', '终焉'];
const LEGION_LEADER_RE = /英雄|领主|史诗|神话|灾厄|禁忌|终焉/;
const LEGION_CMD_MAX = 160;   // 军团指令：一句话的作战意图，摘要里原样给模型
const DEFAULT_MONEY = 10000000;
/* 幸运抽奖：一口价 500 CR 换 1 个单位，类型不限 */
const LUCKY_COST = 500;
/** 购物车存聊天变量，和账本一样每个聊天一份 */
const VAR_CART = 'zb_cart';
/* 从集团仓库「提取」到购物车的物资：不是数据库里的单位，按 0 CR 随车走。
   结构 {物资名: 数量}，结算时从 zb_group.store 里扣掉、以 0 元进编制。 */
const VAR_CART_FREE = 'zb_cart_free';
/* 自定义单位（zb_units 里自己捏的那三个）也进同一个购物车，但单独一个变量：
   它们不在世界书数据库里，cartResolve 按名字回查会查空、整单被拒。
   结构 {单位名: 数量}，一口价 CUSTOM_UNIT_PRICE，结算后按名字直接进编制。 */
const VAR_CART_UNIT = 'zb_cart_unit';
/** 自定义单位单价。写死的，不跟世界书改价走：自己捏的东西没有定价表。 */
const CUSTOM_UNIT_PRICE = 114514;
const VAR_CART_DONE = 'zb_cart_done';   // 本回合刚结算的购物车（并入摘要后即清）
/* 购物车这一单的「已付凭据」。和 zb_cart_done 分开存，是因为那一个跟着摘要走、
   注入完就清；副模型判定时还拿它挡「同一笔钱再扣一次、同一批单位再入编一次」。
   { total, count, money, items: [{name, qty}], ts } */
const VAR_CART_PAID = 'zb_cart_paid';
/** 已付凭据的有效期。凭据只用来挡「同一单被反复重放」，所以窗口要盖住
    摘要还在上下文里的那几轮（慢节奏玩家四五轮可能就是一两个小时）。
    真的又买一单会当场重写凭据，所以不存在把新采购误挡的问题；
    只有"剧情里自己又买了一模一样的同价同量"，三样全撞上才会被削，概率极低。 */
const CART_PAID_TTL = 6 * 60 * 60 * 1000;
/** 集团系统：仓库、回合数、流水、产线改写、出售渠道。建筑清单不存这里——它从账本派生，永远和编制一致 */
const VAR_GROUP = 'zb_group';
const GROUP_LOG_MAX = 40;
/** 物资基准价（CR / 单位）。只在「通过上市公司出售」时用来折现，不进仓库、不影响产能。
    原文产能本身就厚（560 CR 的钻油井日产 288,000 CR），所以这里给的价也都是原文档位。
    表里没有的物资按 GROUP_MAT_PRICE_FALLBACK 走，玩家自己发明的产物至少能卖个价。 */
const GROUP_MAT_PRICE = {
  '货币': 1,
  '成型克隆体': 150,      // 名
  '机械体': 900,          // 台
  '成品粮': 12,           // 吨
  '工业级精炼矿物': 40,   // 吨
  '共生稀土精粉': 1200,   // 吨
  '电力': 0.002,          // 度（量大，单价只能压到厘位）
  '民用品': 60,           // 吨
  '家用电器': 400,        // 台
  '地面车辆': 8000,       // 辆
  '成品合金': 200,        // 吨
  '实验轮次': 20000,      // 轮
  '观测数据': 100000,     // 艾字节
  '新模型': 30000,        // 套
  '新居民': 20,           // 人
  '陆战兵源': 300,        // 人
  '生物有机质': 8,        // 吨
  '活性营养液': 60,       // 立方米
  '龙玉凝晶': 2000,       // 立方米
};
/** 表外物资的兜底单价：自己编的产物（性偶、香料……）按一件 50 CR 卖 */
const GROUP_MAT_PRICE_FALLBACK = 50;
/** 售价系数的夹取范围：上市公司股价相对发行价的倍数换算成卖价倍率，防止极端股价把仓库变印钞机 */
const GROUP_SELL_MIN = 0.5;
const GROUP_SELL_MAX = 3;
/** 榨精贷款：一次一个亿，当场「强制结清」（只加余额，不产生负债） */
const SPERM_LOAN = 100000000;
const MARK_TERMINAL = '<!--ZB_TERMINAL-->';
