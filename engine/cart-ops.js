  /* ---------------- 购物车 ---------------- */
  /* 购物车只存「名字 → 数量」，结算时才按当前数据库重新查价。
     这样换库/世界书改价后，车里的东西不会带着旧价成交。 */

  /* 数量不设上限：购物车真正的约束是钱和仓库存量。这里只挡住
     NaN、负数和 Infinity，免得脏数据把总数算成 null。 */
  function cartQty(n, min) {
    const m = Number(min) || 0;
    const v = Math.floor(Number(n));
    if (!isFinite(v) || v < m) return m;
    return v;
  }

  function readCartMap(varKey) {
    const raw = getVar('chat', varKey);
    if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
      const out = {};
      for (const k of Object.keys(raw)) {
        const n = Math.floor(Number(raw[k]) || 0);
        if (k && isFinite(n) && n > 0) out[k] = n;
      }
      return out;
    }
    return {};
  }

  function readCart() { return readCartMap(VAR_CART); }
  function writeCart(c) { setVar('chat', VAR_CART, c); }

  /* 车里的「提取件」：从集团仓库拿出来的物资，0 CR 随车结算。
     单独一个变量，免得把「单位名 → 数量」的车型搅浑。 */
  function readCartFree() { return readCartMap(VAR_CART_FREE); }
  function writeCartFree(c) { setVar('chat', VAR_CART_FREE, c); }

  /* 车里的「自定义单位件」：自己捏的单位，不在世界书里，按一口价走。
     和提取件一样单独一个变量，理由都是「cartResolve 只认数据库」。 */
  function readCartUnit() { return readCartMap(VAR_CART_UNIT); }
  function writeCartUnit(c) { setVar('chat', VAR_CART_UNIT, c); }

  /** 自定义单位件解析：按单位工坊公式/手动价核算，测试模式免单 0 CR。 */
  function cartUnitResolve(units) {
    const test = typeof gaiaTestMode === 'function' && gaiaTestMode();
    const items = [];
    let total = 0, count = 0;
    for (const name of Object.keys(units || {})) {
      const qty = units[name];
      const unitPrice = test ? 0 : (typeof customUnitPrice === 'function' ? customUnitPrice(name) : CUSTOM_UNIT_PRICE);
      const power = typeof customUnitPower === 'function' ? customUnitPower(name) : 0;
      const cost = unitPrice * qty;
      total += cost;
      count += qty;
      items.push({
        name: name, qty: qty, price: unitPrice, power: power, cost: cost,
        type: '自定义单位', work: '自建编制', form: '原版', custom: true,
        testFree: test,
      });
    }
    return { items: items, total: total, count: count };
  }

  function cartUnitList() {
    return cartUnitResolve(readCartUnit());
  }

  /** 加一辆自定义单位。重名累加（用户确认：连点两次就是 ×2）。 */
  function cartAddUnit(name, n) {
    const nm = String(name || '').trim();
    if (!nm) return { ok: false, msg: '没有指定单位' };
    const qty = cartQty(n, 1);
    const units = readCartUnit();
    const next = Object.assign({}, units);
    next[nm] = (Number(units[nm]) || 0) + qty;
    /* 闸门要按「合并后」的整单算：数据库单位 + 提取件 + 自定义单位，
       不然加一辆自定义单位时看不到数据库那半边的钱。 */
    const gate = cartUnitGate(next);
    if (!gate.ok) return gate;
    writeCartUnit(next);
    return { ok: true, name: nm, qty: next[nm], cart: cartList() };
  }

  function cartSetUnit(name, qty) {
    const nm = String(name || '').trim();
    const n = Math.floor(Number(qty) || 0);
    if (!nm) return { ok: false, msg: '没有指定单位' };
    const units = readCartUnit();
    const next = Object.assign({}, units);
    if (n <= 0) delete next[nm];
    else next[nm] = n;
    // 只在「加量」时过闸门；减量/移除永远放行
    if (n > (units[nm] || 0)) {
      const gate = cartUnitGate(next);
      if (!gate.ok) return gate;
    }
    writeCartUnit(next);
    return { ok: true, cart: cartList() };
  }

  function cartRemoveUnit(name) {
    const nm = String(name || '').trim();
    const units = readCartUnit();
    delete units[nm];
    writeCartUnit(units);
    return { ok: true, cart: cartList() };
  }

  /** 提取件解析：按仓库当前存量核算，0 CR。仓库里已经没有的算 missing。 */
  function cartFreeResolve(free) {
    const g = readGroup();
    const items = [];
    const missing = [];
    let count = 0;
    for (const name of Object.keys(free || {})) {
      const qty = free[name];
      const st = g.store ? g.store[name] : null;
      const stock = st ? (Number(st.n) || 0) : 0;
      if (!st || stock <= 0) { missing.push({ name: name, qty: qty }); continue; }
      count += qty;
      items.push({
        name: name, qty: qty, price: 0, cost: 0, unit: st.unit || '',
        type: '仓库提取', work: '', form: '', free: true, stock: stock,
      });
    }
    return { items: items, missing: missing, count: count };
  }

  function cartFreeList() {
    const r = cartFreeResolve(readCartFree());
    r.total = 0;
    return r;
  }

  /** 提到车上：数量不能超过仓库现有存量（车上已有同名的先占额度）。 */
  function cartAddFree(name, n) {
    const nm = String(name || '').trim();
    if (!nm) return { ok: false, msg: '没有指定物资' };
    const g = readGroup();
    const st = g.store ? g.store[nm] : null;
    const stock = st ? Math.floor(Number(st.n) || 0) : 0;
    if (stock <= 0) return { ok: false, msg: '仓库里没有「' + nm + '」' };
    const free = readCartFree();
    const already = Number(free[nm]) || 0;
    const left = Math.max(0, stock - already);
    if (left <= 0) {
      return { ok: false, msg: '「' + nm + '」已经全提进车里了（仓库 ' + stock + '，车上 ' + already + '）' };
    }
    const want = Math.floor(Number(n) || 1);
    if (want > left) {
      return { ok: false, msg: '仓库里只有 ' + stock + (st.unit || '') + '，车上已占 ' + already + '，最多还能提 ' + left };
    }
    const qty = Math.max(1, want);
    const next = Object.assign({}, free);
    next[nm] = already + qty;
    writeCartFree(next);
    return { ok: true, name: nm, qty: next[nm], cart: cartList() };
  }

  function cartSetFree(name, qty) {
    const nm = String(name || '').trim();
    const n = Math.floor(Number(qty) || 0);
    if (!nm) return { ok: false, msg: '没有指定物资' };
    const free = readCartFree();
    const next = Object.assign({}, free);
    if (n <= 0) delete next[nm];
    else {
      const g = readGroup();
      const st = g.store ? g.store[nm] : null;
      const stock = st ? Math.floor(Number(st.n) || 0) : 0;
      if (n > stock) return { ok: false, msg: '仓库里只有 ' + stock + (st ? (st.unit || '') : '') };
      next[nm] = n;
    }
    writeCartFree(next);
    return { ok: true, cart: cartList() };
  }

  /** 把车里的名字解析成当前数据库里的完整条目；查不到的单独列出来。 */
  function cartResolve(cart) {
    const d = must();
    const items = [];
    const missing = [];
    let total = 0, count = 0;
    for (const name of Object.keys(cart)) {
      const qty = cart[name];
      const ref = typeof refitResolve === 'function' ? refitResolve(d, name) : null;
      const u = ref ? ref.u : unitInIndex(d, name);
      if (!u) { missing.push({ name: name, qty: qty }); continue; }
      const unitPrice = ref ? ref.price : (u.price || 0);
      const cost = unitPrice * qty;
      total += cost;
      count += qty;
      items.push({
        name: name, baseName: u.name, qty: qty,
        price: unitPrice, basePrice: u.price || 0,
        refitCost: ref ? ref.refitCost : 0,
        isRefit: !!(ref && ref.isRefit),
        refitSummary: ref ? ref.summary : '',
        cost: cost,
        type: u.type, work: u.work, form: u.form, family: u.family,
        unique: !!u.unique, power: ref ? ref.power : u.power, i: u.i,
      });
    }
    items.sort((a, b) => b.cost - a.cost);
    const money = readLedger().money;
    return { items: items, missing: missing, total: total, count: count, money: money, enough: total <= money };
  }

  /** 把「提取件」并进整单：0 CR，数量要够仓库。 */
  function cartMergeFree(r) {
    const f = cartFreeResolve(readCartFree());
    if (!f.items.length && !f.missing.length) return r;
    r.items = r.items.concat(f.items);
    r.count += f.count;
    r.free = f.items;
    r.missing = r.missing.concat(f.missing);
    // 车上提取件要的数量超过仓库存量
    r.shortFree = f.items.filter(function (it) { return it.qty > it.stock; });
    return r;
  }

  /** 把「自定义单位件」并进整单：一口价，名字照抄，不进数据库查。 */
  function cartMergeUnit(r) {
    const u = cartUnitResolve(readCartUnit());
    if (!u.items.length) return r;
    r.items = (r.items || []).concat(u.items);
    r.count += u.count;
    r.total = (Number(r.total) || 0) + u.total;
    r.custom = u.items;
    /* 合并后总价变了，enough / short 得跟着重算，不然面板会显示「钱够」但结算拒绝。 */
    if (r.money !== undefined) {
      r.enough = r.total <= r.money;
      r.short = Math.max(0, r.total - r.money);
    }
    return r;
  }

  /** 只算自定义单位那一份的加购闸门（合并数据库 + 提取件一起判断）。 */
  function cartUnitGate(nextUnit) {
    const test = typeof gaiaTestMode === 'function' && gaiaTestMode();
    const money = readLedger().money;
    let r = cartMergeFree(cartResolve(readCart()));
    const u = cartUnitResolve(nextUnit);
    const total = (Number(r.total) || 0) + u.total;
    if (r.shortFree && r.shortFree.length) {
      const it = r.shortFree[0];
      return {
        ok: false,
        msg: '「' + it.name + '」车上要 ' + it.qty + '，仓库只剩 ' + it.stock + '：先把数量改小',
        cart: cartList(),
      };
    }
    if (!(money > 0) && !(test && total === 0)) {
      return {
        ok: false, locked: true, short: 0,
        msg: '余额 ' + fmtMoney(money) + ' CR，已经见底：等账本把余额补回正数再往车里加',
        cart: cartList(),
      };
    }
    if (r.missing.length) {
      return {
        ok: false,
        msg: '车里有已经不在数据库的单位：' + r.missing.map(function (m) { return m.name; }).slice(0, 3).join('、') + '，先移出去再加',
        cart: cartList(),
      };
    }
    if (total > money) {
      return {
        ok: false, short: total - money,
        msg: '余额不够整单：加进去要 ' + fmtMoney(total) + ' CR，余额 ' + fmtMoney(money)
          + ' CR，还差 ' + fmtMoney(total - money) + ' CR',
        cart: cartList(),
      };
    }
    return { ok: true, total: total, money: money };
  }

  function cartList() {
    const r = cartMergeUnit(cartMergeFree(cartResolve(readCart())));
    const rawTotal = r.total;
    const armed = (rawTotal > 0 && typeof couponArmedCart === 'function') ? couponArmedCart() : 0;
    const disc = (armed && typeof couponCalc === 'function')
      ? couponCalc(rawTotal, armed)
      : { raw: rawTotal, final: rawTotal, saved: 0, rate: 0 };
    r.rawTotal = rawTotal;
    r.total = disc.final;
    r.saved = disc.saved;
    r.couponRate = disc.rate;
    r.enough = r.money >= r.total;
    r.short = Math.max(0, r.total - r.money);
    // 余额见底（≤ 0）时锁车：只有账本把余额补回正数才能继续加购
    r.locked = !(r.money > 0);
    return r;
  }

  /** 加购闸门：余额 ≤ 0 一律拒绝；加购后的整单价不得超过当前余额。
      结算本身允许透支（见 cartCheckout），所以这里只拦「主动加购」。 */
  function cartGate(next) {
    const money = readLedger().money;
    /* 自定义单位件在车上会一直占着钱，所以判断「加数据库单位」时也得把它算进去，
       否则先塞三辆 114514 的自定义单位、再往车里塞爆弹枪，闸门会以为还有钱。 */
    const r = cartMergeUnit(cartMergeFree(cartResolve(next)));
    if (r.shortFree && r.shortFree.length) {
      const it = r.shortFree[0];
      return {
        ok: false,
        msg: '「' + it.name + '」车上要 ' + it.qty + '，仓库只剩 ' + it.stock + '：先把数量改小',
        cart: cartList(),
      };
    }
    // 余额见底时只拦「要花车的单」：纯提取件（0 CR）与测试模式免单自定义件照常放行
    const onlyFree = r.items.length > 0 && r.items.every(function (it) { return !!it.free || !!it.testFree; });
    if (!(money > 0) && !onlyFree) {
      return {
        ok: false, locked: true, short: 0,
        msg: '余额 ' + fmtMoney(money) + ' CR，已经见底：等账本把余额补回正数再往车里加',
        cart: cartList(),
      };
    }
    if (r.missing.length) {
      return {
        ok: false,
        msg: '车里有已经不在数据库的单位：' + r.missing.map(m => m.name).slice(0, 3).join('、') + '，先移出去再加',
        cart: cartList(),
      };
    }
    if (r.total > money) {
      return {
        ok: false, short: r.total - money,
        msg: '余额不够整单：加进去要 ' + fmtMoney(r.total) + ' CR，余额 ' + fmtMoney(money)
          + ' CR，还差 ' + fmtMoney(r.total - money) + ' CR',
        cart: cartList(),
      };
    }
    return { ok: true, total: r.total, money: money };
  }

  function cartUniqueError(d, nm, wantQty, ledgerOverride, cartOverride) {
    const u = unitInIndex(d, nm);
    if (!u || !u.unique) return '';
    const L = ledgerOverride || readLedger();
    const have = (L && L.roster)
      ? (typeof refitOwnedCount === 'function' ? refitOwnedCount(L.roster, u.name) : (Number(L.roster[u.name]) || 0))
      : 0;
    if (have >= 1) return '「' + u.name + '」为唯一单位，当前编制已持有，无法重复招募';
    const inCart = (cartOverride && typeof refitOwnedCount === 'function')
      ? refitOwnedCount(cartOverride, u.name)
      : wantQty;
    if (wantQty > 1 || inCart > 1) return '「' + u.name + '」为唯一单位，同时最多只能招募 1 个';
    return '';
  }

  function cartAdd(name, n, refitPicks) {
    const nm = String(name || '').trim();
    if (!nm) return { ok: false, msg: '没有指定单位' };
    const d = must();
    const u = unitInIndex(d, nm);
    if (!u) return { ok: false, msg: '该单位不在当前数据库' };
    const targetKey = (refitPicks !== undefined && typeof refitRegisterVariant === 'function')
      ? refitRegisterVariant(u, refitPicks)
      : nm;
    const qty = cartQty(n, 1);
    const cart = readCart();
    const next = Object.assign({}, cart);
    next[targetKey] = (Number(cart[targetKey]) || 0) + qty;
    const uErr = cartUniqueError(d, targetKey, next[targetKey], null, next);
    if (uErr) return { ok: false, msg: uErr, cart: cartList() };
    const gate = cartGate(next);
    if (!gate.ok) return gate;
    writeCart(next);
    return { ok: true, name: targetKey, qty: next[targetKey], cart: cartList() };
  }

  function cartSet(name, qty) {
    const nm = String(name || '').trim();
    const n = Math.floor(Number(qty) || 0);
    if (!nm) return { ok: false, msg: '没有指定单位' };
    const cart = readCart();
    const next = Object.assign({}, cart);
    if (n <= 0) delete next[nm];
    else next[nm] = n;
    // 只在「加量」时过闸门；减量/移除永远放行
    if (n > (cart[nm] || 0)) {
      const uErr = cartUniqueError(must(), nm, n, null, next);
      if (uErr) return { ok: false, msg: uErr, cart: cartList() };
      const gate = cartGate(next);
      if (!gate.ok) return gate;
    }
    writeCart(next);
    if (n <= 0) { try { if (typeof refitPrune === 'function') refitPrune(); } catch (e) {} }
    return { ok: true, cart: cartList() };
  }

  function cartRemove(name) {
    const nm = String(name || '').trim();
    const cart = readCart();
    delete cart[nm];
    writeCart(cart);
    const free = readCartFree();
    if (free[nm]) { delete free[nm]; writeCartFree(free); }
    const cus = readCartUnit();
    if (cus[nm]) { delete cus[nm]; writeCartUnit(cus); }
    return { ok: true, cart: cartList() };
  }

  function cartClear() {
    writeCart({});
    writeCartFree({});
    writeCartUnit({});
    try { if (typeof unitSyncSoon === 'function') unitSyncSoon({}); } catch (e) { swallow('noisy', '同步自建单位世界书', e); }
    try { if (typeof gaiaWbSyncSoon === 'function') gaiaWbSyncSoon({}); } catch (e) { swallow('noisy', '同步盖亚世界书', e); }
    return { ok: true, cart: cartList() };
  }

  /** 发送消息时自动结算：车里有东西就整单买入（允许透支），把这一单留给本回合摘要。 */
  function autoSettleCart() {
    if (!Object.keys(readCart()).length && !Object.keys(readCartFree()).length
      && !Object.keys(readCartUnit()).length) return null;
    const r = cartCheckout();
    if (r && r.ok) {
      try { recruitWbSyncSoon({ immediate: true }); } catch (e) { swallow('noisy', '同步招募世界书开关', e); }
    }
    return r;
  }

  /**
   * 统一结算：先整单校验（缺条目 / 钱不够都整单拒绝，不做部分成交），
   * 再一次性扣款入编、清空购物车。
   */
  function cartCheckout(couponRate) {
    const cart = readCart();
    const free = readCartFree();
    const cus = readCartUnit();
    if (!Object.keys(cart).length && !Object.keys(free).length
      && !Object.keys(cus).length) return { ok: false, msg: '购物车是空的' };
    const r = cartMergeUnit(cartMergeFree(cartResolve(cart)));
    if (r.missing.length) {
      return {
        ok: false,
        msg: '有 ' + r.missing.length + ' 个单位已不在当前数据库：'
          + r.missing.map(m => m.name).slice(0, 3).join('、')
          + (r.missing.length > 3 ? ' 等' : '') + '，请先从购物车移除',
        missing: r.missing,
      };
    }
    if (r.shortFree && r.shortFree.length) {
      const it = r.shortFree[0];
      return { ok: false, msg: '「' + it.name + '」车上要 ' + it.qty + '，仓库只剩 ' + it.stock + '：先把数量改小' };
    }
    const dChk = must();
    const LChk = readLedger();
    for (const it of r.items) {
      if (it.free || it.custom) continue;
      const uErr = cartUniqueError(dChk, it.name, it.qty, LChk, cart);
      if (uErr) return { ok: false, msg: uErr + '，请先从待命序列调整或移除' };
    }
    const rawTotal = r.total;
    const useRate = (typeof couponNormRate === 'function' ? couponNormRate(couponRate) : 0)
      || (typeof couponArmedCart === 'function' ? couponArmedCart() : 0);
    const disc = (useRate && rawTotal > 0 && typeof couponPreview === 'function')
      ? couponPreview(rawTotal, useRate)
      : { ok: true, used: false, raw: rawTotal, final: rawTotal, saved: 0, rate: 0 };
    const payTotal = (disc && disc.ok && disc.used) ? disc.final : rawTotal;
    const savedTotal = (disc && disc.ok && disc.used) ? disc.saved : 0;
    const usedRate = (disc && disc.ok && disc.used) ? disc.rate : 0;

    const L = readLedger();
    for (const it of r.items) {
      if (it.free) continue;
      L.roster[it.name] = (Number(L.roster[it.name]) || 0) + it.qty;
    }
    // 提取件：从仓库扣掉，按 0 元进编制
    if (r.free && r.free.length) {
      const g = readGroup();
      for (const it of r.free) {
        const st = g.store[it.name];
        if (!st) continue;
        const left = Math.max(0, (Number(st.n) || 0) - it.qty);
        if (left > 0) st.n = left; else delete g.store[it.name];
        L.roster[it.name] = (Number(L.roster[it.name]) || 0) + it.qty;
      }
      writeGroup(g);
    }
    L.money -= payTotal;
    L.spent += payTotal;
    const commitCheckout = function () {
      writeLedger(L);
      if (usedRate && typeof couponConsume === 'function') couponConsume(usedRate, savedTotal);
      if (typeof couponArmCart === 'function') couponArmCart(0);
      writeCart({});
      writeCartFree({});
      writeCartUnit({});
    };
    if (typeof batchVars === 'function') batchVars('chat', commitCheckout);
    else commitCheckout();
    try { if (typeof unitSyncSoon === 'function') unitSyncSoon({}); } catch (e) { swallow('noisy', '同步自建单位世界书', e); }
    try { if (typeof gaiaWbSyncSoon === 'function') gaiaWbSyncSoon({}); } catch (e) { swallow('noisy', '同步盖亚世界书', e); }
    try { recruitWbSyncSoon({}); } catch (e) { swallow('noisy', '同步招募世界书开关', e); }
    // 把这一单记进「本回合购物结算」，下一张摘要会带上它；注入完成后自动清掉
    try {
      setVar('chat', VAR_CART_DONE, {
        count: r.count,
        total: payTotal,
        rawTotal: rawTotal,
        couponRate: usedRate,
        money: L.money,
        rows: cartRows(r.items).split(String.fromCharCode(10)).map(function (x) {
          return x.replace(/^·\s*/, '');
        }).filter(Boolean),
        ts: Date.now(),
      });
    } catch(e){ swallow('invariant', '写入存储', e); }
    /* 再留一份「已付凭据」：摘要注入完 zb_cart_done 就清了，可副模型是异步回来的，
       它读到的剧情摘要里还写着"本回合下单 N 件、合计 X CR"，于是照着重扣一遍。
       凭据不随摘要清，等副模型那边拿来比对过就不再重复扣。 */
    try {
      setVar('chat', VAR_CART_PAID, {
        count: r.count,
        total: payTotal,
        money: L.money,
        items: r.items.filter(function (it) { return it && !it.free; })
          .map(function (it) { return { name: it.name, qty: Number(it.qty) || 0 }; }),
        ts: Date.now(),
      });
    } catch(e){ swallow('invariant', '写入存储', e); }
    try { syncFab(); } catch(e){ swallow('noisy', '摆放浮窗', e); }

    return {
      ok: true,
      items: r.items,
      total: payTotal,
      rawTotal: rawTotal,
      saved: savedTotal,
      couponRate: usedRate,
      count: r.count,
      money: L.money,
      // 出账后余额为负 = 透支。透支单照样成交，只把车锁到余额回正为止。
      overdraft: L.money < 0,
      text: cartText(r.items, payTotal, L.money),
    };
  }

  /**
   * 仓库直接提进编制：0 CR，当场从仓库存量里扣、写进账本名单。
   * 不走购物车，也不等发送消息。老车里已经提着的提取件照旧走 checkout。
   */
  function storePickToRoster(name, n) {
    const nm = clean(name);
    if (!nm) return { ok: false, msg: '没给物资名' };
    const g = readGroup();
    const st = g.store[nm];
    if (!st || !(Number(st.n) > 0)) return { ok: false, msg: '仓库里没有「' + nm + '」' };
    const have = Number(st.n) || 0;
    const unit = st.unit || '';
    const raw = Number(String(n == null ? '' : n).replace(/[,，\s]/g, ''));
    let q = (isFinite(raw) && raw > 0) ? Math.floor(raw) : have;
    if (!(q > 0)) return { ok: false, msg: '数量要大于 0' };
    if (q > have) q = have;
    const left = have - q;
    if (left > 0) st.n = left; else delete g.store[nm];
    writeGroup(g);
    const L = readLedger();
    L.roster[nm] = (Number(L.roster[nm]) || 0) + q;
    writeLedger(L);
    try { recruitWbSyncSoon({}); } catch (e) { swallow('noisy', '同步招募世界书开关', e); }
    try { syncFab(); } catch(e){ swallow('noisy', '摆放浮窗', e); }
    return { ok: true, name: nm, qty: q, unit: unit, left: left };
  }
