/* ============================ 集团系统 ============================ */
/* 建筑不单独维护：招进编制就出现在这里，遣散就消失。
   这一页只做三件事——把产能画清楚、把仓库画清楚、把每回合结得掉。 */
function groupSafe(){
  try{ return ZB.group.state(); }
  catch(e){ return { on:true, round:0, buildings:[], store:[], log:[], perCash:0, perItems:[], count:0, qty:0 }; }
}

function fmtQty(n){
  var v = Math.round((Number(n) || 0) * 100) / 100;
  var s = (v % 1 === 0) ? String(v) : v.toFixed(2).replace(/\.?0+$/, '');
  return s;
}

function fmtShares(n){
  var v = Number(n) || 0;
  if(v >= 1e8) return (Math.round(v/1e8*100)/100).toFixed(2).replace(/\.?0+$/,'') + ' 亿';
  if(v >= 1e4) return (Math.round(v/1e4*100)/100).toFixed(2).replace(/\.?0+$/,'') + ' 万';
  return String(Math.round(v));
}

function renderGroup(){
  if(!HOST_OK) return;
  var g = groupSafe();

  if($('g-cnt')) $('g-cnt').textContent = fmt(g.count || 0);
  if($('g-qty')) $('g-qty').textContent = fmt(g.qty || 0);
  if($('g-round')) $('g-round').textContent = fmt(g.round || 0);
  if($('g-cash')) $('g-cash').textContent = fmt(g.perCash || 0);
  if($('g-mats')) $('g-mats').textContent = fmt((g.store || []).length);
  if($('grp-auto')) $('grp-auto').checked = g.on !== false;

  // 页签徽标：集团里有几栋建筑就亮几，和购物车徽标一个路子
  var badge = $('grp-n');
  if(badge){
    var n = g.count || 0;
    badge.textContent = n > 99 ? '99+' : String(n);
    badge.className = 'tbadge' + (n > 0 ? ' has' : '');
  }

  // 建筑一律部署在亚空间私属行星上：这里和摘要用同一句位置
  if($('grp-loc')){
    var home = '';
    try{ home = (ZB && ZB.gaia && typeof ZB.gaia.home === 'function') ? String(ZB.gaia.home() || '') : ''; }catch(e){ home = ''; }
    if(!home) home = '亚空间私属行星';
    $('grp-loc').textContent = ' · 部署于 ' + home;
  }

  // ---- 每回合产出（确定部分）----
  var perBox = $('grp-per');
  if(perBox){
    if(!(g.perItems || []).length && !(g.perCash > 0)){
      perBox.innerHTML = (g.buildings || []).length
        ? ''
        : '<div class="note">还没有建筑。</div>';
    }else{
      var chips = (g.perItems || []).map(function(it){
        return '<span class="chip sec">' + esc(it.name) + ' ' + fmtQty(it.n) + esc(it.unit||'') + '</span>';
      });
      if(g.perCash > 0) chips.unshift('<span class="chip acc">货币 ' + fmt(g.perCash) + ' CR</span>');
      perBox.innerHTML = '<div class="row" style="gap:5px">' + chips.join('') + '</div>';
    }
  }

  // ---- 建筑卡片 ----
  var box = $('grplist');
  if(box){
    var bs = g.buildings || [];
    if(!bs.length){
      box.innerHTML = '<div class="empty">集团暂无已部署建筑<br><span style="font-size:10px">请在「招募档案」筛选「建筑」类别进行采购部署</span></div>';
    }else{
      box.innerHTML = bs.map(function(b){
        var per = [];
        if(b.none) per.push('<span class="chip sec">无仓库产出</span>');
        if(b.cash > 0) per.push('<span class="chip acc">货币 ' + fmt(b.cash * b.qty) + ' CR/回合</span>');
        (b.items || []).forEach(function(it){
          if(it.n > 0){
            per.push('<span class="chip amber" title="' + esc(it.price ? '按 ' + fmt(it.price) + ' CR/单位出售或分销' : '') + '">'
              + esc(it.name) + ' ' + fmtQty(it.n * b.qty) + esc(it.unit||'') + '/回合</span>');
          }else if(it.pending){
            per.push('<span class="chip vio" title="新增产线待定产：下回合由剧情或副模型自动定产，也可点卡片手动填写">'
              + esc(it.name) + '（待定产）</span>');
          }
          if(it.cap > 0){
            var pct = it.cap > 0 ? Math.min(100, (it.stored / it.cap) * 100) : 0;
            per.push('<span class="chip' + (pct >= 99 ? ' red' : ' sec') + '" title="仓库上限 '+fmtQty(it.cap)+esc(it.unit||'')+'">'
              + esc(it.name) + ' ' + fmtQty(it.stored) + '/' + fmtQty(it.cap) + '（' + pct.toFixed(0) + '%）</span>');
          }
        });
        if(b.scale) per.push('<span class="chip vio" title="原文只写了产能口径没写数字，由副模型按剧情判定">随剧情定产</span>');
        if(b.custom) per.push('<span class="chip vio" title="玩家改过产线，点卡片改回或再改">改产线</span>');
        if(b.lines && b.lines.length > 1) per.push('<span class="chip vio" title="这栋建筑同时挂了几条产线">' + b.lines.length + ' 条产线</span>');
        (b.lineSale || []).forEach(function(s){
          per.push('<span class="chip' + (s.ok ? ' acc' : ' red') + '" title="每回合新产部分挂到上市公司分销">'
            + esc(s.mat) + ' ' + Math.round(s.ratio * 100) + '%→' + esc(s.firm) + '</span>');
        });
        if(b.learned) per.push('<span class="chip acc" title="世界书没写产能，这份是副模型按正文评估的「1 级单座」产能，已回填到集团条目">AI 评估</span>');
        if(!b.hasDef) per.push('<span class="chip red" title="世界书没写产能，下一轮结算时副模型会按正文评估并回填">产能数据缺失·待评估</span>');
        var head = b.none
          ? '<span class="dim">这栋不产出可入库的物资</span>'
          : (per.join('') || '<span class="dim">（正文没写产得出来什么）</span>');
        var lv = b.level || 1;
        var lvChip = '<span class="chip' + (lv > 1 ? ' acc' : '') + '" title="建筑等级：'
          + lv + ' 级，产能为 1 级的 ' + lv + ' 倍">Lv.' + lv + '</span>';
        var upBtn = b.upMax
          ? '<button class="btn" disabled style="padding:2px 8px;opacity:.5" title="已到最高等级">满级</button>'
          : '<button class="btn" data-gup="' + esc(b.name) + '" style="padding:2px 8px" title="升一级要 '
            + fmt(b.upCost) + ' CR">升级 · ' + fmt(b.upCost) + '</button>';
        return '<div class="card" data-gline="' + esc(b.name) + '" title="点开改产线">'
          + '<div class="c-top">'
            + '<span class="c-name">' + esc(b.name) + '</span>'
            + '<span class="chip">×' + b.qty + '</span>'
            + lvChip
            + (b.sub ? '<span class="chip sec">' + esc(b.sub) + '</span>' : '')
            + upBtn
            + '<span class="c-price">' + fmt(b.price * b.qty) + ' CR</span>'
          + '</div>'
          + '<div class="c-meta">' + esc(b.work || '') + (b.note ? ' · ' + esc(b.note) : '') + '</div>'
          + '<div class="row" style="margin-top:5px;gap:5px">' + head + '</div>'
        + '</div>';
      }).join('');
      box.querySelectorAll('[data-gline]').forEach(function(el){
        el.addEventListener('click', function(){
          openGroupLine(el.getAttribute('data-gline'));
        });
      });
      // 升级按钮：点它不能顺带把「改产线」弹窗也开了
      box.querySelectorAll('[data-gup]').forEach(function(btn){
        btn.addEventListener('click', function(ev){
          ev.stopPropagation();
          openGroupUp(btn.getAttribute('data-gup'));
        });
      });
    }
  }

  // ---- 仓库 ----
  var sbox = $('grpstore');
  if(sbox){
    var st = g.store || [];
    if(!st.length){
      sbox.innerHTML = '<div class="empty">仓库暂无库存物资<br><span style="font-size:10px">可通过回合结算产出或使用「进货」功能录入</span></div>';
    }else{
      sbox.innerHTML = st.map(function(s){
        var pct = s.cap > 0 ? Math.min(100, (s.n / s.cap) * 100) : 0;
        var bar = s.cap > 0
          ? '<div style="margin-top:5px;height:3px;background:var(--line2,#243a46);border-radius:2px;overflow:hidden">'
            + '<div style="height:100%;width:' + pct.toFixed(1) + '%;background:' + (pct >= 99 ? 'var(--red,#c25)' : 'var(--acc,#39c') + '"></div></div>'
          : '';
        return '<div class="card">'
          + '<div class="c-top">'
            + '<span class="c-name">' + esc(s.name) + '</span>'
            + '<span class="chip acc">' + fmtQty(s.n) + ' ' + esc(s.unit || '') + '</span>'
            + (s.cap > 0 ? '<span class="chip sec">上限 ' + fmtQty(s.cap) + '</span>' : '')
            + '<span class="chip sec" title="基准单价">' + fmt(s.price) + ' CR</span>'
            + (s.sale ? '<span class="chip' + (s.firmOk ? ' acc' : ' red') + '" title="每回合新产部分按此比例经公司分销">'
                + Math.round(s.sale.ratio * 100) + '%→' + esc(s.sale.firm) + '</span>' : '')
          + '</div>'
          + bar
          + '<div class="grp-wh-acts">'
            + '<button class="btn pri" data-gsell="' + esc(s.name) + '" title="从仓库存量里卖 CR，立刻回款">出售</button>'
            + '<button class="btn" data-gpick="' + esc(s.name) + '" title="0 CR 直接提出仓库、当场进编制">提取</button>'
            + '<button class="btn" data-gsale="' + esc(s.name) + '" title="把每回合新产的部分挂到自己的上市公司分销">分销</button>'
            + '<button class="btn dang" data-gclear="' + esc(s.name) + '" style="margin-left:auto">清空</button>'
          + '</div>'
        + '</div>';
      }).join('');
      sbox.querySelectorAll('[data-gsell]').forEach(function(btn){
        btn.addEventListener('click', function(){
          openGroupSell(btn.getAttribute('data-gsell'));
        });
      });
      sbox.querySelectorAll('[data-gsale]').forEach(function(btn){
        btn.addEventListener('click', function(){
          openGroupSale(btn.getAttribute('data-gsale'));
        });
      });
      sbox.querySelectorAll('[data-gpick]').forEach(function(btn){
        btn.addEventListener('click', function(){
          openGroupPick(btn.getAttribute('data-gpick'));
        });
      });
      sbox.querySelectorAll('[data-gclear]').forEach(function(btn){
        btn.addEventListener('click', async function(){
          var nm = btn.getAttribute('data-gclear');
          if(!await dlgConfirm('把「' + nm + '」从仓库清零？')) return;
          try{ ZB.group.clear(nm); }catch(e){ swallow('user', '用户操作', e); }
          renderGroup(); toast('已清空 ' + nm, 'ok');
        });
      });
    }
  }

  // ---- 上市公司 ----
  var fbox = $('grpfirms');
  if(fbox){
    var fs = g.firms || [];
    if(!fs.length){
      fbox.innerHTML = '<div class="empty">名下尚无上市公司'
        + '<br><span style="font-size:10px">可通过「股市 → 上市」（需 100 亿 CR）挂牌设立全资企业并按回合分红</span></div>';
    }else{
      fbox.innerHTML = fs.map(function(f){
        return '<div class="card">'
          + '<div class="c-top">'
            + '<span class="c-name">' + esc(f.name) + '</span>'
            + '<span class="chip acc">' + esc(f.catName || '') + '</span>'
            + (f.biz ? '<span class="chip sec">' + esc(f.biz) + '</span>' : '')
            + (f.owned ? '<span class="chip vio">全资</span>' : '')
            + '<span class="c-price">' + fmt(f.price) + ' CR/股</span>'
          + '</div>'
          + '<div class="row" style="margin-top:5px;gap:5px">'
            + '<span class="chip amber">分红 ' + fmt(f.div) + ' CR/回合</span>'
            + '<span class="chip sec">总股本 ' + fmtShares(f.shares) + ' 股</span>'
          + '</div>'
        + '</div>';
      }).join('');
    }
  }

  // ---- 生产日志 ----
  var lbox = $('grplog');
  if(lbox){
    var logs = g.log || [];
    if(!logs.length){
      lbox.innerHTML = '<div class="note">暂无回合生产日志。</div>';
    }else{
      lbox.innerHTML = logs.slice(0, 12).map(function(e){
        var head = '<span class="chip">第 ' + (e.round || 0) + ' 回合</span>';
        var bits = [];
        (e.added || []).forEach(function(a){
          bits.push('<span class="chip amber">' + esc(a.mat) + ' +' + fmtQty(a.n) + esc(a.unit||'') + '</span>');
        });
        // 货币进账拆两栏：建筑直产（带来源）与分销回款。老存档没有新字段就退回合计。
        var crRows = e.cashRows || null;
        var proceedsCr = Number(e.proceeds) || 0;
        if(crRows && crRows.length){
          var directSum = 0;
          crRows.forEach(function(cr){
            var n = Number(cr.n) || 0;
            directSum += n;
            bits.push('<span class="chip acc" title="建筑每回合直接产出的货币">建筑直产 +'
              + fmt(n) + ' CR' + (cr.name ? '（' + esc(cr.name) + '）' : '') + '</span>');
          });
          if(proceedsCr > 0){
            bits.push('<span class="chip amber" title="挂上市公司分销本回合新产物资的回款">分销回款 +'
              + fmt(proceedsCr) + ' CR</span>');
          }
          var rest = (Number(e.cash) || 0) - directSum - proceedsCr;
          if(rest > 0.5) bits.push('<span class="chip acc">货币 +' + fmt(rest) + ' CR</span>');
        }else if(e.cash > 0){
          bits.push('<span class="chip acc">货币 +' + fmt(e.cash) + ' CR</span>');
        }
        (e.sell || []).forEach(function(sv){
          bits.push('<span class="chip acc" title="从仓库存量出售">出售 ' + esc(sv.mat) + ' '
            + fmtQty(sv.n) + esc(sv.unit || '') + ' +' + fmt(sv.gain) + ' CR</span>');
        });
        (e.rows || []).forEach(function(r){
          if(r.halted) bits.push('<span class="chip red">' + esc(r.name) + ' 停产</span>');
          if(r.pending) bits.push('<span class="chip vio">' + esc(r.name) + ' 待定产</span>');
        });
        (e.capped || []).forEach(function(c){
          bits.push('<span class="chip red" title="上限 '+fmtQty(c.cap)+'">' + esc(c.mat) + ' 满仓停收</span>');
        });
        return '<div class="card"><div class="c-top">' + head
          + (e.notes ? '<span class="c-meta" style="margin-left:auto">' + esc(e.notes) + '</span>' : '')
          + '</div><div class="row" style="margin-top:5px;gap:5px">'
          + (bits.join('') || '<span class="dim">这一回合什么都没产出</span>') + '</div></div>';
      }).join('');
    }
  }
}

