/* ---------- 数据库选择（结算校验页，v3.13.0 起可多选） ----------
   候选只有一类：**当前全局世界书**（getGlobalWorldbookNames()）。
   结算校验读的是全局世界书里的单位条目，把角色绑定书 / 聊天书也列进来，
   等于允许用户挑一本这里根本不该读的书；选完还会覆盖 settings.worldbooks，
   下次启动按那几本去找，越选越偏。所以这里不再有第二组、也不再有「全部」兜底。

   多选的含义是**合成一个库**：勾中的书全部载入，单位合并成一个索引。
   顺序有意义——同名单位以先勾的书为准，所以勾中的行上带序号。 */
var WBP_PICK = [];
var WBP_REC_RE = /【单位数据库】/;
var WBP_CORE_RE = /【单位数据库】\s*核心/;

function wbpRank(name){
  var s = String(name || '');
  if(WBP_CORE_RE.test(s)) return 2;
  if(WBP_REC_RE.test(s)) return 1;
  return 0;
}

function wbpSelected(){
  var out = [];
  WBP_PICK.forEach(function(n){ if(n && out.indexOf(n) < 0) out.push(n); });
  return out;
}

function fillWbPick(notice){
  var box = $('wb-pick'), cnt = $('wb-count');
  if(!box) return;
  var src = null;
  try{ src = ZB.sources ? ZB.sources() : null; }catch(e){ src = null; }
  if(!src){
    box.innerHTML = '<div class="dim" style="font-size:10px">（读不到世界书列表）</div>';
    if(cnt) cnt.textContent = '已选 0 本';
    return;
  }
  var glob = (src.global || []).slice();
  /* 勾选状态以上次的选择为准，但只留下此刻还在候选里的书；
     第一次进来（或选中的全没了）就用当前载入的那几本。 */
  var keep = wbpSelected().filter(function(n){ return glob.indexOf(n) >= 0; });
  if(!keep.length){
    keep = (src.currentList && src.currentList.length ? src.currentList : [src.current || ''])
      .filter(function(n){ return n && glob.indexOf(n) >= 0; });
  }
  WBP_PICK = keep;

  if(!glob.length){
    /* 全局世界书一本都没有：不退回全量，如实说清楚。
       退回全量正是「越选越偏」的老毛病。 */
    box.innerHTML = '<div class="dim" style="font-size:10px">（没有全局世界书）</div>';
    if(cnt) cnt.textContent = '已选 0 本';
    return;
  }

  /* 排序优先级：【单位数据库】核心置顶 → 其余含【单位数据库】的推荐书 → 其他全局世界书（同级保原序） */
  var ordered = glob.map(function(n, idx){
    return { name: n, idx: idx, rank: wbpRank(n) };
  }).sort(function(a, b){
    if(a.rank !== b.rank) return b.rank - a.rank;
    return a.idx - b.idx;
  });

  box.innerHTML = ordered.map(function(item){
    var n = item.name;
    var at = WBP_PICK.indexOf(n);
    var on = at >= 0;
    var isCore = item.rank >= 2;
    var isRec = item.rank >= 1;
    var hint = on ? '已勾选第 ' + (at + 1) + ' 本，点一下取消' : '点一下勾上';
    if(isCore) hint += '（核心单位数据库）';
    else if(isRec) hint += '（推荐单位数据库）';
    return '<button class="chip wb-row' + (on ? ' on' : '') + (isCore ? ' is-core' : '') + '" type="button" data-wb="' + esc(n) + '"'
      + ' aria-pressed="' + (on ? 'true' : 'false') + '" title="' + esc(hint) + '">'
      + '<span class="wb-n">' + (on ? (at + 1) : '·') + '</span>'
      + '<span class="wb-t">' + esc(n) + '</span>'
      + (isCore ? '<span class="chip wb-core">CORE</span>' : '')
      + (isRec ? '<span class="chip acc" style="flex:0 0 auto">推荐</span>' : '')
      + '</button>';
  }).join('');

  if(cnt) cnt.textContent = '已选 ' + WBP_PICK.length + ' 本';
  var rcb = $('wb-recruit-auto');
  if(rcb && ZB.recruitWb && ZB.recruitWb.auto){
    try{ rcb.checked = !!ZB.recruitWb.auto(); }catch(e){ swallow('noisy', '读取招募世界书开关', e); }
  }
  if(notice) toast('拉到 ' + glob.length + ' 本全局世界书');
}

