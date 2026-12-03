/* ---------- 检索：把「查什么」和「索引里有什么」分开 ----------
   索引（catalog/index.js）负责把世界书解析成单位表、家族表、hay 与拼音表；
   这里只负责按条件筛选、排序、分页，不碰解析，也不改索引。
   分开的好处很实际：想验证「筛选条件对不对」只需要构造一份索引对象，
   不必先解析一整本世界书。

   这一段是从 Engine 的 IIFE 里整段搬出来的，逐字未改。 */
  /**
   * @param {object} d 已构建好的索引（units / families / hay / py / works / types）
   * @param {object} opt 查询条件
   * 索引从参数进来，不在这里现取：这样这个函数不依赖 Engine 的内部状态，
   * 单独构造一份索引对象就能测。Engine 那边保留同名同签名的 search 作为入口。
   */
  function searchIndex(d, opt) {
    const o = opt || {};
    const kw = String(o.q || '').trim().toLowerCase();
    // 拼音检索：查询串只含字母数字/空格时，才额外比对全拼与首字母。
    // 含汉字的查询照旧走 hay，语义不变。
    const pyq = (kw && /^[a-z0-9 ]+$/.test(kw)) ? kw.replace(/\s+/g, '') : '';
    const work = o.work || '';
    const type = o.type || '';
    const form = o.form || '';
    const allForms = !!o.allForms;
    const min = (o.min != null && o.min !== '') ? Number(o.min) : null;
    const max = (o.max != null && o.max !== '') ? Number(o.max) : null;
    const sort = o.sort || 'price-asc';
    const pageSize = Math.max(1, Math.min(200, Number(o.pageSize) || 30));
    const money = readLedger().money;
    // 家族里有几条形制：列表上标「N 形制」，提醒玩家去详情页的 FORMS 里挑
    const famN = Object.create(null);
    for (const f of d.families) famN[f.key] = f.forms.length;

    const hits = [];
    for (const u of d.units) {
      if (!allForms && u.form !== '原版') continue;
      if (work && u.work !== work) continue;
      if (type && u.type !== type) continue;
      if (form && u.form !== form) continue;
      if (min != null && !(u.price >= min)) continue;
      if (max != null && !(u.price <= max)) continue;
      if (o.afford && !(u.price <= money)) continue;
      if (kw) {
        let hit = d.hay[u.i].indexOf(kw) >= 0;
        if (!hit && pyq) {
          const P = d.py[u.i];
          hit = (P && (P.full.indexOf(pyq) >= 0 || P.ini.indexOf(pyq) >= 0)) || false;
        }
        if (!hit) continue;
      }
      hits.push(u);
    }

    if (sort === 'price-asc') hits.sort((a, b) => a.price - b.price);
    else if (sort === 'price-desc') hits.sort((a, b) => b.price - a.price);
    else if (sort === 'name') hits.sort((a, b) => a.name.localeCompare(b.name, 'zh'));
    else if (sort === 'power-desc') hits.sort((a, b) => b.power - a.power);

    const total = hits.length;
    const page = Math.max(0, Math.floor(Number(o.page) || 0));
    const start = Math.min(page * pageSize, total);

    return {
      total: total,
      offset: start,
      page: page,
      pageSize: pageSize,
      money: money,
      items: hits.slice(start, start + pageSize).map(u => ({
        i: u.i, name: u.name, work: u.work, type: u.type, rank: u.rank || '', form: u.form,
        family: u.family, price: u.price, power: u.power, bg: u.bg,
        formN: famN[u.work + '|' + u.family] || 1,
        img: (u.imgs && u.imgs.length) ? u.imgs[0] : '',
        imgN: (u.imgs && u.imgs.length) || 0,
      })),
    };
  }
