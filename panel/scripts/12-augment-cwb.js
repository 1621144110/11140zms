/* ========================================================
   个人定制（义体改造）
   --------------------------------------------------------
   与星球改造同级：改造页顶部两个大标签，点哪个画哪个。
   义体清单不写死——副模型读最近剧情现编候选，这里只负责
   把候选摆出来、把点击翻译成调用、把装上的东西画成槽位。
   ======================================================== */

/* 拿状态。引擎没起来时给一份空壳，别让整页崩掉 */
function augSafe(){
  try{
    var s = ZB.augment.state();
    if(s) return s;
  }catch(e){ swallow('user', '用户操作', e); }
  return {
    on:true, db:{ loaded:false, books:[], total:0, sets:0, slots:{} }, wbAuto:true, testMode:false, slots:[], pool:[], sets:[], capMax:12, worn:0, bonus:0, stats:{}, value:0,
    maxTier:1, maxTierName:'普通', tiers:[], mats:[], money:0,
    statsOrder:['火力','力量','体质','速度','护甲','反应','感知','意志','智力'], scanAt:0, log:[]
  };
}

/* ---------------- 个人定制共用世界书读取口（v4.9.0） ----------------
   义体 / 性奴淫纹 / 名器 共用同一个全球书选取列表与读取结果，
   「个人定制」顶栏与「结算校验 → 个人定制数据库」两处选择器实时同步。 */
var CWB_PICK = [];
var CWB_BUSY = false;
function cwbSafe(){
  try{ var s = ZB.customWb.state(); if(s) return s; }catch(e){ swallow('user', '用户操作', e); }
  return { loaded:false, books:[], saved:[], aug:{ loaded:false, total:0 }, pillar:{ loaded:false, total:0, cats:{} }, crest:{ loaded:false, total:0, sets:0 }, mingqi:{ loaded:false, total:0, cats:[] }, play:{ loaded:false, total:0, catCount:0, cats:[] }, total:0 };
}
function cwbRenderPickers(cands){
  var markup = cands.length ? cands.map(function(c){
    var at = CWB_PICK.indexOf(c.name), on = at >= 0;
    var hint = on ? '已勾选第 ' + (at + 1) + ' 本，点击取消' : '点击勾选（全局世界书）';
    return '<button class="chip wb-row' + (on ? ' on' : '') + '" type="button" data-cwb="' + esc(c.name) + '"'
      + ' aria-pressed="' + (on ? 'true' : 'false') + '" title="' + esc(hint) + '">'
      + '<span class="wb-n">' + (on ? (at + 1) : '·') + '</span>'
      + '<span class="wb-t">' + esc(c.name) + '</span>'
      + (c.match ? '<span class="chip acc" style="flex:0 0 auto">推荐</span>' : '')
      + '</button>';
  }).join('') : '<div class="dim" style="font-size:10px">（当前未检测到已挂全局的世界书；请先在酒馆世界书界面勾选全局启用）</div>';
  if($('cwb-pick')) $('cwb-pick').innerHTML = markup;
  if($('mq-wb-pick')) $('mq-wb-pick').innerHTML = markup;
}
function cwbDbRefresh(notice){
  var info = cwbSafe();
  var bookLabel = (info.books || []).join('、');
  var savedLabel = (info.saved || []).join('、');
  var summary = info.loaded
    ? ('已载入 ' + String((info.books || []).length) + ' 本'
      + (bookLabel ? ('（' + bookLabel + '）') : '')
      + ' · 义体 ' + String((info.aug && info.aug.total) || 0)
      + ' / 天柱 ' + String((info.pillar && info.pillar.total) || 0)
      + ' / 淫纹 ' + String((info.crest && info.crest.total) || 0)
      + ' / 名器 ' + String((info.mingqi && info.mingqi.total) || 0)
      + ' / 玩法 ' + String((info.play && info.play.total) || 0))
    : (info.saved && info.saved.length
      ? ('已挂载 ' + String(info.saved.length) + ' 本（' + savedLabel + '）· 尚未读取条目')
      : '尚未载入全局世界书（含「个人定制」的全局世界书将自动挂载，也可手动选择）');
  if($('cwb-state')) $('cwb-state').textContent = summary;
  if($('mq-wb-state')){
    $('mq-wb-state').textContent = info.loaded
      ? ('已载入 ' + String((info.books || []).length) + ' 本 · 共 ' + String(info.total || 0) + ' 条')
      : (info.saved && info.saved.length ? ('已挂载 ' + String(info.saved.length) + ' 本') : '未载入');
  }
  var cands = [];
  try{ cands = (ZB.customWb && ZB.customWb.books ? ZB.customWb.books() : ZB.mingqi.books()) || []; }catch(e){ cands = []; }
  var keep = CWB_PICK.filter(function(n){ return cands.some(function(c){ return c.name === n; }); });
  if(!keep.length){
    var saved = info.books && info.books.length ? info.books : (info.saved || []);
    keep = cands.filter(function(c){ return saved.indexOf(c.name) >= 0; }).map(function(c){ return c.name; });
  }
  if(!keep.length){
    var auto = cands.filter(function(c){ return c.auto || c.match; });
    if(auto.length) keep = auto.map(function(c){ return c.name; });
  }
  CWB_PICK = keep;
  cwbRenderPickers(cands);
  if(notice){
    toast('已刷新全局世界书列表：共 ' + cands.length + ' 本', 'ok');
    var loadedSet = {};
    (info.books || []).forEach(function(n){ loadedSet[n] = 1; });
    if(cands.some(function(c){ return c.auto && !loadedSet[c.name]; })){
      cwbEnsure(false);
    }
  }
}
function cwbRefreshViews(){
  try{ cwbDbRefresh(false); }catch(e){ swallow('noisy', '刷新界面', e); }
  try{ renderAug(); }catch(e){ swallow('noisy', '刷新界面', e); }
  try{ renderPillar(); }catch(e){ swallow('noisy', '刷新界面', e); }
  try{ renderCrest(); }catch(e){ swallow('noisy', '刷新界面', e); }
  try{ renderMingqi(); }catch(e){ swallow('noisy', '刷新界面', e); }
  try{ renderPlay(); }catch(e){ swallow('noisy', '刷新界面', e); }
  try{ renderBrief(); }catch(e){ swallow('noisy', '刷新界面', e); }
  if($('sheet') && $('sheet').classList && $('sheet').classList.contains('on') && $('augpre-mat')){
    try{ if($('sh-body')) $('sh-body').innerHTML = augPickerBody(augPickSlot); }catch(e){ swallow('noisy', '刷新改造选件弹窗', e); }
  }
}
async function cwbLoadPicked(btn){
  var names = CWB_PICK.slice();
  if(!names.length){ toast('请先勾选至少一本全局世界书', 'err'); return; }
  var old = btn ? btn.textContent : '';
  if(btn){ btn.disabled = true; btn.textContent = '载入中…'; }
  var r = null;
  try{ r = await ZB.customWb.load(names); }catch(e){ r = { ok:false, msg:String(e && e.message ? e.message : e) }; }
  if(btn){ btn.disabled = false; btn.textContent = old; }
  cwbRefreshViews();
  if(!r || !r.ok){ toast('载入失败：' + ((r && r.msg) || '未知错误'), 'err'); return; }
  var cpanel = $('cwb-panel');
  if(cpanel && cpanel.style.display !== 'none'){
    cpanel.style.display = 'none';
    if($('btn-cwb-toggle')) $('btn-cwb-toggle').setAttribute('aria-expanded', 'false');
  }
  toast('已载入个人定制世界书：义体 ' + String((r.aug && r.aug.total) || 0)
    + ' 件 · 天柱 ' + String((r.pillar && r.pillar.total) || 0)
    + ' 条 · 淫纹 ' + String((r.crest && r.crest.total) || 0)
    + ' 枚 · 名器 ' + String((r.mingqi && r.mingqi.total) || 0) + ' 件', 'ok');
  if(r.tips && r.tips.length) toast(r.tips.join('；'), 'err');
}
async function cwbEnsure(manual){
  if(CWB_BUSY && !manual) return;
  CWB_BUSY = true;
  var r = null;
  try{
    r = await ZB.customWb.ensure({ force: !!manual });
  }catch(e){ r = { ok:false, msg:String(e && e.message ? e.message : e) }; }
  finally{ CWB_BUSY = false; }
  cwbRefreshViews();
  if(!r || !r.ok){
    if(manual) toast('读取失败：' + ((r && r.msg) || '尚未选择个人定制世界书'), 'err');
    return;
  }
  if(!manual) return;
  toast('重读完成：义体 ' + String((r.aug && r.aug.total) || 0)
    + ' 件 · 天柱 ' + String((r.pillar && r.pillar.total) || 0)
    + ' 条 · 淫纹 ' + String((r.crest && r.crest.total) || 0)
    + ' 枚 · 名器 ' + String((r.mingqi && r.mingqi.total) || 0) + ' 件', 'ok');
}

