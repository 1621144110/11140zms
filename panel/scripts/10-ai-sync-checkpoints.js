/* ========================================================
   8. 模型同步页
   ======================================================== */
function aiCfgSafe(){
  try{ return (ZB && ZB.ai && ZB.ai.cfg) ? ZB.ai.cfg() : null; }catch(e){ return null; }
}

function aiStateText(c){
  if(!c) return '引擎不可用';
  if(!c.enabled) return '未启用';
  if(c.transport==='http' && !c.apiurl) return '缺 API 地址';
  if(c.transport==='http' && !c.model) return '缺模型名';
  if(c.transport==='st' && !c.model && !c.proxyPreset) return '缺模型名/预设';
  return (c.mode==='preview' ? '已启用 · 预览' : '已启用 · 自动');
}

function aiFill(){
  var c = aiCfgSafe();
  if(!c) return;
  $('ai-on').checked = !!c.enabled;
  $('ai-mode').value = c.mode;
  $('ai-transport').value = c.transport;
  $('ai-url').value = c.apiurl || '';
  $('ai-key').value = c.key || '';
  $('ai-model').value = c.model || '';
  $('ai-source').value = c.source || 'openai';
  $('ai-preset').value = c.proxyPreset || '';
  $('ai-history').value = c.history;
  $('ai-timeout').value = Math.round((c.timeout||45000)/1000);
  $('ai-maxtok').value = c.maxTokens || 0;
  $('ai-state').textContent = aiStateText(c);
  fillModelList(c.models);
  renderAiLog();
  try{ renderCheckpoints(); }catch(e){ swallow('noisy', '渲染快照列表', e); }
}

function aiCollect(){
  return {
    enabled: $('ai-on').checked,
    mode: $('ai-mode').value,
    transport: $('ai-transport').value,
    apiurl: $('ai-url').value,
    key: $('ai-key').value,
    model: $('ai-model').value,
    source: $('ai-source').value,
    proxyPreset: $('ai-preset').value,
    history: Number($('ai-history').value) || 8,
    timeout: (Number($('ai-timeout').value) || 45) * 1000,
    maxTokens: Math.max(0, Math.min(32000, Math.floor(Number($('ai-maxtok').value) || 0))),
  };
}

/* 从一份配置文件里认出 API 地址、Key 和模型。
   JSON 先按对象翻（键名宽松匹配）；不是 JSON 就按 .env / yaml / ini / 复制出来的一段文本扫。
   宁可少认一个，也别把无关的长串塞进 Key 里。 */
var AI_URL_KEY = /^(api[_-]?url|api[_-]?base|base[_-]?url|baseurl|base|endpoint|url|host|openai[_-]?base[_-]?url|openai[_-]?api[_-]?base|server)$/i;
var AI_KEY_KEY = /^(api[_-]?key|apikey|key|token|access[_-]?token|auth[_-]?token|secret|secret[_-]?key|api[_-]?secret|password|authorization)$/i;
var AI_MODEL_KEY = /^(model|model[_-]?name|default[_-]?model|deployment|deployment[_-]?name)$/i;