/* 只更新页签上的建筑数，不重画整页——每回合结算后调它，省一次整页重排 */
function syncGroupBadge(){
  var badge = $('grp-n');
  if(!badge) return;
  var n = 0;
  try{ n = ZB.group.state().count || 0; }catch(e){ n = 0; }
  badge.textContent = n > 99 ? '99+' : String(n);
  badge.className = 'tbadge' + (n > 0 ? ' has' : '');
}

/* 自定产物的常见选项：点一下就填，省得每次手打 */
var GROUP_MAT_PRESETS = [
  '性偶', '香料', '美酒', '药材', '布匹', '木料', '石材', '钢材',
  '兽肉', '皮革', '鱼获', '奶与奶酪', '陶器', '玻璃', '纸张', '书籍',
  '附魔道具', '魔晶', '枪械', '弹药', '零件', '燃料', '军粮', '药剂'
];

/* 点建筑条目 → 改产线。一栋建筑可以同时挂多条产线（＋ 加一条），
   每条产线自己选产物：分类下拉 + 可搜索输入框（打拼音也行）。
   产物挑的是单位（比如克隆舱产「高精弓箭手」）时，出售/分销按这个单位自己的原价算。 */
var GL_ROWS = [];
var GL_NAME = '';
var GL_POOL = null;