/* 二级切换：星球改造 / 个人定制 */
function gaiaSubSet(which){
  state.gaiaSub = which === 'aug' ? 'aug' : 'planet';
  uiSave();
  var bars = document.querySelectorAll('#ga-sub button');
  for(var i=0;i<bars.length;i++){
    if(bars[i].getAttribute('data-gsub') === state.gaiaSub) bars[i].classList.add('on');
    else bars[i].classList.remove('on');
  }
  var p = $('ga-sub-planet'), a = $('ga-sub-aug');
  if(p) p.style.display = state.gaiaSub === 'aug' ? 'none' : '';
  if(a) a.style.display = state.gaiaSub === 'aug' ? '' : 'none';
  // 第二行六格与身份头像只在「个人定制」里存在，靠 .aug-on 交给 CSS 收放
  var top = $('ga-top');
  if(top) top.classList.toggle('aug-on', state.gaiaSub === 'aug');
  if(state.gaiaSub === 'aug'){
    renderAug(); renderGun(); renderUnits(); renderPillar(); renderCrest(); renderMingqi();
    cwbDbRefresh(false);
    cwbEnsure(false);
  } else {
    syncGaiaTestUi(!!(gaiaSafe().testMode));
  }
}

/* 装配能用的材料：仓库存量，按估值从高到低 */
function augMats(){
  var rows = [];
  try{ rows = ZB.augment.mats() || []; }catch(e){ rows = []; }
  return rows;
}

function augFillMats(rows){
  var sel = $('aug-mat');
  if(!sel) return;
  var list = rows || augMats();
  var keep = sel.value;
  var sig = list.map(function(r){ return r.name + '|' + r.n; }).join(',');
  if(sel.getAttribute('data-sig') !== sig){
    sel.innerHTML = list.length
      ? list.map(function(r){
          return '<option value="' + esc(r.name) + '">' + esc(r.name) + ' ' + fmtQty(r.n) + esc(r.unit || '')
            + ' · ' + (r.tagLabel || '中立') + '</option>';
        }).join('')
      : '<option value="">没有可用的材料</option>';
    sel.setAttribute('data-sig', sig);
    if(keep && list.some(function(r){ return r.name === keep; })) sel.value = keep;
  }
}

/* 一组槽位：已装的排前面，剩下的画空槽 */
function augGroupHtml(g){
  var html = '<div class="auggrp">'
    + '<div class="auggrp-hd"><span class="auggrp-n">' + esc(g.name) + '</span>'
    + '<span class="auggrp-h">' + esc(g.hint || '') + '</span>'
    + '<span class="auggrp-h" style="flex:0 0 auto">' + g.items.length + '/' + g.cap + '</span></div>';
  g.items.forEach(function(it){
    html += '<div class="augslot filled">'
      + '<div class="augslot-hd"><span class="augslot-n">' + esc(it.name) + '</span>'
      + '<span class="augslot-t">' + esc(augTierName(it.tier)) + '</span></div>'
      + '<div class="augslot-s">' + esc(it.statsText || '') + '</div>'
      + '<div class="augslot-b">'
      + '<button class="augrm" data-augrm="' + esc(it.id) + '">拆下</button>'
      + '</div></div>';
  });
  for(var i = g.items.length; i < g.cap; i += 1){
    html += '<div class="augslot empty" data-augslot="' + esc(g.key) + '" role="button" tabindex="0"'
      + ' title="点击从个人定制世界书中选择该槽位义体">'
      + '<span class="augslot-x">◇ ＋</span>'
      + '<span class="augslot-o">从世界书选择</span></div>';
  }
  return html + '</div>';
}

function augTierName(id){
  var nm = ['普通','精良','尖端','神话'];
  return nm[Math.max(0, Math.min(3, (Number(id) || 1) - 1))];
}

/* 世界书义体抽屉：点空槽位或「从世界书选装」，从个人定制共用世界书目录选装。 */
var augPickSlot = '';
var augPickFind = '';
var augPickBound = false;

function augPresetList(slotKey){
  var k = (!slotKey || slotKey === 'all') ? '' : slotKey;
  try{ return ZB.augment.catalog ? (ZB.augment.catalog(k) || []) : (ZB.augment.presets(k) || []); }catch(e){ return []; }
}

/* 义体档位挂在纪元上：为什么锁着，直接问引擎要那句话，别在面板里再抄一份纪元名 */
function gaiaGateWhy(n){
  try{ var t = ZB.gaia && ZB.gaia.gate ? ZB.gaia.gate(n) : ''; return t ? ('要' + t + '才开放') : ''; }catch(e){ return ''; }
}

function augPresetCard(p, testMode){
  var why = '';
  if(p.owned) why = '已经装在身上了';
  else if(!testMode && !p.tierOpen) why = gaiaGateWhy(p.needStage) || '星球还没改造到这一档';
  var btn = why
    ? '<button class="btn" disabled title="' + esc(why) + '">' + esc(why) + '</button>'
    : '<button class="btn pri" data-augpre="' + esc(p.id) + '">' + (testMode ? '免费装上' : '装上') + '</button>';
  var openLook = !!(p.tierOpen || testMode);
  return '<div class="augpre-c' + (p.owned ? ' has' : '') + (openLook ? '' : ' lock') + '">'
    + '<div class="c-top"><span class="c-name">' + esc(p.name) + '</span>'
    + (augPickSlot === 'all' ? '<span class="chip sec">' + esc(p.slotName || '') + '</span>' : '')
    + (p.setName ? '<span class="chip sec">套装·' + esc(p.setName) + '</span>' : '')
    + '<span class="chip ' + (openLook ? 'acc' : 'sec') + '">' + esc(p.tierName) + '</span>'
    + (p.off ? '<span class="mq-off">关</span>' : '') + '</div>'
    + '<div class="c-meta">' + esc(p.statsText || '') + '</div>'
    + '<div class="c-meta">' + (testMode ? '测试模式 · 0 CR · 免材料' : ('要 ' + fmt(p.price) + ' CR · 材料 ×' + fmtQty(p.needMat))) + '</div>'
    + (p.desc ? '<div class="c-desc">' + esc(p.desc) + '</div>' : '')
    + '<div class="c-b">' + btn + '</div></div>';
}

