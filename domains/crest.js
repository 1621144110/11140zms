/* ====================== 个人定制（性奴淫纹） ======================
   两套纹样：「淫堕铭刻」二十枚，把身体改造成公用器皿；「归心铭刻」五枚，
   只对 {{user}} 一人生效的驯化。同一个人身上可以叠多枚，但同一枚不会重复。

   每枚记三件事：刻在哪（part）、纹样长什么样（style）、生效后把人变成什么样（effect）。
   这里只记「谁身上刻了什么」：不吃 CREDITS、不吃材料、不占义体那 12 个槽位，
   不参与数值与结算，也不写世界书——它决定这段描写里那个人身上浮着什么字、
   会被逼成什么样。数据存聊天变量 `zb_crest`，每个聊天各一份。

   文案逐字照抄需求文档（v3.20.0 重置版：新增「部位」，名称与纹样、效果一并改写），
   一个标点都不改（分类名与「定位」这个标签是我们取的，不算文案）。 */
const VAR_CREST = 'zb_crest';
const CREST_PEOPLE_MAX = 5;
const CREST_NAME_MAX = 24;
/* 卡片排版：只认一行两列 / 一行四列，默认两列。脏值一律回两列——跟股市那边的排版开关同一个口径，
   存的是一个数字，面板照着它决定一行摆几张。 */
const CREST_COLS_LIST = [2, 4];
const CREST_COLS_DEF = 2;
function crestColsKey(v) {
  const n = Math.floor(Number(v));
  return CREST_COLS_LIST.indexOf(n) >= 0 ? n : CREST_COLS_DEF;
}

/* 分类名与一句定位：需求只给了二十五段文案，没给分类名，左图右史各取一个。 */
const CREST_CAT1_NAME = '淫堕铭刻';
const CREST_CAT1_HINT = '将身体改造成公用器皿，消解羞耻感与自我人格';
const CREST_CAT2_NAME = '归心铭刻';
const CREST_CAT2_HINT = '仅对单一生效者触发的情感驯化，使宿主在身心层面一步步入心';

