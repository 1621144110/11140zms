/* ====================== 星球改造 · 叙事、世界书蓝灯同步与摘要（v5.0.0） ====================== */

let GAIA_WB_SYNC_T = 0;
let GAIA_PRESET_DB = null;

const GAIA_WB_TAG_PLANET = 'zb_gaia_planet';
const GAIA_WB_TAG_WILL = 'zb_gaia_will';
const GAIA_WB_TAG_WAR = 'zb_gaia_war';
const GAIA_WB_TITLE_PLANET = '【招募终端·星球档案】';
const GAIA_WB_TITLE_WILL = '【招募终端·核心意志】';
const GAIA_WB_TITLE_WAR = '【招募终端·战争赐福】';

/* ---------- 全局设置：星球同步世界书配置 ---------- */
function gaiaWbBooks() {
  try {
    const S = readSettings();
    const arr = Array.isArray(S.gaiaBooks) ? S.gaiaBooks : [];
    const out = [];
    const seen = {};
    arr.forEach(function (n) {
      const s = clean(n);
      if (s && !seen[s]) { seen[s] = 1; out.push(s); }
    });
    return out;
  } catch (e) { return []; }
}

function gaiaWbSetBooks(names) {
  const out = [];
  const seen = {};
  (Array.isArray(names) ? names : (names ? [names] : [])).forEach(function (n) {
    const s = clean(n);
    if (s && !seen[s]) { seen[s] = 1; out.push(s); }
  });
  try {
    const S = readSettings();
    S.gaiaBooks = out.slice();
    writeSettings(S);
  } catch (e) { swallow('invariant', '写入设置', e); }
  return out;
}

function gaiaWbAuto() {
  try { return readSettings().gaiaAuto !== false; } catch (e) { return true; }
}

function gaiaWbSetAuto(on) {
  try {
    const S = readSettings();
    S.gaiaAuto = !!on;
    writeSettings(S);
  } catch (e) { swallow('invariant', '写入设置', e); }
  return gaiaWbAuto();
}

function gaiaWbCands() {
  let src = null;
  try { src = Engine.sources(); } catch (e) { src = null; }
  const glob = (src && src.global ? src.global : []).slice();
  let custom = [];
  try { custom = typeof customWbBookNames === 'function' ? customWbBookNames() : []; } catch (e) { custom = []; }
  return glob.map(function (n) {
    const s = clean(n);
    return {
      name: s,
      global: true,
      inCustom: custom.indexOf(s) >= 0,
      match: /星球|盖亚|个人定制|定制/.test(s),
    };
  }).sort(function (a, b) {
    if (a.match !== b.match) return a.match ? -1 : 1;
    return 0;
  });
}

function gaiaWbState() {
  const books = gaiaWbBooks();
  return {
    auto: gaiaWbAuto(),
    books: books,
    presets: GAIA_PRESET_DB ? GAIA_PRESET_DB.items.length : 0,
    presetBooks: GAIA_PRESET_DB ? GAIA_PRESET_DB.books.slice() : [],
  };
}

/* ---------- 文案与长篇设定拼装 ---------- */
function gaiaGoddessLookLines(gd) {
  const out = [];
  GAIA_LOOK_KEYS.forEach(function (k) {
    const t = gaiaLookText(gd && gd.look, k);
    if (clean(t)) out.push(GAIA_LOOK_LABEL[k] + '：' + clean(t));
  });
  return out;
}

function gaiaCoreSpecLines(c) {
  const out = [];
  GAIA_CORE_SPEC_KEYS.forEach(function (k) {
    const t = gaiaCoreSpecText(c && c.specs, k);
    if (clean(t)) out.push(GAIA_CORE_SPEC_LABEL[k] + '：' + clean(t));
  });
  return out;
}

function gaiaRelicText() {
  const g = readGaia();
  if (!g.relics.length) return '';
  const out = [g.planet === 'dead' ? '【星核伴生模块】' : '【伴生信物】'];
  g.relics.forEach(function (r) {
    out.push('- ' + r.name + '（' + r.grade + '）：' + r.text);
  });
  return out.join('\n');
}

