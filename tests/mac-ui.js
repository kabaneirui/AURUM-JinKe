// Run inside the real WKWebView of the disposable smoke-test bundle.
const q=s=>document.querySelector(s), click=s=>q(s).click();
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const check=(v,msg)=>{if(!v)throw Error(msg);};
async function until(f){for(let i=0;i<120;i++){if(f())return;await sleep(350);}throw Error('Timeout: '+f+' / '+document.body.innerText);}
const num=s=>Number(q(s).textContent.replaceAll(',',''));
const fits=()=>document.documentElement.scrollHeight<=innerHeight+1 && document.documentElement.scrollWidth<=innerWidth+1;
const cache=k=>JSON.parse(localStorage.getItem('aurum.v1.'+k));
const near=(a,b)=>Math.abs(a-b)<.006;
click('#petSettings');await until(()=>innerWidth===355 && innerHeight===492);
check(fits(),'Settings overflow');
click('[data-refresh="60"]');
await until(()=>Boolean(cache('gold')&&cache('fx')));
const quotes={};
for(const cur of ['USD','CNY']) for(const u of ['oz','g']) {
  click('[data-currency='+cur+']');click('[data-unit='+u+']');
  const prefs=cache('prefs');check(prefs.currency===cur&&prefs.unit===u&&prefs.refresh===60,'Preference lost');
  click('#back');await until(()=>innerWidth===222 && innerHeight===56);
  const amount=num('#amount'),expect=cache('gold').value*(cur==='USD'?1:cache('fx').value)/(u==='oz'?1:31.1034768);
  check(near(amount,expect)&&q('#unitLabel').textContent===(u==='oz'?'/ 盎司':'/ 克')&&q('#sign').textContent===(cur==='USD'?'$':'¥'),'Wrong quote '+cur+'/'+u);
  check(fits()&&q('.price').getBoundingClientRect().right<=q('#petSettings').getBoundingClientRect().left,'Quote overflow '+JSON.stringify([cur,u,q('.price').textContent,q('.price').getBoundingClientRect().toJSON(),q('#petSettings').getBoundingClientRect().toJSON(),fits(),innerHeight,document.documentElement.scrollHeight]));
  check(getComputedStyle(q('.shell')).backgroundColor==='rgba(0, 0, 0, 0)','Opaque shell');
  quotes[cur+'/'+u]=amount;click('#petSettings');
}
click('#chartButton');await until(()=>q('#plot rect'));
const charts={};for(const p of ['D','W','M']) {
  click('[data-period='+p+']');
  const bar=Market.aggregate(cache('history').days,p).at(-1);
  for(const k of ['open','high','low','close'])check(near(num('#'+k),bar[k]/31.1034768),'Wrong chart '+p+'/'+k);
  check(q('#historyUnit').textContent==='USD / 克','Wrong chart unit');charts[p]=num('#close');
}
await until(()=>innerWidth===390);check(fits(),'Chart overflow');
click('#settingsButton');click('[data-unit=oz]');click('#back');q('#quote').dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,cancelable:true}));
check(q('#historyUnit').textContent==='USD / 盎司' && near(num('#close'),Market.aggregate(cache('history').days,'M').at(-1).close),'Context menu / oz chart failed');
click('#settingsButton');click('[data-unit=g]');click('#back');click('#quoteChart');await until(()=>innerWidth===390);
return {quotes,charts,status:q('#status').textContent,source:q('#goldSource').textContent,exchange:q('#fxSource').textContent};
