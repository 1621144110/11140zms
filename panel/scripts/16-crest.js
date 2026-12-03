/* ---------- 性奴淫纹（v3.9.0 起）：最多五个人，各自刻一套纹样；v3.10.0 加卡片排版开关 ---------- */
/* 引擎没起来时的兜底状态。缺字段会让 renderCrest 里的 .map 直接抛，
   所以这里把 state() 会吐的每一种数组都摆好。 */
function crSafe(){
  try{ var s = ZB.crest.state(); if(s) return s; }catch(e){ swallow('user', '用户操作', e); }
  return { on:false, why:'', act:0, actId:'', actName:'', max:5, nameMax:24,
    cat1Name:'淫堕铭刻', cat1Hint:'将身体改造成公用器皿，消解羞耻感与自我人格',
    cat2Name:'归心铭刻', cat2Hint:'仅对单一生效者触发的情感驯化，使宿主在身心层面一步步入心',
    cols:2, colsList:[2, 4],
    count:1, totalMarks:0, people:[], cat1:[], cat2:[], lines:[], uniq:[] };
}
/* 人的那一行本身就是选人按钮：点行的空白处选她，点输入框是改名，点移除是去掉她。
   卡片里的名字不填就写成「第 N 位」——空名字进摘要只会得到一句「的性奴淫纹」。 */
function crPeopleRows(people){
  var h = '';
  (people || []).forEach(function(p, i){
    var nm = p.name || ('第 ' + (i + 1) + ' 位·还没填名字');
    h += '<div class="augpool-c gench-c' + (p.act ? ' on' : '') + '" data-crp="' + esc(p.id) + '" title="点这一行就选她，下面的纹样刻在她身上">';
    h += '<div class="c-top"><span class="c-name">' + esc(nm) + '</span>'
      + gunChip(p.markCount + ' 枚', p.markCount ? 'acc' : 'sec')
      + (p.on ? gunChip('已成稿', 'acc') : '')
      + '</div>';
    h += '<div class="row" style="margin-top:6px">'
      + '<input class="inp grow" type="text" data-crnm="' + esc(p.id) + '" maxlength="24" value="' + esc(p.name)
      + '" placeholder="填她的名字，摘要里会写成「○○的性奴淫纹」">'
      + (people.length > 1 ? '<button class="btn" data-crdel="' + esc(p.id) + '" title="去掉这一位">移除</button>' : '')
      + '</div>';
    if(p.markNames && p.markNames.length) h += '<div class="c-desc">' + esc(p.markNames.join('、')) + '</div>';
    h += '</div>';
  });
  return h;
}
/* 纹样卡：跟枪械附魔同一套视觉，点一张刻上、再点一次抹掉。
   部位、纹样与效果都常驻显示（v3.12.0 起常显，v3.20.0 补上部位）：没刻上也想先读一遍它到底做什么，
   刻上与否只由配色和右上角那枚标记来区分，不再靠「把字藏起来」。 */
/* 套装快选：书里「淫纹套装X·套名」把几种部位捆成一组，点一下整套刻上、再点一下整套抹掉。 */
function crSetChips(sets){
  if(!sets.length) return '<div class="dim" style="font-size:10.5px">当前世界书中未检索到成组套装（需以「淫纹套装X·套名-部位-名字」格式命名）。</div>';
  return sets.map(function(x){
    return '<button type="button" class="btn cr-set' + (x.all ? ' pri' : '') + '" data-crs="' + esc(x.key)
      + '" title="点一下整套刻上；再点一下整套抹掉">' + esc(x.name)
      + ' <span class="dim">' + String(x.on) + '/' + String(x.count) + '</span></button>';
  }).join('');
}
/* 书里的淫纹：进模块时读一次，书目没变就用缓存；「读淫纹条目」是手动重读。 */
async function crEnsure(manual){
  var r = null;
  /* force：书里加了条目也要能读到，经共用读取口同步更新个人定制三项子模块 */
  try{ r = await ZB.crest.ensure({ force: true }); }catch(e){ r = { ok:false, msg:String(e && e.message ? e.message : e) }; }
  cwbRefreshViews();
  if(!r || !r.ok){
    if(manual) toast('读不到淫纹条目：' + ((r && r.msg) || '未知错误'), 'err');
    return;
  }
  if(!manual) return;
  toast('读到淫纹 ' + String((r.db && r.db.total) || 0) + ' 枚 · ' + String((r.db && r.db.sets) || 0) + ' 套', 'ok');
  if(r.tips && r.tips.length) toast(r.tips.join('；'), 'err');
}
/* 写世界书：勾上就开、抹掉就关，跟名器那边一个口径。manual 时立刻写并把开着的条数报出来。 */
function crSyncBook(manual){
  try{
    if(!manual){ ZB.crest.syncSoon({}); return; }
    var p = ZB.crest.sync({ force: true });
    if(p && typeof p.then === 'function'){
      p.then(function(r){
        if(r && r.ok) toast('世界书已同步：开 ' + String(r.on || 0) + ' 条', 'ok');
        else toast('同步没成：' + ((r && r.msg) || '未知错误'), 'bad');
      })['catch'](function(e){ toast('同步失败：' + (e && e.message ? e.message : e), 'bad'); });
    }
  }catch(e){ swallow('noisy', '同步淫纹开关', e); }
}
/* 书里的淫纹效果很长，铺在卡上会把一格撑得很高：这一栏只留部位与纹样，
   效果收进 CR_EFF，鼠标停在卡上时由 crEffShow 用贴边的浮窗铺出来。 */
