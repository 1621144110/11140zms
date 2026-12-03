/* ---------- 枪械定制 ---------- */
function gunSafe(){
  try{ var s = ZB.gun.state(); if(s) return s; }catch(e){ swallow('user', '用户操作', e); }
  return { on:false, name:'', cat:'', catName:'', mode:'', modeName:'', grade:'', gradeName:'', grades:[], ammo:'', ammoName:'', ammoCode:'', ammoDesc:'', skin:'', skinDesc:'', skins:[], cats:[], modes:[], ammos:[], why:'' };
}
function gunFillSel(id, rows, cur, head){
  var el = $(id);
  if(!el) return;
  rows = rows || [];
  var sig = 'x' + rows.length + '|' + cur + '|' + head;
  if(el.getAttribute('data-sig') !== sig){
    var h = '<option value="">' + esc(head) + '</option>';
    rows.forEach(function(r){ h += '<option value="' + esc(r.id) + '">' + esc(r.name) + '</option>'; });
    el.innerHTML = h;
    el.setAttribute('data-sig', sig);
  }
  var hasCur = !!cur && rows.some(function(r){ return String(r.id) === String(cur); });
  el.value = hasCur ? cur : '';
}
function gunChip(text, cls){
  var c = 'chip' + (cls ? ' ' + cls : '');
  return '<span class=\"' + c + '\">' + esc(text) + '</span>';
}
/* 六类配件各一行下拉：不装就留空，装了就选它。 */
/* 子弹附魔十选一（v2.9.7）：每项三段话，卡片才塞得下，下拉里看不出差别。
   点一张就是选中，再点一次撤掉——跟多选不一样，这是单值。 */
function gunEnchCards(list){
  var h = '';
  (list || []).forEach(function(e){
    h += '<div class="augpool-c gench-c' + (e.on ? ' on' : '') + '" data-gench="' + esc(e.id)
      + '" data-gench-n="' + esc(e.name) + '" title="点一下就是它；再点一次撤掉">';
    h += '<div class="c-top"><span class="c-name">' + esc(e.name) + '</span>'
      + gunChip(e.en, e.on ? 'acc' : 'sec')
      + (e.on ? gunChip('已附魔', 'acc') : '')
      + '</div>';
    h += '<div class="c-desc">' + esc(e.look) + '　' + esc(e.lookDesc) + '</div>';
    h += '<div class="gench-mech"><b>' + esc(e.mech) + '</b>' + esc(e.mechDesc) + '</div>';
    h += '</div>';
  });
  return h;
}
/* 配件清单（v2.12.1）：一行一组，只写类型、当前名称、那份文案。
   挑配件不在这里——点枪图上的锚点会就地弹出抽屉，抽屉里才选。
   整行可点，点它跟点锚点是同一条路。 */
function gunPartLines(parts){
  var h = '';
  parts.forEach(function(p){
    h += '<div class="gpart-line' + (p.curName ? ' has' : '') + '" data-gpick="' + esc(p.key) + '"'
      + ' role="button" tabindex="0" title="' + esc(p.hint) + '——点一下挑这一组的配件">';
    h += '<span class="gpart-hd"><span class="gpart-k">' + esc(p.name) + '</span>'
      + '<span class="gpart-n">' + (p.curName ? esc(p.curName) : '<i>未装</i>') + '</span>'
      + '<span class="gpart-o">挑配件</span></span>';
    h += '<span class="gpart-d">' + esc(p.curName ? p.curDesc : p.hint) + '</span>';
    h += '</div>';
  });
  return h;
}
/* 抽屉里的一张配件卡：一行写名字，一行写文案，右端是「装这个 / 已装 / 拆下」。 */
function gunPickCard(g, x){
  var cur = (x.id === g.cur);
  var btn = cur
    ? '<button class="btn" disabled>已装</button>'
    : '<button class="btn pri" data-gpickgo="' + esc(g.key) + '|' + esc(x.id) + '">装这个</button>';
  return '<div class="gpre-c' + (cur ? ' has' : '') + '">'
    + '<div class="c-top"><span class="c-name">' + esc(x.name) + '</span>' + btn + '</div>'
    + '<div class="c-desc">' + esc(x.desc) + '</div></div>';
}
/* 抽屉正文：这一组的全部配件，外加一条「不装」。 */
function gunPickBody(key){
  var g = null;
  (gunSafe().parts || []).forEach(function(p){ if(p.key === key) g = p; });
  if(!g) return '<div class="note">没找到这一组。</div>';
  var h = '<div class="note" style="margin-bottom:8px">' + esc(g.name) + '：' + esc(g.hint)
    + '。一组只装一件，选了就替换。</div>';
  h += '<div class="gpre-c' + (g.cur ? '' : ' has') + '">'
    + '<div class="c-top"><span class="c-name">不装</span>'
    + (g.cur ? '<button class="btn pri" data-gpickgo="' + esc(g.key) + '|">卸下</button>'
             : '<button class="btn" disabled>已经空着</button>')
    + '</div><div class="c-desc">留空就是不装。这一格不占数值，只改写法。</div></div>';
  g.list.forEach(function(x){ h += gunPickCard(g, x); });
  return h;
}
/* 开抽屉：锚点或清单行都能开。收起按钮与正文监听只挂一次（共用弹层节点）。 */
var gunPickKey = '';
var gunPickBound = false;
function gunPickOpen(key, anchorEl){
  var g = null;
  (gunSafe().parts || []).forEach(function(p){ if(p.key === key) g = p; });
  if(!g) return;
  gunPickKey = key;
  if($('sh-name')) $('sh-name').textContent = g.name;
  if($('sh-form')) $('sh-form').textContent = String(g.list.length) + ' 件';
  if($('sh-body')) $('sh-body').innerHTML = gunPickBody(key);
  if($('sh-act')) $('sh-act').innerHTML = '<button class="btn" id="gunpick-close">收起</button>';
  placeSheet(anchorEl || null);
  if($('gunpick-close')) $('gunpick-close').addEventListener('click', closeSheet);
  if(!gunPickBound && $('sh-body')){
    gunPickBound = true;
    $('sh-body').addEventListener('click', gunPickClick);
  }
}
function gunPickClick(e){
  var t = e.target.closest ? e.target.closest('button[data-gpickgo]') : null;
  if(!t) return;
  var v = String(t.getAttribute('data-gpickgo') || '').split('|');
  gunSetRun({ part: { key: v[0], id: v[1] || '' } });
  if($('sh-body')) $('sh-body').innerHTML = gunPickBody(gunPickKey);
  toast(v[1] ? '装上了' : '卸下了', 'ok');
}
/* 枪械图（v2.11.1 重画）：六种枪型各一张 360×150 的横版侧视线稿，
   只保留 bod（主体）/ spine（轴心虚线）/ rib（内部结构）三类 class，
   配色交给 CSS 跟主题走。选哪种枪型就只注入哪一张，没选就是空白提示。
   线稿按真实枪械的构件拆块（套筒 / 机匣 / 护木 / 弹匣 / 枪托 / 制退器），
   叠层用小块 bod 填充，内部结构全用开放线条，不靠填色也能读出形状。 */
