const test=require('node:test'), assert=require('node:assert/strict'), M=require('../web/market.js');
const row=(ts,price)=>[ts.slice(11,16),price,'0','0','999',ts];
const response=(...rows)=>({result:{status:{code:0},data:{minLine_1d:[['2025-12-01','888','LIFFE','',...rows[0]],...rows.slice(1)]}}});
test('分时解析使用分钟报价而非均价或昨收；北京时间跨午夜、自然缺口、去重更正',()=>{
 const p=M.intraday(response(row('2025-12-01 23:59:00','2500.50'),row('2025-12-02 00:02:00','2530'),row('2025-12-02 00:00:00','2501'),row('2025-12-02 00:02:00','2502')));
 assert.deepEqual(p.map(v=>v.value),[2500.5,2501,2502]);assert.equal(p[0].time,Date.parse('2025-12-01T15:59Z'));assert.equal(p[2].time-p[1].time,120000);
});
test('允许单点，不把空、错误、未来、超长时间段或无效缓存当作行情',()=>{
 const first=row('2025-12-01 10:00:00','2345'), one=M.intraday(response(first));assert.ok(M.validMinutes(one));
 for(const bad of [null,{},[],response(row('bad','99')),response(row('2099-01-01 09:00:00','2345')),response(row('2025-12-01 10:00:00','0')),response(first,row('2025-12-05 10:00:00','2400'))])assert.throws(()=>M.intraday(bad));
 for(const bad of [[],{},null,[...one,...one],[{time:one[0].time,value:Infinity}]])assert.equal(M.validMinutes(bad),false);
});
// Exercise the independent UI controller with no network or browser dependency.
const vm=require('node:vm'),fs=require('node:fs');
function setup(results,initial=null){
 const nodes=new Map(), elem=()=>({children:[],attrs:{},hidden:false,append(n){this.children.push(n);},replaceChildren(){this.children=[];},setAttribute(k,v){this.attrs[k]=v;if(k==='id')nodes.set(v,this);}});
 const get=id=>{if(!nodes.has(id))nodes.set(id,elem());return nodes.get(id);};
 let count=0,cached=initial,tick,timers=0,enabled=true;
 const c={Market:M,document:{getElementById:get,createElementNS:elem},setInterval:fn=>{timers++;tick=fn;return 1;},clearInterval:()=>{timers=0;}};
 vm.runInNewContext(fs.readFileSync(require.resolve('../web/intraday.js'),'utf8'),c);
 const ctrl=c.createIntradayView({active:()=>enabled,read:()=>cached,save:(_,v)=>cached=v,price:v=>v.toFixed(2),request:async()=>{const result=results[count++];if(!result)throw Error('offline');return JSON.stringify(result);}});
 return {ctrl,get,cache:()=>cached,tick:()=>tick(),count:()=>count,pause:()=>{enabled=false;ctrl.stop();},timers:()=>timers};
}
const settle=()=>new Promise(resolve=>setImmediate(resolve));
test('分时能从无数据重试，离线保留最后行情；关闭后停止轮询',async()=>{
 const r=response(row('2025-12-01 10:00:00','2300'),row('2025-12-01 10:01:00','2301'),row('2025-12-01 10:05:00','2305'));
 const ui=setup([null,r,null]);ui.ctrl.start();await settle();
 assert.equal(ui.get('minuteMsg').hidden,false);assert.equal(ui.get('minuteRetry').hidden,false);
 await ui.get('minuteRetry').onclick();assert.equal(ui.get('minutePrice').textContent,'2305.00');
 const path=ui.get('minutePlot').children.find(n=>n.attrs.d);assert.equal(path.attrs.d.match(/M/g).length,2);
 ui.get('minuteBox').onkeydown({key:'ArrowLeft',preventDefault(){}});assert.equal(ui.get('minutePrice').textContent,'2301.00');
 await ui.tick();assert.match(ui.get('minuteTime').textContent,/离线缓存/);assert.equal(ui.get('minutePrice').textContent,'2301.00');
 ui.pause();await ui.tick();assert.equal(ui.count(),3);assert.equal(ui.timers(),0);
});
