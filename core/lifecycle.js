/* ---------- 生命周期控制器 ----------
   为什么需要它：浮窗和悬浮球的监听器原来各绑各的，靠 `host.__zbBtnBound`
   这种「在节点上打标记」的方式防重。节点没换时这招是有效的，但一旦节点被
   宿主页面重建（换聊天、别的脚本清 DOM、主题重绘），标记跟着旧节点一起没了，
   而挂在 window / document 上的监听器还活着——它们引用着已经不存在的 host，
   下一次打开终端就再绑一层。开合几十次之后，一次点击会跑十几遍。

   这套东西就是把「谁在听」变成可数的：每次注册都记一笔，节点换代时整批
   拆掉重来，任何时候都能问一句「现在挂着几个」。方案要求验收时检查
   「浮窗节点、监听器、observer 数量是否稳定」，靠的就是这里的 count()。

   刻意做小：不引入事件总线、不做发布订阅，只把注册和注销配成对。 */

  /**
   * 建一个作用域。所有监听、observer 都挂在它名下，dispose() 一次性收干净。
   * @param {string} name 作用域名，只用于诊断输出
   * @param {any} owner  这拨注册属于哪个 DOM 节点，用来判断要不要换代
   */
  function makeScope(name, owner) {
    const offs = [];        // 每项是一个「拆掉我」的零参函数
    const marks = Object.create(null);
    let disposed = false;
    const api = {
      name: name,
      owner: owner || null,
      disposed: false,
      /* 注册一个持久监听。返回拆解函数，调用方一般不需要它，dispose 会统一收。 */
      listen: function (target, type, handler, options) {
        if (disposed || !target || typeof target.addEventListener !== 'function') return function () {};
        target.addEventListener(type, handler, options);
        const off = function () {
          try { target.removeEventListener(type, handler, options); } catch(e){ swallow('cap', '摘掉监听', e); }
        };
        offs.push(off);
        return off;
      },
      /* 托管一个 observer：它自带 disconnect，包一层让它跟其它监听同生共死 */
      observe: function (ro) {
        if (disposed || !ro) return function () {};
        const off = function () {
          try { ro.disconnect(); } catch(e){ swallow('noisy', '拆观察器', e); }
        };
        offs.push(off);
        return off;
      },
      /* 打标记：同一件事只做一次（替代原来挂在 DOM 节点上的 __zbXxx 布尔位） */
      once: function (key) {
        if (marks[key]) return false;
        marks[key] = true;
        return true;
      },
      has: function (key) { return !!marks[key]; },
      count: function () {
        return { name: name, listeners: offs.length, marks: Object.keys(marks).length, disposed: disposed };
      },
      dispose: function () {
        if (disposed) return 0;
        disposed = true;
        api.disposed = true;
        const n = offs.length;
        while (offs.length) {
          const off = offs.pop();
          try { off(); } catch(e){ swallow('noisy', '拆观察器', e); }
        }
        return n;
      },
    };
    return api;
  }

  /* 浮窗的作用域。节点换代（宿主重建了 #zb-term-float）时整批拆掉重来，
     这样 window/document 上的监听不会随着节点换代而叠加。 */
  let FLOAT_SCOPE = null;

  /**
   * 取当前浮窗作用域；host 变了就销毁旧的、建新的。
   * @param {Element} host 当前浮窗根节点
   */
  function floatScope(host) {
    if (FLOAT_SCOPE && FLOAT_SCOPE.owner === host && !FLOAT_SCOPE.disposed) return FLOAT_SCOPE;
    if (FLOAT_SCOPE) FLOAT_SCOPE.dispose();
    FLOAT_SCOPE = makeScope('float', host);
    return FLOAT_SCOPE;
  }

  /* 悬浮球的作用域，规则同上。 */
  let FAB_SCOPE = null;

  function fabScope(el) {
    if (FAB_SCOPE && FAB_SCOPE.owner === el && !FAB_SCOPE.disposed) return FAB_SCOPE;
    if (FAB_SCOPE) FAB_SCOPE.dispose();
    FAB_SCOPE = makeScope('fab', el);
    return FAB_SCOPE;
  }

  /** 诊断用：现在到底挂着多少监听，给面板和验收脚本一个可对照的数字。 */
  function lifecycleStats() {
    return {
      float: FLOAT_SCOPE ? FLOAT_SCOPE.count() : { name: 'float', listeners: 0, marks: 0, disposed: true },
      fab: FAB_SCOPE ? FAB_SCOPE.count() : { name: 'fab', listeners: 0, marks: 0, disposed: true },
      nodes: (function () {
        try {
          const W = stWin();
          if (!W || !W.document) return { float: 0, fab: 0 };
          return {
            float: W.document.querySelectorAll('#' + FLOAT_ID).length,
            fab: W.document.querySelectorAll('#' + FAB_ID).length,
          };
        } catch (e) { return { float: 0, fab: 0 }; }
      })(),
    };
  }

  /** 一次性销毁浮窗与悬浮球作用域（供版本免刷新热切换与脚本卸载调用）。 */
  function disposeAllScopes() {
    let n = 0;
    try { if (FLOAT_SCOPE) { n += FLOAT_SCOPE.dispose(); FLOAT_SCOPE = null; } } catch (e) {}
    try { if (FAB_SCOPE) { n += FAB_SCOPE.dispose(); FAB_SCOPE = null; } } catch (e) {}
    return n;
  }
