/* ========================================================
   6. 账本
   ======================================================== */
/* 当前「接收军团」：⇢ 按钮与落点点击共用；拖拽才是主通道 */
var LG_TARGET = '';
var LG_DRAG = '';

function renderRoster(){
  if(!HOST_OK) return;
  var L = ZB.ledger();
  $('r-cash').textContent = fmt(L.money);
  $('r-spent').textContent = fmt(L.spent);
  $('r-cnt').textContent = fmt(L.count);
  if($('rs-count')) $('rs-count').textContent = fmt(L.count);
  $('r-power').textContent = fmt(L.power);
  $('cash').textContent = fmt(L.money);
  $('cashBox').classList.toggle('warn', L.money<=0);

  /* 整支借调进军团的行不再占编制的位置（军团卡里管它们）；只借出一部分的还留着，标一句借走多少 */
  var lent = {}, LGS = null;
  try{ LGS = ZB.legions.state(); }catch(e){ LGS = null; }
  if(LGS && LGS.list) LGS.list.forEach(function(lg){
    (lg.rows||[]).forEach(function(r){ lent[r.name] = (lent[r.name] || 0) + r.qty; });
  });
  var rows = L.roster.filter(function(r){ return (lent[r.name] || 0) < r.qty; });

  var prsMap = {}, prsMeta = {
    present:{ short:'随行', hint:'随行在场：完整写入摘要并触发世界书' },
    garrison:{ short:'驻防', hint:'战区驻防：摘要单行简报，不在当前身边' },
    standby:{ short:'待命', hint:'亚空间待命：仅计储备总数，不参与当前场景' },
  };
  try{
    var ps = ZB.presence && ZB.presence.state ? ZB.presence.state() : null;
    if(ps && ps.units) prsMap = ps.units;
  }catch(e){ prsMap = {}; }
  renderSceneBar();
  renderSkinCycleSwitch();

  var list = $('rosterlist');
  list.innerHTML = rows.length ? rows.map(function(r, idx){
    var l = lent[r.name] || 0;
    var pst = prsMap[r.name] || 'present';
    var pm = prsMeta[pst] || prsMeta.present;
    return '<div class="rcard'+(l?' lent':'')+'" draggable="true" data-unit="'+esc(r.name)+'" title="点击查看单位设定 · 按住拖到右侧军团里即可编入">'+
      '<span class="rq">×'+r.qty+'</span>'+
      '<div class="rn">'+esc(r.baseName || r.name)+'</div>'+
      '<div class="rt">'+esc(r.type)+(r.form!=='原版' ? ' · '+esc(r.form) : '')+(r.isRefit ? ' · 改装' : '')+'</div>'+
      (r.isRefit && r.refitSummary ? '<div class="r-refit" title="'+esc(r.refitDetail || r.refitSummary)+'">'+esc(r.refitSummary)+'</div>' : '')+
      (l ? '<div class="rl">军团借调 '+l+'</div>' : '')+
      '<div class="rmeta">'+
        '<div class="rp">'+fmt(r.price*r.qty)+' CR</div>'+
        '<button type="button" class="prs-badge prs-'+pst+'" data-prs-unit="'+esc(r.name)+'" title="'+esc(pm.hint)+'（点击切换）">'+pm.short+'</button>'+
      '</div>'+
      '<div class="ra">'+
        '<button data-add="'+idx+'" title="再招 1 个">＋</button>'+
        '<button data-del="'+idx+'" title="遣散 1 个">－</button>'+
        '<button class="go" data-lg="'+idx+'" title="编入目标军团">⇢</button>'+
        '<button class="dang" data-dismiss="'+idx+'" title="整队解散（全额退款）">✕</button>'+
      '</div>'+
    '</div>';
  }).join('') : (L.roster.length
    ? '<div class="empty" style="grid-column:1/-1">编制里的单位都编进军团了'+
      '<br><span style="font-size:10px">在下面的军团卡里减员或撤出行，它们会回到这里</span></div>'
    : '<div class="empty" style="grid-column:1/-1">编制为空'+
      '<br><span style="font-size:10px">到「招募档案」里挑选单位</span>'+
      '<br><button class="btn" data-gorecruit="1" style="margin-top:9px">前往招募档案 →</button></div>');

  list.querySelectorAll('[data-add]').forEach(function(b){
    b.addEventListener('click', function(){
      var r = rows[Number(b.dataset.add)];
      var res = ZB.recruitByName(r.name, 1);
      if(!res.ok){ toast(res.msg,'err'); return; }
      toast('+1 '+r.name,'ok'); renderRoster();
    });
  });
  list.querySelectorAll('[data-del]').forEach(function(b){
    b.addEventListener('click', function(){
      var r = rows[Number(b.dataset.del)];
      var res = ZB.refund(r.name, 1);
      if(!res.ok){ toast(res.msg,'err'); return; }
      toast('已遣散 1 × '+r.name,'ok'); renderRoster();
    });
  });
  list.querySelectorAll('[data-dismiss]').forEach(function(b){
    b.addEventListener('click', async function(){
      var r = rows[Number(b.dataset.dismiss)];
      if(!await dlgConfirm('把 '+r.qty+' 个「'+r.name+'」全部遣散并按设定价退款？')) return;
      var res = ZB.refund(r.name, r.qty);
      if(!res.ok){ toast(res.msg,'err'); return; }
      toast('已解散 '+r.qty+' × '+r.name,'ok'); renderRoster();
    });
  });
  list.querySelectorAll('[data-lg]').forEach(function(b){
    b.addEventListener('click', function(){
      askLegionQty(LG_TARGET, rows[Number(b.dataset.lg)].name);
    });
  });
  list.querySelectorAll('[data-prs-unit]').forEach(function(b){
    b.addEventListener('click', function(ev){
      ev.stopPropagation();
      try{
        var res = ZB.presence && ZB.presence.cycleUnit ? ZB.presence.cycleUnit(b.dataset.prsUnit) : null;
        if(res && res.ok){
          var lbl = { present:'随行在场', garrison:'战区驻防', standby:'亚空间待命' }[res.status] || res.status;
          toast(res.name + ' → ' + lbl, 'ok');
          renderRoster();
          try{ renderBrief(); }catch(e){ swallow('noisy', '刷新编制摘要', e); }
        }
      }catch(e){ toast('切换失败：'+e.message,'err'); }
    });
  });

  /* 拖拽与点击：触屏上 draggable 不灵，⇢ 按钮就是它的退路；点击卡片空白区域直接打开单位详情弹层 */
  list.querySelectorAll('.rcard').forEach(function(card){
    var dragStamp = 0;
    card.addEventListener('click', function(ev){
      if(ev.target.closest('button, input, select, textarea, a, .ra, .prs-badge')) return;
      if(card.classList.contains('dragging') || Date.now() - dragStamp < 200) return;
      openUnitDetail(card.dataset.unit, card);
    });
    card.addEventListener('dragstart', function(e){
      LG_DRAG = card.dataset.unit;
      if(e.dataTransfer){
        e.dataTransfer.effectAllowed = 'copy';
        try{ e.dataTransfer.setData('text/plain', LG_DRAG); }catch(err){ swallow('cap', '拖拽数据', err); }
        try{ e.dataTransfer.setData('application/x-zb-unit', LG_DRAG); }catch(err){ swallow('cap', '拖拽数据', err); }
      }
      card.classList.add('dragging');
    });
    card.addEventListener('dragend', function(){
      dragStamp = Date.now();
      LG_DRAG = '';
      card.classList.remove('dragging');
      document.querySelectorAll('.lgdrop.over').forEach(function(d){ d.classList.remove('over'); });
    });
  });

  renderLegions();
}

