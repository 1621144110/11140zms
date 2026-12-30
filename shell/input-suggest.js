/* ---------- 输入框快捷选单（「单位」选编制单位 / 「提取」选仓库货物并默认带库存单位） ----------
 * 放在 shell/vision-inject.js 之后加载：
 *   1. 在酒馆主页面 #send_textarea 光标紧邻前输入「单位」或「提取」（可接空格和筛选词，如「单位 远」）时，
 *      于输入框上方弹出悬浮选单，点击即可填入；日常句中出现不会误弹。
 *   2. 「单位」：列出当前编制内（qty > 0）的单位，点击后替换「单位」为真实单位名。
 *   3. 「提取」：列出当前集团仓库（n > 0）的货物，点击后保留「提取」并填入「提取 物资名 1单位」，
 *      自动选中数字「1」方便直接改数量，且可直接触发 group-days-take 口令即时扣库。
 *   4. 支持中文输入法（IME）防闪烁、方向键+回车/Tab 选填、Esc/点击外部即时收起，
 *      未按方向键选中时不劫持回车发送；完整接入热切换卸载（inputSuggestDispose）。
 */

const INPUT_SUGGEST_ID = 'zb-input-suggest';
const INPUT_SUGGEST_STYLE_ID = 'zb-input-suggest-style';
const INPUT_SUGGEST_MAX_ITEMS = 40;

const _INPUT_SUGGEST_CSS = [
  '#' + INPUT_SUGGEST_ID + '{position:relative;z-index:10050;margin:0 0 4px 0;border-radius:10px;',
  'background:rgba(18,21,28,.94);border:1px solid rgba(255,255,255,.16);color:#e6eaf2;',
  'box-shadow:0 8px 24px rgba(0,0,0,.38);backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px);',
  'font-size:12px;line-height:1.3;overflow:hidden;box-sizing:border-box;max-width:100%;}',
  '#' + INPUT_SUGGEST_ID + '.zb-sug-hidden{display:none!important;}',
  '#' + INPUT_SUGGEST_ID + ' .zbs-hd{display:flex;align-items:center;gap:6px;padding:5px 9px;',
  'border-bottom:1px solid rgba(255,255,255,.09);font-size:11px;color:#9aa6ba;user-select:none;}',
  '#' + INPUT_SUGGEST_ID + ' .zbs-hd b{color:#aef5dc;font-weight:600;}',
  '#' + INPUT_SUGGEST_ID + ' .zbs-sp{flex:1 1 auto;}',
  '#' + INPUT_SUGGEST_ID + ' .zbs-close{border:none;background:transparent;color:#9aa6ba;cursor:pointer;',
  'font-size:13px;line-height:1;padding:0 3px;border-radius:4px;}',
  '#' + INPUT_SUGGEST_ID + ' .zbs-close:hover{color:#fff;background:rgba(255,255,255,.1);}',
  '#' + INPUT_SUGGEST_ID + ' .zbs-list{max-height:220px;overflow-y:auto;padding:4px;display:flex;flex-wrap:wrap;gap:4px;scrollbar-width:thin;}',
  '#' + INPUT_SUGGEST_ID + ' .zbs-item{display:inline-flex;align-items:center;gap:6px;padding:4px 8px;',
  'border-radius:7px;border:1px solid rgba(255,255,255,.11);background:rgba(255,255,255,.04);color:#e6eaf2;',
  'cursor:pointer;text-align:left;max-width:260px;min-width:110px;flex:0 1 auto;transition:all .12s;}',
  '#' + INPUT_SUGGEST_ID + ' .zbs-item:hover,#' + INPUT_SUGGEST_ID + ' .zbs-item.active{',
  'border-color:rgba(66,211,164,.65);background:rgba(45,179,138,.22);color:#fff;}',
  '#' + INPUT_SUGGEST_ID + ' .zbs-thumb{width:24px;height:24px;border-radius:4px;object-fit:cover;background:#111;flex:0 0 auto;}',
  '#' + INPUT_SUGGEST_ID + ' .zbs-tx{min-width:0;flex:1 1 auto;display:flex;flex-direction:column;gap:1px;}',
  '#' + INPUT_SUGGEST_ID + ' .zbs-nm{font-size:12px;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}',
  '#' + INPUT_SUGGEST_ID + ' .zbs-sub{font-size:10.5px;color:#9aa6ba;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}',
  '#' + INPUT_SUGGEST_ID + ' .zbs-item.active .zbs-sub,#' + INPUT_SUGGEST_ID + ' .zbs-item:hover .zbs-sub{color:#c9f7e6;}',
  '#' + INPUT_SUGGEST_ID + ' .zbs-empty{padding:8px 10px;color:#8f9bb0;font-size:11.5px;width:100%;}',
].join('');