function glPool(){
  if(GL_POOL) return GL_POOL;
  try{ GL_POOL = ZB.group.linePool(); }catch(e){ GL_POOL = { works: [], types: [], units: [] }; }
  return GL_POOL;
}
function glMatPriceText(mat){
  var m = String(mat || '').trim();
  if(!m) return '';
  var pool = glPool().units;
  var hit = null;
  pool.forEach(function(u){ if(u.name === m) hit = u; });
  if(hit) return '单位原价 ' + fmt(hit.price) + ' CR';
  return '物资表价（未登记按 ' + fmt(50) + ' CR）';
}
function glCatHtml(cur){
  var P = glPool();
  var h = '<option value="">全部单位</option>';
  if(P.works.length){
    h += '<optgroup label="按作品">';
    P.works.forEach(function(w){ h += '<option value="work|' + esc(w) + '">' + esc(w) + '</option>'; });
    h += '</optgroup>';
  }
  if(P.types.length){
    h += '<optgroup label="按类型">';
    P.types.forEach(function(t){ h += '<option value="type|' + esc(t) + '">' + esc(t) + '</option>'; });
    h += '</optgroup>';
  }
  return h;
}
function glDlHtml(ix, cat){
  var P = glPool();
  var k = '', v = '';
  if(cat){ k = cat.split('|')[0]; v = cat.slice(k.length + 1); }
  var units = P.units.filter(function(u){
    if(k === 'work') return u.work === v;
    if(k === 'type') return u.type === v;
    return true;
  }).slice(0, 300);
  var h = '';
  units.forEach(function(u){
    h += '<option value="' + esc(u.name) + '" label="' + esc(u.name + ' · ' + u.type + (u.form !== '原版' ? '（' + u.form + '）' : '') + ' · ' + fmt(u.price) + ' CR') + '"></option>';
  });
  GROUP_MAT_PRESETS.forEach(function(m){ h += '<option value="' + esc(m) + '" label="' + esc(m + '（物资）') + '"></option>'; });
  return h;
}
function glRowHtml(r, ix){
  return '<div class="row gl-row" data-i="' + ix + '" style="gap:5px;align-items:center;flex-wrap:wrap;margin-top:6px">'
    + '<select class="sel gl-cat" data-i="' + ix + '" style="width:130px" aria-label="产物分类">' + glCatHtml(r.cat) + '</select>'
    + '<input class="inp gl-mat" data-i="' + ix + '" list="gl-dl-' + ix + '" maxlength="24" placeholder="产物：打名字（可搜索，也可自己输入）" style="flex:1;min-width:170px" value="' + esc(r.mat || '') + '">'
    + '<datalist id="gl-dl-' + ix + '">' + glDlHtml(ix, r.cat) + '</datalist>'
    + '<input class="inp gl-n" data-i="' + ix + '" type="number" step="any" min="0" placeholder="日产量(留空=待定)" style="width:122px" value="' + (r.n > 0 ? r.n : '') + '">'
    + '<input class="inp gl-unit" data-i="' + ix + '" maxlength="8" placeholder="单位" style="width:64px" value="' + esc(r.unit || '') + '">'
    + '<span class="dim gl-price" data-i="' + ix + '" style="min-width:118px;font-size:11px">' + glMatPriceText(r.mat) + '</span>'
    + '<button class="btn mini" data-gdel="' + ix + '" title="删掉这条产线">×</button>'
    + '</div>';
}
function glSheetBody(){
  var g = groupSafe();
  var b = null;
  (g.buildings || []).forEach(function(x){ if(x.name === GL_NAME) b = x; });
  if(!b) return '<div class="note">找不到这栋建筑。</div>';
  var baseItems = (b.items || []).filter(function(it){ return it.n > 0 || it.cap > 0; });
  var baseHint = baseItems.length
    ? baseItems.map(function(it){ return it.name + ' ' + fmtQty(it.n) + (it.unit || '') + '/回合'; }).join('、')
    : (b.cash > 0 ? '货币 ' + fmt(b.cash * b.qty) + ' CR/回合' : '（原文没写产量）');
  var rows = GL_ROWS.map(glRowHtml).join('');
  var lmax = ZB.group.lineMax ? Number(ZB.group.lineMax()) : 0;
  var limTxt = lmax > 0 ? ('最多 ' + lmax + ' 条') : ('共 ' + GL_ROWS.length + ' 条 · 不限条数（数量留空=待剧情/副模型定产）');
  return '<div class="note" style="margin-bottom:8px">原文产线：' + esc(baseHint) + '</div>'
    + '<div style="max-height:280px;overflow-y:auto;padding-right:4px">' + rows + '</div>'
    + '<div class="row" style="margin-top:8px"><button class="btn" id="gl-add">＋ 加一条产线</button>'
      + '<span class="dim" style="align-self:center;font-size:11px">' + limTxt + '</span></div>';
}
function glPaint(){
  var body = $('sh-body');
  if(!body) return;
  body.innerHTML = glSheetBody();
  bindGlSheet();
}
function glSyncRow(ix){
  var row = GL_ROWS[ix];
  if(!row) return;
  var el = document.querySelector('.gl-row[data-i="' + ix + '"]');
  if(!el) return;
  row.mat = (el.querySelector('.gl-mat').value || '').trim();
  row.n = (el.querySelector('.gl-n').value || '').trim();
  row.unit = (el.querySelector('.gl-unit').value || '').trim();
  var price = el.querySelector('.gl-price');
  if(price) price.textContent = glMatPriceText(row.mat);
}
function bindGlSheet(){
  document.querySelectorAll('#sh-body .gl-row').forEach(function(el){
    var ix = Number(el.dataset.i);
    el.querySelector('.gl-cat').addEventListener('change', function(e){
      GL_ROWS[ix].cat = e.target.value || '';
      var dl = el.querySelector('datalist');
      if(dl) dl.innerHTML = glDlHtml(ix, GL_ROWS[ix].cat);
    });
    ['.gl-mat', '.gl-n', '.gl-unit'].forEach(function(sel){
      el.querySelector(sel).addEventListener('input', function(){
        glSyncRow(ix);
        var price = el.querySelector('.gl-price');
        if(price && sel === '.gl-mat') price.textContent = glMatPriceText(GL_ROWS[ix].mat);
      });
    });
    var del = el.querySelector('[data-gdel]');
    if(del) del.addEventListener('click', function(){
      glSyncRow(ix);
      GL_ROWS.splice(ix, 1);
      if(!GL_ROWS.length) GL_ROWS.push({ mat: '', n: '', unit: '', cat: '' });
      glPaint();
    });
  });
  var add = $('gl-add');
  if(add) add.addEventListener('click', function(){
    var lmax = ZB.group.lineMax ? Number(ZB.group.lineMax()) : 0;
    if(lmax > 0 && GL_ROWS.length >= lmax){
      toast('最多 ' + lmax + ' 条产线', 'err'); return;
    }
    glSyncRow(GL_ROWS.length - 1);
    GL_ROWS.push({ mat: '', n: '', unit: '', cat: '' });
    glPaint();
  });
}