/* 编入军团：先弹窗问数量。默认值是「编制里还没借出去的剩下几个」 */
var LGM = { id:'', name:'', have:0, inLg:0, rest:0 };

function askLegionQty(id, unitName){
  if(!id){ toast('先新建一支军团，再把单位拖进去','err'); return; }
  var L = ZB.ledger();
  var row = L.roster.filter(function(r){ return r.name===unitName; })[0];
  var have = row ? (Number(row.qty) || 0) : 0;
  if(!have){ toast('编制里没有「'+unitName+'」','err'); return; }
  var inLg = 0, lgName = '';
  try{
    var st = ZB.legions.state();
    var lg = st.list.filter(function(x){ return x.id===id; })[0];
    if(lg){
      lgName = lg.name;
      lg.rows.forEach(function(r){ if(r.name===unitName) inLg = r.qty; });
    }
  }catch(e){ swallow('user', '用户操作', e); }
  var rest = Math.max(0, have - inLg);
  if(rest <= 0){ toast('「'+unitName+'」已经全在这支军团里了','err'); return; }

  LGM = { id:id, name:unitName, have:have, inLg:inLg, rest:rest };
  $('lgm-nm').textContent = unitName;
  $('lgm-meta').textContent = '编制持有 '+have+' 个 · 已编入 '+inLg+' 个 · 还能编入 '+rest+' 个';
  var to = $('lgm-to');
  if(to){ to.textContent = lgName ? '→「'+lgName+'」' : ''; to.classList.toggle('off', !lgName); }
  var q = $('lgm-q');
  q.min = '1'; q.max = String(rest); q.value = String(rest);
  $('lgm').classList.add('on');
  q.focus(); q.select();
}