const CREST_CAT1 = [
  { id: "a1", name: "精液储罐·小腹纹章",
    part: "小腹正中，向下延伸至耻骨上方。",
    style: "以带有液态金属光泽的粗犷荧光粉红字体刺出“肉便器♡”，下方配有一条指向耻骨的波浪箭头“~~~↓”，随呼吸微微起伏。",
    effect: "将宿主子宫改造为高容积活性储液囊，使其突破生理限制容纳大量精液而不外溢。吸入的精液会在体内转化为精纯的生命精气，持续滋养肉体，使皮肤保持温润弹性，并自动修复日常战斗或调教留下的轻微创伤。" },
  { id: "a2", name: "公共接口·股间纹章",
    part: "大腿内侧靠近私处的位置。",
    style: "以暗紫色活性墨水刺出倾斜手写体“欢迎使用~♡”，词尾缀有三颗依次缩小的空心小爱心。",
    effect: "屏蔽宿主下体的痛觉神经，将所有摩擦与撕裂感转化为成倍放大的快感信号。当处于多人使用状态时，私处会自发分泌带有催情香气的润滑黏液，使侵入者的体力消耗减半，同时大幅提升宿主的耐力。" },
  { id: "a3", name: "极乐套筒·耻丘纹章",
    part: "横跨耻骨联合上方。",
    style: "刺入醒目的亮黑色涂鸦字样“飞机杯♡”，字迹周围环绕着一圈锯齿状电流波纹。",
    effect: "赋予宿主阴道内壁超越常人的自主蠕动与吸附能力。检测到异物进入时，腔道内的肌肉群会自动模拟高速旋转与紧致抽吸的频率，无需宿主主动发力即可在短时间内榨取侵入者的精液，并在高潮瞬间释放微弱电流刺激对方。" },
  { id: "a4", name: "忠犬项圈·锁骨纹章",
    part: "右侧锁骨下方。",
    style: "以猩红色墨水刺出嚣张的涂鸦词汇“母狗♡”，旁边配有一个简易的骨头与项圈简笔画。",
    effect: "建立单向的服从精神契约。当主人发出特定指令时，宿主大脑皮层的理性思考区域会被瞬间抑制，强制进入高度顺从的本能状态；同时嗅觉灵敏度提升三倍，能够隔着衣物与人群精准分辨出主人的体味。" },
  { id: "a5", name: "反差开关·胸下纹章",
    part: "左侧乳房下缘的弧线处。",
    style: "刺入银白色反光字体“反差婊~”，日常状态下隐于皮肤纹理中，体温升高时才会浮现出妖冶的紫红色光芒。",
    effect: "赋予宿主双重状态切换能力。在公共场合或战斗中，宿主能维持冷漠与端庄；一旦私处或胸前图纹受到主人触碰，全身神经会在一秒内切换至高度敏感的淫靡模式，乳头迅速充血挺立，身体软绵无力。" },
  { id: "a6", name: "共享站台·臀部纹章",
    part: "左侧臀部最饱满的弧面上。",
    style: "刺入大号加粗的玫红色涂鸦“公交车♡”，字体下方画有一道横贯臀肉的虚线轨迹。",
    effect: "消除宿主的羞耻排斥反应，使其在暴露于他人视线或遭受群体侵犯时，体内分泌大量多巴胺与内啡肽。图纹会记录宿主接待过的对象数量，每增加一人，宿主的身体柔韧性与腰肢扭动幅度便随之增强。" },
  { id: "a7", name: "榨汁核心·乳晕纹章",
    part: "环绕双乳乳晕外缘。",
    style: "以乳白色荧光墨水刺出对称的弧形字样“产奶机器~♡”，字迹间穿插着滴落状的水滴符号。",
    effect: "永久激活并改造宿主乳腺，使其在未孕状态下也能持续产出甘甜浓郁的乳汁。当宿主陷入高潮或受到主人吸吮刺激时，乳汁分泌量会瞬间激增，且乳汁本身蕴含微弱的魔力恢复效果，饮用者可快速消除疲劳。" },
  { id: "a8", name: "后庭通道·腰窝纹章",
    part: "后腰双侧腰窝正上方。",
    style: "以深黑色墨水刺入直白的指示字样“后门专用↓♡”，箭头直指臀缝深处。",
    effect: "自动净化并扩张宿主的直肠末端，使后庭腔道具备自我清洁与恒温润滑的特性。在遭受后庭插入时，肠道内壁会自动分泌带有清凉薄荷感的黏液，隔绝疼痛与不适，让宿主从后庭开发出与阴道同等的剧烈快感。" },
  { id: "a9", name: "精液饥渴·舌面纹章",
    part: "舌头表面。",
    style: "刺入细小的暗金色小字“精液渴求♡”，日常难以察觉，唯有张口吐舌时才清晰可见。",
    effect: "重塑宿主的味觉神经，使精液的腥涩味在宿主口中转化为甘美的琼浆。宿主咽下的每一滴精液都会直接转化为精纯的魔力补充自身；若连续二十四小时未曾吞精，宿主的口腔便会自发分泌大量唾液，喉咙深处产生难以平息的干渴感。" },
  { id: "a10", name: "全自动泄欲·尾椎纹章",
    part: "尾椎骨末端上方，细密纹路延伸至大腿根部。",
    style: "刺入充满挑衅意味的亮紫色涂鸦“肉穴♡”，字样周围蔓延出如同蛛网般的神经纹路。",
    effect: "将宿主全身的痛觉、痒觉与部分触觉神经全部重定向至私处。无论宿主在战斗或日常中受到何种物理攻击、捆绑或拍打，所有的感官冲击都会绕过大脑痛觉中枢，直接转化为下体的剧烈收缩与潮吹冲动。" },
  { id: "a11", name: "羞耻展示·耻丘纹章",
    part: "环绕光滑的耻丘一圈。",
    style: "相框式金色洛可可花纹，顶部挂着蝴蝶结图案，框内正中央以娟秀字迹写着“毫无遮挡的嫩穴♡请尽情视奸~”。",
    effect: "耻丘被注视时生效。纹章永久维持耻丘部位的毛囊休眠，使肌肤如剥壳鸡蛋般光洁娇嫩；同时赋予该区域视觉感应能力，异性投来的炙热视线会直接转化为如同舌尖舔舐般的温热触感。" },
  { id: "a12", name: "正字契约·左腹纹章",
    part: "左侧小腹。",
    style: "绯红色方框印记，边框模仿印章的残破质感，顶部横写着“专属泄欲母狗♡”，方框内部留白，底端带有“请用肉棒打卡~”的波浪体字样。",
    effect: "宿主每次完成深层高潮或内射后，方框内会自动浮现出一笔闪耀荧光粉色的“正”字笔画。每攒满一个完整的“正”字，纹章便会释放一次洗涤精神疲惫的灵魂高潮，并将宿主的肌肤滋养得愈发水润柔滑。" },
  { id: "a13", name: "真空耻辱·腿环纹章",
    part: "大腿中上段的绝对领域区域。",
    style: "如同一枚倾斜盖下的红色方印，印着“裙下真空发情中♡”与“掀开裙子就能插的便器~”。",
    effect: "在日常穿搭中体验隐秘刺激时生效。当图纹暴露在空气与外界视线中时，会持续产生温热的催情电流，顺着大腿根部直通私处，让宿主在行走间因裙摆的每一次摆动而暗自情动湿润。" },
  { id: "a14", name: "检疫铭牌·左乳纹章",
    part: "左侧乳房上方。",
    style: "模仿圆形检疫印章的紫色图案，外圈为锯齿状圆环，内圈以醒目的粉蓝色粗体字写着“特级发情母猪♡已检疫合格”。",
    effect: "强化客体化羞耻心理的烙印纹章，具有微弱的视觉聚焦暗示。宿主在照镜子或低头时，视线会不由自主地被这枚如同商品盖章般的涂鸦吸引；自我贬低感与禁忌兴奋感交织，使其在支配者审视胸部时，胸口泛起大片粉红潮晕。" },
  { id: "a15", name: "甜乳刻度·乳侧纹章",
    part: "左侧乳房内侧半球。",
    style: "粉紫色奶瓶图案，瓶身带有容量刻度，旁边用冰蓝色俏皮字体写着“淫乱奶牛改造中♡吸吮即可出奶~”。",
    effect: "持续对局部乳腺组织施加温和的生物电刺激。当乳首受到唇舌含弄或手指捻动时，奶瓶图案会由下至上亮起粉光，促使乳腺分泌带有微甜香气的温热乳汁；伴随乳汁溢出，宿主会体验到强烈的母性羞耻感与胸腔酸胀快感。" },
  { id: "a16", name: "透视内窥·下腹纹章",
    part: "横跨下腹部。",
    style: "粉蓝双色边框画布，四角画着十字准星，中央用紫色荧光字写着“内部状态实况转播中”，底部带有波浪线装饰。",
    effect: "将内部物理状态投射至表皮的视觉系淫纹，可根据实际情况自动切换至性交型、肛交型及双穴型。当有异物或器官进入体内时，画布区域会以粉紫双色全息线条勾勒出内部被撑开的实时轮廓与深度数值；宿主低头即可看见腹内被填满的动态画面，这种直观的视觉反馈会大幅瓦解心理防线，使内壁敏感度成倍提升。" },
  { id: "a17", name: "受孕靶心·小腹纹章",
    part: "小腹正中央，对应子宫位置。",
    style: "三圈粉、蓝、紫交替的同心圆涂鸦靶心，正中心画着一颗被箭头射穿的樱花粉爱心，靶心外围写着“精液靶场·请瞄准深处发射♡”。",
    effect: "强化生殖腔感知与受孕渴望。在性交过程中，当侵入物顶撞到深处宫颈口时，小腹表面的靶心图纹会随撞击节奏亮起涟漪般的粉紫色光芒，并促使子宫颈口主动张开吸附。宿主低头看见小腹靶心随抽插亮起时，会产生被贯穿标记的战栗快感。" },
  { id: "a18", name: "肛交直通·臀缝纹章",
    part: "臀缝顶端至菊穴外围。",
    style: "环绕后庭的一圈粉紫色涂鸦花环，上方以冰蓝色箭头指入缝隙，旁边用歪斜的粉色字体写着“第二淫穴·无需润滑直通♡”。",
    effect: "重塑后庭神经末梢与括约肌弹性。纹章常态化释放温和的扩张信号，使后庭区域保持松软湿润，并将原本的异物撕裂痛感悉数改写为强烈的挤压快感。宿主在承受后方侵入时，会因违背自然生理功能的背德感而更快抵达高潮。" },
  { id: "a19", name: "深喉指引·颈颌纹章",
    part: "下颌底部延伸至喉结与颈侧。",
    style: "一条电光紫与樱花粉交错的虚线箭头，从下巴笔直指向咽喉深处，颈侧用冰川蓝手写体标注着“肉棒套筒♡”。",
    effect: "抑制咽反射并改造口腔快感区。当异物深入口腔触及咽喉时，颈侧纹章会释放清凉的镇静神经脉冲，消除恶心与窒息感，同时将食道上端的压迫感转化为类似阴道摩擦的快感。宿主被迫仰头展露下颌涂鸦时，会因沦为口穴飞机杯的姿态产生剧烈的心理战栗。" },
  { id: "a20", name: "粗暴欢迎·双臀纹章",
    part: "左右两侧臀瓣。",
    style: "左右臀瓣分别以霓虹粉与冰川蓝喷漆风格写着“用力打我♡”与“无套内射专用~”，文字外圈画着波浪形爆炸边框与凌乱的紫色小星星。",
    effect: "转化痛觉与冲击感。当臀部涂鸦区域受到拍打、抓握或撞击时，皮下液态金属墨水会将物理冲击波转化为高强度的多巴胺释放信号。臀峰上的露骨字样在视觉上挑动施虐欲，同时让宿主在每一次清脆的拍击声中体会到违背伦理的受虐狂喜。" },
];