function gaiaWonderText() {
  const g = readGaia();
  if (!gaiaBorn(g)) return '';
  const dead = g.planet === 'dead';
  const out = [(dead ? '【天体要塞 · ' : '【神国 · ') + (g.name || '未命名星球') + '】'];
  out.push('- ' + (dead ? '战略算力' : '信仰') + '产出：' + fmtMoney(gaiaFaithRate(g)) + ' / 小时（最多攒 ' + GAIA_FAITH_CAP_H + ' 小时）');
  if (g.wonders.length) {
    g.wonders.forEach(function (w) {
      const d = gaiaWonderFind(w.id);
      if (d) out.push('- ' + (dead ? '超级工程' : '奇观') + '「' + d.name + '」：' + d.desc);
    });
  } else {
    out.push('- 奇观：尚未修建。');
  }
  return out.join('\n');
}

function gaiaGoddessText() {
  const g = readGaia();
  if (g.planet !== 'life') return '';
  const gd = g.goddess;
  if (!gd || !clean(gd.name)) {
    return '【星球女神 · 待定】星球意志已经成型，但它的锚点还没有形状。等待缔造者给出名字、外貌、声音与穿着。';
  }
  const pp = GAIA_PERSONA[gd.persona] || GAIA_PERSONA.kind;
  let bits = ['【星球女神 · ' + gd.name + '】'];
  bits.push('称号：' + gaiaTiltLabelFor(g) + '的化身，这颗星球的意志本身。');
  bits.push('性格：' + pp.name + '——' + pp.desc + '她称呼缔造者为「' + pp.call + '」。');
  const looks = gaiaGoddessLookLines(gd);
  if (looks.length) bits = bits.concat(looks);
  if (clean(gd.shape)) bits.push('外貌补充：' + clean(gd.shape));
  if (clean(gd.voice)) bits.push('声音：' + clean(gd.voice));
  if (clean(gd.dress)) bits.push('穿着：' + clean(gd.dress));
  if (g.epoch >= GAIA_EPOCH_MAX) {
    bits.push('权能：绝对领域（星球内全知全能、随时传送缔造者）、自然天罚与神迹（改局部天气、陨石雷暴、枯木逢春、死者苏生）、'
      + '造物主特权（随手调动地脉矿产凝在缔造者面前）、共生不朽（星球不灭则与星同寿）。');
  }
  return bits.join('\n');
}

function gaiaCoreText() {
  const g = readGaia();
  if (g.planet !== 'dead') return '';
  const cr = g.core;
  if (!cr || !clean(cr.name)) {
    return '【星核主脑 · 待定】死星超算阵列已并联，等待缔造者指定主脑代号与天体武装规格。';
  }
  const pp = GAIA_CORE_PERSONA[cr.persona] || GAIA_CORE_PERSONA.calm;
  let bits = ['【星核主脑 · ' + cr.name + '】'];
  bits.push('序列：' + gaiaTiltLabelFor(g) + '的最高战术中枢。');
  bits.push('逻辑人格：' + pp.name + '——' + pp.desc + '称呼缔造者为「' + pp.call + '」。');
  const specs = gaiaCoreSpecLines(cr);
  if (specs.length) bits = bits.concat(specs);
  if (clean(cr.voice)) bits.push('声纹风格：' + clean(cr.voice));
  if (clean(cr.note)) bits.push('附加协议：' + clean(cr.note));
  if (g.epoch >= GAIA_EPOCH_MAX) {
    bits.push('权能：全星武库统御（随令启动轨道歼星打击）、零损耗工业超频（统筹亚空间设施与仓库）、深空绝对防线（投影偏导盾与远征支援）。');
  }
  return bits.join('\n');
}

function gaiaPlanetLoreText() {
  const g = readGaia();
  if (!gaiaNamed(g)) return '';
  const st = gaiaState();
  const n = st.epoch;
  const dead = !st.alive;
  const lines = [];
  lines.push('【亚空间私属行星 · ' + g.name + '】');
  lines.push('定位：独立于所有现世星图的亚空间私属行星，一切集团建筑、仓库与后勤母港皆锚定于此。');
  lines.push('路线与倾向：' + st.planetLabel + ' · ' + st.tiltLabel + ' · 纪元 ' + n + '/' + GAIA_EPOCH_MAX + '（' + st.epochName + '）');
  lines.push('四维遥测：' + st.telemetry.rows.map(function (r) { return r.label + ' ' + r.value + '/100'; }).join(' · ')
    + '（协和度 ' + st.telemetry.harmony + '%）');
  if (st.traits.length) {
    lines.push('行星特质：' + st.traits.map(function (t) { return '「' + t.name + '」' + t.desc; }).join('；'));
  }
  const facRows = (st.sectors || []).reduce(function (acc, s) {
    (s.facilities || []).forEach(function (f) { acc.push(f.name + ' Lv' + f.lv); });
    return acc;
  }, []);
  if (facRows.length) lines.push('星球专属设施：' + facRows.join('、'));
  if (st.groupLink && st.groupLink.totalQty > 0) {
    lines.push('集团驻星建筑：' + st.groupLink.count + ' 种 / 共 ' + st.groupLink.totalQty + ' 座已与行星区块并网运行。');
  }
  if (g.wonders.length) {
    lines.push((dead ? '超级工程：' : '神国奇观：') + g.wonders.map(function (w) {
      const d = gaiaWonderFind(w.id);
      return d ? ('「' + d.name + '」' + d.desc) : '';
    }).filter(Boolean).join('；'));
  }
  return lines.join('\n');
}

