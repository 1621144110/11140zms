/* ========================================================
   改造终端 · 星球改造（创世神殿架构 v5.0.0）
   --------------------------------------------------------
   - 动态 SVG 星体视窗 + 四维遥测 + 区块并网 + 双路线终局 + 世界书蓝灯同步
   ======================================================== */

function gaiaSafe(){
  try{ return ZB.gaia.state() || {}; }catch(e){ return {}; }
}

function gaiaNum(v){
  var n = Number(v) || 0;
  return String(Math.round(n * 100) / 100);
}

var gaiaTab = 'overview';
function gaiaTabSet(tab){
  var allow = ['overview','sectors','will','sanctum'];
  gaiaTab = allow.indexOf(tab) >= 0 ? tab : 'overview';
  var btns = document.querySelectorAll('#ga-subtabs button');
  for(var i=0;i<btns.length;i++){
    var on = btns[i].getAttribute('data-gatab') === gaiaTab;
    btns[i].classList.toggle('on', on);
    btns[i].setAttribute('aria-selected', on ? 'true' : 'false');
  }
  allow.forEach(function(k){
    var el = $('ga-tab-' + k);
    if(el) el.style.display = (k === gaiaTab) ? '' : 'none';
  });
}

function gaiaTraitHas(s, id){
  return ((s && s.traits) || []).some(function(t){ return t && t.id === id; });
}

/* 创世神殿动态 SVG 星图渲染器 */
function gaiaSvgPlanet(s){
  var ep = Math.max(0, Math.min(6, Number(s && s.epoch) || 0));
  var dead = s && s.planet === 'dead';
  var tilt = (s && s.tilted) || 'plain';
  var hasRing = gaiaTraitHas(s, 'ring') || gaiaTraitHas(s, 'gold_ring');
  var goldRing = gaiaTraitHas(s, 'gold_ring');
  var hasTwin = gaiaTraitHas(s, 'twin_sun');
  var hasBiolum = gaiaTraitHas(s, 'biolum');
  var hasIce = gaiaTraitHas(s, 'polar_ice');
  var hasHalo = gaiaTraitHas(s, 'holy_aura') || gaiaTraitHas(s, 'golden_soil') || ep >= 6;

  var accTint = tilt === 'mech' ? '#58e1ff' : (tilt === 'arcane' ? '#c58cff' : (tilt === 'blood' ? '#ff6a8b' : '#4ee8c8'));
  var coreTint = dead ? '#59c7ff' : (tilt === 'blood' ? '#ff5577' : '#ff9f43');
  var seaTint = dead ? '#183a54' : (tilt === 'blood' ? '#4a1829' : '#165b88');
  var landTint = dead ? '#2d3544' : (ep >= 4 ? (tilt === 'arcane' ? '#467a8a' : (tilt === 'blood' ? '#6e283b' : '#2f8c67')) : '#5a4e48');

  var parts = [];
  parts.push('<svg viewBox="0 0 260 260" role="img" aria-label="亚空间私属行星实时星图">');
  parts.push('<defs>');
  parts.push('<radialGradient id="ga-g-bg" cx="50%" cy="50%" r="50%"><stop offset="0%" stop-color="' + accTint + '" stop-opacity="0.24"/><stop offset="70%" stop-color="' + accTint + '" stop-opacity="0.05"/><stop offset="100%" stop-color="#000" stop-opacity="0"/></radialGradient>');
  parts.push('<radialGradient id="ga-g-sphere" cx="34%" cy="30%" r="72%">'
    + '<stop offset="0%" stop-color="' + (ep === 0 ? '#6e6a67' : (dead ? '#475266' : (ep >= 2 ? seaTint : '#5b3930'))) + '"/>'
    + '<stop offset="58%" stop-color="' + (ep === 0 ? '#3b3836' : (dead ? '#222836' : (ep >= 2 ? '#0e2d49' : '#311c19'))) + '"/>'
    + '<stop offset="100%" stop-color="#090b12"/></radialGradient>');
  parts.push('<clipPath id="ga-clip-p"><circle cx="130" cy="130" r="62"/></clipPath>');
  parts.push('</defs>');

  parts.push('<circle cx="130" cy="130" r="118" fill="url(#ga-g-bg)"/>');
  parts.push('<g opacity="0.55" fill="' + accTint + '">'
    + '<circle cx="34" cy="48" r="1.3"/><circle cx="224" cy="42" r="1.6"/>'
    + '<circle cx="42" cy="212" r="1.4"/><circle cx="218" cy="204" r="1.2"/>'
    + '<circle cx="196" cy="26" r="1"/><circle cx="66" cy="234" r="1.1"/></g>');

  if(hasTwin){
    parts.push('<circle cx="214" cy="46" r="11" fill="#ffd875" opacity="0.88"/>');
    parts.push('<circle cx="214" cy="46" r="20" fill="#ffd875" opacity="0.22"/>');
    parts.push('<circle cx="190" cy="62" r="5.5" fill="#ff9e64" opacity="0.85"/>');
  }

  parts.push('<g class="ga-orbit-cw" opacity="0.78">'
    + '<circle cx="130" cy="130" r="106" fill="none" stroke="' + accTint + '" stroke-width="0.9" stroke-dasharray="6 5" opacity="0.5"/>'
    + '<circle cx="130" cy="24" r="3" fill="' + accTint + '"/>'
    + '<circle cx="130" cy="236" r="2.5" fill="' + accTint + '" opacity="0.7"/>'
    + '</g>');
  parts.push('<g class="ga-orbit-ccw" opacity="0.65">'
    + '<circle cx="130" cy="130" r="90" fill="none" stroke="' + accTint + '" stroke-width="0.8" stroke-dasharray="2 8"/>'
    + '</g>');

  if(hasHalo){
    parts.push('<circle cx="130" cy="130" r="72" fill="none" stroke="' + accTint + '" stroke-width="1.6" opacity="0.55"/>');
    parts.push('<circle cx="130" cy="130" r="78" fill="none" stroke="#ffd875" stroke-width="0.8" stroke-dasharray="12 8" opacity="0.5"/>');
  }

  if(hasRing){
    parts.push('<path d="M 44 130 A 86 24 -16 0 1 216 130" fill="none" stroke="' + (goldRing ? '#f6c453' : '#bfc8d6') + '" stroke-width="6" opacity="0.42" transform="rotate(-16 130 130)"/>');
  }

  parts.push('<circle cx="130" cy="130" r="62" fill="url(#ga-g-sphere)" stroke="' + accTint + '" stroke-opacity="0.45" stroke-width="1.2"/>');
  parts.push('<g clip-path="url(#ga-clip-p)">');

  if(dead){
    if(ep === 0){
      parts.push('<circle cx="106" cy="108" r="10" fill="#2a2827" opacity="0.6"/>');
      parts.push('<circle cx="152" cy="144" r="14" fill="#2a2827" opacity="0.55"/>');
    } else {
      parts.push('<path d="M 65 130 L 195 130" stroke="#090d16" stroke-width="6"/>');
      parts.push('<path d="M 65 130 L 195 130" stroke="' + coreTint + '" stroke-width="1.4" opacity="0.85"/>');
      parts.push('<circle cx="130" cy="102" r="18" fill="none" stroke="' + accTint + '" stroke-width="1.1" opacity="0.42"/>');
      parts.push('<circle cx="130" cy="102" r="7" fill="' + coreTint + '" opacity="0.85"/>');
      if(ep >= 3){
        parts.push('<path d="M 86 90 L 174 90 M 82 154 L 178 154 M 130 68 L 130 192" stroke="' + accTint + '" stroke-width="0.8" opacity="0.35"/>');
      }
      if(ep >= 5){
        parts.push('<polygon points="130,82 164,130 130,178 96,130" fill="none" stroke="' + accTint + '" stroke-width="1.1" opacity="0.65"/>');
      }
    }
  } else {
    if(ep === 0){
      parts.push('<circle cx="108" cy="112" r="9" fill="#262321" opacity="0.65"/>');
      parts.push('<circle cx="148" cy="146" r="13" fill="#262321" opacity="0.55"/>');
      parts.push('<circle cx="144" cy="98" r="6" fill="#262321" opacity="0.5"/>');
    }
    if(ep === 1){
      parts.push('<path d="M 88 112 Q 116 122 128 142 T 168 158 M 96 154 Q 124 138 156 106" fill="none" stroke="' + coreTint + '" stroke-width="2.6" opacity="0.9"/>');
    }
    if(ep >= 3){
      parts.push('<path d="M 82 114 Q 108 92 136 108 T 164 126 Q 146 146 112 142 Z" fill="' + landTint + '" opacity="0.88"/>');
      parts.push('<path d="M 118 150 Q 146 142 168 164 Q 148 184 114 172 Z" fill="' + landTint + '" opacity="0.82"/>');
    }
    if(ep >= 2){
      parts.push('<path d="M 74 102 Q 112 92 148 104" fill="none" stroke="#ffffff" stroke-width="3" stroke-linecap="round" opacity="0.28"/>');
      parts.push('<path d="M 98 152 Q 138 144 176 156" fill="none" stroke="#ffffff" stroke-width="2.5" stroke-linecap="round" opacity="0.24"/>');
    }
    if(hasIce){
      parts.push('<ellipse cx="130" cy="72" rx="34" ry="10" fill="#eaf6ff" opacity="0.78"/>');
      parts.push('<ellipse cx="130" cy="188" rx="32" ry="9" fill="#eaf6ff" opacity="0.72"/>');
    }
    if(hasBiolum || ep >= 5){
      parts.push('<path d="M 90 120 Q 128 104 164 128 M 104 148 Q 130 132 154 156" fill="none" stroke="' + accTint + '" stroke-width="1.4" opacity="0.82"/>');
      parts.push('<circle cx="128" cy="126" r="3.2" fill="#fff" opacity="0.9"/>');
    }
  }
  parts.push('<path d="M 130 68 A 62 62 0 0 1 130 192 A 42 62 0 0 0 130 68 Z" fill="#04060c" opacity="0.42"/>');
  parts.push('</g>');

  if(hasRing){
    parts.push('<path d="M 44 130 A 86 24 -16 0 0 216 130" fill="none" stroke="' + (goldRing ? '#ffd875' : '#e2e8f0') + '" stroke-width="6.5" opacity="0.85" transform="rotate(-16 130 130)"/>');
    parts.push('<path d="M 40 130 A 90 26 -16 0 0 220 130" fill="none" stroke="' + accTint + '" stroke-width="1" opacity="0.5" transform="rotate(-16 130 130)"/>');
  }
  parts.push('</svg>');
  return parts.join('');
}

