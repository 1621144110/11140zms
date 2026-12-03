/* ---------- 虚拟对战平台 ---------- */
function btMoney(n){
  var v = Number(n) || 0;
  return v.toLocaleString('en-US');
}

/* 候选池按世界书缓存：整本 700 多个单位，每行都重算会卡；换书后书名变了才重取。
   换书时顺带清掉各阵营的筛选条件——上一本书的作品名在新书里多半不存在，
   留着会把候选筛成空的，用户还以为是世界书没解析出来。 */
var BT_POOL = null, BT_POOL_WB = null;
function battlePoolCache(){
  var wb = '';
  try{ wb = (ZB.meta() || {}).worldbook || ''; }catch(e){ wb = ''; }
  if(BT_POOL && BT_POOL_WB === wb) return BT_POOL;
  BT_POOL_WB = wb;
  state.battleCamps = [];
  try{ BT_POOL = ZB.battle.pool() || []; }catch(e){ BT_POOL = []; }
  return BT_POOL;
}
/* 每个阵营各自一份筛选条件：类型与 IP 各占一维，只管自己那一边，互不干扰。
   存在面板内存里，不写 zb_battle——业务数据与存档结构零改动。 */
function battleCampFilter(ix){
  var box = state.battleCamps || (state.battleCamps = []);
  var f = box[ix];
  if(!f || typeof f !== 'object'){ f = { cat:'', work:'' }; box[ix] = f; }
  if(f.work == null) f.work = '';
  return f;
}
/* 阵营增减后把筛选表对齐到实际阵营数，多出来的丢掉、缺的补空 */
function battleCampFilterFit(n){
  var box = state.battleCamps || (state.battleCamps = []);
  if(box.length > n) box.length = n;
  while(box.length < n) box.push({ cat:'', work:'' });
  for(var i=0;i<n;i++){ if(!box[i] || typeof box[i] !== 'object') box[i] = { cat:'', work:'' }; }
  return box;
}
/* 候选：先按这一边的类型收窄，再按这一边的 IP 收窄，最后才套选择窗里的搜索词。
   「全部」一律是空串，所以 value 直接就是类型名 / IP 名，不再拼 work| / type| 前缀。 */
function battleCands(ix, find){
  var pool = battlePoolCache();
  var f = battleCampFilter(ix);
  var cat = f.cat || '', work = f.work || '';
  var q = String(find == null ? '' : find).trim().toLowerCase();
  return pool.filter(function(p){
    if(cat && p.type !== cat) return false;
    if(work && p.work !== work) return false;
    if(q){
      var hay = (p.name + ' ' + (p.label || '') + ' ' + (p.work || '') + ' ' + (p.type || '')).toLowerCase();
      if(hay.indexOf(q) < 0) return false;
    }
    return true;
  });
}
/* 两个下拉各管一维：类型下拉只列类型，IP 下拉只列作品。
   计数按「另一维已选」算——显示的数字就是点下去还能剩几个，不是整本世界书的总数。 */