function gaiaNarrate(n) {
  const g = readGaia();
  const k = Math.floor(Number(n));
  if (!(k >= 1 && k <= GAIA_EPOCH_MAX)) return '';
  const def = GAIA_EPOCHS[k - 1];
  const head = '【' + (g.name || '未命名星球') + ' · ' + def.name + '·' + def.sub + '】';
  const lines = [head, gaiaEpochText(g, def)];
  if (k >= 5 && g.planet === 'life' && g.goddess && clean(g.goddess.name)) {
    lines.push('（她自称' + g.goddess.name + '，此刻' + (gaiaBorn(g) ? '已经赤足站在你面前。' : '还只是一团会呼吸的光。') + '）');
  } else if (k >= 5 && g.planet === 'dead' && g.core && clean(g.core.name)) {
    lines.push('（星核主脑「' + g.core.name + '」正在自检，此刻' + (gaiaBorn(g) ? '已接管全部天体武装。' : '正在并联最后一层算力矩阵。') + '）');
  }
  return lines.join('\n');
}

/* 巡视 / 降临剧情钩子（结合军团或女神/星核生成场景） */
function gaiaPatrol(legionId) {
  const g = readGaia();
  if (!gaiaNamed(g)) return { ok: false, msg: '先给星球命名，才能踏上这颗星球巡视。' };
  const st = gaiaState();
  let lg = null;
  try {
    const ls = Engine.legions.state();
    if (legionId) lg = (ls.list || []).filter(function (x) { return x.id === legionId; })[0];
    else if ((ls.list || []).length) lg = ls.list[0];
  } catch (e) { lg = null; }

  const bits = [];
  bits.push('【巡视降临 · ' + g.name + '（' + st.epochName + '）】');
  if (st.traits.length) {
    bits.push('眼前所见：' + st.traits.slice(0, 3).map(function (t) { return t.name; }).join('、') + '正与整颗星球的灵脉同频。');
  }
  if (st.alive && g.goddess && clean(g.goddess.name)) {
    const pp = GAIA_PERSONA[g.goddess.persona] || GAIA_PERSONA.kind;
    bits.push(gaiaBorn(g)
      ? ('星球女神' + g.goddess.name + '第一时间迎到你身侧，轻唤一声「' + pp.call + '」，引领你检阅这片为你而生的伊甸天地。')
      : ('虚空中传来尚未降诞的' + g.goddess.name + '温柔的低喃（「' + pp.call + '……」），像在期待着你踏遍每一寸土地。'));
  } else if (!st.alive && g.core && clean(g.core.name)) {
    const cp = GAIA_CORE_PERSONA[g.core.persona] || GAIA_CORE_PERSONA.calm;
    bits.push('星核主脑「' + g.core.name + '」在全息信道回响：「' + cp.call + '，天体要塞全区已为您开放最高通行权限。」');
  }
  if (lg) {
    bits.push('随行检阅部队：「' + lg.name + '」' + (lg.leader ? ('（团长 ' + lg.leader + '）') : '') + '列阵于轨道星港与星表之间。');
  }
  bits.push('请以此刻的星球风光与陪伴在侧的对象为主轴，描写一段浪漫而史诗感的降临巡视剧情。');
  return { ok: true, text: bits.join('\n') };
}

/* ---------- 世界书蓝灯同步（写入 & 预设读取） ---------- */
function gaiaWbHasActiveSync(books) {
  return gaiaWbAuto() && Array.isArray(books) && books.length > 0;
}