/* 抽屉正文：支持按槽位筛选与关键词搜索；未载入世界书时引导至共用读取口 */
function augPickerBody(slotKey){
  var s = augSafe();
  var db = s.db || {};
  if(!db.loaded){
    return '<div class="note">尚未载入个人定制世界书。<br>请在「个人定制共用世界书」栏勾选全局世界书后点击「载入选中」，或<button type="button" class="btn" id="augpre-open-cwb" style="margin-left:6px;padding:2px 8px;font-size:10.5px">立即选择世界书</button></div>';
  }
  var all = augPresetList(slotKey);
  var q = String(augPickFind || '').trim().toLowerCase();
  var list = q ? all.filter(function(x){
    return String((x.name || '') + ' ' + (x.slotName || '') + ' ' + (x.setName || '') + ' ' + (x.tierName || '') + ' ' + (x.statsText || '') + ' ' + (x.desc || '')).toLowerCase().indexOf(q) >= 0;
  }) : all;
  var mats = augMats();
  var matSel = mats.length
    ? '<select class="sel grow" id="augpre-mat" aria-label="义体装配材料">'
      + mats.map(function(r){
          return '<option value="' + esc(r.name) + '">' + esc(r.name) + ' ' + fmtQty(r.n) + esc(r.unit || '') + '</option>';
        }).join('') + '</select>'
    : '<span class="dim" style="font-size:11px">' + (s.testMode ? '测试模式免材料' : '仓库空了') + '</span>';
  var slotTabs = '<select class="sel" id="augpre-slot" aria-label="筛选义体槽位">'
    + '<option value="all"' + (slotKey === 'all' ? ' selected' : '') + '>全部槽位</option>'
    + (s.slots || []).map(function(sl){
        return '<option value="' + esc(sl.key) + '"' + (slotKey === sl.key ? ' selected' : '') + '>' + esc(sl.name) + '</option>';
      }).join('')
    + '</select>';
  var emptyMsg = all.length
    ? '<div class="note">没有匹配「' + esc(String(augPickFind || '')) + '」的义体条目。</div>'
    : '<div class="note">已载入的世界书中暂无当前槽位义体条目；请按 <code>docs/义体模板.txt</code> 规范补充条目后重读。</div>';
  var testTip = s.testMode ? '<div class="note" style="margin-bottom:6px">测试模式已开启：可无视品级、费用与材料限制直接在插槽内安装。</div>' : '';
  return testTip
    + '<div class="row" style="margin-bottom:6px;gap:6px"><span class="dim" style="align-self:center;min-width:42px">材料</span>'
      + matSel + slotTabs + '</div>'
    + '<div class="row" style="margin-bottom:6px"><input class="inp grow" id="augpre-find" value="' + esc(augPickFind) + '" placeholder="搜名称 / 套装 / 属性 / 安装体感"></div>'
    + (list.length ? list.map(function(p){ return augPresetCard(p, !!s.testMode); }).join('') : emptyMsg);
}

function augPickerOpen(slotKey, anchorEl){
  var key = String(slotKey || 'all');
  if(key !== 'all' && ['head','eye','torso','arms','legs','circ'].indexOf(key) < 0) key = 'all';
  augPickSlot = key;
  augPickFind = '';
  var name = '全部槽位';
  if(key !== 'all'){
    try{
      var sl = ZB.augment.slots() || [];
      sl.forEach(function(d){ if(d.key === key) name = d.name; });
    }catch(e){ swallow('user', '用户操作', e); }
  }
  if($('sh-name')) $('sh-name').textContent = name + ' · 世界书义体';
  if($('sh-form')) $('sh-form').textContent = String(augPresetList(key).length) + ' 件';
  if($('sh-body')) $('sh-body').innerHTML = augPickerBody(key);
  if($('sh-act')) $('sh-act').innerHTML = '<button class="btn" id="augpre-close">收起</button>';
  placeSheet(anchorEl || null);
  if($('augpre-close')) $('augpre-close').addEventListener('click', closeSheet);
  if(!augPickBound && $('sh-body')){
    augPickBound = true;
    $('sh-body').addEventListener('click', augPickerClick);
    $('sh-body').addEventListener('change', function(ev){
      if(ev.target && ev.target.id === 'augpre-slot'){
        augPickSlot = ev.target.value || 'all';
        if($('sh-form')) $('sh-form').textContent = String(augPresetList(augPickSlot).length) + ' 件';
        $('sh-body').innerHTML = augPickerBody(augPickSlot);
      }
    });
    $('sh-body').addEventListener('input', function(ev){
      if(ev.target && ev.target.id === 'augpre-find'){
        augPickFind = ev.target.value || '';
        var keepSel = $('augpre-mat') ? $('augpre-mat').value : '';
        $('sh-body').innerHTML = augPickerBody(augPickSlot);
        if(keepSel && $('augpre-mat')) $('augpre-mat').value = keepSel;
        var inp = $('augpre-find');
        if(inp){ try{ inp.focus(); inp.setSelectionRange(augPickFind.length, augPickFind.length); }catch(e){ swallow('cap', '聚焦搜索框', e); } }
      }
    });
  }
}

function augPickerClick(e){
  if(e.target && e.target.id === 'augpre-open-cwb'){
    closeSheet();
    var p = $('cwb-panel'), b = $('btn-cwb-toggle');
    if(p){ p.style.display = 'block'; if(b) b.setAttribute('aria-expanded', 'true'); }
    cwbDbRefresh(false);
    return;
  }
  var t = e.target.closest ? e.target.closest('button[data-augpre]') : null;
  if(!t) return;
  var testMode = !!augSafe().testMode;
  var mat = $('augpre-mat') ? $('augpre-mat').value : '';
  if(!testMode && !mat){ toast('先选一样材料', 'err'); return; }
  var r;
  var useRate = (typeof cpArmed === 'object') ? cpArmed.augment : 0;
  try{ r = ZB.augment.installPreset(t.getAttribute('data-augpre'), mat, useRate); }
  catch(err){ r = { ok:false, msg:String(err && err.message ? err.message : err) }; }
  if(!r || !r.ok){ toast((r && r.msg) || '装不上', 'err'); return; }
  if(useRate && !r.testMode && typeof cpArmed === 'object'){ cpArmed.augment = 0; if(typeof syncCouponBadge === 'function') syncCouponBadge(); }
  refreshCash(); renderAug(); renderBrief();
  if($('sh-body')) $('sh-body').innerHTML = augPickerBody(augPickSlot);
  toast(r.testMode
    ? ('【测试模式】免费装上了「' + ((r.item && r.item.name) || '该义体') + '」')
    : ('装上了「' + ((r.item && r.item.name) || '该义体') + '」，花 ' + fmt(r.price || 0) + ' CR 与 ' + (r.mat || '') + ' ' + fmtQty(r.n || 0)), 'ok');
}

