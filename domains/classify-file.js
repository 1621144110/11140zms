/* ====================== 分类文件（文件导入） ====================== */
/* AI 解析要调模型、要花钱、还慢；分类表一旦整理好（人或别的工具做的），
   直接从文件读回来最省事。这里支持两种文件：
     1) CSV / TSV：两列「作品,单位名」，可留表头、可写 # 注释；
     2) JSON：{"作品名": ["单位名", …]}，和 AI 返回的结构一致。
   解析只认名字，不改类型 / 价格 / 正文；名字对不上的丢掉，缺的退回内建
   （和内建方式共存的规矩与 AI 分类一致）。 */

/** 表头里认得出来的列名 */
const CLASS_COL_WORK = ['作品', '作品名', '所属作品', '所属', '出处', '来源', '系列', '标签',
  'work', 'works', 'series', 'franchise', 'source', 'origin'];
const CLASS_COL_NAME = ['单位名', '单位', '单位名称', '名称', '名字', '条目名', '条目',
  'unit', 'units', 'name', 'names', 'title', 'entry'];

/** 分类文件模板：CSV 版（Excel / 记事本都能改） */
const CLASS_TPL_CSV = [
  '# 作品分类表：两列，第一列作品名，第二列单位名（必须是世界书里的原名，一个字都不能改）',
  '# 以 # 开头的行是注释，可以整行删掉；表头这一行也可以删',
  '作品,单位名',
  '震旦帝国,震旦帝国DLC·龙帝禁军·镇岳卫',
  '震旦帝国,震旦帝国DLC·龙帝禁军·沐霞卫',
  '震旦帝国,震旦帝国DLC·龙帝禁军·望舒卫',
  '战锤40K,震旦帝国DLC·龙帝禁军·裂阵卫',
  '明日方舟,震旦帝国DLC·龙帝禁军·星索卫',
].join('\n');

/** 分类文件模板：JSON 版（和 AI 解析返回的结构完全一致） */
const CLASS_TPL_JSON = JSON.stringify({
  '震旦帝国': [
    '震旦帝国DLC·龙帝禁军·镇岳卫',
    '震旦帝国DLC·龙帝禁军·沐霞卫',
    '震旦帝国DLC·龙帝禁军·望舒卫',
  ],
  '战锤40K': ['震旦帝国DLC·龙帝禁军·裂阵卫'],
  '明日方舟': ['震旦帝国DLC·龙帝禁军·星索卫'],
}, null, 2);

/** 除 BOM / 零宽字符外什么都不做：单位名要原样比对 */
function classCell(s) {
  return String(s == null ? '' : s).replace(ZERO_WIDTH, '').replace(/\uFEFF/g, '').trim();
}

function classIsComment(line) {
  const t = line.trim();
  return !t || t[0] === '#' || t.startsWith('//') || t.startsWith('--');
}

/**
 * 猜文件用的分隔符：制表符 / 半角逗号 / 全角逗号 / 竖线 / 分号。
 * 不能只数第一行里谁出现得多——`"戊,作品",单位名` 这种引号里带逗号的行会数错，
 * 所以拿前几十行试着切，看哪个分隔符能稳定切出两列以上。
 */
function classDelim(body) {
  const cands = ['	', ',', '，', '|', '｜', ';', '；'];
  const rows = (body || []).slice(0, 30);
  let best = '', bestScore = -1;
  cands.forEach((d) => {
    let good = 0;
    let cells = 0;
    rows.forEach((ln) => {
      const c = classSplitRow(ln, d);
      if (c.length >= 2) { good++; cells += c.length; }
    });
    if (!good) return;
    // 能切开的行数越多越好；同样多时优先列数少的，别把一个字段切碎
    const score = good * 1000 - cells;
    if (score > bestScore) { bestScore = score; best = d; }
  });
  return best;
}

/** 按分隔符切一行，只处理双引号包住的分隔符（够 CSV 用了） */
function classSplitRow(line, delim) {
  const out = [];
  let cur = '', quoted = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (quoted) {
      if (ch === '"') {
        if (line[i + 1] === '"') { cur += '"'; i++; } else quoted = false;
      } else cur += ch;
      continue;
    }
    if (ch === '"') { quoted = true; continue; }
    if (ch === delim) { out.push(cur); cur = ''; continue; }
    cur += ch;
  }
  out.push(cur);
  return out.map(classCell);
}

