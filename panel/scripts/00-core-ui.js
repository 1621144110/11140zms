/* ========================================================
   0. 环境桥接：宿主脚本通过 initializeGlobal('ZBEngine') 暴露接口
   ======================================================== */
var ZB = null, HOST_OK = false;
var state = {
  pane:'p-recruit', gaiaSub:'planet', augMod:'cyber', page:0, pageSize:30,
  detail:null, lastCheckout:null
};

/* ---------- 界面记忆（v3.12.0）：收起终端再打开，回到退出前那一页 ----------
   只记三件：「哪一页」的三种粒度——顶层页签、改造终端里的星球/个人、个人定制里的那一格。
   存 localStorage 而不是聊天变量：换聊天也该回到同一页，它不是剧情数据。
   沙盒里拿不到 localStorage（没给 allow-same-origin）时静默降级，界面照常能用。 */
var UI_KEY = 'zb.panel.ui.v1', UI_AUG = ['cyber','m2','m3','pillar','m4','m5'], uiSaved = '';
function uiStore(){
  try{ return window.localStorage; }catch(e){ return null; }
}
function uiSave(){
  var t = state.pane + '|' + state.gaiaSub + '|' + state.augMod;
  if(t === uiSaved) return;
  uiSaved = t;
  var st = uiStore();
  if(!st) return;
  try{ st.setItem(UI_KEY, JSON.stringify({ pane:state.pane, gaiaSub:state.gaiaSub, augMod:state.augMod })); }
  catch(e){ swallow('noisy', '记住界面', e); }
}
function uiLoad(){
  var st = uiStore();
  if(!st) return null;
  try{
    var raw = st.getItem(UI_KEY);
    var o = raw ? JSON.parse(raw) : null;
    return (o && typeof o === 'object') ? o : null;
  }catch(e){ return null; }
}
/* 认不出的一律退回默认：老版本存的、手改坏的、页签已经删掉的，都不该卡住启动。 */
function uiRestore(){
  var o = uiLoad();
  if(!o) return;
  var pane = String(o.pane || ''), el = pane ? document.getElementById(pane) : null;
  if(!el || !el.classList || !el.classList.contains('pane')) pane = 'p-recruit';
  var sub = o.gaiaSub === 'aug' ? 'aug' : 'planet';
  var mod = String(o.augMod || 'cyber');
  if(UI_AUG.indexOf(mod) < 0) mod = 'cyber';
  state.gaiaSub = sub;
  state.augMod = mod;
  try{ showPane(pane); }catch(e){ swallow('noisy', '恢复界面', e); }
  try{ gaiaSubSet(sub); }catch(e){ swallow('noisy', '恢复界面', e); }
  try{ augModSet(mod); }catch(e){ swallow('noisy', '恢复界面', e); }
}