function battleTypeHtml(ix){
  var pool = battlePoolCache(), f = battleCampFilter(ix);
  var base = pool.filter(function(p){ return !f.work || p.work === f.work; });
  var types = [];
  base.forEach(function(p){ if(p.type && types.indexOf(p.type) < 0) types.push(p.type); });
  var h = '<option value="">全部类型（' + base.length + '）</option>';
  types.forEach(function(tp){
    var n = 0;
    base.forEach(function(p){ if(p.type === tp) n++; });
    h += '<option value="' + esc(tp) + '">' + esc(tp) + '（' + n + '）</option>';
  });
  return h;
}
function battleWorkHtml(ix){
  var pool = battlePoolCache(), f = battleCampFilter(ix);
  var base = pool.filter(function(p){ return !f.cat || p.type === f.cat; });
  var works = [];
  base.forEach(function(p){ if(p.work && works.indexOf(p.work) < 0) works.push(p.work); });
  var h = '<option value="">全部 IP（' + base.length + '）</option>';
  works.forEach(function(w){
    var n = 0;
    base.forEach(function(p){ if(p.work === w) n++; });
    h += '<option value="' + esc(w) + '">' + esc(w) + '（' + n + '）</option>';
  });
  return h;
}
/* 刷这一边：两个下拉 + 候选计数。改哪一维都只动自己这边，不重绘营地列表。 */
function battleFilterSync(ix){
  var f = battleCampFilter(ix);
  var catsel = document.querySelector('.bt-cat[data-camp="' + ix + '"]');
  if(catsel){
    catsel.innerHTML = battleTypeHtml(ix);
    catsel.value = f.cat;
    /* 换书后旧分类不存在了，把状态拉回「全部」，免得界面显示与筛选口径不一致 */
    if(catsel.value !== f.cat) f.cat = catsel.value || '';
  }
  var wsel = document.querySelector('.bt-work[data-camp="' + ix + '"]');
  if(wsel){
    wsel.innerHTML = battleWorkHtml(ix);
    wsel.value = f.work;
    if(wsel.value !== f.work) f.work = wsel.value || '';
  }
  var info = document.querySelector('.bt-cat-info[data-camp="' + ix + '"]');
  var n = battleCands(ix).length;
  if(info) info.textContent = n ? ('候选 ' + n + ' 个') : '没有匹配的单位';
}
/* 整页对齐：每个阵营的两个下拉都刷一遍（只在整块重绘后调用） */
function battleCatSync(st){
  var n = st && st.camps ? st.camps.length : 0;
  battleCampFilterFit(n);
  for(var ix=0; ix<n; ix++) battleFilterSync(ix);
  var wbEl = $('bt-wb');
  if(wbEl){
    var wb = '';
    try{ wb = (ZB.meta() || {}).worldbook || ''; }catch(e){ wb = ''; }
    wbEl.textContent = wb || '未载入';
  }
}
/* 选择窗（v4.1.0）：单位名不许手打，点行里的只读字段就开这个窗挑一个。
   窗挂在 body 上，整块重绘营地列表不会把它冲掉；窗内搜索词只活这一次打开。 */
