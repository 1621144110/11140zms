  /* ---------- 军团 ----------
     军团是编制下面的一层编组：从账本里挑单位出来组成一支，指定一名英雄/领主（或史诗及以上单位）当团长。
     它不动账本——编制是唯一的货源，军团只是引用（借调），撤编就把那一行删掉。
     【单位类型】/【兵种层级】在世界书里是自由文本，所以团长资格按 type / rank / family / 名字 / 自建评级走。 */
  function legionLeaderOk(u) {
    if (!u) return false;
    const trName = (u.tier && typeof unitTierDef === 'function') ? unitTierDef(u.tier).name : '';
    return LEGION_LEADER_RE.test([u.type, u.rank, u.family, u.name, trName].join(' '));
  }

  function readLegions() {
    let raw = null;
    try {
      const bag = getVariables({ type: 'chat' });
      raw = bag ? bag[VAR_LEGIONS] : null;
    } catch (e) { raw = null; }
    const o = raw && typeof raw === 'object' ? raw : {};
    const list = Array.isArray(o.list) ? o.list : [];
    const out = [];
    for (const lg of list.slice(0, LEGIONS_MAX)) {
      if (!lg || typeof lg !== 'object') continue;
      const rows = [];
      for (const r of (Array.isArray(lg.rows) ? lg.rows : [])) {
        if (!r || typeof r !== 'object') continue;
        const name = String(r.name || '').trim();
        if (!name || rows.some(x => x.name === name)) continue;
        let qty = Math.floor(Number(r.qty));
        if (!isFinite(qty) || qty < 1) qty = 1;
        rows.push({ name: name, qty: qty });
        if (rows.length >= LEGION_ROWS_MAX) break;
      }
      out.push({
        id: String(lg.id || '').trim() || ('lg-' + (out.length + 1)),
        name: String(lg.name || '').trim().slice(0, 24) || ('军团 ' + (out.length + 1)),
        leader: String(lg.leader || '').trim().slice(0, 60),
        cmd: String(lg.cmd || '').trim().slice(0, LEGION_CMD_MAX),
        rows: rows,
      });
    }
    return { list: out };
  }

  function writeLegions(S) {
    const out = {
      list: ((S && S.list) || []).slice(0, LEGIONS_MAX).map(function (lg) {
        return {
          id: String(lg.id || ''), name: String(lg.name || '').slice(0, 24),
          leader: String(lg.leader || '').slice(0, 60),
          cmd: String(lg.cmd || '').slice(0, LEGION_CMD_MAX),
          rows: (lg.rows || []).slice(0, LEGION_ROWS_MAX).map(function (r) {
            return { name: String(r.name || ''), qty: Math.max(1, Math.floor(Number(r.qty) || 1)) };
          }),
        };
      }),
    };
    try { setVar('chat', VAR_LEGIONS, out); } catch(e){ swallow('invariant', '写入存储', e); }
    return out;
  }

  function legionFind(S, id) {
    const key = String(id == null ? '' : id);
    return S.list.find(function (x) { return x.id === key; }) || null;
  }

  function legionNewId(S) {
    const used = {};
    S.list.forEach(function (x) { used[x.id] = 1; });
    let n = 1;
    while (used['lg-' + n]) n++;
    return 'lg-' + n;
  }

  /** 面板要的全部数据：每支军团的行（带世界书里的类型/价格/战力、编制里的持有量）+ 合计。 */
  function legionState() {
    let d = null;
    try { d = Engine.index(); } catch (e) { d = null; }
    const L = readLedger();
    const S = readLegions();
    const list = S.list.map(function (lg) {
      const rows = lg.rows.map(function (r) {
        const u = d ? unitInIndex(d, r.name) : null;
        const cu = u ? null : customUnitDef(r.name);
        const have = Number(L.roster[r.name]) || 0;
        const warPow = u ? (typeof gaiaWarApplyStats === 'function' ? gaiaWarApplyStats(u.stats, u.power).power : u.power)
          : (cu ? (typeof customUnitPower === 'function' ? customUnitPower(cu) : 0) : 0);
        const cuPr = cu ? (typeof customUnitPrice === 'function' ? customUnitPrice(cu) : CUSTOM_UNIT_PRICE) : 0;
        return {
          name: r.name, qty: r.qty, have: have, over: r.qty > have,
          type: u ? u.type : (cu ? '自定义单位' : '未知'), work: u ? u.work : (cu ? (cu.origin || '自建编制') : '（世界书里没有）'),
          form: u ? u.form : '原版', price: u ? u.price : cuPr, power: warPow,
          missing: !u && !cu, leaderOk: legionLeaderOk(u || cu), isLeader: r.name === lg.leader,
        };
      });
      let count = 0, power = 0, value = 0;
      rows.forEach(function (r) { count += r.qty; power += (r.power || 0) * r.qty; value += (r.price || 0) * r.qty; });
      const lead = rows.find(function (r) { return r.name === lg.leader; }) || null;
      const cmd = String(lg.cmd || '');
      let why = '';
      if (!rows.length) why = '军团还是空的，把编制里的单位拖进来';
      else if (!lg.leader) why = '还没指定团长';
      else if (!lead) why = '团长不在这个军团里';
      else if (!lead.leaderOk) why = '团长只能是英雄/领主或史诗及以上单位';
      return {
        id: lg.id, name: lg.name, leader: lg.leader, cmd: cmd,
        rows: rows, count: count, power: power, value: value,
        leaderOk: !!lead && lead.leaderOk, why: why, ready: rows.length > 0 && !!lead && lead.leaderOk,
      };
    });
    let totalUnits = 0, totalPower = 0, totalValue = 0;
    list.forEach(function (x) { totalUnits += x.count; totalPower += x.power; totalValue += x.value; });
    return {
      list: list, count: list.length, totalUnits: totalUnits, totalPower: totalPower, totalValue: totalValue,
      max: LEGIONS_MAX, rowsMax: LEGION_ROWS_MAX, leaderTypes: LEGION_LEADER_TYPES.slice(),
      cmdMax: LEGION_CMD_MAX,
      ready: list.filter(function (x) { return x.ready; }).length,
    };
  }

  /** 编制缩水（遣散 / 清空 / 结算退款）之后，把军团里已经不存在或超量的行收拢回来。 */
  function legionPrune() {
    const L = readLedger();
    const S = readLegions();
    let changed = false;
    S.list.forEach(function (lg) {
      const rows = [];
      lg.rows.forEach(function (r) {
        const have = Number(L.roster[r.name]) || 0;
        if (have <= 0) { changed = true; return; }
        const qty = Math.min(have, r.qty);
        if (qty !== r.qty) changed = true;
        rows.push({ name: r.name, qty: qty });
      });
      if (rows.length !== lg.rows.length) changed = true;
      lg.rows = rows;
      if (lg.leader && !rows.some(function (r) { return r.name === lg.leader; })) {
        lg.leader = '';
        changed = true;
      }
    });
    if (changed) writeLegions(S);
    return changed;
  }

  function legionCreate(name) {
    const S = readLegions();
    if (S.list.length >= LEGIONS_MAX) return { ok: false, msg: '最多 ' + LEGIONS_MAX + ' 支军团' };
    const id = legionNewId(S);
    const nm = String(name == null ? '' : name).trim().slice(0, 24) || ('军团 ' + (S.list.length + 1));
    S.list.push({ id: id, name: nm, leader: '', rows: [] });
    writeLegions(S);
    return { ok: true, id: id, state: legionState() };
  }

  function legionRename(id, name) {
    const S = readLegions();
    const lg = legionFind(S, id);
    if (!lg) return { ok: false, msg: '军团不存在' };
    const v = String(name == null ? '' : name).trim().slice(0, 24);
    if (v) lg.name = v;
    writeLegions(S);
    return { ok: true, state: legionState() };
  }

  function legionRemove(id) {
    const S = readLegions();
    const i = S.list.findIndex(function (x) { return x.id === String(id == null ? '' : id); });
    if (i < 0) return { ok: false, msg: '军团不存在' };
    S.list.splice(i, 1);
    writeLegions(S);
    try { if (typeof presencePrune === 'function') presencePrune(); } catch (e) {}
    return { ok: true, state: legionState() };
  }

  function legionAdd(id, unitName, qty) {
    const S = readLegions();
    const lg = legionFind(S, id);
    if (!lg) return { ok: false, msg: '军团不存在' };
    const nm = String(unitName == null ? '' : unitName).trim();
    if (!nm) return { ok: false, msg: '没拿到单位名' };
    const L = readLedger();
    const have = Number(L.roster[nm]) || 0;
    if (have <= 0) return { ok: false, msg: '编制里没有「' + nm + '」' };
    const row = lg.rows.find(function (r) { return r.name === nm; }) || null;
    if (!row && lg.rows.length >= LEGION_ROWS_MAX) {
      return { ok: false, msg: '一支军团最多 ' + LEGION_ROWS_MAX + ' 类单位' };
    }
    const add = Math.max(1, Math.floor(Number(qty) || 1));
    const cur = row ? row.qty : 0;
    const next = Math.min(have, cur + add);
    if (next === cur) return { ok: false, msg: '编制里只有 ' + have + ' 个，已经全在这个军团里了' };
    if (row) row.qty = next; else lg.rows.push({ name: nm, qty: next });
    writeLegions(S);
    return { ok: true, added: next - cur, state: legionState() };
  }

  function legionSetQty(id, unitName, qty) {
    const S = readLegions();
    const lg = legionFind(S, id);
    if (!lg) return { ok: false, msg: '军团不存在' };
    const nm = String(unitName == null ? '' : unitName).trim();
    const i = lg.rows.findIndex(function (r) { return r.name === nm; });
    if (i < 0) return { ok: false, msg: '这个军团里没有「' + nm + '」' };
    const L = readLedger();
    const have = Number(L.roster[nm]) || 0;
    const n = Math.floor(Number(qty) || 0);
    if (n <= 0 || have <= 0) {
      lg.rows.splice(i, 1);
      if (lg.leader === nm) lg.leader = '';
      writeLegions(S);
      return { ok: true, state: legionState() };
    }
    lg.rows[i].qty = Math.min(have, n);
    writeLegions(S);
    return { ok: true, state: legionState() };
  }

  function legionSetLeader(id, name) {
    const S = readLegions();
    const lg = legionFind(S, id);
    if (!lg) return { ok: false, msg: '军团不存在' };
    const nm = String(name == null ? '' : name).trim();
    if (!nm) { lg.leader = ''; writeLegions(S); return { ok: true, state: legionState() }; }
    const row = lg.rows.find(function (r) { return r.name === nm; });
    if (!row) return { ok: false, msg: '「' + nm + '」不在这个军团里，先把单位拖进来' };
    if (!legionLeaderOk(unitByName(nm) || customUnitDef(nm))) return { ok: false, msg: '团长只能是英雄/领主或史诗及以上单位（「' + nm + '」不是）' };
    lg.leader = nm;
    writeLegions(S);
    return { ok: true, state: legionState() };
  }

  /** 军团指令：一句作战意图。它不进账本，只是给模型的命令，摘要里原样带出去。 */
  function legionSetCmd(id, text) {
    const S = readLegions();
    const lg = legionFind(S, id);
    if (!lg) return { ok: false, msg: '军团不存在' };
    const v = String(text == null ? '' : text).replace(/\s+/g, ' ').trim().slice(0, LEGION_CMD_MAX);
    lg.cmd = v;
    writeLegions(S);
    return { ok: true, cmd: v, state: legionState() };
  }
