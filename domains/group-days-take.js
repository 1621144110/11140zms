/* ---------- 集团系统扩展：剧情天数结算 (A) + 口令即时提取 (C) + 剧情兜底扣库 (D) ----------
 * 放在 domains/group-wb-prod.js 之后加载，包装：
 *   - parseGroupPlan   : 解析 days（本回合剧情经过天数）与 take（剧情消耗/提取列表）
 *   - groupSystemTextRaw: 追加 days 与 take 输出规矩
 *   - groupCtxText     : 附带本回合已通过口令扣库的防重清单
 *   - groupTurn        : 按 days 缩放日产能（支持 0 / 小数 / 多天），并执行 take 兜底扣库
 * 同时挂接 MESSAGE_SENT 事件：玩家在输入框发送「提取 XXX XX公斤」等口令时即时扣减仓库，
 * 并支持同量纲自动单位换算（克/两/斤/公斤/磅/吨、毫升/升/立方米、毫米/厘米/米/公里、电力、数据等）。
 */

const GROUP_CMD_TAKE_TTL = 10 * 60 * 1000;
let _groupLastUserTakeKey = '';
let _groupCmdTakenBuf = [];   // [{ mat, n, unit, ts }] 本回合口令已扣记录，防止副模型重复扣

function _groupPruneCmdBuf() {
  const now = Date.now();
  _groupCmdTakenBuf = _groupCmdTakenBuf.filter(function (x) {
    return x && (now - (Number(x.ts) || 0)) < GROUP_CMD_TAKE_TTL;
  });
}

function _groupParseNum(numStr, mulStr) {
  if (typeof _parseProdScaledNum === 'function') return _parseProdScaledNum(numStr, mulStr);
  const v = Number(String(numStr || '').replace(/[,，\s]/g, ''));
  if (!isFinite(v) || v <= 0) return 0;
  if (mulStr === '亿') return v * 1e8;
  if (mulStr === '万') return v * 1e4;
  if (mulStr === '千') return v * 1e3;
  return v;
}

/* ---------- 同量纲单位换算 ---------- */
const GROUP_UNIT_DIM = {
  // 质量（基准：克）
  '毫克': { d: 'mass', f: 1e-3 }, 'mg': { d: 'mass', f: 1e-3 },
  '克': { d: 'mass', f: 1 }, 'g': { d: 'mass', f: 1 },
  '两': { d: 'mass', f: 50 },
  '斤': { d: 'mass', f: 500 }, '市斤': { d: 'mass', f: 500 },
  '磅': { d: 'mass', f: 453.59237 }, 'lb': { d: 'mass', f: 453.59237 }, 'lbs': { d: 'mass', f: 453.59237 },
  '公斤': { d: 'mass', f: 1e3 }, '千克': { d: 'mass', f: 1e3 }, 'kg': { d: 'mass', f: 1e3 },
  '吨': { d: 'mass', f: 1e6 }, '公吨': { d: 'mass', f: 1e6 }, 't': { d: 'mass', f: 1e6 }, 'ton': { d: 'mass', f: 1e6 }, 'tons': { d: 'mass', f: 1e6 },
  '千吨': { d: 'mass', f: 1e9 }, 'kt': { d: 'mass', f: 1e9 },
  '万吨': { d: 'mass', f: 1e10 },
  // 体积（基准：毫升）
  '毫升': { d: 'vol', f: 1 }, 'ml': { d: 'vol', f: 1 },
  '升': { d: 'vol', f: 1e3 }, '公升': { d: 'vol', f: 1e3 }, 'l': { d: 'vol', f: 1e3 },
  '立方米': { d: 'vol', f: 1e6 }, '方': { d: 'vol', f: 1e6 }, '立方': { d: 'vol', f: 1e6 }, 'm3': { d: 'vol', f: 1e6 }, 'm³': { d: 'vol', f: 1e6 },
  // 长度（基准：毫米）
  '毫米': { d: 'len', f: 1 }, 'mm': { d: 'len', f: 1 },
  '厘米': { d: 'len', f: 10 }, 'cm': { d: 'len', f: 10 },
  '米': { d: 'len', f: 1e3 }, 'm': { d: 'len', f: 1e3 },
  '公里': { d: 'len', f: 1e6 }, '千米': { d: 'len', f: 1e6 }, 'km': { d: 'len', f: 1e6 },
  // 电力（基准：度 / kWh）
  '度': { d: 'energy', f: 1 }, '千瓦时': { d: 'energy', f: 1 }, 'kwh': { d: 'energy', f: 1 },
  '兆瓦时': { d: 'energy', f: 1e3 }, 'mwh': { d: 'energy', f: 1e3 },
  '吉瓦时': { d: 'energy', f: 1e6 }, 'gwh': { d: 'energy', f: 1e6 },
  // 数据（基准：GB）
  'gb': { d: 'data', f: 1 },
  'tb': { d: 'data', f: 1e3 },
  'pb': { d: 'data', f: 1e6 },
  'eb': { d: 'data', f: 1e9 }, '艾字节': { d: 'data', f: 1e9 },
};

