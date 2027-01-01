/* ---------- 输入框快捷选单与快速设定弹窗 ----------
 * 放在 shell/vision-inject.js 之后加载：
 *   1. 在酒馆主页面 #send_textarea 光标紧邻前输入触发词时，于输入框上方弹出悬浮卡片；日常句中路过不误弹。
 *   2. 点击「发图 开/关」右侧的圆圈感叹号（!）按钮，可随时查看全部触发词并点击直接弹出对应窗口。
 *   3. 「单位」：列出当前编制内（qty > 0）的单位，点击后替换「单位」为真实单位名。
 *   4. 「提取」：列出当前集团仓库（n > 0）的货物，点击后保留「提取」并填入「提取 物资名 1单位」，
 *      自动选中数字「1」方便直接改数量，且可直接触发 group-days-take 口令即时扣库。
 *   5. 「新增生产线」/「新增产线」：弹出快捷表单（选已部署建筑、填产物名、可选日产量与单位），
 *      确认后立即调用 groupAddLine 写入并刷新面板，同时将触发词替换为干净剧情文本（方案 A）。
 *   6. 「设置分销」：弹出快捷表单（选仓库或产线物资、自有上市公司或「向现实世界分销」、分销比例、
 *      现实单价/货币/汇率与生效开关，支持撤下渠道），确认后立即调用 groupSetSale 写入并刷新面板并回填剧情。
 *   7. 支持中文输入法（IME）防闪烁、不主动抢焦点防误触、Esc/点击外部即时收起、完整热切换卸载。
 */

const INPUT_SUGGEST_ID = 'zb-input-suggest';
const INPUT_SUGGEST_STYLE_ID = 'zb-input-suggest-style';
const INPUT_SUGGEST_MAX_ITEMS = 40;

const _INPUT_SUGGEST_CSS = [
  '#' + INPUT_SUGGEST_ID + '{position:relative;z-index:10050;margin:0 0 4px 0;border-radius:10px;',
  'background:rgba(18,21,28,.95);border:1px solid rgba(255,255,255,.16);color:#e6eaf2;',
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
  '#' + INPUT_SUGGEST_ID + ' .zbs-form{padding:8px 10px;display:flex;flex-direction:column;gap:7px;}',
  '#' + INPUT_SUGGEST_ID + ' .zbs-row{display:flex;align-items:center;flex-wrap:wrap;gap:6px;}',
  '#' + INPUT_SUGGEST_ID + ' .zbs-lbl{font-size:11px;color:#9aa6ba;white-space:nowrap;}',
  '#' + INPUT_SUGGEST_ID + ' .zbs-chk{display:inline-flex;align-items:center;gap:4px;font-size:11.5px;color:#cbd5e1;cursor:pointer;user-select:none;}',
  '#' + INPUT_SUGGEST_ID + ' .zbs-inp,#' + INPUT_SUGGEST_ID + ' .zbs-sel{height:28px;padding:0 8px;',
  'border-radius:6px;border:1px solid rgba(255,255,255,.18);background:rgba(10,12,18,.88);color:#eef2f7;',
  'font-size:12px;box-sizing:border-box;outline:none;max-width:100%;}',
  '#' + INPUT_SUGGEST_ID + ' .zbs-inp:focus,#' + INPUT_SUGGEST_ID + ' .zbs-sel:focus{border-color:rgba(66,211,164,.75);}',
  '#' + INPUT_SUGGEST_ID + ' .zbs-sel option{background:#12151c;color:#eef2f7;}',
  '#' + INPUT_SUGGEST_ID + ' .zbs-chip{height:24px;padding:0 7px;border-radius:5px;',
  'border:1px solid rgba(255,255,255,.14);background:rgba(255,255,255,.05);color:#cbd5e1;font-size:11px;cursor:pointer;}',
  '#' + INPUT_SUGGEST_ID + ' .zbs-chip:hover{border-color:rgba(66,211,164,.65);color:#fff;background:rgba(45,179,138,.22);}',
  '#' + INPUT_SUGGEST_ID + ' .zbs-btn{height:28px;padding:0 11px;border-radius:6px;',
  'border:1px solid rgba(255,255,255,.16);background:rgba(255,255,255,.07);color:#e6eaf2;font-size:12px;cursor:pointer;}',
  '#' + INPUT_SUGGEST_ID + ' .zbs-btn:hover{background:rgba(255,255,255,.14);color:#fff;}',
  '#' + INPUT_SUGGEST_ID + ' .zbs-btn.pri{border-color:rgba(66,211,164,.75);background:rgba(45,179,138,.28);color:#d7fff0;font-weight:600;}',
  '#' + INPUT_SUGGEST_ID + ' .zbs-btn.pri:hover{background:rgba(45,179,138,.42);color:#fff;}',
  '#' + INPUT_SUGGEST_ID + ' .zbs-btn.danger{border-color:rgba(248,113,113,.55);background:rgba(239,68,68,.18);color:#fecaca;}',
  '#' + INPUT_SUGGEST_ID + ' .zbs-btn.danger:hover{background:rgba(239,68,68,.32);color:#fff;}',
  '#' + INPUT_SUGGEST_ID + ' .zbs-err{font-size:11px;color:#fca5a5;min-height:14px;}',
  '#' + INPUT_SUGGEST_ID + ' .zbs-note{font-size:11px;color:#9aa6ba;}',
  '#' + INPUT_SUGGEST_ID + ' .zbs-help-grid{padding:7px 9px;display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:6px;}',
  '#' + INPUT_SUGGEST_ID + ' .zbs-help-card{display:flex;flex-direction:column;gap:3px;padding:7px 9px;border-radius:8px;',
  'border:1px solid rgba(255,255,255,.12);background:rgba(255,255,255,.04);color:#e6eaf2;text-align:left;cursor:pointer;transition:all .14s;}',
  '#' + INPUT_SUGGEST_ID + ' .zbs-help-card:hover{border-color:rgba(66,211,164,.68);background:rgba(45,179,138,.18);color:#fff;}',
  '#' + INPUT_SUGGEST_ID + ' .zbs-help-top{display:flex;align-items:center;justify-content:space-between;gap:6px;}',
  '#' + INPUT_SUGGEST_ID + ' .zbs-help-kw{font-size:12px;font-weight:700;color:#aef5dc;}',
  '#' + INPUT_SUGGEST_ID + ' .zbs-help-go{font-size:10.5px;color:#9aa6ba;padding:1px 6px;border-radius:4px;background:rgba(255,255,255,.07);}',
  '#' + INPUT_SUGGEST_ID + ' .zbs-help-card:hover .zbs-help-go{background:rgba(66,211,164,.25);color:#d7fff0;}',
  '#' + INPUT_SUGGEST_ID + ' .zbs-help-desc{font-size:11px;color:#9aa6ba;line-height:1.35;}',
  '#' + INPUT_SUGGEST_ID + ' .zbs-help-card:hover .zbs-help-desc{color:#d1e9e0;}',
].join('');