function openGroupLine(name){
  var g = groupSafe();
  var b = null;
  (g.buildings || []).forEach(function(x){ if(x.name === name) b = x; });
  if(!b){ toast('找不到这栋建筑', 'err'); return; }

  GL_NAME = name;
  GL_ROWS = [];
  var cur = b.lines || (b.line ? [b.line] : []);
  cur.forEach(function(r){
    GL_ROWS.push({ mat: r.mat || '', n: r.n || '', unit: r.unit || '', cat: '' });
  });
  if(!GL_ROWS.length){
    var baseItems = (b.items || []).filter(function(it){ return it.n > 0 || it.cap > 0; });
    GL_ROWS.push({
      mat: baseItems.length ? baseItems[0].name : '',
      n: baseItems.length ? baseItems[0].n : '',
      unit: baseItems.length ? (baseItems[0].unit || '') : '',
      cat: '',
    });
  }

  $('sh-name').textContent = name;
  if($('sh-form')) $('sh-form').textContent = b.custom ? '已改产线' : '原文产线';

  $('sh-act').innerHTML = '<button class="btn pri" id="gl-ok">保存产线</button>'
    + (b.custom ? '<button class="btn" id="gl-reset">还原原文产线</button>' : '')
    + '<button class="btn" id="gl-cancel">取消</button>';
  placeSheet(null);
  glPaint();

  if($('gl-cancel')) $('gl-cancel').addEventListener('click', closeSheet);
  if($('gl-reset')) $('gl-reset').addEventListener('click', function(){
    try{ ZB.group.setLines(name, []); }catch(e){ swallow('user', '用户操作', e); }
    closeSheet(); renderGroup(); toast('已还原原文产线', 'ok');
  });
  if($('gl-ok')) $('gl-ok').addEventListener('click', function(){
    GL_ROWS.forEach(function(r, ix){ glSyncRow(ix); });
    var rows = GL_ROWS.filter(function(r){ return r.mat; }).map(function(r){
      var nv = String(r.n == null ? '' : r.n).trim();
      return { mat: r.mat, n: nv, unit: r.unit, pending: nv === '' || !(Number(nv) > 0) };
    });
    if(!rows.length){ toast('先填一条产线', 'err'); return; }
    var r2;
    try{ r2 = ZB.group.setLines(name, rows); }
    catch(e){ toast('改产线失败：' + (e && e.message ? e.message : e), 'err'); return; }
    if(!r2 || !r2.ok){ toast((r2 && r2.msg) || '改产线失败', 'err'); return; }
    closeSheet(); renderGroup();
    toast(name + ' 现在产 ' + rows.map(function(x){ return x.mat; }).join(' / '), 'ok');
  });
}