function gaFill(text){
  var t = String(text || '');
  if(!t) return;
  try{ ZB.gaia.fill(t, true); toast('文案接在输入框末尾，看一眼再发', 'ok'); }
  catch(e){ toast('填不上输入框：' + (e && e.message ? e.message : e), 'err'); }
}

function syncGaiaBadge(){
  var badge = $('ga-n');
  if(!badge) return;
  var n = 0;
  try{ var gs = ZB.gaia.state(); n = (gs && gs.anom) ? 1 : 0; }catch(e){ n = 0; }
  badge.textContent = n > 99 ? '99+' : String(n);
  badge.className = 'tbadge' + (n > 0 ? ' has' : '');
}

var GAIA_LOOK_KINDS = ['hair','eye','style','race'];
var GAIA_CORE_KINDS = ['hull','cannon','engine','matrix'];

function gaiaFillSelect(selId, items, customTail){
  var sel = $(selId);
  if(!sel) return;
  var html = '<option value="">（不指定）</option>' + (items || []).map(function(it){
    return '<option value="' + esc(it.id) + '">【' + esc(it.name) + '】' + (it.sub ? esc(it.sub) : '') + '</option>';
  }).join('') + (customTail ? '<option value="custom">【自定义】</option>' : '');
  if(sel.getAttribute('data-sig') !== html){
    sel.innerHTML = html;
    sel.setAttribute('data-sig', html);
  }
}

function gaiaMats(){
  var rows = [];
  try{ rows = ZB.gaia.mats() || []; }catch(e){ rows = []; }
  return rows;
}

function gaiaFillMats(){
  var mats = gaiaMats();
  var sel = $('ga-mat');
  if(sel){
    var html = mats.map(function(m){
      return '<option value="' + esc(m.name) + '">' + esc(m.name) + ' ×' + fmtQty(m.n)
        + (m.unit ? ' ' + esc(m.unit) : '') + ' · ' + esc(m.tagLabel || '中性')
        + ' · 1 = ' + gaiaNum(m.cePer) + ' CE</option>';
    }).join('');
    if(!html) html = '<option value="">仓库里没有可献祭的物资</option>';
    if(sel.getAttribute('data-sig') !== html){ sel.innerHTML = html; sel.setAttribute('data-sig', html); }
  }
  var fsel = $('ga-feed-mat');
  if(fsel){
    var fh = mats.map(function(m){
      return '<option value="' + esc(m.name) + '">' + esc(m.name) + ' ×' + fmtQty(m.n)
        + (m.unit ? ' ' + esc(m.unit) : '') + ' · ' + esc(m.tagLabel || '中性') + '</option>';
    }).join('');
    if(!fh) fh = '<option value="">仓库是空的</option>';
    if(fsel.getAttribute('data-sig') !== fh){ fsel.innerHTML = fh; fsel.setAttribute('data-sig', fh); }
  }
  return mats;
}

function gaiaFillGoddess(s){
  var g = (s && s.goddess) || {};
  var nm = $('ga-god-name');
  if(nm && document.activeElement !== nm) nm.value = g.name || '';
  var ps = (s && s.personas) || [];
  var psel = $('ga-god-persona');
  if(psel){
    var ph = '<option value="">性格：默认（慈爱）</option>' + ps.map(function(p){
      return '<option value="' + esc(p.id) + '">' + esc(p.name) + '·' + esc(p.call || '') + '</option>';
    }).join('');
    if(psel.getAttribute('data-sig') !== ph){ psel.innerHTML = ph; psel.setAttribute('data-sig', ph); }
    psel.value = g.persona || '';
  }
  var defs = {};
  ((s && s.looks) || []).forEach(function(x){ if(x && x.kind) defs[x.kind] = x; });
  var look = g.look || {};
  GAIA_LOOK_KINDS.forEach(function(kind){
    gaiaFillSelect('ga-look-' + kind, (defs[kind] && defs[kind].items) || [], true);
    var sel = $('ga-look-' + kind);
    var ci = $('ga-look-' + kind + '-c');
    if(sel) sel.value = look[kind] || '';
    if(ci){
      if(document.activeElement !== ci) ci.value = look[kind + 'C'] || '';
      ci.disabled = (look[kind] || '') !== 'custom';
    }
  });
  if($('ga-god-shape') && document.activeElement !== $('ga-god-shape')) $('ga-god-shape').value = g.shape || '';
  if($('ga-god-voice') && document.activeElement !== $('ga-god-voice')) $('ga-god-voice').value = g.voice || '';
  if($('ga-god-dress') && document.activeElement !== $('ga-god-dress')) $('ga-god-dress').value = g.dress || '';
}

function gaiaFillCore(s){
  var c = (s && s.core) || {};
  var nm = $('ga-core-name');
  if(nm && document.activeElement !== nm) nm.value = c.name || '';
  var ps = (s && s.corePersonas) || [];
  var psel = $('ga-core-persona');
  if(psel){
    var ph = '<option value="">人格：默认（绝对冷静）</option>' + ps.map(function(p){
      return '<option value="' + esc(p.id) + '">' + esc(p.name) + '·' + esc(p.call || '') + '</option>';
    }).join('');
    if(psel.getAttribute('data-sig') !== ph){ psel.innerHTML = ph; psel.setAttribute('data-sig', ph); }
    psel.value = c.persona || '';
  }
  var defs = {};
  ((s && s.coreSpecs) || []).forEach(function(x){ if(x && x.kind) defs[x.kind] = x; });
  var specs = c.specs || {};
  GAIA_CORE_KINDS.forEach(function(kind){
    gaiaFillSelect('ga-core-' + kind, (defs[kind] && defs[kind].items) || [], true);
    var sel = $('ga-core-' + kind);
    var ci = $('ga-core-' + kind + '-c');
    if(sel) sel.value = specs[kind] || '';
    if(ci){
      if(document.activeElement !== ci) ci.value = specs[kind + 'C'] || '';
      ci.disabled = (specs[kind] || '') !== 'custom';
    }
  });
  if($('ga-core-voice') && document.activeElement !== $('ga-core-voice')) $('ga-core-voice').value = c.voice || '';
  if($('ga-core-note') && document.activeElement !== $('ga-core-note')) $('ga-core-note').value = c.note || '';
}

function gaiaFillPresets(s){
  var items = [];
  try{ items = ZB.gaia.wbPresets ? (ZB.gaia.wbPresets() || []) : []; }catch(e){ items = []; }
  var gSel = $('ga-god-preset');
  if(gSel){
    var gList = items.filter(function(x){ return x.kind !== 'core'; });
    gSel.style.display = gList.length ? '' : 'none';
    if(gList.length){
      gSel.innerHTML = '<option value="">从世界书套用预设…</option>' + gList.map(function(x){
        return '<option value="' + esc(x.id) + '">' + esc(x.name) + '（' + esc(x.book) + '）</option>';
      }).join('');
    }
  }
  var cSel = $('ga-core-preset');
  if(cSel){
    var cList = items.filter(function(x){ return x.kind === 'core'; });
    cSel.style.display = cList.length ? '' : 'none';
    if(cList.length){
      cSel.innerHTML = '<option value="">从世界书套用预设…</option>' + cList.map(function(x){
        return '<option value="' + esc(x.id) + '">' + esc(x.name) + '（' + esc(x.book) + '）</option>';
      }).join('');
    }
  }
}

function renderGaiaSectors(s){
  var box = $('ga-sectors');
  if(box){
    var secs = (s && s.sectors) || [];
    box.innerHTML = secs.map(function(sec){
      var facs = sec.facilities || [];
      var grps = sec.groupBuildings || [];
      var items = [];
      facs.forEach(function(f){
        items.push('<div class="ga-slot-item"><div class="row" style="justify-content:space-between">'
          + '<b>' + esc(f.name) + ' <span class="chip acc">Lv' + esc(String(f.lv)) + '</span></b>'
          + '<span class="dim">+' + esc(String(f.cePerTurn)) + ' CE/轮</span></div>'
          + '<div class="note" style="margin-top:2px">' + esc(f.desc || '') + '</div>'
          + '<div class="row" style="margin-top:4px"><button class="btn" data-gafacrm="' + esc(f.id) + '">拆除</button></div></div>');
      });
      grps.forEach(function(b){
        items.push('<div class="ga-slot-item grp"><div class="row" style="justify-content:space-between">'
          + '<span><b>' + esc(b.name) + '</b> ×' + esc(String(b.qty)) + (b.level > 1 ? ' Lv' + esc(String(b.level)) : '') + '</span>'
          + '<span class="chip sec">集团并网 +' + esc(String(b.cePerTurn)) + ' CE/轮</span></div></div>');
      });
      if(!items.length) items.push('<div class="note" style="margin-top:4px">暂无设施或集团建筑映射。</div>');
      return '<div class="ga-sec-card"><div class="ga-sec-hd"><b>' + esc(sec.name) + '</b>'
        + '<span class="dim">专属 ' + facs.length + '/' + sec.max + ' · 并网 ' + grps.length + '</span></div>'
        + '<div class="note">' + esc(sec.sub || '') + '</div>'
        + items.join('') + '</div>';
    }).join('');
  }
  if($('ga-sec-summary')){
    var gl = (s && s.groupLink) || { count:0, totalQty:0 };
    $('ga-sec-summary').textContent = '集团并网 ' + (gl.count || 0) + ' 种（' + (gl.totalQty || 0) + ' 座）· 每回合回流 ' + gaiaNum(s && s.passiveCe) + ' CE';
  }
  var shop = $('ga-fac-shop');
  if(shop){
    var defs = (s && s.facilityDefs) || [];
    shop.innerHTML = defs.map(function(f){
      var btnTxt = f.builtLv >= f.maxLv ? '已满级' : (f.builtLv > 0 ? ('扩建 Lv' + (f.builtLv + 1) + '（' + f.costCe + ' CE）') : ('建造（' + f.costCe + ' CE）'));
      var disabled = s.testMode ? (f.builtLv >= f.maxLv) : (!f.open || f.builtLv >= f.maxLv || f.sectorFull || (Number(s.ce) || 0) < f.costCe);
      var why = s.testMode
        ? (f.builtLv >= f.maxLv ? '' : '测试模式免耗')
        : (!s.named ? '请先定名星球' : (!f.open ? ('第 ' + f.minEpoch + ' 纪元解锁') : (f.sectorFull ? '该区块专属槽已满' : ((Number(s.ce) || 0) < f.costCe ? '创生能量不足' : ''))));
      return '<div class="card"><div class="row" style="justify-content:space-between">'
        + '<b>' + esc(f.name) + '</b><span class="chip sec">+' + esc(String(f.cePerTurn)) + ' CE/轮</span></div>'
        + '<div class="note" style="margin-top:4px">' + esc(f.desc) + '</div>'
        + '<div class="row" style="margin-top:6px;justify-content:space-between">'
        + '<button class="btn ' + (disabled ? '' : 'pri') + '" data-gafac="' + esc(f.id) + '"' + (disabled ? (' disabled title="' + esc(why) + '"') : '') + '>' + esc(btnTxt) + '</button>'
        + (why ? ('<span class="dim" style="font-size:10.5px">' + esc(why) + '</span>') : '')
        + '</div></div>';
    }).join('');
  }
}