const CREST_CAT2 = [
  { id: "b1", name: "心动频率·心口纹章",
    part: "左胸心口处。",
    style: "以淡粉色荧光墨水刺出精致手写体“只属于{{user}}♡”，字迹尾部延伸出一条细细的红线，缠绕成一颗跳动的小爱心。",
    effect: "图纹持续释放微弱的情感共鸣波。每当宿主与{{user}}发生性接触时，心口处的图纹便会散发出温暖的脉动，促使宿主大脑分泌大量催产素与多巴胺。宿主会在潜意识里将{{user}}视为唯一的安全港湾，好感度随每次呼吸稳步攀升，直至产生深沉的依恋。" },
  { id: "b2", name: "思念烙印·小腹纹章",
    part: "肚脐下方正中。",
    style: "以暗红色活性墨水刺出直白的涂鸦字样“想被{{user}}填满~♡”，字体边缘带有水波纹般的晕染效果。",
    effect: "建立单向的情感牵引。当{{user}}不在身边时，小腹图纹会泛起酥痒与温热感，让宿主不由自主地想起{{user}}的容貌、声音与体温。这种生理性的思念会迅速转化为强烈的好感与爱意，使宿主在重逢时表现出格外热情的主动迎合。" },
  { id: "b3", name: "甘甜沉沦·股间纹章",
    part: "大腿内侧靠近私处的位置。",
    style: "以乳白色珠光墨水刺出俏皮的字样“{{user}}的专属♡”，旁边点缀着三颗大小不一的粉红爱心。",
    effect: "重塑宿主的感官记忆。只有{{user}}的触碰能触发这枚图纹的隐藏效果，使宿主的皮肤敏感度大幅提升，并将所有亲密互动转化为深刻的心灵愉悦。宿主的大脑会自动将“快乐”与“{{user}}”深度绑定，从而在一次次接触中逐渐爱上{{user}}。" },
  { id: "b4", name: "温柔驯化·腰窝纹章",
    part: "后腰两侧的腰窝上方。",
    style: "以浅紫色墨水刺出对称的弧形涂鸦“好喜欢{{user}}~”，字迹在体温升高时会浮现出淡淡的玫瑰香气。",
    effect: "逐步消融宿主的戒备心与傲气。每当{{user}}从身后拥抱宿主或抚摸其腰部时，图纹散发出的玫瑰香气会安抚宿主的情绪，使其产生被珍视的幸福感。宿主对{{user}}的防备随之瓦解，好感度转化为直白的爱慕与顺从。" },
  { id: "b5", name: "灵魂共振·颈侧纹章",
    part: "右侧颈动脉搏动处。",
    style: "以细小的金色墨水刺出小巧的“{{user}}♡”，平时隐于肤色之下，唯独在宿主心动或羞涩时才会亮起微光。",
    effect: "将宿主的情感阈值向{{user}}倾斜。{{user}}的每一句夸奖、每一个眼神甚至不经意的动作，在宿主眼中都会被赋予双倍的魅力。宿主会发现自己无法移开落在{{user}}身上的视线，好感度在日常点滴中迅速累积，最终化作炽热而专一的爱恋。" },
];

