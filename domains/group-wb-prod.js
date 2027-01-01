/* ---------- 世界书【核心产能】与【物资单价】自动解析 ----------
 * 放在 domains/group.js 之后加载，覆盖 groupDef 并提供 groupWbMatPrice：
 *   1. 内置 GROUP_PROD（19 座内置建筑）保持最高优先级
 *   2. 其余世界书建筑条目自动解析【核心产能】/【每日产能】/【核心功能】区块（支持行内单价）
 *   3. 自动解析世界书中的【物资单价】/【物资价格】/【参考单价】/【市场单价】区块供 groupMatPrice 读取
 *   4. 解析不到有效产线或功能声明时返回 null，交回既有 AI 评估（g.learn）兜底
 */


/** 兼容细分的建筑大类：建筑、生产建筑、军事建筑、防御建筑、科研建筑、民用建筑、奇观建筑、建筑·XX 等（不误伤建筑师/建筑工） */
function isBuildingType(type) {
  const t = clean(type);
  if (!t) return false;
  if (t === '建筑') return true;
  if (/建筑$/.test(t)) return true;
  if (/^建筑(?:类|设施)?(?:$|[\s·•\/\-—–_])/.test(t)) return true;
  return false;
}

isBuilding = function (u) {
  return !!u && isBuildingType(u.type);
};

function _parseProdScaledNum(numStr, mulStr) {
  const v = Number(String(numStr || '').replace(/[,，\s]/g, ''));
  if (!isFinite(v) || v <= 0) return 0;
  if (mulStr === '亿') return v * 1e8;
  if (mulStr === '万') return v * 1e4;
  if (mulStr === '千') return v * 1e3;
  return v;
}

/**
 * 从单段世界书正文解析【物资单价】/【物资价格】/【参考单价】/【市场单价】区块，
 * 以及【核心产能】/【每日产能】行内标注的单价（如：高密度黑水铁矿砂 16,500 吨（单价 1,080 CR））。
 */
function parseGroupMatPricesFromContent(content) {
  const out = {};
  const body = String(content || '');
  if (!body) return out;

  const secRe = /【([^】]*(?:物资单价|物资价格|参考单价|市场单价|单价表|价格表)[^】]*)】([\s\S]*?)(?=【|$)/g;
  let m;
  while ((m = secRe.exec(body))) {
    const lines = String(m[2] || '').split(/\r?\n/);
    lines.forEach(function (rawLine) {
      const line = clean(rawLine.replace(/^[\s\-*•·▪▸►]+/, ''));
      if (!line) return;
      // 支持：物资名：1,080 CR/吨  或  物资名 1,080 CR/吨  或  物资名：1.2万 CR
      const pm = /^([^：:\d\s（()）]{1,40}?)(?:\s*[：:=]\s*|\s+)(?:约\s*)?([0-9][0-9,，]*(?:\.[0-9]+)?)\s*(亿|万|千)?\s*(?:CR|货币|信用点|金币|元)?(?:\s*\/\s*[^\s，,。；;（()）]+)?/i.exec(line);
      if (!pm) return;
      const nm = clean(pm[1]).replace(/^[：:·\-\s]+|[：:·\-\s]+$/g, '');
      const val = _parseProdScaledNum(pm[2], pm[3]);
      if (nm && val > 0 && !isCurrencyMat(nm)) out[nm] = val;
    });
  }
  return out;
}

let _wbMatPriceCacheIdx = null;
let _wbMatPriceCacheMap = null;

/**
 * 读取世界书中为指定物资写明的单价（CR / 单位），找不到返回 0。
 * 结果随 Engine.index() 引用自动缓存与失效。
 */