var BT_PICK = { camp: -1, row: -1, find: '' };
function battlePickIsOpen(){
  var box = $('bt-pick');
  return !!(box && box.classList.contains('on'));
}
function battlePickBox(){
  var box = $('bt-pick');
  if(box) return box;
  box = document.createElement('div');
  box.id = 'bt-pick';
  box.setAttribute('aria-hidden', 'true');
  box.innerHTML = '<div class="bpk-mask"></div>'
    + '<div class="bpk-box" role="dialog" aria-modal="true" aria-label="选择单位">'
    + '<div class="bpk-hd"><b>选择单位</b><span class="dim bpk-camp"></span><span class="sp"></span>'
    + '<button class="btn mini bpk-x" title="关闭">×</button></div>'
    + '<input class="inp bpk-find" placeholder="搜名字 / IP / 类型（拼音也行）" aria-label="搜索候选单位">'
    + '<div class="bpk-list"></div>'
    + '</div>';
  document.body.appendChild(box);
  box.querySelector('.bpk-mask').addEventListener('click', battlePickClose);
  box.querySelector('.bpk-x').addEventListener('click', battlePickClose);
  box.querySelector('.bpk-find').addEventListener('input', function(){
    BT_PICK.find = this.value || '';
    battlePickList();
  });
  box.querySelector('.bpk-list').addEventListener('click', function(e){
    var row = e.target && e.target.closest ? e.target.closest('.bpk-row') : null;
    if(row) battlePickTake(row.getAttribute('data-name'));
  });
  /* 窗开着时 Esc 先关窗——不能一路冒到「Esc 切全屏」上去 */
  document.addEventListener('keydown', function(e){
    if(e.key !== 'Escape' && e.keyCode !== 27) return;
    if(!battlePickIsOpen()) return;
    e.preventDefault();
    e.stopPropagation();
    battlePickClose();
  }, true);
  return box;
}
function battlePickList(){
  var box = $('bt-pick');
  if(!box || BT_PICK.camp < 0) return;
  var list = battleCands(BT_PICK.camp, BT_PICK.find).slice(0, 400);
  var body = box.querySelector('.bpk-list');
  if(!list.length){
    body.innerHTML = '<div class="bpk-empty">这一边按当前的类型 / IP 筛不出单位</div>';
    return;
  }
  var h = '';
  list.forEach(function(p){
    var tag = [];
    if(p.type) tag.push(p.type);
    if(p.work) tag.push(p.work);
    h += '<button class="bpk-row" data-name="' + esc(p.name) + '">'
      + '<span class="bpk-n">' + esc(p.name) + '</span>'
      + '<span class="bpk-t">' + esc(tag.join(' · ')) + '</span>'
      + '</button>';
  });
  body.innerHTML = h;
}
function battlePickOpen(ix, ri){
  var box = battlePickBox();
  var f = battleCampFilter(ix);
  BT_PICK.camp = Number(ix) || 0;
  BT_PICK.row = ri == null ? -1 : Number(ri);
  BT_PICK.find = '';
  var who = box.querySelector('.bpk-camp');
  if(who){
    var tag = [];
    if(f.cat) tag.push(f.cat);
    if(f.work) tag.push(f.work);
    who.textContent = '第 ' + (BT_PICK.camp + 1) + ' 阵营' + (tag.length ? ' · ' + tag.join(' · ') : '');
  }
  var find = box.querySelector('.bpk-find');
  if(find) find.value = '';
  battlePickList();
  box.classList.add('on');
  box.setAttribute('aria-hidden', 'false');
  if(find) find.focus();
}
function battlePickClose(){
  var box = $('bt-pick');
  if(box){
    box.classList.remove('on');
    box.setAttribute('aria-hidden', 'true');
  }
  BT_PICK.camp = -1; BT_PICK.row = -1; BT_PICK.find = '';
}
function battlePickTake(name){
  var ix = BT_PICK.camp, ri = BT_PICK.row, r = null;
  if(ix < 0 || !name){ battlePickClose(); return; }
  try{
    if(ri >= 0) r = ZB.battle.setRow(ix, ri, { name: name });
    else {
      /* 「＋ 添加」没有现成行：先让引擎补一行默认单位，再把名字换掉 */
      r = ZB.battle.addRow(ix);
      if(r && r.ok !== false && r.state && r.state.camps && r.state.camps[ix]){
        var n = r.state.camps[ix].rows.length - 1;
        if(n >= 0) r = ZB.battle.setRow(ix, n, { name: name });
      }
    }
  }catch(e){ battlePickClose(); toast('选单位失败：' + e.message, 'err'); return; }
  battlePickClose();
  if(r && r.ok === false) toast(r.msg || '选单位失败', 'err');
  renderBattle();
}