function gaiaWarLoreText() {
  const wb = typeof gaiaWarBuffs === 'function' ? gaiaWarBuffs() : { totalLv: 0, active: [] };
  if (!(wb.totalLv > 0)) return '';
  const g = readGaia();
  const dead = g.planet === 'dead';
  const lines = [
    dead ? '【天体要塞 · 常驻战备超频赐福】' : '【神国圣域 · 常驻战争赐福加护】',
    '适用范围：作用于全部在役（已召唤）数据库单位及个人定制自建单位（不改变原始世界书条目基础设定）。',
    '已激活神圣法则：' + wb.active.map(function (a) {
      return a.stat + ' +' + a.pct + '%（' + a.name + ' Lv.' + a.lv + '）';
    }).join('、'),
  ];
  try {
    const L = typeof Engine !== 'undefined' && Engine.ledger ? Engine.ledger() : null;
    const rows = (L && Array.isArray(L.roster) ? L.roster : []).filter(function (r) {
      return r && r.qty > 0 && String(r.type || '').indexOf('建筑') !== 0;
    });
    if (rows.length) {
      lines.push('');
      lines.push('【当前已召唤单位受福实装属性】');
      rows.slice(0, 60).forEach(function (r) {
        const stMap = r.stats || {};
        const statList = typeof ALL_STAT_ORDER !== 'undefined' ? ALL_STAT_ORDER : STAT_ORDER;
        const statTxt = statList.filter(function (k) { return stMap[k] != null; }).map(function (k) {
          const b = r.warBonus && r.warBonus[k];
          return k + ' ' + fmtMoney(stMap[k]) + (b ? ('(原' + fmtMoney(b.base) + ',+' + b.pct + '%)') : '');
        }).join(' / ');
        lines.push('- ' + r.name + ' ×' + r.qty + '｜战力 ' + fmtMoney(r.power)
          + (r.basePower && r.power > r.basePower ? ('（原' + fmtMoney(r.basePower) + '）') : '')
          + (statTxt ? ('｜' + statTxt) : ''));
      });
    }
  } catch (e) {}
  return lines.join('\n');
}

function gaiaWbBuildEntries(g) {
  const named = gaiaNamed(g);
  const planetBody = named ? gaiaPlanetLoreText() : '';
  const ep = gaiaEpochOf(g);
  let willBody = '';
  let willTitle = GAIA_WB_TITLE_WILL;
  if (named && ep >= 5) {
    if (g.planet === 'life' && g.goddess && clean(g.goddess.name)) {
      willTitle = '【招募终端·星球女神：' + g.goddess.name + '】';
      willBody = [gaiaGoddessText(), gaiaRelicText()].filter(Boolean).join('\n\n');
    } else if (g.planet === 'dead' && g.core && clean(g.core.name)) {
      willTitle = '【招募终端·星核主脑：' + g.core.name + '】';
      willBody = [gaiaCoreText(), gaiaRelicText()].filter(Boolean).join('\n\n');
    }
  }
  const warBody = gaiaWarLoreText();
  const warTitle = g.planet === 'dead' ? '【招募终端·天体战备超频】' : GAIA_WB_TITLE_WAR;
  return {
    planet: { tag: GAIA_WB_TAG_PLANET, name: named ? ('【招募终端·星球：' + g.name + '】') : GAIA_WB_TITLE_PLANET, enabled: !!planetBody, content: planetBody },
    will: { tag: GAIA_WB_TAG_WILL, name: willTitle, enabled: !!willBody, content: willBody },
    war: { tag: GAIA_WB_TAG_WAR, name: warTitle, enabled: !!warBody, content: warBody },
  };
}

function gaiaWbIsMine(e, tag) {
  if (!e || typeof e !== 'object') return false;
  if (e.extra && e.extra.zbGaiaSlot === tag) return true;
  const nm = clean(e.name || e.comment || '');
  if (tag === GAIA_WB_TAG_PLANET) return nm === GAIA_WB_TITLE_PLANET || nm.indexOf('【招募终端·星球：') === 0;
  if (tag === GAIA_WB_TAG_WILL) return nm === GAIA_WB_TITLE_WILL || nm.indexOf('【招募终端·星球女神：') === 0 || nm.indexOf('【招募终端·星核主脑：') === 0;
  if (tag === GAIA_WB_TAG_WAR) return nm === GAIA_WB_TITLE_WAR || nm === '【招募终端·天体战备超频】';
  return false;
}

