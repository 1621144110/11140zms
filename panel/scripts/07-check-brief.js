/* ========================================================
   7. 校验
   ======================================================== */
function renderCheckIdle(){
  $('checkout').innerHTML = '';
}

function renderMetaChips(){
  try{
    var m = ZB.meta();
    /* v3.13.0：库可能有多本，chip 上只摆前两本，全名放 title */
    var books = (m.worldbooks && m.worldbooks.length) ? m.worldbooks : (m.worldbook ? [m.worldbook] : []);
    var chip = $('opt-worldbook');
    chip.textContent = '数据库 ' + (books.length
      ? (books.length > 2 ? books.slice(0, 2).join(' + ') + ' 等 ' + books.length + ' 本' : books.join(' + '))
      : '—');
    chip.title = books.join(' + ');
    $('opt-library').textContent = '条目 ' + fmt(m.unitCount);
  }catch(e){
    // 索引没就绪时把诊断信息摆出来，比空着强
    try{
      var d = ZB.diagnose ? ZB.diagnose() : null;
      if(d){
        $('opt-worldbook').textContent = '数据库 ' + (d.worldbook || '未连接');
        $('opt-library').textContent = d.loaded ? '条目 —' : '条目 未加载';
      }
    }catch(e2){ swallow('noisy', '读取诊断', e2); }
  }
  try{
    var S = ZB.settings && ZB.settings();
    if (S) $('opt-inject').checked = S.inject !== false;
  }catch(e){ swallow('noisy', 'var S = ZB.settings && ZB.', e); }
}

$('opt-inject').addEventListener('change', function(){
  try{
    var on = ZB.setInject(!!$('opt-inject').checked);
    toast(on ? '已开启：生成时注入编制摘要' : '已关闭：不再向 AI 注入', on ? 'ok' : '');
  }catch(e){ toast('切换失败：'+e.message,'err'); }
});

/* 空文本就整块收起来：.note 是带边框的盒子，留空会显成一条空框 */
function noteSet(id, html){
  var el = $(id);
  if(!el) return;
  var s = html == null ? '' : String(html);
  el.innerHTML = s;
  el.style.display = s ? '' : 'none';
}

/* ---------- 编制摘要（显示 / 改 / 注入位置） ---------- */
function brTip(msg, kind){
  var n = $('br-tip');
  if(!n) return;
  if(!msg){ n.style.display = 'none'; n.textContent = ''; return; }
  n.style.display = '';
  n.className = 'note' + (kind ? ' ' + kind : '');
  n.textContent = msg;
}

var brLast = '';   /* 上一次渲染进输入框的正文：只改下拉框时不该把它当成「用户改过」 */

function renderBrief(){
  var s = null;
  try{ s = ZB.brief ? ZB.brief() : null; }catch(e){ s = null; }
  if(!s){ brTip('摘要接口没就绪：引擎还是旧版，重新载入一次脚本。', 'err'); return; }
  $('br-mark').textContent = s.custom ? '自定义' : '自动';
  $('br-mark').className = 'led' + (s.custom ? ' vio' : '');
  $('br-info').textContent = s.posLabel + ' · 深度 ' + s.depth + ' · 顺序 ' + s.key +
    ' · ' + s.role + ' · ' + (s.text ? s.text.length : 0) + ' 字' +
    (s.inject === false ? ' · 注入已关' : '');
  $('br-text').value = s.text || '';
  brLast = s.text || '';
  $('br-pos').value = s.pos;
  $('br-depth').value = s.depth;
  $('br-order').value = s.order;
  $('br-role').value = s.role;
  $('br-scan').checked = s.scan !== false;
  $('br-depth').disabled = s.pos !== 'in_chat';
  /* v3.8.1：这里原本有三句解释（自动生成点改就变自定义、自定义不再随编制变），删掉——
     自动/自定义由上面那枚 chip 直接写着，正文读得出来就不用再讲一遍。编制空着是状态，留着。 */
  if(!s.text){
    brTip('编制还是空的，摘要没内容可注入。');
  }else{
    brTip('');
  }
}

