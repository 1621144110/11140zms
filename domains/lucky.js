/* ====================== 幸运抽奖：文案与自动发送 ====================== */

/** 抽到之后写给主模型看的那句话。写得像玩家动作，不像系统指令。 */
function luckyText(u, cost) {
  const bits = [u.work, u.type].filter(Boolean);
  const form = (u.form && u.form !== '原版') ? '（' + u.form + '）' : '';
  return '【幸运抽奖】投入 ' + fmtMoney(cost) + ' CR，招募书随机吐出一名单位：'
    + u.name + form
    + (bits.length ? '（' + bits.join(' · ') + '）' : '')
    + '，名义标价 ' + fmtMoney(u.price) + ' CR。'
    + '请描写它从传送门中现身的场面，并以它自己的身份和语气回应我。';
}

/**
 * 把文本填进酒馆输入框并发送。
 * 优先用酒馆自己的输入框 + 发送按钮：这样文本会真的先出现在输入框里，
 * 发送逻辑也交给酒馆本体（思源、上下文、宏、swipe 全是它原生行为）。
 * 拿不到 DOM（换了前端 / 同源被拒）时退回 createChatMessages + /trigger。
 */
/**
 * 只把字塞进输入框，不发送。
 * 酒馆靠 input 事件同步内部状态与字数统计，光赋值不发事件会「看起来有字但发不出去」，
 * 所以这里把事件一并补上——用户接着手改几个字再按回车，状态是干净的。
 */
function fillBox(text, append) {
  const msg = String(text || '');
  const wins = [];
  try { const W = stWin(); if (W) wins.push(W); } catch(e){ swallow('noisy', '取宿主上下文', e); }
  try { if (typeof window !== 'undefined' && window && wins.indexOf(window) < 0) wins.push(window); } catch(e){ swallow('noisy', 'if (typeof window !== \'und', e); }
  for (let i = 0; i < wins.length; i += 1) {
    const W = wins[i];
    let ta = null;
    try {
      const D = W.document;
      if (!D) continue;
      ta = D.getElementById('send_textarea')
        || D.querySelector('#send_textarea, textarea#send_textarea, .send_form textarea, #chat-input');
    } catch (e) { ta = null; }
    if (!ta) continue;
    // append：接着输入框里原有的草稿写，中间空一行；不 append 才整框覆盖。
    let full = msg;
    if (append) {
      let base = '';
      try { base = String(ta.value || ''); } catch (e) { base = ''; }
      if (base.trim()) full = base.replace(/\s+$/, '') + '\n\n' + msg;
    }
    try {
      // 先清空再写：输入框里原本有草稿时，直接赋值在某些酒馆版本会被自己的
      // input 处理覆盖回去（看起来像「点了没反应」），清一次再写就稳。
      ta.value = '';
      if (typeof ta.setSelectionRange === 'function') { try { ta.setSelectionRange(0, 0); } catch(e){ swallow('cap', '恢复焦点与选区', e); } }
      ta.value = full;
      const fire = function (type) {
        try { ta.dispatchEvent(new W.Event(type, { bubbles: true })); } catch(e){ swallow('cap', '派发输入事件', e); }
      };
      fire('input'); fire('change'); fire('keyup');
      try {
        if (typeof W.jQuery === 'function') W.jQuery(ta).val(full).trigger('input').trigger('change');
      } catch(e){ swallow('cap', '触发宿主输入框', e); }
      try {
        ta.focus();
        if (typeof ta.setSelectionRange === 'function') ta.setSelectionRange(full.length, full.length);
      } catch(e){ swallow('cap', '恢复焦点与选区', e); }
      // 回读确认：赋不进去就别报成功
      if (ta.value === full) return { ok: true, via: 'ui', len: full.length };
    } catch(e){ swallow('cap', '恢复焦点与选区', e); }
  }
  return { ok: false, error: '找不到输入框：这本酒馆的输入框 id 可能不是 send_textarea' };
}

async function fillAndSend(text) {
  const msg = String(text || '');
  const W = stWin();
  try {
    if (W && W.document) {
      const D = W.document;
      const ta = D.getElementById('send_textarea');
      const btn = D.getElementById('send_but');
      if (ta && btn) {
        fillBox(msg);
        btn.click();
        return { ok: true, via: 'ui' };
      }
    }
  } catch(e){ swallow('noisy', '刷新界面', e); }

  try {
    await createChatMessages([{ role: 'user', message: msg }]);
    if (typeof triggerSlash === 'function') await triggerSlash('/trigger');
    return { ok: true, via: 'api' };
  } catch (e) {
    return { ok: false, error: String(e && e.message ? e.message : e) };
  }
}

/** 抽一次，仅把结果填入输入框（不自动发送，也不触发 AI 回复）。 */
async function luckyAndSend(opt) {
  const r = Engine.lucky(opt);
  if (!r.ok) return r;
  const text = luckyText(r.unit, r.cost);
  const filled = fillBox(text, true);
  return Object.assign({}, r, {
    text: text,
    sent: Object.assign({ mode: 'fill' }, filled || { ok: false }),
  });
}
