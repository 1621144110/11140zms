/* ====================== 战力计算与条目解析 ====================== */
const _RE_RANK_1 = /【(?:兵种层级|精英度等级|精英度|单位层级|单位评级|层级)】\s*([^\n]+)/;
const _RE_RANK_2 = /(?:^|\n)\s*(?:兵种层级|精英度等级|精英度|单位层级|单位评级)\s*[：:]\s*([^\n]+)/;
const _RE_BRACKET = /^\[.*\]$/;
const _RE_RANK_SPLIT = /[（(·/\s]/;
const _RE_RANK_NONE = /^(?:无|—|-|待定)$/;
const _RE_WORLD = /(?:^|\n)\s*世界\s*[：:]\s*([^\n]+)/;
const _RE_TYPE_LINE = /【单位类型】\s*([^\n]+)/;
const _RE_TYPE_SPLIT = /[（(·/]/;
const _RE_SUB_LEAD = /^[（(·/\s]+/;
const _RE_SUB_TRAIL = /[）)\s]+$/;
const _RE_ROLE = /【兵种定位】\s*([^\n]+)/;
const _RE_PRICE = /价格[：:]?\s*([0-9][0-9,]*)/;
const _RE_BODY = /体型数据[：:]\s*([^\n]+)/;
const _RE_BG = /背景(?:渊源)?[：:]\s*([^\n]+)/;
const _RE_LEGEND_RAW = /(?:^|\n)\s*图例\s*[：:]\s*([^\n]+)/;
const _RE_SKIN_OWNER = /(?:^|\n)\s*所属角色\s*[：:]\s*([^\n]+)/;
const _RE_OUTFIT_HEAD = /(?:^|\n)\s*代表换装索引\s*[：:]\s*(?:\r?\n|$)/;
const _RE_OUTFIT_ITEM = /^(?:[-•·*●▪]|\d+[.、）)])\s*(.+)$/;
const _RE_OUTFIT_NAME = /^([^：:；;]+?)(?:\s*[：:]|$)/;
const _RE_FORM_PROTO_1 = /【(?:所属原型|基础单位|单位原型|原型单位|所属家族)】\s*([^\n]+)/;
const _RE_FORM_PROTO_2 = /(?:^|\n)\s*(?:所属原型|基础单位|单位原型|原型单位|所属家族)\s*[：:]\s*([^\n]+)/;
const _RE_FORM_NAME_1 = /【(?:单位形制|兵种形制|形制|形态)】\s*([^\n]+)/;
const _RE_FORM_NAME_2 = /(?:^|\n)\s*(?:单位形制|兵种形制|形制|形态)\s*[：:]\s*([^\n]+)/;
const _RE_FORM_TAIL = /【([^【】\n]{1,16})】$/;
const _RE_FORM_WRAP = /^【|】$/g;
const _RE_FORM_IGNORE_TAIL = /^(?:限定|联动|活动|测试|隐藏|绝版|特典|赠品|试作|旧版|新版|重制|改|补丁|DLC|SP|EX|SSR|SR|UR)$/i;
const _RE_UNIQUE = /(?:【唯一性】\s*|唯一性\s*[：:]\s*)YES\b/i;
const _RE_SHARED_TYPE = /(?:【条目类型】\s*|(?:^|\n)\s*条目类型\s*[：:]\s*)(?:形制公共基座|共用设定|公共基座|原型共用设定|家族共用设定)/;
const _RE_SHARED_TAIL = /(?:[·•・\-—–_:：\s\/]|^)(?:共用设定|公共基座|形制公共基座|原型共用设定|通用设定)\s*$/;
const _RE_ORG_LINE = /(?:^|\n)\s*(?:【编制】\s*|编制\s*[：:]\s*)([^\n]+)/;
const _RE_ORG_BAT = /营\s*([0-9][0-9,]*)/;
const _RE_ORG_BRIG = /旅\s*([0-9][0-9,]*)/;
const _RE_ORG_ARMY = /集团军\s*([0-9][0-9,]*)/;

/** 提取条目中的营 / 旅 / 集团军编制人数 */
function parseOrg(content) {
  const m = _RE_ORG_LINE.exec(String(content || ''));
  if (!m) return null;
  const line = String(m[1] || '');
  const pick = function (re) {
    const h = re.exec(line);
    if (!h) return 0;
    const n = parseNum(h[1]);
    return (n && n > 0) ? Math.floor(n) : 0;
  };
  const battalion = pick(_RE_ORG_BAT);
  const brigade = pick(_RE_ORG_BRIG);
  const army = pick(_RE_ORG_ARMY);
  if (!battalion && !brigade && !army) return null;
  return { battalion: battalion, brigade: brigade, army: army };
}

/** 识别「形制公共基座 / 共用设定」条目并提取所属原型与公共元信息 */
function parseSharedBaseEntry(content, name) {
  const text = String(content || '');
  const nm = clean(name || '');
  if (!text.trim()) return null;
  if (!_RE_SHARED_TYPE.test(text) && !_RE_SHARED_TAIL.test(nm)) return null;

  const pm = _RE_FORM_PROTO_1.exec(text) || _RE_FORM_PROTO_2.exec(text);
  let family = pm ? clean(pm[1]).replace(_RE_FORM_WRAP, '').trim() : '';
  if (!family && nm) {
    let base = clean(nm.replace(_RE_SHARED_TAIL, ''));
    const dlcHit = base.match(/DLC[·•・\-—–_:：\s\/]+(.+)$/i);
    if (dlcHit && dlcHit[1]) base = clean(dlcHit[1]);
    else {
      const colonHit = base.match(/^[^：:\s]{1,12}[：:]\s*(.+)$/);
      if (colonHit && colonHit[1]) base = clean(colonHit[1]);
    }
    family = base;
  }
  if (!family) return null;

  const wm = _RE_WORLD.exec(text);
  const bm = _RE_BODY.exec(text);
  const bgm = _RE_BG.exec(text);
  return {
    family: family,
    work: wm ? clean(wm[1]) : '',
    body: bm ? clean(bm[1]) : '',
    bg: bgm ? clean(bgm[1]) : '',
    unique: _RE_UNIQUE.test(text),
    org: parseOrg(text),
  };
}

/** 提取条目原文里「图例：」后的原始路径（不拼前缀，供 [图例：路径] 原样输出） */
function extractRawLegend(content) {
  const m = _RE_LEGEND_RAW.exec(String(content || ''));
  if (!m) return '';
  let s = String(m[1] || '').trim();
  s = s.replace(/^\[图例\s*[：:]\s*/i, '').replace(/\]$/, '').trim();
  if (!s || /^(?:无|暂无|none|null|—|-)$/i.test(s)) return '';
  return s;
}

/** 提取独立皮肤条目中的「所属角色：XXX」 */
function extractSkinOwner(content) {
  const m = _RE_SKIN_OWNER.exec(String(content || ''));
  return m ? clean(m[1]) : '';
}

/** 按原文顺序提取「代表换装索引：」下的皮肤名列表 */
function parseOutfitIndex(content) {
  const text = String(content || '');
  const m = _RE_OUTFIT_HEAD.exec(text);
  if (!m) return [];
  const lines = text.slice(m.index + m[0].length).split(/\r?\n/);
  const out = [];
  const seen = Object.create(null);
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i].trim();
    if (!line) {
      if (out.length) break;
      continue;
    }
    const lm = _RE_OUTFIT_ITEM.exec(line);
    if (!lm) break;
    const body = lm[1].trim();
    const cm = _RE_OUTFIT_NAME.exec(body);
    const nm = clean(cm ? cm[1] : body);
    if (!nm || seen[nm]) continue;
    seen[nm] = 1;
    out.push(nm);
  }
  return out;
}