function toast(msg, type){
  var box = document.getElementById('toast');
  if(!box) return;
  if(!box.getAttribute('aria-live')){
    box.setAttribute('role', 'status');
    box.setAttribute('aria-live', 'polite');
    box.setAttribute('aria-atomic', 'false');
  }
  var el = document.createElement('div');
  el.className = 'tst ' + (type||'');
  el.setAttribute('role', (type === 'err' || type === 'warn') ? 'alert' : 'status');
  el.textContent = msg;
  box.appendChild(el);
  setTimeout(function(){
    el.style.transition='opacity .25s'; el.style.opacity='0';
    setTimeout(function(){ el.remove(); }, 260);
  }, 2200);
}
function esc(s){
  return String(s==null?'':s).replace(/[&<>"']/g, function(c){
    return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];
  });
}
function fmt(n){
  if(n==null) return '—';
  return Number(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}
function $(id){ return document.getElementById(id); }
/* 引擎那边有个 swallow(kind, where, e)：把非致命错误咽掉、只留在控制台。
   面板跑在独立 iframe 里，够不到引擎作用域，但面板各处的 catch 分支照样调它——
   这里补一份同签名的兜底，否则真出错时抛的是 ReferenceError，比原来的错误还难查。 */
var SWALLOW_SEEN = {};
function swallow(kind, where, e){
  try{
    var k = kind || 'noisy';
    var at = where ? String(where) : '';
    var msg = (e && e.message) ? e.message : String(e == null ? '' : e);
    /* 和引擎那边一样限频：同一个「类别 + 位置 + 消息」两秒内只留第一条，
       否则渲染循环里一帧抛几次就能把控制台刷满。 */
    var key = k + '|' + at + '|' + msg;
    var now = Date.now();
    var prev = SWALLOW_SEEN[key];
    if(prev && (now - prev.at) < 2000){ prev.hits++; prev.at = now; return; }
    SWALLOW_SEEN[key] = { at: now, hits: 1 };
    if(window.console && console.debug){
      console.debug('[招募书助手·面板] ' + k + '｜' + at + '：' + msg);
    }
  }catch(_){}
}

/* 统一状态块（v3.7.0 的八态组件，v3.7.1 保留）。
   kind 取 loading / empty / filtered / offline / unsupported / error / ok / stale，
   只有 .state.\${kind} 这一层决定颜色，标题文字自己也要说清状态，不能只靠颜色。 */
function klIcon(name, cls){
  return '<svg class="kl-ic' + (cls ? ' ' + cls : '') + '" viewBox="0 0 24 24" aria-hidden="true"><use href="#kl-' + name + '"/></svg>';
}
var STATE_ICON = {
  loading:klIcon('loader-circle'), empty:klIcon('inbox'), filtered:klIcon('filter'), offline:klIcon('wifi-x'),
  unsupported:klIcon('ban'), error:klIcon('circle-alert'), ok:klIcon('check'), stale:klIcon('clock')
};
var STATE_CLASS = { filtered:'warn', offline:'warn', unsupported:'warn', ok:'ok', stale:'stale' };
function stateBlock(kind, title, desc, actionsHtml){
  var k = STATE_ICON[kind] ? kind : 'empty';
  var cls = STATE_CLASS[k] || k;
  return '<div class="state ' + cls + '" data-kind="' + k + '">' +
    '<div class="st-ic" aria-hidden="true">' + STATE_ICON[k] + '</div>' +
    '<div class="st-t">' + esc(title) + '</div>' +
    (desc ? '<div class="st-d">' + desc + '</div>' : '') +
    (actionsHtml ? '<div class="st-a">' + actionsHtml + '</div>' : '') +
  '</div>';
}

/* Excel 在中文 Windows 上存 CSV 默认是 GBK，所以先按 UTF-8 严格解一遍，
   解不开再退 GBK；都失败就宽解一次，宁可留几个乱码也别整个读不出来。 */
function decodeBytes(buf){
  var dec = function(enc, fatal){
    try{ return new TextDecoder(enc, { fatal: !!fatal }).decode(buf); }catch(e){ return null; }
  };
  var t = dec('utf-8', true);
  if(t == null) t = dec('gbk', false);
  if(t == null) t = dec('utf-8', false);
  return t;
}

function readClassFile(file, cb){
  var fr = new FileReader();
  fr.onload = function(){
    var txt = decodeBytes(fr.result);
    if(txt == null){ cb(null, '浏览器读不了这个文件的编码'); return; }
    cb(txt, null);
  };
  fr.onerror = function(){ cb(null, '文件读取被中断'); };
  fr.readAsArrayBuffer(file);
}

function fallbackCopy(text){
  try{
    var ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed'; ta.style.left = '-9999px'; ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    var ok = document.execCommand && document.execCommand('copy');
    ta.remove();
    return !!ok;
  }catch(e){ return false; }
}

function copyText(text, cb){
  try{
    if(navigator.clipboard && navigator.clipboard.writeText){
      navigator.clipboard.writeText(text).then(
        function(){ cb && cb(true); },
        function(){ cb && cb(fallbackCopy(text)); }
      );
      return;
    }
  }catch(e){ swallow('cap', '写剪贴板', e); }
  cb && cb(fallbackCopy(text));
}

/* ========================================================
   1. 关闭详情面板 / 遮罩
   ======================================================== */
function closeSheet(){
  $('mask').classList.remove('on');
  $('sheet').classList.remove('on');
  state.detail = null;
}
/* 把弹层放到触发元素附近的可视区域内。
   两种形态的「可视区」不一样：
   - 楼层形态：iframe 高度 = 内容高度，整个文档就是滚动容器，用文档坐标；
   - 悬浮窗形态：iframe 高度固定，内容区自己滚，用视口坐标，且必须夹在窗口内。 */
function placeSheet(anchorEl){
  var sh = $('sheet'), m = $('mask');
  var floatMode = !!window.__ZB_FLOAT__;
  var winTop = window.scrollY || document.documentElement.scrollTop || 0;
  var winH = window.innerHeight || 600;

  if (floatMode) {
    m.style.height = winH + 'px';
  } else {
    var bodyH = Math.max(document.body.scrollHeight, document.documentElement.scrollHeight);
    m.style.height = bodyH + 'px';
  }

  // 先开再量：display:none 时 offsetHeight 为 0
  sh.style.maxHeight = Math.max(200, winH - 32) + 'px';
  sh.classList.add('on');
  m.classList.add('on');
  sh.scrollTop = 0;

  var h = sh.offsetHeight || 400;
  var top = winTop + 16;
  if (anchorEl && anchorEl.getBoundingClientRect) {
    var r = anchorEl.getBoundingClientRect();
    top = Math.max(winTop + 16, r.top + winTop - 60);
  }
  // 上下都夹一遍，保证头部和底部操作条始终在窗口内
  if (top + h > winTop + winH - 16) top = winTop + winH - h - 16;
  if (top < winTop + 16) top = winTop + 16;
  sh.style.top = top + 'px';
}
$('mask').addEventListener('click', closeSheet);
$('sh-x').addEventListener('click', closeSheet);
document.addEventListener('keydown', function(e){ if(e.key==='Escape') closeSheet(); });

/* ========================================================
   1.5 站内对话框（v3.6.0）

   取代浏览器原生 confirm / prompt。原生弹窗有三个毛病：
   样式跟主题完全不搭；在 iframe 里会被酒馆自己的样式盖住；
   读屏只能念一个「确定」。这里自己做一套，顺带把焦点管住。

   用法：
     await dlgConfirm('要清空吗？')            → true / false
     await dlgConfirm('要清空吗？', {title:'清空仓库', danger:true})
     await dlgAsk('改个名字', '旧名字')        → 字符串 / null（取消）

   调用方必须是 async 函数，否则 await 不了。
   ======================================================== */
var DLG = { open:false, mode:'confirm', done:null, prev:null };

function dlgEl(){ return $('dlg'); }

/** 焦点困在对话框里：Tab 只在这几个控件之间转。 */
function dlgTrap(e){
  if(!DLG.open || e.key !== 'Tab') return;
  var box = dlgEl().querySelector('.dlg-bd');
  if(!box) return;
  var items = Array.prototype.slice.call(
    box.querySelectorAll('button, input, select, textarea, a[href]')
  ).filter(function(el){ return !el.disabled && el.offsetParent !== null; });
  if(!items.length) return;
  var first = items[0], last = items[items.length-1];
  if(e.shiftKey && document.activeElement === first){ e.preventDefault(); last.focus(); }
  else if(!e.shiftKey && document.activeElement === last){ e.preventDefault(); first.focus(); }
}

function dlgClose(val){
  var d = dlgEl();
  if(!d || !DLG.open) return;
  DLG.open = false;
  d.classList.remove('on');
  var fn = DLG.done; DLG.done = null;
  var back = DLG.prev; DLG.prev = null;
  if(back && back.focus){ try{ back.focus(); }catch(e){ swallow('cap', '恢复焦点与选区', e); } }
  if(fn) fn(val);
}

/**
 * 打开对话框。opt: {title, message, mode:'confirm'|'ask', value, okText, cancelText, danger}
 * 返回 Promise：confirm 给 true/false，ask 给字符串/null。
 */
function dlgOpen(opt){
  var o = opt || {};
  var d = dlgEl();
  if(!d) return Promise.resolve(o.mode === 'ask' ? null : false);

  /* 已经有一个开着：先把它按取消收掉，避免两个 resolve 都挂着 */
  if(DLG.open) dlgClose(o.mode === 'ask' ? null : false);

  DLG.open = true;
  DLG.mode = o.mode === 'ask' ? 'ask' : 'confirm';
  DLG.prev = document.activeElement;

  $('dlg-t').textContent = o.title || (DLG.mode === 'ask' ? '输入' : '确认');
  $('dlg-m').textContent = o.message || '';
  var yes = $('dlg-yes'), no = $('dlg-no');
  yes.textContent = o.okText || '确定';
  no.textContent = o.cancelText || '取消';
  yes.className = 'btn pri' + (o.danger ? ' dang' : '');

  var wrap = $('dlg-inwrap'), inp = $('dlg-in');
  if(DLG.mode === 'ask'){
    wrap.classList.add('on');
    inp.value = o.value == null ? '' : String(o.value);
  }else{
    wrap.classList.remove('on');
    inp.value = '';
  }

  d.classList.add('on');
  /* 等一帧再聚焦：display 刚从 none 变过来，立刻 focus 在部分浏览器上不生效 */
  setTimeout(function(){
    if(!DLG.open) return;
    if(DLG.mode === 'ask'){ try{ inp.focus(); inp.select(); }catch(e){ swallow('cap', '恢复焦点与选区', e); } }
    else { try{ yes.focus(); }catch(e){ swallow('cap', '恢复焦点与选区', e); } }
  }, 0);

  return new Promise(function(res){
    DLG.done = function(val){
      if(DLG.mode === 'ask') res(val);
      else res(!!val);
    };
  });
}

function dlgConfirm(message, opt){
  var o = opt || {};
  o.message = message;
  o.mode = 'confirm';
  return dlgOpen(o);
}

function dlgAsk(message, value, opt){
  var o = opt || {};
  o.message = message;
  o.value = value;
  o.mode = 'ask';
  return dlgOpen(o);
}

(function bindDlg(){
  var d = dlgEl();
  if(!d) return;
  $('dlg-yes').addEventListener('click', function(){
    dlgClose(DLG.mode === 'ask' ? $('dlg-in').value : true);
  });
  $('dlg-no').addEventListener('click', function(){
    dlgClose(DLG.mode === 'ask' ? null : false);
  });
  $('dlg-mask').addEventListener('click', function(){
    dlgClose(DLG.mode === 'ask' ? null : false);
  });
  /* 输入框里按回车＝确定，这样不用摸鼠标就能走完 */
  $('dlg-in').addEventListener('keydown', function(e){
    if(e.key === 'Enter'){ e.preventDefault(); dlgClose($('dlg-in').value); }
  });
  document.addEventListener('keydown', function(e){
    if(!DLG.open) return;
    if(e.key === 'Escape'){ e.preventDefault(); dlgClose(DLG.mode === 'ask' ? null : false); return; }
    dlgTrap(e);
  });
})();

/* ========================================================
   2. 任务中心与页签（v3.6.0：语义化 tab + 键盘导航）

   信息架构：左侧四个任务中心，中心内的具体页签放在二级导航里。
   pane 的 id 一个都没改（p-recruit … p-sync），state.pane 仍是 pane id，
   所以下面所有 if(state.pane === 'p-xxx') 的分发都不用动。

   可访问性约定（WAI-ARIA tabs pattern）：
   - 外层 role="tablist"，中心是 role="tab"，aria-controls 指向二级导航容器；
   - 二级导航也是 role="tablist"，页签 aria-controls 指向 pane；
   - 选中项 aria-selected="true" + tabindex="0"，其余 tabindex="-1"（roving tabindex）；
   - ←→↑↓ 在同一组内移动，Home/End 跳到首尾，Enter/Space 激活（本实现里焦点即激活）。
   ======================================================== */

/** 中心 → 页签 的映射。改信息架构只改这张表与上面的 DOM。 */
var CENTERS = [
  { id:'recruit', panes:['p-recruit','p-cart'] },
  { id:'economy', panes:['p-stock','p-group','p-coupon'] },
  { id:'roster',  panes:['p-roster','p-battle'] },
  { id:'gaia',    panes:['p-gaia'] },
  { id:'system',  panes:['p-check','p-sync'] }
];

function centerOfPane(paneId){
  for(var i=0;i<CENTERS.length;i++){
    if(CENTERS[i].panes.indexOf(paneId) >= 0) return CENTERS[i].id;
  }
  return CENTERS[0].id;
}

/** 组内漫游焦点：把焦点与 tabindex 交给一个元素，其余降级。 */
function tabFocus(list, idx){
  for(var i=0;i<list.length;i++){
    var on = i === idx;
    list[i].setAttribute('tabindex', on ? '0' : '-1');
    if(on){ try{ list[i].focus(); }catch(e){ swallow('cap', '恢复焦点与选区', e); } }
  }
}

/** 一组 role=tab 的键盘漫游。horizontal=true 时用左右键，否则上下键。 */
function bindTabKeys(list, horizontal, onPick){
  function move(cur, delta){
    var n = list.length;
    if(!n) return;
    var i = list.indexOf(cur);
    if(i < 0) i = 0;
    var j = (i + delta + n) % n;
    tabFocus(list, j);
    onPick(list[j]);
  }
  list.forEach(function(el, i){
    el.addEventListener('click', function(){ onPick(el); });
    el.addEventListener('keydown', function(e){
      var k = e.key;
      var prev = horizontal ? 'ArrowLeft' : 'ArrowUp';
      var next = horizontal ? 'ArrowRight' : 'ArrowDown';
      if(k === prev){ e.preventDefault(); move(el, -1); }
      else if(k === next){ e.preventDefault(); move(el, 1); }
      else if(k === 'Home'){ e.preventDefault(); tabFocus(list, 0); onPick(list[0]); }
      else if(k === 'End'){ e.preventDefault(); tabFocus(list, list.length-1); onPick(list[list.length-1]); }
      else if(k === 'Enter' || k === ' '){ e.preventDefault(); onPick(el); }
    });
  });
}

/** 显示某个中心：切中心的 aria 状态、显示对应的二级导航组。 */
function showCenter(ctId, focusIt){
  var term = $('term');
  if(term) term.setAttribute('data-ct', ctId || '');
  var ctrs = Array.prototype.slice.call(document.querySelectorAll('.ctr'));
  var subs = Array.prototype.slice.call(document.querySelectorAll('.subg'));
  ctrs.forEach(function(c){
    var on = c.getAttribute('data-ct') === ctId;
    c.setAttribute('aria-selected', on ? 'true' : 'false');
    c.setAttribute('tabindex', on ? '0' : '-1');
    if(on && focusIt){ try{ c.focus(); }catch(e){ swallow('cap', '恢复焦点与选区', e); } }
  });
  subs.forEach(function(g){
    if(g.getAttribute('data-ct') === ctId) g.classList.add('on');
    else g.classList.remove('on');
  });
  var lk = $('btn-lucky');
  if(lk) lk.style.display = (ctId === 'recruit') ? '' : 'none';
}

/** 切到某个 pane：更新页签状态、pane 显隐、state.pane，并刷新该页。 */
function showPane(paneId, opt){
  var o = opt || {};
  var tabs = Array.prototype.slice.call(document.querySelectorAll('.tab'));
  var hit = null;
  tabs.forEach(function(b){
    var on = b.getAttribute('data-pane') === paneId;
    b.setAttribute('aria-selected', on ? 'true' : 'false');
    b.setAttribute('tabindex', on ? '0' : '-1');
    if(on) hit = b;
  });
  var panes = Array.prototype.slice.call(document.querySelectorAll('.pane'));
  panes.forEach(function(p){
    var on = p.id === paneId;
    if(on) p.classList.add('on'); else p.classList.remove('on');
    /* 隐藏区域不能被 Tab 走到，也不能被读屏念到 */
    if(on) p.removeAttribute('aria-hidden'); else p.setAttribute('aria-hidden', 'true');
  });
  var ct = centerOfPane(paneId);
  showCenter(ct, false);
  if(hit && o.focus){ tabFocus(tabs, tabs.indexOf(hit)); }
  state.pane = paneId;
  uiSave();

  if(paneId==='p-recruit' && !_bootedRecruit){
    _bootedRecruit = true;
    try{ renderClass(); }catch(e){ swallow('noisy', '刷新界面', e); }
    try{ search(); }catch(e){ swallow('noisy', '刷新界面', e); }
  }
  if(paneId==='p-roster') renderRoster();
  if(paneId==='p-cart') renderCart();
  if(paneId==='p-stock') renderStock();
  if(typeof closeNewsPop === 'function') closeNewsPop();
  if(paneId==='p-group') renderGroup();
  if(paneId==='p-coupon' && typeof renderCouponPane === 'function') renderCouponPane();
  if(paneId==='p-check'){
    renderCheckIdle(); renderMetaChips(); renderBrief();
    /* 进校验页就把数据库候选填上：只在 startPanes 里填的话，
       用户点「刷新列表」才有东西，第一次进来看到的是一个空下拉。 */
    try{ fillWbPick(false); }catch(e){ swallow('noisy', '刷新界面', e); }
    try{ mqDbRefresh(false); cwbEnsure(false); }catch(e){ swallow('noisy', '刷新界面', e); }
  }
  if(paneId==='p-battle') renderBattle();
  if(paneId==='p-gaia'){
    if(state.gaiaSub==='aug'){
      renderAug(); renderGun(); renderUnits(); renderPillar(); renderCrest(); renderMingqi();
      try{ cwbDbRefresh(false); cwbEnsure(false); }catch(e){ swallow('noisy', '刷新界面', e); }
    } else renderGaia();
  }
  if(paneId==='p-sync') aiFill();

  /* 换页后把焦点交给新页面的标题，读屏才知道内容变了；
     只在键盘/程序触发时做，鼠标点击不抢焦点。 */
  if(o.focus){
    var p = $(paneId);
    if(p){ p.setAttribute('tabindex','-1'); try{ p.focus({preventScroll:true}); }catch(e){ try{ p.focus(); }catch(e2){ swallow('cap', '恢复焦点与选区', e2); } } }
  }
}

(function bindNav(){
  /* 开机时先把非当前 pane 标成 aria-hidden，避免读屏把隐藏区也念出来 */
  document.querySelectorAll('.pane').forEach(function(p){
    if(!p.classList.contains('on')) p.setAttribute('aria-hidden','true');
  });
  var ctrs = Array.prototype.slice.call(document.querySelectorAll('.ctr'));
  if(!ctrs.length) return;
  bindTabKeys(ctrs, false, function(el){
    showCenter(el.getAttribute('data-ct'), false);
    var panes = CENTERS.filter(function(c){ return c.id === el.getAttribute('data-ct'); })[0];
    if(panes && panes.panes.length) showPane(panes.panes[0], { focus:false });
  });
  document.querySelectorAll('.subg').forEach(function(g){
    var list = Array.prototype.slice.call(g.querySelectorAll('.tab'));
    if(!list.length) return;
    bindTabKeys(list, true, function(el){
      showPane(el.getAttribute('data-pane'), { focus:false });
    });
  });
  document.addEventListener('click', function(ev){
    var t = ev.target;
    var b = (t && t.closest) ? t.closest('[data-gorecruit]') : null;
    if(!b) return;
    ev.preventDefault();
    showCenter('recruit', false);
    showPane('p-recruit', { focus:false });
  });
})();

/* ========================================================
   主题
   --------------------------------------------------------
   主题数据来自 src/themes.js（build 时内联到上面那段 <script>）。
   这里只负责：把 token 写成一份 <style>、通知引擎给悬浮窗外壳上色、
   记住选择。
   ======================================================== */
var curThemeId = 'obsidian';   // 默认外观：曜石鎏金

function themeStyleEl(){
  var el = document.getElementById('zb-theme');
  if(!el){
    el = document.createElement('style');
    el.id = 'zb-theme';
    document.head.appendChild(el);
  }
  return el;
}

/**
 * 应用主题。
 * @param {string} id     主题 id
 * @param {boolean} notify 是否通知引擎（切主题时为 true，启动恢复时为 false）
 */
/* ========================================================
   3.5 界面偏好：密度 / 性能（v3.7.0）

   两项都落到 <html> 的属性上，CSS 那边已经按属性写好覆盖规则：
     <html data-density="comfortable|compact">
     <html data-perf="auto|standard|saver">
   所以「切换」只是改两个属性 + 把选择存进全局设置，没有别的魔法。
   auto 交给 CSS 的 prefers-reduced-motion 和实际的 backdrop-filter 支持去判。
   ======================================================== */
var curDensity = 'comfortable';
var curPerf = 'auto';

function applyUiPref(density, perf, notify){
  var d = (density === 'compact') ? 'compact' : 'comfortable';
  var p = (perf === 'standard' || perf === 'saver') ? perf : 'auto';
  curDensity = d; curPerf = p;
  var H = document.documentElement;
  // comfortable 是默认态，直接摘掉属性，少一层覆盖规则
  if(d === 'compact') H.setAttribute('data-density', 'compact');
  else H.removeAttribute('data-density');
  if(p === 'auto') H.removeAttribute('data-perf');
  else H.setAttribute('data-perf', p);

  var segD = $('ui-density'), segP = $('ui-perf');
  if(segD) segD.querySelectorAll('button').forEach(function(b){
    b.classList.toggle('on', b.getAttribute('data-density') === d);
    b.setAttribute('aria-pressed', b.getAttribute('data-density') === d ? 'true' : 'false');
  });
  if(segP) segP.querySelectorAll('button').forEach(function(b){
    b.classList.toggle('on', b.getAttribute('data-perf') === p);
    b.setAttribute('aria-pressed', b.getAttribute('data-perf') === p ? 'true' : 'false');
  });

  if(notify && ZB && typeof ZB.setUiPref === 'function'){
    try{ ZB.setUiPref({ density:d, perf:p }); }catch(e){ swallow('noisy', '应用外观', e); }
  }
}

function bindUiPref(){
  var segD = $('ui-density'), segP = $('ui-perf');
  if(segD) segD.addEventListener('click', function(ev){
    var b = ev.target && ev.target.closest ? ev.target.closest('[data-density]') : null;
    if(!b) return;
    applyUiPref(b.getAttribute('data-density'), curPerf, true);
    toast('密度已切换为' + (curDensity === 'compact' ? '紧凑' : '舒适'), 'ok');
  });
  if(segP) segP.addEventListener('click', function(ev){
    var b = ev.target && ev.target.closest ? ev.target.closest('[data-perf]') : null;
    if(!b) return;
    applyUiPref(curDensity, b.getAttribute('data-perf'), true);
    toast('性能模式：' + ({auto:'自动', standard:'标准', saver:'省电'})[curPerf], 'ok');
  });
  // 启动时读回上次的选择；读不到就按默认值，不报错
  try{
    if(ZB && typeof ZB.uiPref === 'function'){
      var u = ZB.uiPref() || {};
      applyUiPref(u.density, u.perf, false);
      return;
    }
  }catch(e){ swallow('noisy', '应用外观', e); }
  applyUiPref('comfortable', 'auto', false);
}

function applyTheme(id, notify){
  var t = zbThemeById(id);
  var switching = !!(notify && curThemeId && curThemeId !== t.id);
  if(switching) document.documentElement.classList.add('zb-theme-switching');
  curThemeId = t.id;
  var scheme = (t.scheme === 'light') ? 'light' : 'dark';
  var tokens = zbThemeTokens(t, ':root');
  themeStyleEl().textContent = tokens + (t.extra ? '\n' + t.extra : '');
  document.documentElement.setAttribute('data-theme', t.id);
  document.documentElement.setAttribute('data-scheme', scheme);
  if(switching){
    void document.documentElement.offsetHeight;
    requestAnimationFrame(function(){ document.documentElement.classList.remove('zb-theme-switching'); });
  }
  var nm = document.getElementById('thmName');
  if(nm) nm.textContent = t.name;
  renderThemeMenu();
  if(notify && ZB && typeof ZB.applyTheme === 'function'){
    try{ ZB.applyTheme(t.id, tokens, scheme); }catch(e){ swallow('noisy', '应用外观', e); }
  }
  barPush();
}

function renderThemeMenu(){
  var pop = document.getElementById('thmPop');
  if(!pop) return;
  var html = '<div class="ti-hd">VISUAL THEME</div>';
  for(var i=0;i<ZB_THEMES.length;i++){
    var t = ZB_THEMES[i];
    var sw = zbThemeSwatch(t);
    html += '<div class="thm-item' + (t.id===curThemeId?' on':'') + '" data-theme-id="' + esc(t.id) + '">'
      + '<span class="sw"><i style="background:' + esc(sw[0]) + '"></i>'
      + '<i style="background:' + esc(sw[1]) + '"></i>'
      + '<i style="background:' + esc(sw[2]) + '"></i></span>'
      + '<span class="tx"><b>' + esc(t.name) + '</b><small>' + esc(t.en || '') + '</small></span>'
      + '<span class="tick">&#10003;</span></div>';
  }
  pop.innerHTML = html;
  var items = pop.querySelectorAll('.thm-item');
  for(var j=0;j<items.length;j++){
    items[j].addEventListener('click', function(){
      applyTheme(this.getAttribute('data-theme-id'), true);
      document.getElementById('thmPop').classList.remove('on');
    });
  }
}

function closeAppearanceMenus(){
  var tp = document.getElementById('thmPop');
  if(tp) tp.classList.remove('on');
}

function bindTheme(){
  var btn = document.getElementById('thmBtn');
  var pop = document.getElementById('thmPop');
  if(!btn || !pop) return;
  btn.addEventListener('click', function(ev){
    ev.stopPropagation();
    pop.classList.toggle('on');
  });
  document.addEventListener('click', function(ev){
    if(!pop.contains(ev.target) && ev.target !== btn) pop.classList.remove('on');
  });
}

bindTheme();
applyTheme(curThemeId, false);
bindUiPref();
(function initLiveRegions(){
  var t = document.getElementById('toast');
  if(t){ t.setAttribute('role','status'); t.setAttribute('aria-live','polite'); t.setAttribute('aria-atomic','false'); }
  ['s-match','luckyout'].forEach(function(id){
    var el = document.getElementById(id);
    if(el){ el.setAttribute('aria-live','polite'); el.setAttribute('aria-atomic','true'); }
  });
})();


/* ========================================================
   2.5b 外壳顶栏的三件套（只有悬浮窗形态用得上）
   --------------------------------------------------------
   主题 / 风格 / 余额这三个控件原来在这一行的 .hd 里，现在搬到外壳标题栏上了。
   外壳在父文档，面板在 iframe 里，DOM 搬不过去——所以外壳那三个是「显示屏」：
   真值由这里 postMessage 推下去，点按钮再把命令推回来开这里的菜单。
   楼层形态（没有外壳）什么都不做，这一行照旧留在面板里。
   ======================================================== */
var BAR_ON = !!window.__ZB_FLOAT__;

/* --------------------------------------------------------
   与外壳的协议：信道名 + 协议版本 + 每会话令牌，三条都得对上。
   令牌由引擎在 srcdoc 的 prelude 里塞进 window.__ZB_BRIDGE__，
   外面拿不到，所以「知道信道名」并不足以伪造一条消息。
   拿不到令牌（老外壳、楼层形态）时 BRIDGE.token 为空串——
   这种时候 BAR_ON 本来就是 false，推送与接收都不启用。
   -------------------------------------------------------- */
var BRIDGE = (function(){
  var c = window.__ZB_BRIDGE__ || {};
  return {
    channel: c.channel || 'zb-assistant',
    version: c.version || 1,
    token: String(c.token || ''),
    cmds: ['theme', 'style', 'state', 'ready', 'softRefresh']
  };
})();

function barText(id){
  var el = document.getElementById(id);
  return el ? String(el.textContent || '') : '';
}

function barPush(){
  if(!BAR_ON || !BRIDGE.token){ return; }
  var box = document.getElementById('cashBox');
  try{
    window.parent.postMessage({
      channel: BRIDGE.channel,
      version: BRIDGE.version,
      token: BRIDGE.token,
      type: 'state',
      payload: {
        theme: { id: curThemeId, name: barText('thmName'), scheme: (zbThemeById(curThemeId).scheme === 'light' ? 'light' : 'dark') },
        money: barText('cash') || '--',
        warn: !!(box && box.classList.contains('warn'))
      }
    }, bridgeOrigin());
  }catch(e){ swallow('noisy', '标题栏联动', e); }
}

/* Esc 只退出全屏（v4.2.0）：全屏时按一下退出来，非全屏做什么都不做。
   早先它还是「进入全屏」的快捷方式，手一抖就把窗口铺满，现在进全屏只走标题栏按钮。
   按键不跨 iframe 冒泡——焦点在面板里时外壳所在的文档根本收不到 Esc，
   所以回推一条带令牌的消息，让外壳自己去退；外壳不在（独立面板页）时自己走原生退出。 */
function barAskFullExit(){
  if(!BAR_ON || !BRIDGE.token) return false;
  try{
    window.parent.postMessage({
      channel: BRIDGE.channel,
      version: BRIDGE.version,
      token: BRIDGE.token,
      type: 'full',
      payload: { act: 'exit' }
    }, bridgeOrigin());
    return true;
  }catch(e){ swallow('noisy', '标题栏联动', e); return false; }
}
function panelNativeFullToggle(){
  var D = document;
  try{
    if(D.fullscreenElement || D.webkitFullscreenElement){
      (D.exitFullscreen || D.webkitExitFullscreen).call(D);
      return true;
    }
    var el = D.documentElement;
    var fn = el.requestFullscreen || el.webkitRequestFullscreen || el.msRequestFullscreen;
    if(typeof fn !== 'function') return false;
    var p = fn.call(el);
    if(p && typeof p.catch === 'function') p.catch(function(e){ swallow('noisy', '异步动作回调', e); });
    return true;
  }catch(e){ return false; }
}

document.addEventListener('keydown', function(e){
  if(e.key !== 'Escape' && e.keyCode !== 27) return;
  var tp = document.getElementById('thmPop');
  if(tp && tp.classList.contains('on')){
    closeAppearanceMenus();
    return;
  }
  /* 选择窗开着时 Esc 只关窗，不吃全屏这一下 */
  if(battlePickIsOpen()) return;
  /* 单向退出：先看面板自己是否原生全屏，不是的话再让外壳退；都不是就到此为止 */
  var D = document;
  if(D.fullscreenElement || D.webkitFullscreenElement){ panelNativeFullToggle(); return; }
  barAskFullExit();
});

/* 回推的目标源：同源时给出真实 origin，拿不到（file:// 之类）才退回 '*'。
   file:// 下 location.origin 是字符串 "file://"，它不是合法目标源，
   postMessage 会静默丢弃——只放行真正的 http(s) 源。 */
function bridgeOrigin(){
  try{
    var o = window.location.origin;
    if(typeof o === 'string' && /^https?:\/\//i.test(o)){ return o; }
  }catch(e){ swallow('noisy', 'var o = window.location.or', e); }
  return '*';
}

/* 一条消息能不能信：来源方 + 信道/版本/令牌/类型，逐项核对。
   来源方为什么不能只认 window.parent——实测出来的结构是这样：
     顶层（酒馆主窗口）
       ├─ 引擎 iframe：负责挂悬浮球、建浮窗外壳
       └─ 面板 iframe：外壳里的那个 frame，它的 window.parent 是**顶层**
   浮窗外壳是引擎用 stWin() 建在顶层文档里的，所以面板的父窗口是顶层；
   而命令是引擎在自己的 iframe 里调 frame.contentWindow.postMessage 发出来的，
   ev.source 是**引擎那个 iframe**，不是顶层。只认 parent 的话条条都被打回，
   现象就是「点了完全没反应」，而且一条错都不报。
   所以认「parent 本人，或 parent 名下的子框」，也就是同源可达的那几个窗口；
   后面还有信道/版本/令牌/类型四道核对，安全不靠来源方单独兜。 */
function barFromKnown(src){
  if(!src){ return false; }
  if(src === window.parent){ return true; }
  try{
    var fr = window.parent && window.parent.frames;
    if(fr){
      for(var i = 0; i < fr.length; i++){
        if(fr[i] === src){ return true; }
      }
    }
  }catch(e){ swallow('noisy', '标题栏联动', e); }
  return false;
}

function barAccept(ev){
  if(!barFromKnown(ev.source)){ return null; }
  var d = ev.data;
  if(!d || typeof d !== 'object'){ return null; }
  if(d.channel !== BRIDGE.channel){ return null; }
  if(d.version !== BRIDGE.version){ return null; }
  if(!BRIDGE.token || d.token !== BRIDGE.token){ return null; }
  if(d.type !== 'cmd'){ return null; }
  var p = d.payload;
  if(!p || typeof p !== 'object'){ return null; }
  if(BRIDGE.cmds.indexOf(p.cmd) < 0){ return null; }
  return p;
}

window.addEventListener('message', function(ev){
  var p = barAccept(ev);
  if(!p){ return; }
  /* 先把自己推到已知位置：菜单是 .thm-pop，靠按钮的 click 开关，
     这里点的是隐藏的原按钮，绑在上面的逻辑照常跑。 */
  if(p.cmd === 'theme'){
    var tb = document.getElementById('thmBtn');
    if(tb){ tb.click(); }
  }else if(p.cmd === 'softRefresh'){
    try{
      if(ZB && typeof ZB.ready === 'function'){
        refreshCash();
        try{ syncCartBadge(); }catch(e){}
        try{ if(typeof syncCouponBadge === 'function') syncCouponBadge(); }catch(e){}
        try{ if(typeof syncGroupBadge === 'function') syncGroupBadge(); }catch(e){}
        try{ if(typeof syncGaiaBadge === 'function') syncGaiaBadge(); }catch(e){}
        try{ if(typeof renderBrief === 'function') renderBrief(); }catch(e){}
        if(state.pane === 'p-recruit'){
          _bootedRecruit = true;
          try{ renderClass(); }catch(e){}
          try{ search(); }catch(e){}
        }else{
          _bootedRecruit = false;
          showPane(state.pane, { focus: false });
          if(state.pane === 'p-sync'){
            try{ if(typeof renderAiLog === 'function') renderAiLog(); }catch(e){}
            try{ if(typeof renderCheckpoints === 'function') renderCheckpoints(); }catch(e){}
          }
        }
      }
    }catch(e){ swallow('noisy', '软刷新面板', e); }
    barPush();
    return;
  }else if(p.closeMenus){
    closeAppearanceMenus();
  }
  if(p.cmd === 'state' || p.cmd === 'ready'){ barPush(); }
});

barPush();

/* ========================================================
   2.6 条目外观图浮窗
   招募档案里不再挂缩略图（挤标题、还对不齐），只在有图的卡片上留一个「图」字标记；
   鼠标停在卡片上时按鼠标位置浮出大图——和股市那条走势图是同一套做法：
   固定定位 + 跟着鼠标走 + 贴近视口边缘时翻到另一侧。
   位置一律用 clientX/clientY，楼层形态和悬浮窗形态都成立。
   ======================================================== */
var uTipPt = { x: 0, y: 0 };
var imgBustMap = Object.create(null);

function rememberImgBust(url, tok){
  if(url && tok) imgBustMap[url] = tok;
}

function imgUrlWithBust(url, explicitToken){
  if(!url) return url;
  var tok = explicitToken || imgBustMap[url] || 0;
  if(!tok) return url;
  var hashAt = url.indexOf('#');
  var base = hashAt >= 0 ? url.slice(0, hashAt) : url;
  var hash = hashAt >= 0 ? url.slice(hashAt) : '';
  return base + (base.indexOf('?') >= 0 ? '&' : '?') + '_r=' + tok + hash;
}

function hideUnitTip(){
  var tip = $('u-tip');
  if(!tip) return;
  tip.style.display = 'none';
  if(tip.classList.contains('bad')) tip.removeAttribute('data-u');
}

function placeUnitTip(){
  var tip = $('u-tip');
  if(!tip || tip.style.display !== 'block') return;
  var w = tip.offsetWidth || 240, h = tip.offsetHeight || 240;
  var x = uTipPt.x + 18, y = uTipPt.y + 12;
  if(x + w > window.innerWidth - 8) x = uTipPt.x - w - 18;
  if(x < 8) x = 8;
  if(y + h > window.innerHeight - 8) y = window.innerHeight - h - 8;
  if(y < 8) y = 8;
  tip.style.left = x + 'px';
  tip.style.top = y + 'px';
}

function showUnitTip(e, card){
  var tip = $('u-tip');
  if(!tip) return;
  var rawUrl = card.getAttribute('data-img');
  if(!rawUrl){ hideUnitTip(); return; }
  var url = imgUrlWithBust(rawUrl);
  uTipPt = { x: e.clientX, y: e.clientY };
  if(tip.getAttribute('data-u') !== url){
    tip.setAttribute('data-u', url);
    tip.classList.remove('bad');
    var n = Number(card.getAttribute('data-img-n') || 1) || 1;
    tip.innerHTML = '<div class="u-hd">' + esc(card.getAttribute('data-name') || '外观参考') + '</div>' +
      '<img src="' + esc(url) + '" alt="外观参考" loading="lazy" decoding="async" referrerpolicy="no-referrer">' +
      (n > 1 ? '<div class="u-n">共 ' + n + ' 张 · 点开条目看全部</div>' : '');
    var im = tip.querySelector('img');
    if(im){
      // 图是异步来的：加载完（或失败）再量一次尺寸，否则第一次会按 0 宽高算位置
      im.addEventListener('error', function(){ tip.classList.add('bad'); placeUnitTip(); });
      im.addEventListener('load', function(){ placeUnitTip(); });
    }
  }
  tip.style.display = 'block';
  placeUnitTip();
}

function bindUnitTip(){
  var list = $('list');
  if(!list) return;
  function cardOf(t){ return (t && t.closest) ? t.closest('.card.has-img') : null; }
  list.addEventListener('mouseover', function(e){
    var card = cardOf(e.target);
    if(card) showUnitTip(e, card);
  });
  list.addEventListener('mousemove', function(e){
    var card = cardOf(e.target);
    if(!card){ hideUnitTip(); return; }
    uTipPt = { x: e.clientX, y: e.clientY };
    var tip = $('u-tip');
    if(tip && tip.style.display === 'block') placeUnitTip();
    else showUnitTip(e, card);
  });
  list.addEventListener('mouseleave', hideUnitTip);
  // 滚动、切页签、重新检索时都要收起来，否则浮窗会留在原地
  window.addEventListener('scroll', hideUnitTip, true);
  document.querySelectorAll('.tab,.ctr').forEach(function(t){ t.addEventListener('click', hideUnitTip); });
}

bindUnitTip();

/* ========================================================
   3. 启动：等待宿主引擎
   ======================================================== */
async function boot(){
  try{
    if(typeof waitGlobalInitialized !== 'function') throw new Error('missing waitGlobalInitialized');
    ZB = await waitGlobalInitialized('ZBEngine');
    HOST_OK = true;
  }catch(e){
    $('s-match').textContent = 'OFFLINE';
    showIndexError({ error:'未连接到招募书引擎。请在「酒馆助手 → 脚本库」中启用《异世界招募书助手》，再通过脚本按钮重新打开本终端。' }, true, true);
    return;
  }
  $('ver').textContent = ZB.version || 'v1.0';
  // 恢复上次选的主题与风格；引擎存的是全局设置，换聊天也保持一致
  try{
    var st0 = (typeof ZB.settings === 'function') ? ZB.settings() : null;
    applyTheme((st0 && st0.theme) || curThemeId, false);
    // 升级后旧设置里存的 themeCss 可能还是上个版本的 token，对比刷新一次，让悬浮窗外壳立即同步最新调色
    var th0 = zbThemeById(curThemeId);
    var freshTok0 = zbThemeTokens(th0, ':root');
    if((!(st0 && st0.themeCss) || st0.themeCss !== freshTok0) && ZB && typeof ZB.applyTheme === 'function'){
      try{ ZB.applyTheme(curThemeId, freshTok0, th0.scheme === 'light' ? 'light' : 'dark'); }catch(e){ swallow('noisy', '应用外观', e); }
    }
  }catch(e){ swallow('noisy', '应用外观', e); }

  await waitIndexAndStart();
}

var bootTries = 0, bootTimer = null;

function waitIndexAndStart(){
  return new Promise(function(resolve){
    (async function tick(){
      var st = null;
      try{ st = await ZB.ready({ force: bootTries > 0 }); }
      catch(e){ st = { ok:false, error: String(e && e.message ? e.message : e) }; }
      if(st && st.ok){ resolve(); startPanes(); return; }
      bootTries++;
      // 第一次失败就立刻把原因摆出来，不要让人对着全 0 发呆
      showIndexError(st || {});
      // 之后在后台静默重试，世界书绑上了会自己活过来
      if(bootTries < 30){
        clearTimeout(bootTimer);
        bootTimer = setTimeout(tick, Math.min(1500 + bootTries * 500, 6000));
      }
    })();
  });
}

var _bootedRecruit = false;

function startPanes(){
  try{ fillOptions(); }catch(e){ showIndexError({ error:'读取索引失败：' + e.message }, true); return; }
  // 先读记忆页签，只渲染当前可见的单个页签，避免冷启动时重复渲染所有隐藏标签页（股市 SVG / 集团 / 校验 / 招募）
  var targetPane = 'p-recruit', targetSub = 'planet', targetMod = 'cyber';
  try{
    var o = uiLoad();
    if(o){
      var p = String(o.pane || ''), el = p ? document.getElementById(p) : null;
      if(el && el.classList && el.classList.contains('pane')) targetPane = p;
      targetSub = o.gaiaSub === 'aug' ? 'aug' : 'planet';
      var m = String(o.augMod || 'cyber');
      if(UI_AUG.indexOf(m) >= 0) targetMod = m;
    }
  }catch(e){ swallow('noisy', '恢复界面', e); }
  state.gaiaSub = targetSub;
  state.augMod = targetMod;
  _bootedRecruit = false;
  try{ refreshCash(); }catch(e){ swallow('noisy', '刷新界面', e); }
  try{ syncCartBadge(); }catch(e){ swallow('noisy', '刷新界面', e); }
  try{ if(typeof syncCouponBadge === 'function') syncCouponBadge(); }catch(e){}
  $('pager').style.display = '';
  try{ showPane(targetPane); }catch(e){ swallow('noisy', '恢复界面', e); }
  if(targetPane === 'p-gaia'){
    try{ gaiaSubSet(targetSub); }catch(e){ swallow('noisy', '恢复界面', e); }
    if(targetSub === 'aug'){
      try{ augModSet(targetMod); }catch(e){ swallow('noisy', '恢复界面', e); }
    }
  }
  if(targetPane !== 'p-gaia' && targetPane !== 'p-check'){
    setTimeout(function(){
      try{ cwbEnsure(false); }catch(e){ swallow('noisy', '自动挂载个人定制世界书', e); }
    }, 120);
  }
  try{ window.zbPanelReady = true; }catch(e){}
}

function showIndexError(st, fatal, noRetry){
  var msg = st && st.error ? st.error : '索引尚未就绪';
  var scan = st && st.scanned && st.scanned.length
    ? '<div class="note" style="margin-top:8px">已扫描：' + esc(st.scanned.join('、')) + '</div>' : '';
  var d = null;
  try{ d = ZB && ZB.diagnose ? ZB.diagnose() : null; }catch(e){ swallow('noisy', '读取诊断', e); }
  var extra = '';
  if(d && d.lastError && d.lastError !== msg) extra = '<div class="note" style="margin-top:6px">底层：' + esc(d.lastError) + '</div>';

  var html = '<div class="empty"><b>' + (fatal ? '无法读取世界书' : '正在等待世界书……') + '</b><br><br>'
    + esc(msg) + scan + extra
    + (noRetry ? '' : '<div style="margin-top:12px"><button class="btn" id="btn-retry-idx">重试</button></div>')
    + '</div>';

  if(messageTargets()) {
    messageTargets().forEach(function(el){ if(el) el.innerHTML = html; });
  } else {
    $('list').innerHTML = html;
  }
  $('s-match').textContent = fatal ? 'ERR' : '…';

  var btn = document.getElementById('btn-retry-idx');
  if(btn) btn.addEventListener('click', function(){
    var all = messageTargets();
    (all.length ? all : [$('list')]).forEach(function(el){ if(el) el.innerHTML = '<div class="empty">正在重试……</div>'; });
    bootTries = 0;
    clearTimeout(bootTimer);
    waitIndexAndStart();
  });
}

function messageTargets(){ return [$('list')]; }

function syncWorkFilterOptions(){
  var meta = window._zbMeta || (ZB && ZB.meta ? ZB.meta() : null);
  if(!meta) return;
  var work = $('f-work') ? $('f-work').value : '';
  var typeEl = $('f-type');
  if(typeEl){
    var prevT = typeEl.value;
    var tList = (work && meta.typesByWork && Array.isArray(meta.typesByWork[work]))
      ? meta.typesByWork[work]
      : (meta.types || []);
    typeEl.innerHTML = '<option value="">全部类型</option>' + tList.map(function(x){
      return '<option value="'+esc(x)+'">'+esc(x)+'</option>';
    }).join('');
    typeEl.value = (prevT && tList.indexOf(prevT) >= 0) ? prevT : '';
  }
  var rankEl = $('f-rank');
  if(rankEl){
    var prevR = rankEl.value;
    var rList = (work && meta.ranksByWork && Array.isArray(meta.ranksByWork[work]))
      ? meta.ranksByWork[work]
      : (meta.ranks || []);
    rankEl.innerHTML = '<option value="">全部层级</option>' + rList.map(function(x){
      return '<option value="'+esc(x)+'">'+esc(x)+'</option>';
    }).join('');
    rankEl.value = (prevR && rList.indexOf(prevR) >= 0) ? prevR : '';
  }
}

function fillOptions(){
  var meta = ZB.meta();
  window._zbMeta = meta;
  $('s-all').textContent = fmt(meta.unitCount);
  $('s-fam').textContent = fmt(meta.familyCount);
  $('s-work').textContent = fmt(meta.works.length);

  var w = $('f-work');
  w.innerHTML = '<option value="">全部作品</option>' + meta.works.map(function(x){
    return '<option value="'+esc(x)+'">'+esc(x)+'</option>';
  }).join('');
  syncWorkFilterOptions();
}

function refreshCash(){
  var L = (ZB.ledgerQuick ? ZB.ledgerQuick() : ZB.ledger());
  $('cash').textContent = fmt(L.money);
  $('cashBox').classList.toggle('warn', L.money <= 0);
  barPush();
  $('s-match').dataset.money = L.money;
  if(state.pane === 'p-cart') renderCart();
  if(state.pane === 'p-stock') renderStock();
}

/* 顶栏那枚 CREDITS 以前只在手动操作后刷（refreshCash）。可钱也会自己动——价一跳到线，
   止盈/止损就在脉冲里平仓并退回保证金，爆仓同理，而那条路径只调 fxPatch，
   结果是卡片数字对了、顶栏还停在开仓那一刻。这里只写这一格，不重绘别的区域，
   每跳一次调一次也不会闪；值没变就直接返回。
   悬浮窗顶上那枚 CREDITS 是引擎按 barPush() 推过去的，所以改完顺手推一次——
   只推一串字符串，不重排面板。 */
function cashPaintTop(money){
  var el = $('cash');
  if(!el) return;
  /* 合约终端那条路已经把钱包算在手里了（fxState 的 free 就是钱包余额），传进来就不必再问一次；
     股市终端那条路自己取。ZB.ledger() 在索引还没就绪时会抛，这时安静不动，等下一次脉冲。 */
  var m = (typeof money === 'number') ? money : null;
  if(m === null){
    try{ m = (ZB.ledgerQuick ? ZB.ledgerQuick() : ZB.ledger()).money; }catch(e){ return; }
  }
  var tx = fmt(m);
  if(el.textContent === tx) return;
  el.textContent = tx;
  if($('cashBox')) $('cashBox').classList.toggle('warn', m <= 0);
  if($('s-match')) $('s-match').dataset.money = m;
  barPush();
}
