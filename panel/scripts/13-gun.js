/* ---------- 枪械定制 ---------- */
function gunSafe(){
  try{ var s = ZB.gun.state(); if(s) return s; }catch(e){ swallow('user', '用户操作', e); }
  return { activeId:'', slotMax:4, equippedCount:0, readyEquippedCount:0, slots:[], equipped:true, carry:'', carryName:'', carryHint:'', carryRoles:[], resonance:null, on:false, name:'', cat:'', catName:'', mode:'', modeName:'', grade:'', gradeName:'', grades:[], ammo:'', ammoName:'', ammoCode:'', ammoDesc:'', skin:'', skinDesc:'', skins:[], cats:[], modes:[], ammos:[], why:'' };
}
function gunSlotsHtml(s){
  var h = '';
  (s.slots || []).forEach(function(slot){
    var cls = 'gslot' + (slot.active ? ' on' : '') + (slot.equipped ? '' : ' stowed');
    var label = slot.name || ('槽位 ' + slot.idx);
    var meta = [slot.carryName, slot.catName].filter(Boolean).join('·');
    h += '<div class="' + cls + '" data-gslot="' + esc(slot.id) + '" role="button" tabindex="0">';
    h += '<button type="button" class="gslot-eq' + (slot.equipped ? ' eq' : '') + '" data-geq="' + esc(slot.id) + '"'
      + ' aria-label="' + (slot.equipped ? '装备中，点击收纳' : '已收纳，点击装备') + '"'
      + ' title="' + (slot.equipped ? '装备中（点击收纳）' : '已收纳（点击装备）') + '"></button>';
    h += '<span class="gslot-n">' + esc(label) + '</span>';
    if(meta) h += '<span class="gslot-meta">' + esc(meta) + '</span>';
    h += '</div>';
  });
  return h;
}
function gunResHtml(res){
  if(!res) return '';
  return '<div class="gun-res-hd"><b>战术共鸣 · ' + esc(res.name) + '</b></div>'
    + '<div class="gun-res-desc">' + esc(res.desc) + '</div>';
}
function gunRefreshAll(){
  renderGun();
  renderBrief();
  if(typeof renderUnits === 'function') renderUnits();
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
  return '<span class="' + c + '">' + esc(text) + '</span>';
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
var GUN_ART_BASE = 'https://tu.you2c.cyou/file/%E6%8B%9B%E5%8B%9F%E7%BB%88%E7%AB%AF/webp_originals/';
var GUN_SKIN_ART = {
  khorne: 'guns_khorne',
  slaanesh: 'guns_slaanesh',
  tzeentch: 'guns_tzeentch',
  nurgle: 'guns_nurgle',
  jade: 'guns_jade',
  cyber: 'guns_cyber'
};
function gunArtSrc(cat, skinPreset){
  if(!cat || !GUN_FIGS[cat]) return '';
  var dir = (skinPreset && GUN_SKIN_ART[skinPreset]) ? GUN_SKIN_ART[skinPreset] : 'guns';
  return GUN_ART_BASE + dir + '/' + encodeURIComponent(cat) + '.webp';
}
function gunPartImgSrc(key, id){
  if(!key || !id) return '';
  return GUN_ART_BASE + 'parts/' + encodeURIComponent(key + '_' + id) + '.webp';
}
function gunPartLines(parts){
  var h = '';
  parts.forEach(function(p){
    var img = (p.cur && p.curName) ? gunPartImgSrc(p.key, p.cur) : '';
    h += '<div class="gpart-line' + (p.curName ? ' has' : '') + (img ? ' has-thumb' : '') + '" data-gpick="' + esc(p.key) + '"'
      + ' role="button" tabindex="0" title="' + esc(p.hint) + '——点一下挑这一组的配件">';
    if(img){
      h += '<span class="gpart-thumb"><img src="' + img + '" alt="' + esc(p.curName) + '" loading="lazy" referrerpolicy="no-referrer" onerror="this.parentNode.style.display=\'none\'"></span>';
      h += '<span class="gpart-main">';
    }
    h += '<span class="gpart-hd"><span class="gpart-k">' + esc(p.name) + '</span>'
      + '<span class="gpart-n">' + (p.curName ? esc(p.curName) : '<i>未装</i>') + '</span>'
      + '<span class="gpart-o">挑配件</span></span>';
    h += '<span class="gpart-d">' + esc(p.curName ? p.curDesc : p.hint) + '</span>';
    if(img) h += '</span>';
    h += '</div>';
  });
  return h;
}
/* 抽屉里的一张配件卡：有配件透明图时左侧展示缩略图，右侧写名字、按钮与文案。 */
function gunPickCard(g, x){
  var cur = (x.id === g.cur);
  var btn = cur
    ? '<button class="btn" disabled>已装</button>'
    : '<button class="btn pri" data-gpickgo="' + esc(g.key) + '|' + esc(x.id) + '">装这个</button>';
  var img = gunPartImgSrc(g.key, x.id);
  var body = '<div class="c-top"><span class="c-name">' + esc(x.name) + '</span>' + btn + '</div>'
    + '<div class="c-desc">' + esc(x.desc) + '</div>';
  if(img){
    return '<div class="gpre-c has-thumb' + (cur ? ' has' : '') + '">'
      + '<div class="gpre-thumb"><img src="' + img + '" alt="' + esc(x.name) + '" loading="lazy" referrerpolicy="no-referrer" onerror="this.parentNode.style.display=\'none\'"></div>'
      + '<div class="gpre-main">' + body + '</div></div>';
  }
  return '<div class="gpre-c' + (cur ? ' has' : '') + '">' + body + '</div>';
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
/* 枪械图：六种枪型各一张 720×300（2× 360×150）透明底 WebP 外链图，
   嵌入 360×150 viewBox 的 SVG 内，完整保留六挂点坐标与自动避让引线。 */
var GUN_FIGS = {
  pistol:  { name: 'PG-7 侧卫',  label: '手枪透明图鉴' },
  rifle:   { name: 'AR-9 断崖',  label: '步枪透明图鉴' },
  sniper:  { name: 'LR-13 长夜', label: '狙击枪透明图鉴' },
  mg:      { name: 'MG-6 铁砧',  label: '机枪透明图鉴' },
  smg:     { name: 'VM-4 蜂鸟',  label: '冲锋枪透明图鉴' },
  shotgun: { name: 'SG-12 破门', label: '霰弹枪透明图鉴' }
};
/* 配件锚点：按 6 张透明枪图实测校准的 360×150 viewBox 坐标。 */
var GUN_ANCHORS = {
  pistol:  { muzzle:[252, 42], mag:[116, 120], scope:[155, 22], optic:[225, 65], grip:[135, 86],  stock:[108, 46] },
  rifle:   { muzzle:[344, 58], mag:[174, 108], scope:[166, 33], optic:[212, 54], grip:[112, 102], stock:[44, 72] },
  sniper:  { muzzle:[332, 65], mag:[146, 104], scope:[142, 42], optic:[206, 58], grip:[98, 100],  stock:[40, 74] },
  mg:      { muzzle:[336, 63], mag:[172, 98],  scope:[164, 34], optic:[206, 48], grip:[110, 102], stock:[44, 72] },
  smg:     { muzzle:[322, 46], mag:[174, 114], scope:[166, 26], optic:[236, 46], grip:[106, 98],  stock:[42, 46] },
  shotgun: { muzzle:[338, 63], mag:[286, 78],  scope:[164, 34], optic:[228, 54], grip:[110, 102], stock:[44, 76] }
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
  var baseArt = gunArtSrc(s.cat, '');
  var art = gunArtSrc(s.cat, s.skinPreset);
  var fbAttr = (art && baseArt && art !== baseArt)
    ? ' onerror="this.onerror=null;this.setAttribute(\'href\',\'' + baseArt + '\')"'
    : '';
  var svgHtml = '<svg class="gunfig gunfig-art" viewBox="0 -26 360 202" role="img" aria-label="' + esc(f.label || s.catName || f.name) + '">'
    + '<image class="gunfig-img" href="' + art + '" x="0" y="0" width="360" height="150" preserveAspectRatio="xMidYMid meet"' + fbAttr + ' />'
    + gunCalloutSvg(s.cat, s.parts)
    + '</svg>';
  h += '<div class="gunfig-wrap">' + svgHtml + '</div>';
  h += '<div class="gunfig-cap">' + esc(gunFigCap(s)) + '</div>';
  return h;
}
function renderGun(){
  var s = gunSafe();
  var slots = s.slots || [];
  var maxSlots = s.slotMax || 4;
  if($('gun-slots')){
    var ssig = slots.map(function(x){
      return x.id + ':' + (x.active ? 1 : 0) + ':' + (x.equipped ? 1 : 0) + ':' + (x.name || '') + ':' + (x.carryName || '') + ':' + (x.catName || '');
    }).join('|');
    if($('gun-slots').getAttribute('data-sig') !== ssig){
      $('gun-slots').innerHTML = gunSlotsHtml(s);
      $('gun-slots').setAttribute('data-sig', ssig);
    }
  }
  if($('gun-slot-cnt')) $('gun-slot-cnt').textContent = slots.length + ' / ' + maxSlots + ' · 装备 ' + (s.equippedCount || 0);
  if($('btn-gun-new')) $('btn-gun-new').disabled = slots.length >= maxSlots;
  if($('btn-gun-copy')) $('btn-gun-copy').disabled = slots.length >= maxSlots;
  if($('btn-gun-del')) $('btn-gun-del').disabled = slots.length <= 1;
  var nm = $('gun-name');
  if(nm && document.activeElement !== nm) nm.value = s.name || '';
  var fig = $('gun-fig-box');
  if(fig){
    /* 签名要带零件：锚点的亮/暗取决于这一组装没装，只比枪型的话装完配件不会重画。 */
    var fsig = String(s.cat || '') + '|' + String(s.catName || '') + '|' + String(s.skinPreset || '') + '|'
      + (s.parts || []).map(function(p){ return p.key + ':' + (p.cur || ''); }).join(',');
    if(fig.getAttribute('data-sig') !== fsig){
      fig.innerHTML = gunFigHtml(s);
      fig.setAttribute('data-sig', fsig);
    }
  }
  gunFillSel('gun-cat', s.cats, s.cat, '（请选择种类）');
  gunFillSel('gun-mode', s.modes, s.mode, '（请选择模式）');
  gunFillSel('gun-grade', s.grades, s.grade, '（未评级）');
  gunFillSel('gun-carry', s.carryRoles, s.carry, '（未定携带位）');
  gunFillSel('gun-ammo', s.ammos.map(function(x){ return { id:x.id, name: x.code + ' ' + x.name }; }), s.ammo, '（请选择弹种）');
  /* 参数表九格（3 行 × 4 列对称排版）：填了才亮主色，空着挂 .ph 走暗灰 */
  var setv = function(id, txt){
    var e = $(id); if(!e) return;
    txt = txt || '—'; e.textContent = txt;
    if(txt === '—') e.classList.add('ph'); else e.classList.remove('ph');
  };
  setv('gun-name-v', s.name);
  setv('gun-carry-v', s.carryName);
  setv('gun-cat-v', s.catName);
  setv('gun-mode-v', s.modeName);
  setv('gun-grade-v', s.gradeName);
  setv('gun-ammo-v', s.ammoName ? (s.ammoCode + ' ' + s.ammoName) : '');
  setv('gun-ench-v', s.enchantName ? (s.enchantName + ' ' + (s.enchantEn || '')) : '');
  setv('gun-skin-v', s.skin);
  setv('gun-res-v', s.resonance ? s.resonance.name : '');
  var resHtml = gunResHtml(s.resonance);
  ['gun-res-card', 'gun-ammo-res'].forEach(function(rid){
    var el = $(rid);
    if(!el) return;
    el.innerHTML = resHtml;
    el.style.display = resHtml ? '' : 'none';
  });
  noteSet('gun-tip', s.on
    ? '当前配置已就绪：<strong>' + esc(s.name) + '</strong>'
      + (s.carryName ? (' [' + esc(s.carryName) + ']') : '')
      + ' · ' + esc(s.catName) + ' · ' + esc(s.modeName)
      + ' · 配装弹药 ' + esc(s.ammoCode)
      + (s.equipped ? '（随身装备中）' : '（已收纳，点击槽位圆点可装备）')
    : esc(s.why || ''));
  if($('gun-body-tip')){
    var segs = [];
    if(s.catName) segs.push('<strong>' + esc(s.catName) + '</strong>　' + esc(s.catHint || ''));
    if(s.modeName) segs.push('<strong>' + esc(s.modeName) + '</strong>　' + esc(s.modeHint || ''));
    if(s.gradeName) segs.push('<strong>' + esc(s.gradeName) + '</strong>　' + esc(s.gradeHint || ''));
    if(s.carryName) segs.push('<strong>' + esc(s.carryName) + '</strong>　' + esc(s.carryHint || ''));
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
  gunRefreshAll();
}
/* 套预设 / 撤预设。预设是写死的六条文案，不走副模型，所以点完立刻见效。 */
function gunPresetRun(id){
  var r = null;
  try{ r = ZB.gun.skinPreset(id || ''); }catch(e){ r = { ok:false, msg:String(e && e.message ? e.message : e) }; }
  if(!r || !r.ok){ toast((r && r.msg) || '没套上', 'bad'); renderGun(); return; }
  gunRefreshAll();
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
  if($('gun-carry')) $('gun-carry').addEventListener('change', function(){ gunSetRun({ carry: this.value }); });
  if($('gun-ammo')) $('gun-ammo').addEventListener('change', function(){ gunSetRun({ ammo: this.value }); });
  if($('gun-slots')){
    $('gun-slots').addEventListener('click', function(e){
      var eqBtn = e.target.closest ? e.target.closest('[data-geq]') : null;
      if(eqBtn){
        e.stopPropagation();
        var eid = eqBtn.getAttribute('data-geq') || '';
        var er = null;
        try{ er = ZB.gun.toggleEquip(eid); }catch(err){ er = { ok:false, msg:String(err && err.message ? err.message : err) }; }
        if(!er || !er.ok){ toast((er && er.msg) || '切换失败', 'bad'); return; }
        gunRefreshAll();
        toast(er.equipped ? '已设为随身装备' : '已收纳至军械库', 'ok');
        return;
      }
      var sl = e.target.closest ? e.target.closest('[data-gslot]') : null;
      if(!sl) return;
      var sid = sl.getAttribute('data-gslot') || '';
      try{ ZB.gun.select(sid); }catch(err){ swallow('user', '用户操作', err); }
      gunRefreshAll();
    });
  }
  if($('btn-gun-new')){
    $('btn-gun-new').addEventListener('click', function(){
      var r = null;
      try{ r = ZB.gun.newSlot(); }catch(e){ r = { ok:false, msg:String(e && e.message ? e.message : e) }; }
      if(!r || !r.ok){ toast((r && r.msg) || '无法新增槽位', 'bad'); return; }
      gunRefreshAll();
      toast('已新增枪械槽位', 'ok');
    });
  }
  if($('btn-gun-copy')){
    $('btn-gun-copy').addEventListener('click', function(){
      var r = null;
      try{ r = ZB.gun.copySlot(); }catch(e){ r = { ok:false, msg:String(e && e.message ? e.message : e) }; }
      if(!r || !r.ok){ toast((r && r.msg) || '无法复制槽位', 'bad'); return; }
      gunRefreshAll();
      toast('已复制当前枪械到新槽位', 'ok');
    });
  }
  if($('btn-gun-del')){
    $('btn-gun-del').addEventListener('click', async function(){
      if(!await dlgConfirm('删除当前枪械槽位？')) return;
      var r = null;
      try{ r = ZB.gun.delSlot(); }catch(e){ r = { ok:false, msg:String(e && e.message ? e.message : e) }; }
      if(!r || !r.ok){ toast((r && r.msg) || '无法删除槽位', 'bad'); return; }
      gunRefreshAll();
      toast('已删除枪械槽位', 'ok');
    });
  }
  if($('btn-gun-rand')){
    $('btn-gun-rand').addEventListener('click', function(){
      var r = null;
      try{ r = ZB.gun.random(); }catch(e){ r = { ok:false, msg:String(e && e.message ? e.message : e) }; }
      if(!r || !r.ok){ toast((r && r.msg) || '随机失败', 'bad'); return; }
      gunRefreshAll();
      if(r.changed) toast('已纯随机补全 ' + r.changed + ' 项未选配置', 'ok');
      else toast(r.msg || '当前各项均已选定，未作改动');
    });
  }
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
      gunRefreshAll();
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
      if(!await dlgConfirm('清空当前槽位的枪械配置？配件、评级、携带位与涂装也一起归零。')) return;
      try{ ZB.gun.reset(); }catch(e){ swallow('user', '用户操作', e); }
      gunRefreshAll();
      toast('当前枪械槽位已清空', 'ok');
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
