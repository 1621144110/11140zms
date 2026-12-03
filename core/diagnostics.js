/* ---------- 诊断层：宿主能力探针 ----------
   原来这两个函数长在 Engine 的 IIFE 里面，跟业务代码混在一起。
   搬出来是为了让「这台酒馆到底给了什么」这件事有一个独立入口：
   出问题时先看诊断，再改代码，而不是每次靠用户点某一页、看见一句
   报错才反推宿主缺什么。

   它们是纯读的：只做 typeof 判断 + 读一次 getContext()，
   不调 setExtensionPrompt、不写变量、不碰世界书。
   搬家时逐字未改，函数的声明式提升保证调用点不受影响。 */

  /**
   * 宿主能力探针：把「这台酒馆到底给了什么」一次性问清楚，只读、无副作用。
   *
   * 为什么需要它：本脚本同时跑在「酒馆助手注入的楼层脚本」和「悬浮窗 iframe」两种
   * 形态里，而不同版本的酒馆助手给出的 API 集合并不一样（generateRaw、injectPrompts
   * 都是后来才有的）。以前缺哪个能力，只能等用户点到那一页、看见一句「注入没成功」
   * 才知道。现在把探测结论摆在明面上：谁在、谁不在、不在时走哪条退路。
   *
   * 探针不改任何状态：只做 typeof 判断 + 读一次 getContext()，不调 setExtensionPrompt，
   * 不写变量，不碰世界书。
   */
  function capabilities() {
    const safe = fn => { try { return fn(); } catch (e) { return null; } };
    /* 下面这些是酒馆助手注入到脚本作用域里的全局函数。用 typeof 直接判，
       标识符不存在时 typeof 返回 'undefined' 而不会抛错，正好用来做能力探测。 */
    const has = fn => { try { return fn(); } catch (e) { return false; } };

    const ctx = safe(() => stContext());
    const c = ctx || {};

    /* 版本号：老版本助手没有这两个函数，取不到就如实说取不到，不猜。 */
    const ver = {
      engine: VERSION,
      tavern: (safe(() => getTavernVersion()) || '') + '',
      helper: (safe(() => getTavernHelperVersion()) || '') + '',
    };

    /* --------------------------------------------------------------
       提示词位置矩阵。
       引擎里 BRIEF_POS 的四档值（0/1/2/-1）对应酒馆内部的 extension_prompt_types：
       0 提示词内、1 对话中、2 故事之前、-1 不注入（仅扫描）。

       这里有据可查的地方只有一半：`setExtensionPrompt` 在酒馆助手公开的类型声明里
       写的是 `position: -1 | 1`，只承认「不注入」和「对话中」；而 STScript 的 /inject
       又确实收 before|after|chat|none。两边口径不一致，所以 0 与 2 到底在真机上
       会不会被静默降级成 1，光看代码无法定论——必须由真实宿主跑一次才算数。

       本函数因此不做判断，只把「声明上怎么支持」「上次实际传了什么、宿主收下没有」
       分开列出来，让结论能追溯到证据，而不是漂在注释里。
       -------------------------------------------------------------- */
    const positions = [
      { id: 'in_prompt', value: BRIEF_POS.in_prompt, label: BRIEF_POS_LABEL.in_prompt,
        declared: false, note: '酒馆内部类型 0；助手类型声明只承认 -1 | 1，需实机确认' },
      { id: 'in_chat', value: BRIEF_POS.in_chat, label: BRIEF_POS_LABEL.in_chat,
        declared: true, note: '酒馆内部类型 1；助手类型声明明确承认' },
      { id: 'before', value: BRIEF_POS.before, label: BRIEF_POS_LABEL.before,
        declared: false, note: '酒馆内部类型 2；STScript /inject 收 before，助手声明未列，需实机确认' },
      { id: 'none', value: BRIEF_POS.none, label: BRIEF_POS_LABEL.none,
        declared: true, note: '酒馆内部类型 -1；配合 should_scan 只给世界书扫描器看' },
    ].map(function (p) {
      const last = BRIEF_PROBE[p.id] || null;
      return Object.assign({}, p, {
        last: last,                       // 上次注入实际传下去的值与宿主的回执
        tried: !!last,
        accepted: !!(last && last.ok),
      });
    });

    return {
      version: ver,
      context: {
        available: !!ctx,
        extensionPrompts: !!(c.extensionPrompts && typeof c.extensionPrompts === 'object'),
        setExtensionPrompt: typeof c.setExtensionPrompt === 'function',
        // 声明里带 filter 参数的版本会多一个形参，用来判断是不是较新的助手
        setExtensionPromptArity: typeof c.setExtensionPrompt === 'function' ? c.setExtensionPrompt.length : 0,
      },
      inject: {
        injectPrompts: has(() => typeof injectPrompts === 'function'),
        uninjectPrompts: has(() => typeof uninjectPrompts === 'function'),
      },
      worldbook: {
        getWorldbook: has(() => typeof getWorldbook === 'function'),
        getLorebookEntries: has(() => typeof getLorebookEntries === 'function'),
        getWorldbookNames: has(() => typeof getWorldbookNames === 'function'),
        getGlobalWorldbookNames: has(() => typeof getGlobalWorldbookNames === 'function'),
        getCharWorldbookNames: has(() => typeof getCharWorldbookNames === 'function'),
        getChatWorldbookName: has(() => typeof getChatWorldbookName === 'function'),
      },
      variables: {
        getVariables: has(() => typeof getVariables === 'function'),
        replaceVariables: has(() => typeof replaceVariables === 'function'),
        insertOrAssignVariables: has(() => typeof insertOrAssignVariables === 'function'),
      },
      events: {
        eventOn: has(() => typeof eventOn === 'function'),
        eventEmit: has(() => typeof eventEmit === 'function'),
        tavern_events: has(() => typeof tavern_events === 'function'),
      },
      generate: {
        generateRaw: has(() => typeof generateRaw === 'function'),
        generate: has(() => typeof generate === 'function'),
      },
      messages: {
        getChatMessages: has(() => typeof getChatMessages === 'function'),
        createChatMessages: has(() => typeof createChatMessages === 'function'),
      },
      ui: {
        toastr: !!(safe(() => typeof toastr === 'object' && toastr)),
        initializeGlobal: has(() => typeof initializeGlobal === 'function'),
      },
      promptPositions: positions,
      // 一句话结论，直接给面板和验收清单用
      verdict: briefPositionVerdict(positions),
    };
  }

  /** 把上面那张位置表压成一句人话。 */
  function briefPositionVerdict(list) {
    const miss = list.filter(function (p) { return !p.declared; }).map(function (p) { return p.label; });
    const bad = list.filter(function (p) { return p.tried && !p.accepted; }).map(function (p) { return p.label; });
    if (bad.length) return '有位置实测没被宿主收下：' + bad.join('、') + '（已自动退回可用的那一档）';
    if (miss.length) return '四种位置都已接入；其中 ' + miss.join('、')
      + ' 不在助手类型声明内，按酒馆内部类型直传，需在真实宿主里各跑一次确认';
    return '四种位置均为公开支持';
  }