const _INPUT_SUGGEST_HELP_ITEMS = [
  { mode: 'unit', kw: '单位', desc: '选择当前编制内单位，替换填入真实单位名' },
  { mode: 'take', kw: '提取', desc: '选择仓库货物，自动带库存单位填入提取口令' },
  { mode: 'addline', kw: '新增生产线 / 新增产线', desc: '弹窗选建筑填产物，同步面板并回填剧情' },
  { mode: 'sale', kw: '设置分销', desc: '弹窗挂上市公司或向现实世界分销，同步面板并回填剧情' },
];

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

function _suggestRealFirmId() {
  return typeof GROUP_REAL_FIRM !== 'undefined' ? GROUP_REAL_FIRM : '__REAL__';
}

function _suggestIsRealFirm(firm) {
  if (typeof isRealFirm === 'function') return isRealFirm(firm);
  const f = clean(firm);
  return f === '__REAL__' || f === '现实世界分销' || f === '现实分销' || f === '现实世界';
}

/**
 * 检测光标紧邻前面是否为触发词：
 * - 「新增生产线」/「新增产线」 -> mode: 'addline'
 * - 「设置分销」 -> mode: 'sale'
 * - 「单位」/「提取」（可接空格/冒号与简短筛选词） -> mode: 'unit'|'take'
 */
