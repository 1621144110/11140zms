/* ====================== 战力计算与条目解析 ====================== */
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
  const mRank = body.match(/【(?:兵种层级|精英度等级|精英度|单位层级|单位评级|层级)】\s*([^\n]+)/)
    || body.match(/(?:^|\n)\s*(?:兵种层级|精英度等级|精英度|单位层级|单位评级)\s*[：:]\s*([^\n]+)/);
  if (mRank) {
    const raw = clean(mRank[1]);
    if (raw && !/^\[.*\]$/.test(raw)) {
      for (let i = ELITE_RANKS.length - 1; i >= 0; i -= 1) {
        if (raw.indexOf(ELITE_RANKS[i]) >= 0) return ELITE_RANKS[i];
      }
      const trimmed = clean(raw.split(/[（(·/\s]/)[0] || '');
      if (trimmed && !/^(?:无|—|-|待定)$/.test(trimmed)) return trimmed;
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

  if (DLC_RE.test(full)) {
    const cut = full.search(DLC_RE);
    work = clean(full.slice(0, cut));
    full = clean(full.slice(cut).replace(DLC_RE, ''));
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
    const mWorld = body.match(/(?:^|\n)\s*世界\s*[：:]\s*([^\n]+)/);
    const wRaw = mWorld ? clean(mWorld[1]) : '';
    if (wRaw && !/^\[.*\]$/.test(wRaw)) work = wRaw;
  }
  if (!work && section) work = section;

  let form = '原版';
  let family = full;
  for (const f of FORM_SUFFIXES) {
    if (full.endsWith(f)) {
      form = f;
      family = clean(full.slice(0, -f.length));
      break;
    }
  }

  const mType = body.match(/【单位类型】\s*([^\n]+)/);
  const typeRaw = mType ? clean(mType[1]) : '';
  const typeHeadRaw = clean(typeRaw.split(/[（(·/]/)[0] || '');
  const typeHead = typeHeadRaw || hintType;
  let typeSub = typeHeadRaw
    ? clean(typeRaw.slice(typeHeadRaw.length).replace(/^[（(·/\s]+/, '').replace(/[）)\s]+$/, ''))
    : '';
  if (!typeSub) {
    const mRole = body.match(/【兵种定位】\s*([^\n]+)/);
    const rRaw = mRole ? clean(mRole[1]) : '';
    if (rRaw && !/^\[.*\]$/.test(rRaw)) typeSub = rRaw;
  }

  const rank = parseEliteRank(body, typeHeadRaw);

  const mPrice = body.match(/价格[：:]?\s*([0-9][0-9,]*)/);
  const price = mPrice ? parseNum(mPrice[1]) : hintPrice;

  const stats = {};
  const reStat = new RegExp('(' + STAT_ORDER.join('|') + ')\\s*[：:]?\\s*([0-9][0-9,]*)', 'g');
  let hit;
  while ((hit = reStat.exec(body))) {
    if (stats[hit[1]] == null) stats[hit[1]] = parseNum(hit[2]);
  }
  const reExtra = new RegExp('(?:^|[\\n\\s\\u3000])(' + EXTRA_DPM_STATS.join('|') + ')\\s*[：:]\\s*([0-9][0-9,]*)', 'g');
  while ((hit = reExtra.exec(body))) {
    if (stats[hit[1]] == null) stats[hit[1]] = parseNum(hit[2]);
  }

  const mBody = body.match(/体型数据[：:]\s*([^\n]+)/);
  const mBg = body.match(/背景(?:渊源)?[：:]\s*([^\n]+)/);

  const power = calcUnitPower(stats);

  return {
    name: full,
    work,
    form,
    family,
    type: typeHead || '未分类',
    sub: typeSub,
    rank,
    price,
    stats,
    power,
    body: mBody ? clean(mBody[1]) : '',
    bg: mBg ? clean(mBg[1]) : '',
    content: body,
    imgs: extractImages(body),
  };
}
