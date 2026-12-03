/* ====================== 基础工具 ====================== */
const clean = s => String(s == null ? '' : s).replace(ZERO_WIDTH, '').trim();

function parseNum(s) {
  const n = Number(String(s).replace(/[,，\s]/g, ''));
  return Number.isFinite(n) ? n : null;
}

/** 金额：两位小数 + 千分位。0.99 CR 的零头显示成「1 CR」会让人以为账算错了。 */
function fmtAmount(n) {
  const v = Math.round((Number(n) || 0) * 100) / 100;
  const abs = Math.abs(v);
  const s = abs.toFixed(2);
  const dot = s.indexOf('.');
  return (v < 0 ? '−' : '') + s.slice(0, dot).replace(/\B(?=(\d{3})+(?!\d))/g, ',') + s.slice(dot);
}

function fmtMoney(n) {
  return Number(Math.round(n || 0)).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

/* ---------- 货币类物资 ----------
   货币本来就是钱：1 单位 = 1 CR，永远不进仓库、不能挂分销。
   模型走 produce 报「资金」「通用货币」的时候，要是当物资入库，折现就会落到兜底价
   50 CR/单位（GROUP_MAT_PRICE_FALLBACK）——那就是一台 50 倍印钞机，这套判定为它兜底。
   比较前统一去空白 + 转小写（中文按原样），'CR' / 'cr' / '资金 ' / '资 金' 都算同一个。 */
const CURRENCY_MATS = ['货币', '资金', 'CR', '现金', '通用货币', '金币', '信用点'];
const matKey = s => clean(s).replace(/[\s\u3000]+/g, '').toLowerCase();
const CURRENCY_KEYS = CURRENCY_MATS.map(matKey);

/** 这个名字是不是货币类物资（全引擎唯一的判定入口） */
function isCurrencyMat(name) {
  const k = matKey(name);
  return !!k && CURRENCY_KEYS.indexOf(k) >= 0;
}

/* ---------- 条目里的外观图链接 ----------
   世界书条目正文常常顺手贴一张图（`https://files.catbox.moe/xxxx.webp`），
   方便人看这个单位长什么样。这里把正文里的图片直链挑出来，
   面板只负责显示，判定和清洗都在引擎里做完。 */
const IMG_URL_RE = /https?:\/\/[^\s"'<>，。；、！？）】」』》]+/gi;
const IMG_EXT_RE = /\.(?:png|jpe?g|gif|webp|bmp|avif|svg)(?:[?#]|$)/i;
const IMG_HOST_RE = /^https?:\/\/(?:files\.catbox\.moe|catbox\.moe|i\.imgur\.com|imgur\.com|cdn\.discordapp\.com|media\.discordapp\.net|pbs\.twimg\.com|images\.unsplash\.com|i\.ibb\.co|ibb\.co|postimg\.cc|i\.postimg\.cc|g\.imgur\.com|pic\.uiuc\.xyz|img\.pixiv\.net|i\.pixiv\.net|raw\.githubusercontent\.com|cdn\.jsdelivr\.net|files\.slack-edge\.com|pbs\.twimg\.com)\//i;
/* 从句尾剥掉这些：中文标点、英式右括号、超链接常带的多余尾巴。
   写成字符串而不是正则：正则字符类里的 ] 要转义，这种转义在构建链路里容易被吃掉，
   而字符串里 indexOf 判断一目了然。 */
const IMG_TRIM_CHARS = ")]}>.,;:!?，。；：！？、）】」』》";

function trimUrl(u) {
  let s = String(u || '');
  for (let i = 0; i < 8 && s; i++) {
    const last = s.slice(-1);
    if (IMG_TRIM_CHARS.indexOf(last) < 0) break;
    // 右括号只有「多出来的」才剥：「.../a_(b).png」里的 ) 是文件名的一部分
    if (last === ')' && (s.split('(').length - 1) >= (s.split(')').length - 1)) break;
    s = s.slice(0, -1);
  }
  return s;
}

/** 这条链接是不是「一张图」。扩展名、图床域名、查询串里带 image 参数都算 */
function looksImageUrl(u) {
  if (!/^https?:\/\//i.test(u)) return false;
  if (IMG_EXT_RE.test(u)) return true;
  if (IMG_HOST_RE.test(u)) return true;
  return /[?&](?:format|fm|type)=image/i.test(u);
}

function pushImg(out, seen, raw, force) {
  const u = trimUrl(raw);
  if (!u || u.length > 800) return;
  if (!/^https?:\/\//i.test(u)) return;
  // Markdown 的 ![](url) 已经明说是图了，域名再冷门也认
  if (!force && !looksImageUrl(u)) return;
  // 去掉 #片段：同一张图带不同锚点不该算两张
  const key = u.replace(/#.*$/, '');
  if (seen[key]) return;
  seen[key] = 1;
  out.push(u);
}

/** 正文里所有看起来是图的 http(s) 链接，去重、保序 */
function extractImages(text) {
  const out = [];
  const seen = {};
  const s = String(text || '');
  IMG_URL_RE.lastIndex = 0;
  let m;
  while ((m = IMG_URL_RE.exec(s))) pushImg(out, seen, m[0]);
  // Markdown 图片语法 ![](url)：有些图床地址没有扩展名，靠这里才认得出来
  const md = /!\[[^\]]*\]\(\s*<?([^\s)>]+)>?\s*\)/g;
  while ((m = md.exec(s))) pushImg(out, seen, m[1], true);
  return out;
}