/* 点建筑上的「升级」→ 选目标等级。花钱 = 单价 × 目标等级 × 座数（逐级累加），产能按等级倍增 */
function openGroupUp(name){
  var g = groupSafe();
  var b = null;
  (g.buildings || []).forEach(function(x){ if(x.name === name) b = x; });
  if(!b){ toast('找不到这栋建筑', 'err'); return; }

  var lv = b.level || 1;
  var maxLv = b.upMaxLv || 99;
  var target = Math.min(maxLv, lv + 1);

  /* 和引擎 groupLevelCost 同一套算法：从 lv 级升到 want 级，逐级累加 单价 × 级别 × 座数 */
  function costTo(want){
    var sum = 0;
    for(var i = lv + 1; i <= want; i++) sum += (b.price || 0) * i * (b.qty || 1);
    return Math.round(sum * 100) / 100;
  }

  $('sh-name').textContent = name;
  if($('sh-form')) $('sh-form').textContent = 'Lv.' + lv;

  function bodyHtml(want){
    var cost = costTo(want);
    var base1 = (b.items && b.items.length && b.items[0].n > 0)
      ? (b.items[0].n / lv)
      : (b.cash > 0 ? b.cash / lv : 0);
    var perHint = base1 > 0
      ? '1 级产能 ' + fmtQty(base1) + '，' + want + ' 级就是 ' + fmtQty(base1 * want) + '。'
      : '';
    return '<div class="note" style="margin-bottom:8px">当前 <b>Lv.' + lv + '</b>'
        + (perHint ? '　' + perHint : '') + '</div>'
      + '<div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap">'
        + '<span class="dim" style="font-size:11px">升到</span>'
        + '<input class="inp" id="gu-lv" type="number" aria-label="升到几级" min="' + (lv + 1) + '" max="' + maxLv + '" step="1" value="' + want + '" style="width:90px">'
        + '<span class="dim" style="font-size:11px">级</span>'
        + '<button class="btn" id="gu-plus" style="padding:2px 8px">+1</button>'
        + '<span style="margin-left:auto;font-weight:700" id="gu-cost">' + fmt(cost) + ' CR</span>'
      + '</div>'
      + '<div class="note" style="margin-top:8px">持有资金：<span id="gu-have">…</span></div>';
  }

  $('sh-body').innerHTML = bodyHtml(target);
  $('sh-act').innerHTML = '<button class="btn pri" id="gu-ok">升级</button>'
    + '<button class="btn" id="gu-cancel">取消</button>';
  placeSheet(null);

  function haveMoney(){
    try{ return Number(ZB.ledger().money) || 0; }catch(e){ return 0; }
  }
  if(typeof cpArmed === 'object') cpArmed.group = 0;
  var guSlot = document.createElement('div');
  guSlot.id = 'gu-cp-slot';
  guSlot.className = 'cp-inline-slot';
  guSlot.style.marginTop = '8px';
  if($('sh-body')) $('sh-body').appendChild(guSlot);

  function syncMoney(rollFrom){
    var have = haveMoney();
    var want = Math.max(lv + 1, Math.min(maxLv, Math.floor(Number($('gu-lv').value) || (lv + 1))));
    var rawCost = costTo(want);
    var rate = (typeof cpArmed === 'object') ? cpArmed.group : 0;
    var disc = (rate && ZB && ZB.coupons) ? ZB.coupons.calc(rawCost, rate) : { raw: rawCost, final: rawCost, saved: 0, rate: 0 };
    var cost = disc.final;
    if($('gu-cost')){
      if(rate && disc.saved > 0){
        $('gu-cost').innerHTML = (typeof couponMiniPillHtml === 'function' ? couponMiniPillHtml(rate) : '')
          + '<span id="gu-cost-n">' + fmt(cost) + ' CR</span>'
          + '<span class="cp-save-line">−' + fmt(disc.saved) + ' CR</span>';
        if(typeof rollFrom === 'number' && typeof couponRollPrice === 'function'){
          couponRollPrice($('gu-cost-n'), rollFrom, cost, ' CR');
        }
        var clr = $('gu-cost').querySelector('[data-cp-clear]');
        if(clr) clr.addEventListener('click', function(){ cpArmed.group = 0; syncMoney(); syncGuStrip(); });
      } else {
        $('gu-cost').textContent = fmt(cost) + ' CR';
      }
    }
    if($('gu-have')){
      $('gu-have').textContent = fmt(have) + ' CR'
        + (have >= cost ? '（够）' : '（还差 ' + fmt(cost - have) + ' CR）');
    }
    if($('gu-ok')){
      $('gu-ok').disabled = have < cost;
      $('gu-ok').style.opacity = have >= cost ? '' : '.5';
    }
  }
  function syncGuStrip(){
    if(typeof renderCouponStrip !== 'function') return;
    renderCouponStrip(guSlot, {
      armed: cpArmed.group,
      targetEl: $('gu-cost'),
      onPick: function(rate, animated){
        var want = Math.max(lv + 1, Math.min(maxLv, Math.floor(Number($('gu-lv').value) || (lv + 1))));
        var raw = costTo(want);
        var prev = (cpArmed.group && ZB && ZB.coupons) ? ZB.coupons.calc(raw, cpArmed.group).final : raw;
        cpArmed.group = rate;
        syncMoney(animated ? prev : null);
        syncGuStrip();
      }
    });
  }
  syncMoney();
  syncGuStrip();

  if($('gu-lv')) $('gu-lv').addEventListener('input', syncMoney);
  if($('gu-plus')) $('gu-plus').addEventListener('click', function(){
    var i = $('gu-lv'); if(!i) return;
    i.value = Math.min(maxLv, Math.floor(Number(i.value) || lv) + 1);
    syncMoney();
  });
  if($('gu-cancel')) $('gu-cancel').addEventListener('click', closeSheet);
  if($('gu-ok')) $('gu-ok').addEventListener('click', function(){
    var want = Math.floor(Number($('gu-lv') ? $('gu-lv').value : 0) || 0);
    if(!(want > lv)){ toast('目标等级要高于当前等级', 'err'); return; }
    var r;
    var useRate = (typeof cpArmed === 'object') ? cpArmed.group : 0;
    try{ r = ZB.group.upgrade(name, want, useRate); }
    catch(e){ toast('升级失败：' + (e && e.message ? e.message : e), 'err'); return; }
    if(!r || !r.ok){ toast((r && r.msg) || '升级失败', 'err'); return; }
    if(typeof cpArmed === 'object') cpArmed.group = 0;
    if(typeof syncCouponBadge === 'function') syncCouponBadge();
    closeSheet(); renderGroup(); refreshCash();
    toast(name + ' 升到 Lv.' + r.level + '，花掉 ' + fmt(r.cost) + ' CR', 'ok');
  });
}