function augSyncBook(manual){
  try{
    if(!manual){ ZB.augment.syncSoon({}); return; }
    var p = ZB.augment.sync({ force: true });
    if(p && typeof p.then === 'function'){
      p.then(function(r){
        if(r && r.ok) toast('世界书已同步：开 ' + String(r.on || 0) + ' 条义体', 'ok');
        else toast('同步没成：' + ((r && r.msg) || '未知错误'), 'bad');
      })['catch'](function(e){ toast('同步失败：' + (e && e.message ? e.message : e), 'bad'); });
    }
  }catch(e){ swallow('noisy', '同步义体世界书开关', e); }
}

function renderAug(){
  if(!HOST_OK) return;
  var s = augSafe();
  augFillMats(s.mats);
  renderAugFace();
  augModApply(state.augMod);

  if($('aug-worn')) $('aug-worn').textContent = String(s.worn || 0) + '/' + String(s.capMax || 12);
  if($('aug-bonus')) $('aug-bonus').textContent = fmt(s.bonus || 0);
  if($('aug-tier')) $('aug-tier').textContent = s.maxTierName || '普通';
  if($('aug-wb-cnt')) $('aug-wb-cnt').textContent = String((s.db && s.db.total) || 0);
  if($('aug-pool')) $('aug-pool').textContent = String((s.pool || []).length);
  if($('aug-money')){
    var augRate = (typeof cpArmed === 'object') ? cpArmed.augment : 0;
    $('aug-money').innerHTML = (augRate && typeof couponMiniPillHtml === 'function' ? couponMiniPillHtml(augRate) : '') + fmt(s.money || 0);
    var augClr = $('aug-money').querySelector('[data-cp-clear]');
    if(augClr) augClr.addEventListener('click', function(){ cpArmed.augment = 0; renderAug(); });
  }
  if($('aug-cp-slot') && typeof renderCouponStrip === 'function'){
    renderCouponStrip($('aug-cp-slot'), {
      armed: (typeof cpArmed === 'object') ? cpArmed.augment : 0,
      targetEl: $('aug-money'),
      onPick: function(rate){
        if(typeof cpArmed === 'object') cpArmed.augment = rate;
        renderAug();
      }
    });
  }
  if($('aug-fig-bonus')) $('aug-fig-bonus').innerHTML = esc(fmt(s.bonus || 0)) + '<i>+</i>';
  if($('aug-fig-tier')) $('aug-fig-tier').textContent = s.testMode ? '测试模式 · 全档开放' : ('可做 · ' + (s.maxTierName || '普通'));
  if($('aug-wb-auto')) $('aug-wb-auto').checked = s.wbAuto !== false;
  syncGaiaTestUi(!!s.testMode);
  if($('aug-db')){
    var db = s.db || {};
    noteSet('aug-db', db.loaded
      ? ('世界书义体：<strong>' + String(db.total || 0) + '</strong> 件'
        + ((db.sets || 0) ? (' · 套装 <strong>' + String(db.sets) + '</strong> 套') : '')
        + '，来源：' + esc((db.books || []).join('、') || '全局世界书'))
      : '尚未读取世界书义体条目：请在上方「个人定制共用世界书」勾选并载入全局世界书');
  }

  // 六组槽位：左三右三围着中间的人形
  var L = $('aug-col-l'), R = $('aug-col-r');
  var slots = s.slots || [];
  if(L) L.innerHTML = slots.slice(0, 3).map(augGroupHtml).join('');
  if(R) R.innerHTML = slots.slice(3, 6).map(augGroupHtml).join('');
  var fig = document.querySelector('.augfig');
  if(fig){
    var onMap = {};
    slots.forEach(function(g){ if(g && g.key) onMap[g.key] = !!(g.items && g.items.length); });
    Array.prototype.forEach.call(fig.querySelectorAll('.aug-zone[data-augslot]'), function(z){
      z.classList.toggle('on', !!onMap[z.getAttribute('data-augslot')]);
    });
  }

  // 九项属性：没加成的项压暗，别让一片 0 抢眼
  var box = $('aug-stats');
  if(box){
    var order = s.statsOrder || [];
    box.innerHTML = order.map(function(k){
      var v = (s.stats && s.stats[k]) || 0;
      return '<div' + (v > 0 ? '' : ' class="zero"') + '><span>' + esc(k) + '</span><b>+' + fmt(v) + '</b></div>';
    }).join('');
  }

  // 义体套装（世界书识别）
  var setsBox = $('aug-sets-list');
  var sets = s.sets || [];
  if($('aug-sets-cnt')) $('aug-sets-cnt').textContent = String(sets.length) + ' 套';
  if(setsBox){
    if(!sets.length){
      setsBox.innerHTML = '<div class="note">'
        + ((s.db && s.db.loaded)
          ? '已载入的世界书中暂无义体套装（请在条目「属性」下方写明 <code>套装：套装名称</code> 后重读）。'
          : '载入个人定制世界书后，会自动聚合含「套装：套装名称」字段的义体套装。')
        + '</div>';
    }else{
      var selMatName = $('aug-mat') ? $('aug-mat').value : '';
      var selMatQty = 0;
      (s.mats || []).forEach(function(m){ if(m.name === selMatName) selMatQty = Number(m.n) || 0; });
      setsBox.innerHTML = '<div class="aug-sets-grid">' + sets.map(function(st){
        var why = st.why || '';
        var canBtn = !!st.canInstall;
        if(canBtn && !s.testMode && st.totalMat > 0){
          if(!selMatName){ canBtn = false; why = '先在上方选择装配材料'; }
          else if(selMatQty < st.totalMat){ canBtn = false; why = '当前材料「' + selMatName + '」不足（需 ×' + fmtQty(st.totalMat) + '，可切换上方材料）'; }
        }
        var btn = st.all
          ? '<button type="button" class="btn" disabled>已全套植入</button>'
          : (canBtn
            ? '<button type="button" class="btn pri" data-augset="' + esc(st.key) + '">'
              + (s.testMode ? ('免费植入套装（' + String(st.remain) + ' 件）') : ('一键植入套装（' + String(st.remain) + ' 件）')) + '</button>'
            : '<button type="button" class="btn" disabled title="' + esc(why) + '">一键植入套装</button>');
        var rmBtn = (st.owned > 0)
          ? '<button type="button" class="btn augset-rm" data-augsetrm="' + esc(st.key) + '" title="拆下该套装已装配的 ' + String(st.owned) + ' 件义体（材料报废，不退钱）">一键拆卸（' + String(st.owned) + ' 件）</button>'
          : '<button type="button" class="btn augset-rm" disabled title="当前未装配该套装义体">一键拆卸</button>';
        var pieces = (st.items || []).map(function(it){
          return '<span class="augset-p' + (it.owned ? ' owned' : '') + '" title="' + esc(it.statsText || '') + '">'
            + esc(it.slotName) + '·' + esc(it.name) + (it.owned ? ' ✓' : '') + '</span>';
        }).join('');
        var costText = st.all
          ? '套装成员已全部装配'
          : (s.testMode
            ? ('测试模式 · 免费免材料' + (why ? (' · ' + esc(why)) : ''))
            : (canBtn
              ? ('总耗 ' + fmt(st.totalPrice) + ' CR · 材料 ×' + fmtQty(st.totalMat))
              : esc(why || ('总耗 ' + fmt(st.rawPrice) + ' CR · 材料 ×' + fmtQty(st.rawMat)))));
        return '<div class="augset-c' + (st.all ? ' on' : '') + '">'
          + '<div class="c-top"><span class="c-name">' + esc(st.name) + '</span>'
          + '<span class="chip ' + (st.all ? 'acc' : 'sec') + '">' + String(st.owned) + '/' + String(st.count) + ' 件</span></div>'
          + (st.statsText ? '<div class="c-meta">套装总属性：' + esc(st.statsText) + '</div>' : '')
          + '<div class="augset-items">' + pieces + '</div>'
          + '<div class="augset-ft"><span class="dim">' + costText + '</span><div class="augset-acts">' + btn + rmBtn + '</div></div>'
          + '</div>';
      }).join('') + '</div>';
    }
  }

  // 候选改装
  var pl = $('aug-pool-list');
  if(pl){
    var pool = s.pool || [];
    if(!pool.length){
      pl.innerHTML = '<div class="note">暂无候选改装方案；可执行「扫描可用改装」由副模型检索生成，或点击上方「从世界书选装」装载世界书条目。</div>';
    }else{
      pl.innerHTML = pool.map(function(it){
        var why = '';
        if(!s.testMode && !it.tierOpen) why = gaiaGateWhy(it.needStage) || '星球还没改造到这一档';
        else if(!it.slotFree) why = it.slotName + '槽位已满';
        var btn = why
          ? '<button class="btn" disabled title="' + esc(why) + '">装配（' + esc(why) + '）</button>'
          : '<button class="btn pri" data-augin="' + esc(it.id) + '">' + (s.testMode ? '免费装配' : '装配') + '</button>';
        var openLook = !!(it.tierOpen || s.testMode);
        return '<div class="augpool-c">'
          + '<div class="c-top"><span class="c-name">' + esc(it.name) + '</span>'
          + '<span class="chip ' + (openLook ? 'acc' : 'sec') + '">' + esc(it.tierName) + '</span>'
          + '<span class="chip sec">' + esc(it.slotName) + '</span></div>'
          + '<div class="c-meta">' + esc(it.statsText || '') + '</div>'
          + '<div class="c-meta">' + (s.testMode ? '测试模式 · 0 CR · 免材料' : ('要 ' + fmt(it.price) + ' CR · 材料 ×' + fmtQty(it.needMat)))
          + ' · 槽位 ' + (it.slotFree ? '有空' : '已满') + '</div>'
          + (it.desc ? '<div class="c-desc">' + esc(it.desc) + '</div>' : '')
          + '<div class="augpool-b">' + btn
          + '<button class="btn" data-augdrop="' + esc(it.id) + '">放弃</button></div></div>';
      }).join('');
    }
  }

  // 说明：当前解锁进度与库存状态
  var tip = $('augtip');
  if(tip){
    var bits = [];
    if(s.testMode) bits.push('当前已开启「测试模式」：无需任何条件与花费，可随意在插槽内安装义体。');
    var next = null;
    (s.tiers || []).forEach(function(t){ if(!t.open && !next) next = t; });
    if(next) bits.push('「' + next.name + '」品级尚未解锁。');
    else bits.push('全部四档改装品级已解锁。');
    if(!(s.mats || []).length) bits.push('集团仓库暂无可用制造材料。');
    if(!s.worn) bits.push('当前尚未装配任何义体组件。');
    noteSet('augtip', bits.map(function(b){ return '<div>' + esc(b) + '</div>'; }).join(''));
  }

  // 日志
  var lg = $('aug-log');
  if(lg){
    var log = s.log || [];
    lg.innerHTML = log.length
      ? log.map(function(x){
          return '<div class="card" style="padding:6px 9px;margin-top:5px"><div class="c-meta">'
            + '<span class="chip sec">' + esc(fmtTime(x.at)) + '</span> ' + esc(x.msg) + '</div></div>';
        }).join('')
      : '<div class="note">暂无义体改装记录。</div>';
  }
}