function _groupNormUnit(u) {
  return clean(u || '').toLowerCase();
}

/**
 * 将 val（单位 fromUnit）换算到仓库目标单位 toUnit。
 * 返回 { n, converted }：同量纲时自动换算并保留最多 6 位小数；无法换算或同单位时原样返回。
 */
function groupConvertUnit(val, fromUnit, toUnit) {
  const num = Number(val);
  if (!isFinite(num) || num <= 0) return { n: 0, converted: false };
  const fu = _groupNormUnit(fromUnit);
  const tu = _groupNormUnit(toUnit);
  if (!fu || !tu || fu === tu) return { n: num, converted: false };
  const a = GROUP_UNIT_DIM[fu];
  const b = GROUP_UNIT_DIM[tu];
  if (!a || !b || a.d !== b.d) return { n: num, converted: false };
  const out = Math.round((num * a.f / b.f) * 1e6) / 1e6;
  return { n: out, converted: out !== num };
}

function _groupFmtPrecise(n) {
  const v = Number(n) || 0;
  if (v > 0 && v < 0.01) return String(Math.round(v * 1e6) / 1e6);
  return fmtQty(v);
}

/**
 * 在集团仓库 g.store 里查找物资键名：
 *   1) 精确同名
 *   2) 去空白与常见标点后精确匹配
 *   3) 唯一子串包含匹配（如「线香」命中「精制安神线香与供灯蜡烛」）
 */
function groupMatchStoreMat(g, rawName) {
  const store = (g && g.store) || {};
  const keys = Object.keys(store).filter(function (k) { return store[k] && Number(store[k].n) > 0; });
  const q = clean(rawName);
  if (!q || !keys.length) return '';
  if (store[q] && Number(store[q].n) > 0) return q;

  const norm = function (s) { return String(s || '').replace(/[\s·\-_—–、，,。；;：:（）()【】\[\]「」『』《》]/g, '').toLowerCase(); };
  const nq = norm(q);
  if (!nq) return '';

  const exact = keys.find(function (k) { return norm(k) === nq; });
  if (exact) return exact;

  // 双向子串匹配：仅在唯一命中时自动采用，避免误扣
  const subHits = keys.filter(function (k) {
    const nk = norm(k);
    return nk.indexOf(nq) >= 0 || (nq.length >= 2 && nq.indexOf(nk) >= 0);
  });
  if (subHits.length === 1) return subHits[0];
  return '';
}

/**
 * 执行一笔或多笔仓库提取（方案 C 口令即时提取 & 方案 D 副模型兜底扣库共用）。
 * opt:
 *   - source: 'cmd' | 'ai'
 *   - clampToStock: true 时库存不足按现有存量扣完（副模型兜底）；false 时拦截报错（玩家口令）
 */