const _RE_REFIT_HEAD = /(?:^|\n)\s*(?:【(?:可选改装|改装方案|载具改装|单位改装|武装改装|模块化改装)】|(?:可选改装|改装方案|载具改装|单位改装|武装改装)\s*[：:])\s*(?:\r?\n|$)/;
const _RE_EXT_REFIT_HEAD = /^\s*【\s*([^\n]+?)\s*(共同改装|改装)\s*[：:]?\s*】\s*[：:]?\s*$/;
const _RE_EXT_REFIT_UNIT_IGNORE = /^(?:可选|载具|单位|武装|模块化|改装方案)$/i;
const _RE_REFIT_STOP = /^\s*【[^【】\n]{1,24}】\s*$/;
const _RE_REFIT_BULLET = /^(?:[-•·*●▪▸▹▶]|\d+[.、）)])\s*(.+)$/;
const _RE_REFIT_SLOT_LEAD = /^[▎▍▌▋▊▉|｜#＃\s]+/;
const _RE_REFIT_MODE = /[·•・\s（(]*(单选|多选)[）)]*\s*$/;
const _RE_REFIT_DEFAULT = /(?:^|[\s|｜（(【\[,，])(?:标配|默认|免费|原厂|\+0(?:\s*(?:CR|PTS|点))?)(?:$|[\s|｜）)】\],，])/i;
const _RE_REFIT_COST_SEG = /^(?:价格\s*)?[+＋]?\s*([0-9][0-9,]*)\s*(?:CR|PTS|点|信用点)?$/i;
const _RE_REFIT_COST_INLINE = /[（(\[]\s*(?:价格\s*)?[+＋]\s*([0-9][0-9,]*)\s*(?:CR|PTS|点|信用点)?\s*[）)\]]/i;
const _RE_REFIT_SHORT_TAG = /(?:简称|短名)\s*[=＝:：]\s*([^|｜\]）)\s]+)/;
const _RE_REFIT_EFFECT_SEG = /^(?:效果|说明|描述|特效)\s*[：:]\s*(.+)$/;
const _RE_REFIT_EXCLUDE_SEG = /^(?:排除|不含|不适用)\s*[=＝:：]\s*(.+)$/;

