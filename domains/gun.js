/* ====================== 个人定制（专属枪械） ====================== */
const VAR_GUN = 'zb_gun';
const GUN_CATS = [
  { id: 'pistol', name: '手枪', hint: '副手自卫 · 极速拔枪' },
  { id: 'rifle', name: '步枪', hint: '全距通用 · 战术基石' },
  { id: 'sniper', name: '狙击枪', hint: '超远射程 · 致命一击' },
  { id: 'mg', name: '机枪', hint: '重装压制 · 持续火力' },
  { id: 'smg', name: '冲锋枪', hint: '近距突防 · 泼水射速' },
  { id: 'shotgun', name: '霰弹枪', hint: '巷战破门 · 广角毁伤' },
];
const GUN_MODES = [
  { id: 'auto', name: '全自动', hint: '持续扣动扳机倾泻火力，适合近距扫射与火力压制。' },
  { id: 'semi', name: '半自动', hint: '单扣单发，射击节奏自主掌控，兼顾射速与命中率。' },
  { id: 'burst', name: '三发点射', hint: '扣发一次输出三连点射，兼顾初速散布与爆发输出。' },
];
const GUN_AMMOS = [
  { id: 'rsnp', code: 'RSNP', name: '特种钢钉弹',
    desc: '超高初速硬质穿甲弹。牺牲弹头自重换取极强穿深，但弹道过穿严重，对无护甲软目标停止力不足。' },
  { id: 'rip', code: 'RIP', name: '特种破片弹',
    desc: '预制刻槽空腔弹。击中目标后瞬间碎裂为多枚破片，造成大面积软组织撕裂，但几乎无法穿透防具。' },
  { id: 'aphe', code: 'APHE', name: '高爆穿甲弹',
    desc: '延时引信复合弹。弹头穿透防具后在目标内部起爆，专打轻掩体、工事及轻装甲内部人员。' },
  { id: 'semp', code: 'SEMP', name: '电磁压制弹',
    desc: '脉冲瘫痪弹。弹芯内置微型放电电容，在命中或近炸时释放高压脉冲，专克机械战偶与电子义体。' },
  { id: 'sap', code: 'SAP', name: '智能弹',
    desc: '微导引穿甲弹。内置微型引信与矢量舵翼，自带轻微弹道修正，命中轻装甲时激发扰乱EMP。' },
  { id: 'api', code: 'AP-I', name: '穿甲燃烧弹',
    desc: '钨合金烧蚀弹。兼顾物理贯穿与高温纵火，穿透装甲后持续引燃内腔设备与油路。' },
  { id: 'aphei', code: 'APHEI', name: '穿爆燃弹',
    desc: '全效多功能重弹。集成“穿透-爆震-纵火”三重毁伤，常配于大口径武器撕碎装甲车辆与飞行器。' },
  { id: 'las', code: 'LAS', name: '激光 / 相位弹',
    desc: '高能脉冲能量包。由电池或电容供能，光速弹道且零后坐，但衰减极快，受天气与电磁干扰严重。' },
  { id: 'pls', code: 'PLS', name: '等离子弹',
    desc: '过热等离子集束。消耗等离子工质射出超高温能量团，不依赖动能穿透，直接强行融穿目标装甲。' },
  { id: 'pbr', code: 'PBR', name: '粒子束弹',
    desc: '带电粒子聚焦射流。毁伤与贯穿力极强，代价是极高的瞬时热负荷与供能需求，大幅限制射速。' },
];
/* 十种子弹附魔（v2.9.7）：出膛瞬间给弹头灌注以太秘法能量，十选一。
   文案逐字照抄需求表格，一个字不改。附魔只影响「怎么形容这一枪」，
   不改造价、不加数值——和枪械这一块本来的脾气一致。 */
const GUN_ENCHANTS = [
  {
    id: "acid",
    name: "酸蚀",
    en: "Acid",
    look: "翠绿酸雾 · 腐蚀尾迹",
    lookDesc: "弹头刻印活体酸蚀符文，命中爆开强酸黏液",
    mech: "护甲溶解",
    mechDesc: "持续腐蚀均质装甲板与外骨骼，击中削减目标物理防护值与掩体硬度，产生延时蚀孔。",
  },
  {
    id: "cold",
    name: "寒冷",
    en: "Cold",
    look: "极寒霜晶 · 苍白凝霜",
    lookDesc: "超低温吸热反应，出膛瞬间凝结空气水汽",
    mech: "关节速冻",
    mechDesc: "强行抽取接触面热量，冻结目标肌肉纤维或机械伺服轴承，造成减速、僵直与装甲脆化。",
  },
  {
    id: "fire",
    name: "火焰",
    en: "Fire",
    look: "炽红爆燃 · 溅射火星",
    lookDesc: "弹尖覆着凝固态以太火，命中溅射自燃",
    mech: "灼烧压制",
    mechDesc: "持续引燃目标表层，强制打断护盾充能并封锁生命再生；可诱爆易燃易爆环境物品。",
  },
  {
    id: "force",
    name: "力场",
    en: "Force",
    look: "透明波纹 · 空间畸变",
    lookDesc: "无光无焰，肉眼仅能看到弹道划过的空气折射",
    mech: "纯粹贯通",
    mechDesc: "纯能量动能冲击，完全无视物理防御偏转，不可被常规护甲格挡；能直接重创以太虚体。",
  },
  {
    id: "bolt",
    name: "闪电",
    en: "Lightning",
    look: "蓝白电弧 · 空气电离",
    lookDesc: "开火伴随刺鼻臭氧味，电弧在弹头周围剧烈跳跃",
    mech: "过载传导",
    mechDesc: "高压电弧击穿导电装甲，引发神经剧烈痉挛或机电设备短路；在密集敌群间产生连锁跳跃。",
  },
  {
    id: "necro",
    name: "黯蚀",
    en: "Necrotic",
    look: "死寂灰黑 · 枯萎余烬",
    lookDesc: "散发微弱吸光暗晕，创口周围肉眼可见地坏死",
    mech: "生机瓦解",
    mechDesc: "破坏细胞活性与碳基结构，受击创口迅速坏死且永久无法愈合（彻底封死战地医疗）。",
  },
  {
    id: "poison",
    name: "毒素",
    en: "Poison",
    look: "暗紫毒芒 · 神经渗透",
    lookDesc: "微孔涂层渗入神经毒素，穿透皮肤即刻溶入体液",
    mech: "中枢衰竭",
    mechDesc: "只要击穿表皮即令毒素扩散，引发剧烈恶心、视野重影与力量衰退，攻击命中率大幅下降。",
  },
  {
    id: "psychic",
    name: "心灵",
    en: "Psychic",
    look: "微弱幽紫 · 脑波共鸣",
    lookDesc: "近乎零物理创口，弹头穿透时伴随高频神经尖啸",
    mech: "直击意识",
    mechDesc: "能量直接绕过肉体装甲直击中枢神经与意识海，造成剧烈脑震荡、失控恐惧或当场休克。",
  },
  {
    id: "radiant",
    name: "光耀",
    en: "Radiant",
    look: "刺目炽白 · 晨曦烈芒",
    lookDesc: "弹头如微型恒星，开火瞬间短暂照亮整片掩体",
    mech: "净化显形",
    mechDesc: "灼烧目标并引发生物灼盲，附带高亮发光标记；彻底破除隐形、伪装及黑暗潜行。",
  },
  {
    id: "thunder",
    name: "雷鸣",
    en: "Thunder",
    look: "爆鸣震波 · 环形声浪",
    lookDesc: "肉眼可见的气压环扩散，枪声如同近距离炸雷",
    mech: "音爆震荡",
    mechDesc: "剧烈气压音爆摧毁目标耳膜与内脏器官，强力震碎水晶/玻璃掩体，附带强冲击击退。",
  },
];

/* 六类配件与九级评级都只是「说得出名字」的配置：进摘要与成枪文案，不参与造价与数值。
   每项给一句 desc，摘要与成枪文案直接拿它形容这把枪。 */