function closeLegionQty(){
  if($('lgm')) $('lgm').classList.remove('on');
  LGM = { id:'', name:'', have:0, inLg:0, rest:0 };
}

function submitLegionQty(){
  if(!LGM.id) return;
  var n = Math.floor(Number($('lgm-q').value) || 0);
  if(!(n > 0)){ toast('数量要大于 0','err'); return; }
  var res;
  try{ res = ZB.legions.add(LGM.id, LGM.name, n); }
  catch(e){ toast('编入失败：'+(e && e.message ? e.message : e),'err'); return; }
  if(!res || !res.ok){ toast((res && res.msg) || '编入失败','err'); return; }
  var nm = LGM.name;
  LG_TARGET = LGM.id;
  closeLegionQty();
  toast('已编入 '+nm+' ×'+res.added,'ok');
  renderRoster();
}

function bumpLegionQty(id, unitName, delta){
  var st;
  try{ st = ZB.legions.state(); }catch(e){ return; }
  var lg = st.list.filter(function(x){ return x.id===id; })[0];
  if(!lg) return;
  var row = lg.rows.filter(function(r){ return r.name===unitName; })[0];
  if(!row) return;
  var res = ZB.legions.setQty(id, unitName, row.qty + delta);
  if(!res || !res.ok){ toast((res && res.msg) || '调整失败','err'); }
  renderRoster();
}