function groupWbMatPrice(mat) {
  const k = clean(mat);
  if (!k || isCurrencyMat(k)) return 0;
  let d = null;
  try { d = Engine.index(); } catch (e) { return 0; }
  if (!d) return 0;
  if (_wbMatPriceCacheIdx !== d || !_wbMatPriceCacheMap) {
    const map = Object.create(null);
    const list = Array.isArray(d.all) ? d.all : (Array.isArray(d.units) ? d.units : []);
    for (let i = 0; i < list.length; i += 1) {
      const u = list[i];
      if (!u || !u.content) continue;
      const secPrices = parseGroupMatPricesFromContent(u.content);
      const sks = Object.keys(secPrices);
      for (let j = 0; j < sks.length; j += 1) {
        if (secPrices[sks[j]] > 0) map[sks[j]] = secPrices[sks[j]];
      }
      if (isBuilding(u)) {
        const prod = Object.prototype.hasOwnProperty.call(u, '_wbProd')
          ? u._wbProd
          : (u._wbProd = parseGroupProdFromContent(u.content));
        if (prod && Array.isArray(prod.items)) {
          for (let j = 0; j < prod.items.length; j += 1) {
            const it = prod.items[j];
            if (it && it.name && Number(it.price) > 0 && !(map[it.name] > 0)) {
              map[it.name] = Number(it.price);
            }
          }
        }
      }
    }
    _wbMatPriceCacheIdx = d;
    _wbMatPriceCacheMap = map;
  }
  return Number(_wbMatPriceCacheMap[k]) || 0;
}

/**
 * 从世界书建筑正文的【核心产能】/【每日产能】/【核心功能】区块解析 1 级单座日产能。
 * 支持：
 *   - 直接货币：每昼夜直接结入：76,000 CR（含千/万/亿倍率与千分位逗号）
 *   - 一次性结入：一次性直接结入：20 万 CR
 *   - 固定物资：每日稳定产出：精制安神线香与供灯蜡烛 1,800 公斤（支持满仓上限与行内单价）
 *   - 功能奇观：不直接产出常规物资或货币 -> { none: true }
 *   - 随剧情/规模：随剧情 / 随人口 / 按当日流水 -> { scale: true }
 */
