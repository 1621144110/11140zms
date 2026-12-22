/* ==========================================================================
   P2-1 切聊天世界书同步 O(1) 内容指纹短路（domains/cwb-perf-guard.js）
   --------------------------------------------------------------------------
   切聊天时 9 路 syncSoon({}) 会扇出到 customWbSyncDomain()；
   本守卫在读取/写入世界书前先比对内存中的轻量状态指纹，未变化则 O(1) 跳过。
   ========================================================================== */
(function installCwbHashGuard() {
  if (typeof customWbSyncDomain !== 'function') return;
  const _origSyncDomain = customWbSyncDomain;
  const _origLoad = typeof customWbLoad === 'function' ? customWbLoad : null;
  const _lastSig = Object.create(null);

  function _sigOf(mine, w) {
    const mKeys = Object.keys(mine || {}).sort();
    const wKeys = Object.keys(w || {}).filter(function (k) { return !!w[k]; }).sort();
    return mKeys.length + ':' + mKeys.join(',') + '|' + wKeys.join(',');
  }

  function _clearSig() {
    for (const k in _lastSig) delete _lastSig[k];
  }

  customWbSyncDomain = async function (opts, readAuto, getByBook, getWanted, domainLabel) {
    const o = opts || {};
    if (o.force) {
      _clearSig();
      return _origSyncDomain(opts, readAuto, getByBook, getWanted, domainLabel);
    }
    if (!readAuto()) return _origSyncDomain(opts, readAuto, getByBook, getWanted, domainLabel);
    const by = getByBook();
    const books = Object.keys(by || {});
    if (!books.length) return _origSyncDomain(opts, readAuto, getByBook, getWanted, domainLabel);
    const want = o.allOff ? {} : getWanted(o.picks);

    let allHit = true;
    const cachedOut = [];
    for (let i = 0; i < books.length; i += 1) {
      const book = books[i];
      const mine = by[book] || {};
      const w = want[book] || {};
      const key = book + '::' + domainLabel;
      const sig = _sigOf(mine, w);
      if (_lastSig[key] !== sig) {
        allHit = false;
        break;
      }
      let on = 0;
      for (const k in w) if (w[k] && mine[k]) on += 1;
      cachedOut.push({ book: book, total: Object.keys(mine).length, on: on, skipped: true });
    }
    if (allHit) {
      return {
        ok: true,
        books: cachedOut,
        on: cachedOut.reduce(function (a, x) { return a + (x.on || 0); }, 0),
        msg: '',
        skipped: true,
      };
    }

    const res = await _origSyncDomain(opts, readAuto, getByBook, getWanted, domainLabel);
    if (res && res.ok) {
      for (let i = 0; i < books.length; i += 1) {
        const book = books[i];
        _lastSig[book + '::' + domainLabel] = _sigOf(by[book] || {}, want[book] || {});
      }
    }
    return res;
  };

  if (_origLoad) {
    customWbLoad = async function (names, opts) {
      _clearSig();
      return _origLoad(names, opts);
    };
  }
})();