function aiCleanVal(v, kind){
  var s = String(v == null ? '' : v).trim();
  if(!s) return '';
  s = s.replace(/^["'`]|["'`]$/g, '').trim();            // 去掉引号
  if(kind === 'key'){
    s = s.replace(/^Bearer\s+/i, '').trim();
    return s;
  }
  if(kind === 'url'){
    if(!/^https?:\/\//i.test(s)) return '';
    // 有人填的是完整 chat 地址，引擎自己会拼 /chat/completions，这里先削回去
    return s.replace(/\/+$/, '').replace(/\/(chat\/completions|completions|responses)$/i, '');
  }
  return s;
}

function aiPickFromText(text){
  var out = { apiurl: '', key: '', model: '' };
  var txt = String(text == null ? '' : text).replace(/^\uFEFF/, '');
  var walk = function(node, depth){
    if(!node || typeof node !== 'object' || depth > 6) return;
    if(Array.isArray(node)){ node.forEach(function(x){ walk(x, depth + 1); }); return; }
    Object.keys(node).forEach(function(k){
      var v = node[k];
      if(v && typeof v === 'object'){ walk(v, depth + 1); return; }
      if(typeof v !== 'string' && typeof v !== 'number') return;
      if(!out.apiurl && AI_URL_KEY.test(k)){ var u = aiCleanVal(v, 'url'); if(u){ out.apiurl = u; return; } }
      if(!out.key && AI_KEY_KEY.test(k)){ var kk = aiCleanVal(v, 'key'); if(kk){ out.key = kk; return; } }
      if(!out.model && AI_MODEL_KEY.test(k)){ var mm = aiCleanVal(v, 'model'); if(mm){ out.model = mm; } }
    });
  };
  var json = null;
  try{ json = JSON.parse(txt); }catch(e){ json = null; }
  if(json) walk(json, 0);
  if(!out.apiurl){
    var mu = txt.match(/(?:base[_-]?url|api[_-]?url|apiurl|api[_-]?base|openai[_-]?base[_-]?url|openai[_-]?api[_-]?base|endpoint|host)\s*[:=]\s*["']?(https?:\/\/[^\s"',;}\])]+)/i);
    if(mu) out.apiurl = aiCleanVal(mu[1], 'url');
    if(!out.apiurl){
      // 没有任何键名可依的时候，只认「像个接口」的地址，别把文件里随便一条链接当 API
      var any = txt.match(/https?:\/\/[a-z0-9.-]+\.[a-z]{2,}(?::\d+)?\/[^\s"',;}\])\\]+/gi) || [];
      for(var i = 0; i < any.length; i++){
        if(/(^|\/\/|\.)api[.-]|\/v1\b|\/api\b|openai|anthropic|deepseek|claude|gemini|moonshot|dashscope|siliconflow|volces|bigmodel|zhipu|baichuan|minimax|ollama/i.test(any[i])){
          var cand = aiCleanVal(any[i], 'url');
          if(cand){ out.apiurl = cand; break; }
        }
      }
    }
  }
  if(!out.key){
    var mk = txt.match(/(?:api[_-]?key|apikey|access[_-]?token|auth[_-]?token|token|secret[_-]?key|authorization)\s*[:=]\s*["']?(?:Bearer\s+)?([A-Za-z0-9._\-]{8,})/i);
    if(!mk) mk = txt.match(/\b(sk-[A-Za-z0-9._\-]{8,})/);
    if(!mk) mk = txt.match(/Bearer\s+([A-Za-z0-9._\-]{8,})/i);
    if(mk) out.key = aiCleanVal(mk[1], 'key');
  }
  if(!out.model){
    var mm2 = txt.match(/["']?(?:model|model[_-]?name|default[_-]?model|deployment)\s*[:=]\s*["']?([A-Za-z0-9._\-\/:]{3,})/i);
    if(mm2) out.model = aiCleanVal(mm2[1], 'model');
  }
  return out;
}

/* 认出来的东西直接落到表单里并保存；返回是否认到了东西 */
function aiApplyPicked(picked){
  var got = [];
  var lack = [];
  if(picked.apiurl){ $('ai-url').value = picked.apiurl; got.push('地址 ' + picked.apiurl); }
  else lack.push('地址');
  if(picked.key){ $('ai-key').value = picked.key; got.push('Key'); }
  else lack.push('Key');
  if(picked.model && !$('ai-model').value){ $('ai-model').value = picked.model; got.push('模型 ' + picked.model); }
  if(!got.length) return false;
  try{
    var c = ZB.ai.save(aiCollect());
    $('ai-state').textContent = aiStateText(c);
  }catch(e){
    toast('已填入，但保存失败：' + (e && e.message ? e.message : e), 'err');
    return true;
  }
  toast('已从文件认出：' + got.join(' / ') + (lack.length ? '（没认出 ' + lack.join('、') + '，请手填）' : '') + '，已保存',
    lack.length ? '' : 'ok');
  return true;
}

var aiSaveTimer = null;
function aiSaveSoon(){
  clearTimeout(aiSaveTimer);
  aiSaveTimer = setTimeout(function(){
    try{
      var c = ZB.ai.save(aiCollect());
      $('ai-state').textContent = aiStateText(c);
    }catch(e){ toast('保存失败：' + e.message, 'err'); }
  }, 300);
}

function aiDiffLine(d){
  var bits = [];
  if(d.moneyAfter !== null && d.moneyAfter !== undefined){
    var delta = d.moneyAfter - d.moneyBefore;
    bits.push('资金 ' + fmt(d.moneyBefore) + ' → ' + fmt(d.moneyAfter)
      + '（' + (delta>=0?'+':'') + fmt(delta) + '）');
  }
  if(d.changes && d.changes.length){
    bits.push(d.changes.map(function(c){
      return c.name + ' ' + c.before + ' → ' + c.after;
    }).join('；'));
  }
  // 建筑座数只归玩家：模型报上来的建筑变化被引擎挡下了，这里如实标出来，别让人以为漏结算
  if(d.ignored && d.ignored.length){
    bits.push('建筑座数已忽略（请在面板自行增减）：' + d.ignored.map(function(c){
      return c.name + ' ' + c.before + ' → ' + c.after;
    }).join('；'));
  }
  return bits.join(' ｜ ') || '无变动';
}

function renderAiLog(){
  var box = $('ailog');
  if(!box) return;
  var list = [];
  try{ list = (ZB && ZB.ai && ZB.ai.log) ? ZB.ai.log() : []; }catch(e){ list = []; }
  if(!list.length){
    box.innerHTML = '<div class="empty">暂无同步日志；开启自动结算后，每轮回复完毕将自动记录台账变更。</div>';
    return;
  }
  box.innerHTML = list.map(function(e){
    var t = new Date(e.ts);
    var hh = ('0'+t.getHours()).slice(-2) + ':' + ('0'+t.getMinutes()).slice(-2);
    var badge = e.ok
      ? (e.applied ? '<span class="tag ok">已应用</span>' : (e.pending ? '<span class="tag warn">待确认</span>' : '<span class="tag">无变动</span>'))
      : '<span class="tag bad">失败</span>';
    var body = e.ok
      ? (e.diff ? aiDiffLine(e.diff) : (e.note || ''))
      : esc(e.error || '未知错误');
    if(e.ok && e.reason) body += '　·　' + esc(e.reason);
    var undo = (e.applied && !e.undone)
      ? '<button class="btn mini" data-undo="' + e.ts + '">撤销</button>' : '';
    var raw = e.raw ? '<details><summary>原始返回</summary><pre>' + esc(e.raw) + '</pre></details>' : '';
    return '<div class="item">'
      + '<div class="item-hd"><b>' + hh + ' ' + badge + '</b>'
      + '<span class="dim">' + esc(e.model || '') + (e.elapsed ? ' · ' + e.elapsed + 'ms' : '')
      + (e.messageId != null ? ' · 楼层 ' + esc(String(e.messageId)) : '') + (e.ev ? ' · ' + esc(e.ev) : '') + '</span>' + undo + '</div>'
      + '<div class="item-bd">' + body + raw + '</div>'
      + '</div>';
  }).join('');

  box.querySelectorAll('[data-undo]').forEach(function(b){
    b.addEventListener('click', function(){
      try{
        var r = ZB.ai.undo(Number(b.dataset.undo));
        if(r && r.ok){ toast('已撤销，资金回到 ' + fmt(r.money) + ' CR'); refreshCash(); renderAiLog(); }
        else toast((r && r.msg) || '撤销失败', 'err');
      }catch(e){ toast('撤销失败：' + e.message, 'err'); }
    });
  });
}

var modelCache = [];

function fillModelList(list){
  modelCache = (list || []).filter(function(x){ return typeof x === 'string' && x; });
  if(!$('ai-mpick') || $('ai-mpick').style.display === 'none') return modelCache.length;
  renderModelPick();
  return modelCache.length;
}

function renderModelPick(){
  var list = $('ai-mlist');
  if(!list) return;
  var kw = ($('ai-mfilter').value || '').toLowerCase();
  var cur = $('ai-model').value;
  var hits = modelCache.filter(function(x){ return !kw || x.toLowerCase().indexOf(kw) >= 0; });
  if(!hits.length){
    list.innerHTML = '<div class="mp-empty">' + (modelCache.length ? '没有匹配的模型' : '还没拉取，先点「拉取模型」') + '</div>';
    return;
  }
  list.innerHTML = hits.map(function(x){
    return '<div class="mp-item' + (x === cur ? ' on' : '') + '" data-m="' + esc(x) + '">' + esc(x) + '</div>';
  }).join('');
  list.querySelectorAll('[data-m]').forEach(function(el){
    el.addEventListener('click', function(){
      $('ai-model').value = el.dataset.m;
      closeModelPick();
      aiSaveSoon();
    });
  });
}

function openModelPick(){
  var box = $('ai-mpick');
  if(!box) return;
  box.style.display = '';
  box.classList.remove('up');
  // 下方空间不够就往上翻，免得被面板底部裁掉
  var host = box.parentElement.getBoundingClientRect();
  var room = (window.innerHeight || 600) - host.bottom;
  if(room < 280) box.classList.add('up');
  renderModelPick();
  try{ $('ai-mfilter').value = ''; $('ai-mfilter').focus(); }catch(e){ swallow('cap', '恢复焦点与选区', e); }
}

function closeModelPick(){
  var box = $('ai-mpick');
  if(box) box.style.display = 'none';
}

async function pullModels(){
  var btn = $('btn-ai-models');
  var old = btn.textContent;
  btn.disabled = true; btn.textContent = '拉取中…';
  try{
    ZB.ai.save(aiCollect());
    var r = await ZB.ai.models();
    if(r && r.ok && r.list && r.list.length){
      fillModelList(r.list);
      if(!$('ai-model').value){
        $('ai-model').value = r.list[0];
        aiSaveSoon();
      }
      openModelPick();
      toast('拉到 ' + r.list.length + ' 个模型（' + (r.via === 'st' ? '酒馆后端' : '直连') + '）');
    }else{
      toast('拉取失败：' + ((r && r.error) || '未知错误'), 'err');
    }
  }catch(e){
    toast('拉取失败：' + (e && e.message ? e.message : e), 'err');
  }
  btn.disabled = false; btn.textContent = old;
}

/* 系统提示词：把副模型每轮收到的那几段摊开，能看能改 */
var aiPromptOpen = '';

function aiPromptItems(){
  try{
    return (ZB && ZB.prompts && ZB.prompts.list) ? (ZB.prompts.list() || []) : [];
  }catch(e){ return []; }
}

function aiPromptMark(items){
  var box = $('ai-prompt-mark');
  if(!box) return;
  var n = (items || []).filter(function(x){ return x && x.custom; }).length;
  box.textContent = n ? (n + ' 段已改') : '全部内置';
  box.className = 'chip' + (n ? ' acc' : '');
}

function renderAiPrompts(){
  var box = $('ai-prompt-list');
  if(!box) return;
  var items = aiPromptItems();
  if(!items.length){
    box.innerHTML = '<div class="empty">读不到提示词清单：脚本可能还没初始化好</div>';
    aiPromptMark([]);
    return;
  }
  box.innerHTML = items.map(function(it){
    var open = aiPromptOpen === it.key;
    var tag = it.tag ? '<span class="chip">' + esc(it.tag) + '</span>' : '';
    var st = it.custom ? '<span class="chip acc">已改</span>' : '<span class="chip">内置</span>';
    var act = it.active ? '<span class="chip vio">正在用这套</span>' : '';
    return '<div class="pm-row" data-key="' + esc(it.key) + '">'
      + '<div class="pm-hd"><b>' + esc(it.name) + '</b>' + tag + st + act
      + '<span class="pm-sp"></span>'
      + '<span class="dim">' + (it.chars || 0) + '/' + (it.limit || 0) + ' 字</span>'
      + '<button class="btn mini" data-act="edit">' + (open ? '收起' : '编辑') + '</button>'
      + '<button class="btn mini" data-act="reset"' + (it.custom ? '' : ' disabled') + '>恢复默认</button>'
      + '</div>'
      + '<div class="pm-note">' + esc(it.when || '') + (it.note ? ('　·　' + esc(it.note)) : '') + '</div>'
      + (open
        ? '<textarea class="inp pm-ta" rows="' + Math.max(4, Math.min(16, Math.round((it.chars || 0) / 72) + 1)) + '" spellcheck="false" aria-label="提示词正文"></textarea>'
          + '<div class="pm-foot"><button class="btn pri mini" data-act="save">保存这一段</button>'
          + '<button class="btn mini" data-act="cancel">取消</button>'
          + '</div>'
        : '')
      + '</div>';
  }).join('');
  var ta = aiPromptOpen ? box.querySelector('.pm-row[data-key="' + aiPromptOpen + '"] .pm-ta') : null;
  if(ta){
    var cur = items.filter(function(x){ return x.key === aiPromptOpen; })[0];
    if(cur) ta.value = cur.text || '';
  }
  aiPromptMark(items);
}

function renderAiPromptMerged(){
  var ta = $('ai-merged-text'), hint = $('ai-prompt-hint');
  if(!ta) return;
  var r = null;
  try{ r = (ZB && ZB.prompts && ZB.prompts.merged) ? ZB.prompts.merged() : null; }
  catch(e){ r = { ok:false, error:e.message }; }
  if(!r){ ta.value = ''; if(hint) hint.textContent = '脚本还没就绪'; return; }
  ta.value = r.ok ? (r.system || '') : ('读不出来：' + (r.error || '未知原因'));
  if(hint) hint.textContent = r.ok ? ('一共 ' + r.chars + ' 字 / ' + r.lines + ' 行') : '';
}

function bindAiPrompts(){
  var btn = $('btn-ai-prompts'), box = $('ai-prompt-box');
  if(btn && box){
    btn.addEventListener('click', function(){
      var show = box.style.display === 'none';
      box.style.display = show ? '' : 'none';
      btn.textContent = show ? '收起提示词' : '打开提示词';
      if(show) renderAiPrompts();
    });
  }

  var list = $('ai-prompt-list');
  if(list){
    list.addEventListener('click', function(ev){
      var b = ev.target.closest ? ev.target.closest('[data-act]') : null;
      if(!b || b.disabled) return;
      var row = b.closest('.pm-row');
      var key = row ? row.dataset.key : '';
      var what = b.dataset.act;
      if(what === 'edit'){
        aiPromptOpen = (aiPromptOpen === key) ? '' : key;
        renderAiPrompts();
        var ta0 = aiPromptOpen ? list.querySelector('.pm-row[data-key="' + aiPromptOpen + '"] .pm-ta') : null;
        if(ta0) ta0.focus();
        return;
      }
      if(what === 'cancel'){ aiPromptOpen = ''; renderAiPrompts(); return; }
      if(what === 'reset'){
        try{ ZB.prompts.reset(key); }
        catch(e){ toast('恢复失败：' + e.message, 'err'); return; }
        aiPromptOpen = '';
        renderAiPrompts(); renderAiPromptMerged();
        toast('这一段已恢复内置原文', 'ok');
        return;
      }
      if(what === 'save'){
        var t = row.querySelector('.pm-ta');
        var res;
        try{ res = ZB.prompts.set(key, t ? t.value : ''); }
        catch(e){ res = { ok:false, error:e.message }; }
        if(!res || !res.ok){ toast('保存失败' + (res && res.error ? '：' + res.error : ''), 'err'); return; }
        aiPromptOpen = '';
        renderAiPrompts(); renderAiPromptMerged();
        toast(res.custom ? '这一段已换成你的版本' : '内容与内置一样，已清掉覆盖', 'ok');
      }
    });
  }

  var md = $('btn-ai-prompt-merged'), all = $('ai-prompt-all');
  if(md && all){
    md.addEventListener('click', function(){
      var show = all.style.display === 'none';
      all.style.display = show ? '' : 'none';
      md.textContent = show ? '收起原文' : '看合并后的完整原文';
      if(show) renderAiPromptMerged();
    });
  }

  var ra = $('btn-ai-prompt-resetall');
  if(ra){
    ra.addEventListener('click', async function(){
      var items = aiPromptItems();
      var n = items.filter(function(x){ return x.custom; }).length;
      if(!n){ toast('现在全是内置原文'); return; }
      if(!await dlgConfirm('把 ' + n + ' 段改过的提示词都恢复成内置原文？')) return;
      items.forEach(function(x){
        if(!x.custom) return;
        try{ ZB.prompts.reset(x.key); }catch(e){ swallow('user', '用户操作', e); }
      });
      aiPromptOpen = '';
      renderAiPrompts(); renderAiPromptMerged();
      toast('已全部恢复默认', 'ok');
    });
  }
}

function bindAi(){
  ['ai-on','ai-mode','ai-transport','ai-url','ai-key','ai-model','ai-source','ai-preset','ai-history','ai-timeout','ai-maxtok']
    .forEach(function(id){
      var el = $(id);
      if(!el) return;
      var evt = (el.tagName === 'INPUT' && (el.type === 'text' || el.type === 'password' || el.type === 'number')) ? 'input' : 'change';
      el.addEventListener(evt, aiSaveSoon);
    });

  $('btn-ai-models').addEventListener('click', pullModels);

  $('btn-ai-pick').addEventListener('click', function(ev){
    ev.stopPropagation();
    if($('ai-mpick').style.display === 'none') openModelPick(); else closeModelPick();
  });
  $('ai-mfilter').addEventListener('input', renderModelPick);
  $('ai-mfilter').addEventListener('click', function(ev){ ev.stopPropagation(); });
  $('ai-mpick').addEventListener('click', function(ev){ ev.stopPropagation(); });
  document.addEventListener('click', function(){ closeModelPick(); });
  $('ai-mfilter').addEventListener('keydown', function(ev){
    if(ev.key === 'Escape'){ closeModelPick(); }
    if(ev.key === 'Enter'){
      var first = $('ai-mlist').querySelector('[data-m]');
      if(first){ $('ai-model').value = first.dataset.m; closeModelPick(); aiSaveSoon(); }
    }
  });

  $('btn-ai-save').addEventListener('click', function(){
    try{
      var c = ZB.ai.save(aiCollect());
      $('ai-state').textContent = aiStateText(c);
      toast('设置已保存');
    }catch(e){ toast('保存失败：' + e.message, 'err'); }
  });

  // 导入配置：选一个文件，认出地址/Key/模型后填进表单并存盘
  $('btn-ai-import').addEventListener('click', function(){
    var f = $('ai-import-file');
    if(!f) return;
    f.value = '';                    // 同一个文件再导一次也要能触发 change
    f.click();
  });
  $('ai-import-file').addEventListener('change', function(){
    var f = $('ai-import-file');
    var file = f && f.files && f.files[0];
    if(!file) return;
    if(file.size > 512 * 1024){ toast('文件太大（' + Math.round(file.size/1024) + ' KB），配置文件不该有这么大', 'err'); return; }
    var rd = new FileReader();
    rd.onerror = function(){ toast('读不了这个文件', 'err'); };
    rd.onload = function(){
      var picked = aiPickFromText(rd.result);
      if(!aiApplyPicked(picked)){
        toast('这个文件里没认出 API 地址或 Key（支持 JSON / .env / yaml / ini / txt）', 'err');
      }
    };
    rd.readAsText(file, 'utf-8');
  });

  $('btn-ai-now').addEventListener('click', async function(){
    var btn = $('btn-ai-now');
    btn.disabled = true; btn.textContent = '分析中…';
    try{
      // 一次请求把这一楼结完：账本与行情在引擎里合并成同一次副模型调用
      var r;
      try{ r = await ZB.turn.settle({ force: true }); }
      catch(e0){ r = await ZB.ai.analyze({ force: true, stock: true }); }
      if(r.ok){
        var L = r.ledger || null;
        var tail = '';
        if(r.stock){
          if(r.stock.ok){
            tail = '；行情到第 ' + r.stock.round + ' 轮'
              + ((r.stock.dividends && r.stock.dividends.length) ? '，分红到账' : '');
          }else{
            tail = '；行情没更新：' + (r.stock.msg || '未知原因');
          }
          try{ renderStock(); }catch(e){ swallow('noisy', '刷新界面', e); }
        }
        if(L && L.pending) toast('已生成待确认结果，看下方记录' + tail);
        else if(L && L.applied) toast('已应用：' + aiDiffLine(L.diff) + tail);
        else toast((L && L.changed === false ? '账本没有需要变更的内容' : '完成') + tail);
        if(r.problems && r.problems.length) toast('有一部分没结上：' + r.problems.join('；'), 'err');
        refreshCash(); renderAiLog();
      }else{
        toast('失败：' + (r.msg || r.error || '未知原因'), 'err');
        renderAiLog();
      }
    }catch(e){ toast('失败：' + e.message, 'err'); }
    btn.disabled = false; btn.textContent = '立刻分析最新回复';
  });

  $('btn-ai-undo').addEventListener('click', function(){
    var list = [];
    try{ list = ZB.ai.log(); }catch(e){ swallow('user', '用户操作', e); }
    var hit = list.find(function(x){ return x.applied && !x.undone; });
    if(!hit) return toast('没有可撤销的记录', 'err');
    try{
      var r = ZB.ai.undo(hit.ts);
      if(r.ok){ toast('已撤销'); refreshCash(); renderAiLog(); }
      else toast(r.msg || '撤销失败', 'err');
    }catch(e){ toast('撤销失败：' + e.message, 'err'); }
  });

  $('btn-ai-log-clear').addEventListener('click', function(){
    try{
      var c = ZB.ai.cfg();
      // 日志放聊天变量，这里只清显示不动账本
      ZB.ai.clearLog ? ZB.ai.clearLog() : null;
      renderAiLog();
      toast(c ? '已清空日志' : '已清空');
    }catch(e){ renderAiLog(); }
  });
}

function cpSafeState(){
  try{ return (ZB && ZB.checkpoints && ZB.checkpoints.state) ? ZB.checkpoints.state() : null; }
  catch(e){ return null; }
}

function renderCheckpoints(){
  var box = $('cplist');
  if(!box) return;
  var st = cpSafeState();
  if(!st){
    box.innerHTML = '<div class="empty">快照接口未就绪。</div>';
    return;
  }
  if($('cp-floor-badge')) $('cp-floor-badge').textContent = st.tip >= 0 ? ('当前 #' + st.tip + ' · ' + st.count + '/' + st.max) : ('新聊天 · ' + st.count + '/' + st.max);
  if($('cp-mode')) $('cp-mode').value = st.mode || 'auto';
  if($('btn-cp-undo')) $('btn-cp-undo').style.display = st.hasRescue ? '' : 'none';

  var alertEl = $('cp-alert');
  if(alertEl){
    if(st.pending && st.pending.targetId){
      alertEl.style.display = '';
      alertEl.innerHTML = '<span>检测到楼层已退回 <b>#' + st.pending.tip + '</b>（此前最高记录 #' + st.pending.maxFloor + '），可回溯至 <b>#' + st.pending.targetFloor + '</b> 快照。</span>'
        + '<span class="sp"></span>'
        + '<button class="btn mini pri" id="btn-cp-pending-go">立即回溯到 #' + st.pending.targetFloor + '</button>';
      var go = $('btn-cp-pending-go');
      if(go) go.addEventListener('click', function(){
        var r = ZB.checkpoints.restore(st.pending.targetId, { pruneAfter: true });
        if(r && r.ok){
          toast('已回溯至 #' + st.pending.targetFloor + ' 快照', 'ok');
          refreshCash(); renderRoster(); renderBrief(); renderCheckpoints();
        } else toast((r && r.msg) || '回溯失败', 'err');
      });
    } else {
      alertEl.style.display = 'none';
      alertEl.innerHTML = '';
    }
  }

  if(!st.list.length){
    box.innerHTML = '<div class="empty">暂无楼层快照；每回合生成与结算后会自动记录，也可手动点击「＋ 手动存快照」。</div>';
    return;
  }

  var kindLbl = { turn:'回合', pre:'生成前', manual:'手动', init:'基线', rescue:'急救' };
  var kindCls = { turn:'ok', pre:'', manual:'warn', init:'', rescue:'warn' };
  box.innerHTML = st.list.map(function(x){
    var t = new Date(x.ts);
    var hh = ('0'+t.getHours()).slice(-2) + ':' + ('0'+t.getMinutes()).slice(-2);
    var kl = kindLbl[x.kind] || x.kind;
    var kc = kindCls[x.kind] || '';
    var meta = '资金 ' + fmt(x.money) + ' CR · ' + fmt(x.unitCount) + ' 单位' + (x.gaiaEpoch ? (' · 星球纪元 ' + x.gaiaEpoch) : '');
    return '<div class="item">'
      + '<div class="item-hd">'
      + '<b>#' + x.floor + ' <span class="tag ' + kc + '">' + esc(kl) + '</span></b>'
      + '<span class="dim">' + hh + (x.note ? ' · ' + esc(x.note) : '') + '</span>'
      + '<div class="cp-acts">'
      + '<button class="btn mini pri" data-cp-restore="' + esc(x.id) + '">回溯到此</button>'
      + '<button class="btn mini" data-cp-export="' + esc(x.id) + '">导出</button>'
      + '<button class="btn mini dang" data-cp-del="' + esc(x.id) + '">删</button>'
      + '</div></div>'
      + '<div class="item-bd">' + meta + (x.preview ? '<div class="cp-pv">' + esc(x.preview) + '</div>' : '') + '</div>'
      + '</div>';
  }).join('');

  box.querySelectorAll('[data-cp-restore]').forEach(function(b){
    b.addEventListener('click', async function(){
      var id = b.dataset.cpRestore;
      var item = st.list.filter(function(x){ return x.id === id; })[0];
      if(!item) return;
      if(!await dlgConfirm('确认把当前聊天的账本、军团、集团、股市、星球与个人定制回溯到 #' + item.floor + '（' + (item.note || '快照') + '）？回溯前会自动保留一份可撤销的急救现场。')) return;
      var r = ZB.checkpoints.restore(id, { pruneAfter: false });
      if(r && r.ok){
        toast('已回溯至 #' + item.floor + ' 快照', 'ok');
        refreshCash(); renderRoster(); renderBrief(); renderAiLog(); renderCheckpoints();
      } else toast((r && r.msg) || '回溯失败', 'err');
    });
  });

  box.querySelectorAll('[data-cp-export]').forEach(function(b){
    b.addEventListener('click', function(){
      var r = ZB.checkpoints.exportText(b.dataset.cpExport);
      if(!r || !r.ok) return toast((r && r.msg) || '导出失败', 'err');
      try{
        var blob = new Blob([r.json], { type:'application/json;charset=utf-8' });
        var a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = 'zb-checkpoint-' + Date.now() + '.json';
        a.click();
        setTimeout(function(){ URL.revokeObjectURL(a.href); }, 1000);
        toast('已导出快照 JSON', 'ok');
      }catch(e){
        try{ navigator.clipboard.writeText(r.json); toast('快照 JSON 已复制到剪贴板', 'ok'); }
        catch(e2){ toast('导出失败：'+e.message,'err'); }
      }
    });
  });

  box.querySelectorAll('[data-cp-del]').forEach(function(b){
    b.addEventListener('click', function(){
      var r = ZB.checkpoints.del(b.dataset.cpDel);
      if(r && r.ok){ renderCheckpoints(); toast('已删除该快照', 'ok'); }
    });
  });
}

function bindCheckpoints(){
  if($('cp-mode')) $('cp-mode').addEventListener('change', function(){
    try{
      ZB.checkpoints.mode($('cp-mode').value);
      toast('回溯模式已保存', 'ok');
      renderCheckpoints();
    }catch(e){ toast('保存失败：'+e.message,'err'); }
  });
  if($('btn-cp-save')) $('btn-cp-save').addEventListener('click', async function(){
    var note = await dlgAsk('给这份快照起个备注（可留空）：', '');
    if(note === null) return;
    var r = ZB.checkpoints.capture({ manual: true, note: note.trim() || undefined });
    if(r && r.ok){ toast('已保存快照', 'ok'); renderCheckpoints(); }
  });
  if($('btn-cp-undo')) $('btn-cp-undo').addEventListener('click', function(){
    var r = ZB.checkpoints.undoRescue();
    if(r && r.ok){
      toast('已撤销回溯，恢复到回溯前现场', 'ok');
      refreshCash(); renderRoster(); renderBrief(); renderAiLog(); renderCheckpoints();
    } else toast((r && r.msg) || '撤销失败', 'err');
  });
  if($('btn-cp-clear')) $('btn-cp-clear').addEventListener('click', async function(){
    if(!await dlgConfirm('确认清空当前聊天的全部快照？（不影响当前账本与编制）')) return;
    ZB.checkpoints.clear();
    renderCheckpoints();
    toast('快照已清空', 'ok');
  });
  if($('btn-cp-import')) $('btn-cp-import').addEventListener('click', function(){
    var f = $('cp-import-file');
    if(!f) return;
    f.value = '';
    f.click();
  });
  if($('cp-import-file')) $('cp-import-file').addEventListener('change', function(){
    var f = $('cp-import-file');
    var file = f && f.files && f.files[0];
    if(!file) return;
    var rd = new FileReader();
    rd.onload = async function(){
      var r = ZB.checkpoints.importText(rd.result, false);
      if(!r || !r.ok){ toast((r && r.msg) || '导入失败', 'err'); return; }
      renderCheckpoints();
      if(await dlgConfirm('快照已导入列表（#' + r.entry.floor + ' · ' + r.entry.note + '），是否立刻回溯应用它？')){
        var r2 = ZB.checkpoints.restore(r.entry.id, { pruneAfter: false });
        if(r2 && r2.ok){
          toast('已应用导入的快照', 'ok');
          refreshCash(); renderRoster(); renderBrief(); renderAiLog(); renderCheckpoints();
        }
      } else {
        toast('已导入快照到列表', 'ok');
      }
    };
    rd.readAsText(file, 'utf-8');
  });
}
