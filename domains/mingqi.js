/* ====================== 名器（世界书驱动） ======================
   与性奴淫纹同一套架构：谁身上有哪几件名器，决定这段描写里那个人是什么质地。
   区别只有一个——这里没有预设表。六类（屄 / 乳 / 口 / 后庭 / 臀 / 足）全部来自世界书：
   条目的类别认三处（comment 的「类别-名字」、comment 的「类别名器·名字」、正文的「分类：」行），
   名字认三处（comment 的尾巴、「名称：」行、首行的 <名字>），认不出的（比如规则条目）不进库。
   所以：
     - 库是**载入时**才有的东西，没载入时模块是空的，面板要先挑一本世界书载入；
     - 选择框的个数随书里实际出现了哪几类变化（1~6 个），每个框的条目数随那一类有几条变化；
     - 书留在内存里，选中的书名进全局设置（换聊天不用再选一次）；
     - 「谁身上是哪件」进聊天变量 `zb_mingqi`，每个聊天各一份。
   不吃 CREDITS、不占槽位、不参与数值与结算，也不写世界书。 */
const VAR_MINGQI = 'zb_mingqi';
const MINGQI_PEOPLE_MAX = 5;
const MINGQI_NAME_MAX = 24;
/* 六类的次序固定（需求给的顺序）：先看前穴，再乳、口、后庭、臀、足。 */
const MINGQI_CATS = ['屄', '乳', '口', '后庭', '臀', '足'];
/* 每类一句定位，空白时面板不显示。 */
const MINGQI_CAT_HINT = {
  '屄': '前穴的形制、内壁与容受',
  '乳': '双乳的形制与泌乳',
  '口': '口腔、舌与咽喉的构造',
  '后庭': '后穴的收束与容纳',
  '臀': '臀形、弹性与承力',
  '足': '足形、足弓与触感',
};
/* 书的类别写法不止一种：项目自己的书写「屄-白虎」，外面的名器书写「私处名器」「臀部名器」「口腔名器」。
   这里把各种写法折回六类；先认六类原名，再查别名。 */
const MINGQI_ALIAS = {};
[['屄', ['私处', '前穴', '阴部', '阴道', '女阴']],
  ['乳', ['胸部', '胸', '乳房', '双乳', '奶']],
  ['口', ['口腔', '嘴', '舌', '咽喉']],
  ['后庭', ['后穴', '肛', '肛门', '菊']],
  ['臀', ['臀部', '屁股']],
  ['足', ['足部', '脚', '足底', '足弓']]].forEach(function (row) {
  row[1].forEach(function (a) { MINGQI_ALIAS[a] = row[0]; });
});

/* 自动找书时认这个名字里的字样：用户的世界书就叫「AAA名器」。 */
const MINGQI_SIG = '名器';
const MINGQI_PICK_MAX = 6;

let MINGQI_DB = null;   /* { v, books, cats:[{key,hint,items:[{id,name,cat,body}]}], total, at } */
let MINGQI_MAP = {};    /* id → item，重建库时一起换掉 */
let MINGQI_BUSY = null; /* 正在载入的 promise，防连点把同一本读两遍 */

function mingqiDefault() {
  return { v: 1, act: 0, people: [{ id: 'p1', name: '', picks: {} }], at: 0 };
}

/* 把一处写死的类别文字折成六类之一：「后庭名器」→ 后庭、「臀部名器」→ 臀、「私处名器」→ 屄。
   末尾的「名器」「部 / 类 / 种」都去掉再查；折不出来就返回空串（这个条目就不进库）。 */
function mingqiCatKey(text) {
  let s = clean(text).split(/[，,。;；|｜/]/)[0].replace(/^[【\[（(]+|[】\]）)]+$/g, '');
  s = s.replace(/[\s·・.．_＿\-—:：]+$/g, '').replace(/名器$/, '');
  s = s.replace(/[部类种]$/, '');
  if (MINGQI_CATS.indexOf(s) >= 0) return s;
  return MINGQI_ALIAS[s] || '';
}