let _RE_REFIT_STAT_CACHE = null;
function _getRefitStatRegex() {
  if (!_RE_REFIT_STAT_CACHE) {
    _RE_REFIT_STAT_CACHE = new RegExp('(' + ALL_STAT_ORDER.join('|') + ')\\s*([+＋\\-−])\\s*([0-9][0-9,]*(?:\\.\\d+)?)(%?)', 'g');
  }
  return _RE_REFIT_STAT_CACHE;
}

function _refitMakeShort(label, explicitShort) {
  if (explicitShort) return clean(explicitShort).slice(0, 14);
  let s = clean(label || '');
  s = s.replace(/^[加换升配安]装\s*/, '').replace(/^(?:标准|标配|顶配|重装)\s*/, '');
  const paren = s.search(/[（(【\[]/);
  if (paren > 1) s = s.slice(0, paren).trim();
  s = s.replace(/[！!。，,；;]+$/, '').trim();
  if (!s) s = clean(label || '').slice(0, 12);
  if (s.length > 14) s = s.slice(0, 14);
  return s;
}

function _parseRefitStats(seg) {
  if (!seg) return null;
  const re = _getRefitStatRegex();
  re.lastIndex = 0;
  let stats = null;
  let m;
  while ((m = re.exec(seg))) {
    const k = m[1];
    const sign = (m[2] === '-' || m[2] === '−') ? -1 : 1;
    const val = Number(String(m[3] || '').replace(/,/g, ''));
    const isPct = m[4] === '%';
    if (!isFinite(val) || val === 0) continue;
    if (!stats) stats = {};
    if (!stats[k]) stats[k] = { add: 0, pct: 0 };
    if (isPct) stats[k].pct += sign * val;
    else stats[k].add += sign * val;
  }
  return stats;
}

/**
 * 从行数组解析改装槽位与选项列表（供内联【可选改装】与外部改装条目共用）。
 * 支持竖线分隔的「效果：...」以及紧跟选项下一行的「效果：...」。
 */
function _parseRefitSlotsFromLines(lines, meta) {
  const slots = [];
  let cur = null;
  const scope = (meta && meta.scope) || 'unit';
  const scopeTarget = (meta && meta.scopeTarget) || '';
  const sourceLabel = (meta && meta.sourceLabel) || '';

  for (let i = 0; i < lines.length; i += 1) {
    const raw = lines[i].trim();
    if (!raw) continue;
    if (_RE_REFIT_STOP.test(raw)) break;

    // 紧跟选项下一行的「效果：...」归并到上一选项
    if (cur && cur.options.length) {
      const efLine = _RE_REFIT_EFFECT_SEG.exec(raw);
      if (efLine) {
        const prev = cur.options[cur.options.length - 1];
        const efTxt = clean(efLine[1]);
        if (efTxt) prev.effect = prev.effect ? (prev.effect + '；' + efTxt) : efTxt;
        continue;
      }
    }

    const bm = _RE_REFIT_BULLET.exec(raw);
    if (bm) {
      if (!cur) {
        cur = { title: '通用改装', mode: 'single', options: [] };
        slots.push(cur);
      }
      let itemBody = bm[1].trim();
      if (!itemBody) continue;

      let explicitShort = '';
      const sm = _RE_REFIT_SHORT_TAG.exec(itemBody);
      if (sm) {
        explicitShort = clean(sm[1]);
        itemBody = itemBody.replace(sm[0], '').trim();
      }

      const segs = itemBody.split(/\s*[|｜]\s*/).map(function (x) { return x.trim(); }).filter(Boolean);
      let label = segs[0] || itemBody;
      let cost = 0;
      let isDefault = false;
      let stats = null;
      let effect = '';
      const exclude = [];

      for (let si = 1; si < segs.length; si += 1) {
        const seg = segs[si];
        const exm = _RE_REFIT_EXCLUDE_SEG.exec(seg);
        if (exm) {
          exm[1].split(/[、，,;；]+/).forEach(function (x) {
            const t = clean(x);
            if (t) exclude.push(t);
          });
          continue;
        }
        const efm = _RE_REFIT_EFFECT_SEG.exec(seg);
        if (efm) {
          const efTxt = clean(efm[1]);
          if (efTxt) effect = effect ? (effect + '；' + efTxt) : efTxt;
          continue;
        }
        if (_RE_REFIT_DEFAULT.test(seg)) {
          isDefault = true;
          cost = 0;
          continue;
        }
        const cm = _RE_REFIT_COST_SEG.exec(seg);
        if (cm) {
          cost = Math.max(0, Math.floor(parseNum(cm[1]) || 0));
          continue;
        }
        const st = _parseRefitStats(seg);
        if (st) {
          stats = stats || {};
          Object.keys(st).forEach(function (k) {
            if (!stats[k]) stats[k] = { add: 0, pct: 0 };
            stats[k].add += st[k].add;
            stats[k].pct += st[k].pct;
          });
          continue;
        }
        // 非价格/非属性的描述段直接记入 effect，避免污染改装名称
        effect = effect ? (effect + '；' + seg) : seg;
      }

      // 兼容不写竖线、直接在行内用（+170 CR）和 [护甲+15] 的写法
      if (segs.length === 1) {
        if (_RE_REFIT_DEFAULT.test(label)) {
          isDefault = true;
          label = label.replace(/[（(\[]\s*(?:标配|默认|免费|原厂)\s*[）)\]]/g, '').trim();
        }
        const ci = _RE_REFIT_COST_INLINE.exec(label);
        if (ci) {
          cost = Math.max(0, Math.floor(parseNum(ci[1]) || 0));
          label = (label.slice(0, ci.index) + label.slice(ci.index + ci[0].length)).trim();
        }
        const brRe = /\[([^\]]+)\]/g;
        let brm;
        while ((brm = brRe.exec(label))) {
          const st2 = _parseRefitStats(brm[1]);
          if (st2) {
            stats = stats || {};
            Object.keys(st2).forEach(function (k) {
              if (!stats[k]) stats[k] = { add: 0, pct: 0 };
              stats[k].add += st2[k].add;
              stats[k].pct += st2[k].pct;
            });
            label = (label.slice(0, brm.index) + label.slice(brm.index + brm[0].length)).trim();
            brRe.lastIndex = 0;
          }
        }
      }

      label = clean(label.replace(/[|｜\s]+$/, ''));
      if (!label) continue;
      cur.options.push({
        label: label,
        short: _refitMakeShort(label, explicitShort),
        cost: cost,
        isDefault: isDefault,
        stats: stats,
        effect: clean(effect),
        exclude: exclude.length ? exclude : null,
      });
      continue;
    }

    // 否则识别为槽位标题行
    let head = raw.replace(_RE_REFIT_SLOT_LEAD, '').replace(/[：:]\s*$/, '').trim();
    if (!head || head.length > 40) {
      if (slots.length) break;
      continue;
    }
    let mode = 'single';
    const mm = _RE_REFIT_MODE.exec(head);
    if (mm) {
      mode = mm[1] === '多选' ? 'multi' : 'single';
      head = head.slice(0, mm.index).trim();
    }
    head = clean(head.replace(/^\[|\]$/g, ''));
    if (!head) continue;
    cur = { title: head, mode: mode, options: [] };
    slots.push(cur);
  }

  // 过滤空槽位，确保单选槽必有一个 isDefault，并附带来源元数据与防冲突 slotKey
  const valid = [];
  for (let i = 0; i < slots.length; i += 1) {
    const sl = slots[i];
    if (!sl.options || !sl.options.length) continue;
    if (sl.mode === 'single') {
      let hasDef = sl.options.some(function (o) { return o.isDefault; });
      if (!hasDef) {
        const zeroIdx = sl.options.findIndex(function (o) { return o.cost === 0; });
        sl.options[zeroIdx >= 0 ? zeroIdx : 0].isDefault = true;
      }
    }
    sl.scope = scope;
    sl.scopeTarget = scopeTarget;
    sl.sourceLabel = sourceLabel;
    sl.slotKey = scope === 'shared' && sourceLabel ? (sourceLabel + '::' + sl.title) : sl.title;
    valid.push(sl);
  }
  return valid;
}

/**
 * 解析单位正文中的「【可选改装】/【改装方案】」区块。
 * 返回 [{ title, slotKey, mode, scope, scopeTarget, sourceLabel, options: [{ label, short, cost, isDefault, stats, effect }] }]
 */
function parseRefits(content) {
  const text = String(content || '');
  const hm = _RE_REFIT_HEAD.exec(text);
  if (!hm) return [];
  const lines = text.slice(hm.index + hm[0].length).split(/\r?\n/);
  return _parseRefitSlotsFromLines(lines, { scope: 'unit', scopeTarget: '', sourceLabel: '' });
}

/**
 * 解析独立（通常关闭的）世界书改装条目中的【XXX改装：】与【XXX共同改装：】区块。
 * 返回 [{ kind: 'unit'|'shared', target, sourceLabel, slots: [...] }]
 */
function parseExternalRefitBlocks(content) {
  const text = String(content || '');
  if (!text || text.indexOf('改装') < 0) return [];
  const allLines = text.split(/\r?\n/);
  const heads = [];
  for (let i = 0; i < allLines.length; i += 1) {
    const m = _RE_EXT_REFIT_HEAD.exec(allLines[i]);
    if (!m) continue;
    const target = clean(m[1]).replace(/[：:]\s*$/, '').trim();
    const kind = m[2] === '共同改装' ? 'shared' : 'unit';
    if (!target) continue;
    if (kind === 'unit' && _RE_EXT_REFIT_UNIT_IGNORE.test(target)) continue;
    heads.push({
      lineIdx: i,
      kind: kind,
      target: target,
      sourceLabel: target + m[2],
    });
  }
  if (!heads.length) return [];

  const blocks = [];
  for (let hi = 0; hi < heads.length; hi += 1) {
    const h = heads[hi];
    const endIdx = (hi + 1 < heads.length) ? heads[hi + 1].lineIdx : allLines.length;
    const slice = allLines.slice(h.lineIdx + 1, endIdx);
    const slots = _parseRefitSlotsFromLines(slice, {
      scope: h.kind,
      scopeTarget: h.target,
      sourceLabel: h.sourceLabel,
    });
    if (slots.length) {
      blocks.push({
        kind: h.kind,
        target: h.target,
        sourceLabel: h.sourceLabel,
        slots: slots,
      });
    }
  }
  return blocks;
}

let _RE_STAT_CACHE = null;
let _RE_EXTRA_CACHE = null;
function _getStatRegex() {
  if (!_RE_STAT_CACHE) {
    _RE_STAT_CACHE = new RegExp('(' + STAT_ORDER.join('|') + ')\\s*[：:]?\\s*([0-9][0-9,]*)', 'g');
  }
  return _RE_STAT_CACHE;
}
function _getExtraRegex() {
  if (!_RE_EXTRA_CACHE) {
    _RE_EXTRA_CACHE = new RegExp('(?:^|[\\n\\s\\u3000])(' + EXTRA_DPM_STATS.join('|') + ')\\s*[：:]\\s*([0-9][0-9,]*)', 'g');
  }
  return _RE_EXTRA_CACHE;
}

const RATING_GRADES = ['差', '中', '良', '优'];
let _RE_RATING_LINE_CACHE = null;
function _getRatingLineRegex() {
  if (!_RE_RATING_LINE_CACHE) {
    const tiers = ELITE_RANKS.join('|');
    _RE_RATING_LINE_CACHE = new RegExp(
      '^\\s*(?:[-*•·]\\s*)?([一二三四五六七八九十]+、\\s*)?([^：:\\n]{1,24})\\s*[：:]\\s*(' + tiers + ')[-－–—](优|良|中|差)\\s*$',
      'gm'
    );
  }
  return _RE_RATING_LINE_CACHE;
}

/** 解析单条 <层级>-<优/良/中/差> 评级文本为 1..32 档位分值。 */
function parseRatingScore(label) {
  const m = new RegExp('^(' + ELITE_RANKS.join('|') + ')[-－–—](优|良|中|差)$').exec(String(label || '').trim());
  if (!m) return null;
  const tierIdx = ELITE_RANKS.indexOf(m[1]);
  const gradeIdx = RATING_GRADES.indexOf(m[2]);
  if (tierIdx < 0 || gradeIdx < 0) return null;
  return {
    tier: m[1],
    grade: m[2],
    value: m[1] + '-' + m[2],
    tierIdx: tierIdx,
    gradeIdx: gradeIdx,
    score: tierIdx * 4 + gradeIdx + 1,
  };
}

/** 通用解析条目内所有「项目名：<层级>-<优/良/中/差>」整行评级（不写死项目名）。 */
function parseRatedEntries(body) {
  const out = [];
  const seen = Object.create(null);
  const re = _getRatingLineRegex();
  re.lastIndex = 0;
  let m;
  while ((m = re.exec(body || ''))) {
    const hasHeadingPrefix = !!m[1];
    const key = clean(m[2]);
    if (!key || seen[key]) continue;
    const info = parseRatingScore(m[3] + '-' + m[4]);
    if (!info) continue;
    seen[key] = 1;
    out.push({
      k: key,
      v: info.value,
      tier: info.tier,
      grade: info.grade,
      score: info.score,
      group: (hasHeadingPrefix || key.length > 4) ? 'ability' : 'stat',
    });
  }
  return out;
}

/**
 * 统一单体战力公式：
 *   综合战力 = 进攻分(OFF) × 生存分(DEF)
 *   进攻分(OFF) = 力量×0.4 + (速度+感知+智力)×0.2 + 主DPM÷60
 *   生存分(DEF) = (体质+护甲)×0.4 + (反应+意志)×0.3
 *   主DPM = 取【火力】与【十大附加属性】中数值最高的一项
 */
function calcUnitPowerBreakdown(stats) {
  const s = (stats && typeof stats === 'object') ? stats : {};
  const num = function (k) {
    const v = Number(s[k]);
    return (isFinite(v) && v > 0) ? v : 0;
  };
  const str = num('力量');
  const con = num('体质');
  const spd = num('速度');
  const arm = num('护甲');
  const ref = num('反应');
  const per = num('感知');
  const wil = num('意志');
  const intl = num('智力');
  let mainDpm = num('火力');
  let mainDpmStat = mainDpm > 0 ? '火力' : '';
  for (let i = 0; i < EXTRA_DPM_STATS.length; i += 1) {
    const ek = EXTRA_DPM_STATS[i];
    const ev = num(ek);
    if (ev > mainDpm) {
      mainDpm = ev;
      mainDpmStat = ek;
    }
  }
  const dps = mainDpm / 60;
  const off = str * 0.4 + (spd + per + intl) * 0.2 + dps;
  const def = (con + arm) * 0.4 + (ref + wil) * 0.3;
  const power = Math.round(off * def);
  return {
    off: Math.round(off * 100) / 100,
    def: Math.round(def * 100) / 100,
    mainDpm: mainDpm,
    mainDpmStat: mainDpmStat,
    dps: Math.round(dps * 100) / 100,
    power: power,
  };
}

function calcUnitPower(stats) {
  return calcUnitPowerBreakdown(stats).power;
}

/**
 * 提取单位精英度等级（常备 / 精锐 / 王牌 / 史诗 / 神话 / 灾厄 / 禁忌 / 终焉）。
 */
function parseEliteRank(body, typeHeadRaw) {
  const mRank = _RE_RANK_1.exec(body) || _RE_RANK_2.exec(body);
  if (mRank) {
    const raw = clean(mRank[1]);
    if (raw && !_RE_BRACKET.test(raw)) {
      for (let i = ELITE_RANKS.length - 1; i >= 0; i -= 1) {
        if (raw.indexOf(ELITE_RANKS[i]) >= 0) return ELITE_RANKS[i];
      }
      const trimmed = clean(raw.split(_RE_RANK_SPLIT)[0] || '');
      if (trimmed && !_RE_RANK_NONE.test(trimmed)) return trimmed;
    }
  }
  if (typeHeadRaw) {
    for (let i = ELITE_RANKS.length - 1; i >= 0; i -= 1) {
      if (typeHeadRaw.indexOf(ELITE_RANKS[i]) >= 0) return ELITE_RANKS[i];
    }
  }
  return '';
}

/**
 * 把一条世界书条目正文解析成结构化记录。
 * 全部字段来自原文正则，不做任何猜测性补全。
 */
function parseUnit(content, entryName, section) {
  const body = content || '';
  let work = '';
  let full = clean(entryName);
  let hintType = '';
  let hintPrice = null;

  const dlcMatch = DLC_RE.exec(full);
  if (dlcMatch) {
    work = clean(full.slice(0, dlcMatch.index));
    full = clean(full.slice(dlcMatch.index + dlcMatch[0].length));
  } else {
    // 书系二：条目名是「[分类：]名字---价格：N」
    const sp = splitEntryName(full);
    full = sp.full;
    hintPrice = sp.commentPrice;
    if (sp.typePrefix) {
      if (TYPE_WORD_RE.test(sp.typePrefix)) hintType = sp.typePrefix;
      else work = sp.typePrefix;      // 「赛博朋克2077：XXX」这种前缀其实是作品
    }
  }

  if (!work) {
    const mWorld = _RE_WORLD.exec(body);
    const wRaw = mWorld ? clean(mWorld[1]) : '';
    if (wRaw && !_RE_BRACKET.test(wRaw)) work = wRaw;
  }
  if (!work && section) work = section;

  let form = '原版';
  let family = full;
  let matchedLegacyForm = false;
  for (let fi = 0; fi < FORM_SUFFIXES.length; fi++) {
    const f = FORM_SUFFIXES[fi];
    if (full.endsWith(f)) {
      form = f;
      family = clean(full.slice(0, -f.length));
      matchedLegacyForm = true;
      break;
    }
  }

  if (!matchedLegacyForm) {
    const mProto = _RE_FORM_PROTO_1.exec(body) || _RE_FORM_PROTO_2.exec(body);
    const protoRaw = mProto ? clean(mProto[1]) : '';
    const protoClean = (protoRaw && !_RE_BRACKET.test(protoRaw) && !_RE_RANK_NONE.test(protoRaw)) ? protoRaw : '';

    const mForm = _RE_FORM_NAME_1.exec(body) || _RE_FORM_NAME_2.exec(body);
    const formRaw = mForm ? clean(mForm[1]) : '';
    const formBare = (formRaw && !_RE_BRACKET.test(formRaw) && !_RE_RANK_NONE.test(formRaw))
      ? clean(formRaw.replace(_RE_FORM_WRAP, ''))
      : '';

    const tailMatch = _RE_FORM_TAIL.exec(full);
    const tailBase = tailMatch ? clean(full.slice(0, tailMatch.index)) : '';
    const tailForm = tailMatch ? clean(tailMatch[1]) : '';

    if (formBare) {
      form = (formBare === '原版') ? '原版' : formBare;
      family = protoClean || (tailBase || full);
    } else if (tailBase && tailForm && !_RE_FORM_IGNORE_TAIL.test(tailForm)) {
      form = (tailForm === '原版') ? '原版' : tailForm;
      family = protoClean || tailBase;
    } else if (protoClean) {
      family = protoClean;
    }
  }

  const mType = _RE_TYPE_LINE.exec(body);
  const typeRaw = mType ? clean(mType[1]) : '';
  const typeHeadRaw = typeRaw ? clean(typeRaw.split(_RE_TYPE_SPLIT)[0] || '') : '';
  const typeHead = typeHeadRaw || hintType;
  let typeSub = typeHeadRaw
    ? clean(typeRaw.slice(typeHeadRaw.length).replace(_RE_SUB_LEAD, '').replace(_RE_SUB_TRAIL, ''))
    : '';
  if (!typeSub) {
    const mRole = _RE_ROLE.exec(body);
    const rRaw = mRole ? clean(mRole[1]) : '';
    if (rRaw && !_RE_BRACKET.test(rRaw)) typeSub = rRaw;
  }

  const rank = parseEliteRank(body, typeHeadRaw);

  const mPrice = _RE_PRICE.exec(body);
  const price = mPrice ? parseNum(mPrice[1]) : hintPrice;

  const stats = {};
  const reStat = _getStatRegex();
  reStat.lastIndex = 0;
  let hit;
  while ((hit = reStat.exec(body))) {
    if (stats[hit[1]] == null) stats[hit[1]] = parseNum(hit[2]);
  }
  const reExtra = _getExtraRegex();
  reExtra.lastIndex = 0;
  while ((hit = reExtra.exec(body))) {
    if (stats[hit[1]] == null) stats[hit[1]] = parseNum(hit[2]);
  }

  const ratings = parseRatedEntries(body);

  const mBody = _RE_BODY.exec(body);
  const mBg = _RE_BG.exec(body);

  const power = calcUnitPower(stats);
  const unique = _RE_UNIQUE.test(body);

  return {
    name: full,
    work,
    form,
    family,
    type: typeHead || '未分类',
    sub: typeSub,
    rank,
    unique,
    org: parseOrg(body),
    price,
    stats,
    ratings,
    power,
    body: mBody ? clean(mBody[1]) : '',
    bg: mBg ? clean(mBg[1]) : '',
    content: body,
    imgs: extractImages(body),
    baseLegend: extractRawLegend(body),
    outfitIndex: parseOutfitIndex(body),
    refits: parseRefits(body),
  };
}