function groupApplyTakeList(list, opt) {
  const o = opt || {};
  const src = o.source || 'cmd';
  const clampToStock = !!o.clampToStock;
  const arr = Array.isArray(list) ? list : [];
  if (!arr.length) return { ok: true, taken: [], errors: [], skippedDup: [] };

  const g = readGroup();
  const taken = [];
  const errors = [];
  const skippedDup = [];
  _groupPruneCmdBuf();

  arr.forEach(function (it) {
    if (!it || typeof it !== 'object') return;
    const rawMat = clean(it.mat || it.name || it.material || '');
    const rawWant = Number(it.n);
    const reqUnit = clean(it.unit || '');
    if (!rawMat || !isFinite(rawWant) || rawWant <= 0) return;

    const key = groupMatchStoreMat(g, rawMat);
    if (!key) {
      errors.push({ mat: rawMat, want: rawWant, msg: '仓库里没有「' + rawMat + '」' });
      return;
    }

    const rec = g.store[key];
    const have = rec ? Math.max(0, Number(rec.n) || 0) : 0;
    const storeUnit = (rec && rec.u) || reqUnit;

    // 同量纲单位自动换算（例：提取 10 公斤，仓库单位为吨 -> 0.01 吨）
    const conv = groupConvertUnit(rawWant, reqUnit, storeUnit);
    const want = conv.n;
    if (!(want > 0)) return;

    // 方案 D 幂等防重：若本回合口令刚刚扣过同名且换算后数量接近的物资，跳过不重复扣
    if (src === 'ai') {
      const dupIdx = _groupCmdTakenBuf.findIndex(function (b) {
        return b.mat === key && Math.abs(b.n - want) <= Math.max(1e-6, want * 0.05);
      });
      if (dupIdx >= 0) {
        skippedDup.push({ mat: key, n: want });
        return;
      }
    }

    if (!(have > 0)) {
      errors.push({ mat: key, want: want, msg: '仓库里「' + key + '」已空' });
      return;
    }
    if (want > have && !clampToStock) {
      errors.push({
        mat: key, want: want, have: have, unit: storeUnit,
        msg: '仓库「' + key + '」存量不足（仅有 ' + _groupFmtPrecise(have) + storeUnit + '，无法提取 ' + _groupFmtPrecise(want) + storeUnit + '）',
      });
      return;
    }

    const qty = Math.min(have, want);
    const left = Math.max(0, Math.round((have - qty) * 1e6) / 1e6);
    if (left > 0) rec.n = left;
    else delete g.store[key];

    const row = { mat: key, n: qty, unit: storeUnit, left: left, why: clean(it.why || ''), src: src };
    if (conv.converted) {
      row.origN = rawWant;
      row.origUnit = reqUnit;
    }
    taken.push(row);
    if (src === 'cmd') {
      _groupCmdTakenBuf.push({ mat: key, n: qty, unit: storeUnit, ts: Date.now() });
    }
  });

  if (taken.length) {
    if (src === 'cmd') {
      const summary = taken.map(function (t) {
        const convTag = t.origUnit ? ('（' + _groupFmtPrecise(t.origN) + t.origUnit + '）') : '';
        return t.mat + ' -' + _groupFmtPrecise(t.n) + t.unit + convTag + '，余 ' + _groupFmtPrecise(t.left) + t.unit;
      }).join('；');
      g.log = (g.log || []).concat([{
        ts: Date.now(),
        round: g.round,
        cash: 0,
        added: [],
        rows: [],
        capped: [],
        taken: taken,
        notes: '指令提取：' + summary,
      }]).slice(-GROUP_LOG_MAX);
    }
    writeGroup(g);
    try { if (typeof syncFab === 'function') syncFab(); } catch (e) {}
    try { if (typeof emitPanelRefresh === 'function') emitPanelRefresh(); } catch (e) {}
  }

  return { ok: taken.length > 0 || !errors.length, taken: taken, errors: errors, skippedDup: skippedDup };
}

/**
 * 解析玩家输入文本里的仓库提取口令（方案 C）。
 * 支持格式：
 *   - 提取 精制安神线香与供灯蜡烛 500 公斤
 *   - 提取10公斤精选热带香料与精油分发给领民
 *   - 从仓库提取 1,800 公斤 精制安神线香
 *   - 从集团仓库取出合金 2.5 万吨
 *   - 出库 营养液 300 立方米
 */