var GUN_FIGS = {
  pistol: {
    name: 'PG-7 侧卫',
    svg: '<svg class="gunfig" viewBox="0 -26 360 202" role="img" aria-label="手枪线稿">'
      + '<!-- 1. 主体与叠层装甲块 (bod - 全部闭合 Z) -->'
      + '<!-- RMR 战术红点瞄具 -->'
      + '<path class="bod" d="M 104 14 L 140 14 L 142 32 L 102 32 Z" />'
      + '<!-- 主套筒 -->'
      + '<path class="bod" d="M 88 32 L 102 32 L 105 35 L 140 35 L 143 32 L 254 32 L 260 38 L 260 56 L 86 56 L 80 46 Z" />'
      + '<!-- 套筒减重开窗与抛壳窗内衬 (叠层填充) -->'
      + '<path class="bod" d="M 152 36 L 206 36 L 202 46 L 148 46 Z" />'
      + '<!-- 双室枪口制退器 -->'
      + '<path class="bod" d="M 260 32 L 284 32 L 288 36 L 286 56 L 260 56 Z" />'
      + '<!-- 下机匣与防尘盖导轨座 -->'
      + '<path class="bod" d="M 72 56 L 258 56 L 255 68 L 176 68 L 172 86 L 136 86 L 130 70 L 94 70 L 80 62 Z" />'
      + '<!-- 下挂战术强光与激光瞄准模块 -->'
      + '<path class="bod" d="M 186 68 L 274 68 L 278 72 L 278 86 L 268 88 L 186 88 Z" />'
      + '<!-- 人体工学握把主体 -->'
      + '<path class="bod" d="M 92 68 L 132 68 L 114 126 L 72 126 L 76 112 L 88 78 Z" />'
      + '<!-- 握把防滑贴片 (叠层填充) -->'
      + '<path class="bod" d="M 97 75 L 122 75 L 109 119 L 83 119 L 93 85 Z" />'
      + '<!-- 战术扩口弹匣井 -->'
      + '<path class="bod" d="M 68 126 L 118 126 L 120 132 L 66 132 Z" />'
      + '<!-- 扩容弹匣底托 -->'
      + '<path class="bod" d="M 70 132 L 114 132 L 116 140 L 66 140 Z" />'
      + '<!-- 2. 内部膛线与激光基线 (spine - 开放虚线) -->'
      + '<line class="spine" x1="64" y1="42" x2="300" y2="42" />'
      + '<line class="spine" x1="180" y1="78" x2="296" y2="78" />'
      + '<!-- 3. 高密度机械结构线 (rib - 开放线条) -->'
      + '<!-- 前后机械备用准星与红点镜窗 -->'
      + '<polyline class="rib" points="92,32 94,25 100,25 100,32" />'
      + '<polyline class="rib" points="246,32 248,26 254,26 254,32" />'
      + '<polyline class="rib" points="108,18 134,18 136,28 106,28 108,18" />'
      + '<line class="rib" x1="112" y1="30" x2="132" y2="30" />'
      + '<!-- 镂空外露击锤 -->'
      + '<polyline class="rib" points="82,43 68,37 66,43 77,50" />'
      + '<polyline class="rib" points="74,41 70,40 70,43 75,45" />'
      + '<!-- 套筒后部防滑斜齿 -->'
      + '<line class="rib" x1="94" y1="38" x2="90" y2="52" />'
      + '<line class="rib" x1="99" y1="38" x2="95" y2="52" />'
      + '<line class="rib" x1="104" y1="38" x2="100" y2="52" />'
      + '<line class="rib" x1="109" y1="38" x2="105" y2="52" />'
      + '<line class="rib" x1="114" y1="38" x2="110" y2="52" />'
      + '<line class="rib" x1="119" y1="38" x2="115" y2="52" />'
      + '<line class="rib" x1="124" y1="38" x2="120" y2="52" />'
      + '<!-- 抛壳窗螺旋凹槽枪管细节 -->'
      + '<line class="rib" x1="150" y1="40" x2="204" y2="40" />'
      + '<line class="rib" x1="158" y1="36" x2="154" y2="46" />'
      + '<line class="rib" x1="168" y1="36" x2="164" y2="46" />'
      + '<line class="rib" x1="178" y1="36" x2="174" y2="46" />'
      + '<line class="rib" x1="188" y1="36" x2="184" y2="46" />'
      + '<line class="rib" x1="198" y1="36" x2="194" y2="46" />'
      + '<!-- 套筒前部防滑斜齿与阶梯倒角 -->'
      + '<line class="rib" x1="216" y1="38" x2="212" y2="52" />'
      + '<line class="rib" x1="221" y1="38" x2="217" y2="52" />'
      + '<line class="rib" x1="226" y1="38" x2="222" y2="52" />'
      + '<line class="rib" x1="231" y1="38" x2="227" y2="52" />'
      + '<line class="rib" x1="236" y1="38" x2="232" y2="52" />'
      + '<line class="rib" x1="241" y1="38" x2="237" y2="52" />'
      + '<polyline class="rib" points="130,50 256,50 256,53 130,53" />'
      + '<!-- 制退器排气槽 -->'
      + '<polyline class="rib" points="265,36 273,36 272,51 265,51 265,36" />'
      + '<polyline class="rib" points="276,36 283,36 282,51 276,51 276,36" />'
      + '<!-- 下机匣分解杆、空仓挂机杆、快慢机与销钉 -->'
      + '<polyline class="rib" points="160,59 176,59 174,64 158,64 160,59" />'
      + '<polyline class="rib" points="118,58 144,58 142,62 118,62 118,58" />'
      + '<polyline class="rib" points="88,58 106,58 104,64 88,64 88,58" />'
      + '<path class="rib" d="M 150 61 A 2 2 0 1 1 150 61.1" />'
      + '<path class="rib" d="M 110 62 A 2 2 0 1 1 110 62.1" />'
      + '<!-- 扳机护圈内衬、比赛级镂空扳机与弹匣释放钮 -->'
      + '<polyline class="rib" points="136,68 168,68 165,82 140,82 136,68" />'
      + '<polyline class="rib" points="148,68 145,79 150,80 154,68" />'
      + '<polyline class="rib" points="122,71 131,71 129,77 120,77 122,71" />'
      + '<!-- 皮卡汀尼导轨卡槽与战术灯细节 -->'
      + '<polyline class="rib" points="192,68 192,64 198,64 198,68 206,68 206,64 212,64 212,68 220,68 220,64 226,64 226,68 234,68 234,64 240,64 240,68 248,68 248,64 254,64 254,68" />'
      + '<polyline class="rib" points="176,72 186,72 186,80 176,80 176,72" />'
      + '<polyline class="rib" points="192,72 248,72 248,84 192,84 192,72" />'
      + '<line class="rib" x1="256" y1="68" x2="256" y2="88" />'
      + '<line class="rib" x1="262" y1="68" x2="262" y2="88" />'
      + '<line class="rib" x1="268" y1="68" x2="268" y2="88" />'
      + '<!-- 握把防滑纹理与弹匣底托卡扣 -->'
      + '<line class="rib" x1="94" y1="84" x2="118" y2="84" />'
      + '<line class="rib" x1="91" y1="92" x2="115" y2="92" />'
      + '<line class="rib" x1="89" y1="100" x2="113" y2="100" />'
      + '<line class="rib" x1="86" y1="108" x2="110" y2="108" />'
      + '<line class="rib" x1="74" y1="136" x2="110" y2="136" />'
      + '</svg>'
  },
  rifle: {
    name: 'AR-9 断崖',
    svg: '<svg class="gunfig" viewBox="0 -26 360 202" role="img" aria-label="步枪线稿">'
      + '<!-- 1. 主体与叠层装甲块 (bod - 全部闭合 Z) -->'
      + '<!-- CTR 战术伸缩枪托 -->'
      + '<path class="bod" d="M 14 48 L 22 46 L 78 46 L 82 52 L 80 68 L 72 72 L 26 98 L 16 98 L 14 72 Z" />'
      + '<!-- 枪托贴腮垫 (叠层填充) -->'
      + '<path class="bod" d="M 24 46 L 76 46 L 72 55 L 48 55 L 44 52 L 24 52 Z" />'
      + '<!-- 枪托三角减重窗 (叠层填充) -->'
      + '<path class="bod" d="M 30 66 L 68 62 L 68 68 L 30 88 Z" />'
      + '<!-- 缓冲管与城堡螺母 -->'
      + '<path class="bod" d="M 80 51 L 96 51 L 96 63 L 80 63 Z" />'
      + '<!-- 上机匣 -->'
      + '<path class="bod" d="M 96 44 L 196 44 L 196 64 L 96 64 Z" />'
      + '<!-- 下机匣与弹匣井 -->'
      + '<path class="bod" d="M 96 64 L 194 64 L 192 84 L 154 84 L 150 76 L 126 76 L 120 82 L 102 82 L 96 72 Z" />'
      + '<!-- 光学增倍镜 (后) -->'
      + '<path class="bod" d="M 112 22 L 144 22 L 144 38 L 138 44 L 118 44 L 112 38 Z" />'
      + '<!-- 全息瞄准镜 (前) -->'
      + '<path class="bod" d="M 148 20 L 186 20 L 188 40 L 184 44 L 148 44 Z" />'
      + '<!-- 战术握把 -->'
      + '<path class="bod" d="M 100 76 L 122 76 L 106 122 L 84 118 L 96 86 Z" />'
      + '<!-- 握把防滑内衬 (叠层填充) -->'
      + '<path class="bod" d="M 103 85 L 116 85 L 104 116 L 91 114 Z" />'
      + '<!-- 聚合物弧形弹匣 -->'
      + '<path class="bod" d="M 156 84 L 190 84 L 196 112 L 204 134 L 170 138 L 160 112 Z" />'
      + '<!-- 弹匣透明观察窗面板 (叠层填充) -->'
      + '<path class="bod" d="M 168 92 L 184 92 L 192 124 L 176 126 Z" />'
      + '<!-- M-LOK 悬浮战术护木 -->'
      + '<path class="bod" d="M 196 44 L 302 44 L 310 52 L 310 66 L 302 72 L 196 72 Z" />'
      + '<!-- AFG 直角前握把 -->'
      + '<path class="bod" d="M 212 72 L 266 72 L 262 80 L 246 80 L 234 94 L 226 94 Z" />'
      + '<!-- AFG 三角镂空窗 (叠层填充) -->'
      + '<path class="bod" d="M 222 75 L 242 75 L 230 88 Z" />'
      + '<!-- 前部限位手挡 -->'
      + '<path class="bod" d="M 274 72 L 288 72 L 286 82 L 276 82 Z" />'
      + '<!-- 重型枪管与三室制退器 -->'
      + '<path class="bod" d="M 310 53 L 324 53 L 326 50 L 346 50 L 348 53 L 348 61 L 346 64 L 326 64 L 324 61 L 310 61 Z" />'
      + '<!-- 2. 内部膛线与瞄准基线 (spine - 开放虚线) -->'
      + '<line class="spine" x1="8" y1="57" x2="354" y2="57" />'
      + '<line class="spine" x1="104" y1="30" x2="310" y2="30" />'
      + '<!-- 3. 高密度机械结构线 (rib - 开放线条) -->'
      + '<!-- 枪托橡胶缓冲垫、锁止拨杆与 QD 背带环 -->'
      + '<line class="rib" x1="19" y1="47" x2="19" y2="98" />'
      + '<polyline class="rib" points="34,65 58,62 56,67 34,70" />'
      + '<path class="rib" d="M 25 60 A 2.5 2.5 0 1 1 25 60.1" />'
      + '<line class="rib" x1="86" y1="51" x2="86" y2="63" />'
      + '<line class="rib" x1="91" y1="51" x2="91" y2="63" />'
      + '<!-- 顶部全长皮卡汀尼导轨齿与折叠机械瞄具 -->'
      + '<polyline class="rib" points="98,44 98,38 108,38 108,44" />'
      + '<polyline class="rib" points="200,44 200,41 205,41 205,44 210,44 210,41 215,41 215,44 220,44 220,41 225,41 225,44 230,44 230,41 235,41 235,44 240,44 240,41 245,41 245,44 250,44 250,41 255,41 255,44 260,44 260,41 265,41 265,44 270,44 270,41 275,41 275,44 280,44 280,41 285,41 285,44 290,44 290,41 295,41 295,44" />'
      + '<!-- 增倍镜与全息镜旋钮、快拆底座 -->'
      + '<line class="rib" x1="120" y1="22" x2="120" y2="38" />'
      + '<path class="rib" d="M 131 30 A 4 4 0 1 1 131 30.1" />'
      + '<polyline class="rib" points="154,24 180,24 182,36 154,36 154,24" />'
      + '<line class="rib" x1="122" y1="40" x2="136" y2="40" />'
      + '<line class="rib" x1="152" y1="40" x2="180" y2="40" />'
      + '<!-- 上机匣辅助推机柄、防尘盖、弹壳偏转器与减重槽 -->'
      + '<polyline class="rib" points="100,50 114,50 114,56 100,56 100,50" />'
      + '<polyline class="rib" points="118,50 140,50 140,56 118,56 118,50" />'
      + '<polyline class="rib" points="146,49 182,49 182,60 146,60 146,49" />'
      + '<line class="rib" x1="150" y1="54" x2="178" y2="54" />'
      + '<!-- 下机匣网球拍、快慢机、弹匣卡榫与销钉 -->'
      + '<polyline class="rib" points="104,60 138,60 138,66 104,66 104,60" />'
      + '<polyline class="rib" points="142,60 148,60 148,70 142,70 142,60" />'
      + '<path class="rib" d="M 114 70 A 3 3 0 1 1 114 70.1" />'
      + '<line class="rib" x1="114" y1="70" x2="122" y2="70" />'
      + '<polyline class="rib" points="154,70 176,70 176,76 154,76 154,70" />'
      + '<polyline class="rib" points="160,78 188,78 188,82 160,82" />'
      + '<!-- 扳机护圈与弧形扳机 -->'
      + '<polyline class="rib" points="124,78 128,90 150,90 152,78" />'
      + '<path class="rib" d="M 137 76 C 133 81 133 86 139 88" />'
      + '<path class="rib" d="M 140 76 C 136 81 136 86 142 88" />'
      + '<!-- 弹匣防滑横筋与内部弹簧线 -->'
      + '<line class="rib" x1="171" y1="98" x2="185" y2="98" />'
      + '<line class="rib" x1="173" y1="104" x2="187" y2="104" />'
      + '<line class="rib" x1="174" y1="110" x2="188" y2="110" />'
      + '<line class="rib" x1="176" y1="116" x2="190" y2="116" />'
      + '<line class="rib" x1="168" y1="133" x2="202" y2="129" />'
      + '<!-- 护木双排 M-LOK 散热槽与前部百叶窗散热格栅 -->'
      + '<polyline class="rib" points="204,48 218,48 218,52 204,52 204,48" />'
      + '<polyline class="rib" points="224,48 238,48 238,52 224,52 224,48" />'
      + '<polyline class="rib" points="244,48 258,48 258,52 244,52 244,48" />'
      + '<polyline class="rib" points="264,48 278,48 278,52 264,52 264,48" />'
      + '<polyline class="rib" points="204,56 218,56 218,61 204,61 204,56" />'
      + '<polyline class="rib" points="224,56 238,56 238,61 224,61 224,56" />'
      + '<polyline class="rib" points="244,56 258,56 258,61 244,61 244,56" />'
      + '<polyline class="rib" points="268,54 302,54 302,63 268,63 268,54" />'
      + '<line class="rib" x1="273" y1="54" x2="273" y2="63" />'
      + '<line class="rib" x1="278" y1="54" x2="278" y2="63" />'
      + '<line class="rib" x1="283" y1="54" x2="283" y2="63" />'
      + '<line class="rib" x1="288" y1="54" x2="288" y2="63" />'
      + '<line class="rib" x1="293" y1="54" x2="293" y2="63" />'
      + '<line class="rib" x1="298" y1="54" x2="298" y2="63" />'
      + '<line class="rib" x1="202" y1="67" x2="298" y2="67" />'
      + '<!-- 枪口制退器三孔排气槽 -->'
      + '<polyline class="rib" points="329,52 332,52 332,62 329,62 329,52" />'
      + '<polyline class="rib" points="335,52 338,52 338,62 335,62 335,52" />'
      + '<polyline class="rib" points="341,52 344,52 344,62 341,62 341,52" />'
      + '</svg>'
  },
  sniper: {
    name: 'LR-13 长夜',
    svg: '<svg class="gunfig" viewBox="0 -26 360 202" role="img" aria-label="狙击枪线稿">'
      + '<!-- 1. 主体与叠层装甲块 (bod - 全部闭合 Z) -->'
      + '<!-- 精密可调底盘枪托 -->'
      + '<path class="bod" d="M 10 50 L 20 50 L 24 54 L 68 54 L 74 48 L 88 48 L 88 68 L 76 74 L 68 92 L 22 98 L 14 98 L 10 92 Z" />'
      + '<!-- 可调升降贴腮板 (叠层填充) -->'
      + '<path class="bod" d="M 28 41 L 66 41 L 68 50 L 26 50 Z" />'
      + '<!-- 枪托镂空减重窗 (叠层填充) -->'
      + '<path class="bod" d="M 26 62 L 66 62 L 60 82 L 26 86 Z" />'
      + '<!-- 重型切削机匣 -->'
      + '<path class="bod" d="M 88 44 L 188 44 L 188 68 L 150 68 L 144 76 L 114 76 L 108 68 L 88 68 Z" />'
      + '<!-- 高倍光学瞄准镜与遮光筒 -->'
      + '<path class="bod" d="M 102 18 L 122 18 L 128 22 L 178 22 L 186 16 L 232 16 L 232 36 L 186 36 L 178 32 L 128 32 L 122 36 L 102 36 Z" />'
      + '<!-- 顶部激光测距模块 (叠层填充) -->'
      + '<path class="bod" d="M 140 9 L 178 9 L 180 18 L 140 18 Z" />'
      + '<!-- 一体式快拆悬臂镜座 -->'
      + '<path class="bod" d="M 128 32 L 138 32 L 138 40 L 166 40 L 166 32 L 176 32 L 176 44 L 128 44 Z" />'
      + '<!-- 垂直竞技级握把 -->'
      + '<path class="bod" d="M 94 68 L 112 68 L 104 114 L 84 112 L 90 82 Z" />'
      + '<!-- 握把防滑贴片 (叠层填充) -->'
      + '<path class="bod" d="M 96 76 L 107 76 L 101 106 L 89 105 Z" />'
      + '<!-- 反器材重型盒式弹匣 -->'
      + '<path class="bod" d="M 148 68 L 186 68 L 184 106 L 146 108 Z" />'
      + '<!-- 弹匣冲压加强板 (叠层填充) -->'
      + '<path class="bod" d="M 154 74 L 178 74 L 176 100 L 152 101 Z" />'
      + '<!-- 加长八角精密护木 -->'
      + '<path class="bod" d="M 188 44 L 292 44 L 298 49 L 298 63 L 292 68 L 188 68 Z" />'
      + '<!-- 重型浮置凹槽枪管 -->'
      + '<path class="bod" d="M 298 51 L 326 51 L 326 61 L 298 61 Z" />'
      + '<!-- 坦克式三室斜切制退器 -->'
      + '<path class="bod" d="M 326 46 L 352 46 L 350 66 L 326 66 Z" />'
      + '<!-- 展开式重型两脚架主腿 -->'
      + '<path class="bod" d="M 268 68 L 284 68 L 284 76 L 298 128 L 288 130 L 274 76 L 268 76 Z" />'
      + '<!-- 2. 内部膛线与测距基线 (spine - 开放虚线) -->'
      + '<line class="spine" x1="4" y1="56" x2="356" y2="56" />'
      + '<line class="spine" x1="94" y1="26" x2="340" y2="26" />'
      + '<!-- 3. 高密度机械结构线 (rib - 开放线条) -->'
      + '<!-- 枪托垫片、贴腮板升降柱与尾部驻锄旋钮 -->'
      + '<line class="rib" x1="16" y1="50" x2="16" y2="98" />'
      + '<line class="rib" x1="36" y1="50" x2="36" y2="54" />'
      + '<line class="rib" x1="56" y1="50" x2="56" y2="54" />'
      + '<path class="rib" d="M 46 58 A 2.5 2.5 0 1 1 46 58.1" />'
      + '<polyline class="rib" points="18,98 18,106 26,106 26,98" />'
      + '<!-- 瞄准镜调节塔、镜环螺栓与蜂窝遮光罩 -->'
      + '<line class="rib" x1="110" y1="18" x2="110" y2="36" />'
      + '<line class="rib" x1="192" y1="16" x2="192" y2="36" />'
      + '<line class="rib" x1="226" y1="16" x2="226" y2="36" />'
      + '<path class="rib" d="M 152 27 A 3.5 3.5 0 1 1 152 27.1" />'
      + '<polyline class="rib" points="146,12 172,12 172,15 146,15 146,12" />'
      + '<line class="rib" x1="133" y1="22" x2="133" y2="32" />'
      + '<line class="rib" x1="171" y1="22" x2="171" y2="32" />'
      + '<!-- 顶部全长导轨齿 -->'
      + '<polyline class="rib" points="92,44 92,41 97,41 97,44 102,44 102,41 107,41 107,44 112,44 112,41 117,41 117,44 122,44 122,41 127,41 127,44" />'
      + '<polyline class="rib" points="180,44 180,41 185,41 185,44 190,44 190,41 195,41 195,44 200,44 200,41 205,41 205,44 210,44 210,41 215,41 215,44 220,44 220,41 225,41 225,44 230,44 230,41 235,41 235,44 240,44 240,41 245,41 245,44 250,44 250,41 255,41 255,44 260,44 260,41 265,41 265,44 270,44 270,41 275,41 275,44 280,44 280,41 285,41 285,44 290,44 290,41" />'
      + '<!-- 机匣螺旋凹槽枪机、拉机柄球头与扳机组件 -->'
      + '<polyline class="rib" points="114,49 162,49 162,57 114,57 114,49" />'
      + '<line class="rib" x1="122" y1="49" x2="118" y2="57" />'
      + '<line class="rib" x1="130" y1="49" x2="126" y2="57" />'
      + '<line class="rib" x1="138" y1="49" x2="134" y2="57" />'
      + '<line class="rib" x1="146" y1="49" x2="142" y2="57" />'
      + '<line class="rib" x1="154" y1="49" x2="150" y2="57" />'
      + '<polyline class="rib" points="114,54 106,62 112,65 118,57" />'
      + '<polyline class="rib" points="94,61 142,61 142,65 94,65" />'
      + '<polyline class="rib" points="112,76 116,88 140,88 144,76" />'
      + '<path class="rib" d="M 127 76 C 124 80 124 84 129 86" />'
      + '<!-- 弹匣加强竖筋 -->'
      + '<line class="rib" x1="160" y1="74" x2="158" y2="100" />'
      + '<line class="rib" x1="166" y1="74" x2="164" y2="100" />'
      + '<line class="rib" x1="172" y1="74" x2="170" y2="100" />'
      + '<!-- 护木双排 M-LOK 槽与底部 Arca 导轨 -->'
      + '<polyline class="rib" points="196,48 214,48 214,52 196,52 196,48" />'
      + '<polyline class="rib" points="220,48 238,48 238,52 220,52 220,48" />'
      + '<polyline class="rib" points="244,48 262,48 262,52 244,52 244,48" />'
      + '<polyline class="rib" points="268,48 286,48 286,52 268,52 268,48" />'
      + '<polyline class="rib" points="196,56 214,56 214,60 196,60 196,56" />'
      + '<polyline class="rib" points="220,56 238,56 238,60 220,60 220,56" />'
      + '<polyline class="rib" points="244,56 262,56 262,60 244,60 244,56" />'
      + '<polyline class="rib" points="268,56 286,56 286,60 268,60 268,56" />'
      + '<line class="rib" x1="188" y1="64" x2="294" y2="64" />'
      + '<!-- 枪管散热凹槽、制退器斜切室与后侧副脚架腿 -->'
      + '<line class="rib" x1="298" y1="54" x2="326" y2="54" />'
      + '<line class="rib" x1="298" y1="58" x2="326" y2="58" />'
      + '<polyline class="rib" points="331,49 335,49 333,63 329,63 331,49" />'
      + '<polyline class="rib" points="338,49 342,49 340,63 336,63 338,49" />'
      + '<polyline class="rib" points="345,49 349,49 347,63 343,63 345,49" />'
      + '<polyline class="rib" points="272,76 256,126 265,128 276,84" />'
      + '<line class="rib" x1="278" y1="90" x2="288" y2="88" />'
      + '<line class="rib" x1="281" y1="102" x2="291" y2="100" />'
      + '<line class="rib" x1="284" y1="114" x2="294" y2="112" />'
      + '<line class="rib" x1="285" y1="130" x2="302" y2="127" />'
      + '</svg>'
  },
  mg: {
    name: 'MG-6 铁砧',
    svg: '<svg class="gunfig" viewBox="0 -26 360 202" role="img" aria-label="机枪线稿">'
      + '<!-- 1. 主体与叠层装甲块 (bod - 全部闭合 Z) -->'
      + '<!-- FX 可调战术枪托 -->'
      + '<path class="bod" d="M 16 52 L 24 50 L 78 50 L 82 54 L 80 72 L 74 76 L 32 100 L 18 100 L 16 76 Z" />'
      + '<!-- 枪托顶部贴腮护垫 (叠层填充) -->'
      + '<path class="bod" d="M 26 50 L 76 50 L 72 60 L 48 60 L 44 56 L 26 56 Z" />'
      + '<!-- 枪托三角镂空内框 (叠层填充) -->'
      + '<path class="bod" d="M 30 70 L 68 65 L 68 72 L 30 92 Z" />'
      + '<!-- 缓冲连接管 -->'
      + '<path class="bod" d="M 80 55 L 92 55 L 92 67 L 80 67 Z" />'
      + '<!-- 混合供弹重型机匣 -->'
      + '<path class="bod" d="M 92 48 L 102 42 L 188 42 L 188 80 L 146 80 L 142 86 L 122 86 L 116 80 L 94 76 L 92 68 Z" />'
      + '<!-- 光学增倍镜 (后) -->'
      + '<path class="bod" d="M 114 20 L 144 20 L 144 38 L 140 42 L 118 42 L 114 38 Z" />'
      + '<!-- 全息瞄准具 (前) -->'
      + '<path class="bod" d="M 146 18 L 178 18 L 180 38 L 176 42 L 146 42 Z" />'
      + '<!-- 后掠式战术握把 -->'
      + '<path class="bod" d="M 104 78 L 124 78 L 110 122 L 90 116 L 102 88 Z" />'
      + '<!-- 握把内嵌防滑垫 (叠层填充) -->'
      + '<path class="bod" d="M 107 86 L 119 86 L 108 116 L 97 112 Z" />'
      + '<!-- 100发双股涡轮弹鼓 -->'
      + '<path class="bod" d="M 146 80 L 182 80 L 190 92 L 192 122 L 184 134 L 150 136 L 144 124 L 144 92 Z" />'
      + '<!-- 弹鼓中心方形铭牌装甲 (叠层填充) -->'
      + '<path class="bod" d="M 152 96 L 176 96 L 176 122 L 152 122 Z" />'
      + '<!-- 阶梯式重型散热护木 -->'
      + '<path class="bod" d="M 188 45 L 280 45 L 288 53 L 288 73 L 280 78 L 188 78 Z" />'
      + '<!-- AFG 三角前握把 -->'
      + '<path class="bod" d="M 200 78 L 254 78 L 250 86 L 234 86 L 220 98 L 212 98 Z" />'
      + '<!-- AFG 内部三角镂空窗 (叠层填充) -->'
      + '<path class="bod" d="M 210 81 L 230 81 L 218 92 Z" />'
      + '<!-- 导轨前手挡模块 -->'
      + '<path class="bod" d="M 262 78 L 276 78 L 274 88 L 264 88 Z" />'
      + '<!-- 重型枪管与三孔制退器 -->'
      + '<path class="bod" d="M 288 56 L 302 56 L 304 53 L 328 53 L 330 56 L 330 64 L 328 67 L 304 67 L 302 64 L 288 64 Z" />'
      + '<!-- 2. 内部膛线与瞄准基线 (spine - 开放虚线) -->'
      + '<line class="spine" x1="8" y1="60" x2="338" y2="60" />'
      + '<line class="spine" x1="106" y1="29" x2="296" y2="29" />'
      + '<!-- 3. 高密度机械结构线 (rib - 开放线条) -->'
      + '<!-- 枪托底板竖纹、内部调节锁杆与背带环孔 -->'
      + '<line class="rib" x1="21" y1="51" x2="21" y2="100" />'
      + '<line class="rib" x1="25" y1="62" x2="25" y2="96" />'
      + '<polyline class="rib" points="36,68 58,65 56,70 36,73" />'
      + '<path class="rib" d="M 25 65 A 2 2 0 1 1 25 65.1" />'
      + '<line class="rib" x1="85" y1="55" x2="85" y2="67" />'
      + '<line class="rib" x1="89" y1="55" x2="89" y2="67" />'
      + '<!-- 后备折叠照门、双光学瞄具旋钮与底座夹具 -->'
      + '<polyline class="rib" points="100,42 102,36 112,36 112,42" />'
      + '<line class="rib" x1="120" y1="20" x2="120" y2="38" />'
      + '<line class="rib" x1="124" y1="20" x2="124" y2="38" />'
      + '<path class="rib" d="M 134 29 A 4 4 0 1 1 134 29.1" />'
      + '<polyline class="rib" points="150,22 174,22 175,35 150,35 150,22" />'
      + '<line class="rib" x1="120" y1="39" x2="140" y2="39" />'
      + '<line class="rib" x1="150" y1="39" x2="174" y2="39" />'
      + '<!-- 机匣冲压凹槽、受弹器盖锁扣、拉机柄槽与快慢机 -->'
      + '<polyline class="rib" points="95,52 100,52 100,68 95,68 95,52" />'
      + '<polyline class="rib" points="106,52 144,52 144,58 106,58 106,52" />'
      + '<polyline class="rib" points="106,62 142,62 142,68 106,68 106,62" />'
      + '<polyline class="rib" points="148,47 180,47 180,58 148,58 148,47" />'
      + '<line class="rib" x1="152" y1="52" x2="176" y2="52" />'
      + '<polyline class="rib" points="146,62 186,62 186,74 146,74 146,62" />'
      + '<line class="rib" x1="150" y1="68" x2="182" y2="68" />'
      + '<path class="rib" d="M 118 74 A 2.5 2.5 0 1 1 118 74.1" />'
      + '<line class="rib" x1="118" y1="74" x2="126" y2="74" />'
      + '<!-- 扳机护圈与双线扳机 -->'
      + '<polyline class="rib" points="124,80 126,93 144,93 146,80" />'
      + '<path class="rib" d="M 134 80 C 131 84 131 89 136 91" />'
      + '<path class="rib" d="M 137 80 C 134 84 134 89 139 91" />'
      + '<!-- 弹鼓供弹颈、外弧肋条与底部锁扣 -->'
      + '<line class="rib" x1="146" y1="85" x2="184" y2="85" />'
      + '<line class="rib" x1="145" y1="90" x2="186" y2="90" />'
      + '<polyline class="rib" points="144,104 150,104 150,112 144,112" />'
      + '<path class="rib" d="M 180 92 C 187 100 187 116 180 126" />'
      + '<path class="rib" d="M 184 94 C 190 102 190 116 184 124" />'
      + '<polyline class="rib" points="150,126 158,126 158,133 150,133 150,126" />'
      + '<polyline class="rib" points="162,126 172,126 172,133 162,133 162,126" />'
      + '<polyline class="rib" points="175,125 182,125 180,132 175,132 175,125" />'
      + '<!-- 护木顶部皮卡汀尼导轨齿 -->'
      + '<polyline class="rib" points="202,45 202,42 207,42 207,45 212,45 212,42 217,42 217,45 222,45 222,42 227,42 227,45 232,45 232,42 237,42 237,45 242,45 242,42 247,42 247,45 252,45 252,42 257,42 257,45 262,45 262,42 267,42 267,45 272,45 272,42 277,42 277,45" />'
      + '<!-- 护木双排 M-LOK 槽与前部密集竖向散热格栅 -->'
      + '<polyline class="rib" points="204,49 216,49 216,53 204,53 204,49" />'
      + '<polyline class="rib" points="222,49 234,49 234,53 222,53 222,49" />'
      + '<polyline class="rib" points="240,49 252,49 252,53 240,53 240,49" />'
      + '<polyline class="rib" points="258,49 270,49 270,53 258,53 258,49" />'
      + '<polyline class="rib" points="198,58 212,58 212,63 198,63 198,58" />'
      + '<polyline class="rib" points="218,58 232,58 232,63 218,63 218,58" />'
      + '<polyline class="rib" points="238,58 252,58 252,63 238,63 238,58" />'
      + '<polyline class="rib" points="256,56 284,56 284,65 256,65 256,56" />'
      + '<line class="rib" x1="260" y1="56" x2="260" y2="65" />'
      + '<line class="rib" x1="264" y1="56" x2="264" y2="65" />'
      + '<line class="rib" x1="268" y1="56" x2="268" y2="65" />'
      + '<line class="rib" x1="272" y1="56" x2="272" y2="65" />'
      + '<line class="rib" x1="276" y1="56" x2="276" y2="65" />'
      + '<line class="rib" x1="280" y1="56" x2="280" y2="65" />'
      + '<!-- 护木下缘通风槽与下导轨齿 -->'
      + '<line class="rib" x1="192" y1="69" x2="284" y2="69" />'
      + '<polyline class="rib" points="200,72 210,72 210,75 200,75 200,72" />'
      + '<polyline class="rib" points="218,72 228,72 228,75 218,75 218,72" />'
      + '<polyline class="rib" points="236,72 246,72 246,75 236,75 236,72" />'
      + '<polyline class="rib" points="254,72 264,72 264,75 254,75 254,72" />'
      + '<!-- 枪口制退器三孔排气槽 -->'
      + '<line class="rib" x1="306" y1="53" x2="306" y2="67" />'
      + '<polyline class="rib" points="310,55 313,55 313,65 310,65 310,55" />'
      + '<polyline class="rib" points="316,55 319,55 319,65 316,65 316,55" />'
      + '<polyline class="rib" points="322,55 325,55 325,65 322,65 322,55" />'
      + '</svg>'
  },
  smg: {
    name: 'VM-4 蜂鸟',
    svg: '<svg class="gunfig" viewBox="0 -26 360 202" role="img" aria-label="冲锋枪线稿">'
      + '<!-- 1. 主体与叠层装甲块 (bod - 全部闭合 Z) -->'
      + '<!-- 侧折叠镂空战术枪托 -->'
      + '<path class="bod" d="M 22 46 L 30 44 L 88 44 L 92 48 L 92 62 L 86 64 L 34 90 L 22 90 Z" />'
      + '<!-- 枪托内部镂空窗 (叠层填充) -->'
      + '<path class="bod" d="M 34 54 L 80 52 L 80 58 L 34 80 Z" />'
      + '<!-- 一体式上机匣与全长导轨座 -->'
      + '<path class="bod" d="M 92 40 L 224 40 L 228 44 L 228 58 L 92 58 Z" />'
      + '<!-- 增高底座微型红点瞄具 -->'
      + '<path class="bod" d="M 124 16 L 158 16 L 160 30 L 154 40 L 130 40 L 124 30 Z" />'
      + '<!-- Super-V 垂直反冲平衡下机匣 -->'
      + '<path class="bod" d="M 94 58 L 204 58 L 194 88 L 160 88 L 152 72 L 122 72 L 116 66 L 94 66 Z" />'
      + '<!-- 下机匣反冲机构侧护板 (叠层填充) -->'
      + '<path class="bod" d="M 160 62 L 194 62 L 188 82 L 164 82 Z" />'
      + '<!-- 战术握把 -->'
      + '<path class="bod" d="M 98 66 L 120 66 L 106 112 L 86 108 L 96 76 Z" />'
      + '<!-- 握把防滑贴片 (叠层填充) -->'
      + '<path class="bod" d="M 101 74 L 114 74 L 103 105 L 92 103 Z" />'
      + '<!-- 40发后倾扩容长弹匣 -->'
      + '<path class="bod" d="M 164 88 L 190 88 L 172 138 L 146 136 Z" />'
      + '<!-- 垂直战术前握把 -->'
      + '<path class="bod" d="M 206 58 L 224 58 L 222 98 L 208 98 Z" />'
      + '<!-- 八角形模块化消音器 -->'
      + '<path class="bod" d="M 228 42 L 326 42 L 332 46 L 332 58 L 326 62 L 228 62 Z" />'
      + '<!-- 消音器内凹散热面板 (叠层填充) -->'
      + '<path class="bod" d="M 244 46 L 318 46 L 318 58 L 244 58 Z" />'
      + '<!-- 2. 内部膛线与反冲轴线 (spine - 开放虚线) -->'
      + '<line class="spine" x1="14" y1="51" x2="342" y2="51" />'
      + '<line class="spine" x1="112" y1="23" x2="290" y2="23" />'
      + '<line class="spine" x1="184" y1="64" x2="156" y2="142" />'
      + '<!-- 3. 高密度机械结构线 (rib - 开放线条) -->'
      + '<!-- 枪托折叠铰链、缓冲垫与 QD 孔 -->'
      + '<line class="rib" x1="27" y1="45" x2="27" y2="90" />'
      + '<line class="rib" x1="88" y1="44" x2="88" y2="63" />'
      + '<path class="rib" d="M 84 49 A 2 2 0 1 1 84 49.1" />'
      + '<!-- 顶部皮卡汀尼导轨齿与前后折叠备用瞄具 -->'
      + '<polyline class="rib" points="96,40 96,35 106,35 106,40" />'
      + '<polyline class="rib" points="212,40 212,35 222,35 222,40" />'
      + '<polyline class="rib" points="110,40 110,37 115,37 115,40 120,40 120,37" />'
      + '<polyline class="rib" points="164,40 164,37 169,37 169,40 174,40 174,37 179,40 179,37 184,37 184,40 189,40 189,37 194,37 194,40 199,40 199,37 204,37 204,40" />'
      + '<!-- 红点镜窗与镂空增高座 -->'
      + '<polyline class="rib" points="128,19 154,19 155,28 128,28 128,19" />'
      + '<polyline class="rib" points="132,32 152,32 149,38 135,38 132,32" />'
      + '<!-- 折叠拉机柄、抛壳窗、双侧快慢机与内部反冲滑轨 -->'
      + '<polyline class="rib" points="196,44 218,44 214,50 196,50 196,44" />'
      + '<polyline class="rib" points="152,45 186,45 186,54 152,54 152,45" />'
      + '<polyline class="rib" points="102,46 138,46 138,53 102,53 102,46" />'
      + '<path class="rib" d="M 114 50 A 2.5 2.5 0 1 1 114 50.1" />'
      + '<path class="rib" d="M 142 64 A 2.5 2.5 0 1 1 142 64.1" />'
      + '<line class="rib" x1="164" y1="67" x2="190" y2="67" />'
      + '<line class="rib" x1="165" y1="72" x2="188" y2="72" />'
      + '<line class="rib" x1="166" y1="77" x2="186" y2="77" />'
      + '<!-- 扳机护圈、直扳机与握把底端护弓连桥 -->'
      + '<polyline class="rib" points="122,72 126,84 154,84 152,72" />'
      + '<polyline class="rib" points="136,72 133,82 138,82 140,72" />'
      + '<polyline class="rib" points="108,106 160,88" />'
      + '<!-- 垂直前握把防滑槽与储物底盖 -->'
      + '<line class="rib" x1="208" y1="68" x2="222" y2="68" />'
      + '<line class="rib" x1="208" y1="74" x2="222" y2="74" />'
      + '<line class="rib" x1="208" y1="80" x2="222" y2="80" />'
      + '<line class="rib" x1="208" y1="86" x2="222" y2="86" />'
      + '<line class="rib" x1="208" y1="93" x2="222" y2="93" />'
      + '<!-- 长弹匣余量观察窗与内部子弹刻度 -->'
      + '<polyline class="rib" points="169,94 182,94 167,131 154,131 169,94" />'
      + '<line class="rib" x1="168" y1="99" x2="179" y2="99" />'
      + '<line class="rib" x1="166" y1="104" x2="177" y2="104" />'
      + '<line class="rib" x1="164" y1="109" x2="175" y2="109" />'
      + '<line class="rib" x1="162" y1="114" x2="173" y2="114" />'
      + '<line class="rib" x1="160" y1="119" x2="171" y2="119" />'
      + '<line class="rib" x1="158" y1="124" x2="169" y2="124" />'
      + '<!-- 消音器快拆锁环与内部消音隔板 -->'
      + '<line class="rib" x1="234" y1="42" x2="234" y2="62" />'
      + '<line class="rib" x1="239" y1="42" x2="239" y2="62" />'
      + '<line class="rib" x1="252" y1="46" x2="250" y2="58" />'
      + '<line class="rib" x1="262" y1="46" x2="260" y2="58" />'
      + '<line class="rib" x1="272" y1="46" x2="270" y2="58" />'
      + '<line class="rib" x1="282" y1="46" x2="280" y2="58" />'
      + '<line class="rib" x1="292" y1="46" x2="290" y2="58" />'
      + '<line class="rib" x1="302" y1="46" x2="300" y2="58" />'
      + '<line class="rib" x1="312" y1="46" x2="310" y2="58" />'
      + '<line class="rib" x1="324" y1="42" x2="324" y2="62" />'
      + '</svg>'
  },
  shotgun: {
    name: 'SG-12 破门',
    svg: '<svg class="gunfig" viewBox="0 -26 360 202" role="img" aria-label="霰弹枪线稿">'
      + '<!-- 1. 主体与叠层装甲块 (bod - 全部闭合 Z) -->'
      + '<!-- 战术伸缩霰弹枪托 -->'
      + '<path class="bod" d="M 12 58 L 22 56 L 76 52 L 88 52 L 88 64 L 68 68 L 58 76 L 30 108 L 16 108 L 12 82 Z" />'
      + '<!-- 枪托可调贴腮鞍座 (叠层填充) -->'
      + '<path class="bod" d="M 28 48 L 74 45 L 74 56 L 28 59 Z" />'
      + '<!-- 枪托减重镂空窗 (叠层填充) -->'
      + '<path class="bod" d="M 26 70 L 58 64 L 52 74 L 26 96 Z" />'
      + '<!-- 独立战术握把 -->'
      + '<path class="bod" d="M 76 64 L 96 64 L 86 106 L 68 104 L 74 76 Z" />'
      + '<!-- 握把防滑贴片 (叠层填充) -->'
      + '<path class="bod" d="M 78 72 L 90 72 L 83 98 L 73 97 Z" />'
      + '<!-- 重型战斗机匣 -->'
      + '<path class="bod" d="M 88 40 L 194 40 L 194 68 L 96 68 L 88 62 Z" />'
      + '<!-- 机匣侧挂6发备弹鞍座板 (叠层填充) -->'
      + '<path class="bod" d="M 104 45 L 164 45 L 164 63 L 104 63 Z" />'
      + '<!-- 紧凑型反射式瞄具 -->'
      + '<path class="bod" d="M 116 24 L 148 24 L 150 38 L 114 38 Z" />'
      + '<!-- 上部重型枪管 -->'
      + '<path class="bod" d="M 194 40 L 324 40 L 324 53 L 194 53 Z" />'
      + '<!-- 下部全长管状弹仓 -->'
      + '<path class="bod" d="M 194 55 L 322 55 L 322 66 L 194 66 Z" />'
      + '<!-- 复合泵动护木 -->'
      + '<path class="bod" d="M 202 53 L 278 53 L 272 74 L 196 74 Z" />'
      + '<!-- 护木 M-LOK 侧面板 (叠层填充) -->'
      + '<path class="bod" d="M 210 57 L 268 57 L 264 66 L 208 66 Z" />'
      + '<!-- 重型双管固定夹具 -->'
      + '<path class="bod" d="M 294 39 L 308 39 L 308 68 L 294 68 Z" />'
      + '<!-- 破门锯齿攻击型制退器 -->'
      + '<path class="bod" d="M 324 39 L 346 39 L 342 43 L 346 46.5 L 342 50 L 346 54 L 324 54 Z" />'
      + '<!-- 2. 内部膛线与弹仓轴心 (spine - 开放虚线) -->'
      + '<line class="spine" x1="6" y1="46.5" x2="354" y2="46.5" />'
      + '<line class="spine" x1="186" y1="60.5" x2="330" y2="60.5" />'
      + '<!-- 3. 高密度机械结构线 (rib - 开放线条) -->'
      + '<!-- 枪托加厚橡胶缓冲垫、液压缓冲杆与贴腮板锁紧螺母 -->'
      + '<line class="rib" x1="18" y1="57" x2="18" y2="108" />'
      + '<line class="rib" x1="22" y1="66" x2="22" y2="104" />'
      + '<path class="rib" d="M 42 53 A 2.5 2.5 0 1 1 42 53.1" />'
      + '<path class="rib" d="M 62 51 A 2.5 2.5 0 1 1 62 51.1" />'
      + '<polyline class="rib" points="30,68 54,63 50,70 30,76" />'
      + '<!-- 鬼环后照门、导轨齿与红点镜细节 -->'
      + '<polyline class="rib" points="92,40 94,32 104,32 106,40" />'
      + '<polyline class="rib" points="154,40 154,37 160,37 160,40 166,40 166,37 172,37 172,40 178,40 178,37 184,37 184,40" />'
      + '<polyline class="rib" points="120,27 144,27 145,35 119,35 120,27" />'
      + '<line class="rib" x1="122" y1="38" x2="142" y2="38" />'
      + '<!-- 机匣侧挂 6 发 12号霰弹细节与拉机柄、空仓释放钮 -->'
      + '<polyline class="rib" points="108,43 113,43 113,65 108,65 108,43" />'
      + '<polyline class="rib" points="117,43 122,43 122,65 117,65 117,43" />'
      + '<polyline class="rib" points="126,43 131,43 131,65 126,65 126,43" />'
      + '<polyline class="rib" points="135,43 140,43 140,65 135,65 135,43" />'
      + '<polyline class="rib" points="144,43 149,43 149,65 144,65 144,43" />'
      + '<polyline class="rib" points="153,43 158,43 158,65 153,65 153,43" />'
      + '<line class="rib" x1="104" y1="54" x2="164" y2="54" />'
      + '<line class="rib" x1="108" y1="47" x2="158" y2="47" />'
      + '<polyline class="rib" points="168,47 186,47 186,53 168,53 168,47" />'
      + '<line class="rib" x1="186" y1="50" x2="192" y2="50" />'
      + '<polyline class="rib" points="172,58 182,58 182,63 172,63 172,58" />'
      + '<!-- 扳机护圈、保险钮与弧形扳机 -->'
      + '<polyline class="rib" points="96,68 100,79 122,79 126,68" />'
      + '<path class="rib" d="M 102 71 A 1.8 1.8 0 1 1 102 71.1" />'
      + '<path class="rib" d="M 110 68 C 107 72 107 76 112 77" />'
      + '<path class="rib" d="M 113 68 C 110 72 110 76 115 77" />'
      + '<!-- 枪管顶部全长通风散热肋条与护翼准星塔 -->'
      + '<polyline class="rib" points="194,40 196,36 312,36 316,29 322,29 324,40" />'
      + '<line class="rib" x1="206" y1="36" x2="206" y2="40" />'
      + '<line class="rib" x1="218" y1="36" x2="218" y2="40" />'
      + '<line class="rib" x1="230" y1="36" x2="230" y2="40" />'
      + '<line class="rib" x1="242" y1="36" x2="242" y2="40" />'
      + '<line class="rib" x1="254" y1="36" x2="254" y2="40" />'
      + '<line class="rib" x1="266" y1="36" x2="266" y2="40" />'
      + '<line class="rib" x1="278" y1="36" x2="278" y2="40" />'
      + '<line class="rib" x1="290" y1="36" x2="290" y2="40" />'
      + '<line class="rib" x1="302" y1="36" x2="302" y2="40" />'
      + '<!-- 护木 M-LOK 槽与底部防滑棱槽 -->'
      + '<polyline class="rib" points="214,59 228,59 228,63 214,63 214,59" />'
      + '<polyline class="rib" points="234,59 248,59 248,63 234,63 234,59" />'
      + '<polyline class="rib" points="254,59 264,59 264,63 254,63 254,59" />'
      + '<line class="rib" x1="206" y1="66" x2="203" y2="74" />'
      + '<line class="rib" x1="214" y1="66" x2="211" y2="74" />'
      + '<line class="rib" x1="222" y1="66" x2="219" y2="74" />'
      + '<line class="rib" x1="230" y1="66" x2="227" y2="74" />'
      + '<line class="rib" x1="238" y1="66" x2="235" y2="74" />'
      + '<line class="rib" x1="246" y1="66" x2="243" y2="74" />'
      + '<line class="rib" x1="254" y1="66" x2="251" y2="74" />'
      + '<line class="rib" x1="262" y1="66" x2="259" y2="74" />'
      + '<!-- 管状弹仓内部螺旋供弹弹簧与前部封盖 -->'
      + '<polyline class="rib" points="278,57 282,64 286,57 290,64 294,57" />'
      + '<polyline class="rib" points="308,57 312,64 316,57 320,64" />'
      + '<polyline class="rib" points="322,56 326,56 326,65 322,65" />'
      + '<!-- 双管夹具紧固螺栓与侧导轨块 -->'
      + '<path class="rib" d="M 301 44 A 2 2 0 1 1 301 44.1" />'
      + '<path class="rib" d="M 301 63 A 2 2 0 1 1 301 63.1" />'
      + '<polyline class="rib" points="296,50 306,50 306,57 296,57 296,50" />'
      + '<line class="rib" x1="299" y1="50" x2="299" y2="57" />'
      + '<line class="rib" x1="303" y1="50" x2="303" y2="57" />'
      + '<!-- 破门制退器泄气孔 -->'
      + '<polyline class="rib" points="328,42 332,42 332,51 328,51 328,42" />'
      + '<polyline class="rib" points="335,42 339,42 339,51 335,51 335,42" />'
      + '</svg>'
  }
};
/* 配件锚点：在枪图上按枪型标六个可点的位置，坐标是 360x150 viewBox 里的 svg 坐标。
   点一下 = 跳到「战术配件」页并滚到对应那一行。装了的锚点常亮，没装的只有描边。
   六型都用同一套语义：muzzle 跳枪口、mag 跳弹匣、scope 跳变倍镜、optic 跳特种瞄具、
   grip 跳握把、stock 跳枪托，位置按各自线稿上那件东西的真实落点标。 */