function bindWbPick(){
  var box = $('wb-pick'), btnL = $('btn-wb-load'), btnP = $('btn-wb-pull');
  var rcb = $('wb-recruit-auto'), btnRS = $('btn-wb-recruit-sync');
  if(rcb) rcb.addEventListener('change', function(){
    if(!ZB.recruitWb || !ZB.recruitWb.auto) return;
    var on = !!ZB.recruitWb.auto(rcb.checked);
    toast(on ? '已开启：未招募单位默认全关，招募/抽奖即开对应条目' : '已关闭：招募不再自动改写世界书单位条目开关', 'ok');
  });
  if(btnRS) btnRS.addEventListener('click', async function(){
    if(!ZB.recruitWb || !ZB.recruitWb.sync) return;
    btnRS.disabled = true;
    var oldT = btnRS.textContent;
    btnRS.textContent = '同步中…';
    var r;
    try{ r = await ZB.recruitWb.sync({ force: true }); }
    catch(e){ r = { ok: false, msg: String(e && e.message ? e.message : e) }; }
    btnRS.disabled = false;
    btnRS.textContent = oldT;
    if(!r || !r.ok){ toast((r && r.msg) || '同步失败', 'err'); return; }
    toast('已同步世界书单位条目：开启 ' + fmt(r.on || 0) + ' / 共 ' + fmt(r.total || 0) + ' 条', 'ok');
  });
  if(btnP) btnP.addEventListener('click', function(){ fillWbPick(true); });
  /* 点一下勾上、再点一下取消；真正的载入交给「载入」按钮——
     多选时没法「选中即生效」，一次点击只是改勾选。 */
  if(box) box.addEventListener('click', function(ev){
    var b = ev.target && ev.target.closest ? ev.target.closest('[data-wb]') : null;
    if(!b) return;
    var name = b.getAttribute('data-wb') || '';
    if(!name) return;
    var at = WBP_PICK.indexOf(name);
    if(at >= 0) WBP_PICK.splice(at, 1);
    else WBP_PICK.push(name);
    fillWbPick(false);
  });
  if(!btnL) return;
  btnL.addEventListener('click', async function(){
    var names = wbpSelected();
    if(!names.length){ toast('先勾一本世界书', 'err'); return; }
    btnL.disabled = true;
    var old = btnL.textContent;
    btnL.textContent = '载入中…';
    var r;
    try{ r = await ZB.switchWorldbook(names); }
    catch(e){ r = { ok:false, error:String(e && e.message ? e.message : e) }; }
    btnL.disabled = false;
    btnL.textContent = old;
    if(!r || !r.ok){
      toast('载入失败：' + ((r && r.error) || '未知错误'), 'err');
      fillWbPick(false);
      return;
    }
    var label = names.length > 1 ? names.length + ' 本' : '「' + names[0] + '」';
    toast(r.unchanged ? '已经是这几本了' : '已载入 ' + label + '：' + fmt(r.meta.unitCount) + ' 条单位', 'ok');
    try{ startPanes(); }catch(e){ swallow('noisy', '刷新界面', e); }
    try{ fillWbPick(false); }catch(e){ swallow('noisy', '刷新界面', e); }
    $('checkout').innerHTML = '';
  });
}

/* ---------- AI 分类 ---------- */
function fmtTime(ts){
  if(!ts) return '—';
  var d = new Date(ts);
  var p = function(n){ return n < 10 ? '0' + n : '' + n; };
  return (d.getMonth()+1) + '/' + d.getDate() + ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
}