/* 表里查一条。认不出的 id（老存档、手改坏）一律当没刻。 */
function crestPickDef(list, id) {
  const k = clean(id);
  if (!k) return null;
  for (let i = 0; i < list.length; i += 1) if (list[i].id === k) return list[i];
  return null;
}

/* 两套内置纹样 + 书里读到的淫纹，合成一张表：查 id、去重、排序都走这一张。
   次序是「内置在前、书里的按书序在后」，所以摘要与转录里的先后永远一样。 */
function crestAll() { return CREST_CAT1.concat(CREST_CAT2, CREST_DB ? CREST_DB.items : []); }

function crestFind(id) { return crestPickDef(CREST_CAT1, id) || crestPickDef(CREST_CAT2, id) || (CREST_MAP[clean(id)] || null); }

function crestDefault() {
  return { v: 1, act: 0, cols: CREST_COLS_DEF, people: [{ id: 'p1', name: '', marks: [] }], at: 0 };
}

/* {{user}} 是酒馆的宏：面板里照原文显示，落进摘要和输入框之前换成 persona 的名字。
   读不到 persona 就原样留着，让酒馆自己替换，绝不凭猜。 */
function crestMacro(text) {
  let s = String(text == null ? '' : text);
  let who = '';
  try {
    if (typeof Engine !== 'undefined' && Engine.augment && Engine.augment.persona) {
      const p = Engine.augment.persona();
      who = p && p.name ? String(p.name).trim() : '';
    }
  } catch (e) { who = ''; }
  if (who) s = s.replace(/\{\{user\}\}/gi, who);
  return s;
}

/* 一人一份的纹样：认不出的丢掉、重复的合并，次序永远按纹样表的原始次序走，
   免得副模型给的先后不同就排成两种样子。 */
function crestCleanMarks(list) {
  const got = {};
  (Array.isArray(list) ? list : []).forEach(function (x) {
    const d = crestFind(x);
    if (d) got[d.id] = 1;
  });
  return crestAll().filter(function (x) { return got[x.id]; }).map(function (x) { return x.id; });
}

function crestRead() {
  const p = crestDefault();
  let raw = null;
  try { raw = getVariables({ type: 'chat' })[VAR_CREST]; } catch (e) { raw = null; }
  if (!raw || typeof raw !== 'object') return p;
  p.cols = crestColsKey(raw.cols);
  const rows = Array.isArray(raw.people) ? raw.people.slice(0, CREST_PEOPLE_MAX) : [];
  const kept = [];
  const used = {};
  rows.forEach(function (row) {
    if (!row || typeof row !== 'object') return;
    let id = clean(row.id);
    if (!id || used[id]) {
      let n = 1;
      while (used['p' + n]) n += 1;
      id = 'p' + n;
    }
    used[id] = 1;
    kept.push({
      id: id,
      name: String(row.name == null ? '' : row.name).replace(/\s+/g, ' ').trim().slice(0, CREST_NAME_MAX),
      marks: crestCleanMarks(row.marks),
    });
  });
  if (kept.length) p.people = kept;
  const act = Math.floor(Number(raw.act));
  p.act = (act >= 0 && act < p.people.length) ? act : 0;
  p.at = Number(raw.at) || 0;
  return p;
}

function crestWrite(p) { setVar('chat', VAR_CREST, p); }

/* 只有「填了名字、也刻了至少一枚」的人才算数：空名字进摘要只会写出一句「的性奴淫纹」。 */
function crestNamed(p) {
  return (p && p.people ? p.people : []).filter(function (x) { return !!(x.name && x.marks.length); });
}

function crestReady(p) { return !!(p && crestNamed(p).length); }

function crestWhy(p) {
  if (!p || !p.people || !p.people.length) return '请先添加受刻目标。';
  const noName = p.people.filter(function (x) { return !x.name; }).length;
  const noMark = p.people.filter(function (x) { return x.name && !x.marks.length; }).length;
  if (!noName && !noMark) return '尚未选定任何淫纹图纹。';
  const miss = [];
  if (noName) miss.push(noName + ' 位受刻者尚未命名');
  if (noMark) miss.push(noMark + ' 位已命名目标尚未刻印图纹');
  return '待补全配置：' + miss.join('；') + '。';
}

function crestMarkName(id) {
  const d = crestFind(id);
  return d ? d.name : '';
}

/* 每个人一行：女A的性奴淫纹：淫纹A,淫纹B */
function crestLines(p) {
  return crestNamed(p).map(function (x) {
    return x.name + '的性奴淫纹：' + x.marks.map(crestMarkName).filter(Boolean).join(',');
  });
}

/* 去重后的图纹，按「第一次出现在谁身上」的次序排——先出现先写，后面的人再刻同一枚不再重复。 */
function crestUniq(p) {
  const seen = {};
  const out = [];
  crestNamed(p).forEach(function (x) {
    x.marks.forEach(function (id) {
      if (seen[id]) return;
      const d = crestFind(id);
      if (!d) return;
      seen[id] = 1;
      out.push(d);
    });
  });
  return out;
}