var GUN_ANCHORS = {
  pistol:  { muzzle:[285, 44], mag:[92, 133],  scope:[122, 23], optic:[176, 41], grip:[100, 100], stock:[80, 61] },
  rifle:   { muzzle:[338, 57], mag:[180, 112], scope:[130, 32], optic:[168, 32], grip:[105, 96],  stock:[45, 70] },
  sniper:  { muzzle:[340, 56], mag:[166, 88],  scope:[165, 26], optic:[152, 41], grip:[98, 90],   stock:[42, 72] },
  mg:      { muzzle:[316, 60], mag:[168, 106], scope:[129, 30], optic:[160, 30], grip:[110, 98],  stock:[44, 74] },
  smg:     { muzzle:[282, 52], mag:[168, 112], scope:[140, 27], optic:[186, 38], grip:[106, 92],  stock:[60, 66] },
  shotgun: { muzzle:[335, 47], mag:[150, 56],  scope:[132, 30], optic:[168, 39], grip:[82, 88],   stock:[45, 80] }
};
/* 六个配件组在图上叫什么，以及它们该跳到哪一行。 */
var GUN_ANCHOR_LABEL = {
  muzzle:'枪口配件', mag:'弹匣', scope:'变倍瞄准镜', optic:'功能特种瞄具', grip:'握把', stock:'枪托 / 支撑件'
};
/* 空槽时引线上只写组名的短称，装了就换成配件全名。 */
var GUN_ANCHOR_SHORT = {
  muzzle:'枪口', mag:'弹匣', scope:'变倍镜', optic:'特种瞄具', grip:'握把', stock:'枪托'
};
/* 引线走四条车道，上二下二：line 是折线最后那段横线所在的 y，text 是字基线所在的 y。
   瞄具与枪托在上，握把与弹匣在下——同一条车道最多两个标签，靠 gunPackLane 左右推开。 */