function renderLegions(){
  if(!HOST_OK) return;
  var st;
  try{ st = ZB.legions.state(); }
  catch(e){ st = { list:[], count:0, totalUnits:0, totalPower:0, max:12 }; }
  if($('lg-count')) $('lg-count').textContent = st.count;
  if($('lg-info')) $('lg-info').textContent = st.count
    ? ('共 '+fmt(st.totalUnits)+' 个单位 · 战力 '+fmt(st.totalPower)+' · 最多 '+st.max+' 支')
    : '把上面任意单位拖进军团即可编入，编制本身不变';

  var box = $('legionlist');
  if(!st.list.length){
    box.innerHTML = '<div class="empty" style="grid-column:1/-1">还没有军团'+
      '<br><span style="font-size:10px">点右上「＋ 新建军团」，再把单位拖进来</span></div>';
    return;
  }
  if(!st.list.some(function(x){ return x.id===LG_TARGET; })) LG_TARGET = st.list[0].id;

  var lgPrsMap = {}, lgPrsMeta = {
    present:{ short:'随行', hint:'随行在场：军团完整写入摘要' },
    garrison:{ short:'驻防', hint:'战区驻防：摘要仅简报驻防，不在当前身边' },
    standby:{ short:'待命', hint:'亚空间待命：休眠封存，不参与当前场景' },
  };
  try{
    var lps = ZB.presence && ZB.presence.state ? ZB.presence.state() : null;
    if(lps && lps.legions) lgPrsMap = lps.legions;
  }catch(e){ lgPrsMap = {}; }

  box.innerHTML = st.list.map(function(lg){
    var lpst = lgPrsMap[lg.id] || 'present';
    var lpm = lgPrsMeta[lpst] || lgPrsMeta.present;
    var lead = lg.rows.filter(function(r){ return r.leaderOk; });
    var opts = '<option value="">未指定</option>';
    if(lg.leader && !lead.some(function(r){ return r.isLeader; })){
      opts += '<option value="'+esc(lg.leader)+'" selected>'+esc(lg.leader)+'（非英雄/领主/史诗+）</option>';
    }
    if(lead.length){
      opts += lead.map(function(r){
        return '<option value="'+esc(r.name)+'"'+(r.isLeader?' selected':'')+'>'+esc(r.name)+' · '+esc(r.type)+'</option>';
      }).join('');
    } else {
      opts += '<option value="__none" disabled>（团里没有英雄/领主/史诗+单位）</option>';
    }
    var chips = lg.rows.map(function(r){
      var tip = esc(r.type)+' · '+esc(r.work)+' · 编制里有 '+r.have+' 个（点击查看单位设定）';
      return '<span class="lgchip'+(r.isLeader?' lead':'')+(r.over?' over':'')+'" data-unit="'+esc(r.name)+'" title="'+tip+'">'+
        (r.isLeader ? '★ ' : '')+esc(r.name)+'<b>×'+r.qty+'</b>'+
        '<button data-minus="'+esc(r.name)+'" title="从这个军团撤 1 个">－</button>'+
        '<button data-kick="'+esc(r.name)+'" title="整行撤掉">×</button>'+
      '</span>';
    }).join('');
    return '<div class="lgcard'+(lg.ready?' ready':'')+(lg.id===LG_TARGET?' on':'')+'" data-lgid="'+lg.id+'">'+
      '<div class="lh">'+
        '<input data-name="'+lg.id+'" value="'+esc(lg.name)+'" maxlength="24" title="点一下就能改军团名">'+
        '<span class="cnt'+(lg.ready?' ok':'')+'">'+lg.count+' 单位'+
          (lg.count ? ' · 战力 '+fmt(lg.power) : '')+'</span>'+
        '<button type="button" class="prs-badge prs-'+lpst+'" data-prs-lg="'+lg.id+'" title="'+esc(lpm.hint)+'（点击切换）">'+lpm.short+'</button>'+
        '<button class="btn lgx" data-gone="'+lg.id+'" title="解散这支军团（编制不受影响）">✕</button>'+
      '</div>'+
      '<div class="lr">'+
        '<span class="lbl">团长</span>'+
        '<select class="sel" data-lead="'+lg.id+'" title="团长只能是英雄/领主，或史诗/神话/灾厄/禁忌/终焉单位">'+opts+'</select>'+
      '</div>'+
      (lg.ready ? '' : '<div class="lgst" title="'+esc(lg.why || '未成建制')+'">'+esc(lg.why || '未成建制')+'</div>')+
      
      '<div class="lr">'+
        '<span class="lbl">指令</span>'+
        '<input class="lcmd" data-cmd="'+lg.id+'" value="'+esc(lg.cmd||'')+'" maxlength="'+(st.cmdMax||160)+'"'+
          ' placeholder="例：死守北门，不许追击" title="写进摘要的一句话意图，模型按它调度这支军团">'+
      '</div>'+
      '<div class="lgdrop" data-drop="'+lg.id+'">'+
        (chips || '<span class="hint">把上方单位拖到这里</span>')+
      '</div>'+
    '</div>';
  }).join('');

  box.querySelectorAll('[data-name]').forEach(function(inp){
    inp.addEventListener('change', function(){
      var res = ZB.legions.rename(inp.dataset.name, inp.value);
      if(!res || !res.ok) toast((res && res.msg) || '改名失败','err');
      renderRoster();
    });
    inp.addEventListener('keydown', function(e){ if(e.key==='Enter') inp.blur(); });
  });
  box.querySelectorAll('[data-gone]').forEach(function(b){
    b.addEventListener('click', async function(){
      if(!await dlgConfirm('解散这支军团？编制里的单位不会退掉。')) return;
      var res = ZB.legions.remove(b.dataset.gone);
      if(!res || !res.ok){ toast((res && res.msg) || '解散失败','err'); return; }
      toast('军团已解散','ok'); renderRoster();
    });
  });
  box.querySelectorAll('[data-prs-lg]').forEach(function(b){
    b.addEventListener('click', function(ev){
      ev.stopPropagation();
      try{
        var res = ZB.presence && ZB.presence.cycleLegion ? ZB.presence.cycleLegion(b.dataset.prsLg) : null;
        if(res && res.ok){
          var lbl = { present:'随行在场', garrison:'战区驻防', standby:'亚空间待命' }[res.status] || res.status;
          toast('军团 → ' + lbl, 'ok');
          renderRoster();
          try{ renderBrief(); }catch(e){ swallow('noisy', '刷新编制摘要', e); }
        }
      }catch(e){ toast('切换失败：'+e.message,'err'); }
    });
  });
  box.querySelectorAll('[data-lead]').forEach(function(sel){
    sel.addEventListener('change', function(){
      if(sel.value === '__none') { sel.value = ''; return; }
      var res = ZB.legions.setLeader(sel.dataset.lead, sel.value);
      if(!res || !res.ok){ toast((res && res.msg) || '指定失败','err'); }
      else toast(sel.value ? ('团长：'+sel.value) : '已取消团长','ok');
      renderRoster();
    });
  });
  box.querySelectorAll('[data-cmd]').forEach(function(inp){
    inp.addEventListener('change', function(){
      var res = ZB.legions.setCmd(inp.dataset.cmd, inp.value);
      if(!res || !res.ok){ toast((res && res.msg) || '指令没存下','err'); }
      else if((inp.value||'').trim()) toast('指令已记下，会写进摘要','ok');
      renderRoster();
    });
    inp.addEventListener('keydown', function(e){ if(e.key === 'Enter') inp.blur(); });
  });
  box.querySelectorAll('[data-minus]').forEach(function(b){
    b.addEventListener('click', function(ev){
      ev.stopPropagation();
      var card = b.closest('.lgcard');
      if(card) bumpLegionQty(card.dataset.lgid, b.dataset.minus, -1);
    });
  });
  box.querySelectorAll('[data-kick]').forEach(function(b){
    b.addEventListener('click', function(ev){
      ev.stopPropagation();
      var card = b.closest('.lgcard');
      if(!card) return;
      var res = ZB.legions.setQty(card.dataset.lgid, b.dataset.kick, 0);
      if(!res || !res.ok) toast((res && res.msg) || '撤回失败','err');
      renderRoster();
    });
  });
  box.querySelectorAll('.lgchip[data-unit]').forEach(function(chip){
    chip.addEventListener('click', function(ev){
      if(ev.target.closest('button')) return;
      ev.stopPropagation();
      openUnitDetail(chip.dataset.unit, chip);
    });
  });
  box.querySelectorAll('[data-drop]').forEach(function(zone){
    var id = zone.dataset.drop;
    zone.addEventListener('click', function(){
      if(LG_TARGET !== id){ LG_TARGET = id; renderLegions(); }
    });
    zone.addEventListener('dragover', function(e){
      e.preventDefault();
      if(e.dataTransfer) e.dataTransfer.dropEffect = 'copy';
      zone.classList.add('over');
    });
    zone.addEventListener('dragleave', function(){ zone.classList.remove('over'); });
    zone.addEventListener('drop', function(e){
      e.preventDefault();
      zone.classList.remove('over');
      var name = LG_DRAG;
      try{
        name = (e.dataTransfer && (e.dataTransfer.getData('application/x-zb-unit')
          || e.dataTransfer.getData('text/plain'))) || name;
      }catch(err){ swallow('cap', '拖拽数据', err); }
      if(name) askLegionQty(id, name);
    });
  });
}