const GUN_PARTS = [
  { key: 'muzzle', name: '枪口配件', hint: '压枪声、消焰、压跳动', list: [
    { id: 'supp', name: '消音器 / 抑制器', desc: '大幅抑制开火声学特征与枪口冲击，代价是枪身配重前移，轻微牺牲操控性。' },
    { id: 'flash', name: '消焰器', desc: '引导打散膨胀火药燃气，彻底消除枪口火光，避免夜间射击暴露方位或自眩。' },
    { id: 'comp', name: '制退器 / 补偿器', desc: '将高压气体定向导向两侧及上方，利用反作用力强行压制连发时的枪口上跳。' },
  ] },
  { key: 'mag', name: '弹匣', hint: '装多少、换多快', list: [
    { id: 'std', name: '标准弹匣', desc: '原厂规格容量。供弹稳定可靠，枪身重心分布最均衡。' },
    { id: 'ext', name: '加长弹匣', desc: '显著提升备弹续航，但增加空枪自重，卧姿射击时容易托底阻碍瞄准。' },
    { id: 'quick', name: '快拔弹匣', desc: '匣口经扩口倒角处理并加装快拔底板，盲操装填也能顺畅入膛，缩短换弹时间。' },
    { id: 'couple', name: '弹匣并联器', desc: '双弹匣战术固定架，打空后侧向翻转即可瞬间换弹，极限缩减第一波换弹空窗期。' },
  ] },
  { key: 'scope', name: '变倍瞄准镜', hint: '放多大', list: [
    { id: 'lpvo', name: '1-4× 低倍可变镜', desc: '近距等同红点速瞄，中距提供视野延伸，机动突击与城镇战首选。' },
    { id: 'mpvo', name: '2-10× 中倍可变镜', desc: '泛用性极广的中远距离镜组，兼顾目标搜索视野与中距离精密点射。' },
    { id: 'hpvo', name: '6-36× 高倍可变镜', desc: '远距狙击专用镜。提供极高精度的远端细节放大，但视场狭窄且瞄准准备时间长。' },
  ] },
  { key: 'optic', name: '功能特种瞄具', hint: '没光的时候还看不看得见', list: [
    { id: 'day', name: '标准光学瞄具', desc: '多层镀膜纯光学镜组，日间透光率极佳，无任何电子故障风险，弱光环境下依赖肉眼。' },
    { id: 'night', name: '微光夜视瞄具', desc: '采集并倍增夜间环境微光，让黑暗中的潜行目标显形，但强光直射时易过曝致盲。' },
    { id: 'thermal', name: '红外热成像瞄具', desc: '穿透烟雾、昏暗及薄掩体捕捉温差信号，专用于侦测生命体及运转中的高热机械。' },
  ] },
  { key: 'grip', name: '握把', hint: '手往哪儿放', list: [
    { id: 'pistol', name: '战术手枪握把', desc: '优化手部握持角度与防滑刻槽，长时间持枪、手汗环境下依然保持指向性。' },
    { id: 'fore', name: '垂直前握把', desc: '提供坚固的前手支撑支点，大幅提升全自动射击时对垂直后坐力的压制力。' },
    { id: 'angle', name: '斜角 / 三角握把', desc: '贴合人体工学自然的持枪姿态，显著提高举镜瞄准速度与转角切入敏捷度。' },
    { id: 'hand', name: '战术手挡', desc: '超轻量前握限位块，有效防止极限快射时手部向前误滑至导轨甚至枪口前方。' },
  ] },
  { key: 'stock', name: '枪托 / 支撑件', hint: '后坐落在哪儿', list: [
    { id: 'fixed', name: '固定式枪托', desc: '结构刚性极强，每次抵肩的基准位绝对一致，但无法缩短枪身携带尺寸。' },
    { id: 'adj', name: '多段可调战术托', desc: '长度支持多段位调节，适配不同战术防弹背心厚度及射手臂展。' },
    { id: 'fold', name: '侧向折叠枪托', desc: '一键侧折，极度压缩全枪长度，适合狭窄车内携带及无依托快速出枪。' },
    { id: 'tele', name: '快速伸缩枪托', desc: '抽拉式极速变位，近战收拢、远距拉开抵肩，不同射击姿态切换丝滑。' },
    { id: 'cheek', name: '可调贴腮板', desc: '垫高面部倚靠基准线，确保在使用高架高倍瞄具时眼部正对光轴，消除视差。' },
    { id: 'pad', name: '橡胶后坐减震垫', desc: '肩窝缓冲胶层，有效吸收大口径武器后坐震颤，延缓连续射击造成的肩部疲劳。' },
  ] },
];
const GUN_GRADES = [
  { id: 'ex', name: 'EX', hint: '规格之外。全球孤本，只在黑市都市传说中见过的试做型原型机。' },
  { id: 'ur', name: 'UR', hint: '殿堂秘品。宗师级手工调校，懂行的人看一眼膛线就知道价值。' },
  { id: 'sss', name: 'SSS', hint: '极致杰作。每一道装配公差都被打磨到极限，没有任何性能短板。' },
  { id: 'ss', name: 'SS', hint: '名厂精工。用料扎实、性能冗余拉满，握在手里就是保命的定心丸。' },
  { id: 's', name: 'S', hint: '一线主力。正厂军规优选批次，它的实战表现完全对得起高昂售价。' },
  { id: 'a', name: 'A', hint: '标准制式。中规中矩的军用大批量装配品，皮实耐操，值得信赖。' },
  { id: 'b', name: 'B', hint: '民造商规。能稳定击发，但在用料、防锈和边缘打磨上能省则省。' },
  { id: 'c', name: 'C', hint: '战备翻新。服役年头很久，零件换了好几茬，有些松垮但好歹还能响。' },
  { id: 'd', name: 'D', hint: '废土拼凑。零件勉强没散架，只要扣下扳机还能出膛，就别要求准头了。' },
];
const GUN_SKIN_MAX = 4;
const GUN_NAME_MAX = 20;
/* 皮肤的六个格子各留多少字。提示词里要的是 60~100 / 20~50 / 40 以内，
   这里给的是硬上限，比提示词宽一点，让模型偶尔写超也不会被砍掉半句话。 */
const GUN_SKIN_LOOK_MAX = 200;
const GUN_SKIN_FX_MAX = 120;
const GUN_SKIN_FLAVOR_MAX = 120;

/* 风格标签照抄需求原文，最长那条 31 字（赛博朋克），所以单独给 40。 */
const GUN_SKIN_TAG_MAX = 40;

/* 六个通用枪械皮肤预设（v2.9.6）：战锤 40K 四邪神 + 中式重器 + 赛博朋克，
   文案逐字照抄需求原文，不随主题改字。它们不占副模型摇出来那四张的位置，
   随时可选、可撤；套在手枪上还是重机枪上都成立，所以描写只谈材质与特效，不指认结构。 */
