  /* ---------------- 榨精贷款 ---------------- */
  /* 一次 +1 亿。设定上这笔钱是「当场强制结清」的，所以这里只加余额、
     不做负债：记一笔 loans 时间戳只是为了在账本里显示借过几次。 */
  function spermLoan() {
    const L = readLedger();
    L.money += SPERM_LOAN;
    if (!Array.isArray(L.loans)) L.loans = [];
    L.loans.push(Date.now());
    writeLedger(L);
    try { syncFab(); } catch(e){ swallow('noisy', '摆放浮窗', e); }
    return {
      ok: true,
      amount: SPERM_LOAN,
      money: L.money,
      times: L.loans.length,
      text: spermLoanText(),
    };
  }

  function exportRoster() {
    const L = ledger();
    const out = [];
    out.push('【异世界招募书 · 编制清单】');
    out.push('');
    out.push('资金余额：' + fmtMoney(L.money) + ' CR　累计支出：' + fmtMoney(L.spent) + ' CR');
    out.push('编制规模：' + fmtMoney(L.count) + ' 单位　总战力：' + fmtMoney(L.power));
    out.push('');
    if (!L.roster.length) {
      out.push('（编制为空）');
    } else {
      out.push('| 单位 | 形制 | 作品 | 数量 | 单价 | 小计 |');
      out.push('| --- | --- | --- | --- | --- | --- |');
      for (const r of L.roster) {
        out.push('| ' + r.name + ' | ' + r.form + ' | ' + r.work + ' | ' + r.qty + ' | '
          + fmtMoney(r.price) + ' | ' + fmtMoney(r.price * r.qty) + ' |');
      }
    }
    try {
      const st = Engine.legions.state();
      if (st && st.list.length) {
        out.push('');
        out.push('## 军团');
        st.list.forEach(function (lg) {
          out.push('- 「' + lg.name + '」团长：' + (lg.leader || '未指定') + '　'
            + (lg.rows.length ? lg.rows.map(function (r) { return r.name + '×' + r.qty; }).join('、') : '（空）')
            + (lg.cmd ? '　指令：' + lg.cmd : ''));
        });
      }
    } catch(e){ swallow('noisy', 'const st = Engine.legions.', e); }
    return out.join('\n');
  }

  function verify() {
    const d = must();
    const s = ledger();
    const issues = [];
    let listed = 0;
    let expectSpent = 0;
    let drawCount = 0;

    for (const r of s.roster) {
      if (r.missing) {
        issues.push({ level: 'err', target: r.name, msg: '世界书中已找不到该单位（可能被删除或改名）' });
        continue;
      }
      if (r.price == null) {
        issues.push({ level: 'err', target: r.name, msg: '该条目没有可解析的价格' });
      } else {
        listed += r.price * r.qty;
      }
      // 抽奖来的按 500 计，买的按设定价计，合起来才是这本账应有的支出
      const dd = Number(r.drawn) || 0;
      const paidQty = Math.max(0, r.qty - dd);
      drawCount += dd;
      expectSpent += (r.price || 0) * paidQty + LUCKY_COST * dd;
      if (r.qty > 999) {
        issues.push({ level: 'warn', target: r.name, msg: '单个单位数量超过 999，确认是否笔误' });
      }
    }

    if (expectSpent !== s.spent) {
      issues.push({
        level: 'warn',
        target: '流水',
        msg: '账本记录支出 ' + fmtMoney(s.spent) + ' CR，按当前设定价核算为 ' + fmtMoney(expectSpent) + ' CR'
          + (drawCount ? '（含 ' + drawCount + ' 个抽奖单位，按 ' + LUCKY_COST + ' CR/个计）' : '')
          + '——世界书价格可能被修改过',
      });
    }
    if (s.money < 0) issues.push({ level: 'err', target: '资金', msg: '资金为负数，账本异常' });
    if (!s.count) issues.push({ level: 'warn', target: '编制', msg: '编制为空，暂无可结算单位' });

    return {
      pass: !issues.some(x => x.level === 'err'),
      issues: issues,
      count: s.count,
      cost: listed,
      spent: s.spent,
      money: s.money,
      drawCount: drawCount,
      worldbook: wbName,
      library: d.units.length,
    };
  }

  async function resync() {
    idx = null;
    pending = null;
    await ensure();
    return { units: idx.units.length, worldbook: wbName };
  }

  /** 重新解析当前这本（读盘上最新的条目，不换库） */
  async function reload() {
    const keep = wbList.slice();
    if (keep.length) forcedWbs = keep;
    idx = null;
    pending = null;
    lastError = null;
    retryAt = 0;
    await ensure();
    return { units: idx.units.length, worldbook: wbName };
  }