/* 数量弹窗的接线：Enter 确认、Esc/点背景取消、三颗快捷键填数 */
if($('lgm-ok')) $('lgm-ok').addEventListener('click', submitLegionQty);
if($('lgm-cancel')) $('lgm-cancel').addEventListener('click', closeLegionQty);
if($('lgm')) $('lgm').addEventListener('click', function(e){ if(e.target === this) closeLegionQty(); });
if($('lgm-q')) $('lgm-q').addEventListener('keydown', function(e){
  if(e.key === 'Enter'){ e.preventDefault(); submitLegionQty(); }
});
document.querySelectorAll('#lgm .chips button').forEach(function(b){
  b.addEventListener('click', function(){
    if(!LGM.id) return;
    $('lgm-q').value = String(b.dataset.q === 'max' ? LGM.rest : Number(b.dataset.q) || 1);
    $('lgm-q').focus();
  });
});
document.addEventListener('keydown', function(e){
  if((e.key === 'Escape' || e.keyCode === 27) && $('lgm') && $('lgm').classList.contains('on')){
    closeLegionQty();
  }
});

function renderSceneBar(){
  var box = $('scene-modes');
  if(!box) return;
  var ps = null;
  try{ ps = (ZB && ZB.presence && ZB.presence.state) ? ZB.presence.state() : null; }catch(e){ ps = null; }
  if(!ps){
    box.innerHTML = '';
    if($('scene-sum')) $('scene-sum').textContent = '未就绪';
    return;
  }
  box.innerHTML = (ps.modes || []).map(function(m){
    return '<button type="button" class="scene-pill'+(m.id===ps.mode?' on':'')+'" data-scene="'+esc(m.id)+'" title="'+esc(m.desc)+'">'+esc(m.name)+'</button>';
  }).join('');
  box.querySelectorAll('[data-scene]').forEach(function(b){
    b.addEventListener('click', function(){
      try{
        ZB.presence.setMode(b.dataset.scene);
        renderRoster();
        try{ renderBrief(); }catch(e){ swallow('noisy', '刷新编制摘要', e); }
        toast('场景已切至「' + b.textContent + '」', 'ok');
      }catch(e){ toast('切换场景失败：'+e.message,'err'); }
    });
  });
  var cu = (ps.counts && ps.counts.units) || { present:0, garrison:0, standby:0 };
  if($('scene-sum')){
    $('scene-sum').textContent = '随行 ' + fmt(cu.present) + ' · 驻防 ' + fmt(cu.garrison) + ' · 待命 ' + fmt(cu.standby);
    $('scene-sum').className = 'led' + (ps.filtered ? ' vio' : '');
  }
  if($('scene-desc') && ps.modeMeta){
    $('scene-desc').textContent = ps.modeMeta.desc || '';
  }
  if($('btn-scene-rec')){
    $('btn-scene-rec').style.display = (ps.mode === 'full' || ps.mode === 'custom') ? 'none' : '';
  }
}

