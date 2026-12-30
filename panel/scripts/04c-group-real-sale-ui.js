/* ====================== 面板扩展：仓库向现实世界分销 UI ======================
   1. 重写 openGroupSale：无上市公司也可直接选择「现实世界分销」，支持调整固定换算汇率（预设 1:1），
      展示当前已评估现实单价并支持直接手动修改或一键重评，同时展示首轮待合算挂账状态；
   2. 包装 renderGroup：将卡片上的 __REAL__ 徽标美化为「现实分销」（含已定价/待合算提示），
      并在生产日志展示首轮定价暂挂与合算两回合明细。 */

(function () {
  var REAL_ID = '__REAL__';

  /* 仓库某样物资 → 挂到上市公司或现实世界分销，选比例（现实分销可调固定换算汇率与单价） */
  window.openGroupSale = openGroupSale = function (mat) {
    var g = groupSafe();
    var s = null;
    (g.store || []).forEach(function (x) { if (x.name === mat) s = x; });
    var firms = g.firms || [];
    var cur = s && s.sale ? s.sale : null;
    var realId = g.realFirmId || REAL_ID;
    var curRate = Number(g.realRate) > 0 ? Number(g.realRate) : 1;
    var assessed = (g.realPrice && g.realPrice[mat]) || (cur && cur.realPrice) || null;
    var pending = (g.realPending && g.realPending[mat]) || (cur && cur.realPending) || null;
    var unitLbl = (s && s.unit) || '单位';
    var clearPriceFlag = false;

    $('sh-name').textContent = mat;
    if ($('sh-form')) {
      $('sh-form').textContent = cur
        ? (cur.real ? (pending ? '向现实分销（待合算）' : '向现实分销中') : '分销中')
        : '未挂渠道';
    }

    var realSel = (cur ? !!cur.real : !firms.length) ? ' selected' : '';
    var firmHtml = '<option value="' + esc(realId) + '"' + realSel + '>现实世界分销（首轮定价确认 · 按固定比例换算 CR）</option>'
      + firms.map(function (f) {
        var sel = (cur && !cur.real && cur.firm === f.name) ? ' selected' : '';
        return '<option value="' + esc(f.name) + '"' + sel + '>' + esc(f.name)
          + '（' + esc(f.catName || '') + ' · ' + fmt(f.price) + ' CR/股）</option>';
      }).join('');

    var ratio = cur ? Math.round(cur.ratio * 100) : 100;
    var basePriceStr = fmt(groupMatPriceSafe(mat)) + ' CR/' + esc(unitLbl);
    var initPrice = assessed ? String(assessed.unitPrice) : '';
    var initCur = assessed ? (assessed.currency || '人民币') : '人民币';
    var pendHtml = pending
      ? ('<div class="note" id="gs-pend-row" style="margin-top:6px;color:var(--acc,#39c)">'
          + '首轮已暂挂 <b>' + fmtQty(pending.qty) + ' ' + esc(pending.unit || unitLbl) + '</b> 待下回合合并结算；确认或修改上方现实单价后，下回合将按最终单价合算两回合。'
          + '</div>')
      : '';

    $('sh-body').innerHTML =
      '<div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap">'
        + '<select class="inp" id="gs-firm" style="flex:1;min-width:170px" aria-label="分销渠道">' + firmHtml + '</select>'
        + '<input class="inp" id="gs-ratio" type="number" min="1" max="100" step="5" value="' + ratio + '" aria-label="分销比例" style="width:90px">'
        + '<span class="dim" style="font-size:11px">%</span>'
      + '</div>'
      + '<div id="gs-real-row" style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;margin-top:8px">'
        + '<span class="dim" style="font-size:11px">固定汇率：1 现实货币 =</span>'
        + '<input class="inp" id="gs-rate" type="number" min="0.0001" step="any" value="' + curRate + '" aria-label="现实换算CR比例" style="width:90px">'
        + '<span class="dim" style="font-size:11px">CR（预设 1:1）</span>'
      + '</div>'
      + '<div id="gs-price-row" style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;margin-top:8px">'
        + '<span class="dim" style="font-size:11px">现实单价：</span>'
        + '<input class="inp" id="gs-unit-price" type="number" min="0.0001" step="any" value="' + esc(initPrice) + '" placeholder="留空由副模型首轮定价" aria-label="现实单价" style="width:130px">'
        + '<input class="inp" id="gs-unit-cur" type="text" value="' + esc(initCur) + '" aria-label="现实货币单位" style="width:76px">'
        + '<span class="dim" style="font-size:11px">/' + esc(unitLbl) + '</span>'
        + (assessed ? '<button class="btn" id="gs-reassess" style="padding:2px 8px;font-size:11px" title="清空已存单价，下回合重新走首轮定价流程">重评</button>' : '')
      + '</div>'
      + pendHtml
      + '<div class="note" id="gs-note" style="margin-top:6px"></div>';

    $('sh-act').innerHTML = '<button class="btn pri" id="gs-ok">保存设置</button>'
      + (cur ? '<button class="btn" id="gs-off">撤下渠道</button>' : '')
      + '<button class="btn" id="gs-cancel">取消</button>';
    placeSheet(null);

    if ($('gs-reassess')) {
      $('gs-reassess').addEventListener('click', function () {
        clearPriceFlag = true;
        if ($('gs-unit-price')) $('gs-unit-price').value = '';
        if ($('gs-note')) $('gs-note').textContent = '已标记重评：保存后下回合将由副模型重新定价（暂不结清），再下回合合算。';
      });
    }
    if ($('gs-unit-price')) {
      $('gs-unit-price').addEventListener('input', function () {
        if ($('gs-unit-price').value.trim() !== '') clearPriceFlag = false;
      });
    }

    function syncSaleMode() {
      var f = $('gs-firm') ? $('gs-firm').value : '';
      var isR = f === realId;
      if ($('gs-real-row')) $('gs-real-row').style.display = isR ? 'flex' : 'none';
      if ($('gs-price-row')) $('gs-price-row').style.display = isR ? 'flex' : 'none';
      if ($('gs-pend-row')) $('gs-pend-row').style.display = isR ? 'block' : 'none';
      if ($('gs-note')) {
        var rVal = Number($('gs-rate') ? $('gs-rate').value : curRate);
        if (!isFinite(rVal) || rVal <= 0) rVal = curRate;
        if (isR) {
          var noteTxt = assessed
            ? ('已落盘单价：' + fmt(assessed.unitPrice) + ' ' + (assessed.currency || '人民币') + '/' + unitLbl
                + (assessed.note ? ('（' + assessed.note + '）') : '') + '，可直接修改上方数字覆盖。')
            : '留空则第 1 回合由副模型按剧情定价并先暂挂不结清，展示价格供你核对，第 2 回合再合算两回合。';
          $('gs-note').textContent = noteTxt + ' 固定换算比例 1:' + rVal + ' CR。';
        } else {
          $('gs-note').textContent = '当前收购单价：' + basePriceStr;
        }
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
      var upStr = $('gs-unit-price') ? $('gs-unit-price').value.trim() : '';
      var curStr = $('gs-unit-cur') ? $('gs-unit-cur').value.trim() : '';
      var payload = isR
        ? {
            ratio: r,
            realRate: ($('gs-rate') ? $('gs-rate').value : curRate),
            clearPrice: clearPriceFlag,
            unitPrice: (!clearPriceFlag && upStr !== '') ? upStr : undefined,
            currency: curStr || undefined,
          }
        : r;
      var res;
      try { res = ZB.group.setSale(mat, f, payload); }
      catch (e) { toast('设置失败：' + (e && e.message ? e.message : e), 'err'); return; }
      if (!res || !res.ok) { toast((res && res.msg) || '设置失败', 'err'); return; }
      closeSheet(); renderGroup();
      if (res.real) {
        var pMsg = res.realPrice
          ? ('，单价 ' + fmt(res.realPrice.unitPrice) + ' ' + (res.realPrice.currency || '人民币'))
          : '，首轮将先定价暂挂';
        toast('「' + mat + '」每回合 ' + Math.round(res.ratio * 100) + '% 向现实分销（1:' + res.realRate + ' CR' + pMsg + '）', 'ok');
      } else {
        toast('「' + mat + '」每回合 ' + Math.round(res.ratio * 100) + '% 经「' + f + '」分销', 'ok');
      }
    });
  };

  /* 包装 renderGroup：美化 __REAL__ 标签 + 补全生产日志的现实定价暂挂与合算明细 */
  if (typeof renderGroup === 'function') {
    var _origRenderGroup = renderGroup;
    window.renderGroup = renderGroup = function () {
      _origRenderGroup();
      var g = groupSafe();
      var rate = Number(g.realRate) > 0 ? Number(g.realRate) : 1;
      var priceMap = g.realPrice || {};
      var pendMap = g.realPending || {};

      // 1) 替换建筑卡片和仓库卡片上的 __REAL__ 徽标，并直接显示已定价/待合算
      ['grpbuildings', 'grpstore'].forEach(function (id) {
        var box = $(id);
        if (!box) return;
        box.querySelectorAll('.chip').forEach(function (ch) {
          if (ch.textContent && ch.textContent.indexOf('→' + REAL_ID) >= 0) {
            var card = ch.closest('.card');
            var nmEl = card ? card.querySelector('.c-name') : null;
            var nm = nmEl ? nmEl.textContent : '';
            var rp = nm ? priceMap[nm] : null;
            var pend = nm ? pendMap[nm] : null;
            var suffix = pend
              ? ('→现实分销（' + (rp ? (fmt(rp.unitPrice) + (rp.currency || '') + '·') : '') + '待合算）')
              : (rp ? ('→现实分销（' + fmt(rp.unitPrice) + (rp.currency || '') + '）') : '→现实分销（待定价）');
            ch.textContent = ch.textContent.replace('→' + REAL_ID, suffix);
            ch.classList.remove('acc', 'red');
            ch.classList.add('vio');
            ch.title = rp
              ? ('向现实世界分销 · 单价 ' + fmt(rp.unitPrice) + ' ' + (rp.currency || '现实货币')
                  + (pend ? (' · 首轮暂挂 ' + fmtQty(pend.qty) + (pend.unit || '') + ' 待下回合合算') : '')
                  + ' · 固定汇率 1:' + rate + ' CR')
              : ('向现实世界分销 · 第 1 回合将由副模型定价并暂挂，第 2 回合合算 · 固定汇率 1:' + rate + ' CR');
          }
        });
        box.querySelectorAll('[data-gsale]').forEach(function (btn) {
          btn.title = '把每回合新产的部分挂到上市公司或现实世界分销';
        });
      });

      // 2) 在生产日志中补充现实定价暂挂 & 现实分销合算明细徽标
      var lbox = $('grplog');
      if (lbox) {
        var logs = (g.log || []).slice(0, 12);
        var cards = lbox.querySelectorAll('.card');
        logs.forEach(function (e, idx) {
          if (!e || !cards[idx]) return;
          var row = cards[idx].querySelector('.row');
          if (!row) return;
          var deferredRows = Array.isArray(e.realDeferred) ? e.realDeferred : [];
          deferredRows.forEach(function (df) {
            var sp = document.createElement('span');
            sp.className = 'chip vio';
            sp.title = df.note || '首轮定价暂挂，下回合合并结算';
            var pTxt = df.unitPriceReal != null ? (fmt(df.unitPriceReal) + ' ' + (df.currency || '现实货币')) : '待定价';
            sp.textContent = '现实定价 ' + df.mat + '：' + pTxt + '（暂挂 ' + fmtQty(df.qty) + (df.unit || '') + '，下回合合算）';
            row.appendChild(sp);
          });
          var soldRows = Array.isArray(e.sold) ? e.sold.filter(function (sr) { return sr && sr.real; }) : [];
          soldRows.forEach(function (sr) {
            var sp = document.createElement('span');
            sp.className = 'chip vio';
            var rCur = sr.realCurrency || '现实货币';
            var upTip = sr.unitPriceReal ? ('单价 ' + fmt(sr.unitPriceReal) + ' ' + rCur + '/' + (sr.unit || '单位') + ' · ') : '';
            sp.title = upTip + (sr.realNote || ('向现实分销，汇率 1:' + (sr.realRate || 1) + ' CR'));
            var rTxt = sr.realGain != null ? (fmt(sr.realGain) + ' ' + rCur + ' → ') : '';
            var rTag = (sr.settledRounds && sr.settledRounds > 1) ? ('（合算' + sr.settledRounds + '回合）') : '';
            sp.textContent = '现实分销 ' + sr.mat + ' ' + fmtQty(sr.n) + (sr.unit || '') + rTag + '：' + rTxt + '+' + fmt(sr.gain) + ' CR';
            row.appendChild(sp);
          });
        });
      }
    };
  }
})();
