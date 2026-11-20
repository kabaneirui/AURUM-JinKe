const test = require('node:test'), assert = require('node:assert/strict'), M = require('../web/market.js');
const t=s=>Date.parse(s+'T00:00:00Z'), now=new Date().toISOString();
test('美元金衡盎司报价只认 XAU/USD，拒绝无效时间和零价',()=>{
 const row={symbol:'XAU',currency:'USD',price:2100,updatedAt:now};assert.deepEqual(M.gold(row),{value:2100,time:Date.parse(now)});
 for(const changes of [{price:0},{price:NaN},{currency:'CNY'},{symbol:'GC=F'},{updatedAt:'bad'}])assert.throws(()=>M.gold({...row,...changes}));
});
function table(date='2025/12/01 09:10:15',buy='699',sell='701'){
 return `<table><tr><th>货币名称</th><th>现汇买入价</th><th>现钞买入价</th><th>现汇卖出价</th><th>发布日期</th><th>发布时间</th></tr><tr><td>日元</td><td>4</td><td>5</td><td>6</td><td>2025/12/01</td><td>09:10:15</td></tr><tr data-currency='美元'><td>美元</td><td>${buy}</td><td>555</td><td>${sell}</td><td>${date}</td><td>09:10:15</td></tr></table>`;
}
test('中行每百美元：现汇两边取平均，不用现钞或折算价；按北京时间解析',()=>{
 const expected={value:7,time:Date.parse('2025-12-01T01:10:15Z')};assert.deepEqual(M.fx(table()),expected);assert.deepEqual(M.fx(table('2025.12.01')),expected);
 for(const html of ['',table().replaceAll('美元','英镑'),table('2025/12/01','0','700'),table('2025/12/01','800','700'),table('nodate')])assert.throws(()=>M.fx(html));
});
test('美元不依赖汇率；缺汇率不伪造人民币报价',()=>{assert.equal(M.convert(2100,'CNY',7.1),14910);assert.equal(M.convert(2100,'USD',null),2100);assert.equal(M.convert(2100,'CNY',null),null);assert.equal(M.convert(0,'USD',7),null);});
const days=[['2024-12-29',10,16,9,12],['2024-12-30',12,20,11,17],['2025-01-02',18,25,15,20],['2025-01-06',20,23,18,19]].map(([d,open,high,low,close])=>({time:t(d),open,high,low,close}));
test('周一为周首：跨年同一周保留首开末收、最高最低',()=>{const bars=M.aggregate(days,'W');assert.equal(bars.length,3);assert.deepEqual(bars[1],{time:t('2024-12-30'),open:12,high:25,low:11,close:20});});
test('月线按 UTC 自然月，日线不变，不填造休市蜡烛',()=>{assert.deepEqual(M.aggregate(days,'D'),days);assert.deepEqual(M.aggregate(days,'M'),[{time:t('2024-12-01'),open:10,high:20,low:9,close:17},{time:t('2025-01-01'),open:18,high:25,low:15,close:19}]);});
function file(k, bad=false){const b=new ArrayBuffer(k*3),v=new DataView(b),start=(t('2025-01-01')-t('2000-01-01'))/60000;[[start,1000,1200,900,1100],[start+30,1150,1300,800,1170],[start+1440,1170,1200,1100,1110]].forEach((r,i)=>r.forEach((n,j)=>v.setInt32(i*k+j*4,bad&&i===1&&j===3?3000:n,true)));return b;}
test('支持 24 / 28 字节 M30 记录；最后数据时间不是下载时间',()=>{for(const k of [24,28])assert.deepEqual(M.decodeDays(file(k),100),{days:[{time:t('2025-01-01'),open:10,high:13,low:8,close:11.7},{time:t('2025-01-02'),open:11.7,high:12,low:11,close:11.1}],lastTime:t('2025-01-02')});});
test('拒绝格式错误的历史数据，不回退到模拟图',()=>{for(const b of [new ArrayBuffer(0),new ArrayBuffer(25),file(28,true)])assert.throws(()=>M.decodeDays(b,100));assert.throws(()=>M.decodeDays(file(24),0));});
test('四个计价组合仅在显示时舍入，默认沿用盎司且缺汇率不伪造每克价格',()=>{
  const amount=2345.6789,rate=7.12345,g=31.1034768;
  for(const [c,multiple] of [['USD',1],['CNY',rate]]){
    assert.equal(M.convert(amount,c,rate),amount*multiple);
    assert.equal(M.convert(amount,c,rate,'oz'),amount*multiple);
    assert.equal(M.convert(amount,c,rate,'g'),amount*multiple/g);
  }
  assert.equal(M.convert(g,'USD',null,'g'),1);
  assert.equal(M.convert(g,'USD',null,'lb'),null);
  assert.equal(M.convert(g,'CNY',null,'g'),null);
});