/* 仓库某样物资 → 挂到上市公司分销，选比例 */
function openGroupSale(mat){
  var g = groupSafe();
  var s = null;
  (g.store || []).forEach(function(x){ if(x.name === mat) s = x; });
  var firms = g.firms || [];
  var cur = s && s.sale ? s.sale : null;

  $('sh-name').textContent = mat;
  if($('sh-form')) $('sh-form').textContent = cur ? '分销中' : '未挂渠道';

  if(!firms.length){
    $('sh-body').innerHTML = '<div class="note">还没有上市公司。</div>';
    $('sh-act').innerHTML = '<button class="btn" id="gs-cancel-empty">知道了</button>';
    placeSheet(null);
    if($('gs-cancel-empty')) $('gs-cancel-empty').addEventListener('click', closeSheet);
    return;
  }

  var firmHtml = firms.map(function(f){
    var sel = (cur && cur.firm === f.name) ? ' selected' : '';
    return '<option value="' + esc(f.name) + '"' + sel + '>' + esc(f.name)
      + '（' + esc(f.catName || '') + ' · ' + fmt(f.price) + ' CR/股）</option>';
  }).join('');

  var ratio = cur ? Math.round(cur.ratio * 100) : 100;
  $('sh-body').innerHTML =
    + '<div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap">'
      + '<select class="inp" id="gs-firm" style="flex:1;min-width:170px" aria-label="卖给哪家公司">' + firmHtml + '</select>'
      + '<input class="inp" id="gs-ratio" type="number" min="1" max="100" step="5" value="' + ratio + '" aria-label="分销比例" style="width:90px">'
      + '<span class="dim" style="font-size:11px">%</span>'
    + '</div>'
    + '<div class="note" style="margin-top:8px">当前收购单价：' + fmt(groupMatPriceSafe(mat)) + ' CR/'
      + esc((s && s.unit) || '') + '</div>';

  $('sh-act').innerHTML = '<button class="btn pri" id="gs-ok">挂上去卖</button>'
    + (cur ? '<button class="btn" id="gs-off">撤下渠道</button>' : '')
    + '<button class="btn" id="gs-cancel">取消</button>';
  placeSheet(null);

  if($('gs-cancel')) $('gs-cancel').addEventListener('click', closeSheet);
  if($('gs-off')) $('gs-off').addEventListener('click', function(){
    try{ ZB.group.setSale(mat, '', 0); }catch(e){ swallow('user', '用户操作', e); }
    closeSheet(); renderGroup(); toast('已撤下「' + mat + '」的分销渠道', 'ok');
  });
  if($('gs-ok')) $('gs-ok').addEventListener('click', function(){
    var f = ($('gs-firm') ? $('gs-firm').value : '');
    var r = Number($('gs-ratio') ? $('gs-ratio').value : 100);
    if(!(r > 0)){ toast('比例要大于 0', 'err'); return; }
    var res;
    try{ res = ZB.group.setSale(mat, f, r); }
    catch(e){ toast('设置失败：' + (e && e.message ? e.message : e), 'err'); return; }
    if(!res || !res.ok){ toast((res && res.msg) || '设置失败', 'err'); return; }
    closeSheet(); renderGroup();
    toast('「' + mat + '」每回合 ' + Math.round(res.ratio * 100) + '% 经「' + f + '」分销', 'ok');
  });
}

/* 仓库某样物资 → 直接从存量里卖 CR，选数量 */
function openGroupSell(mat){
  var g = groupSafe();
  var s = null;
  (g.store || []).forEach(function(x){ if(x.name === mat) s = x; });
  if(!s || !(s.n > 0)){ toast('仓库里没有「' + mat + '」', 'err'); return; }

  var have = Number(s.n) || 0;
  var unit = s.unit || '';
  var base = groupMatPriceSafe(mat);
  // 有上市公司就按它的景气系数，一家都没有按 1（要不要出售不看有没有公司）
  var firm = s.directFirm || '';
  var factor = (firm && s.directFactor > 0) ? s.directFactor : 1;
  var unitPrice = base * factor;
  var cash = 0;
  try{ cash = Number(ZB.ledger().money) || 0; }catch(e){ cash = 0; }

  $('sh-name').textContent = mat;
  if($('sh-form')) $('sh-form').textContent = '存量 ' + fmtQty(have) + unit;

  $('sh-body').innerHTML =
    + '<div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap">'
      + '<input class="inp" id="gsl-n" type="number" aria-label="出售数量" min="1" max="' + have + '" step="1" value="' + have + '" style="width:110px">'
      + '<span class="dim" style="font-size:11px">' + esc(unit || '个') + '</span>'
      + '<button class="btn" id="gsl-all" style="padding:2px 8px">全卖</button>'
    + '</div>'
    + '<div class="note" id="gsl-preview" style="margin-top:8px"></div>'
    + '<div class="note" style="margin-top:6px;font-size:11px">单价 ' + fmt(unitPrice) + ' CR/' + esc(unit || '个')
      + (firm ? '：基准 ' + fmt(base) + ' × 「' + esc(firm) + '」景气 ' + factor.toFixed(2) : '')
      + '。</div>';

  $('sh-act').innerHTML = '<button class="btn pri" id="gsl-ok">卖掉换 CR</button>'
    + '<button class="btn" id="gsl-cancel">取消</button>';
  placeSheet(null);

  function preview(){
    var raw = $('gsl-n') ? String($('gsl-n').value).replace(/[,，\s]/g, '') : '';
    var q = raw === '' ? have : Number(raw);
    var el = $('gsl-preview');
    if(!el) return;
    if(!isFinite(q) || q <= 0){ el.innerHTML = '<span style="color:var(--red,#c25)">填一个大于 0 的数量</span>'; return; }
    if(q > have){ el.innerHTML = '<span style="color:var(--red,#c25)">仓库里只有 ' + fmtQty(have) + esc(unit) + '</span>'; return; }
    var gain = Math.round(q * unitPrice * 100) / 100;
    el.innerHTML = '卖 ' + fmtQty(q) + esc(unit) + ' → <span class="chip acc">+' + fmt(gain) + ' CR</span>'
      + '，卖完仓库剩 ' + fmtQty(Math.max(0, have - q)) + esc(unit)
      + '，出售后余额 ' + fmt(cash + gain) + ' CR';
  }
  preview();

  if($('gsl-n')) $('gsl-n').addEventListener('input', preview);
  if($('gsl-all')) $('gsl-all').addEventListener('click', function(){
    if($('gsl-n')) $('gsl-n').value = have;
    preview();
  });
  if($('gsl-cancel')) $('gsl-cancel').addEventListener('click', closeSheet);
  if($('gsl-ok')) $('gsl-ok').addEventListener('click', function(){
    var raw = $('gsl-n') ? String($('gsl-n').value).replace(/[,，\s]/g, '') : '';
    var q = raw === '' ? 0 : Number(raw);
    var res;
    try{ res = ZB.group.sell(mat, q); }
    catch(e){ toast('卖不出去：' + (e && e.message ? e.message : e), 'err'); return; }
    if(!res || !res.ok){ toast((res && res.msg) || '卖不出去', 'err'); return; }
    closeSheet(); renderGroup(); refreshCash();
    toast('卖掉 ' + fmtQty(res.n) + (res.unit || '') + '「' + res.mat + '」 +' + fmt(res.gain) + ' CR', 'ok');
  });
}

