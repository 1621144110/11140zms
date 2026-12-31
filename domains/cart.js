/* ====================== 购物车：名单文案与自动发送 ====================== */

/** 购物车结算文案的默认模板。占位符见 cartTextFill()。 */
const CART_TEXT_DEFAULT = '【招募结算】向招募书下单 {count} 个单位，合计 {total} CR'
  + '（支付后余额 {money} CR）。\n{list}\n'
  + '请描写这批部队从传送门中依次列队现身、完成编入点验的场面，并以各自主官的身份与语气回应我。';

/** 当前生效的结算文案模板（面板可改，存在脚本设置里；空串＝默认）。 */
function cartTextTpl() {
  try {
    const S = readSettings();
    if (S && typeof S.cartText === 'string' && S.cartText.trim()) return S.cartText;
  } catch(e){ swallow('invariant', '读写设置', e); }
  return CART_TEXT_DEFAULT;
}

/** 存模板。传空串就是恢复默认。 */
function setCartTextTpl(t) {
  const S = readSettings();
  const v = String(t == null ? '' : t).trim();
  S.cartText = (v === CART_TEXT_DEFAULT.trim()) ? '' : v.slice(0, 4000);
  writeSettings(S);
  return cartTextTpl();
}

/** 名单行：每行一项，格式固定（数量、单价、小计都在，回看记录时不用再查）。 */
function cartRows(items) {
  const list = Array.isArray(items) ? items : [];
  return list.map(it => {
    if (it.free) {
      return '· ' + it.name + (it.unit ? '（' + it.unit + '）' : '')
        + ' × ' + it.qty + '　仓库提取，0 CR';
    }
    /* 自定义单位：自建编制，没有出处与形制，只报一口价。 */
    if (it.custom) {
      return '· ' + it.name + '（自建编制 · 自定义单位）'
        + ' × ' + it.qty
        + '　单价 ' + fmtMoney(it.price) + ' CR'
        + '　小计 ' + fmtMoney(it.cost) + ' CR';
    }
    const bits = [it.work, it.type].filter(Boolean);
    const form = (it.form && it.form !== '原版') ? '（' + it.form + '）' : '';
    // 建筑招进来就落在这颗亚空间私属行星上，不是玩家当前所在的世界：名单里写明位置。
    const at = (typeof isBuilding === 'function' ? isBuilding(it) : String(it.type || '').indexOf('建筑') === 0) ? ('　部署于' + gaiaHomeLabel()) : '';
    return '· ' + it.name + form
      + (bits.length ? '（' + bits.join(' · ') + '）' : '')
      + ' × ' + it.qty
      + '　单价 ' + fmtMoney(it.price) + ' CR'
      + '　小计 ' + fmtMoney(it.cost) + ' CR' + at;
  }).join('\n');
}

/**
 * 把模板填成正文。占位符：{count} 件数、{total} 合计、{money} 余额、{balance} 同 {money}、
 * {user} 角色名、{list}/{rows} 名单行。
 * 模板里没写名单占位符时，把名单接在模板后面——宁可排版不合心意，也不能把清单弄丢。
 */
function cartTextFill(tpl, items, total, moneyAfter) {
  const list = Array.isArray(items) ? items : [];
  const rows = cartRows(list);
  const count = list.reduce((a, b) => a + (b.qty || 0), 0);
  const money = (moneyAfter == null) ? '' : fmtMoney(moneyAfter);
  let out = String(tpl || CART_TEXT_DEFAULT);
  if (out.indexOf('{list}') < 0 && out.indexOf('{rows}') < 0) out += '\n{list}';
  out = out
    .replace(/\{count\}/gi, String(count))
    .replace(/\{total\}/gi, fmtMoney(total))
    .replace(/\{(?:money|balance|after)\}/gi, money)
    .replace(/\{(?:list|rows)\}/gi, rows)
    .replace(/\{user\}|\{\{user\}\}|<user>/gi, personaName());
  // 余额拿不到时上一行会留下「余额  CR」这种空洞，顺手收拾掉
  if (moneyAfter == null) {
    out = out.replace(/[（(]?\s*(?:支付)?后?余额\s*CR\s*[）)]?/g, '')
      .replace(/，\s*，/g, '，').trim();
  }
  return out;
}

/** 结算后写给主模型看的那段话：像玩家递出一张采购单，不像系统指令。 */
function cartText(items, total, moneyAfter) {
  return cartTextFill(cartTextTpl(), items, total, moneyAfter);
}

/** 结算 + 把名单填进输入框发出去。结算失败（钱不够/缺条目）不发送。 */
async function cartAndSend() {
  const r = Engine.cart.checkout();
  if (!r.ok) return r;
  const sent = await fillAndSend(r.text);
  return Object.assign({}, r, { sent: sent });
}