function _suggestHostDoc() {
  if (typeof _visionHostDoc === 'function') return _visionHostDoc();
  try {
    const W = typeof stWin === 'function' ? stWin() : null;
    if (W && W.document) return W.document;
  } catch (e) {}
  try {
    if (typeof window !== 'undefined' && window.parent && window.parent !== window && window.parent.document) {
      return window.parent.document;
    }
  } catch (e) {}
  return typeof document !== 'undefined' ? document : null;
}

function _suggestEsc(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function _suggestFmtQty(n) {
  const v = Number(n);
  if (!isFinite(v)) return '0';
  if (Math.abs(v - Math.round(v)) < 1e-6) return String(Math.round(v));
  return String(Math.round(v * 100) / 100);
}

/**
 * 检测光标紧邻前面是否为「单位」或「提取」触发词（可接空格/冒号与简短筛选词）。
 * 返回 { mode: 'unit'|'take', keyword, query, start, end } 或 null。
 */
function inputSuggestDetect(text, caretPos) {
  const raw = String(text == null ? '' : text);
  const pos = (typeof caretPos === 'number' && isFinite(caretPos))
    ? Math.max(0, Math.min(raw.length, caretPos))
    : raw.length;
  const before = raw.slice(0, pos);
  const m = /(单位|提取)(?:[ \t:：]([^\n\r\s]{0,16}))?$/.exec(before);
  if (!m) return null;
  const kw = m[1];
  const query = m[2] ? clean(m[2]) : '';
  return {
    mode: kw === '单位' ? 'unit' : 'take',
    keyword: kw,
    query: query,
    start: pos - m[0].length,
    end: pos,
  };
}

/** 读取编制内单位候选列表（qty > 0） */
function inputSuggestRosterItems(query) {
  let roster = {};
  try {
    if (typeof readLedger === 'function') {
      const L = readLedger();
      roster = (L && L.roster) || {};
    }
  } catch (e) { roster = {}; }

  const unitMap = Object.create(null);
  try {
    const idx = typeof Engine !== 'undefined' && Engine && typeof Engine.index === 'function' ? Engine.index() : null;
    const units = (idx && Array.isArray(idx.units)) ? idx.units : [];
    for (let i = 0; i < units.length; i += 1) {
      const u = units[i];
      if (u && u.name) unitMap[u.name] = u;
    }
  } catch (e) {}

  const kw = clean(query || '').toLowerCase();
  const list = [];
  const names = Object.keys(roster);
  for (let i = 0; i < names.length; i += 1) {
    const name = names[i];
    const qty = Number(roster[name]);
    if (!name || !isFinite(qty) || qty <= 0) continue;

    let u = unitMap[name] || null;
    if (!u && typeof refitBaseName === 'function') {
      const base = refitBaseName(name);
      if (base && unitMap[base]) u = unitMap[base];
    }

    if (kw) {
      const hay = [
        name,
        u && u.family ? u.family : '',
        u && u.work ? u.work : '',
        u && u.type ? u.type : '',
        u && Array.isArray(u.keys) ? u.keys.join(' ') : '',
      ].join(' ').toLowerCase();
      if (hay.indexOf(kw) < 0) continue;
    }

    let url = '';
    if (u) {
      if (typeof visionPickUnitImage === 'function') {
        const picked = visionPickUnitImage(u, '');
        if (picked && picked.url) url = picked.url;
      } else if (Array.isArray(u.imgs) && u.imgs[0]) {
        url = u.imgs[0];
      }
    }

    list.push({
      kind: 'unit',
      name: name,
      qty: qty,
      url: url,
      sub: '编制 ×' + _suggestFmtQty(qty),
      _prefix: kw ? (name.toLowerCase().indexOf(kw) === 0 ? 1 : 0) : 0,
    });
  }

  list.sort(function (a, b) {
    if (a._prefix !== b._prefix) return b._prefix - a._prefix;
    return a.name.localeCompare(b.name, 'zh-CN');
  });
  return list.slice(0, INPUT_SUGGEST_MAX_ITEMS);
}

/** 读取仓库内货物候选列表（n > 0，保留单位字段） */
function inputSuggestStoreItems(query) {
  let store = {};
  try {
    if (typeof readGroup === 'function') {
      const g = readGroup();
      store = (g && g.store) || {};
    }
  } catch (e) { store = {}; }

  const kw = clean(query || '').toLowerCase();
  const list = [];
  const keys = Object.keys(store);
  for (let i = 0; i < keys.length; i += 1) {
    const mat = keys[i];
    const rec = store[mat];
    const qty = rec ? Number(rec.n) : 0;
    if (!mat || !isFinite(qty) || qty <= 0) continue;
    const unit = clean(rec.u || '');

    if (kw) {
      const hay = (mat + ' ' + unit).toLowerCase();
      if (hay.indexOf(kw) < 0) continue;
    }

    list.push({
      kind: 'take',
      name: mat,
      qty: qty,
      unit: unit,
      url: '',
      sub: '库存 ' + _suggestFmtQty(qty) + (unit ? (' ' + unit) : ''),
      _prefix: kw ? (mat.toLowerCase().indexOf(kw) === 0 ? 1 : 0) : 0,
    });
  }

  list.sort(function (a, b) {
    if (a._prefix !== b._prefix) return b._prefix - a._prefix;
    return a.name.localeCompare(b.name, 'zh-CN');
  });
  return list.slice(0, INPUT_SUGGEST_MAX_ITEMS);
}

/**
 * 计算点击候选项后的新文本与光标选区：
 * - unit：替换触发词「单位」为单位名
 * - take：保留「提取」，填入「提取 物资名 1单位」，并选中数字「1」方便直接改数量
 */
function inputSuggestBuildInsert(text, trigger, item) {
  const raw = String(text == null ? '' : text);
  const before = raw.slice(0, trigger.start);
  const after = raw.slice(trigger.end);
  if (item.kind === 'take') {
    const u = clean(item.unit || '');
    const prefix = '提取 ' + item.name + ' ';
    const numStr = '1';
    const inserted = prefix + numStr + u;
    const selStart = before.length + prefix.length;
    const selEnd = selStart + numStr.length;
    return {
      value: before + inserted + after,
      selectionStart: selStart,
      selectionEnd: selEnd,
    };
  }
  const inserted = item.name;
  const caret = before.length + inserted.length;
  return {
    value: before + inserted + after,
    selectionStart: caret,
    selectionEnd: caret,
  };
}

let _inputSuggestMountFn = null;
let _inputSuggestDisposeFn = null;
function inputSuggestMount() {
  try { if (typeof _inputSuggestMountFn === 'function') _inputSuggestMountFn(); } catch (e) {}
}
function inputSuggestDispose() {
  try { if (typeof _inputSuggestDisposeFn === 'function') _inputSuggestDisposeFn(); } catch (e) {}
}

(function () {
  let _disposed = false;
  let _composing = false;
  let _boundTa = null;
  let _boundDoc = null;
  let _initTimers = [];
  let _evRemovers = [];
  let _taHandlers = null;
  let _docClickHandler = null;

  let _open = false;
  let _trigger = null;
  let _items = [];
  let _activeIdx = -1;
  let _dismissedKey = '';

  function ensurePopup() {
    const doc = _suggestHostDoc();
    if (!doc || !doc.body) return null;
    if (!doc.getElementById(INPUT_SUGGEST_STYLE_ID)) {
      const st = doc.createElement('style');
      st.id = INPUT_SUGGEST_STYLE_ID;
      st.textContent = _INPUT_SUGGEST_CSS;
      (doc.head || doc.documentElement).appendChild(st);
    }
    let box = doc.getElementById(INPUT_SUGGEST_ID);
    if (box) return box;

    const sendForm = doc.getElementById('send_form');
    const formSheld = doc.getElementById('form_sheld');
    const host = formSheld || (sendForm && sendForm.parentNode);
    if (!host) return null;

    box = doc.createElement('div');
    box.id = INPUT_SUGGEST_ID;
    box.className = 'zb-sug-hidden';
    box.setAttribute('role', 'listbox');
    box.setAttribute('aria-label', '输入框快捷选单');

    const visBar = doc.getElementById(typeof VISION_BAR_ID !== 'undefined' ? VISION_BAR_ID : 'zb-vision-bar');
    if (visBar && visBar.parentNode === host) {
      host.insertBefore(box, visBar);
    } else if (sendForm && sendForm.parentNode === host) {
      host.insertBefore(box, sendForm);
    } else {
      host.insertBefore(box, host.firstChild);
    }

    // mousedown 阻止输入框失焦，保住光标位置
    box.addEventListener('mousedown', function (ev) {
      ev.preventDefault();
    });
    box.addEventListener('click', function (ev) {
      const closeBtn = ev.target && ev.target.closest ? ev.target.closest('[data-zbs-close]') : null;
      if (closeBtn) {
        ev.preventDefault();
        if (_trigger) _dismissedKey = _trigger.mode + ':' + _trigger.start;
        hidePopup();
        return;
      }
      const btn = ev.target && ev.target.closest ? ev.target.closest('[data-zbs-idx]') : null;
      if (!btn) return;
      ev.preventDefault();
      const idx = Number(btn.getAttribute('data-zbs-idx'));
      if (isFinite(idx) && idx >= 0 && idx < _items.length) {
        applySelection(idx);
      }
    });
    return box;
  }

  function hidePopup() {
    _open = false;
    _trigger = null;
    _items = [];
    _activeIdx = -1;
    try {
      const doc = _suggestHostDoc();
      const box = doc ? doc.getElementById(INPUT_SUGGEST_ID) : null;
      if (box) box.classList.add('zb-sug-hidden');
    } catch (e) {}
  }

  function renderPopup() {
    const box = ensurePopup();
    if (!box || !_trigger) {
      hidePopup();
      return;
    }
    const isUnit = _trigger.mode === 'unit';
    const title = isUnit ? '编制内单位' : '仓库货物';
    const hint = isUnit
      ? '点击替换「单位」· ↑↓回车或 Tab 选填 · Esc 关闭'
      : '点击填入（默认带库存单位）· ↑↓回车或 Tab 选填 · Esc 关闭';

    const html = [];
    html.push(
      '<div class="zbs-hd"><b>' + title + '</b>'
      + '<span>' + hint + '</span>'
      + '<span class="zbs-sp"></span>'
      + '<button type="button" class="zbs-close" data-zbs-close="1" title="关闭选单">×</button></div>'
    );
    html.push('<div class="zbs-list">');
    if (!_items.length) {
      html.push(
        '<div class="zbs-empty">'
        + (_trigger.query
          ? ('未找到匹配「' + _suggestEsc(_trigger.query) + '」的' + title)
          : (isUnit ? '当前编制暂无可用单位' : '当前仓库暂无可用货物'))
        + '</div>'
      );
    } else {
      for (let i = 0; i < _items.length; i += 1) {
        const it = _items[i];
        const cls = i === _activeIdx ? 'zbs-item active' : 'zbs-item';
        html.push(
          '<button type="button" class="' + cls + '" role="option" aria-selected="' + (i === _activeIdx ? 'true' : 'false') + '" data-zbs-idx="' + i + '">'
          + (it.url ? ('<img class="zbs-thumb" src="' + _suggestEsc(it.url) + '" alt="" loading="lazy">') : '')
          + '<span class="zbs-tx">'
          + '<span class="zbs-nm">' + _suggestEsc(it.name) + '</span>'
          + '<span class="zbs-sub">' + _suggestEsc(it.sub) + '</span>'
          + '</span></button>'
        );
      }
    }
    html.push('</div>');
    box.innerHTML = html.join('');
    box.classList.remove('zb-sug-hidden');
    _open = true;

    if (_activeIdx >= 0) {
      try {
        const actEl = box.querySelector('[data-zbs-idx="' + _activeIdx + '"]');
        if (actEl && typeof actEl.scrollIntoView === 'function') {
          actEl.scrollIntoView({ block: 'nearest' });
        }
      } catch (e) {}
    }
  }

  function applySelection(idx) {
    if (!_boundTa || !_trigger || !_items[idx]) return;
    const item = _items[idx];
    const res = inputSuggestBuildInsert(_boundTa.value, _trigger, item);
    _boundTa.value = res.value;
    _dismissedKey = '';
    hidePopup();
    try {
      _boundTa.focus();
      if (typeof _boundTa.setSelectionRange === 'function') {
        _boundTa.setSelectionRange(res.selectionStart, res.selectionEnd);
      }
    } catch (e) {}
    try {
      const win = _boundTa.ownerDocument && _boundTa.ownerDocument.defaultView;
      const EvCtor = (win && win.Event) || Event;
      _boundTa.dispatchEvent(new EvCtor('input', { bubbles: true }));
    } catch (e) {}
  }

  function evaluateTextarea() {
    if (_disposed || _composing || !_boundTa) return;
    const val = String(_boundTa.value || '');
    const caret = typeof _boundTa.selectionStart === 'number' ? _boundTa.selectionStart : val.length;
    const trig = inputSuggestDetect(val, caret);
    if (!trig) {
      _dismissedKey = '';
      if (_open) hidePopup();
      return;
    }
    const key = trig.mode + ':' + trig.start;
    if (_dismissedKey && _dismissedKey === key) return;
    _dismissedKey = '';

    const items = trig.mode === 'unit'
      ? inputSuggestRosterItems(trig.query)
      : inputSuggestStoreItems(trig.query);

    // 若用户输入了筛选词且完全无匹配，自动收起避免干扰正常打字
    if (trig.query && !items.length) {
      if (_open) hidePopup();
      return;
    }

    _trigger = trig;
    _items = items;
    _activeIdx = -1;
    renderPopup();
  }

  function unbindTextarea() {
    if (_boundTa && _taHandlers) {
      try { _boundTa.removeEventListener('input', _taHandlers.onInput); } catch (e) {}
      try { _boundTa.removeEventListener('keyup', _taHandlers.onKeyUp); } catch (e) {}
      try { _boundTa.removeEventListener('keydown', _taHandlers.onKeyDown); } catch (e) {}
      try { _boundTa.removeEventListener('click', _taHandlers.onClick); } catch (e) {}
      try { _boundTa.removeEventListener('compositionstart', _taHandlers.onCompStart); } catch (e) {}
      try { _boundTa.removeEventListener('compositionend', _taHandlers.onCompEnd); } catch (e) {}
      try { delete _boundTa.__zbSuggestBound; } catch (e) { try { _boundTa.__zbSuggestBound = false; } catch (e2) {} }
    }
    if (_boundDoc && _docClickHandler) {
      try { _boundDoc.removeEventListener('mousedown', _docClickHandler); } catch (e) {}
    }
    _boundTa = null;
    _boundDoc = null;
    _taHandlers = null;
    _docClickHandler = null;
  }

  function bindTextarea() {
    if (_disposed) return;
    try {
      const doc = _suggestHostDoc();
      if (!doc) return;
      const ta = doc.getElementById('send_textarea');
      if (!ta) return;
      if (_boundTa === ta && ta.__zbSuggestBound) return;
      if (_boundTa && _boundTa !== ta) unbindTextarea();

      ta.__zbSuggestBound = true;
      const handlers = {
        onCompStart: function () { _composing = true; },
        onCompEnd: function () {
          _composing = false;
          evaluateTextarea();
        },
        onInput: function () {
          if (_composing) return;
          evaluateTextarea();
        },
        onClick: function () {
          if (_composing) return;
          evaluateTextarea();
        },
        onKeyUp: function (ev) {
          if (_composing) return;
          const k = ev && ev.key;
          if (k === 'ArrowLeft' || k === 'ArrowRight' || k === 'Home' || k === 'End') {
            evaluateTextarea();
          }
        },
        onKeyDown: function (ev) {
          if (!_open || _composing) return;
          const k = ev && ev.key;
          if (k === 'Escape') {
            ev.preventDefault();
            ev.stopPropagation();
            if (_trigger) _dismissedKey = _trigger.mode + ':' + _trigger.start;
            hidePopup();
            return;
          }
          if (!_items.length) return;
          if (k === 'ArrowDown') {
            ev.preventDefault();
            _activeIdx = (_activeIdx + 1) % _items.length;
            renderPopup();
            return;
          }
          if (k === 'ArrowUp') {
            ev.preventDefault();
            _activeIdx = _activeIdx <= 0 ? (_items.length - 1) : (_activeIdx - 1);
            renderPopup();
            return;
          }
          if (k === 'Tab') {
            ev.preventDefault();
            applySelection(_activeIdx >= 0 ? _activeIdx : 0);
            return;
          }
          if (k === 'Enter' && _activeIdx >= 0 && !ev.shiftKey) {
            ev.preventDefault();
            ev.stopPropagation();
            applySelection(_activeIdx);
          }
        },
      };

      const onDocMouseDown = function (ev) {
        if (!_open) return;
        const t = ev && ev.target;
        const box = doc.getElementById(INPUT_SUGGEST_ID);
        if (t === ta || (box && box.contains && box.contains(t))) return;
        hidePopup();
      };

      ta.addEventListener('compositionstart', handlers.onCompStart);
      ta.addEventListener('compositionend', handlers.onCompEnd);
      ta.addEventListener('input', handlers.onInput);
      ta.addEventListener('click', handlers.onClick);
      ta.addEventListener('keyup', handlers.onKeyUp);
      ta.addEventListener('keydown', handlers.onKeyDown);
      doc.addEventListener('mousedown', onDocMouseDown);

      _boundTa = ta;
      _boundDoc = doc;
      _taHandlers = handlers;
      _docClickHandler = onDocMouseDown;
    } catch (e) {}
  }

  _inputSuggestDisposeFn = function () {
    if (_disposed) return;
    _disposed = true;
    for (let i = 0; i < _initTimers.length; i += 1) {
      try { clearTimeout(_initTimers[i]); } catch (e) {}
    }
    _initTimers = [];
    hidePopup();
    unbindTextarea();
    while (_evRemovers.length) {
      const fn = _evRemovers.pop();
      try { fn(); } catch (e) {}
    }
    try {
      const doc = _suggestHostDoc();
      if (doc) {
        const box = doc.getElementById(INPUT_SUGGEST_ID);
        if (box && box.parentNode) box.parentNode.removeChild(box);
        const stEl = doc.getElementById(INPUT_SUGGEST_STYLE_ID);
        if (stEl && stEl.parentNode) stEl.parentNode.removeChild(stEl);
        const ta = doc.getElementById('send_textarea');
        if (ta) { try { delete ta.__zbSuggestBound; } catch (e) { ta.__zbSuggestBound = false; } }
      }
    } catch (e) {}
  };

  _inputSuggestMountFn = function () {
    if (_disposed) return;
    bindTextarea();
    if (typeof setTimeout === 'function') {
      _initTimers.push(setTimeout(bindTextarea, 800));
      _initTimers.push(setTimeout(bindTextarea, 2500));
    }
    try {
      const ctx = typeof stContext === 'function' ? stContext() : null;
      const evTypes = (ctx && ctx.event_types) || (typeof tavern_events !== 'undefined' ? tavern_events : {});
      const EV_CHAT = evTypes.CHAT_CHANGED || 'chat_id_changed';
      const onChatChanged = function () {
        if (_disposed) return;
        _dismissedKey = '';
        hidePopup();
        bindTextarea();
      };
      if (typeof eventOn === 'function') {
        eventOn(EV_CHAT, onChatChanged);
      } else if (ctx && ctx.eventSource && typeof ctx.eventSource.on === 'function') {
        ctx.eventSource.on(EV_CHAT, onChatChanged);
        _evRemovers.push(function () {
          try {
            if (typeof ctx.eventSource.removeListener === 'function') ctx.eventSource.removeListener(EV_CHAT, onChatChanged);
            else if (typeof ctx.eventSource.off === 'function') ctx.eventSource.off(EV_CHAT, onChatChanged);
          } catch (e) {}
        });
      }
    } catch (e) {}
  };
})();
