/* ====================== 自定义单位工坊（v6.0.0 全题材重构） ====================== */
var unitCache = null;
var unitBusy = false;

function unitSafe(){
  if(unitCache) return unitCache;
  try{ unitCache = ZB.units.state(); }
  catch(e){
    unitCache = {
      on:false, tabs:[], name:'', origin:'', cry:'', bio:'', theme:'any', scale:'squad', tier:'t2',
      roles:[], roleNames:[], tags:[], themes:[], scales:[], tiers:[], roleDefs:[], tagPool:[], presets:[],
      wbPresets:[], wbBooks:[], wbAuto:true, wbSync:false, linkGun:false, linkGunId:'', linkGaia:false,
      gunInfo:{}, gunList:[], gaiaInfo:{}, price:0, autoPrice:0, priceManual:null, power:0, autoPower:0, off:0, def:0, mainDpm:0, dps:0, powerManual:null,
      owned:0, testMode:false, max:12
    };
  }
  return unitCache;
}
function unitRefresh(){
  unitCache = null;
  renderUnits(); renderBrief();
}
function unitRun(fn, arg){
  var r = null;
  try{ r = fn(arg); }
  catch(e){ toast('操作失败：' + (e && e.message ? e.message : e), 'bad'); unitRefresh(); return null; }
  if(r && r.ok === false){ toast(r.msg || '未能完成', 'bad'); unitRefresh(); return r; }
  unitRefresh();
  return r;
}