function renderGaiaWb(s){
  var wb = (s && s.wb) || { auto:true, books:[], presets:0 };
  if($('ga-wb-auto')) $('ga-wb-auto').checked = wb.auto !== false;
  if($('ga-wb-state')){
    var bl = wb.books || [];
    $('ga-wb-state').textContent = bl.length
      ? ('已选 ' + bl.length + ' 本（' + bl.join(' / ') + '）' + (wb.presets ? (' · 预设 ' + wb.presets + ' 条') : ''))
      : '尚未选定同步世界书';
  }
  var pick = $('ga-wb-pick');
  if(pick){
    var cands = [];
    try{ cands = ZB.gaia.wbBooks ? (ZB.gaia.wbBooks() || []) : []; }catch(e){ cands = []; }
    var saved = (wb.books || []);
    if(!cands.length){
      pick.innerHTML = '<div class="note">当前没有已挂在全局的世界书。</div>';
    } else {
      pick.innerHTML = '<div class="row" style="flex-wrap:wrap;gap:6px">' + cands.map(function(c){
        var chk = saved.indexOf(c.name) >= 0;
        return '<label class="chip ' + (chk ? 'acc' : 'sec') + '" style="cursor:pointer;display:inline-flex;align-items:center;gap:5px">'
          + '<input type="checkbox" data-gawb="' + esc(c.name) + '"' + (chk ? ' checked' : '') + '>'
          + '<span>' + esc(c.name) + (c.inCustom ? ' · 共用库' : '') + '</span></label>';
      }).join('') + '</div>';
    }
  }
}

var gaWarSelId = 'firepower';

function gaWarPolar(cx, cy, r, deg){
  var rad = (deg - 90) * Math.PI / 180;
  return [+(cx + r * Math.cos(rad)).toFixed(2), +(cy + r * Math.sin(rad)).toFixed(2)];
}

function gaWarWedgePath(cx, cy, rIn, rOut, a0, a1){
  var p1 = gaWarPolar(cx, cy, rOut, a0);
  var p2 = gaWarPolar(cx, cy, rOut, a1);
  var p3 = gaWarPolar(cx, cy, rIn, a1);
  var p4 = gaWarPolar(cx, cy, rIn, a0);
  return 'M' + p1[0] + ' ' + p1[1]
    + ' A' + rOut + ' ' + rOut + ' 0 0 1 ' + p2[0] + ' ' + p2[1]
    + ' L' + p3[0] + ' ' + p3[1]
    + ' A' + rIn + ' ' + rIn + ' 0 0 0 ' + p4[0] + ' ' + p4[1] + ' Z';
}

function renderGaiaWarWheel(s){
  var list = (s && s.warBlessings) || [];
  if(!list.length) return;
  var wheelEl = $('ga-war-wheel');
  var infoEl = $('ga-war-info');
  var dead = s.planet === 'dead';
  var resName = dead ? '战略算力' : '信仰';
  var wheelList = list.filter(function(x){ return x.slot === 'wheel'; });
  var coreItem = list.filter(function(x){ return x.slot === 'core'; })[0] || list[list.length - 1];
  var sel = list.filter(function(x){ return x.id === gaWarSelId; })[0] || list[0];
  gaWarSelId = sel.id;

  if(wheelEl){
    var cx = 140, cy = 140, rIn = 48, rOut = 124;
    var step = 360 / Math.max(1, wheelList.length);
    var gap = 2.6;
    var parts = [
      '<svg viewBox="0 0 280 280" role="img" aria-label="八相战争星轮（含中枢意志）">',
      '<circle cx="140" cy="140" r="131" fill="none" stroke="rgba(var(--viz-acc-rgb, var(--acc-rgb)),.22)" stroke-width="1" stroke-dasharray="3 4"/>',
      '<circle cx="140" cy="140" r="45" fill="none" stroke="rgba(var(--viz-acc-rgb, var(--acc-rgb)),.32)" stroke-width="1"/>'
    ];
    wheelList.forEach(function(w, idx){
      var a0 = idx * step - step / 2 + gap;
      var a1 = idx * step + step / 2 - gap;
      var mid = idx * step;
      var pos = gaWarPolar(cx, cy, 88, mid);
      var on = w.id === sel.id;
      var lit = w.lv > 0;
      var fill = on
        ? 'rgba(var(--viz-acc-rgb, var(--acc-rgb)),.34)'
        : (lit ? 'rgba(var(--viz-acc-rgb, var(--acc-rgb)),.16)' : 'rgba(var(--sunk-rgb),.78)');
      var stroke = on ? 'var(--viz-acc, var(--acc))' : (lit ? 'rgba(var(--viz-acc-rgb, var(--acc-rgb)),.55)' : 'var(--line2)');
      var sw = on ? '1.8' : '1';
      parts.push('<g class="ga-war-sec" data-gawarsel="' + esc(w.id) + '" role="button" tabindex="0">');
      parts.push('<path d="' + gaWarWedgePath(cx, cy, rIn, rOut, a0, a1) + '" fill="' + fill + '" stroke="' + stroke + '" stroke-width="' + sw + '"/>');
      parts.push('<text x="' + pos[0] + '" y="' + (pos[1] - 4) + '" text-anchor="middle" style="pointer-events:none" fill="' + (on || lit ? 'var(--ink-hi)' : 'var(--txt2)') + '" font-size="11.5" font-weight="700">' + esc(w.short) + '</text>');
      parts.push('<text x="' + pos[0] + '" y="' + (pos[1] + 10) + '" text-anchor="middle" style="pointer-events:none" fill="' + (lit ? 'var(--viz-acc, var(--acc))' : 'var(--dim)') + '" font-size="9.5" font-family="var(--font-num)">Lv.' + esc(String(w.lv)) + ' · +' + esc(String(w.pct)) + '%</text>');
      parts.push('</g>');
    });
    if(coreItem){
      var cOn = coreItem.id === sel.id;
      var cLit = coreItem.lv > 0;
      var cFill = cOn ? 'rgba(var(--viz-acc-rgb, var(--acc-rgb)),.38)' : (cLit ? 'rgba(var(--viz-acc-rgb, var(--acc-rgb)),.18)' : 'rgba(var(--panel2-rgb),.88)');
      var cStroke = cOn ? 'var(--viz-acc, var(--acc))' : (cLit ? 'rgba(var(--viz-acc-rgb, var(--acc-rgb)),.65)' : 'var(--line3)');
      parts.push('<g class="ga-war-core" data-gawarsel="' + esc(coreItem.id) + '" role="button" tabindex="0">');
      parts.push('<circle cx="140" cy="140" r="40" fill="' + cFill + '" stroke="' + cStroke + '" stroke-width="' + (cOn ? '2' : '1.2') + '"/>');
      parts.push('<text x="140" y="135" text-anchor="middle" style="pointer-events:none" fill="var(--ink-hi)" font-size="12" font-weight="700">' + esc(coreItem.short) + '</text>');
      parts.push('<text x="140" y="150" text-anchor="middle" style="pointer-events:none" fill="' + (cLit ? 'var(--viz-acc, var(--acc))' : 'var(--dim)') + '" font-size="9.5" font-family="var(--font-num)">Lv.' + esc(String(coreItem.lv)) + ' · +' + esc(String(coreItem.pct)) + '%</text>');
      parts.push('</g>');
    }
    parts.push('</svg>');
    wheelEl.innerHTML = parts.join('');
  }

  if(infoEl){
    var test = !!s.testMode;
    var pills = list.map(function(w){
      return '<button type="button" class="ga-war-pill' + (w.id === sel.id ? ' on' : (w.lv > 0 ? ' has' : '')) + '" data-gawarsel="' + esc(w.id) + '">'
        + esc(w.short) + ' +' + esc(String(w.pct)) + '%</button>';
    }).join('');
    infoEl.innerHTML =
      '<div class="row" style="justify-content:space-between">'
      + '<b>' + esc(sel.name) + ' <span class="chip acc">' + esc(sel.stat) + '</span></b>'
      + '<span class="dim" style="font-size:10.5px">星轮总阶 Lv.' + esc(String(s.warTotalLv || 0)) + '</span>'
      + '</div>'
      + '<div class="row" style="gap:10px;font-size:11.5px">'
      + '<span>当前：<b style="color:var(--acc)">Lv.' + esc(String(sel.lv)) + '（+' + esc(String(sel.pct)) + '%）</b></span>'
      + '<span class="dim">下级：Lv.' + esc(String(sel.lv + 1)) + '（+' + esc(String(sel.pct + 5)) + '%）</span>'
      + '</div>'
      + '<div class="note">' + esc(sel.desc || '') + '（仅对在役单位与自建单位生效，不改原单位库世界书）</div>'
      + '<div class="row" style="flex-wrap:wrap;gap:6px;margin-top:2px">'
      + '<button type="button" class="btn pri" data-gawarup="' + esc(sel.id) + '" data-gawarsteps="1">'
      + (test ? (klIcon('flask-conical') + '测试 +1 级（0 耗）') : ('注能升 1 级（' + esc(gaiaNum(sel.nextCost)) + ' ' + resName + '）')) + '</button>'
      + '<button type="button" class="btn" data-gawarup="' + esc(sel.id) + '" data-gawarsteps="5">'
      + (test ? (klIcon('flask-conical') + '测试 +5 级（0 耗）') : ('连升 5 级（' + esc(gaiaNum(sel.fiveCost)) + ' ' + resName + '）')) + '</button>'
      + (test && (s.warTotalLv > 0) ? '<button type="button" class="btn dang" id="btn-ga-war-reset">清零星轮</button>' : '')
      + '</div>'
      + '<div class="ga-war-pills">' + pills + '</div>';
  }
}