var SKIN_CYCLE_STOPS = [0, 1, 3, 5, 10];

function renderSkinCycleSwitch(){
  var cb = $('skin-cycle-mode');
  var wrap = $('skin-cycle-wrap');
  var rcb = $('skin-random-mode');
  var rwrap = $('skin-random-wrap');
  var notch = $('skin-cycle-notch');
  var rng = $('skin-cycle-interval');
  var info = $('skin-cycle-info');
  if(!cb && !wrap && !rcb && !rng && !info) return;
  var st = { enabled: false, random: false, interval: 0, lastInterval: 1, presentCount: 0, items: [] };
  try{
    if(ZB.skinCycle && ZB.skinCycle.state) st = ZB.skinCycle.state();
  }catch(e){ swallow('noisy', '读取皮肤循环状态', e); }
  var isOn = !!st.enabled;
  var isRand = isOn && !!st.random;
  if(cb) cb.checked = isOn;
  if(wrap) wrap.classList.toggle('on', isOn);
  if(rcb){
    rcb.checked = isRand;
    rcb.disabled = !isOn;
  }
  if(rwrap){
    rwrap.classList.toggle('on', isRand);
    rwrap.classList.toggle('is-disabled', !isOn);
    rwrap.setAttribute('aria-disabled', isOn ? 'false' : 'true');
  }
  if(rng){
    var iv = isOn ? (Number(st.interval) || 1) : 0;
    var stopIdx = SKIN_CYCLE_STOPS.indexOf(iv);
    if(stopIdx < 0) stopIdx = isOn ? 1 : 0;
    rng.value = String(stopIdx);
    if(window.ZBMoments && window.ZBMoments.syncNotch) window.ZBMoments.syncNotch(notch);
    else if(notch){
      notch.style.setProperty('--v', String(stopIdx));
      notch.setAttribute('data-off', stopIdx === 0 ? '1' : '0');
    }
  }
  if(info){
    var bits = [];
    if(isOn && st.interval > 0) bits.push('每 ' + st.interval + ' 回合');
    if(isRand) bits.push('随机');
    if(st.presentCount > 0) bits.push('随行可换装 ' + st.presentCount + ' 人');
    var cd = (isOn && st.interval > 0) ? st.countdown : null;
    if(cd && cd.remainTurns > 0){
      var cdText = cd.synced
        ? (cd.remainTurns === 1 ? '下回合换装' : (cd.remainTurns + ' 回合后换装'))
        : (cd.remainTurns === 1 ? '最近下回合换装' : ('最近 ' + cd.remainTurns + ' 回合后换装'));
      if(cd.nextFloors && cd.nextFloors.length){
        var fls = [];
        for(var fi = 0; fi < cd.nextFloors.length; fi++) fls.push('#' + cd.nextFloors[fi]);
        cdText += '（预计 ' + fls.join(' / ') + '）';
      }
      bits.push(cdText);
    }
    info.textContent = bits.join(' · ');
    if(isOn && st.interval > 0 && st.items && st.items.length){
      var sorted = st.items.slice().sort(function(a, b){ return (a.remainTurns || 999) - (b.remainTurns || 999); });
      var lines = [(cd && !cd.synced)
        ? '随行角色换装进度不同步（按一问一答每回合 +2 楼估算）：'
        : '随行角色换装进度（按一问一答每回合 +2 楼估算）：'];
      for(var si = 0; si < sorted.length; si++){
        var it = sorted[si];
        var rem = it.remainTurns || 0;
        var act = !it.met
          ? (rem + ' 回合后首次换装')
          : (rem === 1 ? '下回合换装' : (rem + ' 回合后换装'));
        var flTxt = '';
        if(it.nextFloors && it.nextFloors.length){
          var ifls = [];
          for(var fj = 0; fj < it.nextFloors.length; fj++) ifls.push('#' + it.nextFloors[fj]);
          flTxt = ' · 预计 ' + ifls.join(' / ');
        }
        lines.push('• ' + it.name + '（' + (it.current || '默认立绘') + '）：' + act + flTxt);
      }
      info.title = lines.join('\n');
    }else{
      info.removeAttribute('title');
    }
  }
}