async function gaiaWbSync(opts) {
  const o = opts || {};
  const auto = gaiaWbAuto();
  if (!auto && !o.force) return { ok: false, skip: true, msg: '世界书自动同步未启用' };
  const books = Array.isArray(o.books) ? o.books : gaiaWbBooks();
  if (!books.length) return { ok: false, skip: true, msg: '尚未选定星球档案同步的目标世界书' };
  if (typeof updateWorldbookWith !== 'function') {
    return { ok: false, msg: '当前酒馆助手不支持 updateWorldbookWith，无法自动同步世界书蓝灯条目' };
  }
  const g = readGaia();
  const spec = gaiaWbBuildEntries(g);
  const results = [];

  for (let i = 0; i < books.length; i += 1) {
    const book = books[i];
    try {
      let maxUid = 0;
      let onCount = 0;
      await updateWorldbookWith(book, function (list) {
        const arr = (list || []).slice();
        arr.forEach(function (e) {
          const u = Number(e && e.uid);
          if (isFinite(u) && u > maxUid) maxUid = u;
        });
        const upsert = function (item) {
          let hit = -1;
          for (let j = 0; j < arr.length; j += 1) {
            if (gaiaWbIsMine(arr[j], item.tag)) { hit = j; break; }
          }
          const basePos = { type: 'before_character_definition', role: 'system', depth: 4, order: item.tag === GAIA_WB_TAG_PLANET ? 102 : 103 };
          const baseStrat = { type: 'constant', keys: [], keys_secondary: { logic: 'and_any', keys: [] }, scan_depth: 'same_as_global' };
          if (hit >= 0) {
            const old = arr[hit];
            arr[hit] = Object.assign({}, old, {
              name: item.name,
              enabled: item.enabled,
              content: item.content,
              strategy: Object.assign({}, old.strategy, { type: 'constant' }),
              extra: Object.assign({}, old.extra, { zbGaiaSlot: item.tag }),
            });
          } else if (item.enabled) {
            maxUid += 1;
            arr.push({
              uid: maxUid,
              name: item.name,
              enabled: true,
              strategy: baseStrat,
              position: basePos,
              content: item.content,
              probability: 100,
              recursion: { prevent_incoming: false, prevent_outgoing: false, delay_until: null },
              effect: { sticky: null, cooldown: null, delay: null },
              extra: { zbGaiaSlot: item.tag },
            });
          }
          if (item.enabled) onCount += 1;
        };
        upsert(spec.planet);
        upsert(spec.will);
        upsert(spec.war);
        return arr;
      }, { render: 'debounced' });
      results.push({ book: book, ok: true, on: onCount });
    } catch (e) {
      results.push({ book: book, ok: false, error: String((e && e.message) || e) });
    }
  }
  const bad = results.filter(function (r) { return !r.ok; });
  return {
    ok: !bad.length,
    books: results,
    on: results.reduce(function (a, r) { return a + (r.on || 0); }, 0),
    msg: bad.map(function (r) { return '「' + r.book + '」：' + r.error; }).join('；'),
  };
}

function gaiaWbSyncSoon(opts) {
  try { clearTimeout(GAIA_WB_SYNC_T); } catch (e) {}
  GAIA_WB_SYNC_T = setTimeout(function () {
    gaiaWbSync(opts || {}).catch(function (e) { swallow('noisy', '星球世界书同步', e); });
  }, 180);
}

/* 可选：从所选全局世界书中读取玩家自建的女神/星核预设条目（<gaia_preset> 或 星球女神预设-名字） */
function gaiaParsePreset(e, book) {
  const comment = clean((e && (e.comment || e.name)) || '');
  const content = String((e && e.content) || '').replace(/\r\n/g, '\n');
  if (!comment && !content.trim()) return null;
  if (gaiaWbIsMine(e, GAIA_WB_TAG_PLANET) || gaiaWbIsMine(e, GAIA_WB_TAG_WILL)) return null;
  const hasSig = /<gaia_preset>/i.test(content) || /^(?:星球女神|星核主脑)预设\s*[-—:：]/.test(comment);
  if (!hasSig) return null;
  const lines = content.split('\n').map(clean).filter(Boolean);
  const pick = function (lbl) {
    const re = new RegExp('^(?:' + lbl + ')\\s*[:：]\\s*(.+)$');
    for (let i = 0; i < lines.length; i += 1) {
      const m = re.exec(lines[i]);
      if (m) return clean(m[1]);
    }
    return '';
  };
  const kind = /星核|死星/.test(comment + ' ' + pick('类型|路线')) ? 'core' : 'goddess';
  const name = pick('名字|名称|代号') || comment.replace(/^(?:星球女神|星核主脑)预设\s*[-—:：]\s*/, '');
  if (!name) return null;
  return {
    id: 'gpre_' + clean(book) + '_' + (e.uid != null ? e.uid : name),
    book: clean(book),
    kind: kind,
    name: name.slice(0, 24),
    persona: pick('性格|人格'),
    voice: pick('声音|声纹'),
    dress: pick('穿着|服饰'),
    shape: pick('外貌|外形|补充|协议'),
  };
}