function classColIndex(cells, aliases) {
  for (let i = 0; i < cells.length; i++) {
    const c = cells[i].toLowerCase();
    if (aliases.indexOf(c) >= 0) return i;
  }
  return -1;
}

/** 把「作品 → 单位名数组」的普通对象整理成 { 单位名: 作品名 } */
function classMapFromObj(obj) {
  const map = {};
  const conflicts = [];
  if (Array.isArray(obj)) {
    // 兼容 [{作品:'…', 单位名:'…'}] / [['作品','单位名']]
    obj.forEach((row) => {
      if (Array.isArray(row) && row.length >= 2) {
        const w = classCell(row[0]), n = classCell(row[1]);
        if (w && n) classPut(map, n, w, conflicts);
        return;
      }
      if (!row || typeof row !== 'object') return;
      const w = classCell(pickFieldByAlias(row, CLASS_COL_WORK));
      const n = classCell(pickFieldByAlias(row, CLASS_COL_NAME));
      if (w && n) classPut(map, n, w, conflicts);
    });
    return { map, conflicts: conflicts.length, conflictSample: conflicts.slice(0, 5) };
  }
  if (!obj || typeof obj !== 'object') throw new Error('JSON 顶层必须是「作品名 → 单位名数组」对象');
  Object.keys(obj).forEach((work) => {
    const w = classCell(work);
    const v = obj[work];
    const list = Array.isArray(v) ? v : (typeof v === 'string' ? v.split(/[\n,，、]/) : []);
    list.forEach((x) => {
      const n = classCell(typeof x === 'string' ? x : (x && (x.name || x.unit || x['单位名'])));
      if (w && n) classPut(map, n, w, conflicts);
    });
  });
  return { map, conflicts: conflicts.length, conflictSample: conflicts.slice(0, 5) };
}

/** 同名单被两个作品认领时以先出现的为准，记一笔冲突好提示 */
function classPut(map, name, work, conflicts) {
  if (Object.prototype.hasOwnProperty.call(map, name)) {
    if (map[name] !== work && conflicts.length < 200) conflicts.push(name);
    return;
  }
  map[name] = work;
}

function pickFieldByAlias(row, aliases) {
  const keys = Object.keys(row);
  for (let i = 0; i < keys.length; i++) {
    if (aliases.indexOf(String(keys[i]).trim().toLowerCase()) >= 0) return row[keys[i]];
  }
  return '';
}

/**
 * 分类文件的 JSON 解析。和 parseJsonLoose 的区别就一条：数组也算合法顶层
 * （用户手上可能是 [{作品,单位名}] 或 [[作品,单位名]] 这种表）。
 * 文件里夹着说明文字、代码块围栏也认，两头各退一步再切。
 */
function parseClassJson(text) {
  const s = stripFence(String(text == null ? '' : text));
  const aObj = s.indexOf('{');
  const aArr = s.indexOf('[');
  let start = -1;
  let endCh = '';
  if (aArr >= 0 && (aObj < 0 || aArr < aObj)) { start = aArr; endCh = ']'; }
  else if (aObj >= 0) { start = aObj; endCh = '}'; }
  if (start < 0) throw new Error('没找到 JSON（要以 { 或 [ 开头）');
  const end = s.lastIndexOf(endCh);
  if (end <= start) throw new Error('JSON 不完整，缺少配对的 ' + endCh);
  const body = s.slice(start, end + 1);
  try {
    return JSON.parse(body);
  } catch (e) {
    // 尾逗号、中文引号这些手写常见的毛病，先修一遍再试
    const fixed = body
      .replace(/[，,]\s*([}\]])/g, '$1')
      .replace(/[‘’]/g, "'")
      .replace(/[“”]/g, '"');
    try { return JSON.parse(fixed); } catch (e2) {
      throw new Error('这不是合法的 JSON（开头是：' + body.slice(0, 60) + '）');
    }
  }
}