function parseGroupProdFromContent(content) {
  const body = String(content || '');
  if (!body) return null;

  const secRe = /【([^】]*(?:产能|产出|产线|核心功能)[^】]*)】([\s\S]*?)(?=【|$)/g;
  const prodBlocks = [];
  const funcBlocks = [];
  let m;
  while ((m = secRe.exec(body))) {
    const title = clean(m[1]);
    const text = m[2] || '';
    if (/产能|产出|产线/.test(title)) prodBlocks.push(text);
    else funcBlocks.push(text);
  }
  if (!prodBlocks.length && !funcBlocks.length) return null;

  let cur = 0;
  let first = 0;
  const items = [];
  const notes = [];
  const curUnitRe = /^(?:CR|货币|信用点|金币)$/i;

  const pushItem = function (rawSeg) {
    let seg = clean(rawSeg);
    if (!seg) return;
    let cap = 0;
    const capM = /[（(][^）)]*(?:满仓|上限)[^0-9）)]*([0-9][0-9,，]*(?:\.[0-9]+)?)\s*(亿|万|千)?[^）)]*[）)]/.exec(seg);
    if (capM) cap = _parseProdScaledNum(capM[1], capM[2]);
    let price = 0;
    const priceM = /[（(][^）)]*(?:单价|参考价|收购价|售价|市价|价格)\s*[：:=]?\s*(?:约\s*)?([0-9][0-9,，]*(?:\.[0-9]+)?)\s*(亿|万|千)?\s*(?:CR|货币|信用点|金币|元)?[^）)]*[）)]/i.exec(seg);
    if (priceM) price = _parseProdScaledNum(priceM[1], priceM[2]);
    seg = clean(seg.replace(/[（(][^）)]*[）)]/g, '').replace(/[。；;]+$/, ''));
    const im = /^(.+?)\s*(?:约\s*)?([0-9][0-9,，]*(?:\.[0-9]+)?)\s*(亿|万|千)?\s*([^\d\s，,。；;（()）]+)?$/.exec(seg);
    if (!im) return;
    const matName = clean(im[1]).replace(/^[：:·\-\s]+|[：:·\-\s]+$/g, '');
    const val = _parseProdScaledNum(im[2], im[3]);
    const unit = clean(im[4] || '');
    if (!val) return;
    if (curUnitRe.test(unit) || isCurrencyMat(matName)) {
      cur += val;
      return;
    }
    if (!matName || (GROUP_LINE_MAX > 0 && items.length >= GROUP_LINE_MAX)) return;
    const it = { name: matName, n: val, unit: unit };
    if (cap > 0) it.cap = cap;
    if (price > 0) it.price = price;
    items.push(it);
  };

  prodBlocks.forEach(function (block) {
    const lines = block.split(/\r?\n/);
    lines.forEach(function (rawLine) {
      const line = clean(rawLine.replace(/^[\s\-*•·▪▸►]+/, ''));
      if (!line) return;

      const noteM = /^(?:备注|说明)\s*[：:]\s*(.+)$/.exec(line);
      if (noteM) { notes.push(clean(noteM[1])); return; }

      const firstM = /一次性(?:直接)?(?:结入|入账|获得)\s*[：:]?\s*(?:约\s*)?([0-9][0-9,，]*(?:\.[0-9]+)?)\s*(亿|万|千)?\s*(?:CR|货币|信用点|金币)/i.exec(line);
      if (firstM) { first += _parseProdScaledNum(firstM[1], firstM[2]); return; }

      const kvM = /^([^：:]{1,24})[：:]\s*(.+)$/.exec(line);
      if (kvM) {
        const key = clean(kvM[1]);
        const val = clean(kvM[2]);
        if (/结入|入账|收益|现金流|货币|信用点/.test(key) && !/一次性/.test(key)) {
          const cm = /(?:约\s*)?([0-9][0-9,，]*(?:\.[0-9]+)?)\s*(亿|万|千)?\s*(?:CR|货币|信用点|金币)\b/i.exec(val);
          if (cm) { cur += _parseProdScaledNum(cm[1], cm[2]); return; }
        }
        if (/产出|副产|外送|生产|提供|培育|加工|提纯|输送|安置|训成|出产|产线|物资|产物/.test(key)) {
          val.split(/[、；;]+/).forEach(pushItem);
          return;
        }
      }

      const inlineCurM = /(?:每[昼夜日天回合]|每日|日均)[^0-9\n]{0,12}(?:结入|入账|收益)[^0-9\n]{0,6}([0-9][0-9,，]*(?:\.[0-9]+)?)\s*(亿|万|千)?\s*(?:CR|货币|信用点|金币)/i.exec(line);
      if (inlineCurM) { cur += _parseProdScaledNum(inlineCurM[1], inlineCurM[2]); }
    });
  });

  if (items.length || cur > 0 || first > 0) {
    const out = { fromWb: true };
    if (items.length) out.items = items;
    if (cur > 0) out.cur = cur;
    if (first > 0) out.first = first;
    out.note = notes.length ? ('世界书：' + notes.join('；')) : '世界书【核心产能】自动解析';
    return out;
  }

  const allText = prodBlocks.concat(funcBlocks).join('\n');
  if (/不直接产出|不产物资|仅提供[^\n。]{0,20}增益/.test(allText)) {
    return { none: true, fromWb: true, note: notes.length ? ('世界书：' + notes.join('；')) : '世界书：不直接产出物资或货币' };
  }
  if (/随剧情|随人口|按人口|随规模|按当日流水/.test(allText)) {
    return { scale: true, fromWb: true, note: notes.length ? ('世界书：' + notes.join('；')) : '世界书：产能随剧情或规模判定' };
  }
  return null;
}

function groupDef(name, unitObj) {
  if (Object.prototype.hasOwnProperty.call(GROUP_PROD, name)) return GROUP_PROD[name];
  let u = unitObj || null;
  if (!u) {
    try {
      const d = Engine.index();
      u = unitInIndex(d, name);
    } catch (e) { u = null; }
  }
  if (!u || !isBuilding(u) || !u.content) return null;
  if (!Object.prototype.hasOwnProperty.call(u, '_wbProd')) {
    u._wbProd = parseGroupProdFromContent(u.content);
  }
  return u._wbProd;
}
