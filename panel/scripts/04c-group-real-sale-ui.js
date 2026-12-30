/* ====================== 面板扩展：仓库向现实世界分销 UI ======================
   1. 重写 openGroupSale：无上市公司也可直接选择「现实世界分销」，支持调整固定换算汇率（预设 1:1）；
   2. 包装 renderGroup：将卡片上的 __REAL__ 徽标美化为「现实分销」，并在生产日志展示现实分销明细。 */

(function () {
  var REAL_ID = '__REAL__';

  /* 仓库某样物资 → 挂到上市公司或现实世界分销，选比例（现实分销可调固定换算汇率） */
  window.openGroupSale = openGroupSale = function (mat) {
    var g = groupSafe();
    var s = null;
    (g.store || []).forEach(function (x) { if (x.name === mat) s = x; });
    var firms = g.firms || [];
    var cur = s && s.sale ? s.sale : null;
    var realId = g.realFirmId || REAL_ID;
    var curRate = Number(g.realRate) > 0 ? Number(g.realRate) : 1;

    $('sh-name').textContent = mat;
    if ($('sh-form')) $('sh-form').textContent = cur ? (cur.real ? '向现实分销中' : '分销中') : '未挂渠道';

    var realSel = (cur ? !!cur.real : !firms.length) ? ' selected' : '';
    var firmHtml = '<option value="' + esc(realId) + '"' + realSel + '>现实世界分销（副模型结算 · 按固定比例换算 CR）</option>'
      + firms.map(function (f) {
        var sel = (cur && !cur.real && cur.firm === f.name) ? ' selected' : '';
        return '<option value="' + esc(f.name) + '"' + sel + '>' + esc(f.name)
          + '（' + esc(f.catName || '') + ' · ' + fmt(f.price) + ' CR/股）</option>';
      }).join('');

    var ratio = cur ? Math.round(cur.ratio * 100) : 100;
    var basePriceStr = fmt(groupMatPriceSafe(mat)) + ' CR/' + esc((s && s.unit) || '单位');
    $('sh-body').innerHTML =
      '<div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap">'
        + '<select class="inp" id="gs-firm" style="flex:1;min-width:170px" aria-label="分销渠道">' + firmHtml + '</select>'
        + '<input class="inp" id="gs-ratio" type="number" min="1" max="100" step="5" value="' + ratio + '" aria-label="分销比例" style="width:90px">'
        + '<span class="dim" style="font-size:11px">%</span>'
      + '</div>'
      + '<div id="gs-real-row" style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;margin-top:8px">'
        + '<span class="dim" style="font-size:11px">固定汇率：1 现实货币 =</span>'
        + '<input class="inp" id="gs-rate" type="number" min="0.0001" step="any" value="' + curRate + '" aria-label="现实换算CR比例" style="width:100px">'
        + '<span class="dim" style="font-size:11px">CR（预设 1:1）</span>'
      + '</div>'
      + '<div class="note" id="gs-note" style="margin-top:8px"></div>';

    $('sh-act').innerHTML = '<button class="btn pri" id="gs-ok">挂上去卖</button>'
      + (cur ? '<button class="btn" id="gs-off">撤下渠道</button>' : '')
      + '<button class="btn" id="gs-cancel">取消</button>';
    placeSheet(null);

    function syncSaleMode() {
      var f = $('gs-firm') ? $('gs-firm').value : '';
      var isR = f === realId;
      if ($('gs-real-row')) $('gs-real-row').style.display = isR ? 'flex' : 'none';
      if ($('gs-note')) {
        var rVal = Number($('gs-rate') ? $('gs-rate').value : curRate);
        if (!isFinite(rVal) || rVal <= 0) rVal = curRate;
        $('gs-note').textContent = isR
          ? ('每回合新产部分向现实世界分销，由副模型按剧情结算现实收益后自动乘以「1:' + rVal + '」折算为 CR 入账；参考基价 ' + basePriceStr + '（未走副模型时按基价兜底）。')
          : ('当前收购单价：' + basePriceStr);
      }
    }
    syncSaleMode();
    if ($('gs-firm')) $('gs-firm').addEventListener('change', syncSaleMode);
    if ($('gs-rate')) $('gs-rate').addEventListener('input', syncSaleMode);

    if ($('gs-cancel')) $('gs-cancel').addEventListener('click', closeSheet);
    if ($('gs-off')) $('gs-off').addEventListener('click', function () {
      try { ZB.group.setSale(mat, '', 0); } catch (e) { swallow('user', '用户操作', e); }
      closeSheet(); renderGroup(); toast('已撤下「' + mat + '」的分销渠道', 'ok');
    });
    if ($('gs-ok')) $('gs-ok').addEventListener('click', function () {
      var f = ($('gs-firm') ? $('gs-firm').value : '');
      var r = Number($('gs-ratio') ? $('gs-ratio').value : 100);
      if (!(r > 0)) { toast('比例要大于 0', 'err'); return; }
      var isR = f === realId;
      var payload = isR ? { ratio: r, realRate: ($('gs-rate') ? $('gs-rate').value : curRate) } : r;
      var res;
      try { res = ZB.group.setSale(mat, f, payload); }
      catch (e) { toast('设置失败：' + (e && e.message ? e.message : e), 'err'); return; }
      if (!res || !res.ok) { toast((res && res.msg) || '设置失败', 'err'); return; }
      closeSheet(); renderGroup();
      toast(res.real
        ? ('「' + mat + '」每回合 ' + Math.round(res.ratio * 100) + '% 向现实世界分销（汇率 1:' + res.realRate + ' CR）')
        : ('「' + mat + '」每回合 ' + Math.round(res.ratio * 100) + '% 经「' + f + '」分销'), 'ok');
    });
  };

  /* 包装 renderGroup：美化 __REAL__ 标签 + 补全生产日志的现实分销明细 */
  if (typeof renderGroup === 'function') {
    var _origRenderGroup = renderGroup;
    window.renderGroup = renderGroup = function () {
      _origRenderGroup();
      var g = groupSafe();
      var rate = Number(g.realRate) > 0 ? Number(g.realRate) : 1;

      // 1) 替换建筑卡片和仓库卡片上的 __REAL__ 徽标
      ['grpbuildings', 'grpstore'].forEach(function (id) {
        var box = $(id);
        if (!box) return;
        box.querySelectorAll('.chip').forEach(function (ch) {
          if (ch.textContent && ch.textContent.indexOf('→' + REAL_ID) >= 0) {
            ch.textContent = ch.textContent.replace('→' + REAL_ID, '→现实分销');
            ch.classList.remove('acc', 'red');
            ch.classList.add('vio');
            ch.title = '每回合新产部分向现实世界分销（副模型结算，固定汇率 1:' + rate + ' CR）';
          }
        });
        box.querySelectorAll('[data-gsale]').forEach(function (btn) {
          btn.title = '把每回合新产的部分挂到上市公司或现实世界分销';
        });
      });

      // 2) 在生产日志中补充现实分销明细徽标
      var lbox = $('grplog');
      if (lbox) {
        var logs = (g.log || []).slice(0, 12);
        var cards = lbox.querySelectorAll('.card');
        logs.forEach(function (e, idx) {
          var soldRows = (e && Array.isArray(e.sold)) ? e.sold.filter(function (sr) { return sr && sr.real; }) : [];
          if (!soldRows.length || !cards[idx]) return;
          var row = cards[idx].querySelector('.row');
          if (!row) return;
          soldRows.forEach(function (sr) {
            var sp = document.createElement('span');
            sp.className = 'chip vio';
            sp.title = sr.realNote || ('向现实分销，汇率 1:' + (sr.realRate || 1) + ' CR');
            var rCur = sr.realCurrency || '现实货币';
            var rTxt = sr.realGain != null ? (fmt(sr.realGain) + ' ' + rCur + ' → ') : '';
            sp.textContent = '现实分销 ' + sr.mat + ' ' + fmtQty(sr.n) + (sr.unit || '') + '：' + rTxt + '+' + fmt(sr.gain) + ' CR';
            row.appendChild(sp);
          });
        });
      }
    };
  }
})();