function parseGroupTakeCommands(text) {
  const s = String(text || '');
  if (!s || !/(?:提取|取出|出库|调取|领用)/.test(s)) return [];
  const out = [];
  const chunks = s.split(/[\r\n。！？；;!?\u3002]+/);
  const verbRe = /(?:从(?:集团)?仓库(?:里|中)?)?(?:提取|取出|出库|调取|领用)\s*(.+)$/;
  const explicitStoreRe = /从(?:集团)?仓库/;
  // 优先匹配已知单位（避免把紧贴在后面的物资名吃进 unit），其次兜底 1~3 字单位
  const knownUnits = '毫克|公斤|千克|公吨|千吨|万吨|市斤|毫升|公升|立方米|立方|毫米|厘米|公里|千米|千瓦时|兆瓦时|吉瓦时|艾字节|mg|kg|lb|lbs|ton|tons|kt|ml|m3|m³|mm|cm|km|kwh|mwh|gwh|gb|tb|pb|eb|克|两|斤|磅|吨|升|方|米|度|台|套|具|名|人|辆|个|件|箱|袋|瓶|支|把|发|枚|组|份|g|t|l|m';
  const numKnownUnitRe = new RegExp('^([0-9][0-9,，]*(?:\\.[0-9]+)?)\\s*(亿|万|千)?\\s*(' + knownUnits + ')\\s*(?:的)?\\s*([^\\d\\s，,、。；;：:]{1,28})$', 'i');
  const numFirstRe = /^([0-9][0-9,，]*(?:\.[0-9]+)?)\s*(亿|万|千)?\s*([^\d\s，,、。；;：:]{1,4}?)\s+(?:的)?\s*([^\d\s，,、。；;：:]{1,28})$/;
  const matFirstRe = /^([^\d\s，,、。；;：:]{1,28}?)\s*(?:×|x|X|\*)?\s*([0-9][0-9,，]*(?:\.[0-9]+)?)\s*(亿|万|千)?\s*([^\d\s，,、。；;：:]{0,8})$/;

  chunks.forEach(function (chunk) {
    const m = verbRe.exec(chunk);
    if (!m) return;
    const explicit = explicitStoreRe.test(chunk);
    const tail = clean(m[1]).replace(/^[：:\s]+/, '');
    if (!tail) return;
    tail.split(/[、，,]+|(?:\s+和\s+)|(?:\s+以及\s+)/).forEach(function (rawSeg) {
      const seg = clean(rawSeg).replace(/^(?:并|再|以及|和)\s*/, '');
      if (!seg) return;
      let mat = '';
      let n = 0;
      let unit = '';
      const m0 = numKnownUnitRe.exec(seg);
      if (m0) {
        n = _groupParseNum(m0[1], m0[2]);
        unit = clean(m0[3] || '');
        mat = clean(m0[4] || '');
      } else {
        const m1 = numFirstRe.exec(seg);
        if (m1) {
          n = _groupParseNum(m1[1], m1[2]);
          unit = clean(m1[3] || '');
          mat = clean(m1[4] || '');
        } else {
          const m2 = matFirstRe.exec(seg);
          if (m2) {
            mat = clean(m2[1] || '');
            n = _groupParseNum(m2[2], m2[3]);
            unit = clean(m2[4] || '');
          }
        }
      }
      if (mat && n > 0) out.push({ mat: mat, n: n, unit: unit, explicit: explicit });
    });
  });
  return out;
}

function _groupLastUserMsg(messageId) {
  try {
    if (messageId != null && typeof getChatMessages === 'function') {
      const idx = Number(messageId);
      if (isFinite(idx) && idx >= 0) {
        const arr = getChatMessages(String(idx) + '-' + String(idx), { include_swipes: false }) || [];
        const m0 = arr[0];
        if (m0 && (m0.is_user || m0.role === 'user') && !m0.is_system) {
          const t0 = String(m0.message != null ? m0.message : (m0.mes != null ? m0.mes : ''));
          if (t0) return { id: idx, text: t0 };
        }
      }
    }
  } catch (e) {}
  try {
    const W = typeof stWin === 'function' ? stWin() : (typeof window !== 'undefined' ? window : null);
    const ctx = (typeof SillyTavern !== 'undefined' && SillyTavern.getContext)
      ? SillyTavern.getContext()
      : (W && W.SillyTavern && W.SillyTavern.getContext ? W.SillyTavern.getContext() : null);
    const chat = (ctx && ctx.chat) || [];
    for (let i = chat.length - 1; i >= 0; i -= 1) {
      const msg = chat[i];
      if (!msg || !msg.is_user || msg.is_system) continue;
      return { id: i, text: String(msg.mes || '') };
    }
  } catch (e) {}
  return { id: null, text: '' };
}