/* ====================== 世界书里的淫纹（v4.7.0） ======================

   名器库里那本书（_______AAA名器-淫纹.json）除了名器，还塞着一整批淫纹：
   comment 是「臀部淫纹-蝶栖软玉」，或是「淫纹套装二·夜海鲛珠-腿部-银汐漫踝」；
   正文是 <crest_setting> / 名称 / 分类 / 一、纹样构造（部位·形态·色泽）/
   二、动态与共鸣 / 三、好感增幅机制 / 四、描写方向。

   三件事按需求定死了：
   1. 书目沿用名器库那份（readSettings().mingqiBooks），一个入口两处用；
   2. 「分类：唯美纯爱」这类情感向的算「归心铭刻」，其余算「淫堕铭刻」；
   3. 结算摘要里书来的条目只写名字，正文留在世界书里（跟名器 v4.4.0 同一口径）。

   世界书开关也跟名器同一套：关着 + 蓝灯是默认，刻上就开、抹掉就关；
   写书只碰淫纹条目（按 uid 认），同一本书里的名器与规则条目一个字段都不动。 */
const CREST_SIG = '淫纹';
const CREST_CAT2_RE = '唯美|纯爱|归心|温存|情怀|恋慕|缱绻';
const CREST_PART_RE = '颈口舌|臀部|腿部|腹部|私处|胸部|口腔|后庭|足部|背部|腰部|手臂|颈|足';

let CREST_DB = null;    /* { v, books, items, sets, total, at, map } */
let CREST_MAP = {};     /* id → 条目，重读时一起换掉 */
let CREST_BUSY = null;
let CREST_SYNC_T = 0;

/* 正文切成「大标题 → 这一段每一行」；第一段是抬头（名称、分类那几行）。 */
function crestDoc(text) {
  const out = [{ title: '', lines: [] }];
  String(text == null ? '' : text).split('\n').forEach(function (raw) {
    const ln = String(raw).replace(/\r$/, '');
    const m = /^\s*[一二三四五六七八九十]+[、.．]\s*(.+?)\s*$/.exec(ln);
    if (m) { out.push({ title: m[1], lines: [] }); return; }
    out[out.length - 1].lines.push(ln);
  });
  return out;
}

function crestHead(doc, re) {
  for (let i = 0; i < doc.length; i += 1) if (re.test(doc[i].title)) return doc[i];
  return null;
}

/* 段里的「标签：值」；标签前面允许带项目符号。 */
function crestField(lines, label) {
  const re = new RegExp('^\\s*(?:[-*·•]\\s*)?' + label + '\\s*[:：]\\s*(.*)$');
  const list = lines || [];
  for (let i = 0; i < list.length; i += 1) {
    const m = re.exec(list[i]);
    if (m) return String(m[1]).trim();
  }
  return '';
}

/* 一整段摊平：丢空行、丢 <crest_setting> 这种壳，可选地丢某几行。 */
function crestBody(sec, skip) {
  if (!sec) return '';
  return sec.lines.filter(function (raw) {
    const t = String(raw).trim();
    if (!t) return false;
    if (/^<\/?[A-Za-z_][^<>]*>$/.test(t)) return false;
    if (skip && skip.test(t)) return false;
    return true;
  }).join('\n');
}

/* 一条淫纹：认 comment 带「淫纹」，也认正文那层 <crest_setting> 壳。
   部位、纹样（形态 + 色泽）、效果（动态与共鸣 + 好感增幅机制）三样都从正文切。 */
function crestDocItem(e, book, bi) {
  /* 真书是 comment，酒馆助手的 getLorebookEntries 给的是 name——两处都认。 */
  const comment = String((e && (e.comment || e.name)) || '');
  const content = String((e && e.content) || '');
  if (/^(?:龙阳)?天柱/.test(clean(comment)) || /<(?:phallus|semen|func|pillar)_/i.test(content)) return null;
  if (comment.indexOf(CREST_SIG) < 0 && content.indexOf('<crest_setting>') < 0) return null;
  const doc = crestDoc(content);
  const top = doc[0] ? doc[0].lines : [];
  const build = crestHead(doc, /纹样构造|构造|外观/);

  let name = crestField(top, '名称') || crestField(top, '名字');
  if (!name) {
    /* comment 尾巴兜底：「部位淫纹-名字」取最后一段，再剥掉可能粘在名字前的部位词。 */
    name = String(comment.split(/[-—]/).pop() || '').replace(new RegExp(CREST_SIG + '$'), '');
    name = clean(name.replace(new RegExp('^(' + CREST_PART_RE + ')'), ''));
  }
  if (!name) return null;

  const catText = crestField(top, '分类') || crestField(top, '类别') || crestField(top, '类型');
  const cat = new RegExp(CREST_CAT2_RE).test(catText) ? 2 : 1;

  const bl = build ? build.lines : top;
  /* 部位优先取正文那行；书里有十枚没写这一行，退到 comment 的部位前缀（「腹部淫纹-幻蝶栖芳」）。 */
  let part = crestField(bl, '部位') || crestField(top, '部位');
  if (!part) {
    const pm = new RegExp('^\\s*(' + CREST_PART_RE + ')\\s*' + CREST_SIG).exec(comment);
    if (pm) part = clean(pm[1]);
  }
  const bits = [];
  ['形态', '色泽', '纹样'].forEach(function (k) {
    const v = crestField(bl, k);
    if (v) bits.push(k + '：' + v);
  });
  const style = bits.length ? bits.join('\n') : crestBody(build, /^部位\s*[:：]/);
  const eff = [crestBody(crestHead(doc, /动态|共鸣/)), crestBody(crestHead(doc, /好感|增幅/))].filter(Boolean);
  const effect = eff.length ? eff.join('\n') : crestBody(crestHead(doc, /效果|机制/));

  let set = '';
  let setName = '';
  /* 认三种写法：淫纹套装五·星河 / 淫纹套装第五套·星河 / 第5套·星河 */
  const sm = /淫纹\s*套装\s*(?:第\s*)?([一二三四五六七八九十\d]+)\s*套?\s*[·・.．:：]\s*([^-—]+)/.exec(comment)
    || /第\s*([一二三四五六七八九十\d]+)\s*套\s*[·・.．:：]\s*([^-—]+)/.exec(comment);
  if (sm) { setName = clean(sm[2]); set = '套装' + clean(sm[1]) + '·' + setName; }

  const uid = e && e.uid != null ? Number(e.uid) : null;
  return {
    id: '', uid: uid, name: name, cat: cat,
    part: part, style: style, effect: effect,
    set: set, setName: setName, book: clean(book),
    off: !!(e && e.enabled === false),
  };
}

