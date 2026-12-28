/* ========================================================
   9b. 本轮提及自动带图 · 面板控制（模型同步页）
   ======================================================== */
(function () {
  function visApi() {
    try { return (typeof ZB !== 'undefined' && ZB && ZB.vision) ? ZB.vision : null; } catch (e) { return null; }
  }

  function renderVisionCard() {
    var api = visApi();
    var card = $('vision-card');
    if (!card) return;
    if (!api || typeof api.state !== 'function') {
      var stEl = $('vis-state');
      if (stEl) stEl.textContent = '引擎未就绪';
      return;
    }

    var st = api.state();
    var cfg = st.cfg || {};
    var elOn = $('vis-on');
    var elBar = $('vis-bar');
    var elNotify = $('vis-notify');
    var elMax = $('vis-max');
    var elSide = $('vis-side');
    var elState = $('vis-state');

    if (elOn) elOn.checked = !!cfg.enabled;
    if (elBar) elBar.checked = cfg.showBar !== false;
    if (elNotify) elNotify.checked = cfg.notify !== false;
    if (elMax) elMax.value = String(cfg.maxImages || 3);
    if (elSide) elSide.value = String(cfg.maxSide || 768);
    if (elState) {
      if (!cfg.enabled) elState.textContent = '已关闭';
      else if (st.items && st.items.length) elState.textContent = '待发 ' + st.selectedCount + '/' + st.items.length + ' 张';
      else if (st.lastSent && st.lastSent.length) elState.textContent = '上轮已带 ' + st.lastSent.length + ' 张';
      else elState.textContent = '已启用 · 最多 ' + (cfg.maxImages || 3) + ' 张';
    }

    var listBox = $('vis-list');
    if (listBox) {
      var rows = [];
      if (st.items && st.items.length) {
        for (var i = 0; i < st.items.length; i += 1) {
          var it = st.items[i];
          var nm = it.skin ? (it.name + '（' + it.skin + '）') : it.name;
          var btnCls = it.selected && !it.blocked ? 'btn mini pri' : 'btn mini';
          var btnTx = it.blocked ? '已屏蔽' : (it.selected ? '✓ 本轮发送' : '× 本轮不发');
          rows.push(
            '<div class="row" style="align-items:center;gap:8px;padding:6px 8px;border:1px solid var(--bd,rgba(128,128,128,.2));border-radius:8px;margin-bottom:6px">'
            + '<img src="' + esc(it.url) + '" alt="" style="width:42px;height:42px;object-fit:cover;border-radius:6px;flex:0 0 auto;background:#111">'
            + '<div style="min-width:0;flex:1"><div style="font-weight:600;font-size:13px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' + esc(nm) + '</div>'
            + '<div class="dim" style="font-size:11px">' + (it.blocked ? '在永久屏蔽名单中' : (it.selected ? '将在下一轮发给大模型' : '已手动跳过本轮')) + '</div></div>'
            + (it.blocked
              ? '<button type="button" class="btn mini" data-vis-act="unblock" data-name="' + esc(it.name) + '">恢复</button>'
              : '<button type="button" class="' + btnCls + '" data-vis-act="toggle" data-url="' + esc(it.url) + '">' + btnTx + '</button>'
                + '<button type="button" class="btn mini dang" data-vis-act="block" data-name="' + esc(it.name) + '" title="以后不再自动附带此图">永不带</button>')
            + '</div>'
          );
        }
      } else if (st.lastSent && st.lastSent.length) {
        rows.push('<div class="dim" style="font-size:12px;margin-bottom:6px">输入框为空，以下为上一轮实际附带的参考图：</div>');
        for (var j = 0; j < st.lastSent.length; j += 1) {
          var ls = st.lastSent[j];
          var lnm = ls.skin ? (ls.name + '（' + ls.skin + '）') : ls.name;
          rows.push(
            '<div class="row" style="align-items:center;gap:8px;padding:5px 8px;border:1px solid var(--bd,rgba(128,128,128,.16));border-radius:8px;margin-bottom:5px">'
            + '<img src="' + esc(ls.url) + '" alt="" style="width:36px;height:36px;object-fit:cover;border-radius:5px;flex:0 0 auto;background:#111">'
            + '<div style="min-width:0;flex:1;font-size:12.5px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' + esc(lnm) + '</div>'
            + '<button type="button" class="btn mini dang" data-vis-act="block" data-name="' + esc(ls.name) + '">永不带</button>'
            + '</div>'
          );
        }
      } else {
        rows.push('<div class="dim" style="font-size:12px">当前输入框未提及带图单位。在酒馆输入框键入单位或车辆名，上方控制条与此处都会实时列出可逐张开关的参考图。</div>');
      }
      listBox.innerHTML = rows.join('');
    }

    var blkWrap = $('vis-blocked-wrap');
    var blkBox = $('vis-blocked');
    if (blkWrap && blkBox) {
      var blks = st.blocked || [];
      if (!blks.length) {
        blkWrap.style.display = 'none';
      } else {
        blkWrap.style.display = '';
        blkBox.innerHTML = blks.map(function (name) {
          return '<span class="chip" style="display:inline-flex;align-items:center;gap:4px;margin:2px 4px 2px 0">'
            + esc(name)
            + '<button type="button" data-vis-act="unblock" data-name="' + esc(name) + '" style="border:none;background:transparent;cursor:pointer;color:inherit;padding:0 2px" title="移出屏蔽">×</button>'
            + '</span>';
        }).join('');
      }
    }
  }

  function bindVisionCard() {
    var card = $('vision-card');
    if (!card || card.__zbVisBound) return;
    card.__zbVisBound = true;

    var savePatch = function () {
      var api = visApi();
      if (!api) return;
      api.setCfg({
        enabled: !!($('vis-on') && $('vis-on').checked),
        showBar: !!($('vis-bar') && $('vis-bar').checked),
        notify: !!($('vis-notify') && $('vis-notify').checked),
        maxImages: Number($('vis-max') ? $('vis-max').value : 3) || 3,
        maxSide: Number($('vis-side') ? $('vis-side').value : 768) || 768,
      });
      renderVisionCard();
    };

    ['vis-on', 'vis-bar', 'vis-notify', 'vis-max', 'vis-side'].forEach(function (id) {
      var el = $(id);
      if (el) el.addEventListener('change', savePatch);
    });

    card.addEventListener('click', function (ev) {
      var btn = ev.target && ev.target.closest ? ev.target.closest('[data-vis-act]') : null;
      if (!btn) return;
      var api = visApi();
      if (!api) return;
      var act = btn.getAttribute('data-vis-act');
      if (act === 'refresh') api.refresh();
      else if (act === 'all-on') api.setAll(true);
      else if (act === 'all-off') api.setAll(false);
      else if (act === 'toggle') api.toggle(btn.getAttribute('data-url') || '');
      else if (act === 'block') api.block(btn.getAttribute('data-name') || '');
      else if (act === 'unblock') api.unblock(btn.getAttribute('data-name') || '');
      else if (act === 'clear-blocked') api.clearBlocked();
      renderVisionCard();
    });
  }

  // 挂接模型同步页刷新（aiFill）与初始化
  if (typeof aiFill === 'function') {
    var _origAiFill = aiFill;
    aiFill = function () {
      var r = _origAiFill.apply(this, arguments);
      try {
        bindVisionCard();
        var api = visApi();
        if (api && typeof api.refresh === 'function') api.refresh();
        renderVisionCard();
      } catch (e) {}
      return r;
    };
  }

  setTimeout(function () {
    try { bindVisionCard(); renderVisionCard(); } catch (e) {}
  }, 300);
})();