/** 从玩家输入栏文本中解析「XXX新增产线YYY（可选数量单位）」口令；仅匹配当前已部署建筑，防普通台词误触发。 */
function parseGroupAddLineCommands(text) {
  const out = [];
  const raw = String(text || '').trim();
  if (!raw) return out;
  if (!/(?:新增|增加|添加|加|开设|增设)[^\n。！？!?]{0,16}(?:产线|生产线)/.test(raw)) return out;
  if (typeof groupResolveBuilding !== 'function') return out;

  const stripWrap = typeof _groupStripWrap === 'function'
    ? _groupStripWrap
    : function (s) { return clean(s); };

  const parseMatAndQty = function (segRaw) {
    let seg = clean(segRaw).replace(/^[：:，,\s]+|[，,。；;！？!?.\s]+$/g, '');
    seg = seg.replace(/^(?:一条|两条|新|的)+/, '').trim();
    if (!seg) return null;
    // 去掉末尾常见的「/日」「/天」「/回合」「每日」「每天」修饰
    const body = seg.replace(/(?:每[日天昼夜]|\s*[\/／]\s*(?:日|天|回合))\s*$/g, '').trim();
    // 1a) 产物在前（允许含数字型号与【】括号，如「ZTZ-100【瓷白金缮】1辆」「M1A2 50辆」）+ 末尾数量+单位
    let m = /^(.{1,24}?)(?:\s*[:：]\s*|\s+|(?=[0-9]))(?:约\s*)?([0-9][0-9,，]*(?:\.[0-9]+)?)\s*(亿|万|千)?\s*([^\d\s，,。；;/／【】「」『』（）()]{1,8})$/.exec(body);
    if (m) {
      const mat1 = stripWrap(m[1]);
      // 防止把纯型号里的横杠数字拆开（如「ZTZ-100件」以外的「ZTZ-100」无单位已由 {1,8} 挡住；若前面紧挨字母/横杠且无空格，要求单位是常见量词）
      const endsWithModelChar = /[A-Za-z0-9\-_]$/.test(mat1) && body.indexOf(m[2], m[1].length) === m[1].length;
      const n1 = _groupParseNum(m[2], m[3]);
      if (mat1 && mat1.length <= 24 && n1 > 0 && !endsWithModelChar) {
        return { mat: mat1, n: n1, unit: clean(m[4] || '') };
      }
    }
    // 1b) 产物在前 + 空白或冒号 + 纯数字（无单位，如「防弹衣 5000」「ZTZ-100 10」，不会误拆「ZTZ-100」）
    m = /^(.{1,24}?)(?:\s*[:：]\s*|\s+)(?:约\s*)?([0-9][0-9,，]*(?:\.[0-9]+)?)\s*(亿|万|千)?$/.exec(body);
    if (m) {
      const mat1b = stripWrap(m[1]);
      const n1b = _groupParseNum(m[2], m[3]);
      if (mat1b && mat1b.length <= 24 && n1b > 0) {
        return { mat: mat1b, n: n1b, unit: '' };
      }
    }
    // 2) 数量单位在前 + 产物在后（如「5000件防弹衣」「1辆 ZTZ-100【瓷白金缮】」）
    m = /^(?:约\s*)?([0-9][0-9,，]*(?:\.[0-9]+)?)\s*(亿|万|千)?\s*([吨千克公斤斤克升毫升立方米方台架辆艘门挺具套箱袋包件块根支发颗枚名个人座所套轮]+)\s*(.{1,24})$/.exec(body);
    if (m && clean(m[4])) {
      const mat2 = stripWrap(m[4]);
      const n2 = _groupParseNum(m[1], m[2]);
      if (mat2 && mat2.length <= 24 && n2 > 0) return { mat: mat2, n: n2, unit: clean(m[3] || '') };
    }
    // 3) 纯产物名（未写数量，交由剧情/副模型定产；保留【】等内部括号）
    const pureMat = stripWrap(body);
    if (!pureMat || pureMat.length > 24) return null;
    return { mat: pureMat, n: 0, unit: '' };
  };

  const chunks = raw.split(/[\r\n。！？!?；;]+/);
  // 句型 A：[给/为/让]建筑名 + 新增/增加/添加/开设/增设 [一条]产线/生产线 [：:] 产物[数量]
  const patA = /^(?:请|帮我|把|给|为|让|令)?\s*([^\s，,。；;：:]{1,32}?)\s*(?:新增|增加|添加|开设|增设|加(?:一条|个)?)\s*(?:一条|新)?(?:生产)?产线\s*[：:是为]?\s*(.+)$/;
  // 句型 B：[给/为/让]建筑名 + 新增/增加/添加 + 产物 + 产线/生产线 [数量]
  const patB = /^(?:请|帮我|把|给|为|让|令)?\s*([^\s，,。；;：:]{1,32}?)\s*(?:新增|增加|添加|开设|增设)\s*(?:一条|新)?([^\s，,。；;：:]{1,24}?)(?:生产)?产线(?:\s*[：:]?\s*(.+))?$/;

  chunks.forEach(function (rawChunk) {
    const chunk = clean(rawChunk);
    if (!chunk) return;
    let bName = '';
    let matPart = '';
    const ma = patA.exec(chunk);
    if (ma) {
      bName = clean(ma[1]);
      matPart = clean(ma[2]);
    } else {
      const mb = patB.exec(chunk);
      if (mb) {
        bName = clean(mb[1]);
        matPart = clean(mb[2]) + (mb[3] ? (' ' + clean(mb[3])) : '');
      }
    }
    if (!bName || !matPart) return;
    const b = groupResolveBuilding(bName);
    if (!b) return;
    // 允许一次逗号/顿号新增多条（如「民用工业体新增产线 防弹衣、战术靴」）
    matPart.split(/[、，,]+|(?:\s+和\s+)|(?:\s+以及\s+)/).forEach(function (part) {
      const parsed = parseMatAndQty(part);
      if (!parsed || !parsed.mat) return;
      out.push({ building: b.name, mat: parsed.mat, n: parsed.n, unit: parsed.unit });
    });
  });
  return out;
}

