/* ====================== AI 分类（按作品归类） ====================== */
/* 内建分类只能靠条目名 / 章节标题里露出来的线索猜「作品」，书里没写就猜不出来。
   这里让副模型读一遍全部单位名、按作品分好，结果存进设置，与内建方式并存：
   classify.mode === 'ai' 时建索引就用这份表覆盖 work，'builtin' 时完全按老规矩。 */

const CLASS_LOG_MAX = 20;       // 解析记录留多少条
const CLASS_UNKNOWN = '未识别';
const CLASS_SYS = [
  '你是资料整理助手。用户会给你一份异世界 / 科幻背景的单位清单，每行一个单位名。',
  '请判断每个单位出自哪部作品、游戏、动漫、影视或设定集，并按作品归类。',
  '',
  '输出要求：',
  '1. 只输出一个 JSON 对象，不要任何解释，不要代码块围栏。',
  '2. 键是作品名，值是单位名数组。',
  '3. 每个单位必须出现且只出现一次，名字照抄，一个字都不要改。',
  '4. 判断不出来源的，放进「未识别」。',
  '5. 作品名用通行叫法（例如「战锤40K」「明日方舟」「碧蓝航线」「变形金刚」），不要写「某游戏」「动漫」这类泛称。',
  '6. 同一系列要合并，不要拆成「战锤40K」「战锤40K帝国」两条。',
  '7. 优先按世界观归属判断，而不是按单位类型（飞机、坦克）判断。',
].join('\n');

function classStore() {
  try {
    const S = readSettings();
    const c = S.classify && typeof S.classify === 'object' ? S.classify : {};
    return {
      mode: c.mode === 'ai' ? 'ai' : (c.mode === 'file' ? 'file' : 'builtin'),
      books: c.books && typeof c.books === 'object' ? c.books : {},
      // 文件导入的结果与 AI 解析各存一份：切来切去不用重跑，也不会互相覆盖
      files: c.files && typeof c.files === 'object' ? c.files : {},
      prompt: typeof c.prompt === 'string' ? c.prompt : '',
      logs: Array.isArray(c.logs) ? c.logs : [],
    };
  } catch (e) {
    return { mode: 'builtin', books: {}, files: {}, prompt: '', logs: [] };
  }
}

function writeClassStore(next) {
  const S = readSettings();
  S.classify = next;
  writeSettings(S);
}

/** 实际用的分类提示词：用户改过就用用户的，没改过用内置的 */
function classPrompt() {
  const p = classStore().prompt;
  return p && p.trim() ? p : CLASS_SYS;
}

/** 追加一条解析记录（最多留 20 条，老的自动挤掉） */
function classLogPush(entry) {
  try {
    const st = classStore();
    const logs = (st.logs || []).slice(0, CLASS_LOG_MAX - 1);
    logs.unshift(entry);
    st.logs = logs;
    writeClassStore(st);
  } catch(e){ swallow('noisy', '', e); }
}

/** 某本书的分类记录：{ at, model, count, works:[作品名], map:{ 单位名: 作品序号 } }
 *  kind 省略时按当前分类方式取：file → 文件导入那份，其余 → AI 解析那份 */
function classRecord(wb, kind) {
  const key = clean(wb);
  if (!key) return null;
  const st = classStore();
  const k = (kind === 'file' || (!kind && st.mode === 'file')) ? 'files' : 'books';
  const bag = k === 'files' ? st.files : st.books;
  const rec = bag[key];
  return rec && typeof rec === 'object' && Array.isArray(rec.works) && rec.map ? rec : null;
}

/** 把一条记录摊平成 { 单位名: 作品名 }；没有任何可用项返回 null */
function mapOfRecord(rec) {
  if (!rec) return null;
  const out = {};
  let n = 0;
  Object.keys(rec.map).forEach((name) => {
    const gi = rec.map[name];
    const w = typeof gi === 'number' ? rec.works[gi] : '';
    if (typeof w === 'string' && w) { out[name] = w; n++; }
  });
  return n ? out : null;
}

/** buildIndex 用的 { 单位名: 作品名 }；内建方式、或这本书没对应记录，返回 null */
function classMapFor(wb) {
  const st = classStore();
  if (st.mode === 'builtin') return null;
  return mapOfRecord(classRecord(wb, st.mode));
}

/**
 * v3.13.0：多本库的分类记录。
 *
 * 分类结果是按书名存的，所以合并库有两种情况：
 *   · 用户在合并后的库上跑过一次解析 —— 记录就以标签「甲 + 乙」为 key，直接用它；
 *   · 每本书各自解析过 —— 把各本记录拼起来：作品名取并集，
 *     单位名上的冲突按「先勾的书优先」定（与合并单位索引的规则一致）。
 */
function classRecordForList(list, kind) {
  const books = (list || []).map(clean).filter(Boolean);
  if (!books.length) return null;
  if (books.length === 1) return classRecord(books[0], kind);
  const merged = classRecord(books.join(' + '), kind);
  if (merged) return merged;
  const parts = books.map((b) => classRecord(b, kind)).filter(Boolean);
  if (!parts.length) return null;
  const works = [];
  const map = {};
  let at = 0;
  let model = '';
  parts.forEach((rec) => {
    Object.keys(rec.map).forEach((name) => {
      if (Object.prototype.hasOwnProperty.call(map, name)) return; // 先勾的已经定过
      const gi = rec.map[name];
      const w = typeof gi === 'number' ? rec.works[gi] : '';
      if (typeof w !== 'string' || !w) return;
      let i = works.indexOf(w);
      if (i < 0) { works.push(w); i = works.length - 1; }
      map[name] = i;
    });
    at = Math.max(at, Number(rec.at) || 0);
    if (!model && rec.model) model = String(rec.model);
  });
  // 有些作品名在记录里没挂到任何单位（例如被过滤掉的），作品数照样要算进去
  parts.forEach((rec) => {
    (rec.works || []).forEach((w) => {
      const name = typeof w === 'string' ? w : '';
      if (name && works.indexOf(name) < 0) works.push(name);
    });
  });
  if (!Object.keys(map).length) return null;
  return { at: at, model: model, works: works, map: map, merged: true, books: books.length };
}

/** buildIndex 用的合并映射；多本时按勾选顺序合并，同名先勾的优先 */
function classMapForList(list) {
  const st = classStore();
  if (st.mode === 'builtin') return null;
  return mapOfRecord(classRecordForList(list, st.mode));
}

/** 把模型返回的「作品 → 单位名数组」整理成 { 单位名: 作品名 }，只认清单里有的名字 */
function parseClassReply(obj, chunk) {
  const want = new Set(chunk);
  const map = {};
  // 一次发整本时，模型偶发多吐几个名字，别把控制台刷满
  let dropped = 0;
  const drop = (label, v) => {
    dropped++;
    if (dropped <= 5) console.warn('[招募书助手] AI 分类丢弃不认识的单位名：' + label + ' / ' + v);
  };
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) throw new Error('AI 返回的不是「作品→单位」对象');

  const put = (work, name) => {
    const w = clean(work);
    const n = clean(name);
    if (!w || !n) return;
    if (!want.has(n)) { drop(w, n); return; }
    if (!map[n]) map[n] = w;
  };
  Object.keys(obj).forEach((work) => {
    const v = obj[work];
    if (Array.isArray(v)) v.forEach((x) => put(work, typeof x === 'string' ? x : (x && x.name)));
  });
  return map;
}