function syncGaiaTestUi(on){
  var flag = !!on;
  if($('gaia-test-mode')) $('gaia-test-mode').checked = flag;
  if($('gaia-test-wrap')) $('gaia-test-wrap').classList.toggle('on', flag);
}

function renderGaia(){
  if(!HOST_OK) return;
  var s = gaiaSafe();
  syncGaiaTestUi(!!s.testMode);
  var epoch = Math.max(0, Math.min(6, Number(s.epoch) || 0));
  var dead = s.planet === 'dead';
  var tel = s.telemetry || { rows:[], harmony:0 };

  if($('ga-planet-v')){
    $('ga-planet-v').textContent = s.named ? (s.name || '未命名') : '未命名';
    $('ga-planet-v').title = (s.planetLabel || '') + ' · ' + (s.epochName || '');
  }
  if($('ga-epoch')) $('ga-epoch').textContent = String(epoch) + ' / ' + String(s.epochMax || 6);
  if($('ga-ce')) $('ga-ce').textContent = gaiaNum(s.ce);
  if($('ga-godc-lbl')) $('ga-godc-lbl').textContent = dead ? '核心结晶' : '神性结晶';
  if($('ga-godc')) $('ga-godc').textContent = String(Number(s.god) || 0);
  if($('ga-harmony')) $('ga-harmony').textContent = String(tel.harmony || 0) + '%';
  if($('ga-total')) $('ga-total').textContent = String(Math.max(0, Math.min(100, Math.round(s.total || 0)))) + '%';

  if($('ga-migrate-tip')){
    if(s.migratedFrom === 2){
      $('ga-migrate-tip').style.display = '';
      $('ga-migrate-tip').textContent = '已自动继承 v4.x 星球与女神进度；你可以随时继续重塑，或在需要时点击「重置星球」开启全新旅途。';
    } else {
      $('ga-migrate-tip').style.display = 'none';
    }
  }

  syncGaiaBadge();

  if($('ga-intro')){
    var introRoute = s.planet === 'dead' ? 'dead' : 'life';
    $('ga-intro').setAttribute('data-route', introRoute);
    if($('gi-routes')){
      Array.prototype.forEach.call($('gi-routes').querySelectorAll('button[data-gi-planet]'), function(btn){
        var isOn = btn.getAttribute('data-gi-planet') === introRoute;
        btn.classList.toggle('on', isOn);
        btn.setAttribute('aria-checked', isOn ? 'true' : 'false');
      });
    }
    if(s.named) $('ga-intro').style.display = 'none';
    else if(!$('ga-intro').classList.contains('zb-out')) $('ga-intro').style.display = '';
  }

  if($('ga-planet')){
    var ph = '<option value="life">有生命行星（女神神国）</option><option value="dead">死星（主脑要塞）</option>';
    if($('ga-planet').getAttribute('data-sig') !== ph){ $('ga-planet').innerHTML = ph; $('ga-planet').setAttribute('data-sig', ph); }
    $('ga-planet').value = s.planet || 'life';
    $('ga-planet').disabled = !s.testMode && (!!s.born || epoch > 0);
  }
  if($('ga-tilt-sel')){
    var th = '<option value="">（随物资自然偏向）</option>'
      + '<option value="mech">' + (dead ? '械皇天体（科技）' : '机械盖亚（科技）') + '</option>'
      + '<option value="arcane">' + (dead ? '秘法死星（魔法）' : '幻想盖亚（魔法）') + '</option>'
      + '<option value="blood">' + (dead ? '血肉母巢（血肉）' : '血色盖亚（血肉）') + '</option>';
    if($('ga-tilt-sel').getAttribute('data-sig') !== th){ $('ga-tilt-sel').innerHTML = th; $('ga-tilt-sel').setAttribute('data-sig', th); }
    $('ga-tilt-sel').value = s.tiltLock ? s.tiltLock : (s.tiltManual || '');
    $('ga-tilt-sel').disabled = !s.testMode && !!s.tiltLock;
  }
  if($('ga-namein') && s.named && document.activeElement !== $('ga-namein')){
    $('ga-namein').placeholder = '改名（现名：' + (s.name || '') + '）';
  }
  if($('ga-tilt-badge')) $('ga-tilt-badge').textContent = s.tiltLabel || '原初盖亚';

  if($('ga-globe')) $('ga-globe').innerHTML = gaiaSvgPlanet(s);
  if($('ga-globe-cap')){
    $('ga-globe-cap').textContent = (s.named ? s.name : '未定名星胚') + ' · ' + (s.epochName || '待激活');
  }
  if($('ga-year-lbl')) $('ga-year-lbl').textContent = '行星历 第 ' + (Number(s.planetYear) || 1) + ' 年';

  if($('ga-eco')){
    var rowsHtml = (tel.rows || []).map(function(r){
      return '<div class="ga-ax-row" title="' + esc(r.desc || '') + '">'
        + '<div class="ga-ax-hd"><b>' + esc(r.label) + '</b><span>' + esc(String(r.value)) + ' / 100</span></div>'
        + '<div class="ga-ax-bar"><i style="width:' + esc(String(r.value)) + '%"></i></div></div>';
    }).join('');
    var te = s.traitEffects || {};
    var metaChips = [
      '<span class="chip sec">' + esc(s.planetLabel || '') + '</span>',
      '<span class="chip acc">并网 +' + esc(gaiaNum(s.passiveCe)) + ' CE/轮</span>'
    ];
    if(te.ceDisc > 0) metaChips.push('<span class="chip amber">注入增效 +' + Math.round(te.ceDisc * 100) + '%</span>');
    $('ga-eco').innerHTML = rowsHtml + '<div class="ga-ax-meta">' + metaChips.join('') + '</div>';
  }

  var card = $('ga-epoch-card');
  if(card){
    var c = s.cur;
    if(!c){
      card.innerHTML = epoch > 0
        ? '<div class="note">六个纪元已全部竣工，「' + esc(s.name || '这颗星球') + '」已成为永恒的' + (dead ? '亚空间天体要塞。' : '伊甸神国，她正在圣域中等候你。') + '</div>'
        : '<div class="note">赐予星名后开启第一纪元；点击顶部「创生能量」可兑换或献祭集团物资充能。</div>';
    } else {
      var h = [];
      h.push('<div class="row" style="justify-content:space-between"><b>第 ' + esc(String(c.id)) + ' 纪元 · ' + esc(c.name) + '</b><span class="dim">' + esc(c.sub || '') + '</span></div>');
      h.push('<div class="ga-pbar"><i style="width:' + esc(String(s.progress || 0)) + '%"></i></div>');
      h.push('<div class="row" style="justify-content:space-between;margin-top:6px;font-size:11.5px">'
        + '<span>进度 <b>' + esc(String(s.progress || 0)) + '%</b></span>'
        + '<span class="dim">' + esc(gaiaNum(s.put)) + ' / ' + esc(gaiaNum(s.cost)) + ' CE</span></div>');
      if(c.goal) h.push('<div class="note" style="margin-top:6px">圣谕目标：' + esc(c.goal) + '</div>');
      var work = c.work || [];
      if(work.length){
        h.push('<div style="margin-top:6px">' + work.map(function(w){
          return '<span class="chip sec" style="margin:3px 6px 0 0">' + esc(w) + '</span>';
        }).join('') + '</div>');
      }
      card.innerHTML = h.join('');
    }
  }

  var anom = s.anom;
  if($('ga-anom-sec')) $('ga-anom-sec').style.display = anom ? '' : 'none';
  if(anom && $('ga-anom')){
    var ah = ['<div class="card"><b>第 ' + esc(String(anom.epoch)) + ' 纪元 · ' + esc(anom.title) + '</b>'
      + '<div class="note" style="margin-top:4px">' + esc(anom.text) + '</div>'
      + '<div class="row" style="margin-top:8px">'];
    (anom.options || []).forEach(function(o){
      var off = o.can === false;
      ah.push('<button class="btn ' + (off ? '' : 'pri') + '" data-ganom="' + esc(o.id) + '"'
        + (off ? ' disabled title="创生能量不够"' : '') + '>'
        + esc(o.label) + (o.cost ? ' <span class="dim">' + esc(gaiaNum(o.cost)) + ' CE</span>' : '') + '</button>');
    });
    ah.push('</div><div class="note" style="margin-top:6px">' + (anom.options || []).map(function(o){
      return '<div>· ' + esc(o.label) + '：' + esc(o.desc || '') + (o.cost ? '（' + esc(gaiaNum(o.cost)) + ' CE）' : '') + '</div>';
    }).join('') + '</div></div>');
    $('ga-anom').innerHTML = ah.join('');
  }

  renderGaiaSectors(s);

  if($('ga-feed-sec')) $('ga-feed-sec').style.display = s.canFeed ? '' : 'none';
  if($('ga-feed-locked')) $('ga-feed-locked').style.display = s.canFeed ? 'none' : '';
  if($('ga-feed-title')) $('ga-feed-title').textContent = dead ? '星核材料淬炼' : '神性胎教';
  if($('ga-feed-locked-msg')){
    $('ga-feed-locked-msg').textContent = s.born ? '核心已降诞/上线，孕育淬炼阶段圆满结束。' : '抵达第 4 纪元「翠绿纪元」后开启孕育胎教 / 星核淬炼。';
  }
  gaiaFillMats();

  var relics = s.relics || [];
  if($('ga-relic-sec')) $('ga-relic-sec').style.display = relics.length ? '' : 'none';
  if($('ga-relic-title')) $('ga-relic-title').textContent = dead ? '星核伴生模块' : '伴生信物';
  if(relics.length && $('ga-relic')){
    $('ga-relic').innerHTML = relics.map(function(r){
      return '<div class="card" style="margin-top:6px"><b>' + esc(r.name || '信物') + '</b>'
        + ' <span class="chip sec">' + esc(r.grade || '') + '</span>'
        + '<div class="note" style="margin-top:4px">' + esc(r.text || '') + '</div></div>';
    }).join('');
  }

  if($('ga-god-sec')) $('ga-god-sec').style.display = (s.alive && s.named && s.goddessOpen) ? '' : 'none';
  if($('ga-core-sec')) $('ga-core-sec').style.display = (!s.alive && s.named && s.coreOpen) ? '' : 'none';
  if($('ga-will-locked')) $('ga-will-locked').style.display = ((s.alive && s.named && s.goddessOpen) || (!s.alive && s.named && s.coreOpen)) ? 'none' : '';

  if($('ga-godbox')){
    var glock = !!s.goddessLock;
    Array.prototype.forEach.call($('ga-godbox').querySelectorAll('input,select,button'), function(el){ el.disabled = glock; });
    $('ga-godbox').title = glock ? '她已经降诞：模样定下了，改不了' : '';
  }
  if($('ga-god-sec-title')) $('ga-god-sec-title').textContent = '星球女神' + (s.goddessLock ? '（已定形）' : '');
  if($('ga-godlive')) $('ga-godlive').style.display = (s.alive && s.born) ? '' : 'none';
  if(s.alive && s.named) gaiaFillGoddess(s);
  if(s.alive && s.born){ renderGodLive(s); gaiaGodAuto(s); }

  if($('ga-corebox')){
    var clock = !!s.coreLock;
    Array.prototype.forEach.call($('ga-corebox').querySelectorAll('input,select,button'), function(el){ el.disabled = clock; });
    $('ga-corebox').title = clock ? '死星已合拢上线：规格已锁死' : '';
  }
  if($('ga-core-sec-title')) $('ga-core-sec-title').textContent = '星核主脑' + (s.coreLock ? '（已定型）' : '');
  if(!s.alive && s.named) gaiaFillCore(s);
  gaiaFillPresets(s);

  renderGaiaWb(s);

  if($('ga-godside')) $('ga-godside').style.display = (s.born || s.testMode) ? '' : 'none';
  if(s.born || s.testMode){
    if($('ga-godside-title')) $('ga-godside-title').textContent = dead ? '天体要塞统筹中枢' : '神国圣域';
    if($('ga-faith-lbl')) $('ga-faith-lbl').textContent = dead ? '战略算力' : '信仰';
    if($('ga-war-hd')) $('ga-war-hd').textContent = dead ? '八相战备星盘 · 九维常驻超频' : '八相战争星轮 · 九维常驻赐福';
    if($('ga-bless-hd')) $('ga-bless-hd').textContent = dead ? '轨道战略指令' : '神国赐福';
    if($('ga-wonders-hd')) $('ga-wonders-hd').textContent = dead ? '天体超级工程' : '奇观圣迹';
    if($('ga-faith')) $('ga-faith').textContent = gaiaNum(Math.floor(Number(s.faith) || 0));
    if($('ga-faith-pend')) $('ga-faith-pend').textContent = gaiaNum(Math.floor(Number(s.faithPending) || 0));
    if($('ga-faith-rate')) $('ga-faith-rate').textContent = gaiaNum(s.faithRate);
    if($('ga-faith-cap')) $('ga-faith-cap').textContent = String(s.faithCap || 24) + ' 小时';
    renderGaiaWarWheel(s);
    if($('ga-blessings')){
      $('ga-blessings').innerHTML = (s.blessingDefs || []).map(function(b){
        return '<div class="card"><div class="row" style="justify-content:space-between">'
          + '<b>' + esc(b.name) + '</b>'
          + (b.active ? '<span class="chip acc">已激活</span>' : '<span class="dim">' + esc(gaiaNum(b.cost)) + '</span>')
          + '</div><div class="note" style="margin-top:4px">' + esc(b.desc) + '</div>'
          + '<div class="row" style="margin-top:6px"><button class="btn pri" data-gabless="' + esc(b.id) + '">'
          + (b.active ? '续期加持（' : '发动（') + esc(gaiaNum(b.cost)) + (dead ? ' 算力）' : ' 信仰）') + '</button></div></div>';
      }).join('');
    }
    if($('ga-wonders')){
      $('ga-wonders').innerHTML = (s.wonderDefs || []).map(function(w){
        var btn = w.built
          ? '<span class="chip acc">已建成</span>'
          : '<button class="btn pri" data-gawonder="' + esc(w.id) + '">花 ' + esc(gaiaNum(w.cost)) + (dead ? ' 算力修建' : ' 信仰修建') + '</button>';
        return '<div class="card" style="margin-top:6px"><div class="row" style="justify-content:space-between">'
          + '<b>' + esc(w.name) + '</b><span class="dim">产出 +' + esc(gaiaNum(w.rate * 100)) + '%</span></div>'
          + '<div class="note" style="margin-top:4px">' + esc(w.desc || '') + '</div>'
          + '<div class="row" style="margin-top:6px">' + btn + '</div></div>';
      }).join('');
    }
  }

  renderGaiaTraits(s);
  renderGaiaEvents(s);
}