function groupHandleUserText(text, msgId) {
  const cmds = parseGroupTakeCommands(text);
  const addCmds = parseGroupAddLineCommands(text);
  if (!cmds.length && !addCmds.length) return null;
  const key = String(msgId == null ? '' : msgId) + '|' + String(text || '').length + '|' + String(text || '').slice(-24);
  if (key && key === _groupLastUserTakeKey) return null;
  _groupLastUserTakeKey = key;

  let res = null;
  let needRefresh = false;

  if (cmds.length) {
    res = groupApplyTakeList(cmds, { source: 'cmd', clampToStock: false });
    if (res.taken.length) {
      needRefresh = true;
      const msg = res.taken.map(function (t) {
        const convTag = t.origUnit ? ('（' + _groupFmtPrecise(t.origN) + t.origUnit + '）') : '';
        return t.mat + ' -' + _groupFmtPrecise(t.n) + t.unit + convTag + '（余 ' + _groupFmtPrecise(t.left) + t.unit + '）';
      }).join('；');
      try { toastr.success('仓库已提取：' + msg); } catch (e) {}
    }
    if (res.errors.length) {
      // 只有写明「从仓库」或库存确实不足（have > 0）时才弹提醒，避免误伤普通剧情台词
      const realErrs = res.errors.filter(function (er) {
        if (er.have != null) return true;
        const hit = cmds.find(function (c) { return c.mat === er.mat; });
        return !!(hit && hit.explicit);
      });
      if (realErrs.length) {
        try { toastr.warning(realErrs.map(function (e) { return e.msg; }).join('；')); } catch (e) {}
      }
    }
  }

  const addedLines = [];
  const skippedLines = [];
  if (addCmds.length && typeof groupAddLine === 'function') {
    addCmds.forEach(function (c) {
      const r = groupAddLine(c.building, c.mat, c.n, c.unit);
      if (!r || !r.ok) return;
      if (r.added) {
        needRefresh = true;
        addedLines.push(r);
      } else if (r.skipped) {
        skippedLines.push(r);
      }
    });
    if (addedLines.length) {
      const msg = addedLines.map(function (a) {
        const qTxt = a.pending ? '（待剧情/副模型定产）' : (' ' + fmtQty(a.n) + (a.unit || '') + '/日');
        return a.name + ' +' + a.mat + qTxt;
      }).join('；');
      try { toastr.success('已新增产线：' + msg); } catch (e) {}
    }
    if (skippedLines.length) {
      const msg = skippedLines.map(function (s) { return s.name + '·' + s.mat; }).join('、');
      try { toastr.info('产线已存在，已跳过：' + msg); } catch (e) {}
    }
  }

  if (needRefresh) {
    try { if (typeof syncFab === 'function') syncFab(); } catch (e) {}
    if (typeof emitPanelRefresh === 'function') {
      try { emitPanelRefresh(); } catch (e) {}
    } else {
      try { if (typeof eventEmit === 'function') eventEmit('zb:refresh'); } catch (e) {}
    }
  }

  return { take: res, addedLines: addedLines, skippedLines: skippedLines };
}

/* ---------- 包装 parseGroupPlan：新增 days 与 take ---------- */
const _origParseGroupPlan = parseGroupPlan;
parseGroupPlan = function (src) {
  const plan = _origParseGroupPlan(src);
  let o = src;
  if (typeof src === 'string') {
    const s = String(src).trim();
    if (s) {
      try { o = parseJsonLoose(s); } catch (e) { o = null; }
    }
  }
  if (!o || typeof o !== 'object') return plan;

  const rawDays = o.days != null ? o.days : (o.elapsedDays != null ? o.elapsedDays : (o.day != null ? o.day : o['天数']));
  if (rawDays !== undefined && rawDays !== null && rawDays !== '') {
    const d = Number(String(rawDays).replace(/[,，\s天日]+/g, ''));
    if (isFinite(d) && d >= 0) {
      plan.days = Math.min(365, Math.round(d * 100) / 100);
      plan.hasDays = true;
    }
  }

  const rawTake = Array.isArray(o.take) ? o.take
    : (Array.isArray(o.withdraw) ? o.withdraw
    : (Array.isArray(o.consume) ? o.consume
    : (Array.isArray(o.extract) ? o.extract : [])));
  const take = [];
  rawTake.forEach(function (x) {
    if (!x || typeof x !== 'object') return;
    const mat = clean(x.mat || x.name || x.material || x.goods || '');
    const rawN = x.n != null ? x.n : (x.count != null ? x.count : x.qty);
    let n = 0;
    if (typeof rawN === 'number') n = isFinite(rawN) && rawN > 0 ? rawN : 0;
    else {
      const nm = /([0-9][0-9,，]*(?:\.[0-9]+)?)\s*(亿|万|千)?/.exec(String(rawN || ''));
      if (nm) n = _groupParseNum(nm[1], nm[2]);
    }
    if (!mat || !(n > 0)) return;
    take.push({
      mat: mat,
      n: Math.min(1e12, n),
      unit: clean(x.unit || ''),
      why: clean(x.why || x.reason || '').slice(0, 60),
    });
  });
  plan.take = take;
  return plan;
};