(function bindSkinCycleSwitch(){
  var cb = $('skin-cycle-mode');
  var rcb = $('skin-random-mode');
  var rng = $('skin-cycle-interval');
  if(cb){
    cb.addEventListener('change', function(){
      try{
        if(!ZB.skinCycle || !ZB.skinCycle.set) return;
        var st = ZB.skinCycle.set(!!cb.checked);
        renderSkinCycleSwitch();
        if(st.enabled){
          toast('皮肤循环已开启（每 ' + (st.interval || 1) + ' 回合' + (st.presentCount ? ('，随行可换装 ' + st.presentCount + ' 人') : '，当前无含换装索引的随行角色') + '）', 'ok');
        }else{
          toast('皮肤循环已关闭，已重置皮肤蓝灯', 'ok');
        }
      }catch(e){ toast('切换失败：'+e.message, 'err'); }
    });
  }
  if(rcb){
    rcb.addEventListener('change', function(){
      try{
        if(!ZB.skinCycle || !ZB.skinCycle.setRandom) return;
        var st = ZB.skinCycle.setRandom(!!rcb.checked);
        renderSkinCycleSwitch();
        if(st.enabled && st.random){
          toast('随机皮肤已开启（洗牌防连抽）', 'ok');
        }else{
          toast('随机皮肤已关闭（恢复按序轮换）', 'ok');
        }
      }catch(e){ toast('切换失败：'+e.message, 'err'); }
    });
  }
  if(rng){
    rng.addEventListener('change', function(){
      try{
        if(!ZB.skinCycle || !ZB.skinCycle.setInterval) return;
        var stopIdx = Math.max(0, Math.min(SKIN_CYCLE_STOPS.length - 1, Math.floor(Number(rng.value) || 0)));
        var val = SKIN_CYCLE_STOPS[stopIdx];
        var st = ZB.skinCycle.setInterval(val);
        renderSkinCycleSwitch();
        if(!st.enabled || val === 0){
          toast('档位已归 0，皮肤循环已关闭并重置皮肤蓝灯', 'ok');
        }else{
          toast('已设为每 ' + st.interval + ' 回合换装' + (st.presentCount ? ('（随行可换装 ' + st.presentCount + ' 人）') : ''), 'ok');
        }
      }catch(e){ toast('调整失败：'+e.message, 'err'); }
    });
  }
})();

(function bindSceneAndQuickCp(){
  if($('btn-scene-rec')) $('btn-scene-rec').addEventListener('click', function(){
    try{
      var st = ZB.presence.state();
      ZB.presence.resetPreset(st.mode);
      renderRoster();
      try{ renderBrief(); }catch(e){ swallow('noisy', '刷新编制摘要', e); }
      toast('已按当前场景智能分配在场态', 'ok');
    }catch(e){ toast('操作失败：'+e.message,'err'); }
  });
  if($('btn-scene-all-p')) $('btn-scene-all-p').addEventListener('click', function(){
    try{ ZB.presence.applyAll('present'); renderRoster(); try{ renderBrief(); }catch(e){ swallow('noisy', '刷新编制摘要', e); } toast('已设全员随行在场', 'ok'); }
    catch(e){ toast('操作失败：'+e.message,'err'); }
  });
  if($('btn-scene-all-s')) $('btn-scene-all-s').addEventListener('click', function(){
    try{ ZB.presence.applyAll('standby'); renderRoster(); try{ renderBrief(); }catch(e){ swallow('noisy', '刷新编制摘要', e); } toast('已设全员亚空间待命', 'ok'); }
    catch(e){ toast('操作失败：'+e.message,'err'); }
  });
  if($('btn-scene-inj')) $('btn-scene-inj').addEventListener('click', function(){
    try{
      var r = ZB.briefInject();
      if(r && r.ok) toast('已按当前场景同步上下文摘要', 'ok');
      else toast((r && r.error) || '注入未成功', 'err');
    }catch(e){ toast('同步失败：'+e.message,'err'); }
  });
  if($('btn-cp-quick')) $('btn-cp-quick').addEventListener('click', function(){
    try{
      if(!ZB.checkpoints || !ZB.checkpoints.capture) return toast('快照接口未就绪', 'err');
      var r = ZB.checkpoints.capture({ manual: true });
      if(r && r.ok){
        toast('已保存快照：' + (r.entry && r.entry.note ? r.entry.note : ''), 'ok');
        try{ if(typeof renderCheckpoints === 'function') renderCheckpoints(); }catch(e){ swallow('noisy', '刷新时光快照', e); }
      }
    }catch(e){ toast('存快照失败：'+e.message,'err'); }
  });
})();