function renderGaiaTraits(s){
  var box = $('ga-traits');
  if(!box) return;
  var list = (s && s.traits) || [];
  if($('ga-trait-cnt')) $('ga-trait-cnt').textContent = list.length + ' 项特质';
  if(!list.length){
    box.innerHTML = '<div class="note">尚未解锁行星特质——推进纪元事件或处理亚空间异象即可凝成永久特质。</div>';
    return;
  }
  box.innerHTML = list.map(function(t){
    return '<div class="ga-trait-card"><div class="row" style="justify-content:space-between">'
      + '<b>' + esc(t.name) + '</b><span class="chip acc">' + esc(t.badge || '特质') + '</span></div>'
      + '<div class="note" style="margin-top:4px">' + esc(t.desc) + '</div>'
      + '<div style="margin-top:4px;font-size:11px;color:var(--acc)">' + esc(t.effectText) + '</div></div>';
  }).join('');
}

function renderGaiaEvents(s){
  var box = $('gaevents');
  if(!box) return;
  var evs = (s && s.events) || [];
  if(!evs.length){
    box.innerHTML = '<div class="note">还没有世界事件记录。</div>';
    return;
  }
  box.innerHTML = evs.slice().reverse().map(function(e){
    return '<div class="card" style="margin-top:6px"><div class="row" style="justify-content:space-between">'
      + '<b>' + esc(e.title) + '</b><span class="dim">第 ' + esc(String(e.epoch)) + ' 纪元</span></div>'
      + '<div class="note" style="margin-top:4px">' + esc(e.text) + '</div>'
      + (e.gain ? '<div class="note" style="margin-top:4px;color:var(--acc)">' + esc(e.gain) + '</div>' : '')
      + '</div>';
  }).join('');
}

function gaiaCall(fn, args){
  try{ return fn.apply(null, args || []) || { ok:false, msg:'没有回应' }; }
  catch(e){ return { ok:false, msg: String(e && e.message ? e.message : e) }; }
}

function gaiaReadWbChecked(){
  var pick = $('ga-wb-pick');
  if(!pick) return [];
  var out = [];
  Array.prototype.forEach.call(pick.querySelectorAll('input[data-gawb]'), function(cb){
    if(cb.checked) out.push(cb.getAttribute('data-gawb'));
  });
  return out;
}