/* 扫描：一次请求，成功后把新候选并进池子 */
var augBusy = false;
function augScanRun(){
  if(augBusy) return;
  var btn = $('btn-aug-scan');
  augBusy = true;
  if(btn){ btn.disabled = true; btn.textContent = '扫描中'; }
  Promise.resolve().then(function(){
    return ZB.augment.scan({});
  }).then(function(r){
    augBusy = false;
    if(btn){ btn.disabled = false; btn.textContent = '扫描可用改装'; }
    if(!r || !r.ok){ toast((r && r.msg) || '扫不出来', 'err'); return; }
    renderAug(); renderBrief();
    toast('挖出 ' + r.added + ' 件可做的改装', 'ok');
  }).catch(function(e){
    augBusy = false;
    if(btn){ btn.disabled = false; btn.textContent = '扫描可用改装'; }
    toast('扫描失败：' + (e && e.message ? e.message : e), 'err');
  });
}

function augModApply(which){
  var keys = ['cyber','m2','m3','pillar','m4','m5','play'];
  if(keys.indexOf(which) < 0) which = 'cyber';
  var bars = document.querySelectorAll('#aug-mod button');
  for(var i=0;i<bars.length;i++){
    if(bars[i].getAttribute('data-augmod') === which) bars[i].classList.add('on');
    else bars[i].classList.remove('on');
  }
  keys.forEach(function(k){
    var el = $('aug-mod-' + k);
    if(el) el.style.display = (k === which) ? '' : 'none';
  });
}

/* 个人定制内部的六个子模块：共用上方世界书读取口（义体 / 性奴淫纹 / 名器自动拉库） */
function augModSet(which){
  var keys = ['cyber','m2','m3','pillar','m4','m5','play'];
  if(keys.indexOf(which) < 0) which = 'cyber';
  state.augMod = which;
  uiSave();
  augModApply(which);
  if(which === 'cyber'){
    if(!cwbSafe().loaded) cwbEnsure(false);
  }
  if(which === 'm3'){ try{ renderUnits(); }catch(e){ swallow('noisy', '刷新界面', e); } }
  if(which === 'pillar'){ try{ renderPillar(); }catch(e){ swallow('noisy', '刷新界面', e); } pilEnsure(false); }
  if(which === 'm4'){ try{ renderCrest(); }catch(e){ swallow('noisy', '刷新界面', e); } crEnsure(false); }
  if(which === 'm5'){ try{ renderMingqi(); }catch(e){ swallow('noisy', '刷新界面', e); } mqEnsure(false); }
  if(which === 'play'){ try{ renderPlay(); }catch(e){ swallow('noisy', '刷新界面', e); } playEnsure(false); }
}

/* ---------- 玩法（个人定制共用世界书驱动，按主类自动分模块，多选蓝灯开关） ---------- */
var playFindMap = {};

function playSafe(){
  try{ var s = ZB.play && ZB.play.state ? ZB.play.state() : null; if(s) return s; }catch(e){ swallow('noisy', '读取玩法状态', e); }
  return { loaded:false, books:[], total:0, catCount:0, pickedCount:0, wbAuto:true, cats:[] };
}