var GUN_CALLOUT_LANES = {
  scope:  { line:-15, text:-19 },
  stock:  { line:-15, text:-19 },
  muzzle: { line:-5,  text:-8  },
  optic:  { line:-5,  text:-8  },
  grip:   { line:149, text:157 },
  mag:    { line:163, text:171 }
};
/* 估一段字的宽度（viewBox 单位）。汉字按 8 算、字母数字按 4.6、空格按 2.4，
   字号就是 8px —— 只用来把同一车道的标签推开，差一点无所谓。 */
function gunTextW(t){
  var w = 0;
  for(var i = 0; i < t.length; i += 1){
    var c = t.charCodeAt(i);
    w += c > 0x2e80 ? 8.4 : (t.charAt(i) === ' ' ? 2.4 : 4.6);
  }
  return w;
}
/* 一条车道里的标签左右推开：先按锚点位置从左往右摆，右边溢出了就整体左移，
   左移后顶到边框再整体右移回来。车道里最多两三个标签，两趟就够。 */
function gunPackLane(arr){
  var gap = 20, lo = 4, hi = 356;
  arr.sort(function(a, b){ return a.ax - b.ax; });
  var prev = lo;
  arr.forEach(function(it){
    var half = it.w / 2;
    /* 先想摆在锚点正上方，只有会压住左边那个标签时才往右让 */
    var c = Math.max(it.ax, prev + gap + half);
    if(c + half > hi) c = hi - half;
    if(c - half < lo) c = lo + half;
    it.cx = Math.round(c * 10) / 10;
    prev = it.cx + half;
  });
}
/* 六个挂点各一条引线：圆 -> 竖直上/下到车道 -> 横向到标签位置。
   装了配件的写配件名，空着的写「组名 · 空」。整组都是可点的，点一下跳到战术配件。 */
