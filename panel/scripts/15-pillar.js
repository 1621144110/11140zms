/* ---------- 天柱（世界书驱动，v4.11.0）：共用世界书读取 + 蓝灯开关同步 ---------- */
var PIL_LOOK_PICK = '';
function pilSafe(){
  try{ var s = ZB.pillar.state(); if(s) return s; }catch(e){ swallow('user', '用户操作', e); }
  return { on:false, loaded:false, db:{ loaded:false, books:[], total:0, cats:{} }, wbAuto:true, why:'',
    len:'', lenName:'', lenSpec:'', lenDesc:'',
    girth:'', girthName:'', girthSpec:'', girthDesc:'',
    form:'', formName:'', formSpec:'', formDesc:'',
    cute:'', cuteName:'', cuteSpec:'', cuteDesc:'',
    semen:'', semenName:'', semenSpec:'', semenDesc:'',
    look:'', lookName:'',
    funcs:[], funcCount:0, funcMax:0,
    lens:[], girths:[], forms:[], cutes:[], semens:[], funcList:[] };
}
function pilApplyLookTab(k){
  var fsEl = $('pil-form'), csEl = $('pil-cute');
  if(!fsEl || !csEl) return;
  PIL_LOOK_PICK = k === 'cute' ? 'cute' : 'form';
  fsEl.style.display = (PIL_LOOK_PICK === 'form') ? '' : 'none';
  csEl.style.display = (PIL_LOOK_PICK === 'form') ? 'none' : '';
  var btns = document.querySelectorAll('#aug-mod-pillar [data-pillook]');
  for(var j = 0; j < btns.length; j++){
    btns[j].classList.toggle('on', btns[j].getAttribute('data-pillook') === PIL_LOOK_PICK);
  }
  if($('pil-form-desc')) $('pil-form-desc').style.display = (PIL_LOOK_PICK === 'form' && $('pil-form-desc').innerHTML) ? '' : 'none';
  if($('pil-cute-desc')) $('pil-cute-desc').style.display = (PIL_LOOK_PICK === 'cute' && $('pil-cute-desc').innerHTML) ? '' : 'none';
}
function pilFuncCards(list, loaded){
  if(!list || !list.length){
    return '<div class="note" style="grid-column:1/-1">'
      + (loaded ? '当前已载入的世界书中未包含「超现实功能」条目。' : '尚未载入个人定制世界书：请在上方「个人定制共用世界书」或「系统 → 结算校验 → 个人定制数据库」载入。')
      + '</div>';
  }
  var h = '';
  list.forEach(function(x){
    h += '<div class="augpool-c gench-c' + (x.on ? ' on' : '') + '" data-pilf="' + esc(x.id)
      + '" data-pilf-n="' + esc(x.name) + '" title="点一下挂上；再点一次卸下">';
    h += '<div class="c-top"><span class="c-name">' + esc(x.name) + '</span>'
      + (x.spec ? gunChip(x.spec, x.on ? 'acc' : 'sec') : '')
      + (x.on ? gunChip('已挂载', 'acc') : '')
      + (x.off ? '<span class="mq-off">关</span>' : '')
      + '</div>';
    h += '<div class="c-desc" style="white-space:pre-line">' + esc(x.desc || '') + '</div>';
    h += '</div>';
  });
  return h;
}
function pilSyncBook(manual){
  if(!ZB || !ZB.pillar) return;
  if(manual){
    var p = null;
    try{ p = ZB.pillar.sync({ force: true }); }catch(e){ toast('同步失败：' + (e && e.message ? e.message : e), 'bad'); return; }
    Promise.resolve(p).then(function(r){
      if(!r || r.ok === false){ toast('同步失败：' + ((r && r.msg) || '未知错误'), 'bad'); return; }
      var one = (r.books || []).map(function(x){ return x.book + ' ' + String(x.on || 0) + '/' + String(x.total || 0); }).join('，');
      toast('世界书已同步：开 ' + String(r.on || 0) + ' 条天柱' + (one ? '（' + one + '）' : ''), 'ok');
      try{ renderPillar(); }catch(e){ swallow('noisy', '刷新界面', e); }
    })['catch'](function(e){ toast('同步失败：' + (e && e.message ? e.message : e), 'bad'); });
    return;
  }
  try{ if(ZB.pillar.syncSoon) ZB.pillar.syncSoon({}); }catch(e){ swallow('noisy', '同步天柱世界书开关', e); }
}
async function pilEnsure(manual){
  if(!ZB || !ZB.pillar || !ZB.pillar.ensure) return;
  var r = null;
  try{ r = await ZB.pillar.ensure({ force: !!manual }); }catch(e){ r = { ok:false, msg:String(e && e.message ? e.message : e) }; }
  cwbRefreshViews();
  if(!r || !r.ok){
    if(manual) toast('读取天柱条目失败：' + ((r && r.msg) || '未知错误'), 'err');
    return;
  }
  if(!manual) return;
  toast('天柱条目已重读：共 ' + String((r.db && r.db.total) || 0) + ' 条', 'ok');
}
function renderPillar(){
  var s = pilSafe();
  var db = s.db || {};
  var opts = function(rows){
    return (rows || []).map(function(x){
      return { id:x.id, name: x.name + (x.spec ? (' · ' + x.spec) : '') + (x.off ? ' [关]' : '') };
    });
  };
  var emp = function(rows, label){
    if(!s.loaded) return '（请先载入个人定制世界书）';
    return (rows && rows.length) ? label : '（当前世界书未包含此类条目）';
  };
  gunFillSel('pil-len', opts(s.lens), s.len, emp(s.lens, '（请选择长度规格）'));
  gunFillSel('pil-girth', opts(s.girths), s.girth, emp(s.girths, '（请选择粗度规格）'));
  gunFillSel('pil-form', opts(s.forms), s.form, emp(s.forms, '（未指定，或切换至「粉嫩甜心」）'));
  gunFillSel('pil-cute', opts(s.cutes), s.cute, emp(s.cutes, '（未指定，或切换至「形态与表面」）'));
  gunFillSel('pil-semen', opts(s.semens), s.semen, emp(s.semens, '（默认常规性状）'));
  if($('pil-len-cnt')) $('pil-len-cnt').textContent = s.loaded ? (String((s.lens || []).length) + ' 项单选') : '未载入';
  if($('pil-girth-cnt')) $('pil-girth-cnt').textContent = s.loaded ? (String((s.girths || []).length) + ' 项单选') : '未载入';
  if($('pil-semen-cnt')) $('pil-semen-cnt').textContent = s.loaded ? (String((s.semens || []).length) + ' 项可选') : '性状风味';
  if($('pil-wb-auto')) $('pil-wb-auto').checked = s.wbAuto !== false;
  if($('pil-db')){
    var c = db.cats || {};
    noteSet('pil-db', db.loaded
      ? ('天柱条目：<strong>' + String(db.total || 0) + '</strong> 条'
        + '（长度 ' + String(c.len || 0) + ' · 粗度 ' + String(c.girth || 0)
        + ' · 形态 ' + String(c.form || 0) + ' · 甜心 ' + String(c.cute || 0)
        + ' · 精流 ' + String(c.semen || 0) + ' · 功能 ' + String(c.func || 0) + '），来源：'
        + esc((db.books || []).join('、') || '全局世界书'))
      : '尚未读取世界书天柱条目：请在上方「个人定制共用世界书」或「系统 → 结算校验 → 个人定制数据库」载入世界书');
  }
  if($('pil-len-v')) $('pil-len-v').textContent = s.lenName || '—';
  if($('pil-girth-v')) $('pil-girth-v').textContent = s.girthName || '—';
  /* 外观那格两组互斥，所以状态条只显示实际生效的那一个，不并排显示两个名字。 */
  if($('pil-form-v')) $('pil-form-v').textContent = s.lookName || '—';
  if($('pil-semen-v')) $('pil-semen-v').textContent = s.semenName || '—';
  if($('pil-func-v')) $('pil-func-v').textContent = String(s.funcCount || 0) + '/' + String(s.funcMax || 0);
  [['pil-len-v', s.lenName], ['pil-girth-v', s.girthName],
   ['pil-form-v', s.lookName], ['pil-semen-v', s.semenName]].forEach(function(p){
    var el = $(p[0]);
    if(!el) return;
    if(p[1]) el.classList.remove('ph'); else el.classList.add('ph');
  });
  if($('pil-func-cnt')){
    var fc = s.funcCount || 0, fm = s.funcMax || 0;
    $('pil-func-cnt').textContent = '已选 ' + fc + ' / ' + fm;
    $('pil-func-cnt').className = 'cnt' + (fc ? '' : ' zero');
  }
  if($('pil-tip')){
    noteSet('pil-tip', s.on
      ? '规格配置已就绪：<strong>' + esc(s.lenName) + ' · ' + esc(s.girthName)
        + (s.lookName ? (' · ' + esc(s.lookName)) : '') + '</strong>'
        + '，已挂载 ' + String(s.funcCount) + ' 项特殊功能。'
      : esc(s.why || ''));
  }
  var desc5 = [['pil-len-desc', s.len, s.lenSpec, s.lenDesc],
               ['pil-girth-desc', s.girth, s.girthSpec, s.girthDesc],
               ['pil-form-desc', s.form, s.formSpec, s.formDesc],
               ['pil-cute-desc', s.cute, s.cuteSpec, s.cuteDesc],
               ['pil-semen-desc', s.semen, s.semenSpec, s.semenDesc]];
  desc5.forEach(function(d){
    var el = $(d[0]);
    if(!el) return;
    var html = d[1] ? ('<strong>' + esc(d[2] || '') + '</strong>' + (d[2] && d[3] ? '\n' : '') + esc(d[3] || '')) : '';
    el.innerHTML = html;
    el.style.display = html ? '' : 'none';
  });
  var wantLook = s.look || PIL_LOOK_PICK || ((!(s.forms || []).length && (s.cutes || []).length) ? 'cute' : 'form');
  if(wantLook === 'form' && !(s.forms || []).length && (s.cutes || []).length && !s.form) wantLook = 'cute';
  pilApplyLookTab(wantLook);
  if($('pil-func-list')){
    var fsig = (s.loaded ? '1' : '0') + '|' + (s.funcs || []).join(',') + '|'
      + (s.funcList || []).map(function(x){ return x.id + (x.on ? '1' : '0') + (x.off ? 'x' : ''); }).join(',');
    var box = $('pil-func-list');
    if(box.getAttribute('data-sig') !== fsig){
      box.innerHTML = pilFuncCards(s.funcList, !!s.loaded);
      box.setAttribute('data-sig', fsig);
    }
  }
  if($('pil-func-tip')){
    noteSet('pil-func-tip', (s.funcCount || 0)
      ? '已挂 <strong>' + String(s.funcCount) + '</strong> 条。'
      : '');
  }
}
function pilSetRun(patch){
  try{ ZB.pillar.set(patch); }catch(e){ toast('改不动：' + (e && e.message ? e.message : e), 'bad'); return; }
  renderPillar(); renderBrief();
  pilSyncBook();
}
function bindPillar(){
  ['pil-len','pil-girth','pil-form','pil-cute','pil-semen'].forEach(function(id){
    var el = $(id);
    if(!el) return;
    el.addEventListener('change', function(){
      var k = id === 'pil-len' ? 'len'
            : id === 'pil-girth' ? 'girth'
            : id === 'pil-form' ? 'form'
            : id === 'pil-cute' ? 'cute' : 'semen';
      var o = {}; o[k] = this.value;
      if(k === 'form' || k === 'cute') PIL_LOOK_PICK = k;
      pilSetRun(o);
    });
  });
  /* 03 / 05 分段切换：只换显示的那一组，状态仍由引擎管互斥 */
  (function(){
    var btns = document.querySelectorAll('#aug-mod-pillar [data-pillook]');
    if(!btns.length) return;
    for(var i = 0; i < btns.length; i++){
      btns[i].addEventListener('click', function(){
        pilApplyLookTab(this.getAttribute('data-pillook'));
      });
    }
  })();
  if($('btn-pil-reload')) $('btn-pil-reload').addEventListener('click', function(){ pilEnsure(true); });
  if($('btn-pil-wb-sync')) $('btn-pil-wb-sync').addEventListener('click', function(){ pilSyncBook(true); });
  if($('pil-wb-auto')){
    $('pil-wb-auto').addEventListener('change', function(){
      var on = !!$('pil-wb-auto').checked;
      try{ ZB.pillar.auto(on); }catch(e){ swallow('user', '用户操作', e); }
      if(on) pilSyncBook();
      else toast('已关掉：选择不再自动写世界书，点「立即同步」才写', 'ok');
    });
  }
  if($('btn-pil-fclear')){
    $('btn-pil-fclear').addEventListener('click', function(){
      try{ ZB.pillar.set({ funcs: [] }); }catch(e){ toast('改不动：' + (e && e.message ? e.message : e), 'bad'); return; }
      renderPillar(); renderBrief();
      pilSyncBook();
      toast('特殊功能已全部卸下', 'ok');
    });
  }
  if($('pil-func-list')){
    $('pil-func-list').addEventListener('click', function(e){
      var t = e.target.closest ? e.target.closest('[data-pilf]') : null;
      if(!t) return;
      var id = t.getAttribute('data-pilf') || '';
      var now = [];
      try{ now = (ZB.pillar.state() || {}).funcs || []; }catch(err){ now = []; }
      var at = now.indexOf(id);
      var next = now.slice();
      if(at >= 0) next.splice(at, 1); else next.push(id);
      pilSetRun({ funcs: next });
      toast(at >= 0 ? '卸下了' : ('挂上了「' + (t.getAttribute('data-pilf-n') || id) + '」'), 'ok');
    });
  }
  if($('btn-pil-narrate')){
    $('btn-pil-narrate').addEventListener('click', function(){
      var t = '';
      try{ t = ZB.pillar.narrate(); }catch(e){ t = ''; }
      if(!t){ toast('请先载入世界书并选齐必要规格参数', 'bad'); return; }
      ZB.pillar.fill(t);
      toast('写进输入框了', 'ok');
    });
  }
  if($('btn-pil-reset')){
    $('btn-pil-reset').addEventListener('click', async function(){
      if(!await dlgConfirm('清空天柱的全部配置？')) return;
      try{ ZB.pillar.reset(); }catch(e){ swallow('user', '用户操作', e); }
      renderPillar(); renderBrief();
      pilSyncBook();
      toast('天柱配置已清空', 'ok');
    });
  }
}
