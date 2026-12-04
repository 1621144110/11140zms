/* ====================== 世界书触发关键词 ====================== */
/* 有条目的「名字」和「关键词」对不上：名字是「向日葵娘·桑芙拉」，关键词却是
   「向日葵娘·桑芙拉-原体」。招募文案里只出现名字，条目就不会被激活，AI 也读不到设定。
   解决思路：把条目自己的关键词拆成原子词，用「只扫描不发模型」的注入（position:'none'）
   喂给世界书扫描器，这样不用改世界书也能把条目点亮。 */
function atomicKeys(u) {
  const out = [];
  const push = (s) => {
    const t = clean(s);
    if (!t) return;
    if (out.indexOf(t) < 0) out.push(t);
  };
  (u && u.keys ? u.keys : []).forEach((k) => {
    String(k).split(/[|｜,，、;；\/\n\r]+/).forEach(push);
  });
  return out;
}

/* 真正「需要额外说出来」的关键词：名字里已经包含的那些不必再说 */
function activationKeys(u) {
  if (!u) return [];
  const nm = clean(u.name);
  const fam = clean(u.family);
  return atomicKeys(u).filter((k) => {
    if (!k) return false;
    if (nm && nm.indexOf(k) >= 0) return false;   // 名字本身就含这个词，不会漏
    if (fam && fam.indexOf(k) >= 0) return false;
    return true;
  }).filter((k) => k.length >= 2);
}

/* 按名字找单位，找不到就返回 null */
function unitByName(name) {
  try {
    const d = Engine.index();
    const nm = clean(name);
    const hit = unitInIndex(d, nm);
    return hit || null;
  } catch (e) {
    return null;
  }
}

/* 单位单价：集团产线的产物如果正好是个单位（比如克隆舱产「高精弓箭手」），
   出售/分销就按这个单位自己的价格算，而不是物资表的兜底价。 */
function unitPriceOf(name) {
  const u = unitByName(name);
  return u && Number(u.price) > 0 ? Number(u.price) : 0;
}

/* 在役单位的关键词扫描串（只给世界书扫描器看，不进上下文） */
function rosterKeyScan() {
  try {
    const L = Engine.ledger();
    let names = (L.roster || []).map((r) => r.name);
    if (typeof presenceIsFiltered === 'function' && presenceIsFiltered()) {
      const allow = Object.create(null);
      names.forEach((nm) => {
        if (typeof presenceOfUnit !== 'function' || presenceOfUnit(nm) === 'present') allow[nm] = 1;
      });
      try {
        const ls = Engine.legions && Engine.legions.state ? Engine.legions.state() : null;
        if (ls && Array.isArray(ls.list)) {
          ls.list.forEach((lg) => {
            if (typeof presenceOfLegion === 'function' && presenceOfLegion(lg.id) === 'present') {
              (lg.rows || []).forEach((r) => { if (r && r.name) allow[r.name] = 1; });
            }
          });
        }
      } catch (e) { swallow('noisy', '过滤在场单位关键词', e); }
      names = Object.keys(allow);
    }
    if (!names.length) return '';
    const parts = [];
    const seen = {};
    let budget = 12000;
    for (const nm of names) {
      const u = unitByName(nm);
      const ks = activationKeys(u);
      for (const k of ks) {
        if (seen[k]) continue;
        seen[k] = 1;
        if (k.length > budget) break;
        budget -= k.length + 1;
        parts.push(k);
      }
      if (budget <= 0) break;
    }
    return parts.join('\n');
  } catch (e) {
    return '';
  }
}