const GUN_SKIN_PRESETS = [
  {
    id: "khorne",
    name: "恐虐·颅骨锻砧",
    tag: "血腥粗粝 / 恶魔黄铜 / 杀戮崇拜",
    look: "枪身由粗暴敲打的暗哑黄铜与黑铁重铸，外壳布满深刻的战损斩痕与未干涸的暗红血垢。机匣侧面镶嵌着数颗微缩的类人颅骨，枪管下悬挂着布满倒刺的近战短刃，整把武器散发着如同刚从火炉中拔出的焦灼热气。",
    reload: "弹匣卡榫归位时伴随着骨骼断裂般的沉重脆响；握把处的尖刺会微微刺破使用者的手掌，汲取微量血液。",
    muzzle: "枪口喷吐出混杂着黑色浓烟与骨渣的狂暴暗红烈焰，枪声宛如困兽在钢铁囚笼中凄厉咆哮。",
    flavor: "血液涌向枪膛，颅骨归于王座。它不挑剔谁生谁死，它只渴望更多的流淌。",
  },
  {
    id: "slaanesh",
    name: "色虐·极乐刺痛",
    tag: "病态华丽 / 珠宝倒刺 / 堕落音波",
    look: "枪体覆着一层温热、细腻如少女肌肤般的淡紫皮革，边缘以柔韧的金线缝合，冷银色金属骨架呈现出反物理的优雅曲线。枪身上错落镶嵌着不断折射出虹光的致幻宝石，握把处隐蔽地生出数根极细的倒钩，带来近乎快感的刺痛。",
    reload: "弹药滑入枪膛的阻尼极其顺滑，伴随着金属与皮革摩擦出的轻柔喘息与低语声。",
    muzzle: "射击时枪口绽放出一圈圈高频震荡的淡粉色音波环，击发声并非轰鸣，而是某种令人头皮发麻、直刺灵魂的高亢尖叫。",
    flavor: "痛楚是未被理解的狂喜，而每一次扣动扳机，都是一场献给感官的终极盛宴。",
  },
  {
    id: "tzeentch",
    name: "奸奇·诡道千眼",
    tag: "命运变幻 / 晶体符文 / 虚空蓝焰",
    look: "枪身由不断自行微调几何角度的深钴蓝水晶与流动液态金铸造而成。枪体各处雕琢着繁复的秘教符文，原本机械结构的缝隙间长着数只大小不一、瞳孔泛着金光的活体眼球，它们会随着玩家的视线诡异地四处转动。",
    reload: "拔出弹匣时，内部没有实体子弹，而是倒映着不断坍缩重组的微型星系；符文会按照未来的击发顺序依次亮起。",
    muzzle: "射出的是不可捉摸的蓝粉色变异烈火，弹道周围的空间隐隐产生现实撕裂的波纹。",
    flavor: "在你握紧它的前一千年，它射出的每一发子弹就已经命中了注定之人。",
  },
  {
    id: "nurgle",
    name: "纳垢·慈父溃疽",
    tag: "腐化生化 / 锈蚀真菌 / 脓液横流",
    look: "原本精密的枪械早已被锈蚀得斑驳不堪，呈现出生病的青绿色与腐败黄褐色。枪管上附着着不断微微搏动的暗黄色脓包与灰白色真菌孢子，几根生锈的铜管暴露在外，正滴答渗落着具有微弱腐蚀性的粘稠黏液。",
    reload: "换弹时枪械会发出“咕嘟”的胃部反刍声，伴随着几只绿头苍蝇从导气孔中被惊飞散开。",
    muzzle: "枪口伴随着一声沉闷的泥浆爆裂声，喷出浑浊的黄绿色毒雾与飞溅的酸液，并在空气中留下久久不散的腐烂甜味。",
    flavor: "不要害怕腐朽，我的孩子。在这层层溃烂之下，繁衍着世间最生机勃勃的爱。",
  },
  {
    id: "jade",
    name: "金镶玉·传世青岚",
    tag: "温润内敛 / 宫廷金石 / 传世重器",
    look: "枪身主体由一整块上等极品碧玉掏膛雕琢而成，触手冰凉温润；外部以极其精细的纯金错金工艺勾勒出缠枝莲纹与流云纹饰。扳机与机匣连接处嵌有一颗透光的羊脂白玉，枪机闭锁严丝合缝，既是杀人利器，亦是传世国宝。",
    reload: "拉动枪栓与弹匣锁定时，发出的不是粗糙的机械摩擦声，而是如古钟玉磬相击般的空灵清鸣。",
    muzzle: "开火时金丝纹路微光流转，枪口火光如同一抹稍纵即逝的金色游龙，带起清冽的破空风声，不留半点硝烟烟尘。",
    flavor: "君子藏器于身，待时而动。温润其表，杀伐其里。",
  },
  {
    id: "cyber",
    name: "赛博朋克·超频过载",
    tag: "高科技低生活 / 霓虹RGB / 故障故障艺术（Glitch）",
    look: "全哑光碳纤维骨架，侧面装有一块闪烁着电量与弹药余量的半透明全息HUD屏。黄色高压警示胶带随意缠绕着外露的液冷散热管，枪身布满街头黑客喷涂的荧光品红涂鸦，透明聚合物机匣下能清晰看到发热跳火的微型电容。",
    reload: "退弹时伴随着散热阀“嗤——”的一声白气高压喷射，HUD界面短暂出现0.5秒的乱码蓝屏闪烁（Glitch效果）。",
    muzzle: "电磁加速导轨亮起耀眼的青色光芒，开火瞬间爆发出刺目的电弧枪口焰与高频啸叫。",
    flavor: "固件已破解，安全协议已删除。享受保修失效后的绝对射速吧，夜之城没有明天。",
  },
];

const GUN_SLOT_MAX = 4;
const GUN_CARRY_ROLES = [
  { id: 'main', name: '主手', hint: '主力配枪，双手持握或胸前战术挂带随时出枪。' },
  { id: 'side', name: '副手', hint: '腰间或腿部快拔枪套，应急或近距突袭时瞬时拔出。' },
  { id: 'back', name: '背负', hint: '战术背带负于背后，按战况切换使用（远狙 / 破门 / 重压制）。' },
  { id: 'hidden', name: '暗藏', hint: '藏于风衣内衬、腋下或踝部隐蔽携行，非必要不显露。' },
];

/* 弹药 × 附魔「战术共鸣」词条：纯规则联动，覆盖全部 10 弹种与 10 附魔。 */
const GUN_RESONANCES = [
  { id: 'void_pierce', ammo: 'rsnp', enchant: 'force', name: '虚空穿凿',
    desc: '超高初速钢钉叠力场贯通，无视常规装甲偏转与厚重掩体，连同灵能护盾一并贯穿。' },
  { id: 'acid_core', ammo: 'rsnp', enchant: 'acid', name: '蚀骨穿芯',
    desc: '硬质钢钉带入活体酸蚀符文，在装甲深处与内腔持续溶蚀扩孔。' },
  { id: 'flesh_rot', ammo: 'rip', enchant: 'poison', name: '血肉溃散',
    desc: '空腔破片撕裂表皮并瞬时灌注神经毒素，对软目标造成剧痛、失能与大面积溃败。' },
  { id: 'wither_bloom', ammo: 'rip', enchant: 'necro', name: '枯萎绽放',
    desc: '预制破片在创口内四散并携黯蚀余烬，令软组织迅速坏死且封死常规战地医疗。' },
  { id: 'shock_dome', ammo: 'aphe', enchant: 'thunder', name: '内爆震穹',
    desc: '延时穿甲爆破叠加环形音爆震波，在掩体与载具内腔引爆致命超压冲击。' },
  { id: 'neural_arc', ammo: 'semp', enchant: 'bolt', name: '过载神经链',
    desc: '电磁脉冲与蓝白高压电弧共振传导，瞬间瘫痪义体与机械集群并引发连锁短路。' },
  { id: 'soul_seeker', ammo: 'sap', enchant: 'psychic', name: '猎魂导引',
    desc: '微导引智能弹道锁死意识波动，绕过物理防御直击中枢引发剧烈恐惧或休克。' },
  { id: 'melt_inferno', ammo: 'api', enchant: 'fire', name: '熔核炼狱',
    desc: '钨合金穿甲纵火叠加凝固态以太火，贯穿装甲后引燃内腔并强制打断护盾再生。' },
  { id: 'scorch_storm', ammo: 'aphei', enchant: 'fire', name: '焦土风暴',
    desc: '穿爆燃三重毁伤叠以太烈焰，对装甲载具与工事形成毁灭性二次殉爆。' },
  { id: 'melt_breach', ammo: 'aphei', enchant: 'acid', name: '溶甲爆裂',
    desc: '穿爆燃破开外壳同时泼洒强酸黏液，持续瓦解重装护甲与掩体结构强度。' },
  { id: 'blinding_halo', ammo: 'las', enchant: 'radiant', name: '致盲圣辉',
    desc: '零后坐光速激光叠晨曦烈芒，灼盲视野并彻底破除隐形、光学迷彩与暗影潜行。' },
  { id: 'thermal_shatter', ammo: 'pls', enchant: 'cold', name: '热胀脆裂',
    desc: '过热等离子与极寒霜晶瞬间冷热对冲，令厚重装甲急剧脆化崩裂。' },
  { id: 'annihilate_beam', ammo: 'pbr', enchant: 'force', name: '湮灭射流',
    desc: '高能粒子束叠纯能量力场冲击，兼具极端贯穿力与无视偏转的毁灭动能。' },
  { id: 'silent_decay', ammo: 'pbr', enchant: 'necro', name: '寂灭射线',
    desc: '带电粒子射流裹挟死寂暗晕，沿弹道瓦解生机并留下难以修复的坏死焦痕。' },
];

/* 枪械定制不留日志（v2.9.0 起）；v2 升级为多槽位枪械栏（上限 4 把），兼容 v1 单枪存档。 */
function gunSlotDefault(id, equipped, carry) {
  return {
    id: id || 'g1',
    equipped: equipped !== false,
    carry: carry || '',
    name: '',
    cat: '',
    mode: '',
    ammo: '',
    enchant: '',
    parts: {},
    grade: '',
    skin: '',
    skinDesc: '',
    skinPreset: '',
    skins: [],
    skinAt: 0,
    builtAt: 0,
  };
}
function gunDefault() {
  return gunSlotDefault('g1', true, '');
}
function gunRootDefault() {
  return { v: 2, activeId: 'g1', slots: [gunSlotDefault('g1', true, '')] };
}