function renderClass(){
  var sel = $('cl-mode'), btn = $('btn-cl-run'), clr = $('btn-cl-clear');
  if(!sel) return;
  var st;
  try{ st = ZB.classify.state(); }catch(e){ st = null; }
  if(!st){ $('cl-stat').textContent = '—'; return; }
  if(document.activeElement !== sel) sel.value = st.mode;

  var txt;
  if(!st.available){
    txt = st.mode === 'ai' ? '这本书还没做过 AI 分类'
        : (st.mode === 'file' ? '这本书还没导入分类文件' : '当前用内建分类');
  }else{
    txt = (st.mode === 'file' ? '文件导入 · ' : '') +
      '已分类 ' + fmt(st.units) + ' 个名字 · ' + st.workCount + ' 部作品' +
      (st.unknown ? ' · 未识别 ' + st.unknown : '') +
      ' · ' + fmtTime(st.at);
    if(st.covered < st.total) txt += ' · 本书命中 ' + st.covered + '/' + st.total;
  }
  $('cl-stat').textContent = txt;

  var fm = $('cl-file-mark');
  if(fm){
    fm.textContent = st.fileName ? '文件：' + st.fileName : '未导入文件';
    fm.className = 'led' + (st.fileAvailable ? ' on' : '');
    fm.title = st.fileAvailable ? '这本书已有导入的分类结果' : '这本书还没有导入过分类文件';
  }

  var note = $('cl-note');
  if(note){
    if(st.available && st.covered < st.total){
      note.style.display = '';
      note.innerHTML = klIcon('triangle-alert', 'kl-inline') + '这本书里有 <b>' + (st.total - st.covered) + '</b> 个单位的名字不在分类结果里' +
        (st.mode === 'file'
          ? '（文件里没写，先按内建作品名显示；补进文件再导入一次即可）'
          : '（可能改过书），建议重跑一次 AI 解析。') +
        '例：' + esc(st.missingSample.slice(0,6).join('、'));
    }else{
      note.style.display = 'none';
      note.innerHTML = '';
    }
  }

  var box = $('cl-works');
  if(box){
    if(!st.available){ box.innerHTML = ''; }
    else box.innerHTML = st.works.map(function(w){
      return '<span class="tag' + (w === '未识别' ? '' : ' ok') + '">' + esc(w) + '</span>';
    }).join('');
  }
  if(btn) btn.disabled = false;
  if(clr) clr.disabled = !st.available;

  var mark = $('cl-prompt-mark');
  if(mark){
    mark.textContent = window.__clPromptCustom ? '自定义' : '内置默认';
    mark.className = 'led' + (window.__clPromptCustom ? ' on' : '');
  }
  renderClassLog();
}

function renderClassLog(){
  var box = $('cl-log');
  if(!box) return;
  var list = [];
  try{ list = ZB.classify.log() || []; }catch(e){ list = []; }
  if(!list.length){
    box.innerHTML = '<div class="empty">还没有解析记录。</div>';
    return;
  }
  box.innerHTML = list.map(function(e){
    var badge = e.ok ? '<span class="tag ok">成功</span>' : '<span class="tag bad">失败</span>';
    var body = e.ok
      ? '分类 ' + fmt(e.units) + ' 个名字 · ' + (e.workCount || 0) + ' 部作品' +
        (e.unknown ? '　·　未识别 ' + e.unknown : '') +
        (e.dropped ? '　·　丢弃 ' + e.dropped : '') +
        (e.conflicts ? '　·　重名 ' + e.conflicts : '') +
        (e.works && e.works.length ? '<br><span class="dim">' + esc(e.works.join('、')) + '</span>' : '')
      : esc(e.error || '未知错误');
    var meta = [fmtTime(e.ts)];
    if(e.kind === 'file'){
      meta.push('文件导入');
      if(e.file) meta.push(e.file);
    }else if(e.model) meta.push(e.model);
    if(e.names) meta.push(e.names + ' 条名字');
    if(e.prompt) meta.push(e.prompt === 'custom' ? '自定义提示词' : '默认提示词');
    if(e.elapsed) meta.push((e.elapsed / 1000).toFixed(1) + 's');
    return '<div class="item">'
      + '<div class="item-hd"><b>' + badge + '</b><span class="dim">' + esc(meta.join(' · ')) + '</span></div>'
      + '<div class="item-bd">' + body + '</div>'
      + '</div>';
  }).join('');
}