/* 正文里的名字：先认「名称：暖炉臀」，再认首行的 <暖炉臀>。 */
function mingqiTitleName(body) {
  const s = String(body == null ? '' : body).replace(/\r\n/g, '\n');
  const m = s.match(/^[\s#*>*【]*名称\s*[:：]\s*(.+)$/m);
  if (m) {
    const n = clean(m[1]).replace(/^[<【](.*)[>】]$/, '$1');
    if (n) return n;
  }
  const t = s.match(/^\s*<([^<>\n]{1,40})>\s*$/m);
  return t ? clean(t[1]) : '';
}

/* 类别与名字各认三处，因为书不止一种写法：
     - 项目自己的书：comment 写 `屄-白虎 (馒头穴)`，类别在第一个连字符之前；
     - 外面的名器书（如 _______AAA名器.json）：comment 写 `后庭名器·无忧乡`，类别在点号之前、末尾带「名器」；
     - 还有的书 comment 不规矩，类别只在正文的 `分类：臀部名器` 里，名字只在 `名称：暖炉臀` 或首行 `<暖炉臀>` 里。
   不能拿名字里有没有「口」来判断类别——`龙吞口` 这种名字会误命中。 */
function mingqiSplit(comment, content) {
  const s = clean(comment);
  const body = String(content == null ? '' : content).replace(/\r\n/g, '\n');
  if (/^(?:龙阳)?天柱/.test(s) || /<(?:phallus|semen|func|pillar)_/i.test(body)) return null;
  let key = '';
  let name = '';
  /* 一处：comment 的连字符 */
  const at = s.indexOf('-');
  if (at > 0) {
    const k = mingqiCatKey(s.slice(0, at));
    const n = clean(s.slice(at + 1));
    if (k && n) { key = k; name = n; }
  }
  /* 二处：comment 的点号（后庭名器·无忧乡 / 后庭名器｜无忧乡） */
  if (!key || !name) {
    const m = s.match(/^(.{1,10}?)\s*[·・.．|｜/]\s*(.+)$/);
    if (m) {
      const k = mingqiCatKey(m[1]);
      const n = clean(m[2]);
      if (k && n) { key = key || k; name = name || n; }
    }
  }
  /* 三处：正文的「分类：」行 */
  if (!key) {
    const m = body.match(/^[\s#*>【]*(?:分类|类别|类型)\s*[:：]\s*(.+)$/m);
    if (m) key = mingqiCatKey(m[1]);
  }
  if (!name) name = mingqiTitleName(body);
  /* 名字还认不出，就拿 comment 的尾巴兜底（`后庭名器·无忧乡` → 无忧乡）。 */
  if (!name) {
    const t = clean(s);
    const cut = t.match(/^.+?\s*[·・.．|｜/\-—]\s*(.+)$/);
    name = cut ? clean(cut[1]) : t;
  }
  if (!key || !name) return null;
  return { key: key, name: name };
}

/* 条目 id：世界书里的 uid 最稳；多本书一起载入时补上书的序号，免得两本的 uid 撞上。 */
function mingqiItemId(e, bi) {
  const u = (e && e.uid != null) ? String(e.uid) : 'x';
  return 'u' + u + (bi ? 'b' + bi : '');
}

/* 正文首行往往是条目名（世界书拿它当小标题），名字在列表里已经有了，去掉免得读两遍。 */
function mingqiBody(item) {
  const raw = String((item && item.body) || '').replace(/\r\n/g, '\n').trim();
  if (!raw) return '';
  const lines = raw.split('\n');
  const plain = lines[0].replace(/^[#*>\s]+/, '').replace(/\s+$/, '');
  const inner = plain.replace(/^【(.*)】$/, '$1').trim();
  const same = inner && item && item.name && (inner === item.name || plain === item.name);
  /* 首行也可能只是尖括号包着的名字（书里常拿它当小标题），名字与 comment 的写法不一定逐字相同，
     所以这里多看一条：整行就是 <……> 的，一律当标题去掉。 */
  const title = /^<[^<>]{1,40}>$/.test(plain);
  if (same || title) lines.shift();
  return lines.join('\n').trim();
}

/* 面板一件只摆两样：名称（卡片标题）+ 构造特征。构造特征就是正文里那一段，别的段不进来：
     - 新书：`名称：…` / `分类：…` / 空行 / `一、构造特征`（`形态：…` `动态：…`）/ 空行 / `二、体感体验` / `三、描写方向`；
     - 老书：`【名器：…】` / `特征：` / `- 外观：…` `- 构造：…` `- 体验：…` / 空行 / `【简介】…`，
       其中「体验」那行对应新书的体感体验，不算构造特征。
   两种版式都切成「一行的行、段内的行」，换行原样留着（面板用 pre-line 摆），不压成一行。 */
function mingqiTrait(item) {
  const raw = mingqiBody(item);
  if (!raw) return '';
  const lines = raw.split('\n');
  const head = /^(?:[一二三四五六七八九十]+[、.．]\s*)?构造特征[:：]?$/;
  /* 一、构造特征 起头的新版式：遇到下一个大标题（二、…）、【…】、简介/体感/描写就收。 */
  let at = -1;
  for (let i = 0; i < lines.length; i += 1) {
    if (head.test(String(lines[i]).trim())) { at = i + 1; break; }
  }
  if (at >= 0) {
    const out = [];
    for (let i = at; i < lines.length; i += 1) {
      const s = String(lines[i]).replace(/\s+$/, '');
      const t = s.trim();
      if (!t) { out.push(''); continue; }
      if (/^[一二三四五六七八九十]+[、.．]/.test(t) || /^【/.test(t) || /^<\/?[^<>]{1,40}>$/.test(t)
        || /^(简介|体感体验|描写方向)[:：]/.test(t)) break;
      out.push(s.replace(/^[-*·]\s*/, ''));
    }
    return out.join('\n').replace(/^\n+|\n+$/g, '');
  }
  /* `特征：` 下挂三条的老版式：只要外观与构造，体验那行留给体感。 */
  const keep = [];
  let sec = false;
  lines.forEach(function (line) {
    const s = String(line).replace(/\s+$/, '').trim();
    if (!s) return;
    if (/^(特征|构造特征)[:：]?$/.test(s)) { sec = true; return; }
    if (/^【/.test(s) || /^<\/?[^<>]{1,40}>$/.test(s) || /^(简介|名称|分类)[:：]/.test(s)) { sec = false; return; }
    if (!sec) return;
    const body = s.replace(/^[-*·]\s*/, '');
    if (/^体验[:：]/.test(body)) return;
    keep.push(body);
  });
  return keep.join('\n');
}

/* 条目的版式是固定的：名字、`【名器：…】`、`特征：` + `- 外观/构造/体验：…`、末尾 `【简介】一句话`。
   面板只摆「名称 + 构造特征」两样（简介下线），剩下的正文留给转录用，所以在这里把它拆开。 */
function mingqiParse(item) {
  const raw = mingqiBody(item);
  const lines = raw ? raw.split('\n') : [];
  let brief = '';
  const feat = [];
  lines.forEach(function (line) {
    const s = String(line).replace(/\s+$/, '').trim();
    if (!s) return;
    const m = s.match(/^【简介】\s*(.*)$/) || s.match(/^简介[:：]\s*(.*)$/);
    if (m) { if (!brief) brief = clean(m[1]); return; }
    if (/^【名器[:：]/.test(s)) return;
    if (/^(特征|构造|外观|名器)[:：]?$/.test(s)) return;
    /* 外面那套书的条目头（名称 / 分类 / <名字>）不是正文，压进特征只会变成噪声。 */
    if (/^(名称|分类|类别|类型)[:：]/.test(s) || /^<[^<>]{1,40}>$/.test(s)) return;
    feat.push(s.replace(/^[-*·]\s*/, ''));
  });
  const trait = mingqiTrait(item);
  /* 没有「简介」那行的书（外面那套），简介就取构造特征的第一行，别退成「一、构造特征」这种标题。 */
  if (!brief) brief = clean(String(trait || '').split('\n')[0] || (feat[0] || '')).slice(0, 24);
  return { brief: brief, feat: feat.join('\n'), trait: trait };
}

/* 把读到的几本书拼成一个库。分类按 order 次序出，空类直接不出现（框数因此随书变化）。 */
function mingqiBuild(perBook) {
  const cats = MINGQI_CATS.map(function (k) {
    return { key: k, hint: MINGQI_CAT_HINT[k] || '', items: [] };
  });
  const by = {};
  cats.forEach(function (c) { by[c.key] = c; });
  const map = {};
  const seen = {};
  const many = perBook.length > 1;
  perBook.forEach(function (row, bi) {
    const list = row && row.list ? row.list : [];
    const bookName = (row && row.book) || '';
    list.forEach(function (e) {
      const cut = mingqiSplit(e && e.name, e && e.content);
      if (!cut) return;
      const id = mingqiItemId(e, many ? bi + 1 : 0);
      if (seen[id]) return;
      seen[id] = 1;
      /* 关着的条目也进库（v4.6.0）：面板要能把它摆出来再点开。
         过滤掉就成了「全关之后一件也选不了」，而全关正是默认状态。 */
      const it = {
        id: id,
        uid: e.uid,
        name: cut.name,
        cat: cut.key,
        book: bookName,
        off: e.enabled === false,
        body: String(e.content == null ? '' : e.content),
      };
      by[cut.key].items.push(it);
      map[id] = it;
    });
  });
  const used = cats.filter(function (c) { return c.items.length; });
  let total = 0;
  used.forEach(function (c) { total += c.items.length; });
  const books = [];
  perBook.forEach(function (r) { const n = clean(r && r.book); if (n && books.indexOf(n) < 0) books.push(n); });
  return { v: 1, books: books, cats: used, total: total, at: Date.now(), map: map };
}

function mingqiFind(id) {
  const k = clean(id);
  return (k && MINGQI_MAP[k]) ? MINGQI_MAP[k] : null;
}

function mingqiCleanPicks(raw) {
  const out = {};
  if (!raw || typeof raw !== 'object') return out;
  MINGQI_CATS.forEach(function (k) {
    const v = raw[k];
    const list = Array.isArray(v) ? v : (v ? [v] : []);
    const keep = [];
    list.slice(0, MINGQI_PICK_MAX).forEach(function (x) {
      const s = clean(x);
      if (s && keep.indexOf(s) < 0) keep.push(s);
    });
    if (keep.length) out[k] = keep;
  });
  return out;
}

function mingqiRead() {
  const p = mingqiDefault();
  let raw = null;
  try { raw = getVariables({ type: 'chat' })[VAR_MINGQI]; } catch (e) { raw = null; }
  if (!raw || typeof raw !== 'object') return p;
  const rows = Array.isArray(raw.people) ? raw.people.slice(0, MINGQI_PEOPLE_MAX) : [];
  const kept = [];
  const used = {};
  rows.forEach(function (row) {
    if (!row || typeof row !== 'object') return;
    let id = clean(row.id);
    if (!id || used[id]) {
      let n = 1;
      while (used['p' + n]) n += 1;
      id = 'p' + n;
    }
    used[id] = 1;
    kept.push({
      id: id,
      name: String(row.name == null ? '' : row.name).replace(/\s+/g, ' ').trim().slice(0, MINGQI_NAME_MAX),
      picks: mingqiCleanPicks(row.picks),
    });
  });
  if (kept.length) p.people = kept;
  const act = Math.floor(Number(raw.act));
  p.act = (act >= 0 && act < p.people.length) ? act : 0;
  p.at = Number(raw.at) || 0;
  return p;
}

function mingqiWrite(p) { setVar('chat', VAR_MINGQI, p); }

/* ====================== 世界书开关（v4.6.0） ======================
   面板上勾一件名器，就等于把那一条世界书打开；取消就关掉。打开的一律设成
   蓝灯（strategy.type = 'constant'），这样它不靠关键词、只要启用就注入。

   两件事绕不过去，先说清楚：
   1. 世界书的启用状态是「书级全局」的，所有聊天共用一份，所以「按聊天」这件事
      只能靠每次变化时重写一遍书来维持——切聊天、勾选变化各写一次。
   2. 「关」和「蓝灯」是两个字段：关着 + 蓝灯 = 平时不注入，一旦打开就无条件注入。
      全关时书里就是 194 条「关着 + 蓝灯」，这也是这套设计的默认状态。

   写书只碰库里的名器条目（按 uid 认），同一本书里别的条目一个字段都不动——
   尤其那条「名器隐形描写绝对协议」，它是写作规则，不该被这里连坐。 */

/* 库里所有名器条目按书归类：{ 书: { uid: 1 } } */
function mingqiByBook() {
  const out = {};
  if (!MINGQI_DB) return out;
  MINGQI_DB.cats.forEach(function (c) {
    c.items.forEach(function (it) {
      const b = clean(it.book);
      if (!b || it.uid == null) return;
      if (!out[b]) out[b] = {};
      out[b][it.uid] = 1;
    });
  });
  return out;
}

/* 这个聊天里勾中的条目：{ 书: { uid: 1 } }。所有人一起算——摘要里出现的都得开着。 */
function mingqiWanted(p) {
  const out = {};
  const bag = p || mingqiRead();
  (bag && bag.people ? bag.people : []).forEach(function (who) {
    MINGQI_CATS.forEach(function (cat) {
      mingqiPickedCat(who, cat).forEach(function (it) {
        const b = clean(it.book);
        if (!b || it.uid == null) return;
        if (!out[b]) out[b] = {};
        out[b][it.uid] = 1;
      });
    });
  });
  return out;
}

/* 写书的统一入口在 custom-wb.js（customWbWriter），此处保留别名兼容旧引用。 */
function mingqiWriter() {
  return customWbWriter();
}

/* 按勾选重写书。opts.allOff 就是「全部关掉」，此时谁都不开。 */
async function mingqiSync(opts) {
  return customWbSyncDomain(opts, function () {
    try { return readSettings().mingqiAuto !== false; } catch (e) { return false; }
  }, mingqiByBook, mingqiWanted, '名器');
}

/* 连点几下勾选不该写几遍书，攒 260ms 一次。 */
let MINGQI_SYNC_T = 0;
function mingqiSyncSoon(opts) {
  try { if (MINGQI_SYNC_T) clearTimeout(MINGQI_SYNC_T); } catch (e) { MINGQI_SYNC_T = 0; }
  MINGQI_SYNC_T = setTimeout(function () {
    MINGQI_SYNC_T = 0;
    try {
      const p = mingqiSync(opts || {});
      if (p && typeof p.catch === 'function') p.catch(function (e) { swallow('noisy', '同步世界书开关', e); });
    } catch (e) { swallow('noisy', '同步世界书开关', e); }
  }, 260);
  return { ok: true, queued: true };
}


/* 一位身上某一类选中的名器，按选择次序；库里已经没有的（换了书）当作没选。 */
function mingqiPickedCat(who, cat) {
  const out = [];
  if (!who || !who.picks) return out;
  const list = who.picks[cat];
  if (!Array.isArray(list)) return out;
  list.forEach(function (id) {
    const it = mingqiFind(id);
    if (it && it.cat === cat) out.push(it);
  });
  return out;
}

/* 一位身上选中的名器，按六类次序排 */
function mingqiPicked(p, person) {
  const who = person || (p && p.people ? p.people[p.act] || p.people[0] : null);
  const out = [];
  if (!who || !who.picks) return out;
  MINGQI_CATS.forEach(function (k) {
    mingqiPickedCat(who, k).forEach(function (it) { out.push(it); });
  });
  return out;
}

/* 只有「填了名字、也选了至少一件」的人才算数：空名字进摘要只会写出一句「的名器」。 */
function mingqiNamed(p) {
  return (p && p.people ? p.people : []).filter(function (x) {
    return !!(x.name && mingqiPicked(p, x).length);
  });
}

function mingqiReady(p) { return !!(p && mingqiNamed(p).length); }

function mingqiWhy(p) {
  if (!MINGQI_DB) return '尚未载入名器数据库：请前往「结算校验 → 名器数据库」勾选并载入全局世界书。';
  if (!p || !p.people || !p.people.length) return '请先添加受器目标。';
  const noName = p.people.filter(function (x) { return !x.name; }).length;
  const noPick = p.people.filter(function (x) { return x.name && !mingqiPicked(p, x).length; }).length;
  if (!noName && !noPick) return '尚未选定任何名器条目。';
  const miss = [];
  if (noName) miss.push(noName + ' 位受器者尚未命名');
  if (noPick) miss.push(noPick + ' 位已命名目标尚未选定名器');
  return '待补全配置：' + miss.join('；') + '。';
}

/* 每个人一行：女A的名器：屄-白虎 (馒头穴),乳-… */
function mingqiLines(p) {
  return mingqiNamed(p).map(function (x) {
    return x.name + '的名器：' + mingqiPicked(p, x).map(function (d) { return d.cat + '-' + d.name; }).join(',');
  });
}

/* 去重后按「第一次出现在谁身上」的次序：先出现先写，后面的人再选同一件不再重复。 */
function mingqiUniq(p) {
  const seen = {};
  const out = [];
  mingqiNamed(p).forEach(function (x) {
    mingqiPicked(p, x).forEach(function (d) {
      if (seen[d.id]) return;
      seen[d.id] = 1;
      out.push(d);
    });
  });
  return out;
}

function mingqiDbInfo() {
  if (!MINGQI_DB) return { loaded: false, books: [], total: 0, cats: [] };
  return {
    loaded: true,
    books: MINGQI_DB.books.slice(),
    total: MINGQI_DB.total,
    cats: MINGQI_DB.cats.map(function (c) { return { key: c.key, count: c.items.length }; }),
  };
}

function mingqiState() {
  const p = mingqiRead();
  const actP = p.people[p.act] || p.people[0] || { id: '', name: '', picks: {} };
  const db = MINGQI_DB;
  const cats = (db ? db.cats : []).map(function (c) {
    const got = mingqiPickedCat(actP, c.key);
    const gotIds = got.map(function (d) { return d.id; });
    return {
      key: c.key,
      hint: c.hint || '',
      count: c.items.length,
      picks: got.map(function (d) { return d.id; }),
      pickNames: got.map(function (d) { return d.name; }),
      items: c.items.map(function (x) { return { id: x.id, name: x.name, brief: mingqiParse(x).brief, off: !!x.off && gotIds.indexOf(x.id) < 0 }; }),
    };
  });
  const uniq = mingqiUniq(p);
  const on = mingqiReady(p);
  let totalPicks = 0;
  const anyPicked = {};
  p.people.forEach(function (x) {
    const got = mingqiPicked(p, x);
    totalPicks += got.length;
    got.forEach(function (d) { anyPicked[d.id] = 1; });
  });
  const out = {
    on: on,
    loaded: !!db,
    books: db ? db.books.slice() : [],
    total: db ? db.total : 0,
    catCount: cats.length,
    /* v4.6.0：条目开关——面板据此画「关」标记与那个勾选项 */
    wbAuto: (function () { try { return readSettings().mingqiAuto !== false; } catch (e) { return false; } })(),
    offCount: (db ? db.cats.reduce(function (a, c) { return a + c.items.filter(function (x) { return x.off; }).length; }, 0) : 0),
    act: p.act,
    actId: actP.id || '',
    actName: actP.name || '',
    max: MINGQI_PEOPLE_MAX,
    nameMax: MINGQI_NAME_MAX,
    count: p.people.length,
    totalPicks: totalPicks,
    people: p.people.map(function (x, i) {
      const got = mingqiPicked(p, x);
      return {
        id: x.id,
        name: x.name,
        picks: x.picks ? Object.assign({}, x.picks) : {},
        pickNames: got.map(function (d) { return d.cat + '-' + d.name; }),
        pickCount: got.length,
        act: i === p.act,
        on: !!(x.name && got.length),
      };
    }),
    cats: cats,
    lines: mingqiLines(p),
    uniq: uniq.map(function (d) {
      const pa = mingqiParse(d);
      return { id: d.id, name: d.cat + '-' + d.name, cat: d.cat, brief: pa.brief, feat: pa.feat, trait: pa.trait, off: !!d.off && !anyPicked[d.id] };
    }),
    at: p.at,
  };
  out.why = on ? '' : mingqiWhy(p);
  return out;
}

/* 面板上的每一件事都落成一个动作：选人、加人、去掉人、改名、六类各选一件、清零。 */
function mingqiTouch(p) { if (mingqiReady(p) && !p.at) p.at = Date.now(); p.v = 1; }

/* 面板传空 id = 对当前选中的那一位动手。 */
function mingqiPersonAt(p, id) {
  const k = clean(id);
  if (k) {
    for (let i = 0; i < p.people.length; i += 1) if (p.people[i].id === k) return p.people[i];
    return null;
  }
  return p.people[p.act] || p.people[0] || null;
}

function mingqiAct(i) {
  const p = mingqiRead();
  const n = Math.floor(Number(i));
  if (!(n >= 0 && n < p.people.length)) return { ok: false, msg: '没有这一位' };
  p.act = n;
  mingqiWrite(p);
  return { ok: true, state: mingqiState() };
}

function mingqiAdd() {
  const p = mingqiRead();
  if (p.people.length >= MINGQI_PEOPLE_MAX) return { ok: false, msg: '最多 ' + MINGQI_PEOPLE_MAX + ' 个人' };
  const used = {};
  p.people.forEach(function (x) { used[x.id] = 1; });
  let n = 1;
  while (used['p' + n]) n += 1;
  p.people.push({ id: 'p' + n, name: '', picks: {} });
  p.act = p.people.length - 1;
  mingqiWrite(p);
  return { ok: true, state: mingqiState() };
}

function mingqiDel(id) {
  const p = mingqiRead();
  if (p.people.length <= 1) return { ok: false, msg: '至少留一个人' };
  const who = mingqiPersonAt(p, id);
  if (!who) return { ok: false, msg: '没有这一位' };
  p.people = p.people.filter(function (x) { return x.id !== who.id; });
  if (p.act >= p.people.length) p.act = p.people.length - 1;
  mingqiWrite(p);
  return { ok: true, state: mingqiState() };
}

function mingqiName(id, text) {
  const p = mingqiRead();
  const who = mingqiPersonAt(p, id);
  if (!who) return { ok: false, msg: '没有这一位' };
  who.name = String(text == null ? '' : text).replace(/\s+/g, ' ').trim().slice(0, MINGQI_NAME_MAX);
  mingqiTouch(p);
  mingqiWrite(p);
  return { ok: true, state: mingqiState() };
}

/* cat 是六类之一，item 是库里的条目 id；item 空串 = 这一类清空。
   一类可以选多件（悬浮窗里多选），所以这里是「整类设为这一件」。 */
function mingqiPick(id, cat, item) {
  const p = mingqiRead();
  const who = mingqiPersonAt(p, id);
  if (!who) return { ok: false, msg: '没有这一位' };
  const key = clean(cat);
  if (MINGQI_CATS.indexOf(key) < 0) return { ok: false, msg: '没有这一类名器' };
  const v = clean(item);
  if (!v) {
    delete who.picks[key];
  } else {
    const d = mingqiFind(v);
    if (!d) return { ok: false, msg: '库里没有这件名器' };
    if (d.cat !== key) return { ok: false, msg: '这件不属于「' + key + '」' };
    who.picks[key] = [d.id];
  }
  mingqiTouch(p);
  mingqiWrite(p);
  return { ok: true, key: key, item: v, state: mingqiState() };
}

/* 悬浮窗里点一下：这一类里加上或去掉这一件。 */
function mingqiToggle(id, cat, item) {
  const p = mingqiRead();
  const who = mingqiPersonAt(p, id);
  if (!who) return { ok: false, msg: '没有这一位' };
  const key = clean(cat);
  if (MINGQI_CATS.indexOf(key) < 0) return { ok: false, msg: '没有这一类名器' };
  const d = mingqiFind(item);
  if (!d) return { ok: false, msg: '库里没有这件名器' };
  if (d.cat !== key) return { ok: false, msg: '这件不属于「' + key + '」' };
  const list = Array.isArray(who.picks[key]) ? who.picks[key].slice() : [];
  const at = list.indexOf(d.id);
  let on = true;
  if (at >= 0) { list.splice(at, 1); on = false; }
  else {
    if (list.length >= MINGQI_PICK_MAX) return { ok: false, msg: '「' + key + '」最多选 ' + MINGQI_PICK_MAX + ' 件' };
    list.push(d.id);
  }
  if (list.length) who.picks[key] = list; else delete who.picks[key];
  mingqiTouch(p);
  mingqiWrite(p);
  return { ok: true, key: key, item: d.id, on: on, state: mingqiState() };
}

/* 悬浮窗里的一屏：这一类的全部条目，只带「名称 / 构造特征」（简介 v4.4.1 起不摆）。 */
function mingqiCards(cat) {
  const key = clean(cat);
  if (!MINGQI_DB || MINGQI_CATS.indexOf(key) < 0) return [];
  const c = MINGQI_DB.cats.filter(function (x) { return x.key === key; })[0];
  if (!c) return [];
  const bag = mingqiRead();
  const gotIds = mingqiPickedCat(bag.people[bag.act] || { picks: {} }, key).map(function (d) { return d.id; });
  return c.items.map(function (x) {
    const pa = mingqiParse(x);
    return { id: x.id, name: x.name, cat: key, brief: pa.brief, feat: pa.feat, trait: pa.trait, off: !!x.off && gotIds.indexOf(x.id) < 0 };
  });
}

/* 清空某一位的选择，人留着；带 cat 就只清这一类。 */
function mingqiClear(id, cat) {
  const p = mingqiRead();
  const who = mingqiPersonAt(p, id);
  if (!who) return { ok: false, msg: '没有这一位' };
  const key = clean(cat);
  if (key) {
    if (MINGQI_CATS.indexOf(key) < 0) return { ok: false, msg: '没有这一类名器' };
    delete who.picks[key];
  } else {
    who.picks = {};
  }
  mingqiTouch(p);
  mingqiWrite(p);
  return { ok: true, state: mingqiState() };
}

/* 清零清的是人和选择；书是库，不算数据，留着。 */
function mingqiReset() {
  const p = mingqiDefault();
  mingqiWrite(p);
  return { ok: true, state: mingqiState() };
}

/* 转录：先给每人一行分配，再按首次出现的次序把每件的正文铺开。 */
function mingqiNarrate() {
  const p = mingqiRead();
  if (!mingqiReady(p)) return '';
  const bits = [];
  mingqiLines(p).forEach(function (s) { bits.push(s); });
  const uniq = mingqiUniq(p);
  if (uniq.length) bits.push('');
  uniq.forEach(function (d) {
    bits.push('【' + d.cat + '-' + d.name + '】');
    const body = mingqiBody(d);
    if (body) bits.push(body);
  });
  return bits.join('\n');
}

/* 结算摘要里的一段：只写人数、分配和名称，条目里的设定正文不进摘要（v4.4.0）。 */
function briefMingqiPart() {
  let p = null;
  try { p = mingqiRead(); } catch (e) { return []; }
  if (!mingqiReady(p)) return [];
  const uniq = mingqiUniq(p);
  const out = ['【名器】' + mingqiNamed(p).length + ' 人、' + uniq.length + ' 件'];
  mingqiLines(p).forEach(function (s) { out.push('- ' + s); });
  return [out.join('\n')];
}

/* 候选书：共用「个人定制共用世界书读取口」的全局世界书列表（仅收已挂全局）。 */
function mingqiBookCands() {
  return customWbCands();
}

/* 由共用读取口一次性读入的书页建库；仅当本域确有条目且需要同步时排队写回开关。 */
function mingqiIngest(perBook, doSync) {
  const db = mingqiBuild(perBook || []);
  MINGQI_DB = db;
  MINGQI_MAP = db.map;
  if (doSync && db.total) mingqiSyncSoon({});
  return mingqiDbInfo();
}

/* 载入：走共用读取口读完勾选的全局书，同时同步建库。 */
async function mingqiLoad(names) {
  const r = await customWbLoad(names, { syncScope: 'mingqi' });
  if (!r || !r.ok) return r;
  return { ok: true, db: mingqiDbInfo(), state: mingqiState(), tips: r.tips };
}

/* 进模块时调一次：有缓存就用缓存；没缓存或强制重读时走共用读取口。 */
async function mingqiEnsure(opts) {
  const force = !!(opts && opts.force);
  if (!force && MINGQI_DB) {
    const needAuto = typeof customWbNeedsRefresh === 'function' && customWbNeedsRefresh(MINGQI_DB.books);
    if (!needAuto) return { ok: true, cached: true, db: mingqiDbInfo(), state: mingqiState() };
  }
  const r = await customWbEnsure({ force: force, syncScope: 'mingqi' });
  if (!r || !r.ok) return { ok: false, msg: (r && r.msg) || '尚未载入个人定制世界书', need: !!(r && r.need), state: mingqiState() };
  return { ok: true, cached: !!r.cached, db: mingqiDbInfo(), state: mingqiState() };
}

const mingqiApi = {
  state: mingqiState,
  db: mingqiDbInfo,
  books: mingqiBookCands,
  load: mingqiLoad,
  ensure: mingqiEnsure,
  catList: function () { return MINGQI_CATS.slice(); },
  act: mingqiAct,
  add: mingqiAdd,
  del: mingqiDel,
  name: mingqiName,
  pick: mingqiPick,
  toggle: mingqiToggle,
  cards: mingqiCards,
  clear: mingqiClear,
  reset: mingqiReset,
  narrate: mingqiNarrate,
  fill: function (text) { return fillBox(text); },
  /* v4.6.0：世界书条目开关 */
  sync: mingqiSync,
  syncSoon: mingqiSyncSoon,
  allOff: function () { return mingqiSync({ allOff: true, force: true }); },
  auto: function (v) {
    if (v === undefined) { try { return readSettings().mingqiAuto !== false; } catch (e) { return false; } }
    try {
      const S = readSettings();
      S.mingqiAuto = !!v;
      writeSettings(S);
    } catch (e) { swallow('invariant', '读写聊天变量', e); }
    return !!v;
  },
};