async function gaiaWbLoad(names) {
  const want = gaiaWbSetBooks(names && names.length ? names : gaiaWbBooks());
  if (!want.length) return { ok: false, need: true, msg: '请先勾选至少一本全局世界书' };
  const perBook = [];
  const errs = [];
  for (let i = 0; i < want.length; i += 1) {
    let r = null;
    try { r = await readBook(want[i]); } catch (e) { r = { ok: false, error: String((e && e.message) || e) }; }
    if (!r || !r.ok) { errs.push('「' + want[i] + '」读取失败'); continue; }
    perBook.push({ book: r.used || want[i], list: r.list || [] });
  }
  if (!perBook.length) return { ok: false, msg: errs.join('；') || '所选世界书未能读取' };
  const items = [];
  const books = [];
  perBook.forEach(function (row) {
    books.push(row.book);
    (row.list || []).forEach(function (e) {
      const p = gaiaParsePreset(e, row.book);
      if (p) items.push(p);
    });
  });
  GAIA_PRESET_DB = { books: books, items: items, at: Date.now() };
  const syncRes = await gaiaWbSync({ force: false, books: books });
  return {
    ok: true,
    books: books,
    presets: items.length,
    presetItems: items,
    sync: syncRes,
    state: gaiaState(),
  };
}

/* ---------- 编制摘要段（与蓝灯同步智能瘦身协同） ---------- */
function briefGaiaPart() {
  let g = null;
  try { g = readGaia(); } catch (e) { return []; }
  if (!g) return [];
  if (!gaiaNamed(g) && !(g.ce > 0) && !(g.events || []).length) return [];
  const st = gaiaState();
  const n = st.epoch;
  const def = gaiaCur(g);
  const dead = !st.alive;
  const syncedWb = gaiaWbHasActiveSync(gaiaWbBooks());
  const out = [];

  out.push('【改造终端】亚空间私属行星' + (g.name ? '「' + g.name + '」' : '（编号 000-未命名）')
    + '（' + st.planetLabel + ' · ' + st.tiltLabel + '）'
    + ' · 纪元 ' + n + '/' + GAIA_EPOCH_MAX
    + ' · 创生能量 ' + fmtMoney(Math.floor(g.ce)) + ' CE'
    + ' · 总进度 ' + st.total + '%');

  if (def) {
    out.push('- 当前：' + def.name + '·' + def.sub + '（进度 ' + st.progress + '%，需 ' + fmtMoney(def.cost) + ' CE）'
      + '｜协和度 ' + st.telemetry.harmony + '%');
  } else {
    out.push('- 终局形态：' + (dead ? '天体要塞全面上线' : '星球已竣工，晋升天堂级神国')
      + '｜' + (dead ? '战略算力 ' : '信仰 ') + fmtMoney(Math.floor(g.faith))
      + '（+' + fmtMoney(st.faithPending) + ' 待收）');
  }
  if (g.god > 0) out.push('- ' + (dead ? '核心结晶：' : '神性结晶：') + g.god);

  if (st.blessings && st.blessings.length) {
    out.push('- 激活加护：' + st.blessings.map(function (b) { return '「' + b.name + '」' + b.brief; }).join('；'));
  }
  const activeWar = (st.warBlessings || []).filter(function (w) { return w.lv > 0; });
  if (activeWar.length) {
    out.push('- ' + (dead ? '天体战争超频：' : '神国战争赐福：') + activeWar.map(function (w) {
      return w.stat + ' +' + w.pct + '%(Lv.' + w.lv + ')';
    }).join(' / ') + (syncedWb ? '（详细修正面板见蓝灯世界书）' : ''));
  }

  // 若未开启世界书蓝灯同步，则在摘要里完整带上特质/女神/星核/奇观设定，确保主模型始终知晓
  if (!syncedWb) {
    if (st.traits.length) {
      out.push('- 行星特质：' + st.traits.map(function (t) { return t.name; }).join('、'));
    }
    if (st.alive && g.goddess && clean(g.goddess.name)) {
      const pp = GAIA_PERSONA[g.goddess.persona] || GAIA_PERSONA.kind;
      out.push('【星球女神】' + g.goddess.name + '（' + pp.name + '，称缔造者为「' + pp.call + '」）'
        + (gaiaBorn(g) ? '，已降诞并献上星球权柄' : '，尚在孕育'));
      gaiaGoddessLookLines(g.goddess).forEach(function (x) { out.push('- ' + x); });
      if (clean(g.goddess.shape)) out.push('- 外貌补充：' + clean(g.goddess.shape));
      if (clean(g.goddess.voice)) out.push('- 声音：' + clean(g.goddess.voice));
      if (clean(g.goddess.dress)) out.push('- 穿着：' + clean(g.goddess.dress));
    } else if (!st.alive && g.core && clean(g.core.name)) {
      const cp = GAIA_CORE_PERSONA[g.core.persona] || GAIA_CORE_PERSONA.calm;
      out.push('【星核主脑】' + g.core.name + '（' + cp.name + '，称缔造者为「' + cp.call + '」）'
        + (gaiaBorn(g) ? '，已接管全星武库' : '，阵列并联中'));
      gaiaCoreSpecLines(g.core).forEach(function (x) { out.push('- ' + x); });
      if (clean(g.core.voice)) out.push('- 声纹风格：' + clean(g.core.voice));
      if (clean(g.core.note)) out.push('- 附加协议：' + clean(g.core.note));
    }
    if (g.relics.length) out.push('- 伴生信物：' + g.relics.map(function (r) { return r.name + '（' + r.grade + '）'; }).join('、'));
    if (g.wonders.length) {
      out.push('- ' + (dead ? '超级工程：' : '神国奇观：') + g.wonders.map(function (w) {
        const d = gaiaWonderFind(w.id);
        return d ? d.name : '';
      }).filter(Boolean).join('、'));
    }
  } else {
    if (st.alive && g.goddess && clean(g.goddess.name)) {
      out.push('- 星球女神：' + g.goddess.name + (gaiaBorn(g) ? '（已降诞·详见蓝灯世界书）' : '（孕育中）'));
    } else if (!st.alive && g.core && clean(g.core.name)) {
      out.push('- 星核主脑：' + g.core.name + (gaiaBorn(g) ? '（已上线·详见蓝灯世界书）' : '（并联中）'));
    }
  }
  return out;
}

