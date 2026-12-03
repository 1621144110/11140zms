/* ---------- 拼音检索表 ----------
   汉字→拼音（无声调，ü 记作 v）的紧凑表：汉字后面直接跟全拼，
   例如「御yu坂ban美mei」。只收本书书系里出现过的字，用几 KB 换取
   「输入 yubanmeiqin / ybmq 都能搜到御坂美琴」；
   表里没有的字不参与拼音匹配，中文原样匹配不受影响。
   本表由 tools/gen_pinyin.py 生成，不要手改。 */
/*__PINYIN_START__*/
const PINYIN_DATA =
  '一yi丁ding七qi万wan丈zhang三san上shang下xia不bu与yu丑chou专zhuan且qie世shi丘qiu业ye丛cong东dong丝si丢diu两liang严yan丧sang个ge' +
  '中zhong丰feng串chuan临lin丸wan丹dan为wei主zhu丽li举ju乃nai久jiu么me义yi之zhi乌wu乎hu乏fa乐le乔qiao乘cheng乙yi九jiu也ye' +
  '习xi乡xiang书shu买mai乱luan乾qian了le予yu争zheng事shi二er于yu亏kui云yun互hu五wu井jing亚ya些xie亡wang交jiao亦yi产chan享xiang' +
  '亭ting亮liang亲qin人ren亿yi什shen仅jin仆pu仇chou今jin介jie仍reng从cong仓cang仔zai他ta仗zhang付fu仙xian代dai令ling以yi仪yi们men' +
  '仰yang件jian价jia任ren份fen仿fang企qi伊yi伍wu伏fu伐fa休xiu众zhong优you伙huo会hui伞san伟wei传chuan伤shang伦lun伪wei伯bo估gu' +
  '伴ban伸shen伺ci似shi但dan位wei低di住zhu佐zuo佑you体ti何he余yu佛fu作zuo佝gou你ni佣yong佩pei佬lao佯yang佳jia佼jiao使shi' +
  '例li侍shi供gong依yi侠xia侣lv侥jiao侦zhen侧ce侪chai侯hou侵qin便bian促cu俑yong俗su俘fu保bao信xin修xiu俯fu俱ju倍bei倒dao' +
  '倔jue候hou倚yi借jie倦juan债zhai值zhi倾qing假jia偏pian做zuo停ting健jian偶ou偷tou偻lou偿chang傀gui储chu催cui傲ao傻sha像xiang僚liao' +
  '僧seng僵jiang僻pi儡lei儿er允yun元yuan兄xiong充chong兆zhao先xian光guang克ke免mian党dang兜dou入ru全quan八ba公gong六liu兰lan共gong关guan' +
  '兴xing兵bing其qi具ju典dian兹zi养yang兼jian兽shou内nei册ce再zai冒mao冕mian冗rong写xie军jun农nong冠guan冥ming冬dong冰bing冲chong决jue' +
  '况kuang冶ye冷leng冻dong冽lie净jing准zhun凇song凉liang凋diao凌ling减jian凑cou凛lin凝ning几ji凡fan凤feng凭ping凯kai凰huang凶xiong凸tu凹ao' +
  '出chu击ji凿zao刀dao刁diao刃ren分fen切qie刑xing划hua列lie则ze刚gang创chuang初chu判pan刨pao利li别bie刮gua到dao制zhi刷shua刺ci' +
  '刻ke剂ji剃ti削xue剌la前qian剑jian剔ti剖pou剥bo剧ju剩sheng剪jian副fu割ge剿jiao劈pi力li劝quan办ban功gong加jia务wu劣lie' +
  '动dong助zhu努nu劫jie励li劲jin劳lao势shi勇yong勋xun勒lei勘kan募mu勤qin勾gou匀yun包bao匍pu匐fu匕bi化hua北bei匠jiang匣xia' +
  '匹pi区qu医yi匿ni十shi千qian升sheng半ban华hua协xie卑bei卒zu卓zhuo单dan南nan博bo占zhan卡ka卢lu卦gua卫wei印yin危wei即ji' +
  '却que卵luan卷juan卸xie厂chang厄e厅ting历li厉li压ya厌yan厘li厚hou原yuan厢xiang厨chu厩jiu厮si去qu县xian参can又you叉cha及ji' +
  '友you双shuang反fan发fa叔shu取qu受shou变bian叙xu叛pan叠die口kou古gu句ju另ling叩kou只zhi叫jiao召zhao叭ba可ke台tai史shi右you' +
  '叶ye号hao司si叹tan叼diao吃chi各ge合he吉ji吊diao同tong名ming后hou吏li吐tu向xiang吓xia君jun吞tun吟yin否fou吨dun含han听ting' +
  '吭keng启qi吵chao吸xi吹chui吻wen吼hou吾wu呆dai呈cheng告gao呐na呕ou员yuan呢ne周zhou呪zhou味wei呵he呼hu命ming咆pao和he咎jiu' +
  '咏yong咒zhou咖ka咙long咫zhi咬yao咸xian咽yan哀ai品pin哄hong哈ha响xiang哑ya哥ge哨shao哪na哭ku哮xiao哺bu唤huan唯wei唱chang唾tuo' +
  '啃ken啄zhuo商shang啜chuai啡fei啤pi啸xiao喀ka喂wei喃nan善shan喇la喉hou喊han喋die喘chuan喙hui喜xi喝he喧xuan喷pen嗅xiu嗓sang嗡weng' +
  '嗣si嘛ma嘴zui嘶si嘻xi器qi噩e噪zao噬shi嚎hao嚣xiao嚼jue囊nang囚qiu四si回hui因yin团tuan园yuan困kun囱cong围wei固gu国guo' +
  '图tu圃pu圆yuan圈quan土tu圣sheng在zai圭gui地di场chang坂ban均jun坊fang坍tan坎kan坏huai坐zuo坑keng块kuai坚jian坛tan坞wu坠zhui坡po' +
  '坤kun坦tan坨tuo坪ping坯pi垂chui垄long垅long型xing垒lei垢gou垣yuan垫dian垮kua埂geng埃ai埋mai城cheng域yu培pei基ji堂tang堆dui堇jin' +
  '堑qian堕duo堡bao堪kan堵du塌ta塑su塔ta塚zhong塞sai填tian境jing墓mu墙qiang增zeng墟xu墨mo壁bi壑he壕hao壤rang士shi壬ren壮zhuang' +
  '声sheng壳ke壶hu处chu备bei复fu夏xia外wai多duo夜ye够gou大da天tian太tai夫fu夭yao央yang失shi头tou夷yi夸kua夹jia夺duo奇qi' +
  '奈nai奉feng奋fen奎kui奏zou契qi奔ben套tao奥ao女nv奴nu奸jian她ta好hao如ru妄wang妆zhuang妖yao妙miao妥tuo妨fang妪yu妮ni妹mei' +
  '妻qi姆mu始shi姐jie姑gu姓xing委wei姬ji姿zi威wei娅ya娇jiao娘niang娜na娥e娱yu娲wa婆po媒mei嫌xian嫩nen子zi孔kong孕yun' +
  '字zi存cun孚fu孢bao季ji孤gu学xue孩hai孵fu孽nie宁ning它ta宅zhai宇yu守shou安an宋song完wan宏hong宗zong官guan宙zhou定ding宛wan' +
  '宜yi宝bao实shi宠chong审shen客ke宣xuan室shi宫gong宰zai害hai宴yan宵xiao家jia容rong宽kuan宾bin宿su寂ji寄ji密mi富fu寐mei寒han' +
  '寓yu寝qin察cha寡gua寰huan寸cun对dui寺si寻xun导dao寿shou封feng射she将jiang尉wei尊zun小xiao少shao尔er尖jian尘chen尚shang尤you就jiu' +
  '尸shi尺chi尼ni尽jin尾wei局ju屁pi层ceng居ju屈qu屋wu屏ping屑xie展zhan属shu屠tu履lv屯tun山shan屹yi岁sui岖qu岗gang岛dao' +
  '岩yan岭ling岳yue岸an峙zhi峡xia峰feng崇chong崎qi崔cui崖ya崛jue崩beng嵌qian巅dian川chuan州zhou巡xun巢chao工gong左zuo巧qiao巨ju巫wu' +
  '差cha己ji已yi巴ba巷xiang巾jin币bi市shi布bu帅shuai帆fan师shi希xi帐zhang帕pa帘lian帚zhou帛bo帜zhi帝di带dai席xi帮bang帷wei' +
  '常chang帽mao幅fu幕mu干gan平ping年nian并bing幸xing幻huan幼you幽you广guang庄zhuang庆qing庇bi床chuang序xu库ku应ying底di庙miao府fu庞pang' +
  '废fei度du座zuo庭ting庵an康kang庸yong廉lian廊lang廓kuo延yan廷ting建jian开kai异yi弃qi弄nong式shi弓gong引yin弗fu弟di张zhang弥mi' +
  '弦xian弧hu弩nu弯wan弱ruo弹dan强qiang归gui当dang录lu彗hui形xing彩cai影ying彷pang役yi彻che彼bi往wang征zheng径jing待dai很hen律lv' +
  '徒tu得de徙xi御yu徨huang循xun微wei德de徽hui心xin必bi忆yi忌ji忍ren忒te志zhi忘wang忙mang忠zhong忧you快kuai念nian忽hu怀huai' +
  '态tai怒nu怕pa怖bu怜lian思si怠dai急ji性xing怨yuan怪guai怯qie总zong恋lian恐kong恒heng恢hui恨hen恩en息xi恶e悄qiao悉xi悍han' +
  '悔hui悟wu悠you悦yue悬xuan悯min悲bei情qing惊jing惑huo惕ti惘wang惜xi惟wei惠hui惧ju惨can惩cheng惫bei惯guan惰duo想xiang惶huang愈yu' +
  '意yi愚yu感gan愤fen愿yuan慈ci慌huang慎shen慑she慢man慧hui慨kai慰wei慷kang憋bie憎zeng憨han憾han懂dong懦nuo戈ge戍shu戏xi成cheng' +
  '我wo戒jie或huo战zhan戟ji截jie戮lu戳chuo戴dai户hu房fang所suo扁bian扇shan扉fei手shou才cai扎zha扑pu打da扔reng托tuo扛kang扣kou' +
  '执zhi扩kuo扫sao扬yang扭niu扮ban扯che扰rao扳ban扶fu批pi找zhao承cheng技ji抄chao把ba抑yi抓zhua投tou抖dou抗kang折zhe抚fu抛pao' +
  '抠kou抡lun抢qiang护hu报bao披pi抬tai抱bao抵di抹mo押ya抽chou拂fu拄zhu担dan拆chai拈nian拉la拌ban拍pai拎lin拐guai拒ju拓tuo' +
  '拔ba拖tuo拘ju拙zhuo招zhao拜bai拟ni拢long拣jian拥yong拦lan拧ning拨bo择ze括kuo拭shi拱gong拳quan拴shuan拷kao拼pin拽zhuai拾shi拿na' +
  '持chi挂gua指zhi按an挎kua挑tiao挖wa挟xie挠nao挡dang挣zheng挤ji挥hui挨ai挪nuo挫cuo振zhen挺ting挽wan挾xie捅tong捆kun捉zhuo捍han' +
  '捏nie捕bu捞lao损sun捡jian换huan捣dao捧peng据ju捶chui捷jie捻nian掀xian授shou掉diao掌zhang掐qia排pai掘jue掠lve探tan掣che接jie控kong' +
  '推tui掩yan掰bai掴guai掷zhi掸dan揉rou描miao提ti插cha握wo援yuan搅jiao搏bo搓cuo搜sou搡sang搬ban搭da携xie摄she摆bai摇yao摊tan' +
  '摔shuai摘zhai摧cui摩mo摸mo摹mo撑cheng撒sa撕si撞zhuang撤che撩liao撬qiao播bo撼han擂lei擅shan操cao擎qing擒qin擦ca攀pan攒zan攥zuan' +
  '攫jue支zhi收shou改gai攻gong放fang政zheng故gu效xiao敌di敏min救jiu敕chi教jiao敛lian敞chang敢gan散san敦dun敬jing数shu敲qiao整zheng敷fu' +
  '文wen斑ban斓lan斗dou料liao斜xie斤jin斥chi斧fu斩zhan斫zhuo断duan斯si新xin方fang施shi旁pang旋xuan族zu旗qi无wu既ji日ri旦dan' +
  '旧jiu旨zhi早zao旬xun旱han时shi旷kuang旺wang昂ang昊hao明ming昏hun易yi昙tan星xing映ying春chun昭zhao是shi昴mao昼zhou显xian晃huang晋jin' +
  '晒shai晓xiao晕yun晚wan晨chen普pu景jing晴qing晶jing晷gui智zhi晾liang暂zan暄xuan暑shu暖nuan暗an暝ming暮mu暴bao曜yao曦xi曲qu曳ye' +
  '更geng曼man曾ceng替ti最zui月yue有you服fu朔shuo望wang朝chao期qi朦meng木mu未wei末mo本ben札zha术shu朱zhu朴pu朵duo机ji朽xiu' +
  '杀sha杂za权quan杆gan杈cha杉shan材cai村cun杖zhang杜du束shu杠gang条tiao来lai杨yang杯bei杰jie松song板ban极ji构gou析xi枕zhen林lin' +
  '枚mei果guo枝zhi枢shu枪qiang枯ku架jia枷jia柄bing某mou染ran柔rou柘zhe柜gui柠ning柢di查cha柱zhu柳liu柴chai栅zha标biao栈zhan栏lan' +
  '树shu栖qi栗li校xiao株zhu样yang核he根gen格ge栽zai桂gui桃tao桅wei框kuang案an桌zhuo桐tong桑sang桓huan档dang桥qiao桨jiang桩zhuang桶tong' +
  '梁liang梅mei梓zi梢shao梦meng梧wu梭suo梯ti械xie梳shu检jian棉mian棋qi棍gun棒bang棕zong棘ji棚peng棠tang森sen棱leng棺guan椅yi植zhi' +
  '椎chui椒jiao楔xie楚chu楼lou概gai榄lan榆yu榜bang榨zha榴liu槊shuo槌chui槛kan槽cao模mo横heng樱ying樵qiao樽zun橄gan橘ju橙cheng橡xiang' +
  '檀tan檄xi檐yan檬meng欠qian次ci欢huan欧ou欲yu欺qi款kuan歇xie歌ge止zhi正zheng此ci步bu武wu歪wai死si歼jian殉xun殊shu残can' +
  '殖zhi殛ji段duan殿dian毁hui毋wu母mu每mei毒du毓yu比bi毕bi毗pi毘pi毙bi毛mao毡zhan毦er毫hao毯tan氅chang氏shi民min气qi' +
  '氛fen氟fu氢qing氧yang水shui永yong求qiu汇hui汉han汐xi汝ru江jiang池chi污wu汤tang汪wang汰tai汲ji汽qi沁qin沃wo沉chen沌dun沐mu' +
  '沙sha沛pei沟gou没mei沧cang沫mo沮ju河he沸fei油you治zhi沼zhao沾zhan沿yan泄xie泉quan泊po泌mi法fa泛fan泡pao波bo泣qi泥ni' +
  '注zhu泰tai泵beng泻xie泼po泽ze洁jie洋yang洌lie洒sa洗xi洛luo洞dong津jin洪hong洲zhou活huo洽qia派pai流liu浅qian浆jiang浇jiao浊zhuo' +
  '测ce济ji浏liu浑hun浓nong浪lang浮fu浴yu海hai浸jin涂tu涅nie消xiao涉she涌yong涎xian涛tao涡wo涣huan涤di润run涨zhang涩se液ye' +
  '涸he淀dian淋lin淌tang淘tao淡dan淬cui深shen混hun淹yan添tian清qing渊yuan渌lu渍zi渎du渐jian渗shen渠qu渡du渣zha温wen港gang渲xuan' +
  '渴ke游you湖hu湛zhan湾wan湿shi溃kui溅jian源yuan溟ming溢yi溯su溶rong溺ni滋zi滑hua滔tao滚gun滞zhi满man滤lv滩tan滴di漂piao' +
  '漆qi漏lou演yan漠mo漩xuan漪yi漫man漱shu潘pan潜qian潭tan潮chao澂cheng澄cheng澈che澜lan澹dan激ji濒bin濯zhuo瀑pu灌guan火huo灭mie' +
  '灯deng灰hui灵ling灶zao灼zhuo灾zai炉lu炎yan炬ju炭tan炮pao炸zha点dian炼lian炽chi烁shuo烂lan烈lie烘hong烙lao烛zhu烟yan烤kao烦fan' +
  '烧shao烫tang烬jin热re烯xi焉yan焊han焓han焕huan焙bei焚fen焦jiao焰yan然ran煅duan煌huang煎jian煜yu煞sha煤mei照zhao煮zhu煽shan熄xi' +
  '熊xiong熏xun熔rong熛biao熟shu熨yun燃ran燋jiao燎liao燔fan燕yan燥zao燧sui燼jin燿yao爆bao爪zhao爬pa爱ai爵jue片pian版ban牌pai牍du' +
  '牙ya牛niu牢lao牧mu物wu牲sheng牵qian特te牺xi犀xi犁li犄ji犬quan犯fan状zhuang犷guang犹you狂kuang狄di狐hu狗gou狙ju狠hen狡jiao' +
  '狩shou独du狭xia狮shi狱yu狸li狻suan狼lang猊ni猎lie猛meng猩xing猪zhu猫mao献xian獠liao玄xuan率lv玉yu王wang玑ji玖jiu玛ma玩wan' +
  '玫mei环huan现xian玻bo珀po珈jia珊shan珍zhen珠zhu班ban球qiu理li琉liu琐suo琢zuo琥hu琳lin琴qin琵pi琼qiong瑕xia瑚hu瑞rui瑟se' +
  '瑰gui瑶yao璀cui璃li璇xuan璨can瓜gua瓣ban瓦wa瓶ping瓷ci甘gan甚shen生sheng用yong甩shuai甬yong田tian由you甲jia申shen电dian男nan画hua' +
  '畅chang界jie畏wei留liu畜chu略lve番fan畴chou畸ji疆jiang疑yi疗liao疤ba疫yi疮chuang疯feng疱pao疲pi疹zhen疼teng疾ji痂jia病bing痒yang' +
  '痕hen痘dou痛tong痪huan痹bi瘟wen瘦shou瘪bie瘫tan瘴zhang癖pi癞lai癫dian登deng白bai百bai皂zao的de皆jie皇huang皋gao皎jiao皓hao皮pi' +
  '盆pen盈ying益yi盏zhan盐yan监jian盒he盔kui盖gai盗dao盘pan盛sheng盟meng目mu盯ding盲mang直zhi相xiang盾dun省sheng眉mei看kan真zhen眠mian' +
  '眨zha眩xuan眯mi眷juan眸mou眺tiao眼yan着zhe睁zheng睛jing睡shui督du睦mu睿rui瞄miao瞒man瞥pie瞧qiao瞬shun瞰kan瞳tong矛mao矢shi知zhi' +
  '矩ju矫jiao短duan矮ai石shi矾fan矿kuang码ma砂sha砌qi砍kan研yan砖zhuan砚yan砧zhen破po砸za砼tong砾li础chu硅gui硫liu硬ying确que' +
  '碉diao碍ai碎sui碑bei碟die碧bi碰peng碱jian碳tan碾nian磁ci磅bang磐pan磕ke磨mo磺huang礁jiao示shi礼li社she祀si祇qi祈qi祓fu' +
  '祖zu祝zhu神shen祟sui祥xiang祭ji祷dao祸huo禁jin禄lu禊xi福fu离li禽qin秀xiu私si秃tu秋qiu种zhong科ke秒miao秘mi秣mo秤cheng' +
  '秩zhi积ji称cheng移yi秽hui稀xi程cheng稍shao稔ren稠chou稳wen稽ji稿gao穆mu穗sui穴xue究jiu穷qiong穹qiong空kong穿chuan突tu窃qie窄zhai' +
  '窑yao窒zhi窖jiao窗chuang窜cuan窝wo窟ku窥kui窦dou立li竖shu站zhan竞jing竟jing章zhang童tong竭jie端duan竹zhu笆ba笑xiao笔bi笠li符fu' +
  '笨ben第di笺jian笼long等deng筋jin筑zhu筒tong答da策ce筛shai筝zheng筹chou签qian简jian箍gu箓lu算suan管guan箭jian箱xiang篁huang篆zhuan篇pian' +
  '篡cuan篮lan篱li篷peng簇cu簧huang簪zan簸bo簿bu籁lai籍ji米mi类lei籽zi粉fen粒li粗cu粘zhan粮liang粹cui精jing糅rou糊hu糖tang' +
  '糙cao糠kang系xi紊wen素su索suo紧jin紫zi累lei線xian繁fan纛dao纠jiu红hong纤xian约yue级ji纪ji纫ren纯chun纱sha纲gang纳na纵zong' +
  '纶lun纷fen纸zhi纹wen纺fang纽niu线xian绀gan练lian组zu细xi织zhi终zhong绊ban绍shao经jing绑bang绒rong结jie绕rao绘hui给gei绛jiang络luo' +
  '绝jue绞jiao统tong绢juan绣xiu绦tao继ji绩ji绪xu绫ling续xu绯fei绳sheng维wei绵mian绶shou绷beng绸chou综zong绽zhan绿lv缀zhui缃xiang缆lan' +
  '缉ji缎duan缓huan缔di缕lv编bian缘yuan缚fu缝feng缠chan缨ying缩suo缪mou缭liao缰jiang缴jiao缺que罐guan网wang罕han罗luo罚fa罡gang罢ba' +
  '罩zhao罪zui置zhi署shu羊yang美mei羞xiu群qun羽yu翁weng翅chi翊yi翎ling翔xiang翘qiao翠cui翡fei翰han翱ao翻fan翼yi耀yao老lao考kao' +
  '者zhe而er耐nai耕geng耗hao耙ba耳er耶ye耸song耻chi聊liao聋long职zhi联lian聖sheng聚ju聪cong肃su肆si肉rou肋le肌ji肘zhou肚du' +
  '肠chang股gu肢zhi肤fu肥fei肩jian肪fang肯ken育yu肺fei肾shen肿zhong胀zhang胁xie胃wei胄zhou胆dan背bei胎tai胚pei胛jia胜sheng胞bao胡hu' +
  '胥xu胧long胫jing胯kua胶jiao胸xiong胺an能neng脂zhi脆cui脉mai脊ji脏zang脑nao脓nong脖bo脚jiao脱tuo脸lian脾pi腐fu腑fu腔qiang腕wan' +
  '腥xing腰yao腱jian腹fu腺xian腻ni腾teng腿tui膀bang膂lv膏gao膛tang膜mo膝xi膨peng臀tun臂bi臃yong臣chen自zi臭chou至zhi致zhi臼jiu' +
  '舆yu舌she舍she舒shu舔tian舞wu舟zhou航hang般ban舰jian舱cang舵duo舷xian船chuan艇ting艘sou良liang色se艳yan艺yi艾ai节jie芒mang芙fu' +
  '芜wu芦lu芬fen芯xin花hua芳fang芽ya苍cang苏su苑yuan苓ling苔tai苗miao苛ke苞bao苟gou若ruo苦ku英ying茂mao范fan茅mao茈ci茎jing' +
  '茕qiong茗ming茧jian茫mang茵yin茶cha茸rong荆jing草cao荒huang荚jia荡dang荣rong荫yin药yao荷he莉li莎sha莫mo莱lai莲lian获huo莹ying莽mang' +
  '菇gu菈la菌jun菜cai菱ling菲fei萌meng萍ping萎wei萝luo营ying萨sa萼e落luo著zhu葛ge葫hu葬zang葵kui蒂di蒙meng蒸zheng蓄xu蓝lan' +
  '蓬peng蔓man蔚wei蔷qiang蔽bi蕈xun蕊rui蕴yun蕾lei薄bao薇wei薙ti薪xin藏cang藤teng藻zao蘑mo虎hu虐nve虔qian虚xu虞yu虫chong虹hong' +
  '虽sui蚀shi蚣gong蛀zhu蛇she蛊gu蛋dan蛙wa蛛zhu蛟jiao蛤ha蛮man蛰zhe蜂feng蜈wu蜕tui蜗wo蜘zhi蜜mi蜡la蜥xi蜴yi蜷quan蝇ying' +
  '蝎xie蝗huang蝙bian蝠fu蝴hu蝶die螂lang融rong螭chi螳tang螺luo蟆ma蟑zhang蟾chan血xue行xing衍yan衔xian街jie衡heng衣yi补bu表biao衫shan' +
  '衬chen衰shuai袂mei袋dai袍pao袖xiu袜wa被bei袭xi袴ku裁cai裂lie装zhuang裔yi裘qiu裙qun裤ku裸luo裹guo裾ju褂gua褐he褪tui褶zhe' +
  '西xi要yao覆fu见jian观guan规gui觅mi视shi览lan觉jue觑qu角jiao解jie触chu言yan詛zu詹zhan誉yu誓shi警jing计ji订ding认ren讨tao' +
  '让rang训xun议yi讯xun记ji讲jiang许xu论lun设she访fang诀jue证zheng诅zu识shi诈zha诊zhen词ci译yi试shi诗shi诘ji诚cheng话hua诞dan' +
  '诡gui诣yi该gai详xiang语yu误wu诱you说shuo诵song请qing诸zhu诺nuo读du课ke谁shui调diao谈tan谋mou谍die谎huang谐xie谕yu谢xie谦qian' +
  '谧mi谨jin谱pu谳yan谴qian谷gu豁huo豆dou豌wan象xiang豪hao豹bao貌mao贝bei负fu贡gong财cai责ze贤xian败bai账zhang货huo质zhi贩fan' +
  '贫pin购gou贮zhu贯guan贲ben贴tie贵gui贸mao费fei贼zei资zi赋fu赎shu赏shang赐ci赖lai赛sai赞zan赠zeng赢ying赤chi赧nan赫he赭zhe' +
  '走zou赴fu赶gan起qi趁chen超chao越yue趣qu足zu趴pa趾zhi跃yue跄qiang跋ba跑pao距ju跟gen跤jiao跨kua跪gui路lu跳tiao践jian跺duo' +
  '踉liang踏ta踝huai踞ju踢ti踩cai踪zong踮dian蹄ti蹈dao蹊qi蹠zhi蹦beng蹬deng蹲dun蹿cuan躁zao身shen躬gong躯qu躲duo车che轧ya轨gui' +
  '转zhuan轮lun软ruan轰hong轴zhou轻qing载zai轿jiao较jiao辅fu辆liang辈bei辉hui辊gun辍chuo辎zi辐fu辑ji输shu辕yuan辖xia辙zhe辛xin辞ci' +
  '辣la辨bian辩bian辫bian辰chen辱ru边bian辽liao达da迁qian迂yu迅xun过guo迈mai迎ying运yun近jin返fan还hai这zhe进jin远yuan违wei连lian' +
  '迟chi迦jia迪di迫po述shu迷mi迸beng迹ji追zhui退tui送song适shi逃tao逆ni选xuan逊xun透tou逐zhu递di途tu逗dou通tong逞cheng速su' +
  '造zao逢feng逸yi逻luo逼bi逾yu遁dun遇yu遍bian道dao遗yi遣qian遥yao遨ao遭zao遮zhe避bi邃sui那na邦bang邪xie邸di邻lin郁yu' +
  '部bu都dou鄽chan配pei酒jiu酥su酱jiang酵jiao酷ku酸suan酿niang醇chun醉zui醒xing醛quan采cai釉you释shi里li重zhong野ye量liang金jin釜fu' +
  '鉴jian錾zan鍪mou鎏liu鏖ao鐏zun针zhen钉ding钛tai钝dun钞chao钟zhong钢gang钧jun钨wu钩gou钮niu钱qian钳qian钴gu钵bo钷po钺yue钻zuan' +
  '钿dian铀you铁tie铃ling铅qian铆mao铐kao铛dang铜tong铝lv铠kai铭ming铰jiao铱yi铲chan铳chong银yin铸zhu铺pu链lian销xiao锁suo锄chu锅guo' +
  '锈xiu锋feng锏jian锐rui错cuo锚mao锢gu锤chui锥zhui锦jin锭ding键jian锯ju锻duan镀du镇zhen镊nie镋tang镌juan镐gao镖biao镜jing镝di镞zu' +
  '镰lian镶xiang长zhang门men闪shan闭bi问wen闯chuang间jian闷men闸zha闻wen闾lv阀fa阂he阅yue阆lang阎yan阔kuo阖he阙que队dui阱jing防fang' +
  '阳yang阴yin阵zhen阶jie阻zu阿a陀tuo附fu际ji陆lu陈chen陋lou陌mo降jiang限xian陡dou院yuan除chu陨yun险xian陶tao陷xian隆long随sui' +
  '隐yin隔ge隘ai隙xi障zhang隧sui隶li难nan雀que雄xiong雅ya集ji雌ci雏chu雕diao雨yu雪xue零ling雷lei雹bao雾wu需xu霁ji霄xiao' +
  '霆ting震zhen霉mei霍huo霓ni霖lin霜shuang霞xia霰xian露lu霸ba青qing靖jing静jing靛dian非fei靠kao面mian革ge靴xue靶ba鞋xie鞍an鞘qiao' +
  '鞭bian韧ren韬tao音yin韵yun页ye顶ding项xiang顺shun须xu顽wan顾gu顿dun颂song预yu颅lu领ling颈jing颊jia颏ke频pin颖ying颗ke题ti' +
  '颚e颜yan额e颠dian颤chan风feng飓ju飘piao飙biao飞fei食shi飨xiang餐can餮tie饕tao饥ji饭fan饮yin饰shi饱bao饲si饵er饶rao饷xiang' +
  '饿e馆guan馈kui馏liu馐xiu馔zhuan首shou香xiang馨xin马ma驭yu驮tuo驯xun驰chi驱qu驳bo驶shi驹ju驻zhu驼tuo驽nu驾jia驿yi骂ma' +
  '骄jiao骇hai验yan骏jun骐qi骑qi骚sao骤zhou骨gu骰tou骷ku骸hai骼ge髅lou髋kuan髓sui高gao髻ji鬃zong鬣lie鬼gui魁kui魂hun魄po' +
  '魅mei魔mo鱼yu鲁lu鲍bao鲜xian鳃sai鳍qi鳐yao鳗man鳞lin鸟niao鸡ji鸢yuan鸣ming鸦ya鸭ya鹤he鹫jiu鹰ying鹿lu麒qi麟lin麦mai' +
  '麸fu麻ma麾hui黄huang黎li黏nian黑hei默mo黛dai黯an鼎ding鼓gu鼠shu鼬you鼻bi齐qi齿chi龄ling龙long龛kan龟gui';
