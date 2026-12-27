/* ---------- 集团面板日产文案统一 & 天数/出库日志徽标 ----------
 * 放在 panel/scripts/04-group.js 之后加载，将集团建筑卡片、改产线弹窗的
 * 「/回合」文案统一为「/日」，并在生产日志中展示剧情经过天数（days）与仓库提取（taken）。
 */

var _origRenderGroupDaily = renderGroup;
renderGroup = function () {
  _origRenderGroupDaily();

  // 1. 建筑卡片里的产能标签：/回合 -> /日（不动上市公司分红卡片）
  var blist = $('grplist');
  if (blist) {
    var chips = blist.querySelectorAll('.chip');
    for (var i = 0; i < chips.length; i++) {
      var tx = chips[i].textContent || '';
      if (tx.indexOf('/回合') >= 0) chips[i].textContent = tx.replace(/\/回合/g, '/日');
      var tt = chips[i].getAttribute('title') || '';
      if (tt.indexOf('每回合') >= 0) chips[i].setAttribute('title', tt.replace(/每回合/g, '每日'));
    }
  }

  // 2. 生产日志：补齐「剧情 X 日」与「出库」徽标
  var lbox = $('grplog');
  if (lbox) {
    var g = groupSafe();
    var logs = (g && g.log) ? g.log.slice(0, 12) : [];
    var cards = lbox.querySelectorAll('.card');
    for (var j = 0; j < cards.length && j < logs.length; j++) {
      var e = logs[j];
      var card = cards[j];
      var top = card.querySelector('.c-top');
      if (top && e && e.days != null) {
        var dchip = document.createElement('span');
        dchip.className = 'chip sec';
        dchip.textContent = '剧情 ' + e.days + ' 日';
        var firstChip = top.querySelector('.chip');
        if (firstChip && firstChip.nextSibling) top.insertBefore(dchip, firstChip.nextSibling);
        else top.appendChild(dchip);
      }
      if (e && Array.isArray(e.taken) && e.taken.length) {
        var row = card.querySelector('.row');
        if (row) {
          var emptyDim = row.querySelector('.dim');
          if (emptyDim && (emptyDim.textContent || '').indexOf('什么都没产出') >= 0) {
            emptyDim.remove();
          }
          e.taken.forEach(function (t) {
            var tc = document.createElement('span');
            tc.className = 'chip red';
            if (t.why) tc.title = t.why;
            tc.textContent = '出库 ' + t.mat + ' -' + fmtQty(t.n) + (t.unit || '');
            row.appendChild(tc);
          });
        }
      }
    }
  }
};

var _origGlRowHtmlDaily = glRowHtml;
glRowHtml = function (r, ix) {
  return String(_origGlRowHtmlDaily(r, ix) || '').replace(/每回合数量/g, '每日数量');
};

var _origGlSheetBodyDaily = glSheetBody;
glSheetBody = function () {
  return String(_origGlSheetBodyDaily() || '').replace(/\/回合/g, '/日');
};