function renderClassPrompt(){
  var ta = $('cl-prompt');
  if(!ta) return;
  var dft = '';
  try{ dft = ZB.classify.defaultPrompt(); }catch(e){ dft = ''; }
  var cur = '';
  try{
    var s = ZB.settings ? ZB.settings() : null;
    cur = (s && s.classify && typeof s.classify.prompt === 'string') ? s.classify.prompt : '';
  }catch(e){ cur = ''; }
  window.__clPromptCustom = !!cur.trim();
  ta.value = cur.trim() ? cur : dft;
  ta.dataset.dirty = '';
}

function bindClass(){
  var sel = $('cl-mode'), btn = $('btn-cl-run'), clr = $('btn-cl-clear');
  if(sel) sel.addEventListener('change', async function(){
    var r;
    try{ r = await ZB.classify.mode(sel.value); }
    catch(e){ r = { ok:false, error:String(e && e.message ? e.message : e) }; }
    if(!r || !r.ok){
      toast((r && r.error) || '切换失败', 'err');
      renderClass();
      return;
    }
    var label = r.mode === 'ai' ? 'AI 分类' : (r.mode === 'file' ? '文件导入' : '内建分类');
    toast(r.rebuilt ? '已切到' + label : '分类方式已记住', 'ok');
    try{ startPanes(); }catch(e){ swallow('noisy', '刷新界面', e); }
    renderClass();
  });

  if(clr) clr.addEventListener('click', async function(){
    if(!await dlgConfirm('清除这本书的分类结果？\nAI 解析和文件导入的结果会一起删掉，分类方式退回内建。')) return;
    clr.disabled = true;
    try{ await ZB.classify.clear(); }catch(e){ swallow('user', '用户操作', e); }
    clr.disabled = false;
    toast('已清除', 'ok');
    try{ startPanes(); }catch(e){ swallow('noisy', '刷新界面', e); }
    renderClass();
  });

  /* 导入分类文件 */
  var fin = $('cl-file'), fbtn = $('btn-cl-import');
  if(fbtn && fin){
    fbtn.addEventListener('click', function(){
      fin.value = '';   // 允许重复导入同一个文件
      fin.click();
    });
    fin.addEventListener('change', function(){
      var f = fin.files && fin.files[0];
      if(!f) return;
      var old = fbtn.textContent;
      fbtn.disabled = true;
      fbtn.textContent = '读取中…';
      readClassFile(f, async function(text, err){
        fbtn.disabled = false;
        fbtn.textContent = old;
        if(err){ toast('读取文件失败：' + err, 'err'); return; }
        var r;
        try{ r = await ZB.classify.importFile(text, f.name); }
        catch(e){ r = { ok:false, error:String(e && e.message ? e.message : e) }; }
        if(!r || !r.ok){
          toast('导入失败：' + ((r && r.error) || '未知错误'), 'err');
          renderClass();
          return;
        }
        var msg = '已导入 ' + fmt(r.units) + ' 个名字 / ' + r.workCount + ' 部作品';
        if(r.dropped) msg += '，' + r.dropped + ' 个名字对不上已丢弃';
        if(r.conflicts) msg += '，' + r.conflicts + ' 个重名取了先出现的';
        toast(msg, 'ok');
        if(r.errors && r.errors.length) toast(r.errors[0], 'err');
        try{ startPanes(); }catch(e){ swallow('noisy', '刷新界面', e); }
        renderClass();
      });
    });
  }

  /* 分类文件模板 */
  var tplbox = $('cl-tpl-box'), tplbtn = $('btn-cl-tpl'), tplta = $('cl-tpl'), tplkind = $('cl-tpl-kind');
  function fillTpl(){
    if(!tplta) return;
    var kind = tplkind ? tplkind.value : 'csv';
    try{ tplta.value = ZB.classify.template(kind); }catch(e){ tplta.value = ''; }
  }
  if(tplbtn && tplbox){
    tplbtn.addEventListener('click', function(){
      var open = tplbox.style.display !== 'none';
      tplbox.style.display = open ? 'none' : '';
      if(!open) fillTpl();
    });
  }
  if(tplkind) tplkind.addEventListener('change', fillTpl);
  if($('btn-cl-tpl-copy')) $('btn-cl-tpl-copy').addEventListener('click', function(){
    copyText(tplta ? tplta.value : '', function(ok){
      toast(ok ? '模板已复制到剪贴板' : '复制失败，请手动选中复制', ok ? 'ok' : 'err');
    });
  });
  if($('btn-cl-tpl-dl')) $('btn-cl-tpl-dl').addEventListener('click', function(){
    var kind = tplkind ? tplkind.value : 'csv';
    var v = tplta ? tplta.value : '';
    // CSV 补个 BOM：中文 Windows 上双击用 Excel 打开才不会整片乱码
    if(kind !== 'json' && v && v.charCodeAt(0) !== 0xFEFF) v = '\uFEFF' + v;
    var ok = false;
    try{
      var blob = new Blob([v], { type: kind === 'json' ? 'application/json' : 'text/csv;charset=utf-8' });
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url;
      a.download = '分类文件模板.' + kind;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(function(){ URL.revokeObjectURL(url); }, 1500);
      ok = true;
    }catch(e){ ok = false; }
    if(!ok) copyText(v, function(c){
      toast(c ? '下载被浏览器拦下，模板已复制到剪贴板' : '下载失败', c ? 'ok' : 'err');
    });
  });

  /* 提示词编辑 */
  var pbox = $('cl-prompt-box'), pbtn = $('btn-cl-prompt'), pta = $('cl-prompt');
  if(pbtn && pbox){
    pbtn.addEventListener('click', function(){
      var open = pbox.style.display !== 'none';
      pbox.style.display = open ? 'none' : '';
      if(!open) renderClassPrompt();
    });
  }
  if($('btn-cl-prompt-save')) $('btn-cl-prompt-save').addEventListener('click', function(){
    var v = pta ? pta.value : '';
    var r;
    try{ r = ZB.classify.setPrompt(v); }catch(e){ r = { ok:false, error:String(e && e.message ? e.message : e) }; }
    if(!r || !r.ok){ toast('保存失败', 'err'); return; }
    toast(r.custom ? '提示词已保存（下次解析生效）' : '已恢复内置提示词', 'ok');
    renderClassPrompt();
    renderClass();
  });
  if($('btn-cl-prompt-reset')) $('btn-cl-prompt-reset').addEventListener('click', function(){
    try{ ZB.classify.setPrompt(''); }catch(e){ swallow('user', '用户操作', e); }
    toast('已恢复内置提示词', 'ok');
    renderClassPrompt();
    renderClass();
  });

  if($('btn-cl-log-clear')) $('btn-cl-log-clear').addEventListener('click', async function(){
    if(!await dlgConfirm('清空全部解析记录？')) return;
    try{ ZB.classify.log(true); }catch(e){ swallow('user', '用户操作', e); }
    renderClassLog();
    toast('记录已清空', 'ok');
  });

  if(btn) btn.addEventListener('click', async function(){
    var n = 0;
    try{ n = ZB.classify.state().total || 0; }catch(e){ swallow('user', '用户操作', e); }
    if(!await dlgConfirm('把这本书的 ' + (n || '全部') + ' 个单位名一次性发给副模型做分类？\n只发名字、不发正文，但会有一次较大的请求，耗时取决于模型速度。')) return;
    btn.disabled = true;
    var old = btn.textContent;
    btn.textContent = '解析中…';
    var r;
    try{ r = await ZB.classify.run({}); }
    catch(e){ r = { ok:false, error:String(e && e.message ? e.message : e) }; }
    btn.disabled = false;
    btn.textContent = old;
    if(!r || !r.ok){ toast('分类失败：' + ((r && r.error) || '未知错误'), 'err'); renderClass(); return; }
    toast('分类完成：' + fmt(r.units) + ' 个名字 / ' + r.workCount + ' 部作品' +
      (r.unknown ? '（未识别 ' + r.unknown + '）' : ''), 'ok');
    if(r.errors && r.errors.length) toast(r.errors[0], 'err');
    try{ startPanes(); }catch(e){ swallow('noisy', '刷新界面', e); }
    renderClass();
  });
}