/* 固定枚举查询：认不出的 id 一律当没选。 */
function gunPickDef(arr, id) {
  const k = clean(id);
  for (let i = 0; i < arr.length; i++) if (arr[i].id === k) return arr[i];
  return null;
}
function gunCatDef(id) { return gunPickDef(GUN_CATS, id); }
function gunModeDef(id) { return gunPickDef(GUN_MODES, id); }
function gunAmmoDef(id) { return gunPickDef(GUN_AMMOS, id); }
function gunGradeDef(id) { return gunPickDef(GUN_GRADES, id); }
function gunEnchantDef(id) { return gunPickDef(GUN_ENCHANTS, id); }
function gunCarryDef(id) { return gunPickDef(GUN_CARRY_ROLES, id); }
function gunResonanceDef(ammoId, enchantId) {
  const a = clean(ammoId), e = clean(enchantId);
  if (!a || !e) return null;
  for (let i = 0; i < GUN_RESONANCES.length; i++) {
    if (GUN_RESONANCES[i].ammo === a && GUN_RESONANCES[i].enchant === e) return GUN_RESONANCES[i];
  }
  return null;
}
/* 配件按组取：group 是 GUN_PARTS 里的一项，id 是它 list 里的一个。
   注意 GUN_PARTS 用的是 key 不是 id，所以这里不能复用 gunPickDef。 */
function gunPartGroup(key) {
  const k = clean(key);
  for (let i = 0; i < GUN_PARTS.length; i++) if (GUN_PARTS[i].key === k) return GUN_PARTS[i];
  return null;
}
function gunPartDef(key, id) {
  const g = gunPartGroup(key);
  return g ? gunPickDef(g.list, id) : null;
}

/* ---- 收下来的皮肤还得过一遍质检 ----------------------------------------
   gunSkinNorm 只管形状（能读出来就算），存档回读走的也是它，所以不能在这儿
   卡太死，否则老存档会被判成坏数据。质检单开一道，只管副模型刚给的那批。      */

