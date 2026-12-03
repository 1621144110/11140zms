/* ---------- 异常分类与记录 ----------
   为什么需要它：全项目有一批 `try{ ... }catch(e){}` 空吞。空吞本身不一定错——
   「恢复焦点失败」「宿主没给 applyTheme」这类失败本来就该静默，用户看不见也不需要
   知道。但把它们和「存档读坏了」混在同一种写法里，出问题时就没法分辨：日志里
   一片安静，用户只说「数据没了」。

   所以这里只做一件事：给每次吞掉的动作贴一个类别，让「该安静」和「该说话」分开。
   四类，方案里点名的就是这四类：

     cap        预期能力缺失 —— 宿主版本没给这个 API，或浏览器不支持。
                静默放过（只在诊断里计数）。例：back.focus() 在老浏览器上抛错。
     noisy      高频非关键失败 —— 渲染兜底、按钮二次刷新这类，一次失败不影响数据。
                限频记录：同一处 5 秒内只记第一次，后续只加 hits 计数。
     user       用户操作失败 —— 用户点了、填了，结果没成。
                调用方负责弹提示，这里只记一笔，便于事后对账。
     invariant  数据不变量破坏 —— 读出来的存档形状不对、必填字段缺失。
                不降级、不静默：记 error 并进诊断导出，宁可让用户看见。

   刻意做小：不引入日志级别、不做网络上报、不打 console。环形缓冲只留最近几十条，
   内存占用是常数。计数是全局的，任何时候都能问「现在各类各吞了几次」。 */

  /* 类别常量。字符串留短，进诊断 JSON 时不占地方。 */
  const ERR_CAP = 'cap';
  const ERR_NOISY = 'noisy';
  const ERR_USER = 'user';
  const ERR_INVARIANT = 'invariant';

  const ERR_KINDS = [ERR_CAP, ERR_NOISY, ERR_USER, ERR_INVARIANT];
  const ERR_LABEL = {
    cap: '预期能力缺失',
    noisy: '高频非关键失败',
    user: '用户操作失败',
    invariant: '数据不变量破坏',
  };

  const ERR_KEEP = 60;          // 环形缓冲上限，够定位问题又不占内存
  const ERR_RATE_MS = 5000;     // 同一处高频失败的合并窗口

  const ERR_LOG = [];                          // 最近若干条，新的在后
  const ERR_SEEN = Object.create(null);        // 限频用的键 → 上次记录时间
  const ERR_COUNT = { cap: 0, noisy: 0, user: 0, invariant: 0 };
  let ERR_TOTAL = 0;

  /** 从异常对象里抠出一行可读信息。没有 message 就退回 String(e)。 */
  function errMessage(e) {
    if (e == null) return '';
    if (typeof e === 'string') return e;
    const m = e.message || e.msg;
    if (m) return String(m);
    try { return String(e); } catch (x) { return '（无法转成字符串的异常）'; }
  }

  /**
   * 吞掉一个异常，并记下它属于哪一类。
   * @param {string} kind  四类之一；写错类别按 noisy 处理，免得把自己的笔误也吞了
   * @param {string} where 出错位置，用一句短语（例如 'focus 恢复'），不要写行号——
   *                       行号会随每次重构失效，短语不会
   * @param {any} e        catch 到的异常
   * @returns {void}
   */
  function swallow(kind, where, e) {
    const k = ERR_KINDS.indexOf(kind) >= 0 ? kind : ERR_NOISY;
    const at = where ? String(where) : '';
    const msg = errMessage(e);
    ERR_TOTAL++;
    ERR_COUNT[k] = (ERR_COUNT[k] || 0) + 1;

    /* 高频类做限频：同一个「类别 + 位置 + 消息」在窗口内只留第一条，
       后面的只加 hits。渲染循环里一帧抛几次的情况，靠这个不会冲掉缓冲。 */
    const key = k + '|' + at + '|' + msg;
    const now = Date.now();
    const prev = ERR_SEEN[key];
    if (prev && (now - prev.at) < ERR_RATE_MS) {
      prev.hits++;
      prev.at = now;
      return;
    }
    ERR_SEEN[key] = { at: now, hits: 1 };

    ERR_LOG.push({ kind: k, where: at, msg: msg, at: now, hits: 1 });
    if (ERR_LOG.length > ERR_KEEP) ERR_LOG.splice(0, ERR_LOG.length - ERR_KEEP);
  }

  /** 只要计数和最近几条，给诊断导出用。返回的是副本，外面改不到内部状态。 */
  function errStats() {
    const byKind = {};
    for (const k of ERR_KINDS) byKind[k] = ERR_COUNT[k] || 0;
    return {
      total: ERR_TOTAL,
      byKind: byKind,
      labels: Object.assign({}, ERR_LABEL),
      kept: ERR_LOG.length,
      // 倒序：最近发生的在前，看诊断时不用滚到底
      recent: ERR_LOG.slice(-30).reverse().map(function (r) {
        return { kind: r.kind, where: r.where, msg: r.msg, hits: r.hits };
      }),
    };
  }

  /** 清空计数与缓冲。只给测试和「导出诊断后重置」用，业务代码不要调。 */
  function errClear() {
    ERR_LOG.length = 0;
    for (const k of Object.keys(ERR_SEEN)) delete ERR_SEEN[k];
    for (const k of ERR_KINDS) ERR_COUNT[k] = 0;
    ERR_TOTAL = 0;
  }