function gunCalloutSvg(cat, parts){
  var m = GUN_ANCHORS[cat];
  if(!m) return '';
  var items = [], lanes = {};
  Object.keys(GUN_ANCHOR_LABEL).forEach(function(k){
    var xy = m[k], lane = GUN_CALLOUT_LANES[k];
    if(!xy || !lane) return;
    var hit = null;
    (parts || []).forEach(function(p){ if(p.key === k && p.cur && p.curName) hit = p; });
    var txt = hit ? hit.curName : (GUN_ANCHOR_SHORT[k] + ' · 空');
    var it = { key:k, ax:xy[0], ay:xy[1], lane:lane, txt:txt, on:!!hit, w:gunTextW(txt) };
    items.push(it);
    var bucket = 'y' + lane.text;
    (lanes[bucket] = lanes[bucket] || []).push(it);
  });
  Object.keys(lanes).forEach(function(b){ gunPackLane(lanes[b]); });
  var h = '';
  items.forEach(function(it){
    var L = it.lane;
    var tip = GUN_ANCHOR_LABEL[it.key] + (it.on ? '（已装：' + it.txt + '）' : '（空槽）') + '——点一下跳到战术配件';
    h += '<g class="ganchor-g' + (it.on ? ' on' : '') + '" data-ganchor="' + it.key + '">';
    h += '<title>' + esc(tip) + '</title>';
    h += '<polyline class="gcal-l" points="' + it.ax + ',' + it.ay + ' ' + it.ax + ',' + L.line
      + ' ' + it.cx + ',' + L.line + '" />';
    h += '<text class="gcal-t" x="' + it.cx + '" y="' + L.text + '" text-anchor="middle">' + esc(it.txt) + '</text>';
    h += '<circle class="ganchor" cx="' + it.ax + '" cy="' + it.ay + '" r="3.4" />';
    h += '</g>';
  });
  return h;
}
/* 图下面那行说明跟着配件走：装了什么就写什么，空槽明说空着。
   早先这里是六型各写死的一句静态文案，右侧换了配件它纹丝不动。 */