function groupMatPriceSafe(mat){
  try{ return ZB.group.matPrice(mat); }catch(e){ return 0; }
}

/* 仓库某样物资 → 0 CR 当场提出仓库、写进编制，数量不能超过仓库存量 */
function openGroupPick(mat){
  var g = groupSafe();
  var s = null;
  (g.store || []).forEach(function(x){ if(x.name === mat) s = x; });
  if(!s || !(s.n > 0)){ toast('仓库里没有「' + mat + '」', 'err'); return; }

  var have = Number(s.n) || 0;
  var unit = s.unit || '';
  var left = have;

  $('sh-name').textContent = mat;
  if($('sh-form')) $('sh-form').textContent = '存量 ' + fmtQty(have) + unit;

  $('sh-body').innerHTML =
    + '<div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap">'
      + '<input class="inp" id="gpk-n" type="number" aria-label="提取数量" min="1" max="' + left + '" step="1" value="' + left + '" style="width:110px">'
      + '<span class="dim" style="font-size:11px">' + esc(unit || '个') + '</span>'
      + '<button class="btn" id="gpk-all" style="padding:2px 8px">全提</button>'
    + '</div>'
    + '<div class="note" id="gpk-preview" style="margin-top:8px"></div>';

  $('sh-act').innerHTML = '<button class="btn pri" id="gpk-ok">提进编制</button>'
    + '<button class="btn" id="gpk-cancel">取消</button>';
  placeSheet(null);

  if(left <= 0){
    var box = $('gpk-preview');
    if(box) box.innerHTML = '<span style="color:var(--red,#c25)">仓库里的「' + esc(mat) + '」已经提空了</span>';
  }

  function preview(){
    var raw = $('gpk-n') ? String($('gpk-n').value).replace(/[,，\s]/g, '') : '';
    var q = raw === '' ? left : Number(raw);
    var el = $('gpk-preview');
    if(!el) return;
    if(!isFinite(q) || q <= 0){ el.innerHTML = '<span style="color:var(--red,#c25)">填一个大于 0 的数量</span>'; return; }
    if(q > left){ el.innerHTML = '<span style="color:var(--red,#c25)">最多只能提 ' + fmtQty(left) + esc(unit) + '（仓库 ' + fmtQty(have) + '，车上已占 ' + fmtQty(inCart) + '）</span>'; return; }
    el.innerHTML = '提 ' + fmtQty(q) + esc(unit) + ' → <span class="chip acc">0 CR 进编制</span>'
      + '，仓库剩 ' + fmtQty(Math.max(0, have - q)) + esc(unit)
      + '，当场生效。';
  }
  preview();

  if($('gpk-n')) $('gpk-n').addEventListener('input', preview);
  if($('gpk-all')) $('gpk-all').addEventListener('click', function(){
    if($('gpk-n')) $('gpk-n').value = left;
    preview();
  });
  if($('gpk-cancel')) $('gpk-cancel').addEventListener('click', closeSheet);
  if($('gpk-ok')) $('gpk-ok').addEventListener('click', function(){
    var raw = $('gpk-n') ? String($('gpk-n').value).replace(/[,，\s]/g, '') : '';
    var q = raw === '' ? 0 : Number(raw);
    var res;
    try{ res = ZB.group.pick(mat, q); }
    catch(e){ toast('提不出来：' + (e && e.message ? e.message : e), 'err'); return; }
    if(!res || !res.ok){ toast((res && res.msg) || '提不出来', 'err'); return; }
    closeSheet(); renderGroup(); try{ renderRoster(); }catch(e){ swallow('noisy', '刷新界面', e); }
    try{ syncCartBadge(); renderCart(); renderBrief(); }catch(e){ swallow('noisy', '刷新界面', e); }
    toast('「' + res.name + '」×' + fmtQty(res.qty || q) + ' 已 0 CR 提进编制', 'ok');
  });
}

$('btn-grp-turn').addEventListener('click', function(){
  var btn = this;
  if(btn.disabled) return;
  btn.disabled = true;
  try{
    var r = ZB.group.turn({ plan: { halt: [], mult: {}, produce: [] } });
    if(r && r.ok === false){
      toast(r.msg || '这一回合没结成', 'err');
    }else if(r && r.idle){
      toast('集团里还没有建筑', 'info');
    }else{
      var n = (r.added || []).length;
      var bits = [];
      var crDirect = Number(r.cashRound) || 0;
      var crSale = Number(r.proceeds) || 0;
      if(crDirect > 0) bits.push('建筑直产 +' + fmt(crDirect));
      if(crSale > 0) bits.push('分销回款 +' + fmt(crSale));
      if(!(crDirect > 0) && !(crSale > 0) && r.cash > 0) bits.push('货币 +' + fmt(r.cash));
      if(n) bits.push(n + ' 种物资');
      toast('第 ' + r.round + ' 回合已入库' + (bits.length ? '：' + bits.join(' · ') : '（本回合无产出）'), 'ok');
    }
  }catch(e){ toast('结算失败：' + (e && e.message ? e.message : e), 'err'); }
  btn.disabled = false;
  renderGroup(); refreshCash();
});

$('grp-auto').addEventListener('change', function(){
  var on = !!this.checked;
  try{ ZB.group.auto(on); }catch(e){ swallow('user', '用户操作', e); }
  toast(on ? '每回合自动入库：开' : '每回合自动入库：关（仍可手动结算）', 'ok');
});

