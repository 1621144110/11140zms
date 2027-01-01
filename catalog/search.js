/* ---------- 检索：把「查什么」和「索引里有什么」分开 ----------
   索引（catalog/index.js）负责把世界书解析成单位表、家族表、hay、拼音表与预排序池；
   这里只负责按条件筛选、分页，不再每次查询重排全表，同时兼容无预排序池的手搓测试索引。 */
const _PY_QUERY_RE = /^[a-z0-9 ]+$/;

/**
 * @param {object} d 已构建好的索引（units / families / hay / py / works / types / sortedBase / byWorkBase）
 * @param {object} opt 查询条件
 */
function searchIndex(d, opt) {
  const o = opt || {};
  const kw = String(o.q || '').trim().toLowerCase();
  // 拼音检索：查询串只含字母数字/空格时，才额外比对全拼与首字母。
  // 含汉字的查询照旧走 hay，语义不变。
  const pyq = (kw && _PY_QUERY_RE.test(kw)) ? kw.replace(/\s+/g, '') : '';
  const work = o.work || '';
  const type = o.type || '';
  const rank = o.rank || '';
  const form = o.form || '';
  const allForms = !!o.allForms;
  const hasForms = !!o.hasForms;
  const hasImg = !!o.hasImg;
  const onlyUnique = !!o.onlyUnique;
  const min = (o.min != null && o.min !== '') ? Number(o.min) : null;
  const max = (o.max != null && o.max !== '') ? Number(o.max) : null;
  const sort = o.sort || 'price-asc';
  const pageSize = clamp(Number(o.pageSize) || 30, 1, 200);
  const page = Math.max(0, Math.floor(Number(o.page) || 0));
  const L = readLedger();
  const money = L.money;
  const roster = (L && L.roster && typeof L.roster === 'object') ? L.roster : {};
  const afford = !!o.afford;

  // 勾选【形制】或指定形制时展开全部形制卡片；带关键词搜索时也扫描全形制池，
  // 再按家族决定：仅命中特定形制时直接展示该形制，命中基座时折叠回代表形制。
  const expandForms = allForms || hasForms || !!form;
  const scanAll = expandForms || !!kw;
  const collapseByFam = !!kw && !expandForms;

  const hasPre = !!(d.sortedBase && d.sortedAll);
  let pool;
  if (hasPre) {
    if (!scanAll && work && d.byWorkBase && d.byWorkBase[work]) {
      pool = d.byWorkBase[work][sort] || d.byWorkBase[work]['price-asc'];
    } else {
      const pools = scanAll ? d.sortedAll : d.sortedBase;
      pool = pools[sort] || pools['price-asc'];
    }
  } else {
    pool = d.units;
  }

  const wantStart = page * pageSize;
  const wantEnd = wantStart + pageSize;
  const hasFilter = !!(kw || type || rank || form || hasForms || hasImg || onlyUnique || min != null || max != null || afford
    || (!hasPre && !scanAll) || ((scanAll || !hasPre) && work));
  let total = 0;
  let pageUnits;

  if (hasPre && !hasFilter) {
    // 零扫描、零排序直接切片
    total = pool.length;
    const start = Math.min(wantStart, total);
    pageUnits = pool.slice(start, start + pageSize);
  } else {
    const rawHits = (hasPre && !collapseByFam) ? null : [];
    const baseMatchedFam = collapseByFam ? new Set() : null;
    pageUnits = (hasPre && !collapseByFam) ? [] : null;
    const hay = d.hay;
    const py = d.py;
    for (let idx = 0, len = pool.length; idx < len; idx++) {
      const u = pool[idx];
      if (!hasPre && !scanAll && !u._isBase && u.form !== '原版') continue;
      if (work && u.work !== work) continue;
      if (type && u.type !== type) continue;
      if (rank && (u.rank || '') !== rank) continue;
      if (form && u.form !== form) continue;
      if (hasForms && !((u._formN || 1) > 1)) continue;
      if (hasImg && !(u.imgs && u.imgs.length)) continue;
      if (onlyUnique && !u.unique) continue;
      if (min != null && !(u.price >= min)) continue;
      if (max != null && !(u.price <= max)) continue;
      if (afford && !(u.price <= money)) continue;
      if (kw) {
        let hit = hay[u.i].indexOf(kw) >= 0;
        if (!hit && pyq) {
          const P = py[u.i];
          hit = (P && (P.full.indexOf(pyq) >= 0 || P.ini.indexOf(pyq) >= 0)) || false;
        }
        if (!hit) continue;
      }
      if (collapseByFam) {
        const fk = u._famKey || (u.work + '|' + u.family);
        if (u._isBase || u.form === '原版') baseMatchedFam.add(fk);
        rawHits.push(u);
      } else if (hasPre) {
        if (total >= wantStart && total < wantEnd) pageUnits.push(u);
        total++;
      } else {
        rawHits.push(u);
      }
    }
    if (collapseByFam || !hasPre) {
      let hits = rawHits;
      if (collapseByFam && hits.length) {
        const collapsed = [];
        for (let hi = 0; hi < hits.length; hi++) {
          const u = hits[hi];
          const fk = u._famKey || (u.work + '|' + u.family);
          if (!baseMatchedFam.has(fk) || u._isBase || u.form === '原版') {
            collapsed.push(u);
          }
        }
        hits = collapsed;
      }
      if (!hasPre) {
        if (sort === 'price-asc') hits.sort((a, b) => a.price - b.price);
        else if (sort === 'price-desc') hits.sort((a, b) => b.price - a.price);
        else if (sort === 'name') hits.sort((a, b) => ZH_COLLATOR.compare(a.name, b.name));
        else if (sort === 'rank-desc' || sort === 'power-desc') {
          hits.sort((a, b) => {
            const ra = ELITE_RANKS.indexOf(a.rank || '');
            const rb = ELITE_RANKS.indexOf(b.rank || '');
            if (rb !== ra) return rb - ra;
            if ((b.price || 0) !== (a.price || 0)) return (b.price || 0) - (a.price || 0);
            return ZH_COLLATOR.compare(a.name, b.name);
          });
        }
      }
      total = hits.length;
      const start = Math.min(wantStart, total);
      pageUnits = hits.slice(start, start + pageSize);
    }
  }

  const start = Math.min(wantStart, total);
  let famN = d.famN;
  if (!famN && d.families) {
    famN = Object.create(null);
    for (let fi = 0; fi < d.families.length; fi++) famN[d.families[fi].key] = d.families[fi].forms.length;
  }

  const items = new Array(pageUnits.length);
  for (let k = 0; k < pageUnits.length; k++) {
    const u = pageUnits[k];
    items[k] = {
      i: u.i, name: u.name, work: u.work, type: u.type, rank: u.rank || '', form: u.form,
      family: u.family, price: u.price, power: u.power, bg: u.bg,
      formN: u._formN || (famN && famN[u.work + '|' + u.family]) || 1,
      unique: !!u.unique,
      refitN: (u.refits && u.refits.length) || 0,
      owned: typeof refitOwnedCount === 'function' ? refitOwnedCount(roster, u.name) : (Number(roster[u.name]) || 0),
      img: (u.imgs && u.imgs.length) ? u.imgs[0] : '',
      imgN: (u.imgs && u.imgs.length) || 0,
    };
  }

  return {
    total: total,
    offset: start,
    page: page,
    pageSize: pageSize,
    money: money,
    items: items,
  };
}