function bindGaia(){
  function gaiaIntroOff(goName){
    var box = $('ga-intro');
    if(box && !box.classList.contains('zb-out')){
      box.classList.add('zb-out');
      setTimeout(function(){ if(box) box.style.display = 'none'; }, 580);
    }
    if(goName) setTimeout(function(){ if($('ga-namein')){ try{ $('ga-namein').focus(); }catch(e){ swallow('cap', '恢复焦点与选区', e); } } }, 600);
  }
  function gaiaIntroSubmitName(){
    var inp = $('gi-namein');
    var v = inp ? String(inp.value || '').trim() : '';
    if(!v){ gaiaIntroOff(true); return; }
    var r = gaiaCall(ZB.gaia.name, [v]);
    if(!r.ok){ toast(r.msg || '起不了名字', 'err'); return; }
    if(inp) inp.value = '';
    gaiaIntroOff(false);
    renderGaia(); renderBrief();
    toast('星球定名「' + r.name + '」', 'ok');
  }
  if($('gi-routes')){
    $('gi-routes').addEventListener('click', function(ev){
      var btn = ev.target && ev.target.closest ? ev.target.closest('button[data-gi-planet]') : null;
      if(!btn) return;
      var k = btn.getAttribute('data-gi-planet') === 'dead' ? 'dead' : 'life';
      var r = gaiaCall(ZB.gaia.setPlanet, [k]);
      if(!r.ok){ toast(r.msg || '改不了', 'err'); renderGaia(); return; }
      if($('ga-intro')) $('ga-intro').setAttribute('data-route', k);
      renderGaia(); renderBrief();
    });
  }
  if($('gi-namein')){
    $('gi-namein').addEventListener('keydown', function(ev){
      if(ev.key === 'Enter'){ ev.preventDefault(); gaiaIntroSubmitName(); }
    });
  }
  if($('btn-ga-intro-name')) $('btn-ga-intro-name').addEventListener('click', gaiaIntroSubmitName);
  if($('btn-ga-intro-go')) $('btn-ga-intro-go').addEventListener('click', function(){ gaiaIntroOff(false); });

  if($('gaia-test-mode')){
    $('gaia-test-mode').addEventListener('change', function(){
      var on = !!$('gaia-test-mode').checked;
      try{
        if(ZB && ZB.gaia && ZB.gaia.testMode) ZB.gaia.testMode(on);
        else if(ZB && ZB.augment && ZB.augment.testMode) ZB.augment.testMode(on);
      }catch(e){ swallow('user', '用户操作', e); }
      syncGaiaTestUi(on);
      renderGaia(); renderAug(); renderUnits(); renderBrief();
      if($('sheet') && $('sheet').classList && $('sheet').classList.contains('on') && $('sh-body') && augPickSlot){
        try{ $('sh-body').innerHTML = augPickerBody(augPickSlot); }catch(e){ swallow('noisy', '刷新改造选件弹窗', e); }
      }
      toast(on
        ? '已开启测试模式：解除整个改造终端（星球改造 + 个人定制）的门槛、冷却与费用限制'
        : '已关闭测试模式：恢复改造终端正常品级、纪元、冷却与费用校验', 'ok');
    });
  }

  if($('ga-subtabs')){
    $('ga-subtabs').addEventListener('click', function(ev){
      var btn = ev.target && ev.target.closest ? ev.target.closest('button[data-gatab]') : null;
      if(!btn) return;
      gaiaTabSet(btn.getAttribute('data-gatab'));
    });
  }

  if($('btn-ga-name')){
    $('btn-ga-name').addEventListener('click', function(){
      var v = $('ga-namein') ? $('ga-namein').value : '';
      var r = gaiaCall(ZB.gaia.name, [v]);
      if(!r.ok){ toast(r.msg || '起不了名字', 'err'); return; }
      if($('ga-namein')) $('ga-namein').value = '';
      renderGaia(); renderBrief();
      toast('星球定名「' + r.name + '」', 'ok');
    });
  }

  if($('ga-planet')){
    $('ga-planet').addEventListener('change', function(){
      var k = $('ga-planet').value;
      var r = gaiaCall(ZB.gaia.setPlanet, [k]);
      if(!r.ok){ toast(r.msg || '改不了', 'err'); renderGaia(); return; }
      toast(k === 'dead' ? '切换至死星路线：铸造星核主脑与天体要塞' : '切换至有生命行星：孕育星球女神与神国', 'ok');
      renderGaia(); renderBrief();
    });
  }

  if($('ga-tilt-sel')){
    $('ga-tilt-sel').addEventListener('change', function(){
      var r = gaiaCall(ZB.gaia.setTilt, [$('ga-tilt-sel').value]);
      if(!r.ok) toast(r.msg || '改不了', 'err');
      renderGaia(); renderBrief();
    });
  }

  if($('btn-ga-patrol')){
    $('btn-ga-patrol').addEventListener('click', function(){
      var r = gaiaCall(ZB.gaia.patrol, []);
      if(!r.ok){ toast(r.msg || '无法巡视', 'err'); return; }
      if(r.text) gaFill(r.text);
    });
  }

  if($('btn-ga-reset')){
    $('btn-ga-reset').addEventListener('click', async function(){
      if(!await dlgConfirm('把星球打回原点：纪元、创生能量、设施、特质、异象、信物、神国与核心意志全部清空。集团仓库和账本不动。')) return;
      gaiaCall(ZB.gaia.reset, []);
      gaiaGodAutoTried = false;
      if($('gi-namein')) $('gi-namein').value = '';
      if($('ga-intro')){ $('ga-intro').classList.remove('zb-out'); $('ga-intro').style.display = ''; }
      renderGaia(); renderBrief();
      toast('星球已重置：回到初见虚无的那一刻', 'ok');
    });
  }

  if($('btn-ga-gaze')){
    $('btn-ga-gaze').addEventListener('click', function(){
      var r = gaiaCall(ZB.gaia.gaze, []);
      if(!r.ok){ toast(r.msg || '看不了', 'err'); return; }
      renderGaia();
      toast('凝视：+2 CE', 'ok');
      if(r.text) gaFill('（凝视「' + (gaiaSafe().name || '星球') + '」）\n' + r.text);
    });
  }

  if($('btn-ga-pour')){
    $('btn-ga-pour').addEventListener('click', function(){
      var s = gaiaSafe();
      var raw = $('ga-pour-n') ? $('ga-pour-n').value : '';
      var n = Number(raw);
      if(raw === '' || !isFinite(n) || !(n > 0)){
        var room = Math.max(0, Math.ceil((Number(s.cost) || 0) - (Number(s.put) || 0)));
        if(s.testMode){
          n = room > 0 ? room : 1;
        } else {
          n = Math.min(room, Math.floor(Number(s.ce) || 0));
          if(!(n > 0)){ toast('创生能量不够注入 1 点：先充能或凝视', 'err'); return; }
        }
      }
      var r = gaiaCall(ZB.gaia.pour, [n]);
      if(!r.ok){ toast(r.msg || '注入不了', 'err'); return; }
      if($('ga-pour-n')) $('ga-pour-n').value = '';
      renderGaia(); renderBrief();
      toast('注入 ' + gaiaNum(r.ce) + ' CE，进度 ' + Math.round(gaiaSafe().progress || 0) + '%', 'ok');
      if(r.evText) gaFill(r.evText);
      if(r.anomNote) toast('亚空间异象「' + r.anomNote + '」出现了', 'err');
    });
  }

  if($('btn-ga-break')){
    $('btn-ga-break').addEventListener('click', function(){
      var before = gaiaSafe();
      var r = gaiaCall(ZB.gaia.breakthrough, []);
      if(!r.ok){ toast(r.msg || '推不动', 'err'); return; }
      renderGaia(); renderBrief();
      var after = gaiaSafe();
      if(after.born && !before.born){
        toast(after.alive ? '创世纪元完成：她降诞了' : '创世纪元完成：天体要塞合拢上线', 'ok');
        var txt = '';
        try{ txt = after.alive ? (ZB.gaia.goddessText() || '') : (ZB.gaia.coreText() || ''); }catch(e){ txt = ''; }
        if(txt && r.evText) gaFill(txt + String.fromCharCode(10, 10) + r.evText);
        else if(txt) gaFill(txt);
        else if(r.evText) gaFill(r.evText);
        return;
      }
      toast('纪元推进到「' + (after.epochName || '') + '」', 'ok');
      var nar = '';
      var narK = Number(after.epoch) || 1;
      try{ nar = ZB.gaia.narrate(narK) || ''; }catch(e){ nar = ''; }
      if(r.evText) gaFill((nar ? (nar + String.fromCharCode(10, 10)) : '') + r.evText);
      else if(nar) gaFill(nar);
    });
  }

  if($('ga-anom')){
    $('ga-anom').addEventListener('click', function(ev){
      var btn = ev.target && ev.target.closest ? ev.target.closest('[data-ganom]') : null;
      if(!btn) return;
      var r = gaiaCall(ZB.gaia.anomalyPick, [btn.getAttribute('data-ganom')]);
      if(!r.ok){ toast(r.msg || '处理不了', 'err'); return; }
      renderGaia(); renderBrief();
      toast('异象已决断' + (r.bits && r.bits.length ? '：' + r.bits.join('、') : ''), 'ok');
      if(r.text) gaFill(r.text);
    });
  }

  if($('ga-fac-shop')){
    $('ga-fac-shop').addEventListener('click', function(ev){
      var btn = ev.target && ev.target.closest ? ev.target.closest('[data-gafac]') : null;
      if(!btn) return;
      var r = gaiaCall(ZB.gaia.buildFacility, [btn.getAttribute('data-gafac')]);
      if(!r.ok){ toast(r.msg || '建造失败', 'err'); return; }
      renderGaia(); renderBrief();
      toast('设施建设成功（Lv' + r.lv + '）', 'ok');
    });
  }
  if($('ga-sectors')){
    $('ga-sectors').addEventListener('click', async function(ev){
      var btn = ev.target && ev.target.closest ? ev.target.closest('[data-gafacrm]') : null;
      if(!btn) return;
      if(!await dlgConfirm('确认拆除这座行星专属设施？拆除不会退还已消耗的创生能量。')) return;
      var r = gaiaCall(ZB.gaia.removeFacility, [btn.getAttribute('data-gafacrm')]);
      if(!r.ok){ toast(r.msg || '拆除失败', 'err'); return; }
      renderGaia(); renderBrief();
      toast('已拆除设施', 'ok');
    });
  }

  function gaCrSyncPrice(rollFrom){
    var el = $('ga-cr-cost');
    if(!el) return;
    var n = Math.max(0, Math.floor(Number($('ga-cr') ? $('ga-cr').value : 0) || 0));
    var raw = n * 100;
    var rate = (typeof cpArmed === 'object') ? cpArmed.gaia : 0;
    var disc = (rate && ZB && ZB.coupons) ? ZB.coupons.calc(raw, rate) : { raw: raw, final: raw, saved: 0, rate: 0 };
    if(!n){
      el.innerHTML = rate && typeof couponMiniPillHtml === 'function' ? couponMiniPillHtml(rate) : '';
    } else if(rate && disc.saved > 0){
      el.innerHTML = (typeof couponMiniPillHtml === 'function' ? couponMiniPillHtml(rate) : '')
        + '<span id="ga-cr-num">' + fmt(disc.final) + ' CR</span>'
        + '<span class="cp-save-line">−' + fmt(disc.saved) + ' CR</span>';
      if(typeof rollFrom === 'number' && typeof couponRollPrice === 'function'){
        couponRollPrice($('ga-cr-num'), rollFrom, disc.final, ' CR');
      }
    } else {
      el.textContent = fmt(raw) + ' CR';
    }
    var clr = el.querySelector('[data-cp-clear]');
    if(clr) clr.addEventListener('click', function(){ cpArmed.gaia = 0; gaCrSyncPrice(); gaCrSyncStrip(); });
  }
  function gaCrSyncStrip(){
    var slot = $('ga-cp-slot');
    if(!slot || typeof renderCouponStrip !== 'function') return;
    renderCouponStrip(slot, {
      armed: cpArmed.gaia,
      targetEl: function(){ return $('ga-cr-cost') && $('ga-cr-cost').textContent ? $('ga-cr-cost') : $('btn-ga-cr'); },
      onPick: function(rate, animated){
        var n = Math.max(0, Math.floor(Number($('ga-cr') ? $('ga-cr').value : 0) || 0));
        var raw = n * 100;
        var prev = (cpArmed.gaia && ZB && ZB.coupons) ? ZB.coupons.calc(raw, cpArmed.gaia).final : raw;
        cpArmed.gaia = rate;
        gaCrSyncPrice(animated ? prev : null);
        gaCrSyncStrip();
      }
    });
  }
  if($('ga-cr')) $('ga-cr').addEventListener('input', function(){ gaCrSyncPrice(); });

  function gaChargeShow(on){
    var box = $('ga-charge');
    if(!box) return;
    box.style.display = on ? '' : 'none';
    if(on){
      if(typeof cpArmed === 'object') cpArmed.gaia = 0;
      gaiaFillMats();
      gaCrSyncPrice();
      gaCrSyncStrip();
      if($('ga-cr')){ try{ $('ga-cr').focus(); }catch(e){ swallow('cap', '恢复焦点与选区', e); } }
    }
  }
  if($('ga-ce-box')) $('ga-ce-box').addEventListener('click', function(){ gaChargeShow(true); });
  if($('btn-ga-charge-x')) $('btn-ga-charge-x').addEventListener('click', function(){ gaChargeShow(false); });
  if($('ga-charge')) $('ga-charge').addEventListener('click', function(ev){
    if(ev.target && ev.target.className === 'ga-mask') gaChargeShow(false);
  });

  if($('btn-ga-cr')){
    $('btn-ga-cr').addEventListener('click', function(){
      var n = Number($('ga-cr') ? $('ga-cr').value : 0);
      var useRate = (typeof cpArmed === 'object') ? cpArmed.gaia : 0;
      var r = gaiaCall(ZB.gaia.chargeCr, [n, useRate]);
      if(!r.ok){ toast(r.msg || '换不了', 'err'); return; }
      if(typeof cpArmed === 'object') cpArmed.gaia = 0;
      if(typeof syncCouponBadge === 'function') syncCouponBadge();
      if($('ga-cr')) $('ga-cr').value = '';
      gaCrSyncPrice(); gaCrSyncStrip();
      refreshCash(); renderGaia(); renderBrief(); gaiaFillMats();
      toast('换得 ' + gaiaNum(r.ce) + ' CE，花了 ' + fmt(r.cr) + ' CR', 'ok');
    });
  }

  if($('btn-ga-mat')){
    $('btn-ga-mat').addEventListener('click', function(){
      var mat = $('ga-mat') ? $('ga-mat').value : '';
      var qty = $('ga-mat-n') ? $('ga-mat-n').value : '';
      if(!mat){ toast('仓库里没有可献祭的物资', 'err'); return; }
      var r = gaiaCall(ZB.gaia.chargeMat, [mat, qty]);
      if(!r.ok){ toast(r.msg || '献祭不了', 'err'); return; }
      if($('ga-mat-n')) $('ga-mat-n').value = '';
      renderGaia(); renderBrief(); gaiaFillMats();
      toast('献祭 ' + r.mat + ' ' + fmtQty(r.n) + '，换得 ' + gaiaNum(r.ce) + ' CE', 'ok');
    });
  }

  if($('btn-ga-feed')){
    $('btn-ga-feed').addEventListener('click', function(){
      var mat = $('ga-feed-mat') ? $('ga-feed-mat').value : '';
      var qty = $('ga-feed-n') ? $('ga-feed-n').value : '';
      if(!mat && !(gaiaSafe().testMode)){ toast('仓库是空的，没什么能融入核心', 'err'); return; }
      var r = gaiaCall(ZB.gaia.feed, [mat, qty]);
      if(!r.ok){ toast(r.msg || '融入失败', 'err'); return; }
      if($('ga-feed-n')) $('ga-feed-n').value = '';
      renderGaia(); renderBrief();
      toast('结晶 +' + r.n + '（共 ' + r.god + '）', 'ok');
    });
  }

  if($('btn-ga-harvest')){
    $('btn-ga-harvest').addEventListener('click', function(){
      var r = gaiaCall(ZB.gaia.harvest, []);
      if(!r.ok){ toast(r.msg || '收不到', 'err'); return; }
      renderGaia(); renderBrief();
      toast('收取 ' + gaiaNum(r.got), 'ok');
    });
  }
  if($('btn-ga-exchange')){
    $('btn-ga-exchange').addEventListener('click', function(){
      var r = gaiaCall(ZB.gaia.exchangeFaith, []);
      if(!r.ok){ toast(r.msg || '兑不了', 'err'); return; }
      renderGaia(); renderBrief();
      toast('凝聚成 ' + gaiaNum(r.ce) + ' CE', 'ok');
    });
  }
  if($('ga-war-wrap')){
    $('ga-war-wrap').addEventListener('click', function(ev){
      var selEl = ev.target && ev.target.closest ? ev.target.closest('[data-gawarsel]') : null;
      if(selEl){
        var nextId = selEl.getAttribute('data-gawarsel');
        if(nextId){ gaWarSelId = nextId; renderGaia(); }
        return;
      }
      var upBtn = ev.target && ev.target.closest ? ev.target.closest('[data-gawarup]') : null;
      if(upBtn){
        var id = upBtn.getAttribute('data-gawarup');
        var steps = Number(upBtn.getAttribute('data-gawarsteps')) || 1;
        var r = gaiaCall(ZB.gaia.upgradeWar, [id, steps]);
        if(!r.ok){ toast(r.msg || '祝圣失败', 'err'); return; }
        renderGaia();
        try{ renderUnits(); renderRoster(); renderBrief(); }catch(e){ swallow('noisy', '刷新联动界面', e); }
        toast('「' + r.name + '」升至 Lv.' + r.lv + '（' + r.stat + ' +' + r.pct + '%）', 'ok');
        return;
      }
      var rst = ev.target && ev.target.closest ? ev.target.closest('#btn-ga-war-reset') : null;
      if(rst){
        var r2 = gaiaCall(ZB.gaia.resetWar, []);
        if(!r2.ok){ toast(r2.msg || '清零失败', 'err'); return; }
        renderGaia();
        try{ renderUnits(); renderRoster(); renderBrief(); }catch(e){ swallow('noisy', '刷新联动界面', e); }
        toast('已清零战争星轮赐福', 'ok');
      }
    });
    $('ga-war-wrap').addEventListener('keydown', function(ev){
      if(ev.key !== 'Enter' && ev.key !== ' ') return;
      var selEl = ev.target && ev.target.closest ? ev.target.closest('[data-gawarsel]') : null;
      if(!selEl) return;
      ev.preventDefault();
      var nextId = selEl.getAttribute('data-gawarsel');
      if(nextId){ gaWarSelId = nextId; renderGaia(); }
    });
  }
  if($('ga-blessings')){
    $('ga-blessings').addEventListener('click', function(ev){
      var btn = ev.target && ev.target.closest ? ev.target.closest('[data-gabless]') : null;
      if(!btn) return;
      var r = gaiaCall(ZB.gaia.activateBlessing, [btn.getAttribute('data-gabless')]);
      if(!r.ok){ toast(r.msg || '发动失败', 'err'); return; }
      renderGaia(); renderBrief();
      toast('已发动「' + r.name + '」', 'ok');
      if(r.text) gaFill(r.text);
    });
  }
  if($('ga-wonders')){
    $('ga-wonders').addEventListener('click', function(ev){
      var btn = ev.target && ev.target.closest ? ev.target.closest('[data-gawonder]') : null;
      if(!btn) return;
      var r = gaiaCall(ZB.gaia.buildWonder, [btn.getAttribute('data-gawonder')]);
      if(!r.ok){ toast(r.msg || '建不起来', 'err'); return; }
      renderGaia(); renderBrief();
      toast('建成「' + r.wonder + '」', 'ok');
      var txt = '';
      try{ txt = ZB.gaia.wonderText() || ''; }catch(e){ txt = ''; }
      if(txt) gaFill(txt);
    });
  }

  GAIA_LOOK_KINDS.forEach(function(kind){
    var sel = $('ga-look-' + kind);
    var ci = $('ga-look-' + kind + '-c');
    if(sel){
      sel.addEventListener('change', function(){
        if(ci){ ci.disabled = sel.value !== 'custom'; if(sel.value === 'custom') ci.focus(); }
      });
    }
  });
  GAIA_CORE_KINDS.forEach(function(kind){
    var sel = $('ga-core-' + kind);
    var ci = $('ga-core-' + kind + '-c');
    if(sel){
      sel.addEventListener('change', function(){
        if(ci){ ci.disabled = sel.value !== 'custom'; if(sel.value === 'custom') ci.focus(); }
      });
    }
  });

  if($('ga-god-preset')){
    $('ga-god-preset').addEventListener('change', function(){
      var id = $('ga-god-preset').value;
      if(!id) return;
      var list = [];
      try{ list = ZB.gaia.wbPresets ? (ZB.gaia.wbPresets() || []) : []; }catch(e){ list = []; }
      var hit = list.filter(function(x){ return x.id === id; })[0];
      if(!hit) return;
      if($('ga-god-name')) $('ga-god-name').value = hit.name || '';
      if($('ga-god-voice') && hit.voice) $('ga-god-voice').value = hit.voice;
      if($('ga-god-dress') && hit.dress) $('ga-god-dress').value = hit.dress;
      if($('ga-god-shape') && hit.shape) $('ga-god-shape').value = hit.shape;
      toast('已从世界书填入「' + hit.name + '」，请核对后点保存设定', 'ok');
    });
  }
  if($('ga-core-preset')){
    $('ga-core-preset').addEventListener('change', function(){
      var id = $('ga-core-preset').value;
      if(!id) return;
      var list = [];
      try{ list = ZB.gaia.wbPresets ? (ZB.gaia.wbPresets() || []) : []; }catch(e){ list = []; }
      var hit = list.filter(function(x){ return x.id === id; })[0];
      if(!hit) return;
      if($('ga-core-name')) $('ga-core-name').value = hit.name || '';
      if($('ga-core-voice') && hit.voice) $('ga-core-voice').value = hit.voice;
      if($('ga-core-note') && hit.shape) $('ga-core-note').value = hit.shape;
      toast('已从世界书填入星核「' + hit.name + '」，请核对后点保存规格', 'ok');
    });
  }

  if($('btn-ga-god-save')){
    $('btn-ga-god-save').addEventListener('click', function(){
      var r = gaiaCall(ZB.gaia.setGoddess, [gaiaGoddessPatch()]);
      if(!r.ok){ toast(r.msg || '存不了', 'err'); return; }
      renderGaia(); renderBrief();
      toast(r.cleared ? '设定已清空' : '女神设定已保存', 'ok');
    });
  }
  if($('btn-ga-god-clear')){
    $('btn-ga-god-clear').addEventListener('click', async function(){
      if(!await dlgConfirm('清空女神的全部设定？')) return;
      var blank = { name:'', shape:'', voice:'', dress:'', look:{} };
      GAIA_LOOK_KINDS.forEach(function(k){ blank.look[k] = ''; blank.look[k + 'C'] = ''; });
      gaiaCall(ZB.gaia.setGoddess, [blank]);
      renderGaia(); renderBrief();
      toast('设定已清空', 'ok');
    });
  }

  if($('btn-ga-core-save')){
    $('btn-ga-core-save').addEventListener('click', function(){
      var r = gaiaCall(ZB.gaia.setCore, [gaiaCorePatch()]);
      if(!r.ok){ toast(r.msg || '存不了', 'err'); return; }
      renderGaia(); renderBrief();
      toast(r.cleared ? '星核规格已清空' : '星核规格已保存', 'ok');
    });
  }
  if($('btn-ga-core-clear')){
    $('btn-ga-core-clear').addEventListener('click', async function(){
      if(!await dlgConfirm('清空星核主脑的全部设定？')) return;
      var blank = { name:'', voice:'', note:'', specs:{} };
      GAIA_CORE_KINDS.forEach(function(k){ blank.specs[k] = ''; blank.specs[k + 'C'] = ''; });
      gaiaCall(ZB.gaia.setCore, [blank]);
      renderGaia(); renderBrief();
      toast('星核规格已清空', 'ok');
    });
  }

  if($('btn-ga-godsync')){
    $('btn-ga-godsync').addEventListener('click', function(){ gaiaGodSyncRun(false); });
  }

  if($('btn-ga-wb-toggle')){
    $('btn-ga-wb-toggle').addEventListener('click', function(){
      var box = $('ga-wb-panel');
      if(!box) return;
      var open = box.style.display === 'none';
      box.style.display = open ? '' : 'none';
      $('btn-ga-wb-toggle').setAttribute('aria-expanded', open ? 'true' : 'false');
      if(open) renderGaiaWb(gaiaSafe());
    });
  }
  if($('btn-ga-wb-pull')){
    $('btn-ga-wb-pull').addEventListener('click', function(){
      renderGaiaWb(gaiaSafe());
      toast('已刷新全局世界书列表', 'ok');
    });
  }
  if($('ga-wb-auto')){
    $('ga-wb-auto').addEventListener('change', function(){
      var on = !!$('ga-wb-auto').checked;
      gaiaCall(ZB.gaia.wbAuto, [on]);
      if(on && ZB.gaia.wbSync) ZB.gaia.wbSync({ force: false }).then(function(){ renderGaia(); renderBrief(); });
      else { renderGaia(); renderBrief(); }
    });
  }
  if($('btn-ga-wb-load')){
    $('btn-ga-wb-load').addEventListener('click', function(){
      var picks = gaiaReadWbChecked();
      if(!picks.length){ toast('请至少勾选一本全局世界书', 'err'); return; }
      ZB.gaia.wbLoad(picks).then(function(r){
        if(!r || !r.ok){ toast((r && r.msg) || '载入失败', 'err'); return; }
        renderGaia(); renderBrief();
        toast('世界书蓝灯已同步（识别预设 ' + (r.presets || 0) + ' 条）', 'ok');
      });
    });
  }
  if($('btn-ga-wb-sync')){
    $('btn-ga-wb-sync').addEventListener('click', function(){
      var picks = gaiaReadWbChecked();
      var saved = (gaiaSafe().wb && gaiaSafe().wb.books) || [];
      var target = picks.length ? picks : saved;
      if(!target.length){
        if($('ga-wb-panel')) $('ga-wb-panel').style.display = '';
        toast('请先勾选一本要写入蓝灯条目的全局世界书', 'err');
        return;
      }
      ZB.gaia.wbLoad(target).then(function(r){
        if(!r || !r.ok){ toast((r && r.msg) || '同步失败', 'err'); return; }
        renderGaia(); renderBrief();
        toast('星球档案与核心意志已写入蓝灯常驻', 'ok');
      });
    });
  }
}