function renderUnits(){
  if(!$('un-tabs')) return;
  var s = unitSafe();

  $('un-tabs').innerHTML = (s.tabs || []).map(function(t){
    return '<button class="untab' + (t.on ? ' on' : '') + '" data-utab="' + esc(t.id) + '" title="' + esc(t.name) + ' · 战力 ' + fmt(t.power) + '">'
      + (t.wbActive ? '<i class="udot" title="已接入世界书蓝灯同步"></i>' : '')
      + '<span>' + esc(t.name) + '</span>'
      + (t.owned > 0 ? ('<span class="dim" style="font-size:9.5px">×' + esc(String(t.owned)) + '</span>') : '')
      + '</button>';
  }).join('') + '<span class="untab-n">' + (s.tabs || []).length + ' / ' + (s.max || 12) + '</span>';

  [['un-name','name'], ['un-origin','origin'], ['un-cry','cry'], ['un-bio','bio']].forEach(function(pr){
    var el = $(pr[0]);
    if(el && document.activeElement !== el) el.value = s[pr[1]] || '';
  });
  if($('un-bio-n')) $('un-bio-n').textContent = (s.bio || '').length + ' / 600';
  if($('un-wb-auto')) $('un-wb-auto').checked = s.wbAuto !== false;

  if($('un-presets')){
    var allPre = (s.presets || []).concat(s.wbPresets || []);
    $('un-presets').innerHTML = allPre.map(function(p){
      return '<button class="upre" data-upre="' + esc(p.id) + '" title="一键套用「' + esc(p.name) + '」">'
        + esc(p.name) + (p.book ? (' · ' + esc(p.book)) : '') + '</button>';
    }).join('');
  }

  if($('un-themes')){
    $('un-themes').innerHTML = (s.themes || []).map(function(x){
      return '<button class="unchip' + (x.id === s.theme ? ' on' : '') + '" data-utheme="' + esc(x.id) + '">' + esc(x.name) + '</button>';
    }).join('');
  }
  if($('un-scales')){
    $('un-scales').innerHTML = (s.scales || []).map(function(x){
      return '<button class="unchip' + (x.id === s.scale ? ' on' : '') + '" data-uscale="' + esc(x.id) + '" title="' + esc(x.sub) + ' · 基准战力 ' + fmt(x.basePower) + '">' + esc(x.name) + '</button>';
    }).join('');
  }
  if($('un-tiers')){
    $('un-tiers').innerHTML = (s.tiers || []).map(function(x){
      return '<button class="unchip' + (x.id === s.tier ? ' on' : '') + '" data-utier="' + esc(x.id) + '" title="' + esc(x.hint) + '">' + esc(x.name) + '</button>';
    }).join('');
  }
  if($('un-roles')){
    $('un-roles').innerHTML = (s.roleDefs || []).map(function(x){
      var on = (s.roles || []).indexOf(x.id) >= 0;
      return '<button class="unchip' + (on ? ' on' : '') + '" data-urole="' + esc(x.id) + '">' + esc(x.name) + '</button>';
    }).join('');
  }

  var tags = s.tags || [];
  if($('un-tag-cnt')) $('un-tag-cnt').textContent = tags.length + ' / 12 条';
  if($('un-tags')){
    $('un-tags').innerHTML = tags.length ? tags.map(function(t){
      return '<div class="untag-item"><div class="t-tx"><b>' + esc(t.name) + '</b>'
        + (t.desc ? ('<span>' + esc(t.desc) + '</span>') : '')
        + '</div><button class="btn" data-utagrm="' + esc(t.name) + '" type="button" style="padding:1px 7px;font-size:10px">移除</button></div>';
    }).join('') : '<div class="note">尚未添加武装与特性词条：点下方代表词条或在输入框手写添加。</div>';
  }
  if($('un-tag-pool')){
    var pool = (s.tagPool || []).slice().sort(function(a, b){
      var sa = (a.t === s.theme ? 2 : (a.t === 'any' ? 1 : 0));
      var sb = (b.t === s.theme ? 2 : (b.t === 'any' ? 1 : 0));
      return sb - sa;
    });
    var activeSet = {};
    tags.forEach(function(t){ activeSet[t.name] = 1; });
    $('un-tag-pool').innerHTML = pool.map(function(p){
      var on = !!activeSet[p.name];
      var dimCls = (!on && s.theme && s.theme !== 'any' && p.t !== s.theme && p.t !== 'any') ? ' dim-t' : '';
      return '<button class="unchip' + (on ? ' on' : '') + dimCls + '" data-utagpick="' + esc(p.id) + '" title="' + esc(p.desc || '') + '">'
        + esc(p.name) + '</button>';
    }).join('');
  }

  if($('un-link-gun-sel')){
    var gsel = $('un-link-gun-sel');
    var glist = Array.isArray(s.gunList) ? s.gunList : [];
    var curGid = s.linkGun ? String(s.linkGunId || '') : '';
    var gsig = glist.map(function(x){ return x.id + ':' + x.name + ':' + (x.carryName || '') + ':' + (x.equipped ? 1 : 0); }).join('|') + '||' + curGid;
    if(gsel.getAttribute('data-sig') !== gsig){
      var gh = '<option value="">' + (glist.length ? '不配发' : '不配发（需先在枪械栏配齐）') + '</option>';
      glist.forEach(function(g){
        var meta = [g.carryName, g.catName, g.ammoCode].filter(Boolean).join(' · ');
        gh += '<option value="' + esc(g.id) + '">' + esc(g.name) + (meta ? '（' + esc(meta) + '）' : '') + '</option>';
      });
      if(curGid && !glist.some(function(g){ return g.id === curGid; })){
        gh += '<option value="' + esc(curGid) + '">原配枪械已移除或未就绪</option>';
      }
      gsel.innerHTML = gh;
      gsel.setAttribute('data-sig', gsig);
    }
    gsel.value = curGid;
    if($('un-link-gun-lbl')){
      $('un-link-gun-lbl').textContent = (s.linkGun && s.gunInfo && s.gunInfo.ready) ? '配发枪械（+15% 战力/造价）' : '配发枪械';
    }
  }
  if($('un-link-gaia')){
    $('un-link-gaia').checked = !!s.linkGaia;
    if($('un-link-gaia-lbl')){
      var ga = s.gaiaInfo || {};
      $('un-link-gaia-lbl').textContent = ga.ready ? ('协同亚空间星球：「' + ga.name + '」（+15% 战力与造价）') : '协同亚空间星球（需先在星球改造命名）';
    }
  }

  if($('un-v-test')) $('un-v-test').style.display = s.testMode ? '' : 'none';
  if($('un-v-name')) $('un-v-name').textContent = s.name || '未命名';
  if($('un-v-theme')) $('un-v-theme').textContent = s.themeName || '—';
  if($('un-v-scale')) $('un-v-scale').textContent = s.scaleName || '—';
  if($('un-v-tier')) $('un-v-tier').textContent = s.tierName || '—';
  if($('un-v-role')) $('un-v-role').textContent = (s.roleNames && s.roleNames.length) ? s.roleNames.join(' / ') : '—';
  if($('un-v-owned')) $('un-v-owned').textContent = String(s.owned || 0);
  if($('un-v-pow')){
    $('un-v-pow').textContent = fmt(s.power || 0)
      + (s.warPct > 0 ? (' (赐福+' + s.warPct + '%)') : '')
      + (s.powerOverride ? '（手填）' : '');
    if(s.stats){
      $('un-v-pow').title = Object.keys(s.stats).map(function(k){ return k + ':' + fmt(s.stats[k]); }).join('  ');
    }
  }
  if($('un-v-formula')){
    var fParts = ['进攻分 ' + (s.off != null ? s.off : 0) + ' × 生存分 ' + (s.def != null ? s.def : 0)];
    if(s.stats){
      fParts.push(Object.keys(s.stats).map(function(k){ return k + ' ' + fmt(s.stats[k]); }).join(' · '));
    }
    $('un-v-formula').textContent = fParts.join('｜');
  }
  if($('un-v-price')) $('un-v-price').textContent = s.testMode ? ('0 CR（原 ' + fmt(s.calcPrice || 0) + '）') : (fmt(s.calcPrice || 0) + (s.priceOverride ? '（手改）' : ''));
  if($('un-pow-man') && document.activeElement !== $('un-pow-man')) $('un-pow-man').value = s.powerManual != null ? String(s.powerManual) : '';
  if($('un-price-man') && document.activeElement !== $('un-price-man')) $('un-price-man').value = s.priceManual != null ? String(s.priceManual) : '';
  if($('un-v-bio')) $('un-v-bio').innerHTML = s.bio ? esc(s.bio) : '<em>暂无背景记录。</em>';

  if($('btn-un-pin')){
    $('btn-un-pin').textContent = '设为蓝灯常驻：' + (s.wbSync ? '开' : '关');
    $('btn-un-pin').classList.toggle('pri', !!s.wbSync);
  }
  if($('btn-un-test-rec')) $('btn-un-test-rec').style.display = s.testMode ? '' : 'none';
  if($('btn-un-cart')){
    $('btn-un-cart').textContent = s.testMode ? '加入购物车（测试 0 CR）' : ('加入购物车（' + fmt(s.calcPrice || 0) + ' CR）');
  }
}

