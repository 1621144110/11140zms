/* ========================================================
   9b. 下轮参考图发送 · 面板控制（模型同步页 · 方案 B）
   ======================================================== */
(function () {
  var _pickerScope = 'roster'; // 'roster' | 'all'
  var _pickerQuery = '';
  var _rendering = false;
  var _unsubVision = null;

  function visApi() {
    try { return (typeof ZB !== 'undefined' && ZB && ZB.vision) ? ZB.vision : null; } catch (e) { return null; }
  }

  function renderPicker(api) {
    var box = $('vis-picker');
    if (!box) return;
    if (!api || typeof api.catalog !== 'function') {
      box.innerHTML = '<div class="dim" style="font-size:12px">图鉴索引加载中…</div>';
      return;
    }
    var onlyRoster = _pickerScope === 'roster';
    var res = api.catalog(_pickerQuery, onlyRoster) || { total: 0, items: [] };
    var items = res.items || [];

    var btnRoster = $('vis-tab-roster');
    var btnAll = $('vis-tab-all');
    if (btnRoster) btnRoster.classList.toggle('pri', onlyRoster);
    if (btnAll) btnAll.classList.toggle('pri', !onlyRoster);

    if (!items.length) {
      box.innerHTML = '<div class="dim" style="font-size:12px">'
        + (onlyRoster && !_pickerQuery
          ? '当前编制中暂无带图单位，可切换到「全部世界书」挑选。'
          : '未找到匹配的带图单位。')
        + '</div>';
      return;
    }

    var cards = [];
    for (var i = 0; i < items.length; i += 1) {
      var it = items[i];
      var label = it.skin ? (it.name + '·' + it.skin) : it.name;
      var border = it.pinned
        ? '1.5px solid var(--warn,#d49b35)'
        : (it.queued ? '1.5px solid var(--acc,#218871)' : '1px solid var(--bd,rgba(128,128,128,.22))');
      var bg = it.pinned
        ? 'rgba(212,155,53,.10)'
        : (it.queued ? 'rgba(33,136,113,.10)' : 'transparent');
      var tag = it.pinned ? '📌 常驻' : (it.queued ? '✓ 待发' : '+ 加入');
      cards.push(
        '<button type="button" data-vis-act="pick" data-url="' + esc(it.url) + '" data-name="' + esc(it.name) + '" data-skin="' + esc(it.skin || '') + '" '
        + 'title="点击加入或移出下轮待发队列：' + esc(label) + '" '
        + 'style="display:flex;align-items:center;gap:6px;padding:4px 7px 4px 4px;border-radius:8px;cursor:pointer;text-align:left;color:inherit;'
        + 'border:' + border + ';background:' + bg + ';max-width:210px;min-width:130px;flex:0 1 auto">'
        + '<img src="' + esc(it.url) + '" alt="" loading="lazy" style="width:32px;height:32px;object-fit:cover;border-radius:5px;flex:0 0 auto;background:#111">'
        + '<span style="min-width:0;flex:1;display:flex;flex-direction:column;gap:1px">'
        + '<span style="font-size:12px;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' + esc(label) + '</span>'
        + '<span class="dim" style="font-size:10.5px">' + tag + '</span>'
        + '</span></button>'
      );
    }
    var moreTip = res.total > items.length
      ? '<div class="dim" style="width:100%;font-size:11px;margin-top:2px">仅展示前 ' + items.length + ' 项（共 ' + res.total + ' 项），可输入关键词精确筛选。</div>'
      : '';
    box.innerHTML = '<div style="display:flex;flex-wrap:wrap;gap:6px">' + cards.join('') + moreTip + '</div>';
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
    var queue = st.queue || [];
    var elOn = $('vis-on');
    var elAuto = $('vis-auto');
    var elBar = $('vis-bar');
    var elNotify = $('vis-notify');
    var elMax = $('vis-max');
    var elSide = $('vis-side');
    var elState = $('vis-state');

    if (elOn) elOn.checked = !!cfg.enabled;
    if (elAuto) elAuto.checked = !!cfg.autoDetect;
    if (elBar) elBar.checked = cfg.showBar !== false;
    if (elNotify) elNotify.checked = cfg.notify !== false;
    if (elMax) elMax.value = String(cfg.maxImages || 3);
    if (elSide) elSide.value = String(cfg.maxSide || 768);
    if (elState) {
      if (!cfg.enabled) {
        elState.textContent = '已关闭';
      } else if (queue.length) {
        elState.textContent = '下轮待发 ' + queue.length + '/' + (cfg.maxImages || 3)
          + (st.pinnedCount ? ('（' + st.pinnedCount + ' 常驻）') : '');
      } else if (cfg.autoDetect && st.items && st.items.length) {
        elState.textContent = '自动命中 ' + st.selectedCount + '/' + st.items.length + ' 张';
      } else if (st.lastSent && st.lastSent.length) {
        elState.textContent = '上轮已带 ' + st.lastSent.length + ' 张';
      } else {
        elState.textContent = '已启用 · 最多 ' + (cfg.maxImages || 3) + ' 张';
      }
    }

    // 1. 下轮待发队列
    var qCountEl = $('vis-q-count');
    if (qCountEl) qCountEl.textContent = queue.length + '/' + (cfg.maxImages || 3);
    var clearBtn = card.querySelector('[data-vis-act="clear-queue"]');
    if (clearBtn) clearBtn.disabled = !queue.length;

    var qBox = $('vis-queue');
    if (qBox) {
      if (!queue.length) {
        var lastHint = (st.lastSent && st.lastSent.length)
          ? ('上一轮已附带：' + st.lastSent.map(function (x) { return x.name; }).join('、') + '。')
          : '';
        qBox.innerHTML = '<div class="dim" style="font-size:12px">' + esc(lastHint) + '下轮待发队列为空，可在下方直接点选单位加入。</div>';
      } else {
        var qRows = [];
        for (var i = 0; i < queue.length; i += 1) {
          var q = queue[i];
          var nm = q.skin ? (q.name + '（' + q.skin + '）') : q.name;
          var pinCls = q.pinned ? 'btn mini pri' : 'btn mini';
          var pinTx = q.pinned ? '📌 已常驻' : '📌 常驻锁定';
          qRows.push(
            '<div class="row" style="align-items:center;gap:8px;padding:6px 8px;border:1px solid var(--bd,rgba(128,128,128,.2));border-radius:8px;margin-bottom:6px">'
            + '<img src="' + esc(q.url) + '" alt="" style="width:40px;height:40px;object-fit:cover;border-radius:6px;flex:0 0 auto;background:#111">'
            + '<div style="min-width:0;flex:1"><div style="font-weight:600;font-size:13px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' + esc(nm) + '</div>'
            + '<div class="dim" style="font-size:11px">' + (q.pinned ? '常驻锁定：每回合自动附带，发完不清空' : '仅下一回合发送，发完后自动清空') + '</div></div>'
            + '<button type="button" class="' + pinCls + '" data-vis-act="pin" data-url="' + esc(q.url) + '">' + pinTx + '</button>'
            + '<button type="button" class="btn mini dang" data-vis-act="remove" data-url="' + esc(q.url) + '">移除</button>'
            + '</div>'
          );
        }
        qBox.innerHTML = qRows.join('');
      }
    }

    // 2. 选图器
    renderPicker(api);

    // 3. 可选自动补充识别区域（方案 B：仅开启 autoDetect 时显示）
    var autoWrap = $('vis-auto-wrap');
    if (autoWrap) autoWrap.style.display = cfg.autoDetect ? '' : 'none';
    if (cfg.autoDetect) {
      var items = st.items || [];
      var hasAutoItems = items.length > 0;
      var btnAllOn = card.querySelector('[data-vis-act="all-on"]');
      var btnAllOff = card.querySelector('[data-vis-act="all-off"]');
      if (btnAllOn) btnAllOn.disabled = !hasAutoItems;
      if (btnAllOff) btnAllOff.disabled = !hasAutoItems;

      var listBox = $('vis-list');
      if (listBox) {
        if (!hasAutoItems) {
          listBox.innerHTML = '<div class="dim" style="font-size:12px">当前酒馆输入框未识别到带图单位。若手动队列未满，键入单位名后会自动补位并在此列出。</div>';
        } else {
          var rows = [];
          for (var j = 0; j < items.length; j += 1) {
            var it = items[j];
            var anm = it.skin ? (it.name + '（' + it.skin + '）') : it.name;
            var btnCls = it.selected && !it.blocked ? 'btn mini pri' : 'btn mini';
            var btnTx = it.blocked ? '已屏蔽' : (it.selected ? '✓ 自动补位' : '× 本轮跳过');
            rows.push(
              '<div class="row" style="align-items:center;gap:8px;padding:6px 8px;border:1px solid var(--bd,rgba(128,128,128,.2));border-radius:8px;margin-bottom:6px">'
              + '<img src="' + esc(it.url) + '" alt="" style="width:36px;height:36px;object-fit:cover;border-radius:6px;flex:0 0 auto;background:#111">'
              + '<div style="min-width:0;flex:1"><div style="font-weight:600;font-size:12.5px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' + esc(anm) + '</div>'
              + '<div class="dim" style="font-size:11px">' + (it.blocked ? '在永久屏蔽名单中' : (it.selected ? '若手动队列未满将自动补发' : '本轮已跳过')) + '</div></div>'
              + (it.blocked
                ? '<button type="button" class="btn mini" data-vis-act="unblock" data-name="' + esc(it.name) + '">恢复</button>'
                : '<button type="button" class="' + btnCls + '" data-vis-act="toggle" data-url="' + esc(it.url) + '">' + btnTx + '</button>'
                  + '<button type="button" class="btn mini dang" data-vis-act="block" data-name="' + esc(it.name) + '" title="以后不再自动补位此图">永不带</button>')
              + '</div>'
            );
          }
          listBox.innerHTML = rows.join('');
        }
      }
    }

    var blkWrap = $('vis-blocked-wrap');
    var blkBox = $('vis-blocked');
    if (blkWrap && blkBox) {
      var blks = st.blocked || [];
      if (!cfg.autoDetect || !blks.length) {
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
        autoDetect: !!($('vis-auto') && $('vis-auto').checked),
        showBar: !!($('vis-bar') && $('vis-bar').checked),
        notify: !!($('vis-notify') && $('vis-notify').checked),
        maxImages: Number($('vis-max') ? $('vis-max').value : 3) || 3,
        maxSide: Number($('vis-side') ? $('vis-side').value : 768) || 768,
      });
      if ($('vis-auto') && $('vis-auto').checked && typeof api.refresh === 'function') {
        api.refresh();
      }
      renderVisionCard();
    };

    ['vis-on', 'vis-auto', 'vis-bar', 'vis-notify', 'vis-max', 'vis-side'].forEach(function (id) {
      var el = $(id);
      if (el) el.addEventListener('change', savePatch);
    });

    var searchEl = $('vis-search');
    if (searchEl) {
      var sTimer = null;
      searchEl.addEventListener('input', function () {
        if (sTimer) clearTimeout(sTimer);
        sTimer = setTimeout(function () {
          _pickerQuery = String(searchEl.value || '');
          var api = visApi();
          if (api) renderPicker(api);
        }, 120);
      });
    }

    card.addEventListener('click', function (ev) {
      var btn = ev.target && ev.target.closest ? ev.target.closest('[data-vis-act]') : null;
      if (!btn || btn.disabled) return;
      var api = visApi();
      if (!api) return;
      var act = btn.getAttribute('data-vis-act');
      if (act === 'tab-roster') {
        _pickerScope = 'roster';
        renderPicker(api);
        return;
      }
      if (act === 'tab-all') {
        _pickerScope = 'all';
        renderPicker(api);
        return;
      }
      if (act === 'pick') {
        api.queueToggle({
          url: btn.getAttribute('data-url') || '',
          name: btn.getAttribute('data-name') || '',
          skin: btn.getAttribute('data-skin') || '',
        });
      } else if (act === 'pin') {
        api.queuePin(btn.getAttribute('data-url') || '');
      } else if (act === 'remove') {
        api.queueRemove(btn.getAttribute('data-url') || '');
      } else if (act === 'clear-queue') {
        api.queueClear(false);
      } else if (act === 'refresh') {
        api.refresh();
      } else if (act === 'all-on') {
        api.setAll(true);
      } else if (act === 'all-off') {
        api.setAll(false);
      } else if (act === 'toggle') {
        api.toggle(btn.getAttribute('data-url') || '');
      } else if (act === 'block') {
        api.block(btn.getAttribute('data-name') || '');
      } else if (act === 'unblock') {
        api.unblock(btn.getAttribute('data-name') || '');
      } else if (act === 'clear-blocked') {
        api.clearBlocked();
      }
      renderVisionCard();
    });

    var api0 = visApi();
    if (api0 && typeof api0.onChange === 'function' && !_unsubVision) {
      _unsubVision = api0.onChange(function () {
        if (_rendering) return;
        _rendering = true;
        try { renderVisionCard(); } catch (e) {}
        _rendering = false;
      });
      if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
        window.addEventListener('unload', function () {
          try { if (_unsubVision) _unsubVision(); } catch (e) {}
          _unsubVision = null;
        });
      }
    }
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
