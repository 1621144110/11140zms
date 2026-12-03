/* ---------- 名器（世界书驱动，v4.3.0） ----------
   与性奴淫纹同一套操作：选人、改名、加人、去人、清零。
   两处不同：库里没有预设条目，六类全从世界书读；每类的选择是一个下拉，
   书里出现几类就摆几个框，框数随书变化。 */
function mqSafe(){
  try{ var s = ZB.mingqi.state(); if(s) return s; }catch(e){ swallow('user', '用户操作', e); }
  return { on:false, loaded:false, why:'名器库还没载入。', act:0, actId:'', actName:'', max:5, nameMax:24,
    count:1, totalPicks:0, books:[], total:0, catCount:0, people:[], cats:[], lines:[], uniq:[] };
}
function mqPeopleRows(people){
  var h = '';
  (people || []).forEach(function(p, i){
    var nm = p.name || ('第 ' + (i + 1) + ' 位·还没填名字');
    h += '<div class="augpool-c gench-c' + (p.act ? ' on' : '') + '" data-mqp="' + esc(p.id) + '" title="点这一行就选她，下面每一类选的都是她身上的">';
    h += '<div class="c-top"><span class="c-name">' + esc(nm) + '</span>'
      + gunChip(p.pickCount + ' 件', p.pickCount ? 'acc' : 'sec')
      + (p.on ? gunChip('已成稿', 'acc') : '')
      + '</div>';
    h += '<div class="row" style="margin-top:6px">'
      + '<input class="inp grow" type="text" data-mqnm="' + esc(p.id) + '" maxlength="24" value="' + esc(p.name)
      + '" placeholder="填她的名字，摘要里会写成「○○的名器」">'
      + (people.length > 1 ? '<button class="btn" data-mqdel="' + esc(p.id) + '" title="去掉这一位">移除</button>' : '')
      + '</div>';
    if(p.pickNames && p.pickNames.length) h += '<div class="c-desc">' + esc(p.pickNames.join('、')) + '</div>';
    h += '</div>';
  });
  return h;
}
/* 每一类一个下拉：框的数量 = 书里出现过的类数，选项 = 那一类有几条。 */
function mqPickRows(cats){
  var h = '';
  (cats || []).forEach(function(c){
    var nm = c.pickNames || [];
    h += '<button type="button" class="mq-cell' + (nm.length ? ' on' : '') + '" data-mqcell="' + esc(c.key) + '"'
      + ' title="' + esc((c.hint || c.key) + ' · 共 ' + c.count + ' 件') + '">';
    h += '<span class="mq-cat">' + esc(c.key) + '</span>';
    h += '<span class="mq-cell-t">' + esc(nm.length ? nm.join('、') : '点击选择') + '</span>';
    h += '<span class="mq-cell-n">' + nm.length + '/' + c.count + '</span>';
    h += '</button>';
  });
  return h || '<div class="dim" style="font-size:10.5px">（尚未载入名器数据库）</div>';
}
function renderMingqi(){
  var s = mqSafe();
  if($('mq-n-v')) $('mq-n-v').textContent = String(s.count || 0) + '/' + String(s.max || 5);
  if($('mq-who-v')) $('mq-who-v').textContent = s.actName || '—';
  if($('mq-mark-v')) $('mq-mark-v').textContent = String(s.totalPicks || 0);
  if($('mq-db-v')) $('mq-db-v').textContent = s.loaded ? (String(s.catCount || 0) + ' 类 · ' + String(s.total || 0) + ' 件') : '未载入';
  if($('mq-wb-auto')) $('mq-wb-auto').checked = s.wbAuto !== false;
  if($('mq-tip')){
    noteSet('mq-tip', s.on
      ? '一共 <strong>' + String(s.count) + '</strong> 人、<strong>' + String(s.totalPicks) + '</strong> 件名器，去重后 <strong>' + String((s.uniq || []).length) + '</strong> 件。'
      : (s.loaded ? esc(s.why || '') : stateBlock('empty', '名器库尚未载入', '请在上方「个人定制共用世界书」或「系统 → 结算校验 → 个人定制数据库」勾选并载入世界书，或点击右侧「重读世界书」。', '')));
  }
  var box = $('mq-people');
  if(box){
    var psig = (s.people || []).map(function(p){ return p.id + ':' + p.name + ':' + p.pickCount + ':' + (p.act ? 1 : 0); }).join('|');
    if(box.getAttribute('data-sig') !== psig){
      box.innerHTML = mqPeopleRows(s.people);
      box.setAttribute('data-sig', psig);
    }
  }
  var picks = $('mq-picks');
  if(picks){
    var csig = (s.loaded ? 1 : 0) + '#' + s.actId + '#' + (s.cats || []).map(function(c){ return c.key + ':' + c.count + ':' + (c.pickNames || []).join('+'); }).join(',');
    if(picks.getAttribute('data-sig') !== csig){
      picks.innerHTML = mqPickRows(s.cats);
      picks.setAttribute('data-sig', csig);
    }
  }
  if($('mq-cat-tip')) noteSet('mq-cat-tip', s.loaded
    ? '当前目标已选 <strong>' + String((s.cats || []).filter(function(c){ return (c.pickNames || []).length; }).length) + '</strong> 类；点击类目单元开启弹窗以多选条目。'
    : '');
  if($('mq-preview')) noteSet('mq-preview', (s.uniq && s.uniq.length)
    ? s.uniq.map(function(x){
        var tr = String(x.trait || '');
        return '<div class="mq-item' + (x.off ? ' off' : '') + '"><div class="mq-item-h"><b>' + esc(x.name) + '</b>'
          + (x.off ? '<span class="mq-off">关</span>' : '') + '</div>'
          + (tr ? '<div class="mq-item-b">' + esc(tr) + '</div>' : '') + '</div>';
      }).join('')
    : (s.loaded ? esc(s.why || '尚未完成有效配置。') : '载入名器数据库后，此处实时预览已选条目。'));
  if(mqPickIsOpen()) mqPickRender();
}
/* 改完一律重画：状态条、人卡、下拉、一览四处都跟着走。 */
function mqRun(fn, okMsg){
  var r = null;
  try{ r = fn(); }catch(e){ toast('改不动：' + (e && e.message ? e.message : e), 'bad'); return; }
  if(r && r.ok === false){ toast(r.msg || '改不动', 'bad'); return; }
  renderMingqi(); renderBrief();
  /* 勾选变了世界书就得跟着变：勾中的开、其余关。攒一下交给引擎合并。 */
  mqSyncBook();
  if(okMsg) toast(okMsg, 'ok');
}
/* ---------- 世界书开关（v4.6.0） ----------
   引擎那边按 zb_mingqi 里的勾选写书；这里只负责触发与回话。 */