function playFilterCard(card, q){
  if(!card) return;
  var kw = String(q || '').trim().toLowerCase();
  var chips = card.querySelectorAll('.play-chip');
  var shown = 0;
  for(var i = 0; i < chips.length; i++){
    var nm = String(chips[i].getAttribute('data-playname') || '').toLowerCase();
    var ok = !kw || nm.indexOf(kw) >= 0;
    chips[i].style.display = ok ? '' : 'none';
    if(ok) shown += 1;
  }
  var nmEl = card.querySelector('.play-nomatch');
  if(nmEl) nmEl.style.display = shown ? 'none' : '';
}

function renderPlay(){
  var box = $('play-groups'), stat = $('play-stat'), clr = $('btn-play-clear');
  if(!box) return;
  var s = playSafe();
  if(stat) stat.textContent = String(s.pickedCount || 0) + ' / ' + String(s.total || 0);
  if(clr) clr.disabled = !(s.pickedCount > 0);
  if(!s.loaded){
    box.innerHTML = '<div class="play-empty">未载入世界书</div>';
    return;
  }
  if(!s.cats || !s.cats.length){
    box.innerHTML = '<div class="play-empty">未找到含「玩法名称」与「主类」的条目</div>';
    return;
  }
  var scrolls = {};
  var prevCards = box.querySelectorAll('.play-card[data-playcat]');
  for(var pi = 0; pi < prevCards.length; pi++){
    var pCat = prevCards[pi].getAttribute('data-playcat') || '';
    var pList = prevCards[pi].querySelector('.play-items');
    if(pCat && pList) scrolls[pCat] = pList.scrollTop;
  }
  box.innerHTML = s.cats.map(function(c){
    var q = String(playFindMap[c.key] || '');
    var kw = q.trim().toLowerCase();
    var shown = 0;
    var chips = (c.items || []).map(function(it){
      var hit = !kw || String(it.name || '').toLowerCase().indexOf(kw) >= 0;
      if(hit) shown += 1;
      return '<button type="button" class="play-chip' + (it.on ? ' on' : '') + (it.rand ? ' rand' : '') + '"'
        + ' data-playid="' + esc(it.id) + '" data-playname="' + esc(it.name) + '"'
        + (it.img ? ' data-playimg="' + esc(it.img) + '"' : '')
        + ' aria-pressed="' + (it.on ? 'true' : 'false') + '"'
        + (hit ? '' : ' style="display:none"') + '>'
        + '<span>' + esc(it.name) + '</span></button>';
    }).join('');
    return '<div class="play-card" data-playcat="' + esc(c.key) + '">'
      + '<div class="play-card-hd">'
      +   '<b>' + esc(c.key) + '</b>'
      +   '<button type="button" class="play-rand' + (c.randOn ? ' on' : '') + '" data-playrand="' + esc(c.key) + '" role="switch" aria-checked="' + (c.randOn ? 'true' : 'false') + '" title="每回合随机开关 1 项该主类玩法">'
      +     '<span class="play-rand-trk"><span class="play-rand-dot"></span></span>'
      +     '<span class="play-rand-lbl">随机</span>'
      +   '</button>'
      +   '<span class="play-cnt' + (c.onCount ? ' has' : '') + '">' + String(c.onCount || 0) + '/' + String(c.count || 0) + '</span>'
      +   (c.onCount ? '<button type="button" class="play-clr" data-playclr="' + esc(c.key) + '">清空</button>' : '')
      + '</div>'
      + '<input type="search" class="inp play-find" data-playfind="' + esc(c.key) + '"'
      +   ' value="' + esc(q) + '" placeholder="搜索…" autocomplete="off" aria-label="搜索' + esc(c.key) + '">'
      + '<div class="play-items">' + chips
      +   '<div class="play-nomatch"' + (shown ? ' style="display:none"' : '') + '>无匹配项</div>'
      + '</div>'
      + '</div>';
  }).join('');
  var nextCards = box.querySelectorAll('.play-card[data-playcat]');
  for(var ni = 0; ni < nextCards.length; ni++){
    var nCat = nextCards[ni].getAttribute('data-playcat') || '';
    var nList = nextCards[ni].querySelector('.play-items');
    if(nCat && nList && scrolls[nCat]) nList.scrollTop = scrolls[nCat];
  }
}

async function playEnsure(manual){
  if(!ZB || !ZB.play || !ZB.play.ensure) return;
  var r = null;
  try{ r = await ZB.play.ensure({ force: !!manual }); }
  catch(e){ r = { ok:false, msg:String(e && e.message ? e.message : e) }; }
  cwbRefreshViews();
  if(!r || !r.ok){
    if(manual) toast((r && r.msg) || '读取失败', 'err');
    return;
  }
  if(manual) toast('已载入 ' + String((r.db && r.db.catCount) || 0) + ' 类 · ' + String((r.db && r.db.total) || 0) + ' 项', 'ok');
}

var playPopCur = '';
var playPopPt = { x: 0, y: 0 };

function playPopEnsure(){
  var el = $('play-pop');
  if(el) return el;
  el = document.createElement('div');
  el.id = 'play-pop';
  el.setAttribute('aria-hidden', 'true');
  el.innerHTML = '<div class="play-pop-hd"></div>'
    + '<div class="play-pop-box loading"><img alt="" referrerpolicy="no-referrer"><span class="play-pop-msg">加载中…</span></div>';
  var img = el.querySelector('img');
  var boxEl = el.querySelector('.play-pop-box');
  var msgEl = el.querySelector('.play-pop-msg');
  img.addEventListener('load', function(){
    if(boxEl) boxEl.className = 'play-pop-box ok';
    playPopPlace(playPopPt.x, playPopPt.y);
  });
  img.addEventListener('error', function(){
    if(boxEl) boxEl.className = 'play-pop-box err';
    if(msgEl) msgEl.textContent = '图例加载失败';
    playPopPlace(playPopPt.x, playPopPt.y);
  });
  document.body.appendChild(el);
  return el;
}

function playPopPlace(cx, cy){
  var el = $('play-pop');
  if(!el || !el.classList.contains('on')) return;
  playPopPt.x = cx; playPopPt.y = cy;
  var pad = 12, gap = 14;
  var vw = window.innerWidth || 1024, vh = window.innerHeight || 768;
  var w = el.offsetWidth || 220, h = el.offsetHeight || 160;
  var left = cx + gap;
  if(left + w + pad > vw) left = Math.max(pad, cx - w - gap);
  var top = cy + gap;
  if(top + h + pad > vh) top = Math.max(pad, cy - h - gap);
  if(top + h + pad > vh) top = Math.max(pad, vh - h - pad);
  el.style.left = Math.round(left) + 'px';
  el.style.top = Math.round(top) + 'px';
}

function playPopShow(btn, ev){
  var url = btn ? (btn.getAttribute('data-playimg') || '') : '';
  if(!url){ playPopHide(); return; }
  var el = playPopEnsure();
  var hd = el.querySelector('.play-pop-hd');
  var boxEl = el.querySelector('.play-pop-box');
  var img = el.querySelector('img');
  var msgEl = el.querySelector('.play-pop-msg');
  if(hd) hd.textContent = btn.getAttribute('data-playname') || '';
  if(playPopCur !== url){
    playPopCur = url;
    if(boxEl) boxEl.className = 'play-pop-box loading';
    if(msgEl) msgEl.textContent = '加载中…';
    if(img){
      img.src = url;
      if(img.complete && img.naturalWidth > 0 && boxEl) boxEl.className = 'play-pop-box ok';
    }
  }
  el.classList.add('on');
  var r = btn.getBoundingClientRect ? btn.getBoundingClientRect() : null;
  var cx = (ev && typeof ev.clientX === 'number') ? ev.clientX : (r ? r.right : 0);
  var cy = (ev && typeof ev.clientY === 'number') ? ev.clientY : (r ? r.top : 0);
  playPopPlace(cx, cy);
}