function renderBattle(){
  var st = null;
  try{ st = ZB.battle.state(); }catch(e){ st = null; }
  var box = $('battle-camps');
  if(!box) return;
  if(!st){
    box.innerHTML = '<div class="note">对战接口没就绪：引擎还是旧版。</div>';
    return;
  }
  /* 各阵营的分类与搜索词先对齐到实际阵营数，重绘时才有值可填 */
  battleCampFilterFit(st.camps.length);
  var h = '';
  st.camps.forEach(function(c, ix){
    var f = battleCampFilter(ix);
    h += '<div class="camp' + (ix ? ' foe' : '') + '">';
    h += '<div class="camp-hd">'
      + '<input class="inp bt-name" data-camp="' + ix + '" maxlength="24" aria-label="阵营名" value="' + esc(c.name) + '">'
      + '<span class="camp-meta">' + c.rows.length + ' 类 / ' + c.count + ' 个</span>'
      + '<span class="sp"></span>'
      + (st.camps.length > 2 ? '<button class="btn mini bt-delcamp" data-camp="' + ix + '" title="删掉这个阵营">×</button>' : '')
      + '</div>';
    h += '<div class="camp-stat">战力 <b>' + c.power + '</b> · 估值 <b>' + btMoney(c.value) + '</b> CR</div>';
    h += '<div class="camp-rows">';
    c.rows.forEach(function(r, ri){
      h += '<div class="camp-row">'
        + '<input class="inp bt-q" data-camp="' + ix + '" data-row="' + ri + '" readonly'
        + ' title="点这里选单位" aria-label="第 ' + (ix + 1) + ' 阵营单位（点开选择）"'
        + ' placeholder="点这里选单位" value="' + esc(r.name || '') + '">'
        + '<input class="inp bt-qty" type="number" min="1" max="9999" data-camp="' + ix + '" data-row="' + ri
        + '" aria-label="该单位数量" value="' + r.qty + '">'
        + '<span class="dim cr-info">'
        + (r.missing ? '世界书里查不到' : '战力 ' + (r.power * r.qty) + ' · ' + btMoney(r.price * r.qty) + ' CR')
        + '</span>'
        + '<button class="btn mini bt-delrow" data-camp="' + ix + '" data-row="' + ri + '" title="从这一边移除">×</button>'
        + '</div>';
    });
    if(!c.rows.length) h += '<div class="camp-empty">该阵营尚未配置参战单位。</div>';
    h += '</div>';
    /* 类型 / IP / 加一个：三个动作同一行，贴在阵营卡底部；改了只刷这一边 */
    h += '<div class="camp-add">'
      + '<select class="sel bt-cat" data-camp="' + ix + '" aria-label="第 ' + (ix + 1) + ' 阵营的类型分类"></select>'
      + '<select class="sel bt-work" data-camp="' + ix + '" aria-label="第 ' + (ix + 1) + ' 阵营的 IP 分类"></select>'
      + '<button class="btn mini bt-addunit" data-camp="' + ix + '" title="在悬浮窗里挑一个单位放进这一边">＋ 添加</button>'
      + '<span class="dim bt-cat-info" data-camp="' + ix + '"></span>'
      + '</div>';
    h += '</div>';
  });
  box.innerHTML = h;
  /* 每一边的分类下拉与候选表按它自己的分类 + 搜索词重建 */
  battleCatSync(st);
  /* 战力天平：阵营 1 是「我方」，其余合计算「敌方」；两边都空时对半分 */
  var lp = 0, rp = 0;
  st.camps.forEach(function(c, ix){
    var v = Math.max(0, Number(c.power) || 0);
    if(ix) rp += v; else lp += v;
  });
  var share = (lp + rp) > 0 ? Math.round(lp / (lp + rp) * 100) : 50;
  if($('bs-l')) $('bs-l').style.width = share + '%';
  if($('bs-r')) $('bs-r').style.width = (100 - share) + '%';
  $('battle-sum').textContent = st.camps.length + ' 个阵营 · ' + st.count + ' 个单位 · 战力合计 ' + st.power;
  var go = $('btn-battle-go');
  go.disabled = !st.ready;
  go.title = st.ready ? '把阵容拼成文案填进输入框并发出去' : st.why;
  $('battle-why').textContent = st.ready ? '' : st.why;
}

function battleTplPreview(){
  var ta = $('battle-tpl'), pre = $('battle-tpl-prev');
  if(!ta || !pre) return;
  var txt;
  try{ txt = ZB.battle.fill(ta.value, ZB.battle.state()); }
  catch(e){ txt = '预览失败：' + (e && e.message ? e.message : e); }
  pre.textContent = txt || '（文案是空的，发出去只有一句空话）';
}

function battleTplOpen(open){
  var box = $('battle-tpl-box');
  if(!box) return;
  box.style.display = open ? '' : 'none';
  if(open){
    var ta = $('battle-tpl');
    if(ta) ta.value = ZB.battle.tpl();
    battleTplPreview();
  }
}

