/* ====================== 面板扩展：仓库向现实世界分销 UI（待签约开关 + 世界书锁定 CR） ======================
   1. 重写 openGroupSale：支持「现实世界分销」与上市公司分销；新增「已签约生效 / 谈判中」开关（新建默认谈判中，
      剧情未成交不扣货不打钱）；若世界书已有 CR 单价则明确标示「锁定按世界书 CR 汇入面板」；
   2. 包装 renderGroup：在建筑卡片和仓库卡片上区分「谈判中·未出货」与「已生效 / 锁定 CR」徽标，
      并在仓库卡片操作栏提供一键「启用出货 / 暂停出货」快捷按钮，同时展示生产日志中的现实分销明细。 */

(function () {
  var REAL_ID = '__REAL__';

  /* 仓库某样物资 → 挂到上市公司或现实世界分销，选比例与生效状态 */
  window.openGroupSale = openGroupSale = function (mat) {
    var g = groupSafe();
    var s = null;
    (g.store || []).forEach(function (x) { if (x.name === mat) s = x; });
    var firms = g.firms || [];
    var cur = s && s.sale ? s.sale : null;
    var realId = g.realFirmId || REAL_ID;
    var curRate = Number(g.realRate) > 0 ? Number(g.realRate) : 1;
    var assessed = (g.realPrice && g.realPrice[mat]) || (cur && cur.realPrice) || null;
    var wbPrice = Number((s && s.wbPrice) || (cur && cur.wbPrice) || (g.wbPriceMap && g.wbPriceMap[mat]) || 0) || 0;
    var wbLocked = wbPrice > 0;
    var initActive = cur ? (cur.active !== false) : false; // 新建默认「谈判中/待交货」，防未交货偷跑打钱
    var curFill = (cur && cur.fillRatio > 0 && cur.fillRatio < 1) ? cur.fillRatio : 1;
    var curCapQty = (cur && cur.capQty > 0) ? cur.capQty : 0;
    var hasBuyerCap = (curFill < 1) || (curCapQty > 0);
    var unitLbl = (s && s.unit) || '单位';
    var clearPriceFlag = false;
    var clearCapFlag = false;

    $('sh-name').textContent = mat;
    if ($('sh-form')) {
      $('sh-form').textContent = cur
        ? (cur.active === false ? '谈判中/待交货' : (cur.real ? '向现实分销中' : '分销中'))
        : '未挂渠道';
    }

    var realSel = (cur ? !!cur.real : !firms.length) ? ' selected' : '';
    var firmHtml = '<option value="' + esc(realId) + '"' + realSel + '>现实世界分销（按世界书锁定价或剧情成交价结算 CR）</option>'
      + firms.map(function (f) {
        var sel = (cur && !cur.real && cur.firm === f.name) ? ' selected' : '';
        return '<option value="' + esc(f.name) + '"' + sel + '>' + esc(f.name)
          + '（' + esc(f.catName || '') + ' · ' + fmt(f.price) + ' CR/股）</option>';
      }).join('');

    var ratio = cur ? Math.round(cur.ratio * 100) : 100;
    var basePriceNum = Number(groupMatPriceSafe(mat)) || 0;
    var basePriceStr = basePriceNum > 0
      ? (fmt(basePriceNum) + ' CR/' + esc(unitLbl) + (wbLocked ? '（世界书锁定）' : ''))
      : '未定价（需世界书单价、手动设价或剧情成交定价后方可出售）';
    var initPrice = assessed ? String(assessed.unitPrice) : '';
    var initCur = assessed ? (assessed.currency || '人民币') : '人民币';

    $('sh-body').innerHTML =
      '<div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap">'
        + '<select class="inp" id="gs-firm" style="flex:1;min-width:170px" aria-label="分销渠道">' + firmHtml + '</select>'
        + '<span class="dim" style="font-size:11px">供货阈值</span>'
        + '<input class="inp" id="gs-ratio" type="number" min="1" max="100" step="5" value="' + ratio + '" aria-label="最多可供分销阈值" style="width:76px">'
        + '<span class="dim" style="font-size:11px">%</span>'
      + '</div>'
      + '<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-top:8px">'
        + '<label style="display:inline-flex;align-items:center;gap:6px;font-size:12px;cursor:pointer">'
          + '<input type="checkbox" id="gs-active"' + (initActive ? ' checked' : '') + '>'
          + '<span>已生效出货（勾选后按供货阈值与买方吃单上限自动出货；不勾选则保持「谈判中/待交货」，囤货不打钱）</span>'
        + '</label>'
      + '</div>'
      + (hasBuyerCap
          ? ('<div id="gs-cap-row" style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;margin-top:8px">'
              + '<span class="dim" style="font-size:11px">当前买方吃单上限：'
              + (curFill < 1 ? (Math.round(curFill * 100) + '%') : '')
              + (curFill < 1 && curCapQty > 0 ? ' · ' : '')
              + (curCapQty > 0 ? ('每日最多 ' + fmtQty(curCapQty) + esc(unitLbl)) : '')
              + '（余量自动留库）</span>'
              + '<button class="btn" id="gs-clear-cap" style="padding:2px 8px;font-size:11px">重置吃单上限</button>'
            + '</div>')
          : '')
      + '<div id="gs-real-row" style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;margin-top:8px">'
        + '<span class="dim" style="font-size:11px">固定汇率：1 现实货币 =</span>'
        + '<input class="inp" id="gs-rate" type="number" min="0.0001" step="any" value="' + curRate + '" aria-label="现实换算CR比例" style="width:90px">'
        + '<span class="dim" style="font-size:11px">CR（无世界书锁定价时生效）</span>'
      + '</div>'
      + '<div id="gs-price-row" style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;margin-top:8px">'
        + '<span class="dim" style="font-size:11px">' + (wbLocked ? '剧情参考价：' : '现实单价：') + '</span>'
        + '<input class="inp" id="gs-unit-price" type="number" min="0.0001" step="any" value="' + esc(initPrice) + '" placeholder="' + (wbLocked ? '选填（仅作剧情记录，不覆盖 CR）' : '留空等剧情谈妥成交价') + '" aria-label="现实单价" style="width:170px">'
        + '<input class="inp" id="gs-unit-cur" type="text" value="' + esc(initCur) + '" aria-label="现实货币单位" style="width:76px">'
        + '<span class="dim" style="font-size:11px">/' + esc(unitLbl) + '</span>'
        + (assessed ? '<button class="btn" id="gs-reassess" style="padding:2px 8px;font-size:11px" title="清空已存剧情单价">清空</button>' : '')
      + '</div>'
      + '<div class="note" id="gs-note" style="margin-top:6px"></div>';

    $('sh-act').innerHTML = '<button class="btn pri" id="gs-ok">保存设置</button>'
      + (cur ? '<button class="btn" id="gs-off">撤下渠道</button>' : '')
      + '<button class="btn" id="gs-cancel">取消</button>';
    placeSheet(null);

    if ($('gs-clear-cap')) {
      $('gs-clear-cap').addEventListener('click', function () {
        clearCapFlag = true;
        var row = $('gs-cap-row');
        if (row) row.innerHTML = '<span class="dim" style="font-size:11px">已标记重置买方吃单上限，保存后恢复按供货阈值出货。</span>';
      });
    }
    if ($('gs-reassess')) {
      $('gs-reassess').addEventListener('click', function () {
        clearPriceFlag = true;
        if ($('gs-unit-price')) $('gs-unit-price').value = '';
        if ($('gs-note')) $('gs-note').textContent = wbLocked
          ? ('已标记清空剧情参考价；招募书 CR 结算仍锁定按世界书 ' + fmt(wbPrice) + ' CR/' + unitLbl + '。')
          : '已标记清空单价：保存后清除已存单价，等剧情谈妥或手动设价后再结算（无定价禁售）。';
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
      var actOn = $('gs-active') ? !!$('gs-active').checked : false;
      if ($('gs-real-row')) $('gs-real-row').style.display = (isR && !wbLocked) ? 'flex' : 'none';
      if ($('gs-price-row')) $('gs-price-row').style.display = isR ? 'flex' : 'none';
      if ($('gs-note')) {
        var rVal = Number($('gs-rate') ? $('gs-rate').value : curRate);
        if (!isFinite(rVal) || rVal <= 0) rVal = curRate;
        var phasePrefix = actOn ? '【已生效】比例代表最多可供分销阈值，实际按买方吃单上限出货，余量自动留库。' : '【谈判中/待交货】暂不扣库存不打钱（仓库每日正常堆积），待剧情实际交货/收款后启用。';
        if (isR) {
          var noteTxt;
          if (wbLocked) {
            noteTxt = '世界书已锁定招募书结算价：' + fmt(wbPrice) + ' CR/' + unitLbl
              + '（汇入面板 CR 固定按此价，不会被剧情人民币/金币数字覆盖'
              + (assessed ? ('；当前记录剧情价 ' + fmt(assessed.unitPrice) + ' ' + (assessed.currency || '人民币')) : '') + '）。';
          } else if (assessed) {
            noteTxt = '已定剧情价：' + fmt(assessed.unitPrice) + ' ' + (assessed.currency || '人民币') + '/' + unitLbl
              + (assessed.note ? ('（' + assessed.note + '）') : '') + '，按 1:' + rVal + ' 折算 CR。';
          } else if (basePriceNum > 0) {
            noteTxt = '条目单价：' + fmt(basePriceNum) + ' CR/' + unitLbl + '。';
          } else {
            noteTxt = '当前未定价：等剧情谈妥成交价、手动填价或在世界书写明单价后方可结算（无定价禁售）。';
          }
          $('gs-note').textContent = phasePrefix + ' ' + noteTxt;
        } else {
          $('gs-note').textContent = phasePrefix + ' 当前收购单价：' + basePriceStr;
        }
      }
    }
    syncSaleMode();
    if ($('gs-firm')) $('gs-firm').addEventListener('change', syncSaleMode);
    if ($('gs-rate')) $('gs-rate').addEventListener('input', syncSaleMode);
    if ($('gs-active')) $('gs-active').addEventListener('change', syncSaleMode);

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
      var actOn = $('gs-active') ? !!$('gs-active').checked : false;
      var upStr = $('gs-unit-price') ? $('gs-unit-price').value.trim() : '';
      var curStr = $('gs-unit-cur') ? $('gs-unit-cur').value.trim() : '';
      var payload = isR
        ? {
            ratio: r,
            active: actOn,
            clearCap: clearCapFlag,
            realRate: ($('gs-rate') ? $('gs-rate').value : curRate),
            clearPrice: clearPriceFlag,
            unitPrice: (!clearPriceFlag && upStr !== '') ? upStr : undefined,
            currency: curStr || undefined,
          }
        : { ratio: r, active: actOn, clearCap: clearCapFlag };
      var res;
      try { res = ZB.group.setSale(mat, f, payload); }
      catch (e) { toast('设置失败：' + (e && e.message ? e.message : e), 'err'); return; }
      if (!res || !res.ok) { toast((res && res.msg) || '设置失败', 'err'); return; }
      closeSheet(); renderGroup();
      var pctTxt = Math.round(res.ratio * 100) + '%';
      if (res.active === false) {
        toast('「' + mat + '」已设 ' + pctTxt + ' 分销计划（谈判中·待签约成交后再出货）', 'ok');
      } else if (res.real) {
        var pMsg = res.wbLocked
          ? ('，世界书锁定 ' + fmt(res.wbPrice) + ' CR')
          : (res.realPrice
              ? ('，单价 ' + fmt(res.realPrice.unitPrice) + ' ' + (res.realPrice.currency || '人民币'))
              : '，未定价前暂不出售');
        toast('「' + mat + '」每回合 ' + pctTxt + ' 向现实分销已生效' + pMsg, 'ok');
      } else {
        toast('「' + mat + '」每回合 ' + pctTxt + ' 经「' + f + '」分销已生效', 'ok');
      }
    });
  };

  /* 包装 renderGroup：区分「谈判中·未出货 / 世界书锁定 CR」徽标 + 一键启停按钮 + 日志明细 */
  if (typeof renderGroup === 'function') {
    var _origRenderGroup = renderGroup;
    window.renderGroup = renderGroup = function () {
      _origRenderGroup();
      var g = groupSafe();
      var rate = Number(g.realRate) > 0 ? Number(g.realRate) : 1;
      var priceMap = g.realPrice || {};
      var wbMap = g.wbPriceMap || {};
      var storeMap = {};
      (g.store || []).forEach(function (s) { if (s && s.name) storeMap[s.name] = s; });
      var lineSaleMap = {};
      (g.buildings || []).forEach(function (b) {
        (b.lineSale || []).forEach(function (ls) { if (ls && ls.mat) lineSaleMap[ls.mat] = ls; });
      });

      function styleSaleChip(ch, mat, saleInfo) {
        if (!ch || !saleInfo) return;
        var isReal = !!saleInfo.real || saleInfo.firm === REAL_ID;
        var isActive = saleInfo.active !== false;
        var wbp = Number(saleInfo.wbPrice || wbMap[mat] || 0) || 0;
        var rp = mat ? priceMap[mat] : null;
        var mp = mat ? (Number(groupMatPriceSafe(mat)) || 0) : 0;
        var dstName = isReal ? '现实分销' : (saleInfo.firmLabel || saleInfo.firm || '');
        var pctStr = Math.round((Number(saleInfo.ratio) || 0) * 100) + '%';

        var fRat = (saleInfo.fillRatio > 0 && saleInfo.fillRatio < 1) ? saleInfo.fillRatio : 1;
        var cQty = (saleInfo.capQty > 0) ? saleInfo.capQty : 0;
        var capTag = '';
        if (fRat < 1) capTag += '·吃单' + Math.round(fRat * 100) + '%';
        if (cQty > 0) capTag += '·限' + fmtQty(cQty) + '/日';

        ch.classList.remove('acc', 'red', 'vio', 'sec', 'warn');
        if (!isActive) {
          ch.textContent = '≤' + pctStr + '→' + dstName + '（谈判中/待交货）';
          ch.classList.add('sec');
          ch.title = '供货阈值 ' + pctStr + '（谈判中/待交货）：过回合仓库照常堆积、不打钱；剧情实际交货/收款后自动启用，或点右侧「启用出货」手动开启';
          return;
        }
        if (isReal) {
          var suffix = wbp > 0
            ? ('→现实分销（锁定 ' + fmt(wbp) + ' CR' + capTag + '）')
            : (rp
                ? ('→现实分销（' + fmt(rp.unitPrice) + (rp.currency || '') + capTag + '）')
                : (mp > 0 ? ('→现实分销（' + fmt(mp) + ' CR' + capTag + '）') : '→现实分销（未定价·禁售）'));
          ch.textContent = '≤' + pctStr + suffix;
          ch.classList.add(wbp > 0 || rp || mp > 0 ? 'vio' : 'red');
          ch.title = wbp > 0
            ? ('向现实分销（已生效）· 世界书锁定 ' + fmt(wbp) + ' CR' + (rp ? (' · 剧情价 ' + fmt(rp.unitPrice) + ' ' + (rp.currency || '')) : ''))
            : (rp
                ? ('向现实分销（已生效）· 剧情价 ' + fmt(rp.unitPrice) + ' ' + (rp.currency || '现实货币') + ' · 固定汇率 1:' + rate + ' CR')
                : (mp > 0 ? ('向现实分销（已生效）· 单价 ' + fmt(mp) + ' CR') : '向现实分销（已生效）· 未定价禁售'));
        } else {
          var fInner = (wbp > 0 ? ('锁定 ' + fmt(wbp) + ' CR') : '') + (wbp > 0 && capTag ? '' : '') + capTag.replace(/^·/, wbp > 0 ? '·' : '');
          ch.textContent = '≤' + pctStr + '→' + dstName + (fInner ? ('（' + fInner + '）') : '');
          ch.classList.add(saleInfo.ok === false ? 'red' : 'acc');
          ch.title = '经「' + dstName + '」分销（已生效）' + (wbp > 0 ? (' · 世界书锁定 ' + fmt(wbp) + ' CR') : '');
        }
      }

      // 1) 仓库卡片：美化徽标 + 注入一键「启用出货 / 暂停出货」按钮
      var sbox = $('grpstore');
      if (sbox) {
        sbox.querySelectorAll('.card').forEach(function (card) {
          var nmEl = card.querySelector('.c-name');
          var nm = nmEl ? nmEl.textContent : '';
          var s = nm ? storeMap[nm] : null;
          if (!s || !s.sale) return;
          card.querySelectorAll('.chip').forEach(function (ch) {
            if (ch.textContent && ch.textContent.indexOf('%→') >= 0) {
              styleSaleChip(ch, nm, s.sale);
            }
          });
          var acts = card.querySelector('.grp-wh-acts');
          var saleBtn = acts ? acts.querySelector('[data-gsale]') : null;
          if (acts && saleBtn && !acts.querySelector('[data-gsale-toggle]')) {
            var isAct = s.sale.active !== false;
            var tBtn = document.createElement('button');
            tBtn.className = isAct ? 'btn' : 'btn pri';
            tBtn.setAttribute('data-gsale-toggle', nm);
            tBtn.textContent = isAct ? '暂停出货' : '启用出货';
            tBtn.title = isAct ? '切回「谈判中/暂停」，过回合不再扣库存打钱' : '立刻启用分销出货，下回合起自动结算入账';
            tBtn.addEventListener('click', function () {
              var nextAct = !isAct;
              var res = null;
              try {
                res = ZB.group.setSale(nm, s.sale.firm, {
                  ratio: Math.round((Number(s.sale.ratio) || 1) * 100),
                  active: nextAct,
                });
              } catch (e) { swallow('user', '切换分销生效状态', e); }
              if (res && res.ok) {
                renderGroup();
                toast('「' + nm + '」分销已切换为：' + (nextAct ? '已生效（自动出货）' : '谈判中/已暂停（暂不出货）'), 'ok');
              }
            });
            saleBtn.insertAdjacentElement('afterend', tBtn);
          }
        });
        sbox.querySelectorAll('[data-gsale]').forEach(function (btn) {
          btn.title = '设置每回合新产部分的分销比例、渠道与签约生效状态';
        });
      }

      // 2) 建筑卡片：美化产线分销徽标
      var bbox = $('grpbuildings');
      if (bbox) {
        bbox.querySelectorAll('.chip').forEach(function (ch) {
          var txt = ch.textContent || '';
          if (txt.indexOf('%→') < 0) return;
          var matchedMat = '';
          Object.keys(lineSaleMap).forEach(function (m) {
            if (!matchedMat && txt.indexOf(m) >= 0) matchedMat = m;
          });
          if (matchedMat) {
            var ls = lineSaleMap[matchedMat];
            styleSaleChip(ch, matchedMat, ls);
            ch.textContent = matchedMat + ' ' + ch.textContent;
          } else if (txt.indexOf('→' + REAL_ID) >= 0) {
            ch.textContent = txt.replace('→' + REAL_ID, '→现实分销');
            ch.classList.remove('acc');
            ch.classList.add('vio');
          }
        });
      }

      // 3) 在生产日志中补充现实分销明细徽标
      var lbox = $('grplog');
      if (lbox) {
        var logs = (g.log || []).slice(0, 12);
        var cards = lbox.querySelectorAll('.card');
        logs.forEach(function (e, idx) {
          if (!e || !cards[idx]) return;
          var row = cards[idx].querySelector('.row');
          if (!row) return;
          var soldRows = Array.isArray(e.sold) ? e.sold.filter(function (sr) { return sr && sr.real; }) : [];
          soldRows.forEach(function (sr) {
            var sp = document.createElement('span');
            sp.className = 'chip vio';
            var rCur = sr.realCurrency || '现实货币';
            var upTip = sr.unitPriceReal ? ('单价 ' + fmt(sr.unitPriceReal) + ' ' + rCur + '/' + (sr.unit || '单位') + ' · ') : '';
            sp.title = upTip + (sr.realNote || ('向现实分销，汇率 1:' + (sr.realRate || 1) + ' CR'));
            var rTxt = (sr.realGain != null && rCur !== 'CR') ? (fmt(sr.realGain) + ' ' + rCur + ' → ') : '';
            var lockTxt = sr.wbLocked ? '锁定 ' : '';
            var tagHead = sr.lumpSum ? '履约交货 ' : '现实分销 ';
            sp.textContent = tagHead + sr.mat + ' ' + fmtQty(sr.n) + (sr.unit || '') + '：' + rTxt + lockTxt + '+' + fmt(sr.gain) + ' CR';
            row.appendChild(sp);
          });
        });
      }
    };
  }
})();