/* 保存：只提交传进来的字段，正文单独由「保存」按钮提交 */
function briefSave(patch, quiet){
  var s;
  try{ s = ZB.briefSave(patch); }
  catch(e){ brTip('保存失败：' + e.message, 'err'); return null; }
  if(!quiet) toast('摘要设置已保存', 'ok');
  return s;
}

function bindBrief(){
  var pos = $('br-pos'), depth = $('br-depth'), order = $('br-order'),
      role = $('br-role'), scan = $('br-scan'), text = $('br-text');

  /* 改位置/深度/顺序/身份/扫描时，顺手把输入框里还没点保存的正文一起存了，
     不然一改下拉框就把刚写的稿打回上一次保存的版本。 */
  /* patch 必须等到事件触发时才取值：早先写成 keep({pos: pos.value})，
     等于在绑定的那一刻就把初始值定死了，之后怎么改都会存回旧值（四个框全部失效）。 */
  var keep = function(build){ return function(){
    var patch = build();
    /* 正文没动过就别提交：否则在「自动」模式下改一下位置，自动摘要就被固化成自定义了 */
    if(text.value !== brLast) patch.text = text.value;
    var s = briefSave(patch, true);
    if(s) renderBrief();
  }; };

  pos.addEventListener('change', keep(function(){ return { pos: pos.value }; }));
  depth.addEventListener('change', keep(function(){ return { depth: Number(depth.value) }; }));
  order.addEventListener('change', keep(function(){ return { order: Number(order.value) }; }));
  role.addEventListener('change', keep(function(){ return { role: role.value }; }));
  scan.addEventListener('change', keep(function(){ return { scan: !!scan.checked }; }));

  $('btn-br-save').addEventListener('click', function(){
    var s = briefSave({ text: text.value }, true);
    if(s){ renderBrief(); toast('摘要正文已保存', 'ok'); }
  });
  $('btn-br-reset').addEventListener('click', function(){
    try{ ZB.briefReset(); renderBrief(); toast('已回到自动生成', 'ok'); }
    catch(e){ brTip('恢复失败：' + e.message, 'err'); }
  });
  $('btn-br-refresh').addEventListener('click', async function(){
    // 自定义正文不会被"刷新"覆盖，只重算那份自动的，免得手一抖丢了改过的稿
    var cur = null;
    try{ cur = ZB.brief(); }catch(e){ cur = null; }
    if(cur && cur.custom && !await dlgConfirm('现在用的是自定义正文，「刷新」只会重算自动版，正文不动。继续？')) return;
    renderBrief();
    toast('已按当前编制重算', 'ok');
  });
  $('btn-br-inject').addEventListener('click', function(){
    var s = briefSave({ text: text.value }, true);
    if(!s) return;
    renderBrief();
    var r = null;
    try{ r = ZB.briefInject(); }
    catch(e){ brTip('注入失败：' + e.message, 'err'); return; }
    if(!r || !r.ok){
      brTip('注入没成功：这个宿主的酒馆没把 setExtensionPrompt 暴露给脚本。' + (r && r.error ? '（' + r.error + '）' : ''), 'err');
      return;
    }
    brTip('已注入：' + r.key + ' → ' + s.posLabel + '，深度 ' + r.depth +
      '，身份 ' + r.role + (r.via === 'helper' ? '（老接口，位置只有“对话中/不发给 AI”）' : '') +
      (r.cleared ? '；顺手清掉 ' + r.cleared + ' 段旧摘要' : ''), 'ok');
    toast('已注入一次', 'ok');
  });
  $('btn-br-withdraw').addEventListener('click', function(){
    try{
      var n = ZB.briefWithdraw();
      brTip('已撤回本脚本挂上去的摘要' + (n ? '（清了 ' + n + ' 段）' : '') + '。', 'ok');
    }catch(e){ brTip('撤回失败：' + e.message, 'err'); }
  });
}