function mqSyncBook(manual){
  if(!ZB || !ZB.mingqi) return;
  if(manual){
    var p = null;
    try{ p = ZB.mingqi.sync({ force: true }); }catch(e){ toast('同步失败：' + (e && e.message ? e.message : e), 'bad'); return; }
    Promise.resolve(p).then(function(r){
      if(!r || r.ok === false){ toast('同步失败：' + ((r && r.msg) || '未知错误'), 'bad'); return; }
      var one = (r.books || []).map(function(x){ return x.book + ' ' + String(x.on || 0) + '/' + String(x.total || 0); }).join('，');
      toast('世界书已同步：开 ' + String(r.on || 0) + ' 条' + (one ? '（' + one + '）' : ''), 'ok');
      try{ renderMingqi(); }catch(e){ swallow('noisy', '刷新界面', e); }
    }).catch(function(e){ toast('同步失败：' + (e && e.message ? e.message : e), 'bad'); });
    return;
  }
  try{ if(ZB.mingqi.syncSoon) ZB.mingqi.syncSoon({}); }catch(e){ swallow('noisy', '同步世界书开关', e); }
}
/* ---------- 个人定制数据库（结算校验页，与个人定制共用读取口实时同步） ---------- */
function mqDbRefresh(notice){
  cwbDbRefresh(notice);
}
async function mqLoadPicked(btn){
  await cwbLoadPicked(btn);
}
/* 进模块时读一次库：有缓存直接用，没缓存按上次的书重读，或通过共用读取口按关键词自动检索。 */
async function mqEnsure(manual){
  var r = null;
  try{ r = await ZB.mingqi.ensure({ force: true }); }catch(e){ r = { ok:false, msg:String(e && e.message ? e.message : e) }; }
  cwbRefreshViews();
  if(!r || !r.ok){
    if(manual) toast('读不到名器库：' + ((r && r.msg) || '未知错误'), 'err');
    return;
  }
  if(!manual) return;
  toast('名器库已载入：' + String(((r.db && r.db.cats) || []).length) + ' 类 · ' + String((r.db && r.db.total) || 0) + ' 件', 'ok');
}
/* 名器选择窗：一格开一窗，窗里只摆「名称 / 构造特征」，点一下就是选上或取消（可多选）。 */
var MQ_PK = { cat: '', find: '' };
function mqPickBox(){
  var box = document.getElementById('mq-pick');
  if(box) return box;
  box = document.createElement('div');
  box.id = 'mq-pick';
  box.setAttribute('role', 'dialog');
  box.setAttribute('aria-modal', 'true');
  box.innerHTML = '<div class="mqpk-mask"></div>'
    + '<div class="mqpk-box">'
    +   '<div class="mqpk-hd"><b id="mqpk-cat">—</b><span class="dim" id="mqpk-n"></span>'
    +     '<button type="button" class="mqpk-x" id="mqpk-x" title="关掉（Esc）">×</button></div>'
    +   '<input class="inp mqpk-find" id="mqpk-find" placeholder="搜名字 / 构造特征">'
    +   '<div class="mqpk-list" id="mqpk-list"></div>'
    +   '<div class="mqpk-ft"><button type="button" class="btn" id="mqpk-clear">清空这一类</button>'
    +     '<button type="button" class="btn" id="mqpk-done">完成</button></div>'
    + '</div>';
  document.body.appendChild(box);
  box.querySelector('.mqpk-mask').addEventListener('click', function(){ mqPickClose(); });
  box.querySelector('#mqpk-x').addEventListener('click', function(){ mqPickClose(); });
  box.querySelector('#mqpk-done').addEventListener('click', function(){ mqPickClose(); });
  box.querySelector('#mqpk-clear').addEventListener('click', function(){
    mqRun(function(){ return ZB.mingqi.clear('', MQ_PK.cat); }, '「' + MQ_PK.cat + '」这一类清空了');
    mqPickRender();
  });
  box.querySelector('#mqpk-find').addEventListener('input', function(){
    MQ_PK.find = this.value || '';
    mqPickRender();
  });
  box.querySelector('#mqpk-list').addEventListener('click', function(e){
    var b = e.target.closest ? e.target.closest('[data-mqcard]') : null;
    if(!b) return;
    var id = b.getAttribute('data-mqcard') || '';
    var r = null;
    try{ r = ZB.mingqi.toggle('', MQ_PK.cat, id); }catch(err){ r = { ok: false, msg: '这件选不上' }; }
    if(r && r.ok === false){ toast(r.msg, 'bad'); return; }
    mqPickRender();
    renderMingqi();
    renderBrief();
    mqSyncBook();
  });
  return box;
}
function mqPickCatState(){
  var s = mqSafe();
  return (s.cats || []).filter(function(c){ return c.key === MQ_PK.cat; })[0] || null;
}
function mqPickRender(){
  var box = document.getElementById('mq-pick');
  if(!box) return;
  var c = mqPickCatState();
  if(!c){ mqPickClose(); return; }
  var all = [];
  try{ all = ZB.mingqi.cards(MQ_PK.cat) || []; }catch(e){ all = []; }
  var q = String(MQ_PK.find || '').trim().toLowerCase();
  var list = q ? all.filter(function(x){
    return String(x.name + ' ' + x.trait).toLowerCase().indexOf(q) >= 0;
  }) : all;
  var has = {};
  (c.picks || []).forEach(function(id){ has[id] = 1; });
  var t = box.querySelector('#mqpk-cat');
  if(t) t.textContent = c.key;
  var n = box.querySelector('#mqpk-n');
  if(n) n.textContent = (c.pickNames || []).length
    ? ('· 已选 ' + c.pickNames.length + ' 件 / 共 ' + all.length + ' 件')
    : ('· 共 ' + all.length + ' 件');
  var host = box.querySelector('#mqpk-list');
  if(host){
    host.innerHTML = list.length ? list.map(function(x){
      var tr = String(x.trait || '');
      return '<button type="button" class="mqpk-row' + (has[x.id] ? ' on' : '') + (x.off ? ' off' : '') + '" data-mqcard="' + esc(x.id) + '">'
        + '<span class="mqpk-rh"><b>' + esc(x.name) + '</b>' + (x.off ? '<span class="mq-off">关</span>' : '') + '</span>'
        + (tr ? '<span class="mqpk-rb">' + esc(tr) + '</span>' : '')
        + '</button>';
    }).join('') : ('<div class="mqpk-empty">这一类里没有对上「' + esc(String(MQ_PK.find || '')) + '」的条目。</div>');
  }
}
function mqPickOpen(cat){
  MQ_PK.cat = String(cat || '');
  MQ_PK.find = '';
  var box = mqPickBox();
  var f = box.querySelector('#mqpk-find');
  if(f) f.value = '';
  box.style.display = 'block';
  mqPickRender();
  if(f) setTimeout(function(){ try{ f.focus(); }catch(e){} }, 30);
}
function mqPickClose(){
  var box = document.getElementById('mq-pick');
  if(box) box.style.display = 'none';
}
function mqPickIsOpen(){
  var box = document.getElementById('mq-pick');
  return !!(box && box.style.display === 'block');
}