function inputSuggestDetect(text, caretPos) {
  const raw = String(text == null ? '' : text);
  const pos = (typeof caretPos === 'number' && isFinite(caretPos))
    ? Math.max(0, Math.min(raw.length, caretPos))
    : raw.length;
  const before = raw.slice(0, pos);

  const mForm = /(新增生产线|新增产线|设置分销)$/.exec(before);
  if (mForm) {
    const kw = mForm[1];
    return {
      mode: kw === '设置分销' ? 'sale' : 'addline',
      keyword: kw,
      query: '',
      start: pos - mForm[0].length,
      end: pos,
    };
  }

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

/** 读取当前已部署建筑列表（用于「新增生产线」快捷弹窗） */
function inputSuggestBuildings() {
  try {
    if (typeof groupBuildings !== 'function') return [];
    const list = groupBuildings() || [];
    return list.map(function (b) {
      return {
        name: b.name,
        qty: Number(b.qty) || 1,
        level: Number(b.level) || 1,
      };
    });
  } catch (e) { return []; }
}

/** 读取可分销物资（仓库存量 + 建筑产线产物，排除货币）、自有上市公司列表与现实分销配置 */
function inputSuggestSaleData() {
  const g = (typeof readGroup === 'function') ? readGroup() : { store: {}, sale: {}, realRate: 1, realPrice: {} };
  const saleMap = (g && g.sale) || {};
  const store = (g && g.store) || {};
  const realPriceMap = (g && g.realPrice) || {};
  const realRate = (g && Number(g.realRate) > 0) ? Number(g.realRate) : 1;
  const matMap = Object.create(null);

  function addMat(name, unit, stock, fromLine) {
    const k = clean(name);
    if (!k) return;
    if (typeof isCurrencyMat === 'function' && isCurrencyMat(k)) return;
    if (!matMap[k]) {
      const ch = saleMap[k] && saleMap[k].firm ? saleMap[k] : null;
      const isReal = !!(ch && _suggestIsRealFirm(ch.firm));
      const rp = realPriceMap[k] && realPriceMap[k].unitPrice > 0 ? realPriceMap[k] : null;
      let wbPrice = 0;
      try { if (typeof groupWbPriceSafe === 'function') wbPrice = Number(groupWbPriceSafe(k)) || 0; } catch (e) {}
      matMap[k] = {
        name: k,
        unit: clean(unit || ''),
        stock: Number(stock) || 0,
        fromLine: !!fromLine,
        wbPrice: wbPrice,
        realPrice: rp ? { unitPrice: rp.unitPrice, currency: rp.currency || '人民币' } : null,
        sale: ch ? {
          firm: isReal ? _suggestRealFirmId() : ch.firm,
          firmLabel: isReal ? '现实世界分销' : ch.firm,
          real: isReal,
          ratio: Number(ch.ratio) || 0,
          active: ch.active !== false,
        } : null,
      };
    } else {
      if (!matMap[k].unit && unit) matMap[k].unit = clean(unit);
      if (Number(stock) > matMap[k].stock) matMap[k].stock = Number(stock);
      if (fromLine) matMap[k].fromLine = true;
    }
  }

  Object.keys(store).forEach(function (k) {
    const rec = store[k];
    if (!rec) return;
    const n = Number(rec.n) || 0;
    if (n > 0) addMat(k, rec.u || '', n, false);
  });

  try {
    if (typeof groupBuildings === 'function') {
      const blds = groupBuildings() || [];
      blds.forEach(function (b) {
        const items = (b && Array.isArray(b.items)) ? b.items : [];
        items.forEach(function (it) {
          if (it && it.name) addMat(it.name, it.unit || '', 0, true);
        });
      });
    }
  } catch (e) {}

  Object.keys(saleMap).forEach(function (k) {
    if (saleMap[k] && saleMap[k].firm) addMat(k, '', 0, false);
  });

  const mats = Object.keys(matMap).map(function (k) { return matMap[k]; }).sort(function (a, b) {
    if (!!a.sale !== !!b.sale) return a.sale ? -1 : 1;
    if (a.stock !== b.stock) return b.stock - a.stock;
    return a.name.localeCompare(b.name, 'zh-CN');
  });

  let firms = [];
  try {
    if (typeof readMarket === 'function') {
      const m = readMarket();
      const list = (m && Array.isArray(m.list)) ? m.list : [];
      firms = list.filter(function (c) { return c && c.mine; }).map(function (c) {
        return {
          code: c.code,
          name: c.name,
          price: Number(c.price) || 0,
          catName: typeof stockCatName === 'function' ? stockCatName(c.cat) : (c.cat || ''),
        };
      });
    }
  } catch (e) { firms = []; }

  return { mats: mats, firms: firms, realRate: realRate };
}

/** 构造方案 A 回填剧情文本（新增生产线） */
function inputSuggestBuildAddLineText(res) {
  if (!res || !res.name || !res.mat) return '';
  if (res.pending || !(Number(res.n) > 0)) {
    return res.name + '新增产线 ' + res.mat + (res.unit ? ('（单位：' + res.unit + '）') : '');
  }
  return res.name + '新增产线 ' + res.mat + ' ' + _suggestFmtQty(res.n) + (res.unit || '') + '/天';
}

/** 构造方案 A 回填剧情文本（设置/撤下分销，兼容向现实世界分销） */
function inputSuggestBuildSaleText(res) {
  if (!res || !res.mat) return '';
  if (res.off) return '撤下【' + res.mat + '】的分销渠道';
  const pct = Math.round((Number(res.ratio) || 0) * 100);
  if (res.real || _suggestIsRealFirm(res.firm)) {
    const rp = res.realPrice && res.realPrice.unitPrice > 0
      ? ('，单价 ' + _suggestFmtQty(res.realPrice.unitPrice) + (res.realPrice.currency || ''))
      : '';
    return '设置【' + res.mat + '】向现实世界分销（比例 ' + pct + '%' + rp + '）';
  }
  return '设置【' + res.mat + '】由【' + res.firm + '】按 ' + pct + '% 比例分销';
}

/** 将输入框内触发词区间替换为目标文本 */
function inputSuggestReplaceTrigger(text, trigger, inserted) {
  const raw = String(text == null ? '' : text);
  const before = raw.slice(0, trigger.start);
  const after = raw.slice(trigger.end);
  const body = String(inserted || '');
  const caret = before.length + body.length;
  return {
    value: before + body + after,
    selectionStart: caret,
    selectionEnd: caret,
  };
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
let _inputSuggestToggleHelpFn = null;
let _inputSuggestOpenModeFn = null;
function inputSuggestMount() {
  try { if (typeof _inputSuggestMountFn === 'function') _inputSuggestMountFn(); } catch (e) {}
}
function inputSuggestDispose() {
  try { if (typeof _inputSuggestDisposeFn === 'function') _inputSuggestDisposeFn(); } catch (e) {}
}
function inputSuggestToggleHelp() {
  try { if (typeof _inputSuggestToggleHelpFn === 'function') _inputSuggestToggleHelpFn(); } catch (e) {}
}
function inputSuggestOpenMode(mode) {
  try { if (typeof _inputSuggestOpenModeFn === 'function') _inputSuggestOpenModeFn(mode); } catch (e) {}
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
  let _saleData = null;

  function isFormMode(mode) {
    return mode === 'addline' || mode === 'sale' || mode === 'help';
  }

  function applyTextareaReplacement(res) {
    if (!_boundTa || !res) return;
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

  function setFormError(box, msg) {
    if (!box) return;
    const el = box.querySelector('[data-zbs-err]');
    if (el) el.textContent = msg || '';
  }

  function syncSaleRealRow(box) {
    if (!box) return;
    const firmEl = box.querySelector('[data-zbs-field="firm"]');
    const realRow = box.querySelector('[data-zbs-real-row]');
    if (!firmEl || !realRow) return;
    realRow.style.display = _suggestIsRealFirm(firmEl.value) ? '' : 'none';
  }

  function syncSaleFormByMat(box) {
    if (!box || !_saleData) return;
    const matEl = box.querySelector('[data-zbs-field="mat"]');
    const firmEl = box.querySelector('[data-zbs-field="firm"]');
    const ratioEl = box.querySelector('[data-zbs-field="ratio"]');
    const priceEl = box.querySelector('[data-zbs-field="unitPrice"]');
    const curEl = box.querySelector('[data-zbs-field="currency"]');
    const rateEl = box.querySelector('[data-zbs-field="realRate"]');
    const actEl = box.querySelector('[data-zbs-field="active"]');
    const offBtn = box.querySelector('[data-zbs-submit="sale-off"]');
    const noteEl = box.querySelector('[data-zbs-sale-note]');
    if (!matEl) return;
    const matName = matEl.value;
    const rec = _saleData.mats.find(function (m) { return m.name === matName; }) || null;

    if (rateEl) rateEl.value = String(_saleData.realRate || 1);
    if (priceEl) priceEl.value = (rec && rec.realPrice && rec.realPrice.unitPrice > 0) ? String(rec.realPrice.unitPrice) : '';
    if (curEl) curEl.value = (rec && rec.realPrice && rec.realPrice.currency) ? rec.realPrice.currency : '人民币';

    if (rec && rec.sale) {
      if (firmEl && rec.sale.firm) firmEl.value = rec.sale.firm;
      if (ratioEl) ratioEl.value = String(Math.max(1, Math.round(rec.sale.ratio * 100)));
      if (actEl) actEl.checked = !!rec.sale.active;
      if (offBtn) offBtn.style.display = '';
      if (noteEl) {
        const wbTxt = rec.wbPrice > 0 ? (' · 世界书锁定 ' + _suggestFmtQty(rec.wbPrice) + ' CR') : '';
        noteEl.textContent = '当前渠道：' + (rec.sale.firmLabel || rec.sale.firm) + ' · ' + Math.round(rec.sale.ratio * 100) + '%'
          + (rec.sale.active ? '（生效中）' : '（待交货）') + wbTxt;
      }
    } else {
      if (ratioEl && (!ratioEl.value || Number(ratioEl.value) <= 0)) ratioEl.value = '100';
      if (actEl) actEl.checked = false;
      if (offBtn) offBtn.style.display = 'none';
      if (noteEl) {
        const src = rec && rec.stock > 0
          ? ('仓库存量 ' + _suggestFmtQty(rec.stock) + (rec.unit ? (' ' + rec.unit) : ''))
          : '来自建筑产线（未入库也可预先挂分销）';
        const wbTxt = (rec && rec.wbPrice > 0) ? (' · 世界书锁定 ' + _suggestFmtQty(rec.wbPrice) + ' CR') : '';
        noteEl.textContent = '当前未挂分销 · ' + src + wbTxt;
      }
    }
    syncSaleRealRow(box);
    setFormError(box, '');
  }

  function submitAddLineForm(box) {
    if (!box || !_trigger || _trigger.mode !== 'addline') return;
    const bldEl = box.querySelector('[data-zbs-field="building"]');
    const matEl = box.querySelector('[data-zbs-field="mat"]');
    const qtyEl = box.querySelector('[data-zbs-field="qty"]');
    const unitEl = box.querySelector('[data-zbs-field="unit"]');
    const building = clean(bldEl ? bldEl.value : '');
    const mat = clean(matEl ? matEl.value : '');
    const qtyRaw = qtyEl ? String(qtyEl.value || '').trim() : '';
    const unit = clean(unitEl ? unitEl.value : '');

    if (!building) { setFormError(box, '请先选择一栋建筑'); return; }
    if (!mat) { setFormError(box, '请输入新增产物名称'); if (matEl) try { matEl.focus(); } catch (e) {} return; }
    if (typeof groupAddLine !== 'function') { setFormError(box, '集团引擎未就绪'); return; }

    const res = groupAddLine(building, mat, qtyRaw, unit);
    if (!res || !res.ok) {
      setFormError(box, (res && res.msg) || '新增产线失败');
      return;
    }
    if (typeof emitPanelRefresh === 'function') {
      try { emitPanelRefresh(); } catch (e) {}
    }
    try {
      if (typeof toastr !== 'undefined' && toastr) {
        if (res.skipped) toastr.info(res.msg || (res.name + ' 已有「' + res.mat + '」产线，已跳过'));
        else toastr.success('已新增产线：' + inputSuggestBuildAddLineText(res));
      }
    } catch (e) {}

    const lineText = inputSuggestBuildAddLineText(res);
    const replaced = inputSuggestReplaceTrigger(_boundTa ? _boundTa.value : '', _trigger, lineText);
    applyTextareaReplacement(replaced);
  }

  function submitSaleForm(box, isOff) {
    if (!box || !_trigger || _trigger.mode !== 'sale') return;
    const matEl = box.querySelector('[data-zbs-field="mat"]');
    const firmEl = box.querySelector('[data-zbs-field="firm"]');
    const ratioEl = box.querySelector('[data-zbs-field="ratio"]');
    const priceEl = box.querySelector('[data-zbs-field="unitPrice"]');
    const curEl = box.querySelector('[data-zbs-field="currency"]');
    const rateEl = box.querySelector('[data-zbs-field="realRate"]');
    const actEl = box.querySelector('[data-zbs-field="active"]');

    const mat = clean(matEl ? matEl.value : '');
    const firm = clean(firmEl ? firmEl.value : '');
    const ratio = Number(ratioEl ? ratioEl.value : 0);
    const active = !!(actEl && actEl.checked);

    if (!mat) { setFormError(box, '请先选择物资'); return; }
    if (typeof groupSetSale !== 'function') { setFormError(box, '集团引擎未就绪'); return; }

    let res;
    if (isOff) {
      res = groupSetSale(mat, '', 0);
    } else {
      if (!firm) { setFormError(box, '请先选择分销渠道'); return; }
      if (!isFinite(ratio) || ratio <= 0 || ratio > 100) {
        setFormError(box, '分销比例请填 1～100 之间的数字');
        if (ratioEl) try { ratioEl.focus(); } catch (e) {}
        return;
      }
      if (_suggestIsRealFirm(firm)) {
        const opts = { ratio: ratio, active: active };
        const rateRaw = rateEl ? String(rateEl.value || '').trim() : '';
        if (rateRaw) opts.realRate = rateRaw;
        const priceRaw = priceEl ? String(priceEl.value || '').trim() : '';
        if (priceRaw) {
          opts.unitPrice = priceRaw;
          opts.currency = clean(curEl ? curEl.value : '') || '人民币';
        }
        res = groupSetSale(mat, _suggestRealFirmId(), opts);
      } else {
        res = groupSetSale(mat, firm, { ratio: ratio, active: active });
      }
    }

    if (!res || !res.ok) {
      setFormError(box, (res && res.msg) || '设置分销失败');
      return;
    }
    if (typeof emitPanelRefresh === 'function') {
      try { emitPanelRefresh(); } catch (e) {}
    }
    const saleText = inputSuggestBuildSaleText(res);
    try {
      if (typeof toastr !== 'undefined' && toastr) {
        toastr.success(saleText);
      }
    } catch (e) {}

    const replaced = inputSuggestReplaceTrigger(_boundTa ? _boundTa.value : '', _trigger, saleText);
    applyTextareaReplacement(replaced);
  }

  function openModeAtCaret(mode) {
    if (_disposed) return;
    if (!_boundTa) bindTextarea();
    const val = _boundTa ? String(_boundTa.value || '') : '';
    const caret = (_boundTa && typeof _boundTa.selectionStart === 'number') ? _boundTa.selectionStart : val.length;
    const trig = { mode: mode, keyword: '', query: '', start: caret, end: caret };
    _dismissedKey = '';
    _trigger = trig;
    _activeIdx = -1;
    if (mode === 'unit') {
      _items = inputSuggestRosterItems('');
    } else if (mode === 'take') {
      _items = inputSuggestStoreItems('');
    } else {
      _items = [];
    }
    renderPopup();
  }

  function toggleHelpPopup() {
    if (_disposed) return;
    if (_open && _trigger && _trigger.mode === 'help') {
      hidePopup();
      return;
    }
    openModeAtCaret('help');
  }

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
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-label', '输入框快捷选单与设定');

    const visBar = doc.getElementById(typeof VISION_BAR_ID !== 'undefined' ? VISION_BAR_ID : 'zb-vision-bar');
    if (visBar && visBar.parentNode === host) {
      host.insertBefore(box, visBar);
    } else if (sendForm && sendForm.parentNode === host) {
      host.insertBefore(box, sendForm);
    } else {
      host.insertBefore(box, host.firstChild);
    }

    // 列表模式 mousedown 阻止输入框失焦；表单控件允许正常聚焦输入
    box.addEventListener('mousedown', function (ev) {
      const t = ev && ev.target;
      const tag = t && t.tagName ? String(t.tagName).toUpperCase() : '';
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'OPTION' || tag === 'TEXTAREA' || tag === 'LABEL') return;
      ev.preventDefault();
    });

    box.addEventListener('change', function (ev) {
      const t = ev && ev.target;
      if (!t || !t.getAttribute || !_trigger || _trigger.mode !== 'sale') return;
      const field = t.getAttribute('data-zbs-field');
      if (field === 'mat') syncSaleFormByMat(box);
      else if (field === 'firm') syncSaleRealRow(box);
    });

    box.addEventListener('keydown', function (ev) {
      if (!_open) return;
      const k = ev && ev.key;
      if (k === 'Escape') {
        ev.preventDefault();
        ev.stopPropagation();
        if (_trigger && _trigger.keyword) _dismissedKey = _trigger.mode + ':' + _trigger.start;
        hidePopup();
        if (_boundTa) try { _boundTa.focus(); } catch (e) {}
        return;
      }
      if (k === 'Enter' && _trigger && (_trigger.mode === 'addline' || _trigger.mode === 'sale')) {
        const t = ev && ev.target;
        const tag = t && t.tagName ? String(t.tagName).toUpperCase() : '';
        if (tag === 'INPUT') {
          ev.preventDefault();
          ev.stopPropagation();
          if (_trigger.mode === 'addline') submitAddLineForm(box);
          else if (_trigger.mode === 'sale') submitSaleForm(box, false);
        }
      }
    });

    box.addEventListener('click', function (ev) {
      const closeBtn = ev.target && ev.target.closest ? ev.target.closest('[data-zbs-close]') : null;
      if (closeBtn) {
        ev.preventDefault();
        if (_trigger && _trigger.keyword) _dismissedKey = _trigger.mode + ':' + _trigger.start;
        hidePopup();
        if (_boundTa) try { _boundTa.focus(); } catch (e) {}
        return;
      }
      const launchBtn = ev.target && ev.target.closest ? ev.target.closest('[data-zbs-launch]') : null;
      if (launchBtn) {
        ev.preventDefault();
        const mode = launchBtn.getAttribute('data-zbs-launch');
        if (mode) openModeAtCaret(mode);
        return;
      }
      const ratioChip = ev.target && ev.target.closest ? ev.target.closest('[data-zbs-ratio]') : null;
      if (ratioChip) {
        ev.preventDefault();
        const ratioEl = box.querySelector('[data-zbs-field="ratio"]');
        if (ratioEl) ratioEl.value = ratioChip.getAttribute('data-zbs-ratio') || '100';
        return;
      }
      const submitBtn = ev.target && ev.target.closest ? ev.target.closest('[data-zbs-submit]') : null;
      if (submitBtn) {
        ev.preventDefault();
        const kind = submitBtn.getAttribute('data-zbs-submit');
        if (kind === 'addline') submitAddLineForm(box);
        else if (kind === 'sale') submitSaleForm(box, false);
        else if (kind === 'sale-off') submitSaleForm(box, true);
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
    _saleData = null;
    try {
      const doc = _suggestHostDoc();
      const box = doc ? doc.getElementById(INPUT_SUGGEST_ID) : null;
      if (box) box.classList.add('zb-sug-hidden');
    } catch (e) {}
  }

  function renderHelpPopup(box) {
    const html = [];
    html.push(
      '<div class="zbs-hd"><b>输入栏快捷触发词</b>'
      + '<span>打字输入以下关键词即可弹窗，或直接点击下方卡片快速打开 · Esc 关闭</span>'
      + '<span class="zbs-sp"></span>'
      + '<button type="button" class="zbs-close" data-zbs-close="1" title="关闭弹窗">×</button></div>'
    );
    html.push('<div class="zbs-help-grid">');
    for (let i = 0; i < _INPUT_SUGGEST_HELP_ITEMS.length; i += 1) {
      const it = _INPUT_SUGGEST_HELP_ITEMS[i];
      html.push(
        '<button type="button" class="zbs-help-card" data-zbs-launch="' + _suggestEsc(it.mode) + '">'
        + '<span class="zbs-help-top"><span class="zbs-help-kw">' + _suggestEsc(it.kw) + '</span>'
        + '<span class="zbs-help-go">点击弹出</span></span>'
        + '<span class="zbs-help-desc">' + _suggestEsc(it.desc) + '</span>'
        + '</button>'
      );
    }
    html.push('</div>');
    box.innerHTML = html.join('');
    box.classList.remove('zb-sug-hidden');
    _open = true;
  }

  function renderAddLinePopup(box) {
    const blds = inputSuggestBuildings();
    const html = [];
    html.push(
      '<div class="zbs-hd"><b>新增生产线</b>'
      + '<span>选建筑填产物，确认后立即同步面板并回填剧情 · Esc 关闭</span>'
      + '<span class="zbs-sp"></span>'
      + '<button type="button" class="zbs-close" data-zbs-close="1" title="关闭弹窗">×</button></div>'
    );
    if (!blds.length) {
      html.push('<div class="zbs-empty">当前集团还没有已部署建筑，请先在招募终端招募并部署建筑。</div>');
    } else {
      const opts = blds.map(function (b) {
        return '<option value="' + _suggestEsc(b.name) + '">' + _suggestEsc(b.name)
          + '（×' + _suggestFmtQty(b.qty) + ' · Lv.' + b.level + '）</option>';
      }).join('');
      html.push('<div class="zbs-form">');
      html.push(
        '<div class="zbs-row">'
        + '<span class="zbs-lbl">建筑</span>'
        + '<select class="zbs-sel" data-zbs-field="building" style="flex:1 1 170px;min-width:150px">' + opts + '</select>'
        + '<span class="zbs-lbl">产物</span>'
        + '<input type="text" class="zbs-inp" data-zbs-field="mat" maxlength="24" placeholder="产物名（如 ZTZ-100【瓷白金缮】）" style="flex:1.2 1 180px;min-width:150px">'
        + '</div>'
      );
      html.push(
        '<div class="zbs-row">'
        + '<span class="zbs-lbl">日产量</span>'
        + '<input type="number" class="zbs-inp" data-zbs-field="qty" min="0" step="any" placeholder="留空=待定产" style="width:105px">'
        + '<span class="zbs-lbl">单位</span>'
        + '<input type="text" class="zbs-inp" data-zbs-field="unit" maxlength="8" placeholder="辆/吨/件" style="width:86px">'
        + '<span class="zbs-sp"></span>'
        + '<button type="button" class="zbs-btn pri" data-zbs-submit="addline">确认新增</button>'
        + '<button type="button" class="zbs-btn" data-zbs-close="1">取消</button>'
        + '</div>'
      );
      html.push(
        '<div class="zbs-row">'
        + '<span class="zbs-note">数量留空会自动标为「待定产」，由后续剧情或副模型自动定产；同名产线自动跳过。</span>'
        + '<span class="zbs-sp"></span>'
        + '<span class="zbs-err" data-zbs-err="1"></span>'
        + '</div>'
      );
      html.push('</div>');
    }
    box.innerHTML = html.join('');
    box.classList.remove('zb-sug-hidden');
    _open = true;
  }

  function renderSalePopup(box) {
    _saleData = inputSuggestSaleData();
    const mats = _saleData.mats;
    const firms = _saleData.firms;
    const realId = _suggestRealFirmId();
    const html = [];
    html.push(
      '<div class="zbs-hd"><b>设置分销</b>'
      + '<span>支持向现实世界分销或挂自有上市公司，确认后同步面板并回填剧情 · Esc 关闭</span>'
      + '<span class="zbs-sp"></span>'
      + '<button type="button" class="zbs-close" data-zbs-close="1" title="关闭弹窗">×</button></div>'
    );
    if (!mats.length) {
      html.push('<div class="zbs-empty">当前仓库与建筑产线暂无可分销物资（货币直接进余额，不走分销）。</div>');
    } else {
      const matOpts = mats.map(function (m) {
        const tag = m.sale
          ? ('已挂 ' + (m.sale.firmLabel || m.sale.firm) + ' ' + Math.round(m.sale.ratio * 100) + '%')
          : (m.stock > 0 ? ('库存 ' + _suggestFmtQty(m.stock) + (m.unit || '')) : '产线产物');
        return '<option value="' + _suggestEsc(m.name) + '">' + _suggestEsc(m.name) + '（' + _suggestEsc(tag) + '）</option>';
      }).join('');
      const firmOpts = [
        '<option value="' + _suggestEsc(realId) + '">🌍 向现实世界分销（固定汇率，无需上市公司）</option>',
      ].concat(firms.map(function (f) {
        return '<option value="' + _suggestEsc(f.name) + '">' + _suggestEsc(f.name)
          + (f.catName ? (' · ' + _suggestEsc(f.catName)) : '')
          + '（' + _suggestFmtQty(f.price) + ' CR/股）</option>';
      })).join('');
      html.push('<div class="zbs-form">');
      html.push(
        '<div class="zbs-row">'
        + '<span class="zbs-lbl">物资</span>'
        + '<select class="zbs-sel" data-zbs-field="mat" style="flex:1 1 180px;min-width:150px">' + matOpts + '</select>'
        + '<span class="zbs-lbl">渠道</span>'
        + '<select class="zbs-sel" data-zbs-field="firm" style="flex:1 1 190px;min-width:160px">' + firmOpts + '</select>'
        + '</div>'
      );
      html.push(
        '<div class="zbs-row" data-zbs-real-row="1">'
        + '<span class="zbs-lbl">现实单价</span>'
        + '<input type="number" class="zbs-inp" data-zbs-field="unitPrice" min="0" step="any" placeholder="留空=世界书/剧情价" style="width:128px">'
        + '<span class="zbs-lbl">货币</span>'
        + '<input type="text" class="zbs-inp" data-zbs-field="currency" maxlength="16" value="人民币" placeholder="人民币" style="width:74px">'
        + '<span class="zbs-lbl">汇率(1现实=CR)</span>'
        + '<input type="number" class="zbs-inp" data-zbs-field="realRate" min="0.0001" step="any" value="' + _suggestEsc(String(_saleData.realRate || 1)) + '" style="width:76px">'
        + '</div>'
      );
      html.push(
        '<div class="zbs-row">'
        + '<span class="zbs-lbl">分销比例</span>'
        + '<input type="number" class="zbs-inp" data-zbs-field="ratio" min="1" max="100" step="5" value="100" style="width:70px">'
        + '<span class="zbs-lbl">%</span>'
        + '<button type="button" class="zbs-chip" data-zbs-ratio="25">25%</button>'
        + '<button type="button" class="zbs-chip" data-zbs-ratio="50">50%</button>'
        + '<button type="button" class="zbs-chip" data-zbs-ratio="80">80%</button>'
        + '<button type="button" class="zbs-chip" data-zbs-ratio="100">100%</button>'
        + '<label class="zbs-chk" title="勾选后立刻生效出货；不勾则新建为「谈判中/待交货」"><input type="checkbox" data-zbs-field="active">立即出货</label>'
        + '<span class="zbs-sp"></span>'
        + '<button type="button" class="zbs-btn pri" data-zbs-submit="sale">确认分销</button>'
        + '<button type="button" class="zbs-btn danger" data-zbs-submit="sale-off" style="display:none">撤下渠道</button>'
        + '<button type="button" class="zbs-btn" data-zbs-close="1">取消</button>'
        + '</div>'
      );
      html.push(
        '<div class="zbs-row">'
        + '<span class="zbs-note" data-zbs-sale-note="1"></span>'
        + '<span class="zbs-sp"></span>'
        + '<span class="zbs-err" data-zbs-err="1"></span>'
        + '</div>'
      );
      html.push('</div>');
    }
    box.innerHTML = html.join('');
    box.classList.remove('zb-sug-hidden');
    _open = true;
    if (mats.length) syncSaleFormByMat(box);
  }

  function renderPopup() {
    const box = ensurePopup();
    if (!box || !_trigger) {
      hidePopup();
      return;
    }
    if (_trigger.mode === 'help') {
      renderHelpPopup(box);
      return;
    }
    if (_trigger.mode === 'addline') {
      renderAddLinePopup(box);
      return;
    }
    if (_trigger.mode === 'sale') {
      renderSalePopup(box);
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
    applyTextareaReplacement(res);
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

    if (isFormMode(trig.mode)) {
      if (_open && _trigger && _trigger.mode === trig.mode && _trigger.start === trig.start && _trigger.end === trig.end) {
        return;
      }
      _trigger = trig;
      _items = [];
      _activeIdx = -1;
      renderPopup();
      return;
    }

    const items = trig.mode === 'unit'
      ? inputSuggestRosterItems(trig.query)
      : inputSuggestStoreItems(trig.query);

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
            if (_trigger && _trigger.keyword) _dismissedKey = _trigger.mode + ':' + _trigger.start;
            hidePopup();
            return;
          }
          if (!_trigger || isFormMode(_trigger.mode) || !_items.length) return;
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
        if (t && t.closest && t.closest('[data-zbv="triggers"]')) return;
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

  _inputSuggestToggleHelpFn = toggleHelpPopup;
  _inputSuggestOpenModeFn = openModeAtCaret;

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