/* 套装按「套装一/二/三/四」的序号排，书里的条目顺序不作数。 */
const CREST_ORD = '一二三四五六七八九十';
function crestSetNo(key) {
  const m = /套装\s*([一二三四五六七八九十\d]+)/.exec(String(key || ''));
  if (!m) return 99;
  const i = CREST_ORD.indexOf(m[1]);
  if (i >= 0) return i + 1;
  const n = parseInt(m[1], 10);
  return isNaN(n) ? 98 : n;
}

/* 一本书读成一张表：条目按书序排，套装按序号排。 */
function crestBuild(perBook) {
  const items = [];
  const books = [];
  const sets = [];
  const setMap = {};
  const used = {};
  (perBook || []).forEach(function (bk, bi) {
    const book = clean(bk && bk.book);
    if (book && books.indexOf(book) < 0) books.push(book);
    ((bk && bk.list) || []).forEach(function (e) {
      const it = crestDocItem(e, book, bi);
      if (!it) return;
      let id = 'b' + (it.uid == null ? 'x' + bi + '_' + items.length : it.uid);
      if (used[id]) id = id + '_' + bi;
      used[id] = 1;
      it.id = id;
      items.push(it);
      if (it.set) {
        if (!setMap[it.set]) { setMap[it.set] = { key: it.set, name: it.setName, ids: [] }; sets.push(setMap[it.set]); }
        setMap[it.set].ids.push(id);
      }
    });
  });
  const map = {};
  items.forEach(function (x) { map[x.id] = x; });
  const kept = sets.filter(function (s) { return s.ids.length; });
  kept.sort(function (a, b) { const d = crestSetNo(a.key) - crestSetNo(b.key); return d || (a.key < b.key ? -1 : a.key > b.key ? 1 : 0); });
  return { v: 1, books: books, items: items, sets: kept, total: items.length, at: Date.now(), map: map };
}

function crestDbInfo() {
  return {
    loaded: !!CREST_DB,
    books: CREST_DB ? CREST_DB.books.slice() : [],
    total: CREST_DB ? CREST_DB.total : 0,
    sets: CREST_DB ? CREST_DB.sets.length : 0,
  };
}

/* 书从哪来：共用「个人定制世界书读取口」选定的全局世界书名单，不另养一套选择器。 */
function crestBookNames() {
  return customWbBookNames();
}

function crestIngest(perBook, doSync) {
  const db = crestBuild(perBook || []);
  CREST_DB = db;
  CREST_MAP = db.map;
  if (doSync && db.total) crestSyncSoon({});
  return crestDbInfo();
}

async function crestLoad(names) {
  const want = (Array.isArray(names) ? names : (names ? [names] : [])).map(clean).filter(Boolean);
  const r = await customWbLoad(want.length ? want : crestBookNames(), { syncScope: 'crest', noSave: !!want.length && !crestBookNames().length ? false : false });
  if (!r || !r.ok) return r;
  return { ok: true, db: crestDbInfo(), state: crestState(), tips: r.tips };
}

/* 进模块时调一次：书目没变就用缓存，变了或还没读就重读。 */
async function crestEnsure(opts) {
  const force = !!(opts && opts.force);
  const names = crestBookNames();
  if (!force && CREST_DB && names.length === CREST_DB.books.length && names.every(function (n, i) { return n === CREST_DB.books[i]; })) {
    const needAuto = typeof customWbNeedsRefresh === 'function' && customWbNeedsRefresh(CREST_DB.books);
    if (!needAuto) return { ok: true, cached: true, db: crestDbInfo(), state: crestState() };
  }
  const r = await customWbEnsure({ force: force, syncScope: 'crest' });
  if (!r || !r.ok) return { ok: false, need: !!(r && r.need), msg: (r && r.msg) || '尚未载入个人定制世界书', db: crestDbInfo(), state: crestState() };
  return { ok: true, cached: !!r.cached, db: crestDbInfo(), state: crestState() };
}

/* ---- 套件：书里「淫纹套装X·套名」把五枚捆成一组，点一下整套刻上、再点一下整套抹掉 ---- */
function crestSetList() {
  return (CREST_DB ? CREST_DB.sets : []).map(function (s) {
    return { key: s.key, name: s.name, count: s.ids.length };
  });
}

function crestSetFind(key) {
  const k = clean(key);
  if (!k || !CREST_DB) return null;
  for (let i = 0; i < CREST_DB.sets.length; i += 1) if (CREST_DB.sets[i].key === k) return CREST_DB.sets[i];
  return null;
}

function crestSetToggle(key) {
  const p = crestRead();
  const who = crestPersonAt(p, '');
  if (!who) return { ok: false, msg: '没有这一位' };
  const s = crestSetFind(key);
  if (!s) return { ok: false, msg: '没有这个套装' };
  const all = s.ids.every(function (id) { return who.marks.indexOf(id) >= 0; });
  if (all) who.marks = who.marks.filter(function (id) { return s.ids.indexOf(id) < 0; });
  else s.ids.forEach(function (id) { if (who.marks.indexOf(id) < 0) who.marks.push(id); });
  who.marks = crestCleanMarks(who.marks);
  crestTouch(p);
  crestWrite(p);
  return { ok: true, on: !all, set: s.key, count: s.ids.length, state: crestState() };
}