/* ---------- 幸运抽奖 ---------- */
function renderLucky(r){
  var box = $('luckyout');
  if(!box) return;
  if(!r){
    box.innerHTML = '';
    return;
  }
  if(!r.ok){
    box.innerHTML = '<div class="luck err">'
      + '<span class="lk-tag">未响应</span>'
      + '<span class="lk-meta">' + esc(r.msg || r.error || '信标投放失败') + '</span>'
      + '</div>';
    return;
  }
  var u = r.unit || {};
  var form = (u.form && u.form !== '原版') ? '（' + u.form + '）' : '';
  var meta = [u.work, u.type].filter(Boolean).join(' · ');
  var sent = (r.sent && r.sent.ok)
    ? '已填入输入框（不自动发送）'
    : '已锁定并入账（未自动发送）';
  box.innerHTML = '<div class="luck">'
    + '<span class="lk-tag">信标锁定</span>'
    + '<span class="lk-name">' + esc(u.name || '') + form + '</span>'
    + '<span class="lk-meta">' + esc(meta) + (u.price != null ? ' · 标价 ' + fmt(u.price) + ' CR' : '') + '</span>'
    + '<span class="lk-sent">' + esc(sent) + '</span>'
    + '</div>';
}

async function doLucky(){
  var btn = $('btn-lucky');
  if(!btn || btn.disabled) return;
  var old = btn.innerHTML;
  btn.disabled = true;
  btn.innerHTML = (window.ZBMoments ? window.ZBMoments.loaderHtml('orbit-pair', 15) + ' ' : '') + '信标校准中…';
  var r;
  try{ r = await ZB.luckySend(); }
  catch(e){ r = { ok:false, msg:String(e && e.message ? e.message : e) }; }
  btn.disabled = false;
  btn.innerHTML = old;
  renderLucky(r);
  if(!r || !r.ok){
    toast((r && (r.msg || r.error)) || '信标投放失败', 'err');
    return;
  }
  try{ refreshCash(); }catch(e){ swallow('noisy', '刷新界面', e); }
  toast('信标锁定「' + r.unit.name + '」' + (r.sent && r.sent.ok ? '（已填入输入框）' : ''), 'ok');
  try{ if(state.pane === 'p-roster') renderRoster(); }catch(e){ swallow('noisy', '刷新界面', e); }
}