function gaiaGoddessPatch(){
  var look = {};
  GAIA_LOOK_KINDS.forEach(function(kind){
    var sel = $('ga-look-' + kind);
    var ci = $('ga-look-' + kind + '-c');
    look[kind] = sel ? sel.value : '';
    look[kind + 'C'] = ci ? ci.value : '';
  });
  return {
    name: $('ga-god-name') ? $('ga-god-name').value : '',
    persona: $('ga-god-persona') ? $('ga-god-persona').value : '',
    shape: $('ga-god-shape') ? $('ga-god-shape').value : '',
    voice: $('ga-god-voice') ? $('ga-god-voice').value : '',
    dress: $('ga-god-dress') ? $('ga-god-dress').value : '',
    look: look
  };
}

function gaiaCorePatch(){
  var specs = {};
  GAIA_CORE_KINDS.forEach(function(kind){
    var sel = $('ga-core-' + kind);
    var ci = $('ga-core-' + kind + '-c');
    specs[kind] = sel ? sel.value : '';
    specs[kind + 'C'] = ci ? ci.value : '';
  });
  return {
    name: $('ga-core-name') ? $('ga-core-name').value : '',
    persona: $('ga-core-persona') ? $('ga-core-persona').value : '',
    voice: $('ga-core-voice') ? $('ga-core-voice').value : '',
    note: $('ga-core-note') ? $('ga-core-note').value : '',
    specs: specs
  };
}