/* ---- 世界书开关：跟名器同一套口径，只碰淫纹条目 ---- */
function crestByBook() {
  const out = {};
  if (!CREST_DB) return out;
  CREST_DB.items.forEach(function (it) {
    if (!it.book || it.uid == null) return;
    if (!out[it.book]) out[it.book] = {};
    out[it.book][it.uid] = 1;
  });
  return out;
}

/* 这个聊天里刻上的书条目：所有人一起算，摘要里出现的都得开着。 */
function crestWanted(p) {
  const out = {};
  const bag = p || crestRead();
  (bag && bag.people ? bag.people : []).forEach(function (who) {
    (who.marks || []).forEach(function (id) {
      const d = CREST_MAP[id];
      if (!d || !d.book || d.uid == null) return;
      if (!out[d.book]) out[d.book] = {};
      out[d.book][d.uid] = 1;
    });
  });
  return out;
}

function crestWriter() {
  /* 统一经由 customWbWriter（与 mingqiWriter 为同一套两代垫片）。 */
  return typeof customWbWriter === 'function' ? customWbWriter() : (typeof mingqiWriter === 'function' ? mingqiWriter() : null);
}

async function crestSync(opts) {
  return customWbSyncDomain(opts, crestAuto, crestByBook, crestWanted, '淫纹');
}

/* 连点几下不该写几遍书，攒 260ms 一次。 */
function crestSyncSoon(opts) {
  try { if (CREST_SYNC_T) clearTimeout(CREST_SYNC_T); } catch (e) { CREST_SYNC_T = 0; }
  CREST_SYNC_T = setTimeout(function () {
    CREST_SYNC_T = 0;
    try {
      const p = crestSync(opts || {});
      if (p && typeof p.catch === 'function') p.catch(function (e) { swallow('noisy', '同步淫纹世界书开关', e); });
    } catch (e) { swallow('noisy', '同步淫纹世界书开关', e); }
  }, 260);
  return { ok: true, queued: true };
}

function crestAuto(v) {
  if (v === undefined) { try { return readSettings().crestAuto !== false; } catch (e) { return false; } }
  try {
    const S = readSettings();
    S.crestAuto = !!v;
    writeSettings(S);
  } catch (e) { swallow('invariant', '读写聊天变量', e); }
  return !!v;
}

/* 分类里该摆的卡片：内置的在前，书里读到的跟在后（书里的按书序，次序稳定）。 */
function crestCatList(n) {
  const more = (CREST_DB ? CREST_DB.items : []).filter(function (x) { return x.cat === n; });
  return (n === 1 ? CREST_CAT1 : CREST_CAT2).concat(more);
}

/* src 标书来的条目，面板据此给它加「关」标记与 pre-line 排版；off 是读库那一刻的开关状态。 */
function crestRows(list, has) {
  return list.map(function (x) {
    /* 「关」标是读库那一刻的快照：这一位刻上之后，那条马上就该亮，
       不该顶着「已刻上」还挂着「关」。 */
    const onNow = !!has[x.id];
    return {
      id: x.id, name: x.name,
      part: crestMacro(x.part), style: crestMacro(x.style), effect: crestMacro(x.effect),
      set: x.set || '', src: x.book ? 1 : 0, off: !!x.off && !onNow,
      on: onNow,
    };
  });
}

function crestState() {
  const p = crestRead();
  const actP = p.people[p.act] || p.people[0] || { id: '', name: '', marks: [] };
  const has = {};
  (actP.marks || []).forEach(function (id) { has[id] = 1; });
  const on = crestReady(p);
  const uniq = crestUniq(p);
  const out = {
    on: on,
    act: p.act,
    actId: actP.id || '',
    actName: actP.name || '',
    max: CREST_PEOPLE_MAX,
    nameMax: CREST_NAME_MAX,
    cols: crestColsKey(p.cols),
    colsList: CREST_COLS_LIST.slice(),
    cat1Name: CREST_CAT1_NAME, cat1Hint: CREST_CAT1_HINT,
    cat2Name: CREST_CAT2_NAME, cat2Hint: CREST_CAT2_HINT,
    count: p.people.length,
    totalMarks: p.people.reduce(function (a, x) { return a + x.marks.length; }, 0),
    people: p.people.map(function (x, i) {
      return {
        id: x.id,
        name: x.name,
        marks: x.marks.slice(),
        markNames: x.marks.map(crestMarkName).filter(Boolean),
        markCount: x.marks.length,
        act: i === p.act,
        on: !!(x.name && x.marks.length),
      };
    }),
    cat1: crestRows(crestCatList(1), has),
    cat2: crestRows(crestCatList(2), has),
    /* 书里那些淫纹：读到了几本、几枚、几个套装，以及套装各自刻了几枚 */
    db: crestDbInfo(),
    wbAuto: (function () { try { return readSettings().crestAuto !== false; } catch (e) { return false; } })(),
    sets: (CREST_DB ? CREST_DB.sets : []).map(function (x) {
      const on = x.ids.filter(function (id) { return has[id]; }).length;
      return { key: x.key, name: x.name, count: x.ids.length, on: on, all: on > 0 && on === x.ids.length };
    }),
    lines: crestLines(p),
    uniq: uniq.map(function (x) { return { id: x.id, name: x.name }; }),
    at: p.at,
  };
  out.why = on ? '' : crestWhy(p);
  return out;
}

/* 面板上做的每一件事都落成一个动作：选人、加人、去掉人、改名、刻上／抹掉一枚、清零。 */
function crestTouch(p) { if (crestReady(p) && !p.at) p.at = Date.now(); p.v = 1; }