function bindBattle(){
  var wrap = $('battle-camps');
  if(!wrap) return;

  wrap.addEventListener('change', function(e){
    var t = e.target;
    if(!t || !t.dataset || t.dataset.camp == null) return;
    var ix = Number(t.dataset.camp), ri = Number(t.dataset.row);
    if(!(ix >= 0)) return;
    /* 类型 / IP：只刷这一边的两个下拉与候选计数，不整块重绘（旁边的数量框会丢焦点） */
    if(t.classList.contains('bt-cat') || t.classList.contains('bt-work')){
      var f = battleCampFilter(ix);
      if(t.classList.contains('bt-cat')) f.cat = t.value || '';
      else f.work = t.value || '';
      battleFilterSync(ix);
      return;
    }
    var r = null;
    try{
      if(t.classList.contains('bt-name')) r = ZB.battle.rename(ix, t.value);
      else if(t.classList.contains('bt-qty')) r = ZB.battle.setRow(ix, ri, { qty: t.value });
      else return;
    }catch(err){ toast('保存失败：' + err.message, 'err'); return; }
    if(r && r.ok === false) toast(r.msg || '保存失败', 'err');
    renderBattle();
  });

  /* 行里的单位名是只读的：点一下（或聚焦后按回车/空格）开选择窗 */
  wrap.addEventListener('click', function(e){
    var q = e.target && e.target.closest ? e.target.closest('input.bt-q[data-camp]') : null;
    if(q) battlePickOpen(Number(q.dataset.camp), Number(q.dataset.row));
  });
  wrap.addEventListener('keydown', function(e){
    var q = e.target;
    if(!q || !q.classList || !q.classList.contains('bt-q')) return;
    if(e.key !== 'Enter' && e.key !== ' ' && e.keyCode !== 13 && e.keyCode !== 32) return;
    e.preventDefault();
    battlePickOpen(Number(q.dataset.camp), Number(q.dataset.row));
  });

  wrap.addEventListener('click', function(e){
    var t = e.target && e.target.closest ? e.target.closest('button') : null;
    if(!t) return;
    var ix = Number(t.dataset.camp), ri = Number(t.dataset.row);
    var r = null;
    try{
      if(t.classList.contains('bt-addunit')){ battlePickOpen(ix, -1); return; }
      else if(t.classList.contains('bt-delrow')) r = ZB.battle.delRow(ix, ri);
      else if(t.classList.contains('bt-delcamp')) r = ZB.battle.delCamp(ix);
      else return;
    }catch(err){ toast('操作失败：' + err.message, 'err'); return; }
    if(r && r.ok === false) toast(r.msg || '操作失败', 'err');
    renderBattle();
  });

  $('btn-battle-addcamp').addEventListener('click', function(){
    var r = null;
    try{ r = ZB.battle.addCamp(); }catch(e){ toast('加阵营失败：' + e.message, 'err'); return; }
    if(r && r.ok === false) toast(r.msg || '加不了阵营', 'err');
    renderBattle();
  });

  $('btn-battle-clear').addEventListener('click', async function(){
    if(!await dlgConfirm('清空当前阵容？阵营名和成员都会回到初始的两个空阵营。')) return;
    try{ ZB.battle.clear(); }catch(e){ toast('清空失败：' + e.message, 'err'); }
    renderBattle();
  });

  $('btn-battle-go').addEventListener('click', async function(){
    var r = null;
    try{ r = await ZB.battle.send(); }
    catch(e){ toast('对战发送失败：' + e.message, 'err'); return; }
    if(!r || !r.ok){ toast((r && r.msg) || '对战发送失败', 'err'); return; }
    toast('对战推演已发出（' + (r.sent && r.sent.via === 'ui' ? '输入框' : '接口') + '）', 'ok');
  });

  $('btn-battle-tpl').addEventListener('click', function(){
    battleTplOpen($('battle-tpl-box').style.display === 'none');
  });
  $('battle-tpl').addEventListener('input', battleTplPreview);
  $('btn-battle-tpl-save').addEventListener('click', function(){
    var ta = $('battle-tpl');
    if(!ta) return;
    try{
      var v = ZB.battle.setText(ta.value);
      ta.value = v;
      battleTplPreview();
      toast(ta.value.trim() === String(ZB.battle.defaultText()).trim() ? '已恢复默认文案' : '对战文案已保存', 'ok');
    }catch(e){ toast('保存失败：' + e.message, 'err'); }
  });
  $('btn-battle-tpl-reset').addEventListener('click', function(){
    var ta = $('battle-tpl');
    if(!ta) return;
    try{
      ZB.battle.setText('');
      ta.value = ZB.battle.tpl();
      battleTplPreview();
      toast('已恢复默认文案', 'ok');
    }catch(e){ toast('恢复失败：' + e.message, 'err'); }
  });
  $('btn-battle-tpl-close').addEventListener('click', function(){ battleTplOpen(false); });
}