$('btn-grp-reset').addEventListener('click', async function(){
  if(!await dlgConfirm('清空集团仓库与回合数？建筑本身不会被遣散。')) return;
  try{ ZB.group.reset(); }catch(e){ swallow('user', '用户操作', e); }
  renderGroup(); toast('仓库已清空', 'ok');
});

$('btn-grp-log').addEventListener('click', function(){
  var b = $('grp-logbox');
  if(!b) return;
  var open = b.style.display !== 'none';
  b.style.display = open ? 'none' : '';
  this.textContent = open ? '生产日志' : '收起日志';
});

/* ---- 进货：读最新一条回复，副模型判出缴获 / 外购，勾完才入仓 ---- */
var grpBuyItems = [];
var grpBuyBusy = false;

function grpBuyReset(){
  grpBuyItems = [];
  if($('grp-buy-list')) $('grp-buy-list').innerHTML = '';
  if($('grp-buy-foot')) $('grp-buy-foot').style.display = 'none';
  if($('grp-buy-tip')) $('grp-buy-tip').textContent = '';
  if($('grp-buy-sum')) $('grp-buy-sum').textContent = '';
  if($('grp-add-stat')) $('grp-add-stat').textContent = '';
}

function grpBuySum(){
  var n = 0;
  grpBuyItems.forEach(function(it){ if(it.on) n += 1; });
  if($('grp-buy-sum')) $('grp-buy-sum').textContent = '已勾 ' + n + ' / ' + grpBuyItems.length + ' 项';
}

function renderGrpBuy(){
  var box = $('grp-buy-list');
  if(!box) return;
  if(!grpBuyItems.length){
    box.innerHTML = '<div class="note">没读到能入仓的东西。</div>';
    if($('grp-buy-foot')) $('grp-buy-foot').style.display = 'none';
    return;
  }
  box.innerHTML = grpBuyItems.map(function(it, i){
    var chip = it.have > 0
      ? '<span class="chip sec">仓库现有 ' + fmtQty(it.have) + esc(it.unit || '') + '</span>'
      : '<span class="chip amber">仓库里还没有</span>';
    return '<div class="card">'
      + '<div class="c-top">'
      + '<label style="display:flex;align-items:center;gap:6px;cursor:pointer">'
      + '<input type="checkbox" data-gbuy="' + i + '"' + (it.on ? ' checked' : '') + ' style="accent-color:var(--acc)">'
      + '<span class="c-name">' + esc(it.mat) + '</span></label>'
      + '<span class="chip acc">+' + fmtQty(it.n) + ' ' + esc(it.unit || '') + '</span>'
      + chip
      + '<span class="chip sec" title="基准单价">' + fmt(it.price) + ' CR</span>'
      + (it.why ? '<span class="dim" style="margin-left:auto;font-size:10px">' + esc(it.why) + '</span>' : '')
      + '</div></div>';
  }).join('');
  if($('grp-buy-foot')) $('grp-buy-foot').style.display = '';
  grpBuySum();
  box.querySelectorAll('[data-gbuy]').forEach(function(cb){
    cb.addEventListener('change', function(){
      var i = Number(cb.getAttribute('data-gbuy'));
      if(grpBuyItems[i]) grpBuyItems[i].on = !!cb.checked;
      grpBuySum();
    });
  });
}

function grpBuyScanRun(){
  if(grpBuyBusy) return;
  var btn = $('grp-buy-scan');
  grpBuyBusy = true;
  if(btn){ btn.disabled = true; btn.textContent = '读取中'; }
  if($('grp-buy-tip')) $('grp-buy-tip').textContent = '正在读最新一条回复…';
  Promise.resolve().then(function(){
    return ZB.group.scanBuy();
  }).then(function(r){
    grpBuyBusy = false;
    if(btn){ btn.disabled = false; btn.textContent = '读取这条回复'; }
    if(!r || !r.ok){
      if($('grp-buy-tip')) $('grp-buy-tip').textContent = (r && r.msg) || '读不出东西';
      grpBuyItems = [];
      renderGrpBuy();
      toast((r && r.msg) || '读不出东西', 'err');
      return;
    }
    grpBuyItems = (r.items || []).map(function(it){
      return { mat: it.mat, n: it.n, unit: it.unit || '', why: it.why || '', have: it.have || 0, price: it.price || 0, on: true };
    });
    if($('grp-buy-tip')) $('grp-buy-tip').textContent = '判出 ' + grpBuyItems.length + ' 项，勾掉不想要的再入仓';
    renderGrpBuy();
  }).catch(function(e){
    grpBuyBusy = false;
    if(btn){ btn.disabled = false; btn.textContent = '读取这条回复'; }
    if($('grp-buy-tip')) $('grp-buy-tip').textContent = '读取失败：' + (e && e.message ? e.message : e);
    toast('读取失败：' + (e && e.message ? e.message : e), 'err');
  });
}

$('btn-grp-add').addEventListener('click', function(){
  var b = $('grp-addbox');
  if(!b) return;
  var open = b.style.display !== 'none';
  b.style.display = open ? 'none' : '';
  if(open) grpBuyReset();
});

$('grp-add-cancel').addEventListener('click', function(){
  if($('grp-addbox')) $('grp-addbox').style.display = 'none';
  grpBuyReset();
});

$('grp-buy-scan').addEventListener('click', grpBuyScanRun);

$('grp-buy-all').addEventListener('click', function(){
  var allOn = grpBuyItems.every(function(it){ return it.on; });
  grpBuyItems.forEach(function(it){ it.on = !allOn; });
  renderGrpBuy();
});

$('grp-buy-ok').addEventListener('click', function(){
  var pick = grpBuyItems.filter(function(it){ return it.on; }).map(function(it){
    return { mat: it.mat, n: it.n, unit: it.unit };
  });
  if(!pick.length){ toast('一项都没勾', 'err'); return; }
  var r = null;
  try{ r = ZB.group.commitBuy(pick); }catch(e){ r = { ok:false, msg:String(e && e.message ? e.message : e) }; }
  if(!r || !r.ok){ toast((r && r.msg) || '入仓失败', 'err'); return; }
  var txt = (r.added || []).map(function(a){ return a.mat + ' +' + fmtQty(a.n) + (a.unit || ''); }).join('、');
  if($('grp-add-stat')) $('grp-add-stat').textContent = '已入仓：' + txt;
  toast('入仓 ' + (r.added || []).length + ' 项', 'ok');
  grpBuyItems.forEach(function(it){ it.have = (it.have || 0) + (it.on ? it.n : 0); it.on = false; });
  renderGrpBuy();
  renderGroup();
});