/* 面板传空 id = 对当前选中的那一位动手，省得每处都先问一遍 actId。 */
function crestPersonAt(p, id) {
  const k = clean(id);
  if (k) {
    for (let i = 0; i < p.people.length; i += 1) if (p.people[i].id === k) return p.people[i];
    return null;
  }
  return p.people[p.act] || p.people[0] || null;
}

function crestAct(i) {
  const p = crestRead();
  const n = Math.floor(Number(i));
  if (!(n >= 0 && n < p.people.length)) return { ok: false, msg: '没有这一位' };
  p.act = n;
  crestWrite(p);
  return { ok: true, state: crestState() };
}

function crestAdd() {
  const p = crestRead();
  if (p.people.length >= CREST_PEOPLE_MAX) return { ok: false, msg: '最多 ' + CREST_PEOPLE_MAX + " 个人" };
  const used = {};
  p.people.forEach(function (x) { used[x.id] = 1; });
  let n = 1;
  while (used['p' + n]) n += 1;
  p.people.push({ id: 'p' + n, name: '', marks: [] });
  p.act = p.people.length - 1;
  crestWrite(p);
  return { ok: true, state: crestState() };
}

function crestDel(id) {
  const p = crestRead();
  if (p.people.length <= 1) return { ok: false, msg: '至少留一个人' };
  const who = crestPersonAt(p, id);
  if (!who) return { ok: false, msg: '没有这一位' };
  p.people = p.people.filter(function (x) { return x.id !== who.id; });
  if (p.act >= p.people.length) p.act = p.people.length - 1;
  crestWrite(p);
  return { ok: true, state: crestState() };
}

function crestName(id, text) {
  const p = crestRead();
  const who = crestPersonAt(p, id);
  if (!who) return { ok: false, msg: '没有这一位' };
  who.name = String(text == null ? '' : text).replace(/\s+/g, ' ').trim().slice(0, CREST_NAME_MAX);
  crestTouch(p);
  crestWrite(p);
  return { ok: true, state: crestState() };
}

function crestToggle(id, mark) {
  const p = crestRead();
  const who = crestPersonAt(p, id);
  if (!who) return { ok: false, msg: '没有这一位' };
  const d = crestFind(mark);
  if (!d) return { ok: false, msg: '没有这枚淫纹' };
  const at = who.marks.indexOf(d.id);
  if (at >= 0) who.marks.splice(at, 1);
  else who.marks.push(d.id);
  who.marks = crestCleanMarks(who.marks);
  crestTouch(p);
  crestWrite(p);
  return { ok: true, on: at < 0, mark: d.id, markName: d.name, state: crestState() };
}

/* 清零清的是人和纹，排版是看的样子、不是数据，留着。 */
function crestReset() {
  const keep = crestColsKey(crestRead().cols);
  const p = crestDefault();
  p.cols = keep;
  crestWrite(p);
  return { ok: true, state: crestState() };
}

/* 换排版：只动一个数字，不动人和纹。 */
function crestLayout(n) {
  const p = crestRead();
  p.cols = crestColsKey(n);
  crestTouch(p);
  crestWrite(p);
  return { ok: true, cols: p.cols, state: crestState() };
}

/* 转录：先给每人一行分配，再按首次出现的次序把每枚的部位、纹样与效果铺开。
   面板上显示的是原文（含 {{user}}），落进输入框时换成人名。 */
function crestNarrate() {
  const p = crestRead();
  if (!crestReady(p)) return '';
  const bits = [];
  crestLines(p).forEach(function (s) { bits.push(s); });
  bits.push('');
  crestUniq(p).forEach(function (d) {
    bits.push('【' + d.name + '】');
    bits.push('部位：' + crestMacro(d.part));
    bits.push('纹样：' + crestMacro(d.style));
    bits.push('效果：' + crestMacro(d.effect));
  });
  return bits.join('\n');
}

/* 结算摘要里的一段：人数、分配，以及每枚图纹的部位、纹样与效果（模型靠它写刻上时的反应）。
   v4.7.0 起书里读到的条目正文不进摘要；v4.7.4 起连名字都不再逐枚另起一行——
   「某某的性奴淫纹：A,B」那行已经把人身上刻的写全了，再铺一遍只是占字数。 */
function briefCrestPart() {
  let p = null;
  try { p = crestRead(); } catch (e) { return []; }
  if (!crestReady(p)) return [];
  const uniq = crestUniq(p);
  const out = ['【性奴淫纹】' + crestNamed(p).length + ' 人、' + uniq.length + ' 枚图纹'];
  crestLines(p).forEach(function (s) { out.push('- ' + s); });
  uniq.forEach(function (d) {
    if (d.book) return;
    out.push('- 【' + d.name + '】部位：' + crestMacro(d.part) + ' 纹样：' + crestMacro(d.style) + ' 效果：' + crestMacro(d.effect));
  });
  return [out.join('\n')];
}

const crestApi = {
  state: crestState,
  cat1: function () { return crestRows(CREST_CAT1, {}); },
  cat2: function () { return crestRows(CREST_CAT2, {}); },
  act: crestAct,
  add: crestAdd,
  del: crestDel,
  name: crestName,
  toggle: crestToggle,
  layout: crestLayout,
  reset: crestReset,
  narrate: crestNarrate,
  fill: function (text) { return fillBox(text); },
  /* v4.7.0：书里的淫纹 */
  db: crestDbInfo,
  ensure: crestEnsure,
  reload: crestLoad,
  sets: crestSetList,
  set: crestSetToggle,
  sync: crestSync,
  syncSoon: crestSyncSoon,
  allOff: function () { return crestSync({ allOff: true, force: true }); },
  auto: crestAuto,
};
