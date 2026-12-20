  /* ---------- 账本 ---------- */
  function rosterRows(L) {
    const d = must();
    const rows = [];
    for (const name of Object.keys(L.roster)) {
      const qty = Number(L.roster[name]) || 0;
      if (qty <= 0) continue;
      const dd = drawnOf(L, name);
      const u = unitInIndex(d, name);
      if (!u) {
        /* 自己捏的单位不在世界书里，别把它算成「世界书已变更」 */
        const cu = customUnitDef(name);
        if (cu) {
          const calc = typeof unitCalc === 'function' ? unitCalc(cu) : null;
          const cuPr = calc ? calc.price : CUSTOM_UNIT_PRICE;
          const cuPw = calc ? calc.power : 0;
          rows.push({
            name: cu.name, qty: qty, price: cuPr, power: cuPw,
            basePower: calc ? calc.basePower : cuPw,
            stats: calc ? calc.stats : {},
            warBonus: calc ? calc.warBonus : {},
            work: cu.origin || '自建编制', type: '自定义单位', form: '原版', family: '',
            rank: typeof unitTierDef === 'function' ? unitTierDef(cu.tier).name : '',
            custom: true, drawn: dd,
          });
          continue;
        }
        rows.push({ name: name, qty: qty, price: 0, power: 0, work: '（世界书已变更）', type: '未知', form: '原版', missing: true, drawn: dd });
        continue;
      }
      const ref = typeof refitResolve === 'function' ? refitResolve(d, name) : null;
      const warRes = ref
        ? { basePower: ref.basePower, power: ref.power, stats: ref.stats, bonusMap: ref.warBonus }
        : (typeof gaiaWarApplyStats === 'function'
          ? gaiaWarApplyStats(u.stats, u.power)
          : { basePower: u.power, power: u.power, stats: u.stats, bonusMap: {} });
      rows.push({
        name: name, baseName: u.name, qty: qty,
        price: ref ? ref.price : u.price,
        basePrice: u.price,
        refitCost: ref ? ref.refitCost : 0,
        isRefit: !!(ref && ref.isRefit),
        refitSummary: ref ? ref.summary : '',
        refitDetail: ref ? ref.detailSummary : '',
        refitBonus: ref ? ref.refitBonus : {},
        power: warRes.power, basePower: warRes.basePower,
        stats: warRes.stats, warBonus: warRes.bonusMap,
        work: u.work, type: u.type, form: u.form, family: u.family, rank: u.rank || '', unique: !!u.unique, i: u.i,
        drawn: dd,
      });
    }
    rows.sort((a, b) => (b.price * b.qty) - (a.price * a.qty));
    return rows;
  }

  /** 轻量账本摘要：只读余额与编制总数，不构建/排序 rosterRows、不计算盖亚加成，供悬浮球与快照热路径使用。 */
  function ledgerQuick() {
    const L = readLedger();
    let count = 0;
    let kindCount = 0;
    const r = L.roster || {};
    const keys = Object.keys(r);
    for (let i = 0; i < keys.length; i += 1) {
      const q = Number(r[keys[i]]) || 0;
      if (q > 0) {
        count += q;
        kindCount += 1;
      }
    }
    return { money: L.money, spent: L.spent, count: count, kindCount: kindCount };
  }

  function ledger() {
    const L = readLedger();
    const roster = rosterRows(L);
    let count = 0, power = 0, listed = 0, drawnCost = 0;
    for (const r of roster) {
      count += r.qty;
      power += (r.power || 0) * r.qty;
      listed += (r.price || 0) * r.qty;
      drawnCost += (r.drawn || 0) * LUCKY_COST;
    }
    return {
      money: L.money, spent: L.spent, count: count, kindCount: roster.length, power: power, listed: listed,
      drawnCost: drawnCost, drawnCount: (L.drawn ? Object.keys(L.drawn).reduce((a, k) => a + (Number(L.drawn[k]) || 0), 0) : 0),
      roster: roster,
    };
  }

  function recruit(i, n, couponRate, refitPicks) {
    const d = must();
    const u = d.units[Number(i)];
    if (!u) return { ok: false, msg: '条目不存在' };

    const qty = clamp(Math.floor(Number(n) || 1), 1, 99999);
    const L = readLedger();
    if (u.unique) {
      const have = typeof refitOwnedCount === 'function' ? refitOwnedCount(L.roster, u.name) : (Number(L.roster[u.name]) || 0);
      if (have >= 1) {
        return { ok: false, msg: '「' + u.name + '」为唯一单位，当前编制已持有，无法重复招募' };
      }
      if (qty > 1) {
        return { ok: false, msg: '「' + u.name + '」为唯一单位，同时最多只能招募 1 个' };
      }
    }
    const ref = typeof refitCalc === 'function' ? refitCalc(u, refitPicks) : null;
    const unitPrice = ref ? ref.price : (u.price || 0);
    const rawCost = unitPrice * qty;
    const disc = (couponRate && rawCost > 0 && typeof couponPreview === 'function')
      ? couponPreview(rawCost, couponRate)
      : { ok: true, used: false, raw: rawCost, final: rawCost, saved: 0, rate: 0 };
    if (!disc.ok) return { ok: false, msg: disc.msg };
    const cost = disc.final;

    if (cost > L.money) {
      return { ok: false, msg: '资金不足：需要 ' + fmtMoney(cost) + ' CR，持有 ' + fmtMoney(L.money) + ' CR' };
    }

    const targetKey = (ref && ref.isRefit && typeof refitRegisterVariant === 'function')
      ? refitRegisterVariant(u, ref.picks)
      : u.name;

    L.money -= cost;
    L.spent += cost;
    L.roster[targetKey] = (Number(L.roster[targetKey]) || 0) + qty;
    const commitRecruit = function () {
      writeLedger(L);
      if (disc.used && typeof couponConsume === 'function') couponConsume(disc.rate, disc.saved);
    };
    if (typeof batchVars === 'function') batchVars('chat', commitRecruit);
    else commitRecruit();
    try { recruitWbSyncSoon({}); } catch (e) { swallow('noisy', '同步招募世界书开关', e); }
    return {
      ok: true, name: targetKey, baseName: u.name,
      isRefit: !!(ref && ref.isRefit), refitCost: ref ? ref.refitCost : 0,
      cost: cost, rawCost: rawCost, saved: disc.saved, couponRate: disc.rate, money: L.money, qty: qty,
    };
  }

  function recruitByName(name, n, couponRate, refitPicks) {
    const d = must();
    const u = unitInIndex(d, name);
    if (!u) return { ok: false, msg: '该单位已不在世界书中' };
    let picks = refitPicks;
    if (picks === undefined && typeof refitGetVariant === 'function') {
      const v = refitGetVariant(name);
      if (v) picks = v.picks;
    }
    return recruit(u.i, n, couponRate, picks);
  }

  /** 将编制中已持有的 n 个单位（原版或某改装方案）改装为新方案，仅按单车差价扣款或退款。 */
  function refitConvert(fromKey, toPicks, n) {
    const d = must();
    const fk = clean(fromKey);
    if (!fk) return { ok: false, msg: '未指定要改装的单位' };
    const L = readLedger();
    const have = Number(L.roster[fk]) || 0;
    if (have <= 0) return { ok: false, msg: '编制中没有「' + fk + '」' };
    const fromRef = typeof refitResolve === 'function' ? refitResolve(d, fk) : null;
    if (!fromRef || !fromRef.u) return { ok: false, msg: '该单位已不在世界书中，无法改装' };
    const u = fromRef.u;
    const toRef = refitCalc(u, toPicks);
    const toKey = toRef.isRefit ? refitRegisterVariant(u, toRef.picks) : u.name;
    if (toKey === fk) return { ok: false, msg: '改装方案未变化' };

    const take = clamp(Math.floor(Number(n) || 1), 1, have);
    const diffPerUnit = toRef.price - fromRef.price;
    const totalDiff = diffPerUnit * take;
    if (totalDiff > 0 && totalDiff > L.money) {
      return { ok: false, msg: '资金不足：改装差价需要 ' + fmtMoney(totalDiff) + ' CR，持有 ' + fmtMoney(L.money) + ' CR' };
    }

    const dd = drawnOf(L, fk);
    const moveDrawn = Math.min(dd, take);
    if (moveDrawn > 0) {
      bumpDrawn(L, fk, -moveDrawn);
      bumpDrawn(L, toKey, moveDrawn);
    }

    L.roster[fk] = have - take;
    if (L.roster[fk] <= 0) delete L.roster[fk];
    L.roster[toKey] = (Number(L.roster[toKey]) || 0) + take;
    L.money -= totalDiff;
    L.spent = Math.max(0, L.spent + totalDiff);
    writeLedger(L);
    legionPrune();
    try { if (typeof presencePrune === 'function') presencePrune(); } catch (e) { swallow('noisy', '清理在场态残留', e); }
    try { if (typeof refitPrune === 'function') refitPrune(); } catch (e) { swallow('noisy', '清理改装变体残留', e); }
    try { recruitWbSyncSoon({}); } catch (e) { swallow('noisy', '同步招募世界书开关', e); }
    try { syncFab(); } catch (e) { swallow('noisy', '摆放浮窗', e); }
    return {
      ok: true, fromKey: fk, toKey: toKey, qty: take,
      diffPerUnit: diffPerUnit, totalDiff: totalDiff, money: L.money,
    };
  }

  function refund(name, n) {
    const d = must();
    const want = Math.max(1, Math.floor(Number(n) || 1));
    const L = readLedger();
    const have = Number(L.roster[name]) || 0;
    if (have <= 0) return { ok: false, msg: '编制中没有该单位' };

    const ref = typeof refitResolve === 'function' ? refitResolve(d, name) : null;
    const u = ref ? ref.u : unitInIndex(d, name);
    /* 自定义单位按自建公式/手动单价退：它在世界书里查不到价。 */
    const unitPrice = ref ? ref.price : (u ? (u.price || 0) : (customUnitDef(name) ? (typeof customUnitPrice === 'function' ? customUnitPrice(name) : CUSTOM_UNIT_PRICE) : 0));
    const take = Math.min(want, have);

    // 先退「花钱买的」份额（按设定价），再退抽奖来的（按实付 500），
    // 这样任何组合下退款都不会超过实付，抽奖也没法倒卖。
    const dd = drawnOf(L, name);
    const drawTake = Math.max(0, take - (have - dd));
    const paidTake = take - drawTake;
    const back = unitPrice * paidTake + LUCKY_COST * drawTake;

    if (drawTake > 0) bumpDrawn(L, name, -drawTake);
    L.roster[name] = have - take;
    if (L.roster[name] <= 0) delete L.roster[name];
    L.money += back;
    L.spent = Math.max(0, L.spent - back);
    writeLedger(L);
    legionPrune();
    try { if (typeof presencePrune === 'function') presencePrune(); } catch (e) { swallow('noisy', '清理在场态残留', e); }
    try { if (typeof refitPrune === 'function') refitPrune(); } catch (e) { swallow('noisy', '清理改装变体残留', e); }
    try { if (typeof unitSyncSoon === 'function') unitSyncSoon({}); } catch (e) { swallow('noisy', '同步自建单位世界书', e); }
    try { if (typeof gaiaWbSyncSoon === 'function') gaiaWbSyncSoon({}); } catch (e) { swallow('noisy', '同步盖亚世界书', e); }
    try { recruitWbSyncSoon({}); } catch (e) { swallow('noisy', '同步招募世界书开关', e); }
    return { ok: true, refund: back, money: L.money, qty: take, drawQty: drawTake };
  }

  function setMoney(n) {
    const L = readLedger();
    L.money = Math.max(0, Math.floor(Number(n) || 0));
    writeLedger(L);
    return L.money;
  }

  function addMoney(n) {
    const L = readLedger();
    const delta = Math.floor(Number(n) || 0);
    L.money = Math.max(0, L.money + delta);
    writeLedger(L);
    return L.money;
  }

  function clearRoster() {
    const d = must();
    const L = readLedger();
    let back = 0;
    for (const name of Object.keys(L.roster)) {
      const qty = Number(L.roster[name]) || 0;
      if (qty <= 0) continue;
      const ref = typeof refitResolve === 'function' ? refitResolve(d, name) : null;
      const u = ref ? ref.u : unitInIndex(d, name);
      const dd = drawnOf(L, name);
      const paidQty = Math.max(0, qty - dd);
      const pr = ref ? ref.price : (u ? (u.price || 0) : (customUnitDef(name) ? (typeof customUnitPrice === 'function' ? customUnitPrice(name) : CUSTOM_UNIT_PRICE) : 0));
      back += pr * paidQty + LUCKY_COST * dd;
    }
    L.money += back;
    L.spent = 0;
    L.roster = {};
    L.drawn = {};
    writeLedger(L);
    legionPrune();
    try { if (typeof presencePrune === 'function') presencePrune(); } catch (e) { swallow('noisy', '清理在场态残留', e); }
    try { if (typeof refitPrune === 'function') refitPrune(); } catch (e) { swallow('noisy', '清理改装变体残留', e); }
    try { if (typeof unitSyncSoon === 'function') unitSyncSoon({}); } catch (e) { swallow('noisy', '同步自建单位世界书', e); }
    try { if (typeof gaiaWbSyncSoon === 'function') gaiaWbSyncSoon({}); } catch (e) { swallow('noisy', '同步盖亚世界书', e); }
    try { recruitWbSyncSoon({}); } catch (e) { swallow('noisy', '同步招募世界书开关', e); }
    return { refund: back, money: L.money };
  }

  /**
   * 幸运抽奖：花 500 CR 从全部单位里等概率抽 1 个，直接进编制。
   * 抽到什么都算数——这是彩票，不是购物。
   */
  function luckyDraw(opt) {
    const o = opt || {};
    const d = must();
    const L = readLedger();
    const cost = Math.max(1, Math.floor(Number(o.cost) || LUCKY_COST));
    if (L.money < cost) {
      return { ok: false, msg: '资金不足：抽奖需要 ' + fmtMoney(cost) + ' CR，持有 ' + fmtMoney(L.money) + ' CR' };
    }
    const roster = (L && L.roster && typeof L.roster === 'object') ? L.roster : {};
    const pool = d.units.filter(function (x) {
      const own = typeof refitOwnedCount === 'function' ? refitOwnedCount(roster, x.name) : (Number(roster[x.name]) || 0);
      return !(x && x.unique && own > 0);
    });
    if (!pool.length) return { ok: false, msg: '当前数据库里没有可抽取的单位（唯一单位均已持有）' };

    // opt.pick 只在测试里用，正常调用一律走随机
    const u = typeof o.pick === 'function' ? o.pick(pool) : pool[Math.floor(Math.random() * pool.length)];
    if (!u) return { ok: false, msg: '抽奖失败：没有抽到单位' };

    L.money -= cost;
    L.spent += cost;
    L.roster[u.name] = (Number(L.roster[u.name]) || 0) + 1;
    bumpDrawn(L, u.name, 1);
    writeLedger(L);
    try { recruitWbSyncSoon({}); } catch (e) { swallow('noisy', '同步招募世界书开关', e); }
    try { syncFab(); } catch(e){ swallow('noisy', '摆放浮窗', e); }

    return {
      ok: true,
      unit: {
        name: u.name, type: u.type, work: u.work, form: u.form, family: u.family,
        price: u.price, power: u.power, i: u.i,
      },
      cost: cost,
      money: L.money,
      count: ledger().count,
    };
  }