function gunFigCap(s){
  var ps = s.parts || [];
  var got = [], empty = 0;
  ps.forEach(function(p){
    if(p.cur && p.curName) got.push(p.curName); else empty += 1;
  });
  if(!got.length){
    return '基础素体状态：' + ps.length + ' 处战术挂点尚未安装配件；点击图中定位节点可跳转装配。';
  }
  var h = '已装配 ' + got.length + ' 处战术挂点（点击图面引线可快速定位修改）。';
  if(empty) h += '　另有 ' + empty + ' 处挂点空闲';
  return h;
}
/* 按枪型取图；枪型没选或认不出时给空白提示，不拿别的枪凑数。 */
function gunFigHtml(s){
  var f = GUN_FIGS[s.cat];
  if(!f){
    return '<div class="gunfig-empty">尚未选定武器制式。<br>请于右侧「基础机匣」选定种类以生成线图预览。</div>';
  }
  var h = '<div class="gunfig-hd">';
  h += '<span class="gunfig-n">' + esc(f.name) + '</span>';
  h += '<span class="gunfig-h">' + esc(s.catName || '') + '</span>';
  h += '<span class="gunfig-tag">' + esc(s.cat.toUpperCase()) + '</span>';
  h += '</div>';
  /* 锚点必须画在 svg 内部：svg 有 max-height，容器宽时会横向留白，
     HTML 绝对定位的锚点会飘到枪外面。circle 用 viewBox 坐标就永远对得上。 */
  h += '<div class="gunfig-wrap">' + f.svg.replace('</svg>', gunCalloutSvg(s.cat, s.parts) + '</svg>') + '</div>';
  h += '<div class="gunfig-cap">' + esc(gunFigCap(s)) + '</div>';
  return h;
}
function renderGun(){
  var s = gunSafe();
  var nm = $('gun-name');
  if(nm && document.activeElement !== nm) nm.value = s.name || '';
  var fig = $('gun-fig-box');
  if(fig){
    /* 签名要带零件：锚点的亮/暗取决于这一组装没装，只比枪型的话装完配件不会重画。 */
    var fsig = String(s.cat || '') + '|' + String(s.catName || '') + '|'
      + (s.parts || []).map(function(p){ return p.key + ':' + (p.cur || ''); }).join(',');
    if(fig.getAttribute('data-sig') !== fsig){
      fig.innerHTML = gunFigHtml(s);
      fig.setAttribute('data-sig', fsig);
    }
  }
  gunFillSel('gun-cat', s.cats, s.cat, '（请选择种类）');
  gunFillSel('gun-mode', s.modes, s.mode, '（请选择模式）');
  gunFillSel('gun-grade', s.grades, s.grade, '（未评级）');
  gunFillSel('gun-ammo', s.ammos.map(function(x){ return { id:x.id, name: x.code + ' ' + x.name }; }), s.ammo, '（请选择弹种）');
  /* 参数表七格：填了才亮主色，空着挂 .ph 走暗灰（v3.14.5） */
  var setv = function(id, txt){
    var e = $(id); if(!e) return;
    txt = txt || '—'; e.textContent = txt;
    if(txt === '—') e.classList.add('ph'); else e.classList.remove('ph');
  };
  setv('gun-name-v', s.name);
  setv('gun-cat-v', s.catName);
  setv('gun-mode-v', s.modeName);
  setv('gun-grade-v', s.gradeName);
  setv('gun-ammo-v', s.ammoName ? (s.ammoCode + ' ' + s.ammoName) : '');
  setv('gun-ench-v', s.enchantName ? (s.enchantName + ' ' + (s.enchantEn || '')) : '');
  setv('gun-skin-v', s.skin);
  noteSet('gun-tip', s.on
    ? '当前配置已就绪：<strong>' + esc(s.name) + '</strong> · ' + esc(s.catName) + ' · ' + esc(s.modeName)
      + ' · 配装弹药 ' + esc(s.ammoCode) + '。'
    : esc(s.why || ''));
  if($('gun-body-tip')){
    var segs = [];
    if(s.catName) segs.push('<strong>' + esc(s.catName) + '</strong>　' + esc(s.catHint || ''));
    if(s.modeName) segs.push('<strong>' + esc(s.modeName) + '</strong>　' + esc(s.modeHint || ''));
    if(s.gradeName) segs.push('<strong>' + esc(s.gradeName) + '</strong>　' + esc(s.gradeHint || ''));
    noteSet('gun-body-tip', segs.join('<br>')); 
  }
  if($('gun-ammo-desc')){
    noteSet('gun-ammo-desc', s.ammoName
      ? '<strong>' + esc(s.ammoCode + ' ' + s.ammoName) + '</strong>　' + esc(s.ammoDesc)
      : '');
  }
  if($('gun-ench-list')){
    var esig = (s.enchant || '') + '|' + s.enchants.length;
    var ebox = $('gun-ench-list');
    if(ebox.getAttribute('data-sig') !== esig){
      ebox.innerHTML = gunEnchCards(s.enchants);
      ebox.setAttribute('data-sig', esig);
    }
    if($('gun-ench-tip')){
      noteSet('gun-ench-tip', s.enchantInfo
        ? '当前附魔：<strong>' + esc(s.enchantInfo.name) + '</strong>' + gunChip(s.enchantInfo.en, 'sec')
          + esc(s.enchantInfo.look) + '（' + esc(s.enchantInfo.lookDesc) + '）<br>'
          + '<strong>' + esc(s.enchantInfo.mech) + '</strong>　' + esc(s.enchantInfo.mechDesc)
        : '');
    }
  }
  if($('gun-part-rows')){
    var psig = s.parts.map(function(p){ return p.key + ':' + p.cur; }).join('|');
    var pbox = $('gun-part-rows');
    if(pbox.getAttribute('data-sig') !== psig){
      pbox.innerHTML = gunPartLines(s.parts);
      pbox.setAttribute('data-sig', psig);
    }
  }
  if($('gun-skin-list')){
    if(!s.skins.length){
      $('gun-skin-list').innerHTML = '<div class="note">尚未生成涂装方案；可选择上方预设，或点击「自定义重铸」生成。</div>';
    }else{
      var h = '';
      s.skins.forEach(function(k){
        h += '<div class="augpool-c gskin-c" data-gskin="' + esc(k.name) + '">';
        h += '<div class="c-top"><span class="c-name">' + esc(k.name) + '</span>'
          + (k.tag ? gunChip(k.tag, 'sec') : '')
          + (k.on ? gunChip('已上漆', 'acc') : '<button class="btn" data-gskin-pick="' + esc(k.name) + '" style="padding:2px 9px;font-size:10.5px">用这张</button>')
        h += '</div>';
        if(k.look) h += '<div class="c-desc">' + esc(k.look) + '</div>';
        if(k.reload) h += '<div class="gskin-fx"><b>换弹 / 检视</b>' + esc(k.reload) + '</div>';
        if(k.muzzle) h += '<div class="gskin-fx"><b>开火 / 枪口</b>' + esc(k.muzzle) + '</div>';
        if(k.flavor) h += '<div class="gskin-fl">「' + esc(k.flavor) + '」</div>';
        h += '</div>';
      });
      $('gun-skin-list').innerHTML = h;
    }
  }
  /* 预设下拉：六条固定文案，选中即上漆，选「不套预设」就撤掉。 */
  var psel = $('gun-skin-preset');
  if(psel && s.presets){
    if(psel.getAttribute('data-sig') !== 'p' + s.presets.length){
      var ph = '<option value="">不套预设</option>';
      s.presets.forEach(function(p){ ph += '<option value="' + esc(p.id) + '">' + esc(p.name) + '　·　' + esc(p.tag) + '</option>'; });
      psel.innerHTML = ph;
      psel.setAttribute('data-sig', 'p' + s.presets.length);
    }
    psel.value = s.skinPreset || '';
  }
  var pcard = $('gun-preset-card');
  if(pcard){
    var cur = null;
    (s.presets || []).forEach(function(p){ if(p.on) cur = p; });
    if(!cur){
      pcard.innerHTML = '';
    }else{
      var h2 = '<div class="augpool-c gskin-c" data-gpreset="' + esc(cur.id) + '">';
      h2 += '<div class="c-top"><span class="c-name">' + esc(cur.name) + '</span>'
        + gunChip(cur.tag, 'sec')
        + '<button class="btn" data-gpreset-off="1" style="padding:2px 9px;font-size:10.5px">撤掉</button>';
      h2 += '</div>';
      if(cur.look) h2 += '<div class="c-desc">' + esc(cur.look) + '</div>';
      if(cur.reload) h2 += '<div class="gskin-fx"><b>换弹 / 检视</b>' + esc(cur.reload) + '</div>';
      if(cur.muzzle) h2 += '<div class="gskin-fx"><b>开火 / 枪口</b>' + esc(cur.muzzle) + '</div>';
      if(cur.flavor) h2 += '<div class="gskin-fl">「' + esc(cur.flavor) + '」</div>';
      h2 += '</div>';
      pcard.innerHTML = h2;
    }
  }
  var stip = $('gun-skin-tip');
  if(stip){
    if(s.skin){
      var si = s.skinInfo || null;
      var th = '当前涂装：<strong>' + esc(s.skin) + '</strong>';
      if(si && si.tag) th += '　<span class="chip sec">' + esc(si.tag) + '</span>';
      /* 预设开着的时候六格内容已经在上面的预设卡里摊过一遍了，
         这里再摊一遍就是同一段话连着出现两次——只留名字与标签，外加点一句去上面看。 */
      if(!s.skinPreset){
        if(si && si.look) th += '<br>' + esc(si.look);
        if(si && si.reload) th += '<br><span class="dim">换弹 / 检视　</span>' + esc(si.reload);
        if(si && si.muzzle) th += '<br><span class="dim">开火 / 枪口　</span>' + esc(si.muzzle);
        if(si && si.flavor) th += '<br><span class="dim">「' + esc(si.flavor) + '」</span>';
        if(!si) th += '　' + esc(s.skinDesc);
      }
      noteSet('gun-skin-tip', th);
    }else{
      noteSet('gun-skin-tip', '');
    }
  }
}
var gunBusy = false;
function gunSetRun(patch){
  try{ ZB.gun.set(patch); }catch(e){ toast('改不动：' + (e && e.message ? e.message : e), 'bad'); return; }
  renderGun(); renderBrief();
}
/* 套预设 / 撤预设。预设是写死的六条文案，不走副模型，所以点完立刻见效。 */
function gunPresetRun(id){
  var r = null;
  try{ r = ZB.gun.skinPreset(id || ''); }catch(e){ r = { ok:false, msg:String(e && e.message ? e.message : e) }; }
  if(!r || !r.ok){ toast((r && r.msg) || '没套上', 'bad'); renderGun(); return; }
  renderGun(); renderBrief();
  toast(id ? ('上漆了：「' + (r.name || id) + '」') : '撤掉了预设', id ? 'ok' : '');
}
async function gunSkinRun(){
  if(gunBusy) return;
  var btn = $('btn-gun-skin');
  var req = $('gun-skin-req') ? $('gun-skin-req').value : '';
  gunBusy = true;
  if(btn){ btn.disabled = true; btn.textContent = '解析生成中…'; }
  var r = null;
  try{ r = await ZB.gun.skin(req); }catch(e){ r = { ok:false, msg:String(e && e.message ? e.message : e) }; }
  gunBusy = false;
  if(btn){ btn.disabled = false; btn.textContent = '矩阵解析'; }
  if(!r || !r.ok){ toast((r && r.msg) || '涂装生成失败，请重试', 'bad'); renderGun(); return; }
  /* 收了几条、退了几条要说清楚，别让玩家以为出了满四张。 */
  if(r.dropped) toast('已生成 ' + r.added + ' 组涂装方案（已过滤 ' + r.dropped + ' 组格式异常项）', 'ok');
  else toast('已生成 ' + r.added + ' 组涂装方案，可点击选用', 'ok');
  renderGun();
}
function bindGun(){
  if($('gun-name')){
    $('gun-name').addEventListener('change', function(){ gunSetRun({ name: this.value }); });
  }
  if($('gun-cat')) $('gun-cat').addEventListener('change', function(){ gunSetRun({ cat: this.value }); });
  if($('gun-mode')) $('gun-mode').addEventListener('change', function(){ gunSetRun({ mode: this.value }); });
  if($('gun-grade')) $('gun-grade').addEventListener('change', function(){ gunSetRun({ grade: this.value }); });
  if($('gun-ammo')) $('gun-ammo').addEventListener('change', function(){ gunSetRun({ ammo: this.value }); });
  if($('gun-part-rows')){
    $('gun-part-rows').addEventListener('click', function(e){
      var t = e.target.closest ? e.target.closest('[data-gpick]') : null;
      if(!t) return;
      gunPickOpen(t.getAttribute('data-gpick'), t);
    });
    $('gun-part-rows').addEventListener('keydown', function(e){
      if(e.key !== 'Enter' && e.key !== ' ') return;
      var t = e.target.closest ? e.target.closest('[data-gpick]') : null;
      if(!t) return;
      e.preventDefault();
      gunPickOpen(t.getAttribute('data-gpick'), t);
    });
  }
  if($('gun-skin-list')){
    $('gun-skin-list').addEventListener('click', function(e){
      var t = e.target.closest ? e.target.closest('[data-gskin-pick]') : null;
      if(!t) return;
      var r = null;
      try{ r = ZB.gun.skinPick(t.getAttribute('data-gskin-pick')); }catch(err){ r = { ok:false, msg:String(err && err.message ? err.message : err) }; }
      if(!r || !r.ok){ toast((r && r.msg) || '没选上', 'bad'); return; }
      renderGun(); renderBrief();
      toast('上漆了', 'ok');
    });
  }
  if($('gun-ench-list')){
    $('gun-ench-list').addEventListener('click', function(e){
      var t = e.target.closest ? e.target.closest('[data-gench]') : null;
      if(!t) return;
      var id = t.getAttribute('data-gench') || '';
      var now = '';
      try{ now = (ZB.gun.state() || {}).enchant || ''; }catch(err){ now = ''; }
      /* 点同一张就是撤掉：单值，没有「取消勾选」的惯例可用，靠再点一次。 */
      var off = (now === id);
      gunSetRun({ enchant: off ? '' : id });
      toast(off ? '撤掉附魔了' : ('附魔换成了「' + (t.getAttribute('data-gench-n') || id) + '」'), 'ok');
    });
  }
  if($('btn-gun-skin')) $('btn-gun-skin').addEventListener('click', gunSkinRun);
  if($('gun-skin-preset')) $('gun-skin-preset').addEventListener('change', function(){ gunPresetRun(this.value); });
  if($('gun-preset-card')){
    $('gun-preset-card').addEventListener('click', function(e){
      var t = e.target.closest ? e.target.closest('[data-gpreset-off]') : null;
      if(!t) return;
      gunPresetRun('');
    });
  }
  if($('btn-gun-narrate')){
    $('btn-gun-narrate').addEventListener('click', function(){
      var t = '';
      try{ t = ZB.gun.narrate(); }catch(e){ t = ''; }
      if(!t){ toast('请先补全名称、种类、击发模式及弹药类型', 'bad'); return; }
      ZB.gun.fill(t);
      toast('已写入输入框', 'ok');
    });
  }
  if($('btn-gun-reset')){
    $('btn-gun-reset').addEventListener('click', async function(){
      if(!await dlgConfirm('清空这把枪的配置？配件、评级与涂装也一起没了。')) return;
      try{ ZB.gun.reset(); }catch(e){ swallow('user', '用户操作', e); }
      renderGun(); renderBrief();
      toast('枪械配置已清空', 'ok');
    });
  }
  /* ---- 页签：只切显示，不重画 DOM，切回来时填了一半的输入框还在 ---- */
  if($('gun-tabs')){
    $('gun-tabs').addEventListener('click', function(e){
      var t = e.target.closest ? e.target.closest('[data-gtab]') : null;
      if(!t) return;
      gunTabTo(t.getAttribute('data-gtab'));
    });
  }
  /* ---- 重构协议抽屉 ---- */
  if($('btn-gun-recast')) $('btn-gun-recast').addEventListener('click', function(){ gunDrawerToggle(); });
  if($('btn-gun-drawer-close')) $('btn-gun-drawer-close').addEventListener('click', function(){ gunDrawerToggle(false); });
  /* ---- 枪图锚点：跳到配件页，再滚到那一行 ---- */
  if($('gun-fig-box')){
    $('gun-fig-box').addEventListener('click', function(e){
      var t = e.target.closest ? e.target.closest('[data-ganchor]') : null;
      if(!t) return;
      var k = t.getAttribute('data-ganchor');
      if(!k) return;
      /* v2.12.1：点锚点不再跳到配件页去摸下拉，就地弹抽屉，选完就关。 */
      gunPickOpen(k, t);
    });
  }
}
/* 切页签。名字传空或传了不认得的名字就当没点。 */
function gunTabTo(name){
  var panes = document.querySelectorAll('#gun-panes .gpane');
  var found = false;
  for(var i = 0; i < panes.length; i += 1){
    if(panes[i].getAttribute('data-gpane') === name) found = true;
  }
  if(!found) return false;
  for(var j = 0; j < panes.length; j += 1){
    if(panes[j].getAttribute('data-gpane') === name) panes[j].classList.add('on');
    else panes[j].classList.remove('on');
  }
  var tabs = document.querySelectorAll('#gun-tabs [data-gtab]');
  for(var m = 0; m < tabs.length; m += 1){
    if(tabs[m].getAttribute('data-gtab') === name) tabs[m].classList.add('on');
    else tabs[m].classList.remove('on');
  }
  return true;
}
/* 抽屉开合。不传就是切一下。 */
function gunDrawerToggle(want){
  var d = $('gun-drawer');
  if(!d) return false;
  var on = (typeof want === 'boolean') ? want : !d.classList.contains('on');
  if(on) d.classList.add('on'); else d.classList.remove('on');
  if($('btn-gun-recast')){
    if(on) $('btn-gun-recast').classList.add('on'); else $('btn-gun-recast').classList.remove('on');
  }
  if(on){ var q = $('gun-skin-req'); if(q && q.focus) q.focus(); }
  return on;
}