/**
 * 解析分类文件文本。
 * opt.known：本书已有的单位名 Set，用来在没有表头时判断「作品」和「单位」哪列在前。
 * opt.match：更宽松的单位名判定（世界书条目名可能带「作品DLC·」前缀，而索引里已经剥掉了，
 *            这种前缀差由调用方用 match 兜住）。
 */
function classFileParse(text, opt) {
  const o = opt || {};
  const known = o.known instanceof Set ? o.known : null;
  const match = typeof o.match === 'function' ? o.match : (n) => !known || known.has(n);
  const raw = String(text == null ? '' : text).replace(/^\uFEFF/, '');
  if (!raw.trim()) throw new Error('文件是空的');

  const head = raw.replace(/^\s+/, '');
  const asJson = head[0] === '{' || head[0] === '[';
  if (asJson) {
    let obj;
    try { obj = parseClassJson(raw); }
    catch (e) { throw new Error('JSON 格式有问题：' + (e && e.message ? e.message : e)); }
    const got = classMapFromObj(obj);
    if (!Object.keys(got.map).length) throw new Error('JSON 里没有可用的「作品 → 单位名」内容');
    return {
      format: 'json', map: got.map, rows: Object.keys(got.map).length,
      conflicts: got.conflicts, conflictSample: got.conflictSample, skipped: 0,
    };
  }

  const lines = raw.split(/\r\n|\r|\n/);
  const body = lines.filter((ln) => !classIsComment(ln));
  if (!body.length) throw new Error('文件里没有数据行（只有空行或注释）');

  const delim = classDelim(body);
  if (!delim) throw new Error('认不出分隔符：请用逗号、制表符或竖线把「作品」和「单位名」分开');

  let workCol = 0, nameCol = 1, start = 0;
  const first = classSplitRow(body[0], delim);
  const hw = classColIndex(first, CLASS_COL_WORK);
  const hn = classColIndex(first, CLASS_COL_NAME);
  if (hw >= 0 && hn >= 0) {
    // 有表头：照表头的列序走，这样「单位名,作品」的顺序也认
    workCol = hw; nameCol = hn; start = 1;
  } else if (known || typeof o.match === 'function') {
    // 没表头：拿已知单位名试一下，判断哪一列才是单位名
    let a = 0, b = 0;
    body.slice(0, 40).forEach((ln) => {
      const c = classSplitRow(ln, delim);
      if (c.length < 2) return;
      if (match(c[0])) a++;
      if (match(c[1])) b++;
    });
    if (a > b) { workCol = 1; nameCol = 0; }
  }

  const map = {};
  const conflicts = [];
  let skipped = 0;
  for (let i = start; i < body.length; i++) {
    const cells = classSplitRow(body[i], delim);
    if (cells.length < 2) { skipped++; continue; }
    const w = classCell(cells[workCol]);
    const n = classCell(cells[nameCol]);
    if (!w || !n) { skipped++; continue; }
    if ((known || typeof o.match === 'function') && !match(n) && match(w)) {
      // 列序反了但没表头：这一行少见的倒装，按单位在前处理
      classPut(map, w, n, conflicts);
      continue;
    }
    classPut(map, n, w, conflicts);
  }
  if (!Object.keys(map).length) throw new Error('文件里没有可用的「作品,单位名」行');
  return {
    format: delim === '	' ? 'tsv' : 'csv', map, rows: Object.keys(map).length,
    conflicts: conflicts.length, conflictSample: conflicts.slice(0, 5), skipped,
  };
}

/** 把 { 单位名: 作品名 } 压成「作品数组 + 序号」，比每个单位存一遍作品名省一个数量级 */
function packClassMap(map) {
  const count = {};
  Object.keys(map).forEach((n) => { count[map[n]] = (count[map[n]] || 0) + 1; });
  const works = Object.keys(count).sort((a, b) => {
    if (a === CLASS_UNKNOWN) return 1;
    if (b === CLASS_UNKNOWN) return -1;
    return count[b] - count[a] || a.localeCompare(b, 'zh');
  });
  const gidx = {};
  works.forEach((w, i) => { gidx[w] = i; });
  const packed = {};
  Object.keys(map).forEach((n) => { packed[n] = gidx[map[n]]; });
  return { works: works, map: packed, count: count };
}