function unitTabRun(id){ unitRun(function(){ return ZB.units.set({ cur: id }); }); }
function unitNewRun(){ var r = unitRun(function(){ return ZB.units.newUnit(); }); if(r && r.ok) toast('已新建空槽位', 'ok'); }
function unitCopyRun(){ var r = unitRun(function(){ return ZB.units.copy(unitSafe().cur); }); if(r && r.ok) toast('已复制单位到新槽位', 'ok'); }
async function unitDelRun(){
  var s = unitSafe();
  var msg = (s.tabs || []).length <= 1 ? '这是最后一个单位，清空并保留空槽位？' : ('确认删除「' + (s.name || '未命名') + '」？');
  if(!await dlgConfirm(msg)) return;
  var r = unitRun(function(){ return ZB.units.del(s.cur); });
  if(r && r.ok) toast('已删除', 'ok');
}
async function unitRenameRun(){
  var s = unitSafe();
  var v = await dlgAsk('修改单位番号名称', s.name || '');
  if(v === null) return;
  var r = unitRun(function(){ return ZB.units.rename(v, s.cur); });
  if(r && r.ok) toast('已重命名', 'ok');
}
async function unitGenRun(){
  if(unitBusy) return;
  var btn = $('btn-un-gen');
  var req = $('un-req') ? $('un-req').value : '';
  unitBusy = true;
  if(btn){ btn.disabled = true; btn.textContent = '生成中…'; }
  var r = null;
  try{ r = await ZB.units.gen(req); }
  catch(e){ r = { ok:false, msg:String(e && e.message ? e.message : e) }; }
  unitBusy = false;
  if(btn){ btn.disabled = false; btn.textContent = 'AI 一句话捏兵'; }
  if(!r || !r.ok){ toast((r && r.msg) || '生成失败', 'bad'); unitRefresh(); return; }
  toast('已生成全题材单位档案', 'ok');
  unitRefresh();
}
function unitSaveRun(){
  var r = unitRun(function(){ return ZB.units.save(); });
  if(r && r.ok) toast('已保存 ' + r.count + ' 个单位至全局图鉴', 'ok');
}
function unitCartRun(){
  var s = unitSafe();
  if(!s.name){ toast('请先填写单位番号名称', 'bad'); return; }
  var r = null;
  try{ r = ZB.units.cartAdd(s.name, 1); }
  catch(e){ toast('加入购物车失败：' + (e && e.message ? e.message : e), 'err'); return; }
  if(!r || r.ok === false){ toast((r && r.msg) || '加入购物车失败', 'err'); return; }
  toast('已加入购物车：「' + s.name + '」×' + r.qty + '（' + fmt(s.price || 0) + ' CR）', 'ok');
  try{ syncCartBadge(); }catch(e){ swallow('noisy', '刷新购物车角标', e); }
  if(state.pane === 'p-cart') renderCart();
  try{ renderBrief(); }catch(e){ swallow('noisy', '刷新编制摘要', e); }
}
async function unitLoadRun(){
  var bag = null;
  try{ bag = ZB.units.saved(); }catch(e){ bag = null; }
  if(!bag || !bag.count){ toast('尚无全局图鉴存档，请先点「存图鉴」', 'bad'); return; }
  var when = bag.at ? new Date(bag.at).toLocaleString() : '较早时间';
  if(!await dlgConfirm('用全局图鉴（' + bag.count + ' 个单位，' + when + '）覆盖当前槽位？')) return;
  var r = unitRun(function(){ return ZB.units.load(); });
  if(r && r.ok) toast('已调回全局图鉴', 'ok');
}
function unitDumpRun(){
  var t = '';
  try{ t = ZB.units.dump(); }catch(e){ t = ''; }
  if(!t){ toast('导出失败', 'bad'); return; }
  var box = $('un-io');
  if(box){ box.value = t; box.style.display = ''; box.focus(); box.select(); }
  toast('JSON 已写入下方输入框', 'ok');
}
async function unitImportRun(){
  var box = $('un-io');
  var t = box ? box.value : '';
  if(!t || !t.trim()){ toast('请先粘贴 JSON 到下方输入框', 'bad'); return; }
  if(!await dlgConfirm('用这段 JSON 覆盖当前槽位？')) return;
  var r = unitRun(function(){ return ZB.units.loadText(t); });
  if(r && r.ok) toast('已导入 ' + r.count + ' 个单位', 'ok');
}