/* ---------- 包装 groupSystemTextRaw & groupCtxText ---------- */
const _origGroupSystemTextRaw = groupSystemTextRaw;
groupSystemTextRaw = function () {
  return _origGroupSystemTextRaw() + '\n' + [
    '',
    '【补充规矩：剧情天数 days 与仓库提取 take】',
    '9. days（数字，默认 1）：判定本回合剧情实际经过的天数，支持小数（原地简短对话/未过昼夜写 0，过了半天写 0.5，过了一昼夜写 1，跳过七天写 7，上限 365）。引擎会自动用「日产能 × days」计算产出，不要替引擎乘天数。',
    '10. take（数组，默认 []）：本回合剧情中玩家或下属明确从「集团仓库」提取、消耗、调拨出去的物资，每项 {"mat": "仓库已有物资名", "n": 数量, "unit": "单位", "why": "20字内原因"}（填了 unit 引擎会自动换算为仓库单位）。若上下文【本回合已通过指令扣库】已列出某笔物资，严禁在 take 中重复上报！',
    '· 完整示例：{"days": 1, "halt": [], "mult": {}, "produce": [], "learn": [], "take": [{"mat": "精制安神线香与供灯蜡烛", "n": 500, "unit": "公斤", "why": "取出分发香客"}], "notes": "经过1天，取出500公斤线香"}',
  ].join('\n');
};

const _origGroupCtxText = groupCtxText;
groupCtxText = function () {
  let txt = _origGroupCtxText();
  txt = txt.replace('（每回合按下列产能入库，1 回合 = 1 日）', '（下表为「每日」产能，结算时自动乘以本回合剧情经过天数 days）');
  _groupPruneCmdBuf();
  if (_groupCmdTakenBuf.length) {
    const lines = ['', '【本回合已通过指令扣库（严禁在 take 中重复上报）】'];
    _groupCmdTakenBuf.forEach(function (b) {
      lines.push('- ' + b.mat + ' -' + _groupFmtPrecise(b.n) + (b.unit || ''));
    });
    txt += '\n' + lines.join('\n');
  }
  return txt;
};