const GUN_SKIN_PROSE = /[。！？；，、：""''「」『』《》〈〉…（）()\[\]【】\n\r"'！?;:,.]/;
const GUN_SKIN_TALK = /^(?:玩家|用户|要求|需要|这(?:是|里|把|个)|下面|以下|好的|好的[，,]|首先|根据|为了让|我要|我们|风格(?:是|需要))/;
function gunSkinBadName(name) {
  const s = clean(name);
  if (s.length < 2 || s.length > 12) return true;
  if (GUN_SKIN_PROSE.test(s)) return true;
  if (GUN_SKIN_TALK.test(s)) return true;
  return false;
}
function gunSkinBadLook(look) {
  const s = clean(look);
  if (s.length < 24) return true;
  return false;
}
function gunSkinWhy(o) {
  if (!o) return '读不出来';
  if (gunSkinBadName(o.name)) return '名字不像涂装型号（「' + String(o.name || '').slice(0, 16) + '」）';
  if (gunSkinBadLook(o.look)) return '外观描写太短或不成句（「' + String(o.look || '').slice(0, 16) + '」）';
  return null;
}

function gunSkinNorm(src) {
  if (!src || typeof src !== 'object') return null;
  const name = clean(src.name).slice(0, 24);
  const tag = clean(src.tag).slice(0, GUN_SKIN_TAG_MAX);
  const reload = clean(src.reload).slice(0, GUN_SKIN_FX_MAX);
  const muzzle = clean(src.muzzle).slice(0, GUN_SKIN_FX_MAX);
  const flavor = clean(src.flavor).slice(0, GUN_SKIN_FLAVOR_MAX);
  let look = clean(src.look).slice(0, GUN_SKIN_LOOK_MAX);
  if (!look) look = clean(src.desc).slice(0, GUN_SKIN_LOOK_MAX);
  if (!name || !look) return null;
  const o = { name: name, tag: tag, look: look, reload: reload, muzzle: muzzle, flavor: flavor };
  o.desc = gunSkinDesc(o);
  return o;
}

GUN_SKIN_PRESETS.forEach(function (p) { p.desc = gunSkinDesc(p); });

function gunSkinDesc(o) {
  const bits = [];
  if (o.tag) bits.push('［' + o.tag + '］');
  if (o.look) bits.push(o.look);
  if (o.reload) bits.push('换弹/检视：' + o.reload);
  if (o.muzzle) bits.push('开火/枪口：' + o.muzzle);
  if (o.flavor) bits.push('「' + o.flavor + '」');
  return bits.join(' ');
}

function gunSkinFromMarkdown(raw) {
  const txt = String(raw || '').replace(/\r\n?/g, '\n');
  let blocks = txt.split(/\n(?=[ \t]*#{1,6}[ \t]*(?:选项|Option))/i);
  if (blocks.length < 2) blocks = txt.split(/\n(?=[ \t]*#{1,6}[ \t])/);
  if (blocks.length < 2) blocks = txt.split(/\n(?=[ \t]*(?:\*\*)?(?:选项|Option)[ \t]*\d)/i);
  const out = [];
  blocks.forEach(function (blk) {
    const head = (blk.split('\n')[0] || '').trim();
    if (!/\S/.test(head)) return;
    const nm = head.match(/【([^】]{1,24})】/);
    let name = nm ? nm[1] : head.replace(/[#*\s]/g, '').replace(/^(?:选项|Option)\s*\d*\s*[:：]?/i, '');
    name = clean(name).replace(/^[:：\s]+/, '').replace(/\*\*/g, '').slice(0, 24);
    function field(re) {
      const m = String(blk).match(re);
      if (!m) return '';
      return clean(String(m[1]).replace(/\*\*/g, '')).replace(/^[-–—·•\s]+/, '').trim();
    }
    const tag = field(/风格标签[^\n]*?[:：]\s*([^\n]+)/);
    const look = field(/外观描写[^\n]*?[:：]\s*([^\n]+)/);
    const reload = field(/换弹\s*[\/／]?\s*检视[^\n]*?[:：]\s*([^\n]+)/);
    const muzzle = field(/开火\s*[\/／]?\s*枪口[^\n]*?[:：]\s*([^\n]+)/);
    const flavor = field(/风味文本[^\n]*?[:：]\s*([^\n]+)/);
    if (!name || !look) return;
    out.push({ name: name, tag: tag, look: look, reload: reload, muzzle: muzzle, flavor: flavor });
  });
  return out;
}

function gunSkinParse(raw) {
  const txt = String(raw || '');
  let arr = [];
  try {
    const data = parseJsonLoose(txt);
    arr = (data && Array.isArray(data.items)) ? data.items : (Array.isArray(data) ? data : []);
  } catch (e) {
    arr = [];
  }
  if (arr.length) return arr;
  return gunSkinFromMarkdown(txt);
}

/* 规范化单把枪槽位对象（v1 单枪与 v2 槽位共用）。 */
function gunSlotNorm(raw, fallbackId) {
  const g = gunSlotDefault(fallbackId || 'g1', true, '');
  if (!raw || typeof raw !== 'object') return g;
  const rid = clean(raw.id);
  if (rid) g.id = rid.slice(0, 16);
  g.equipped = raw.equipped === undefined ? true : !!raw.equipped;
  const cr = gunCarryDef(raw.carry); if (cr) g.carry = cr.id;
  g.name = clean(raw.name).slice(0, GUN_NAME_MAX);
  const c = gunCatDef(raw.cat); if (c) g.cat = c.id;
  const m = gunModeDef(raw.mode); if (m) g.mode = m.id;
  const a = gunAmmoDef(raw.ammo); if (a) g.ammo = a.id;
  const en = gunEnchantDef(raw.enchant); if (en) g.enchant = en.id;
  const rawParts = (raw.parts && typeof raw.parts === 'object') ? raw.parts : {};
  GUN_PARTS.forEach(function (p) {
    const hit = gunPartDef(p.key, rawParts[p.key]);
    if (hit) g.parts[p.key] = hit.id;
  });
  const gd = gunGradeDef(raw.grade); if (gd) g.grade = gd.id;
  g.skin = clean(raw.skin).slice(0, 24);
  g.skinDesc = clean(raw.skinDesc).slice(0, 160);
  const pre = gunSkinPresetDef(raw.skinPreset);
  g.skinPreset = pre ? pre.id : '';
  const sk = Array.isArray(raw.skins) ? raw.skins : [];
  sk.forEach(function (x) {
    if (g.skins.length >= GUN_SKIN_MAX) return;
    const o = gunSkinNorm(x);
    if (o) g.skins.push(o);
  });
  if (!g.skins.length) { g.skin = ''; g.skinDesc = ''; }
  else {
    let sel = null;
    g.skins.forEach(function (x) { if (x.name === g.skin) sel = x; });
    if (sel) g.skinDesc = sel.desc;
    else { g.skin = ''; g.skinDesc = ''; }
  }
  if (g.skinPreset) {
    const p = gunSkinPresetDef(g.skinPreset);
    if (p) { g.skin = p.name; g.skinDesc = p.desc; }
    else g.skinPreset = '';
  }
  g.skinAt = Number(raw.skinAt) || 0;
  g.builtAt = Number(raw.builtAt) || 0;
  return g;
}

function gunNextId(slots) {
  const used = {};
  (slots || []).forEach(function (s) { if (s && s.id) used[s.id] = 1; });
  for (let n = 1; n <= 99; n++) {
    const id = 'g' + n;
    if (!used[id]) return id;
  }
  return 'g' + Date.now();
}

function gunRootRead() {
  const raw = getVar('chat', VAR_GUN);
  if (!raw || typeof raw !== 'object') return gunRootDefault();
  /* v2 多槽位结构 */
  if (Array.isArray(raw.slots)) {
    const slots = [];
    const seen = {};
    raw.slots.forEach(function (item, idx) {
      if (slots.length >= GUN_SLOT_MAX) return;
      const s = gunSlotNorm(item, 'g' + (idx + 1));
      if (seen[s.id]) s.id = gunNextId(slots);
      seen[s.id] = 1;
      slots.push(s);
    });
    if (!slots.length) slots.push(gunSlotDefault('g1', true, ''));
    const aid = clean(raw.activeId);
    const activeOk = slots.some(function (s) { return s.id === aid; });
    return { v: 2, activeId: activeOk ? aid : slots[0].id, slots: slots };
  }
  /* v1 单枪无损迁移 -> 落入 1 号槽位并设为已装备 */
  const migrated = gunSlotNorm(raw, 'g1');
  migrated.id = 'g1';
  migrated.equipped = true;
  return { v: 2, activeId: 'g1', slots: [migrated] };
}

function gunRootWrite(root) {
  setVar('chat', VAR_GUN, root);
}

function gunFindSlot(root, id) {
  const k = clean(id);
  const slots = (root && Array.isArray(root.slots)) ? root.slots : [];
  if (k) {
    for (let i = 0; i < slots.length; i++) if (slots[i].id === k) return slots[i];
  }
  return null;
}

function gunActiveSlot(root) {
  const r = root || gunRootRead();
  return gunFindSlot(r, r.activeId) || r.slots[0];
}

/* 兼容旧调用：返回当前激活槽位；按 ID 查询请用 gunReadById。 */
function gunRead() {
  return gunActiveSlot(gunRootRead());
}

function gunReadById(id) {
  const r = gunRootRead();
  return gunFindSlot(r, id);
}

/* 返回所有已配齐的枪械，供自定义单位下拉选枪使用。 */
function gunListReady() {
  const r = gunRootRead();
  const out = [];
  r.slots.forEach(function (g, idx) {
    if (!gunReady(g)) return;
    const cat = gunCatDef(g.cat), mode = gunModeDef(g.mode), ammo = gunAmmoDef(g.ammo);
    const cr = gunCarryDef(g.carry), res = gunResonanceDef(g.ammo, g.enchant);
    out.push({
      id: g.id,
      idx: idx + 1,
      name: g.name,
      cat: cat ? cat.id : '',
      catName: cat ? cat.name : '',
      modeName: mode ? mode.name : '',
      ammoCode: ammo ? ammo.code : '',
      ammoName: ammo ? ammo.name : '',
      carry: cr ? cr.id : '',
      carryName: cr ? cr.name : '',
      equipped: !!g.equipped,
      resonanceName: res ? res.name : '',
    });
  });
  return out;
}

/* 四项都选齐了才算配置完成。 */
function gunReady(g) {
  return !!(g && g.name && gunCatDef(g.cat) && gunModeDef(g.mode) && gunAmmoDef(g.ammo));
}

function gunWhy(g) {
  const miss = [];
  if (!g.name) miss.push('名称');
  if (!gunCatDef(g.cat)) miss.push('种类');
  if (!gunModeDef(g.mode)) miss.push('击发模式');
  if (!gunAmmoDef(g.ammo)) miss.push('弹药类型');
  if (!miss.length) return '';
  return '待补全必要参数：' + miss.join('、') + '。';
}

function gunPartLine(g) {
  const out = [];
  GUN_PARTS.forEach(function (p) {
    const hit = gunPartDef(p.key, g.parts[p.key]);
    if (hit) out.push(hit.name);
  });
  return out.join('、');
}

function gunPartList(g) {
  const out = [];
  GUN_PARTS.forEach(function (p) {
    const hit = gunPartDef(p.key, g.parts[p.key]);
    if (hit) out.push({ key: p.key, group: p.name, id: hit.id, name: hit.name, desc: hit.desc });
  });
  return out;
}

function gunState() {
  const root = gunRootRead();
  const g = gunActiveSlot(root);
  const cat = gunCatDef(g.cat), mode = gunModeDef(g.mode), ammo = gunAmmoDef(g.ammo);
  const en = gunEnchantDef(g.enchant), cr = gunCarryDef(g.carry);
  const res = gunResonanceDef(g.ammo, g.enchant);
  let equippedCount = 0;
  let readyEquippedCount = 0;
  const slots = root.slots.map(function (s, idx) {
    const sc = gunCatDef(s.cat), sm = gunModeDef(s.mode), sa = gunAmmoDef(s.ammo);
    const sg = gunGradeDef(s.grade), scr = gunCarryDef(s.carry);
    const sr = gunResonanceDef(s.ammo, s.enchant);
    const ready = gunReady(s);
    if (s.equipped) {
      equippedCount += 1;
      if (ready) readyEquippedCount += 1;
    }
    return {
      id: s.id,
      idx: idx + 1,
      name: s.name,
      cat: sc ? sc.id : '',
      catName: sc ? sc.name : '',
      modeName: sm ? sm.name : '',
      ammoCode: sa ? sa.code : '',
      gradeName: sg ? sg.name : '',
      carry: scr ? scr.id : '',
      carryName: scr ? scr.name : '',
      equipped: !!s.equipped,
      ready: ready,
      active: s.id === root.activeId,
      resonanceName: sr ? sr.name : '',
    };
  });
  const out = {
    v: 2,
    activeId: root.activeId,
    slotMax: GUN_SLOT_MAX,
    equippedCount: equippedCount,
    readyEquippedCount: readyEquippedCount,
    slots: slots,
    equipped: !!g.equipped,
    carry: cr ? cr.id : '',
    carryName: cr ? cr.name : '',
    carryHint: cr ? cr.hint : '',
    carryRoles: GUN_CARRY_ROLES.map(function (x) { return { id: x.id, name: x.name, hint: x.hint, on: x.id === g.carry }; }),
    resonance: res ? { id: res.id, name: res.name, desc: res.desc } : null,
    on: gunReady(g),
    name: g.name,
    cat: cat ? cat.id : '',
    catName: cat ? cat.name : '',
    catHint: cat ? cat.hint : '',
    mode: mode ? mode.id : '',
    modeName: mode ? mode.name : '',
    modeHint: mode ? mode.hint : '',
    ammo: ammo ? ammo.id : '',
    ammoName: ammo ? ammo.name : '',
    ammoCode: ammo ? ammo.code : '',
    ammoDesc: ammo ? ammo.desc : '',
    enchant: g.enchant,
    enchantName: en ? en.name : '',
    enchantEn: en ? en.en : '',
    enchantInfo: en ? {
      id: en.id, name: en.name, en: en.en, look: en.look,
      lookDesc: en.lookDesc, mech: en.mech, mechDesc: en.mechDesc,
    } : null,
    enchants: GUN_ENCHANTS.map(function (x) {
      return {
        id: x.id, name: x.name, en: x.en, look: x.look, lookDesc: x.lookDesc,
        mech: x.mech, mechDesc: x.mechDesc, on: x.id === g.enchant,
      };
    }),
    grade: g.grade,
    gradeName: (function () { const x = gunGradeDef(g.grade); return x ? x.name : ''; })(),
    gradeHint: (function () { const x = gunGradeDef(g.grade); return x ? x.hint : ''; })(),
    parts: GUN_PARTS.map(function (p) {
      const hit = gunPartDef(p.key, g.parts[p.key]);
      return {
        key: p.key, name: p.name, hint: p.hint,
        cur: hit ? hit.id : '', curName: hit ? hit.name : '', curDesc: hit ? hit.desc : '',
        list: p.list.map(function (x) { return { id: x.id, name: x.name, desc: x.desc, on: !!hit && x.id === hit.id }; }),
      };
    }),
    grades: GUN_GRADES.map(function (x) { return { id: x.id, name: x.name, hint: x.hint, on: x.id === g.grade }; }),
    partLine: gunPartLine(g),
    skin: g.skin,
    skinDesc: g.skinDesc,
    skinPreset: g.skinPreset,
    presets: GUN_SKIN_PRESETS.map(function (x) {
      return {
        id: x.id, name: x.name, tag: x.tag, look: x.look, reload: x.reload,
        muzzle: x.muzzle, flavor: x.flavor, on: x.id === g.skinPreset,
      };
    }),
    skinInfo: (function () {
      const x = gunSkinCur(g);
      if (!x) return null;
      return { name: x.name, tag: x.tag, look: x.look, reload: x.reload, muzzle: x.muzzle, flavor: x.flavor };
    })(),
    skins: g.skins.map(function (x) {
      return {
        name: x.name, tag: x.tag, look: x.look, reload: x.reload, muzzle: x.muzzle,
        flavor: x.flavor, desc: x.desc, on: x.name === g.skin,
      };
    }),
    skinAt: g.skinAt,
    builtAt: g.builtAt,
    cats: GUN_CATS.map(function (x) { return { id: x.id, name: x.name, hint: x.hint, on: x.id === g.cat }; }),
    modes: GUN_MODES.map(function (x) { return { id: x.id, name: x.name, hint: x.hint, on: x.id === g.mode }; }),
    ammos: GUN_AMMOS.map(function (x) { return { id: x.id, code: x.code, name: x.name, desc: x.desc, on: x.id === g.ammo }; }),
  };
  out.why = out.on ? '' : gunWhy(g);
  return out;
}

/* 槽位管理：切换 / 新增 / 复制 / 删除 / 装备开关 */
function gunSelect(id) {
  const root = gunRootRead();
  const hit = gunFindSlot(root, id);
  if (!hit) return { ok: false, msg: '未找到指定枪械槽位。' };
  root.activeId = hit.id;
  gunRootWrite(root);
  return { ok: true, id: hit.id, state: gunState() };
}

function gunNew() {
  const root = gunRootRead();
  if (root.slots.length >= GUN_SLOT_MAX) {
    return { ok: false, msg: '枪械栏最多容纳 ' + GUN_SLOT_MAX + ' 把枪械。' };
  }
  const nid = gunNextId(root.slots);
  const slot = gunSlotDefault(nid, true, '');
  root.slots.push(slot);
  root.activeId = nid;
  gunRootWrite(root);
  return { ok: true, id: nid, state: gunState() };
}

function gunCopy(id) {
  const root = gunRootRead();
  if (root.slots.length >= GUN_SLOT_MAX) {
    return { ok: false, msg: '枪械栏已满（最多 ' + GUN_SLOT_MAX + ' 把），无法复制。' };
  }
  const src = gunFindSlot(root, id) || gunActiveSlot(root);
  const nid = gunNextId(root.slots);
  const clone = gunSlotNorm(JSON.parse(JSON.stringify(src)), nid);
  clone.id = nid;
  clone.equipped = true;
  if (clone.name) {
    const base = clone.name.replace(/\s*\d+$/, '').trim();
    clone.name = (base + ' 2').slice(0, GUN_NAME_MAX);
  }
  root.slots.push(clone);
  root.activeId = nid;
  gunRootWrite(root);
  return { ok: true, id: nid, state: gunState() };
}

function gunDel(id) {
  const root = gunRootRead();
  if (root.slots.length <= 1) {
    return { ok: false, msg: '至少保留 1 个枪械槽位；如需清空请点「拆解归零」。' };
  }
  const target = gunFindSlot(root, id) || gunActiveSlot(root);
  const idx = root.slots.indexOf(target);
  if (idx < 0) return { ok: false, msg: '未找到指定枪械槽位。' };
  root.slots.splice(idx, 1);
  if (root.activeId === target.id) {
    const next = root.slots[Math.min(idx, root.slots.length - 1)];
    root.activeId = next.id;
  }
  gunRootWrite(root);
  return { ok: true, state: gunState() };
}

function gunToggleEquip(id, want) {
  const root = gunRootRead();
  const target = gunFindSlot(root, id) || gunActiveSlot(root);
  if (!target) return { ok: false, msg: '未找到指定枪械槽位。' };
  target.equipped = (typeof want === 'boolean') ? want : !target.equipped;
  gunRootWrite(root);
  return { ok: true, id: target.id, equipped: target.equipped, state: gunState() };
}

function gunRandPick(arr) {
  if (!arr || !arr.length) return null;
  return arr[Math.floor(Math.random() * arr.length)];
}

/* 纯随机补全当前枪械栏未选定项：已选定的不动，且枪名与内置涂装预设不参与随机。 */
function gunRandom() {
  const root = gunRootRead();
  const g = gunActiveSlot(root);
  let changed = 0;
  if (!gunCatDef(g.cat)) { const x = gunRandPick(GUN_CATS); if (x) { g.cat = x.id; changed += 1; } }
  if (!gunModeDef(g.mode)) { const x = gunRandPick(GUN_MODES); if (x) { g.mode = x.id; changed += 1; } }
  if (!gunGradeDef(g.grade)) { const x = gunRandPick(GUN_GRADES); if (x) { g.grade = x.id; changed += 1; } }
  if (!gunCarryDef(g.carry)) { const x = gunRandPick(GUN_CARRY_ROLES); if (x) { g.carry = x.id; changed += 1; } }
  if (!gunAmmoDef(g.ammo)) { const x = gunRandPick(GUN_AMMOS); if (x) { g.ammo = x.id; changed += 1; } }
  if (!gunEnchantDef(g.enchant)) { const x = gunRandPick(GUN_ENCHANTS); if (x) { g.enchant = x.id; changed += 1; } }
  GUN_PARTS.forEach(function (p) {
    if (!gunPartDef(p.key, g.parts[p.key])) {
      const x = gunRandPick(p.list);
      if (x) { g.parts[p.key] = x.id; changed += 1; }
    }
  });
  if (!changed) {
    return { ok: true, changed: 0, msg: '当前枪械栏各项均已选定，未作改动。', state: gunState() };
  }
  if (gunReady(g) && !g.builtAt) g.builtAt = Date.now();
  gunRootWrite(root);
  return { ok: true, changed: changed, state: gunState() };
}

/* 改哪一项就传哪一项；name 传空串等于清掉名字。 */
function gunSet(patch) {
  const root = gunRootRead();
  const g = gunActiveSlot(root);
  const o = patch && typeof patch === 'object' ? patch : {};
  if (Object.prototype.hasOwnProperty.call(o, 'name')) {
    g.name = clean(o.name).slice(0, GUN_NAME_MAX);
  }
  if (Object.prototype.hasOwnProperty.call(o, 'cat')) {
    const c = gunCatDef(o.cat);
    g.cat = c ? c.id : '';
  }
  if (Object.prototype.hasOwnProperty.call(o, 'mode')) {
    const m = gunModeDef(o.mode);
    g.mode = m ? m.id : '';
  }
  if (Object.prototype.hasOwnProperty.call(o, 'ammo')) {
    const a = gunAmmoDef(o.ammo);
    g.ammo = a ? a.id : '';
  }
  if (Object.prototype.hasOwnProperty.call(o, 'enchant')) {
    const en = gunEnchantDef(o.enchant);
    g.enchant = en ? en.id : '';
  }
  if (Object.prototype.hasOwnProperty.call(o, 'carry')) {
    const cr = gunCarryDef(o.carry);
    g.carry = cr ? cr.id : '';
  }
  if (Object.prototype.hasOwnProperty.call(o, 'equipped')) {
    g.equipped = !!o.equipped;
  }
  if (Object.prototype.hasOwnProperty.call(o, 'part')) {
    const src = (o.part && typeof o.part === 'object') ? o.part : {};
    const grp = gunPartGroup(src.key);
    if (grp) {
      const hit = gunPartDef(grp.key, src.id);
      if (hit) g.parts[grp.key] = hit.id;
      else delete g.parts[grp.key];
    }
  }
  if (Object.prototype.hasOwnProperty.call(o, 'grade')) {
    const gd = gunGradeDef(o.grade);
    g.grade = gd ? gd.id : '';
  }
  if (gunReady(g) && !g.builtAt) g.builtAt = Date.now();
  gunRootWrite(root);
  return { ok: true, state: gunState() };
}

function gunSkinPresetDef(id) {
  return gunPickDef(GUN_SKIN_PRESETS, id);
}

function gunSkinCur(g) {
  let hit = null;
  if (g && g.skinPreset) hit = gunSkinPresetDef(g.skinPreset);
  if (hit) return hit;
  if (g && g.skin) g.skins.forEach(function (x) { if (x.name === g.skin) hit = x; });
  return hit;
}

function gunSkinPick(name) {
  const root = gunRootRead();
  const g = gunActiveSlot(root);
  const k = clean(name);
  let hit = null;
  g.skins.forEach(function (x) { if (x.name === k) hit = x; });
  if (!hit) return { ok: false, msg: '该涂装不在当前候选列表中，请重新生成。' };
  g.skinPreset = '';
  g.skin = hit.name;
  g.skinDesc = hit.desc;
  gunRootWrite(root);
  return { ok: true, state: gunState() };
}

function gunSkinPreset(id) {
  const root = gunRootRead();
  const g = gunActiveSlot(root);
  const k = clean(id);
  if (!k) {
    if (!g.skinPreset) return { ok: true, state: gunState() };
    g.skinPreset = '';
    g.skin = '';
    g.skinDesc = '';
    gunRootWrite(root);
    return { ok: true, state: gunState() };
  }
  const p = gunSkinPresetDef(k);
  if (!p) return { ok: false, msg: '未检索到对应涂装预设，请重新选择。' };
  g.skinPreset = p.id;
  g.skin = p.name;
  g.skinDesc = p.desc;
  gunRootWrite(root);
  return { ok: true, name: p.name, state: gunState() };
}

function gunSkinPrompt(g) {
  const cat = gunCatDef(g.cat), mode = gunModeDef(g.mode), ammo = gunAmmoDef(g.ammo);
  const parts = gunPartList(g);
  const gd = gunGradeDef(g.grade);
  const lines = [];
  lines.push('你在给一把专属枪械定涂装与外观。按玩家的要求，出 4 种个性分明的皮肤。');
  lines.push('');
  lines.push('【这把枪现在的底子】');
  lines.push('- 名字：' + (g.name || '（还没命名）'));
  lines.push('- 种类：' + (cat ? cat.name : '（还没定）'));
  lines.push('- 击发模式：' + (mode ? mode.name : '（还没定）'));
  lines.push('- 弹种：' + (ammo ? (ammo.code + ' ' + ammo.name) : '（还没定）'));
  if (gd) lines.push('- 评级：' + gd.name);
  if (parts.length) lines.push('- 挂件：' + parts.map(function (x) { return x.name; }).join('、'));
  lines.push('皮肤的描写要贴着这把枪的机械结构写：它是' + (cat ? cat.name : '枪') + '，'
    + (mode ? mode.name : '') + (parts.length ? '，身上带着上面那些挂件' : '')
    + '，别写成一把不属于这个枪型的武器。');
  lines.push('');
  lines.push('# 4 大风格维度要求（必须严格区分风格，禁止雷同）');
  lines.push('1. 【硬派/写实/废土风】：强调机械结构、工业改装、磨损战损或就地取材的粗粝感。');
  lines.push('2. 【高科技/未来/赛博风】：强调前沿材质（碳纤维、透明聚合物）、全息投影、RGB 霓虹流光或能量管线。');
  lines.push('3. 【超自然/有机/幻想风】：融入非机械元素（如异形生物骨骼、血管律动、魔法符文、活体结晶或锈蚀诅咒）。');
  lines.push('4. 【奢华/典雅/反差风】：强调极端工艺（镀金雕花、大理石象牙、贵族定制）或强烈的反差主题（二次元、糖果涂鸦等）。');
  lines.push('');
  lines.push('四条里的一条对应一种皮肤，四条各占一个维度，绝不允许两种皮肤在材质语言上撞车。');
  lines.push('玩家如果指定了风格，按玩家的来，但仍要凑满 4 种、彼此拉开距离。');
  lines.push('');
  lines.push('# 输出规范（四个选项都要凑齐下面这五块，一处不许省）');
  lines.push('');
  lines.push('### 选项 [编号]：【皮肤名称】');
  lines.push('- **风格标签**：[如：生物活体 / 废土改装 / 极简科技等]');
  lines.push('- **外观描写**：[重点描写枪身材质、主色调、纹理细节及磨损程度，60~100字，注重画面感]');
  lines.push('- **动态特效**：');
  lines.push('  - *换弹/检视*：[独特的动作细节或机械音效]');
  lines.push('  - *开火/枪口*：[枪口火焰、弹道光效或特殊声效]');
  lines.push('- **风味文本（Flavor Text）**：[一两句富有世界观色彩、幽默或沉重的背景台词/武器铭文]');
  lines.push('');
  lines.push('上面这五块，就是最后那个 JSON 里每项的六个键，一一对应：');
  lines.push('- name ← 皮肤名称，中文 2 到 8 个字，像涂装型号');
  lines.push('- tag ← 风格标签，2 到 8 个字');
  lines.push('- look ← 外观描写，60 到 100 字');
  lines.push('- reload ← 换弹/检视，20 到 50 字');
  lines.push('- muzzle ← 开火/枪口，20 到 50 字');
  lines.push('- flavor ← 风味文本，40 字以内');
  lines.push('');
  lines.push('只输出一个 JSON 对象，形如 {"items":[{...},{...},{...},{...}]}，四项都要有这六个键。');
  lines.push('不要解释，不要前言后语，不要代码块围栏。');
  lines.push('');
  lines.push('# 交之前自己过一遍，下面这几条错一条这批就作废');
  lines.push('1. name 只有名字本身，2 到 8 个字，像「霓虹废案」「骨血藤甲」。');
  lines.push('   绝不写句子、不写分析、不写「玩家要的是……」「需要把……做成四种……」，不带句号逗号。');
  lines.push('2. look 是一段成句的外观描写，不是零件清单：');
  lines.push('   写成「消音器、并联弹匣、枪托」这样堆名词的，作废重写。');
  lines.push('3. 每项都必须是完整的一条皮肤，不要拿分析、说明、前言来凑数。');
  lines.push('4. 四项一起交，缺项就整批作废。');
  return lines.join('\n');
}

function gunSkinText(req, cfg, g) {
  const lines = [];
  const cur = g || gunRead();
  lines.push('【玩家对皮肤的要求】');
  lines.push(clean(req) ? clean(req).slice(0, 600) : '（没写具体要求，按这把枪的配置和下面的剧情自己发挥。）');
  lines.push('');
  lines.push('【已有的涂装】');
  if (!cur.skins.length) lines.push('- 还没有。');
  else cur.skins.forEach(function (x) { lines.push('- ' + x.name + '：' + x.desc); });
  lines.push('');
  lines.push('【最近剧情】');
  let slice = [];
  try { slice = chatSlice(cfg && cfg.history ? cfg.history : 6); } catch (e) { slice = []; }
  if (!slice.length) lines.push('（没有可读的剧情，按这把枪的配置编。）');
  slice.forEach(function (m) { lines.push(m.role + '：' + String(m.text || '').replace(/\s+/g, ' ').slice(0, 900)); });
  return lines.join('\n');
}

async function gunSkinGen(req) {
  const cfg = aiCfg();
  if (!cfg.enabled) return { ok: false, msg: '副模型接口未启用：请先于「系统 → 模型同步」页面开启并配置接口。' };
  const guard = aiTransportReady(cfg);
  if (guard) return { ok: false, msg: guard };
  const initRoot = gunRootRead();
  const targetId = initRoot.activeId;
  const g0 = gunActiveSlot(initRoot);
  const sys = gunSkinPrompt(g0);
  const user = gunSkinText(req, cfg, g0);
  let raw = '';
  try {
    raw = cfg.transport === 'st'
      ? await aiViaSt(cfg, sys, user, { maxTokens: 2600, cap: false })
      : await aiFetch(cfg, sys, user, { maxTokens: 2600, cap: false });
  } catch (e) {
    return { ok: false, msg: String(e && e.message ? e.message : e) };
  }
  const arr = gunSkinParse(raw);
  const skins = [];
  const seen = {};
  const rejects = [];
  arr.forEach(function (src) {
    if (skins.length >= GUN_SKIN_MAX) return;
    const o = gunSkinNorm(src);
    if (!o) { rejects.push('读不出来'); return; }
    if (seen[o.name]) return;
    const why = gunSkinWhy(o);
    if (why) { rejects.push(why); return; }
    seen[o.name] = 1;
    skins.push(o);
  });
  if (!skins.length) {
    const tip = rejects.length ? '（异常原因：' + rejects[0] + '）' : '';
    return { ok: false, msg: '副模型本次未能生成有效涂装方案，请重试。' + tip };
  }
  const dropped = rejects.length;
  const root = gunRootRead();
  const g = gunFindSlot(root, targetId) || gunActiveSlot(root);
  const keep = g.skinPreset ? '' : g.skin;
  g.skins = skins;
  g.skinAt = Date.now();
  if (g.skinPreset) {
    const p = gunSkinPresetDef(g.skinPreset);
    if (p) { g.skin = p.name; g.skinDesc = p.desc; }
  } else {
    let still = null;
    skins.forEach(function (x) { if (x.name === keep) still = x; });
    if (still) { g.skin = still.name; g.skinDesc = still.desc; }
    else { g.skin = ''; g.skinDesc = ''; }
  }
  gunRootWrite(root);
  return { ok: true, added: skins.length, dropped: dropped, state: gunState() };
}

/* 拆解归零：只清空当前槽位，保留槽位 ID 与装备开关状态。 */
function gunReset() {
  const root = gunRootRead();
  const cur = gunActiveSlot(root);
  const idx = root.slots.indexOf(cur);
  const blank = gunSlotDefault(cur.id, cur.equipped, '');
  if (idx >= 0) root.slots[idx] = blank;
  gunRootWrite(root);
  return { ok: true, state: gunState() };
}

/* 单把枪的演出文案 */
function gunNarrateOne(g) {
  if (!gunReady(g)) return '';
  const cat = gunCatDef(g.cat), mode = gunModeDef(g.mode), ammo = gunAmmoDef(g.ammo);
  const cr = gunCarryDef(g.carry);
  const bits = [];
  const lead = cr ? ('我从' + cr.name + '位取出「' + g.name + '」') : ('我取出「' + g.name + '」');
  bits.push(lead + '——一把' + cat.name + '，' + mode.name + '。');
  bits.push('弹膛里上的是 ' + ammo.code + '（' + ammo.name + '）：' + ammo.desc);
  const en = gunEnchantDef(g.enchant);
  if (en) {
    bits.push('弹头压着一道附魔——' + en.name + '（' + en.en + '）：' + en.look + '，' + en.lookDesc + '。');
    bits.push('· ' + en.mech + '：' + en.mechDesc);
  }
  const res = gunResonanceDef(g.ammo, g.enchant);
  if (res) {
    bits.push('· 战术共鸣【' + res.name + '】：' + res.desc);
  }
  const gd = gunGradeDef(g.grade);
  if (gd) bits.push('评级 ' + gd.name + '——' + gd.hint + '。');
  const parts = gunPartList(g);
  if (parts.length) {
    bits.push('挂件：' + parts.map(function (x) { return x.name; }).join('、') + '。');
    parts.forEach(function (x) { bits.push('· ' + x.group + ' ' + x.name + '——' + x.desc); });
  }
  if (g.skin) {
    const sk = gunSkinCur(g);
    bits.push('枪身是「' + g.skin + '」' + (sk && sk.tag ? '——' + sk.tag : '') + '。');
    if (sk) {
      if (sk.look) bits.push(sk.look);
      if (sk.reload) bits.push('· 换弹/检视：' + sk.reload);
      if (sk.muzzle) bits.push('· 开火/枪口：' + sk.muzzle);
      if (sk.flavor) bits.push('· 铭文：' + sk.flavor);
    } else {
      bits.push(g.skinDesc);
    }
  }
  return bits.join('\n');
}

function gunNarrate(allEquipped) {
  if (allEquipped) {
    const root = gunRootRead();
    const list = root.slots.filter(function (s) { return s.equipped && gunReady(s); });
    if (!list.length) return '';
    return list.map(gunNarrateOne).join('\n\n');
  }
  return gunNarrateOne(gunRead());
}

function briefGunOneLines(g, headPrefix) {
  const cat = gunCatDef(g.cat), mode = gunModeDef(g.mode), ammo = gunAmmoDef(g.ammo);
  const cr = gunCarryDef(g.carry);
  const out = [];
  let head = (headPrefix || '【专属枪械】') + '「' + g.name + '」';
  if (cr) head += '[' + cr.name + ']';
  head += ' · ' + cat.name + ' · ' + mode.name;
  const gd = gunGradeDef(g.grade);
  if (gd) head += ' · ' + gd.name;
  out.push(head);
  out.push('- 弹种：' + ammo.code + ' ' + ammo.name + '（' + ammo.desc + '）');
  const en = gunEnchantDef(g.enchant);
  if (en) out.push('- 附魔：' + en.name + '（' + en.en + '）· ' + en.look + '——' + en.mech + '：' + en.mechDesc);
  const res = gunResonanceDef(g.ammo, g.enchant);
  if (res) out.push('- 战术共鸣：【' + res.name + '】' + res.desc);
  const parts = gunPartList(g);
  if (parts.length) out.push('- 配件：' + parts.map(function (x) { return x.name; }).join('、'));
  if (g.skin) {
    const sk = gunSkinCur(g);
    const customSkinDesc = (!sk && clean(g.skinDesc)) ? ('（' + clean(g.skinDesc) + '）') : '';
    out.push('- 涂装：' + g.skin + (sk && sk.tag ? '（' + sk.tag + '）' : '') + (sk && sk.look ? '——' + sk.look : customSkinDesc));
    if (sk && sk.reload) out.push('  · 换弹/检视：' + sk.reload);
    if (sk && sk.muzzle) out.push('  · 开火/枪口：' + sk.muzzle);
    if (sk && sk.flavor) out.push('  · 铭文：' + sk.flavor);
  }
  return out;
}

function briefGunPart() {
  let root = null;
  try { root = gunRootRead(); } catch (e) { return []; }
  const equipped = root.slots.filter(function (s) { return s.equipped && gunReady(s); });
  if (!equipped.length) return [];
  if (equipped.length === 1) {
    return [briefGunOneLines(equipped[0], '【专属枪械】').join('\n')];
  }
  const lines = ['【随身枪械】已装备 ' + equipped.length + ' 把'];
  equipped.forEach(function (g, i) {
    briefGunOneLines(g, (i + 1) + '. ').forEach(function (ln) { lines.push(ln); });
  });
  return [lines.join('\n')];
}

const gunApi = {
  state: gunState,
  listReady: gunListReady,
  cats: function () { return GUN_CATS.map(function (x) { return { id: x.id, name: x.name, hint: x.hint }; }); },
  modes: function () { return GUN_MODES.map(function (x) { return { id: x.id, name: x.name, hint: x.hint }; }); },
  ammos: function () { return GUN_AMMOS.map(function (x) { return { id: x.id, code: x.code, name: x.name, desc: x.desc }; }); },
  grades: function () { return GUN_GRADES.map(function (x) { return { id: x.id, name: x.name, hint: x.hint }; }); },
  carryRoles: function () { return GUN_CARRY_ROLES.map(function (x) { return { id: x.id, name: x.name, hint: x.hint }; }); },
  resonances: function () { return GUN_RESONANCES.map(function (x) { return { id: x.id, ammo: x.ammo, enchant: x.enchant, name: x.name, desc: x.desc }; }); },
  parts: function () {
    return GUN_PARTS.map(function (p) {
      return { key: p.key, name: p.name, hint: p.hint, list: p.list.map(function (x) { return { id: x.id, name: x.name, desc: x.desc }; }) };
    });
  },
  enchants: function () {
    return GUN_ENCHANTS.map(function (x) {
      return { id: x.id, name: x.name, en: x.en, look: x.look, lookDesc: x.lookDesc, mech: x.mech, mechDesc: x.mechDesc };
    });
  },
  select: gunSelect,
  newSlot: gunNew,
  copySlot: gunCopy,
  delSlot: gunDel,
  toggleEquip: gunToggleEquip,
  random: gunRandom,
  set: gunSet,
  skin: gunSkinGen,
  skinPick: gunSkinPick,
  skinPreset: gunSkinPreset,
  presets: function () {
    return GUN_SKIN_PRESETS.map(function (x) {
      return { id: x.id, name: x.name, tag: x.tag, look: x.look, reload: x.reload, muzzle: x.muzzle, flavor: x.flavor };
    });
  },
  narrate: gunNarrate,
  reset: gunReset,
  fill: function (text) { return fillBox(text); },
};