function playPopHide(){
  var el = $('play-pop');
  if(el) el.classList.remove('on');
}

function bindPlay(){
  var box = $('play-groups');
  if(box){
    box.addEventListener('mouseover', function(ev){
      var btn = ev.target && ev.target.closest ? ev.target.closest('.play-chip[data-playimg]') : null;
      if(btn) playPopShow(btn, ev);
      else playPopHide();
    });
    box.addEventListener('mousemove', function(ev){
      var el = $('play-pop');
      if(el && el.classList.contains('on')) playPopPlace(ev.clientX, ev.clientY);
    });
    box.addEventListener('mouseleave', playPopHide);
    box.addEventListener('scroll', playPopHide, true);
    box.addEventListener('input', function(ev){
      var inp = ev.target && ev.target.closest ? ev.target.closest('[data-playfind]') : null;
      if(!inp) return;
      var cat = inp.getAttribute('data-playfind') || '';
      var val = inp.value || '';
      if(cat) playFindMap[cat] = val;
      playFilterCard(inp.closest('.play-card'), val);
    });
    box.addEventListener('click', function(ev){
      var rnd = ev.target && ev.target.closest ? ev.target.closest('[data-playrand]') : null;
      if(rnd){
        var rCat = rnd.getAttribute('data-playrand') || '';
        if(rCat && ZB.play && ZB.play.randToggle){
          var rr = ZB.play.randToggle(rCat);
          if(rr && rr.ok === false){ toast(rr.msg || '操作失败', 'err'); return; }
          renderPlay();
        }
        return;
      }
      var clr = ev.target && ev.target.closest ? ev.target.closest('[data-playclr]') : null;
      if(clr){
        var cat = clr.getAttribute('data-playclr') || '';
        if(cat && ZB.play && ZB.play.clear){
          ZB.play.clear(cat);
          renderPlay();
        }
        return;
      }
      var btn = ev.target && ev.target.closest ? ev.target.closest('[data-playid]') : null;
      if(!btn) return;
      var id = btn.getAttribute('data-playid') || '';
      if(!id || !ZB.play || !ZB.play.toggle) return;
      var r = ZB.play.toggle(id);
      if(r && r.ok === false){ toast(r.msg || '操作失败', 'err'); return; }
      renderPlay();
    });
  }
  if($('btn-play-clear')){
    $('btn-play-clear').addEventListener('click', function(){
      if(!ZB.play || !ZB.play.clear) return;
      ZB.play.clear('');
      renderPlay();
    });
  }
  if($('btn-play-reload')){
    $('btn-play-reload').addEventListener('click', function(){ playEnsure(true); });
  }
}