/* ---------- 包装 groupTurn：按 days 缩放日产能 + 执行 take 兜底扣库 ---------- */
const _origGroupTurn = groupTurn;
groupTurn = function (opt) {
  const o = opt || {};
  const plan = (o.plan && typeof o.plan === 'object') ? o.plan : {};
  const days = plan.hasDays ? Math.max(0, Number(plan.days) || 0) : GROUP_DAYS_PER_TURN;
  const takeList = Array.isArray(plan.take) ? plan.take : [];

  // 剧情经过 0 天：不产生新产能，仅落盘待评估建筑并执行剧情扣库（如有）
  if (days === 0) {
    const g0 = readGroup();
    if (!g0.on) return { ok: false, off: true, msg: '集团系统已暂停：每回合不会自动入库' };
    const learnedNow = applyGroupLearn(g0, plan.learn || []);
    const quotaNow = (typeof applyGroupLineQuota === 'function') ? applyGroupLineQuota(g0, plan.lineQuota || []) : [];
    if (learnedNow.length || quotaNow.length) writeGroup(g0);
    const takeRes0 = takeList.length ? groupApplyTakeList(takeList, { source: 'ai', clampToStock: true }) : { taken: [] };
    _groupCmdTakenBuf = [];
    if (takeRes0.taken.length) {
      const g1 = readGroup();
      const takeTxt = takeRes0.taken.map(function (t) {
        const convTag = t.origUnit ? ('（' + _groupFmtPrecise(t.origN) + t.origUnit + '）') : '';
        return t.mat + ' -' + _groupFmtPrecise(t.n) + t.unit + convTag;
      }).join('、');
      g1.log = (g1.log || []).concat([{
        ts: Date.now(), round: g1.round, days: 0, cash: 0, added: [], rows: [], capped: [],
        taken: takeRes0.taken,
        notes: '剧情经过 0 天（无新增产出）；出库：' + takeTxt + (plan.notes ? ('｜' + plan.notes) : ''),
      }]).slice(-GROUP_LOG_MAX);
      writeGroup(g1);
    }
    return {
      ok: true,
      idle: !takeRes0.taken.length && !learnedNow.length,
      round: g0.round,
      days: 0,
      added: [],
      sold: [],
      proceeds: 0,
      cash: 0,
      taken: takeRes0.taken,
      learned: learnedNow,
      msg: '本回合剧情经过 0 天（无新增产出）',
    };
  }

  // days > 0：将每栋建筑的 mult 乘以 days，复用原版 groupTurn 的全部入库/上限/分销逻辑
  const scaledPlan = Object.assign({}, plan);
  if (days !== GROUP_DAYS_PER_TURN) {
    const bs = groupBuildings();
    const origMult = (plan.mult && typeof plan.mult === 'object') ? plan.mult : {};
    const nextMult = Object.assign({}, origMult);
    const ratio = days / GROUP_DAYS_PER_TURN;
    bs.forEach(function (b) {
      const base = origMult[b.name] == null ? 1 : Number(origMult[b.name]);
      nextMult[b.name] = base * ratio;
    });
    scaledPlan.mult = nextMult;
  }

  const res = _origGroupTurn(Object.assign({}, o, { plan: scaledPlan }));
  if (!res || !res.ok) return res;

  // 执行方案 D：剧情自然语言兜底扣库
  const takeRes = takeList.length ? groupApplyTakeList(takeList, { source: 'ai', clampToStock: true }) : { taken: [] };
  _groupCmdTakenBuf = [];

  // 把实际经过天数与剧情扣库写进最新一条流水备注，面板直接可见
  const extraNotes = [];
  if (plan.hasDays && days !== 1) extraNotes.push('剧情经过 ' + days + ' 天');
  if (takeRes.taken.length) {
    extraNotes.push('出库：' + takeRes.taken.map(function (t) {
      const convTag = t.origUnit ? ('（' + _groupFmtPrecise(t.origN) + t.origUnit + '）') : '';
      return t.mat + ' -' + _groupFmtPrecise(t.n) + t.unit + convTag;
    }).join('、'));
  }
  if (extraNotes.length) {
    const g2 = readGroup();
    if (g2.log && g2.log.length) {
      const lastEntry = g2.log[g2.log.length - 1];
      lastEntry.days = days;
      if (takeRes.taken.length) lastEntry.taken = takeRes.taken;
      lastEntry.notes = extraNotes.join('｜') + (lastEntry.notes ? ('｜' + lastEntry.notes) : '');
      writeGroup(g2);
    }
  }
  res.days = days;
  res.taken = takeRes.taken;
  return res;
};

/* ---------- 挂接 MESSAGE_SENT：玩家发消息时即时解析「提取 XXX XX公斤」 ---------- */
try {
  if (typeof eventOn === 'function') {
    const EV_MS = (typeof tavern_events !== 'undefined' && tavern_events && tavern_events.MESSAGE_SENT) || 'message_sent';
    const EV_UMR = (typeof tavern_events !== 'undefined' && tavern_events && tavern_events.USER_MESSAGE_RENDERED) || 'user_message_rendered';
    const EV_GAC = (typeof tavern_events !== 'undefined' && tavern_events && tavern_events.GENERATION_AFTER_COMMANDS) || 'generation_after_commands';
    const onUserSent = function (messageId) {
      try {
        const u = _groupLastUserMsg(typeof messageId === 'number' ? messageId : null);
        if (u && u.text) groupHandleUserText(u.text, u.id != null ? u.id : messageId);
      } catch (e) {
        if (typeof swallow === 'function') swallow('noisy', '玩家指令提取物资', e);
      }
    };
    eventOn(EV_MS, onUserSent);
    eventOn(EV_UMR, onUserSent);
    eventOn(EV_GAC, function () { onUserSent(null); });
    setTimeout(function () {
      try {
        if (typeof wiredEvents !== 'undefined' && Array.isArray(wiredEvents) && wiredEvents.indexOf(String(EV_MS)) < 0) {
          wiredEvents.push(String(EV_MS));
        }
      } catch (e) {}
    }, 0);
  }
} catch (e) {
  console.warn('[招募书助手] 仓库提取口令监听注册失败：', e);
}