/* ---------- 副模型读取女神现场状态 ---------- */
async function gaiaGodSync(opt) {
  const o = opt || {};
  const g0 = readGaia();
  if (g0.planet !== 'life') return { ok: false, msg: '死星无女神：可直接在星核主脑栏查看规格。' };
  if (!(g0.epoch >= GAIA_EPOCH_MAX)) return { ok: false, msg: '她还没降临，读完也没有意义。' };
  const cfg = aiCfg();
  if (!cfg.enabled && !o.force) return { ok: false, msg: '副模型还没启用：去「模型同步」里打开' };
  const guard = aiTransportReady(cfg);
  if (guard && !o.force) return { ok: false, msg: guard };

  const gd = g0.goddess || gaiaGoddessNorm({});
  const pp = GAIA_PERSONA[gd.persona] || GAIA_PERSONA.kind;
  const known = gaiaGodState().rows.map(function (r) {
    return '- ' + r.label + '：' + (r.value || '（无）');
  }).join(GAIA_NL);
  const sys = [
    '你是文字游戏的记录员，只负责把「她此刻的状态」整理成 JSON，不写别的。',
    '她是这颗星球的意志化成的女神，称呼缔造者为「' + pp.call + '」。',
    '依据最近剧情里真实发生过的事填写；剧情没提到的项留空字符串，不要编造。',
    '只输出一个 JSON 对象，字段固定为：' + GAIA_GOD_LIVE_KEYS.join(', ') + '。',
    '每项不超过 40 字，用短语，不要整句描写。',
    'place 写她此刻所在的地点（如「地核中心」「王座厅」「缔造者身后半步」）。',
    'pose 写她此刻的姿势或动作（如「单膝跪地」「背手站在窗边」）。',
    'other 写其他值得记住的临时细节（表情、伤痕、手持物、光环明灭）。',
  ].join(GAIA_NL);
  const lines = (chatSlice(cfg.history) || []).map(function (m) {
    const t = m.text.length > 1200 ? (m.text.slice(0, 1200) + '（截断）') : m.text;
    return '[' + m.role + '] ' + t;
  }).join(GAIA_NL + GAIA_NL);
  const user = ['【她的设定底子】', known, '', '【最近剧情】', lines || '（没有剧情，全部留空）', '', '【任务】只输出那个 JSON 对象。'].join(GAIA_NL);

  const t0 = Date.now();
  let raw = '';
  try {
    raw = cfg.transport === 'st' ? await aiViaSt(cfg, sys, user) : await aiFetch(cfg, sys, user);
  } catch (e) {
    return { ok: false, msg: '副模型没答上来：' + String(e && e.message ? e.message : e) };
  }
  let obj = null;
  try { obj = parseJsonLoose(raw); } catch (e) { obj = null; }
  if (!obj || typeof obj !== 'object') {
    return { ok: false, msg: '副模型返回的不是 JSON。', raw: String(raw || '').slice(0, 400) };
  }
  const got = {};
  GAIA_GOD_LIVE_KEYS.forEach(function (k) {
    if (obj[k] != null) got[k] = obj[k];
  });
  if (!Object.keys(got).length) {
    return { ok: false, msg: '副模型没给任何一个字段。', raw: String(raw || '').slice(0, 400) };
  }
  const r = gaiaGodLiveSave(got, true);
  return { ok: true, state: r.state, elapsed: Date.now() - t0, raw: String(raw || '').slice(0, 600) };
}