/* 右上角固定的人设图：名字与头像都从酒馆的 persona 读 */
function renderAugFace(){
  var box = $('aug-face-box'), img = $('aug-face-img'), nm = $('aug-face-name'), why = $('aug-face-why');
  if(!box || !img) return;
  var p = { name:'', avatar:'', why:'' };
  try{ p = ZB.augment.persona() || p; }catch(e){ p = { name:'', avatar:'', why:'' }; }
  if(p.avatar){
    if(img.getAttribute('data-src') !== p.avatar){
      img.setAttribute('data-src', p.avatar);
      img.src = p.avatar;
    }
    box.className = 'fbox has';
  }else{
    box.className = 'fbox miss';
    img.removeAttribute('data-src');
    img.removeAttribute('src');
  }
  if(nm) nm.textContent = p.name || '未选中 persona';
  if(why) why.textContent = p.why || '';
}
function bindAug(){
  if($('ga-sub')){
    $('ga-sub').addEventListener('click', function(e){
      var t = e.target.closest ? e.target.closest('button[data-gsub]') : null;
      if(!t) return;
      gaiaSubSet(t.getAttribute('data-gsub'));
    });
  }

  if($('aug-mod')){
    $('aug-mod').addEventListener('click', function(e){
      var t = e.target.closest ? e.target.closest('button[data-augmod]') : null;
      if(!t) return;
      augModSet(t.getAttribute('data-augmod'));
    });
  }

  if($('btn-aug-scan')) $('btn-aug-scan').addEventListener('click', augScanRun);
  if($('btn-aug-catalog')) $('btn-aug-catalog').addEventListener('click', function(){ augPickerOpen('all', this); });
  if($('btn-aug-wb-sync')) $('btn-aug-wb-sync').addEventListener('click', function(){ augSyncBook(true); });
  if($('aug-wb-auto')){
    $('aug-wb-auto').addEventListener('change', function(){
      var on = !!$('aug-wb-auto').checked;
      try{ ZB.augment.auto(on); }catch(e){ swallow('user', '用户操作', e); }
      if(on) augSyncBook();
      else toast('已关掉：装配不再自动写世界书，点「立即同步」才写', 'ok');
    });
  }

  /* 共用世界书读取口交互（个人定制顶栏 + 结算校验两处共用） */
  if($('btn-cwb-toggle')){
    $('btn-cwb-toggle').addEventListener('click', function(){
      var p = $('cwb-panel');
      if(!p) return;
      var open = p.style.display !== 'none';
      p.style.display = open ? 'none' : 'block';
      this.setAttribute('aria-expanded', open ? 'false' : 'true');
      if(!open) cwbDbRefresh(false);
    });
  }
  if($('btn-cwb-reload')) $('btn-cwb-reload').addEventListener('click', function(){ cwbEnsure(true); });
  bindPlay();
  if($('btn-cwb-pull')) $('btn-cwb-pull').addEventListener('click', function(){ cwbDbRefresh(true); });
  if($('btn-cwb-load')) $('btn-cwb-load').addEventListener('click', function(){ cwbLoadPicked(this); });
  if($('cwb-pick')){
    $('cwb-pick').addEventListener('click', function(ev){
      var b = ev.target && ev.target.closest ? ev.target.closest('[data-cwb]') : null;
      if(!b) return;
      var name = b.getAttribute('data-cwb') || '';
      if(!name) return;
      var at = CWB_PICK.indexOf(name);
      if(at >= 0) CWB_PICK.splice(at, 1); else CWB_PICK.push(name);
      cwbDbRefresh(false);
    });
  }

  if($('btn-aug-reset')){
    $('btn-aug-reset').addEventListener('click', async function(){
      if(!await dlgConfirm('拆掉全部义体并清空候选？不退钱也不退材料。')) return;
      try{ ZB.augment.reset(); }catch(e){ swallow('user', '用户操作', e); }
      renderAug(); renderBrief();
      toast('改装已清空', 'ok');
    });
  }
  if($('aug-mat')){
    $('aug-mat').addEventListener('change', function(){ renderAug(); });
  }
  if($('aug-sets-list')){
    $('aug-sets-list').addEventListener('click', function(e){
      var rmBtn = e.target.closest ? e.target.closest('button[data-augsetrm]') : null;
      if(rmBtn){
        var rmKey = rmBtn.getAttribute('data-augsetrm');
        var rr;
        try{ rr = ZB.augment.removeSet(rmKey); }
        catch(err){ rr = { ok:false, msg:String(err && err.message ? err.message : err) }; }
        if(!rr || !rr.ok){ toast((rr && rr.msg) || '套装拆不下', 'err'); return; }
        refreshCash(); renderAug(); renderBrief();
        toast('已一键拆卸套装「' + (rr.setName || rmKey) + '」（' + String(rr.count || 0) + ' 件）', 'ok');
        return;
      }
      var t = e.target.closest ? e.target.closest('button[data-augset]') : null;
      if(!t) return;
      var setKey = t.getAttribute('data-augset');
      var testMode = !!augSafe().testMode;
      var mat = $('aug-mat') ? $('aug-mat').value : '';
      if(!testMode && !mat){ toast('先选一样材料', 'err'); return; }
      var r;
      var useRate = (typeof cpArmed === 'object') ? cpArmed.augment : 0;
      try{ r = ZB.augment.installSet(setKey, mat, useRate); }
      catch(err){ r = { ok:false, msg:String(err && err.message ? err.message : err) }; }
      if(!r || !r.ok){ toast((r && r.msg) || '套装装不上', 'err'); return; }
      if(useRate && !r.testMode && typeof cpArmed === 'object'){ cpArmed.augment = 0; if(typeof syncCouponBadge === 'function') syncCouponBadge(); }
      refreshCash(); renderAug(); renderBrief();
      toast(r.testMode
        ? ('【测试模式】免费植入套装「' + (r.setName || setKey) + '」（' + String(r.count || 0) + ' 件）')
        : ('已一键植入套装「' + (r.setName || setKey) + '」（' + String(r.count || 0) + ' 件），花 ' + fmt(r.price || 0) + ' CR 与 ' + (r.mat || '') + ' ' + fmtQty(r.n || 0)), 'ok');
    });
  }

  // 槽位上的「拆下」，用事件委托，省得每画一次绑一次
  var map = document.querySelector('.augmap');
  if(map){
    map.addEventListener('click', function(e){
      var sl = e.target.closest ? e.target.closest('[data-augslot]') : null;
      if(sl){ augPickerOpen(sl.getAttribute('data-augslot'), sl); return; }
      var t = e.target.closest ? e.target.closest('button') : null;
      if(!t) return;
      var rm = t.getAttribute('data-augrm');
      if(rm){
        var r;
        try{ r = ZB.augment.remove(rm); }catch(err){ r = { ok:false, msg:String(err && err.message || err) }; }
        if(!r || !r.ok){ toast((r && r.msg) || '拆不下', 'err'); return; }
        renderAug(); renderBrief();
        toast('已拆下', 'ok');
      }
    });
  }

  // 空槽位是 div，给个键盘通道，别让只能用鼠标的人干瞪眼
  if(map){
    map.addEventListener('keydown', function(e){
      if(e.key !== 'Enter' && e.key !== ' ') return;
      var sl = e.target.closest ? e.target.closest('[data-augslot]') : null;
      if(!sl) return;
      e.preventDefault();
      augPickerOpen(sl.getAttribute('data-augslot'), sl);
    });
  }

  // 候选卡片：装配 / 放弃
  if($('aug-pool-list')){
    $('aug-pool-list').addEventListener('click', function(e){
      var t = e.target.closest ? e.target.closest('button') : null;
      if(!t) return;
      var ins = t.getAttribute('data-augin');
      var drop = t.getAttribute('data-augdrop');
      if(drop){
        try{ ZB.augment.drop(drop); }catch(err){ swallow('user', '用户操作', err); }
        renderAug();
        return;
      }
      if(ins){
        var testMode = !!augSafe().testMode;
        var mat = $('aug-mat') ? $('aug-mat').value : '';
        if(!testMode && !mat){ toast('先选一样材料', 'err'); return; }
        var r;
        var useRate = (typeof cpArmed === 'object') ? cpArmed.augment : 0;
        try{ r = ZB.augment.install(ins, mat, useRate); }catch(err){ r = { ok:false, msg:String(err && err.message || err) }; }
        if(!r || !r.ok){ toast((r && r.msg) || '装不上', 'err'); return; }
        if(useRate && !r.testMode && typeof cpArmed === 'object'){ cpArmed.augment = 0; if(typeof syncCouponBadge === 'function') syncCouponBadge(); }
        refreshCash(); renderAug(); renderBrief();
        toast(r.testMode
          ? ('【测试模式】免费装上了「' + ((r.item && r.item.name) || '这件改装') + '」')
          : ('装上了「' + ((r.item && r.item.name) || '这件改装') + '」，花 ' + fmt(r.price || 0) + ' CR 与 ' + (r.mat || '') + ' ' + fmtQty(r.n || 0)), 'ok');
      }
    });
  }
}
/* ========================================================
   9. 宿主推送刷新
   ======================================================== */
if(typeof eventOn === 'function'){
  try{
    eventOn('zb:focus', function(){
      if(state.pane==='p-roster') renderRoster();
      refreshCash();
      try{ syncCartBadge(); if(state.pane==='p-cart') renderCart(); renderBrief(); }catch(e){ swallow('noisy', '刷新界面', e); }
      try{ if(state.pane==='p-battle') renderBattle(); }catch(e){ swallow('noisy', '刷新界面', e); }
      try{ syncGaiaBadge(); if(state.pane==='p-gaia'){ if(state.gaiaSub==='aug'){ renderAug(); renderGun(); renderUnits(); renderPillar(); renderCrest(); renderMingqi(); renderPlay(); } else renderGaia(); } }catch(e){ swallow('noisy', '刷新界面', e); }
    });
    eventOn('zb:refresh', function(){
      refreshCash();
      if(HOST_OK){ search(); renderRoster(); }
      // 发送消息时引擎会自动结算购物车：徽标、购物车页、摘要预览都要跟着变
      try{ syncCartBadge(); if(state.pane==='p-cart') renderCart(); renderBrief(); }catch(e){ swallow('noisy', '刷新界面', e); }
      try{ if(state.pane==='p-battle') renderBattle(); }catch(e){ swallow('noisy', '刷新界面', e); }
      // 每回合结完账，集团那一页的建筑与仓库都变了；开着就顺手重画
      try{ if(state.pane==='p-group') renderGroup(); else syncGroupBadge(); }catch(e){ swallow('noisy', '刷新界面', e); }
      try{ if(state.pane==='p-gaia'){ if(state.gaiaSub==='aug'){ renderAug(); renderGun(); renderUnits(); renderPillar(); renderCrest(); renderMingqi(); renderPlay(); } else renderGaia(); } else syncGaiaBadge(); }catch(e){ swallow('noisy', '刷新界面', e); }
      try{ if(state.pane==='p-sync'){ renderAiLog(); renderCheckpoints(); } }catch(e){ swallow('noisy', '刷新界面', e); }
    });
  }catch(e){ swallow('noisy', '刷新界面', e); }
}

bindSearch();
bindAi();
bindCheckpoints();
bindAiPrompts();
bindWbPick();
bindClass();
bindBrief();
bindBattle();
bindGaia();