if($('btn-lg-new')) $('btn-lg-new').addEventListener('click', function(){
  var res = ZB.legions.create('');
  if(!res || !res.ok){ toast((res && res.msg) || '新建失败','err'); return; }
  LG_TARGET = res.id;
  renderRoster();
  var inp = document.querySelector('[data-name="'+res.id+'"]');
  if(inp){ inp.focus(); inp.select(); }
  toast('已新建军团，改个名字再把单位拖进去','ok');
});

$('btn-money').addEventListener('click', async function(){
  var L = ZB.ledger();
  var v = await dlgAsk('设置当前资金（CR）：', String(L.money));
  if(v==null) return;
  var n = Number(String(v).replace(/[,，\s]/g,''));
  if(!isFinite(n) || n<0){ toast('请输入有效数字','err'); return; }
  ZB.setMoney(Math.floor(n));
  toast('资金已更新','ok'); renderRoster(); refreshCash();
});

/* ---------- 榨精贷款 ---------- */
function renderLoanTimes(){
  var el = $('loan-times');
  if(!el) return;
  var n = 0;
  try{ n = ZB.loanTimes() || 0; }catch(e){ n = 0; }
  el.textContent = n > 0 ? ('已借 ' + n + ' 次 · 均当场结清') : '未借过';
}

async function doSpermLoan(){
  var btn = $('btn-sperm');
  if(!btn || btn.disabled) return;
  var old = btn.innerHTML;
  btn.disabled = true;
  btn.innerHTML = '放款中…';
  var r;
  try{ r = await ZB.spermSend(); }
  catch(e){ r = { ok:false, msg:String(e && e.message ? e.message : e) }; }
  btn.disabled = false;
  btn.innerHTML = old;

  if(!r || !r.ok){
    toast((r && r.msg) || '贷款失败', 'err');
    return;
  }
  toast('已放款 ' + fmt(r.amount) + ' CR（第 ' + r.times + ' 次）', 'ok');
  refreshCash(); renderRoster(); renderLoanTimes();
  try{ search(); }catch(e){ swallow('noisy', '刷新界面', e); }
  if(!(r.sent && r.sent.ok)){
    toast('已到账，但发送失败：' + ((r.sent && r.sent.error) || '未知原因'), 'err');
  }
}

if($('btn-sperm')) $('btn-sperm').addEventListener('click', doSpermLoan);
if($('btn-sperm-edit')) $('btn-sperm-edit').addEventListener('click', async function(){
  var cur = '';
  try{ cur = ZB.spermText(); }catch(e){ cur = ''; }
  var t = await dlgAsk('点击「榨精贷款」后自动发送的文案（{user} 会替换成你的角色名）', cur);
  if(t == null) return;
  try{
    ZB.setSpermText(t);
    toast('文案已更新', 'ok');
  }catch(e){ toast('保存失败：' + e.message, 'err'); }
});

$('btn-export').addEventListener('click', function(){
  var txt = ZB.exportRoster();
  try{
    navigator.clipboard.writeText(txt);
    toast('编制已复制到剪贴板','ok');
  }catch(e){
    var ta = document.createElement('textarea');
    ta.value = txt; document.body.appendChild(ta); ta.select();
    document.execCommand('copy'); ta.remove();
    toast('编制已复制','ok');
  }
});

$('btn-clear').addEventListener('click', async function(){
  if(!await dlgConfirm('清空整份编制并全额退款？')) return;
  ZB.clearRoster();
  toast('编制已清空','ok'); renderRoster();
});