var CR_EFF = {};
function crCards(list){
  var h = '';
  (list || []).forEach(function(x){
    if (x.src) CR_EFF[x.id] = String(x.effect || '');
    h += '<div class="augpool-c gench-c' + (x.on ? ' on' : '') + (x.src && x.off ? ' off' : '') + '" data-crc="' + esc(x.id)
      + '" data-crc-n="' + esc(x.name) + '"' + (x.src ? ' data-creff="' + esc(x.id) + '"' : '')
      + '>';
    h += '<div class="c-top"><span class="c-name">' + esc(x.name) + '</span>'
      + (x.src ? gunChip('书', 'sec') : '')
      + (x.on ? gunChip('已刻上', 'acc') : '')
      + (x.src && x.off ? '<span class="mq-off">关</span>' : '')
      + '</div>';
    h += '<div class="cr-part"><b>部位</b>' + esc(x.part || '') + '</div>';
    h += '<div class="c-desc cr-txt"><b>纹样</b>' + esc(x.style) + '</div>';
    if (!x.src) h += '<div class="gench-mech cr-txt"><b>效果</b>' + esc(x.effect) + '</div>';
    h += '</div>';
  });
  return h;
}
/* 贴边浮窗：跟着指针走，靠右边/下边就翻到指针另一侧，不会被面板裁掉。 */
function crEffBox(){
  var box = $('cr-eff');
  if (box) return box;
  box = document.createElement('div');
  box.id = 'cr-eff';
  box.innerHTML = '<div class="cr-eff-hd" id="cr-eff-hd"></div><div class="cr-eff-tx" id="cr-eff-tx"></div>';
  document.body.appendChild(box);
  return box;
}
function crEffShow(id, name, x, y){
  var tx = CR_EFF[id];
  if (!tx) return;
  var box = crEffBox();
  $('cr-eff-hd').textContent = name || '';
  $('cr-eff-tx').textContent = tx;
  box.style.display = 'block';
  var w = box.offsetWidth, h = box.offsetHeight;
  var vw = window.innerWidth || 980, vh = window.innerHeight || 620;
  var left = x + 16, top = y + 16;
  if (left + w > vw - 8) left = Math.max(8, x - w - 16);
  if (top + h > vh - 8) top = Math.max(8, y - h - 16);
  box.style.left = left + 'px';
  box.style.top = top + 'px';
}
function crEffHide(){
  var box = $('cr-eff');
  if (box) box.style.display = 'none';
}
function renderCrest(){
  var s = crSafe();
  if($('cr-n-v')) $('cr-n-v').textContent = String(s.count || 0) + '/' + String(s.max || 5);
  if($('cr-who-v')) $('cr-who-v').textContent = s.actName || '—';
  if($('cr-mark-v')) $('cr-mark-v').textContent = String(s.totalMarks || 0);
  if($('cr-uniq-v')) $('cr-uniq-v').textContent = String((s.uniq || []).length);
  if($('cr-tip')){
    noteSet('cr-tip', s.on
      ? '一共 <strong>' + String(s.count) + '</strong> 人、<strong>' + String(s.totalMarks) + '</strong> 份刻印，去重后 <strong>' + String((s.uniq || []).length) + '</strong> 枚图纹。'
      : esc(s.why || ''));
  }
  var box = $('cr-people');
  if(box){
    var psig = (s.people || []).map(function(p){ return p.id + ':' + p.name + ':' + p.markCount + ':' + (p.act ? 1 : 0); }).join('|');
    if(box.getAttribute('data-sig') !== psig){
      box.innerHTML = crPeopleRows(s.people);
      box.setAttribute('data-sig', psig);
    }
  }
  if($('cr-db')){
    var d = s.db || {};
    noteSet('cr-db', d.loaded
      ? ('淫纹条目：<strong>' + String(d.total || 0) + '</strong> 枚 · ' + String(d.sets || 0) + ' 套，来源：' + esc((d.books || []).join('、') || '全局世界书'))
      : '尚未读取淫纹条目：请于上方「个人定制共用世界书」或「系统 → 结算校验 → 个人定制数据库」载入对应世界书');
  }
  if($('cr-set-list')){
    var ssig = (s.sets || []).map(function(x){ return x.key + ':' + x.on + '/' + x.count; }).join('|') + '#' + s.actId;
    if($('cr-set-list').getAttribute('data-sig') !== ssig){
      $('cr-set-list').innerHTML = crSetChips(s.sets || []);
      $('cr-set-list').setAttribute('data-sig', ssig);
    }
  }
  if($('cr-wb-auto')) $('cr-wb-auto').checked = !!s.wbAuto;
  [['cr-cat1-list', s.cat1], ['cr-cat2-list', s.cat2]].forEach(function(pair){
    var el = $(pair[0]);
    if(!el) return;
    var sig = (pair[1] || []).map(function(x){ return x.id + (x.on ? '1' : '0'); }).join(',') + '#' + s.actId;
    if(el.getAttribute('data-sig') !== sig){
      el.innerHTML = crCards(pair[1]);
      el.setAttribute('data-sig', sig);
    }
  });
  /* 排版只翻两个 class：卡片内容不动，所以不参与 data-sig，切布局不会重画卡片 */
  var cols = Number(s.cols) === 4 ? 4 : 2;
  ['cr-cat1-list', 'cr-cat2-list'].forEach(function(id){
    var el = $(id);
    if(!el) return;
    el.classList.toggle('cr-grid', cols === 2);
    el.classList.toggle('cr-grid4', cols === 4);
  });
  if($('cr-cols')){
    var cbtns = $('cr-cols').querySelectorAll('[data-crcols]');
    for(var ci = 0; ci < cbtns.length; ci++){
      var con = Number(cbtns[ci].getAttribute('data-crcols')) === cols;
      cbtns[ci].classList.toggle('on', con);
      cbtns[ci].setAttribute('aria-pressed', con ? 'true' : 'false');
    }
  }
  if($('cr-cat1-tip')) noteSet('cr-cat1-tip', s.cat1Hint ? '定位　' + esc(s.cat1Hint) + '　当前这位已刻 <strong>' + String((s.cat1 || []).filter(function(x){ return x.on; }).length) + '</strong> 枚。' : '');
  if($('cr-cat2-tip')) noteSet('cr-cat2-tip', s.cat2Hint ? '定位　' + esc(s.cat2Hint) + '　当前这位已刻 <strong>' + String((s.cat2 || []).filter(function(x){ return x.on; }).length) + '</strong> 枚。' : '');
  if($('cr-preview')) noteSet('cr-preview', (s.lines && s.lines.length)
    ? s.lines.map(function(x){ return esc(x); }).join('<br>')
    : esc(s.why || '尚未完成有效配置。'));
}
/* 改完一律重画：卡片、状态条、摘要预览三处都跟着走。 */
function crRun(fn, okMsg){
  var r = null;
  try{ r = fn(); }catch(e){ toast('改不动：' + (e && e.message ? e.message : e), 'bad'); return; }
  if(r && r.ok === false){ toast(r.msg || '改不动', 'bad'); return; }
  renderCrest(); renderBrief();
  /* 刻上/抹掉都会改变「这个聊天要开哪些条目」，攒 260ms 写一次书。 */
  crSyncBook();
  if(okMsg) toast(okMsg, 'ok');
}
function bindCrest(){
  if($('cr-people')){
    $('cr-people').addEventListener('click', function(e){
      var del = e.target.closest ? e.target.closest('[data-crdel]') : null;
      if(del){ crRun(function(){ return ZB.crest.del(del.getAttribute('data-crdel')); }, '去掉了这一位'); return; }
      if(e.target.closest && e.target.closest('input')) return;
      var row = e.target.closest ? e.target.closest('[data-crp]') : null;
      if(!row) return;
      var id = row.getAttribute('data-crp'), idx = 0;
      (crSafe().people || []).forEach(function(p, i){ if(p.id === id) idx = i; });
      crRun(function(){ return ZB.crest.act(idx); });
    });
    $('cr-people').addEventListener('change', function(e){
      var t = e.target.closest ? e.target.closest('[data-crnm]') : null;
      if(!t) return;
      crRun(function(){ return ZB.crest.name(t.getAttribute('data-crnm'), t.value); }, '名字改好了');
    });
  }
  ['cr-cat1-list', 'cr-cat2-list'].forEach(function(boxId){
    var box = $(boxId);
    if(!box) return;
    box.addEventListener('click', function(e){
      var t = e.target.closest ? e.target.closest('[data-crc]') : null;
      if(!t) return;
      var id = t.getAttribute('data-crc');
      var nm = t.getAttribute('data-crc-n') || id;
      var was = t.classList.contains('on');
      crRun(function(){ return ZB.crest.toggle('', id); }, was ? ('抹掉了「' + nm + '」') : ('刻上了「' + nm + '」'));
    });
  });
  if($('cr-cols')){
    $('cr-cols').addEventListener('click', function(e){
      var t = e.target.closest ? e.target.closest('[data-crcols]') : null;
      if(!t) return;
      var n = Number(t.getAttribute('data-crcols'));
      crRun(function(){ return ZB.crest.layout(n); }, n === 4 ? '改成一屏四列' : '改成一屏两列');
    });
  }
  if($('btn-cr-add')){
    $('btn-cr-add').addEventListener('click', function(){
      crRun(function(){ return ZB.crest.add(); }, '加了一位，先给她填个名字');
    });
  }
  if($('btn-cr-narrate')){
    $('btn-cr-narrate').addEventListener('click', function(){
      var t = '';
      try{ t = ZB.crest.narrate(); }catch(e){ t = ''; }
      if(!t){ toast('先给至少一个人填名字，再刻上至少一枚', 'bad'); return; }
      ZB.crest.fill(t);
      toast('写进输入框了', 'ok');
    });
  }
  if($('btn-cr-reset')){
    $('btn-cr-reset').addEventListener('click', async function(){
      if(!await dlgConfirm('把人名和所有淫纹一起清掉？')) return;
      crRun(function(){ return ZB.crest.reset(); }, '淫纹已清零');
    });
  }
  if($('cr-set-list')){
    $('cr-set-list').addEventListener('click', function(e){
      var t = e.target.closest ? e.target.closest('[data-crs]') : null;
      if(!t) return;
      var was = t.classList.contains('pri');
      crRun(function(){ return ZB.crest.set(t.getAttribute('data-crs')); }, was ? '整套抹掉了' : '整套刻上了');
    });
  }
  ['cr-cat1-list', 'cr-cat2-list'].forEach(function(id){
    var host = $(id);
    if(!host) return;
    host.addEventListener('mouseover', function(e){
      var t = e.target.closest ? e.target.closest('[data-creff]') : null;
      if(!t) return;
      crEffShow(t.getAttribute('data-creff'), t.getAttribute('data-crc-n'), e.clientX, e.clientY);
    });
    host.addEventListener('mousemove', function(e){
      var box = $('cr-eff');
      if(box && box.style.display === 'block'){
        var t = e.target.closest ? e.target.closest('[data-creff]') : null;
        if(t) crEffShow(t.getAttribute('data-creff'), t.getAttribute('data-crc-n'), e.clientX, e.clientY);
      }
    });
    host.addEventListener('mouseout', function(e){
      var to = e.relatedTarget;
      var still = to && to.closest ? to.closest('[data-creff]') : null;
      if(!still) crEffHide();
    });
  });
  if($('btn-cr-reload')) $('btn-cr-reload').addEventListener('click', function(){ crEnsure(true); });
  if($('btn-cr-wb-sync')) $('btn-cr-wb-sync').addEventListener('click', function(){ crSyncBook(true); });
  if($('cr-wb-auto')){
    $('cr-wb-auto').addEventListener('change', function(){
      var on = !!$('cr-wb-auto').checked;
      try{ ZB.crest.auto(on); }catch(e){ swallow('user', '用户操作', e); }
      if(on) crSyncBook();
      else toast('关掉了：勾选不再自动写世界书，点「立即同步」才写', 'ok');
    });
  }
}