/* ---------- 对外暴露 ---------- */
const gaiaApi = {
  state: gaiaState,
  epochs: function () {
    return GAIA_EPOCHS.map(function (d) {
      return { id: d.id, name: d.name, sub: d.sub, cost: d.cost, goal: d.goal, work: d.work.slice(), text: d.text };
    });
  },
  consts: function () {
    return {
      ver: GAIA_VER, epochMax: GAIA_EPOCH_MAX, crPerCe: GAIA_CR_PER_CE, matMult: GAIA_MAT_MULT,
      gazeCd: GAIA_GAZE_CD, gazeCe: GAIA_GAZE_CE, faithHour: GAIA_FAITH_HOUR, faithCapH: GAIA_FAITH_CAP_H,
      faithCe: GAIA_FAITH_CE, wonderDefs: GAIA_WONDERS.map(function (d) { return Object.assign({}, d); }),
      facilityDefs: GAIA_FACILITIES.map(function (d) { return Object.assign({}, d); }),
      traitDefs: GAIA_TRAITS.map(function (d) { return Object.assign({}, d); }),
      blessingDefs: GAIA_BLESSINGS.map(function (d) { return Object.assign({}, d); }),
    };
  },
  name: gaiaSetName,
  setName: gaiaSetName,
  gaze: gaiaGaze,
  pour: gaiaPour,
  breakthrough: gaiaBreakthrough,
  anomaly: function () { return gaiaState().anom; },
  anomalyPick: gaiaAnomPick,
  feed: gaiaFeed,
  harvest: gaiaHarvest,
  buildWonder: gaiaBuildWonder,
  exchangeFaith: gaiaExchange,
  buildFacility: gaiaBuildFacility,
  removeFacility: gaiaRemoveFacility,
  activateBlessing: gaiaActivateBlessing,
  upgradeWar: gaiaUpgradeWar,
  resetWar: gaiaResetWar,
  warBuffs: gaiaWarBuffs,
  patrol: gaiaPatrol,
  turnPulse: gaiaTurnPulse,
  chargeCr: gaiaChargeCr,
  chargeMat: gaiaChargeMat,
  mats: gaiaMatList,
  events: function () { return gaiaState().events; },
  eventDone: gaiaEventDone,
  eventText: gaiaEventText,
  narrate: gaiaNarrate,
  goddessText: gaiaGoddessText,
  coreText: gaiaCoreText,
  relicText: gaiaRelicText,
  wonderText: gaiaWonderText,
  home: gaiaHomeLabel,
  gate: gaiaGateText,
  setPlanet: gaiaSetPlanet,
  setTilt: gaiaSetTilt,
  setGoddess: gaiaGoddessSet,
  setCore: gaiaCoreSet,
  godState: gaiaGodState,
  godSync: gaiaGodSync,
  godSave: gaiaGodLiveSave,
  godFields: function () { return GAIA_GOD_LIVE.map(function (x) { return { key: x.key, label: x.label }; }); },
  wbBooks: gaiaWbCands,
  wbSaved: gaiaWbBooks,
  wbAuto: function (on) { return on === undefined ? gaiaWbAuto() : gaiaWbSetAuto(on); },
  wbLoad: gaiaWbLoad,
  wbSync: gaiaWbSync,
  wbSyncSoon: gaiaWbSyncSoon,
  wbPresets: function () { return GAIA_PRESET_DB ? GAIA_PRESET_DB.items.slice() : []; },
  reset: gaiaReset,
  testMode: gaiaTestMode,
  brief: function () { return briefGaiaPart().join('\n'); },
  fill: function (text, append) { return fillBox(text, append == null ? true : !!append); },
};