$('btn-verify').addEventListener('click', function(){
  var r;
  try{ r = ZB.verify(); }
  catch(e){
    var d = null;
    try{ d = ZB.diagnose ? ZB.diagnose() : null; }catch(e2){ swallow('noisy', '读取诊断', e2); }
    $('checkout').innerHTML = '<div class="note err">索引未就绪，无法校验<br><br>'
      + esc(e.message) + (d && d.lastError ? '<br><br>底层原因：' + esc(d.lastError) : '')
      + '</div>';
    return;
  }
  var h = '';
  h += '<div class="note '+(r.pass?'ok':'err')+'">'+(r.pass ? '校验通过 · 未发现异常' : '发现 '+r.issues.length+' 项异常')+'</div>';
  h += '<div class="statbar">'+
    '<div><span>在役单位</span><b>'+fmt(r.count)+'</b></div>'+
    '<div><span>标价合计</span><b>'+fmt(r.cost)+'</b></div>'+
    '<div><span>账本支出</span><b>'+fmt(r.spent)+'</b></div>'+
    '<div><span>当前余额</span><b>'+fmt(r.money)+'</b></div>'+
  '</div>';
  if(r.issues.length){
    h += '<table><thead><tr><th>级别</th><th>对象</th><th>说明</th></tr></thead><tbody>';
    h += r.issues.map(function(x){
      return '<tr><td class="n" style="color:'+(x.level==='err'?'var(--red)':'var(--warn)')+'">'+
        (x.level==='err'?'错误':'提示')+'</td><td class="n">'+esc(x.target)+'</td><td>'+esc(x.msg)+'</td></tr>';
    }).join('');
    h += '</tbody></table>';
  }else{
    h += '<div class="empty">无异常记录</div>';
  }
  $('checkout').innerHTML = h;
});

$('btn-sync').addEventListener('click', async function(){
  toast('正在重新同步世界书……');
  try{
    var s = await ZB.resync();
    toast('已同步 '+fmt(s.units)+' 条单位','ok');
    fillOptions(); refreshCash(); search();
  }catch(e){ toast('同步失败：'+e.message,'err'); }
});
