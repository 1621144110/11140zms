/* ========================================================
   股市
   ======================================================== */
/* 数据和规则都在引擎里，面板只负责画和转发点击——
   面板自己再算一遍市值/盈亏，迟早会和引擎对不上（购物车那边已经踩过一次）。 */
/* 持股份额：千亿股本下买几百股就是千万分之几，画成 0.0000% 会让人以为没买上 */
function pctOwnText(v){
  var n = Number(v) || 0;
  if(!n) return '0%';
  if(n < 0.0001) return '<0.0001%';
  return String(Math.round(n * 10000) / 10000) + '%';
}

/* 面板要用两个引擎里的纯函数（股本格式化、分红率），单独取一份引用，省得每行都写 try */
var ZB_STK = {
  shares: function(n){ try{ return ZB.stock.shares(n); }catch(e){ return String(n || 0); } },
  divRate: function(){ try{ return (ZB.stock.state().divRate) || 0.008; }catch(e){ return 0.008; } },
};

function stockSafe(){
  try{ return ZB.stock.state(); }
  catch(e){ return { rows:[], log:[], news:[], cash:0, value:0, pnl:0, held:0, round:0 }; }
}

/* 引擎那边的 fmtPrice 在另一个闭包里，面板自己留一份最小的同款 */
function fmtPrice(p){
  return (Number(p) || 0).toFixed(2);
}

/* 盘面一句话：先看四根宏观因子的极值，再用涨跌家数补一刀。
   没有事件时不再死写「盘面平静」——战火 66、和谐 31 的时候，市场一点都不平静。 */
function stockMood(mac, rows){
  var w = Number(mac.warfare) || 0, m = Number(mac.magic) || 0;
  var g = Number(mac.greed) || 0, h = Number(mac.harmony) || 0;
  var up = 0, dn = 0;
  (rows || []).forEach(function(x){
    var v = Number(x.pct) || 0;
    if(v > 0) up += 1; else if(v < 0) dn += 1;
  });
  var mood;
  if(w >= 70) mood = '战云密布，颅座与军工厂开足马力';
  else if(m >= 70) mood = '魔风涌动，银塔与织命基金躁动';
  else if(g >= 70) mood = '贪婪升温，极乐宫廷的泡沫越吹越大';
  else if(h <= 30) mood = '秩序动荡，帝国债与长垣航运承压';
  else if(h >= 70) mood = '阴阳调和，秩序阵营稳步走牛';
  else if(Math.abs(w - 50) < 8 && Math.abs(m - 50) < 8 && Math.abs(g - 50) < 8 && Math.abs(h - 50) < 8)
    mood = '四神暂时收手，多空僵持';
  else mood = '多空拉扯，等一个方向';
  return mood + ' · ' + (up + dn ? up + ' 涨 / ' + dn + ' 跌' : '暂无成交');
}

function stockPct(v){
  var n = Number(v) || 0;
  var cls = n > 0 ? 'sk-up' : (n < 0 ? 'sk-dn' : 'sk-flat');
  return '<span class="' + cls + '">' + (n > 0 ? '+' : '') + n.toFixed(2) + '%</span>';
}

function stockPnlText(v){
  var n = Number(v) || 0;
  if(!n) return '';
  var cls = n > 0 ? 'sk-up' : 'sk-dn';
  return ' · <span class="' + cls + '">' + (n > 0 ? '盈 ' : '亏 ') + fmt(Math.abs(n)) + ' CR</span>';
}

/** 老存档里的事件只有正文没标题，就地截一个，最多十个字 */
function evTitle(s){
  var t = String(s == null ? '' : s).replace(/^[\s\-—·。，、]+/, '');
  var a = Array.from(t);
  if(a.length <= 10) return t;
  var cut = a.slice(0, 12).join('');
  var q = cut.search(/[，。、；：！？,;:!?]/);
  return q >= 2 ? a.slice(0, q).join('') : a.slice(0, 10).join('');
}