function renderGodLive(s){
  var list = $('ga-godlive-list');
  var tip = $('ga-godlive-tip');
  if(!list) return;
  var st = null;
  try{ st = (s && s.godState) || (ZB.gaia.godState ? ZB.gaia.godState() : null); }catch(e){ st = null; }
  var rows = (st && st.rows) || [];
  if(!rows.length){
    list.innerHTML = '<div class="note">还没有她的状态。</div>';
  } else {
    list.innerHTML = '<div class="card">' + rows.map(function(r){
      var cls = r.src === 'ai' ? 'acc' : (r.src === 'set' ? 'sec' : 'amber');
      var val = r.value ? esc(r.value) : '<span class="dim">—</span>';
      return '<div class="c-meta" style="display:flex;gap:8px;margin-top:2px">'
        + '<span class="chip ' + cls + '" style="min-width:82px;text-align:center">' + esc(r.label) + '</span>'
        + '<span>' + val + '</span></div>';
    }).join('') + '</div>';
  }
  if(tip){
    var bits = [];
    if(st && !st.ok) bits.push('显示的是设定值。');
    if(!gaiaGodSyncReady()) bits.push(gaiaGodSyncWhy());
    noteSet('ga-godlive-tip', bits.map(function(b){ return '<div>' + esc(b) + '</div>'; }).join(''));
  }
}

var gaiaGodAutoTried = false;
function gaiaGodAuto(s){
  if(gaiaGodAutoTried) return;
  var st = null;
  try{ st = (s && s.godState) || null; }catch(e){ st = null; }
  if(st && st.ok) return;
  if(!gaiaGodSyncReady()) return;
  gaiaGodAutoTried = true;
  gaiaGodSyncRun(true);
}

function gaiaGodSyncReady(){
  try{ return !!(ZB.gaia && typeof ZB.gaia.godSync === 'function'); }catch(e){ return false; }
}

function gaiaGodSyncWhy(){
  return '副模型没接上时这一栏只能用设定值：去「模型同步」里打开副模型，它才能读到剧情里的变化。';
}

var gaiaGodBusy = false;
function gaiaGodSyncRun(silent){
  if(gaiaGodBusy) return;
  if(!gaiaGodSyncReady()){ if(!silent) toast(gaiaGodSyncWhy(), 'err'); return; }
  gaiaGodBusy = true;
  var btn = $('btn-ga-godsync');
  if(btn) btn.disabled = true;
  ZB.gaia.godSync().then(function(r){
    gaiaGodBusy = false;
    if(btn) btn.disabled = false;
    if(!r || !r.ok){ if(!silent) toast((r && r.msg) || '读不了', 'err'); return; }
    renderGaia();
    if(!silent) toast('她的状态已按最近剧情更新', 'ok');
  }).catch(function(e){
    gaiaGodBusy = false;
    if(btn) btn.disabled = false;
    if(!silent) toast(String(e && e.message ? e.message : e), 'err');
  });
}