function bindMingqi(){
  if($('mq-people')){
    $('mq-people').addEventListener('click', function(e){
      var del = e.target.closest ? e.target.closest('[data-mqdel]') : null;
      if(del){ mqRun(function(){ return ZB.mingqi.del(del.getAttribute('data-mqdel')); }, '去掉了这一位'); return; }
      if(e.target.closest && e.target.closest('input')) return;
      var row = e.target.closest ? e.target.closest('[data-mqp]') : null;
      if(!row) return;
      var id = row.getAttribute('data-mqp'), idx = 0;
      (mqSafe().people || []).forEach(function(p, i){ if(p.id === id) idx = i; });
      mqRun(function(){ return ZB.mingqi.act(idx); });
    });
    $('mq-people').addEventListener('change', function(e){
      var t = e.target.closest ? e.target.closest('[data-mqnm]') : null;
      if(!t) return;
      mqRun(function(){ return ZB.mingqi.name(t.getAttribute('data-mqnm'), t.value); }, '名字改好了');
    });
  }
  if($('mq-picks')){
    $('mq-picks').addEventListener('click', function(e){
      var cell = e.target.closest ? e.target.closest('[data-mqcell]') : null;
      if(!cell) return;
      mqPickOpen(cell.getAttribute('data-mqcell'));
    });
  }
  document.addEventListener('keydown', function(e){
    if(!mqPickIsOpen()) return;
    if(e.key !== 'Escape' && e.key !== 'Esc') return;
    e.stopPropagation();
    if(e.preventDefault) e.preventDefault();
    mqPickClose();
  }, true);
  if($('btn-mq-add')){
    $('btn-mq-add').addEventListener('click', function(){
      mqRun(function(){ return ZB.mingqi.add(); }, '加了一位，先给她填个名字');
    });
  }
  if($('btn-mq-load')){
    $('btn-mq-load').addEventListener('click', function(){ mqEnsure(true); });
  }
  if($('btn-mq-narrate')){
    $('btn-mq-narrate').addEventListener('click', function(){
      var t = '';
      try{ t = ZB.mingqi.narrate(); }catch(e){ t = ''; }
      if(!t){ toast('先给至少一个人填名字，再选上至少一件名器', 'bad'); return; }
      ZB.mingqi.fill(t);
      toast('写进输入框了', 'ok');
    });
  }
  if($('btn-mq-reset')){
    $('btn-mq-reset').addEventListener('click', async function(){
      if(!await dlgConfirm('把人名和所有名器一起清掉？（载入的书不动）')) return;
      mqRun(function(){ return ZB.mingqi.reset(); }, '名器已清零');
    });
  }
  if($('mq-wb-pick')){
    $('mq-wb-pick').addEventListener('click', function(ev){
      var b = ev.target && ev.target.closest ? ev.target.closest('[data-cwb],[data-mqwb]') : null;
      if(!b) return;
      var name = b.getAttribute('data-cwb') || b.getAttribute('data-mqwb') || '';
      if(!name) return;
      var at = CWB_PICK.indexOf(name);
      if(at >= 0) CWB_PICK.splice(at, 1); else CWB_PICK.push(name);
      cwbDbRefresh(false);
    });
  }
  if($('btn-mq-wb-pull')) $('btn-mq-wb-pull').addEventListener('click', function(){ mqDbRefresh(true); });
  if($('mq-wb-auto')){
    $('mq-wb-auto').addEventListener('change', function(){
      var on = !!this.checked;
      try{ ZB.mingqi.auto(on); }catch(e){ swallow('noisy', '同步世界书开关', e); }
      if(on) mqSyncBook(true);
      else toast('已关掉：以后勾选不再改世界书', 'ok');
    });
  }
  if($('btn-mq-wb-sync')) $('btn-mq-wb-sync').addEventListener('click', function(){ mqSyncBook(true); });
  if($('btn-mq-wb-load')) $('btn-mq-wb-load').addEventListener('click', function(){ mqLoadPicked(this); });
}
function bindUnits(){
  if($('un-tabs')){
    $('un-tabs').addEventListener('click', function(e){
      var t = e.target.closest ? e.target.closest('[data-utab]') : null;
      if(t) unitTabRun(t.getAttribute('data-utab'));
    });
  }
  ['un-name','un-origin','un-cry','un-bio'].forEach(function(id){
    var el = $(id);
    if(!el) return;
    var key = id.replace(/^un-/, '');
    el.addEventListener('change', function(){
      var patch = {};
      patch[key] = this.value;
      unitRun(function(){ return ZB.units.set(patch); });
    });
  });
  if($('un-bio')){
    $('un-bio').addEventListener('input', function(){
      if($('un-bio-n')) $('un-bio-n').textContent = this.value.length + ' / 600';
    });
  }
  if($('un-presets')){
    $('un-presets').addEventListener('click', function(e){
      var p = e.target.closest ? e.target.closest('[data-upre]') : null;
      if(!p) return;
      var r = unitRun(function(){ return ZB.units.applyPreset(p.getAttribute('data-upre')); });
      if(r && r.ok) toast('已套用原型「' + r.name + '」', 'ok');
    });
  }
  if($('un-themes')){
    $('un-themes').addEventListener('click', function(e){
      var b = e.target.closest ? e.target.closest('[data-utheme]') : null;
      if(b) unitRun(function(){ return ZB.units.set({ theme: b.getAttribute('data-utheme') }); });
    });
  }
  if($('un-scales')){
    $('un-scales').addEventListener('click', function(e){
      var b = e.target.closest ? e.target.closest('[data-uscale]') : null;
      if(b) unitRun(function(){ return ZB.units.set({ scale: b.getAttribute('data-uscale') }); });
    });
  }
  if($('un-tiers')){
    $('un-tiers').addEventListener('click', function(e){
      var b = e.target.closest ? e.target.closest('[data-utier]') : null;
      if(b) unitRun(function(){ return ZB.units.set({ tier: b.getAttribute('data-utier') }); });
    });
  }
  if($('un-roles')){
    $('un-roles').addEventListener('click', function(e){
      var b = e.target.closest ? e.target.closest('[data-urole]') : null;
      if(b) unitRun(function(){ return ZB.units.set({ toggleRole: b.getAttribute('data-urole') }); });
    });
  }
  if($('un-tags')){
    $('un-tags').addEventListener('click', function(e){
      var b = e.target.closest ? e.target.closest('[data-utagrm]') : null;
      if(b) unitRun(function(){ return ZB.units.set({ removeTag: b.getAttribute('data-utagrm') }); });
    });
  }
  if($('btn-un-tag-add')){
    $('btn-un-tag-add').addEventListener('click', function(){
      var nm = $('un-tag-name') ? $('un-tag-name').value : '';
      var ds = $('un-tag-desc') ? $('un-tag-desc').value : '';
      if(!String(nm).trim()){ toast('先输入武装/特性短名', 'bad'); return; }
      var r = unitRun(function(){ return ZB.units.set({ addTag: { name: nm, desc: ds } }); });
      if(r && r.ok){
        if($('un-tag-name')) $('un-tag-name').value = '';
        if($('un-tag-desc')) $('un-tag-desc').value = '';
      }
    });
  }
  if($('un-tag-pool')){
    $('un-tag-pool').addEventListener('click', function(e){
      var b = e.target.closest ? e.target.closest('[data-utagpick]') : null;
      if(!b) return;
      var pid = b.getAttribute('data-utagpick');
      var hit = (unitSafe().tagPool || []).filter(function(x){ return x.id === pid; })[0];
      if(hit) unitRun(function(){ return ZB.units.set({ toggleTag: { name: hit.name, desc: hit.desc } }); });
    });
  }
  if($('un-link-gun')){
    $('un-link-gun').addEventListener('change', function(){
      unitRun(function(){ return ZB.units.set({ linkGun: !!$('un-link-gun').checked }); });
    });
  }
  if($('un-link-gaia')){
    $('un-link-gaia').addEventListener('change', function(){
      unitRun(function(){ return ZB.units.set({ linkGaia: !!$('un-link-gaia').checked }); });
    });
  }
  if($('un-pow-man')){
    $('un-pow-man').addEventListener('change', function(){
      var v = $('un-pow-man').value.trim();
      unitRun(function(){ return ZB.units.set({ powerManual: v === '' ? null : Number(v) }); });
    });
  }
  if($('un-price-man')){
    $('un-price-man').addEventListener('change', function(){
      var v = $('un-price-man').value.trim();
      unitRun(function(){ return ZB.units.set({ priceManual: v === '' ? null : Number(v) }); });
    });
  }
  if($('un-wb-auto')){
    $('un-wb-auto').addEventListener('change', function(){
      var on = !!$('un-wb-auto').checked;
      try{ ZB.units.auto(on); }catch(e){}
      unitRefresh();
      toast(on ? '已开启自建单位蓝灯自动同步' : '已关闭自建单位自动同步', 'ok');
    });
  }
  if($('btn-un-wb-sync')){
    $('btn-un-wb-sync').addEventListener('click', function(){
      Promise.resolve(ZB.units.sync({ force: true })).then(function(r){
        if(!r || r.ok === false){ toast((r && r.msg) || '同步失败（请先在上方共用世界书选择目标世界书）', 'bad'); return; }
        toast('已写入蓝灯世界书：' + (r.on || 0) + ' 个单位条目', 'ok');
      });
    });
  }
  if($('btn-un-pin')){
    $('btn-un-pin').addEventListener('click', function(){
      var next = !unitSafe().wbSync;
      unitRun(function(){ return ZB.units.set({ wbSync: next }); });
      toast(next ? '已设为蓝灯常驻（同步至世界书）' : '已取消手动常驻（仅入编时激活）', 'ok');
    });
  }
  if($('btn-un-test-rec')){
    $('btn-un-test-rec').addEventListener('click', function(){
      var r = unitRun(function(){ return ZB.units.testRecruit(1); });
      if(r && r.ok){
        toast('【测试模式】已 0 CR 直入编制：「' + r.name + '」×1', 'ok');
        try{ renderRoster(); syncFab(); }catch(e){}
      }
    });
  }
  if($('btn-un-new')) $('btn-un-new').addEventListener('click', unitNewRun);
  if($('btn-un-copy')) $('btn-un-copy').addEventListener('click', unitCopyRun);
  if($('btn-un-del')) $('btn-un-del').addEventListener('click', unitDelRun);
  if($('btn-un-rename')) $('btn-un-rename').addEventListener('click', unitRenameRun);
  if($('btn-un-gen')) $('btn-un-gen').addEventListener('click', unitGenRun);
  if($('btn-un-save')) $('btn-un-save').addEventListener('click', unitSaveRun);
  if($('btn-un-cart')) $('btn-un-cart').addEventListener('click', unitCartRun);
  if($('btn-un-load')) $('btn-un-load').addEventListener('click', unitLoadRun);
  if($('btn-un-dump')) $('btn-un-dump').addEventListener('click', unitDumpRun);
  if($('btn-un-import')) $('btn-un-import').addEventListener('click', unitImportRun);
  if($('btn-un-narrate')){
    $('btn-un-narrate').addEventListener('click', function(){
      var t = '';
      try{ t = ZB.units.narrate(); }catch(e){ t = ''; }
      if(!t){ toast('请先填写单位番号名称', 'bad'); return; }
      ZB.units.fill(t);
      toast('已将单位档案写入输入框', 'ok');
    });
  }
}