/*__PINYIN_END__*/

const PY_MAP = (function () {
  const m = Object.create(null);
  const s = PINYIN_DATA || '';
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (ch < '\u3400' || ch > '\u9fff') continue;
    let j = i + 1, buf = '';
    while (j < s.length && s[j] >= 'a' && s[j] <= 'z') { buf += s[j]; j++; }
    if (buf) { m[ch] = buf; i = j - 1; }
  }
  return m;
})();

// 一段文字的全拼与首字母。非汉字按原样保留（英文型号照样能搜）。
function pyOf(text) {
  let full = '', ini = '';
  for (const ch of String(text == null ? '' : text)) {
    const py = PY_MAP[ch];
    if (py) { full += py; ini += py[0]; continue; }
    if (ch >= 'a' && ch <= 'z') { full += ch; ini += ch; continue; }
    if (ch >= 'A' && ch <= 'Z') { const lo = ch.toLowerCase(); full += lo; ini += lo; continue; }
    if (ch >= '0' && ch <= '9') { full += ch; ini += ch; }
    // 空白、中点、标点一律丢掉：pinyin 串里不留分隔符，子串匹配才连贯
  }
  return { full: full, ini: ini };
}

// 单位条目的识别标记。原书写作「DLC·」，但不同来源/编辑器可能把中点换成
// 其它形状的间隔符，甚至直接省略分隔符，所以这里放宽成「DLC + 任意分隔符」。
