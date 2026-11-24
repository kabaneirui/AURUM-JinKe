'use strict';
(() => {
  const $ = id => document.getElementById(id), M = Market;
  const read = (key, fallback = null) => { try { return JSON.parse(localStorage.getItem('aurum.v1.'+key)) ?? fallback; } catch { return fallback; } };
  const save = (key, v) => { try { localStorage.setItem('aurum.v1.'+key, JSON.stringify(v)); } catch {} };
  function cachedQuote(key) { const q = read(key); return q && M.positive(q.value) && M.positive(q.time) && q.time <= Date.now()+300000 ? q : null; }
  const prefs = read('prefs', {});
  let currency = prefs.currency === 'CNY' ? 'CNY':'USD', refresh = [30,60,120].includes(prefs.refresh) ? prefs.refresh : 30;
  let unit = prefs.unit === 'g' ? 'g' : 'oz';
  const unitName = () => unit === 'g' ? '克' : '盎司';
  const persistPrefs = () => save('prefs', {currency, refresh, unit});
  let gold = cachedQuote('gold'), fx = cachedQuote('fx'), view = 'quote', period = 'D', timer, fxPromise, fetching = false;
  let quoteOK = false, fxOK = false, quoteTried = false, fxTried = false;
  const win = window.chrome?.webview, mac = window.webkit?.messageHandlers?.aurum, android = window.AurumAndroid;
  function host(type, more = {}) {
    const msg = {type, ...more};
    if (mac) mac.postMessage(msg); else if (win) win.postMessage(msg); else if (android) android.postMessage(JSON.stringify(msg));
  }
  // IDs are shared by both fixed feeds so simultaneous replies never collide.
  const pending = new Map(); let seq = 0;
  window.aurumReply = (id, text) => pending.get(id)?.(text);
  function requestFeed(type) {
    if (!mac && !win && !android) return fetchTimed('/api/'+type);
    return new Promise((resolve,reject) => {
      const id=++seq, timeout=setTimeout(()=>{pending.delete(id);reject(Error('请求超时'));},16000);
      pending.set(id,text=>{clearTimeout(timeout);pending.delete(id);text?resolve(text):reject(Error('数据暂不可用'));});
      host(type,{id});
    });
  }
  async function fetchTimed(url, mode = 'text', ms = 20000) {
    const c = new AbortController(), timeout = setTimeout(()=>c.abort(),ms);
    try { const res = await fetch(url,{signal:c.signal}); if (!res.ok) throw Error('HTTP '+res.status); return await res[mode](); }
    finally { clearTimeout(timeout); }
  }
  const fmt = (n, digits=2) => n == null ? '—' : n.toLocaleString('en-US',{minimumFractionDigits:digits, maximumFractionDigits:digits});
  const local = t => new Date(t).toLocaleString('zh-CN',{month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false});
  const isoDate = t => new Date(t).toISOString().slice(0,10);
  function status(label,cls='') { $('status').textContent=label;$('status').className='status '+cls; }
  function render() {
    const cny=currency==='CNY', amount=M.convert(gold?.value,currency,fx?.value,unit);
    $('unitLabel').textContent='/ '+unitName(); $('historyUnit').textContent='USD / '+unitName(); $('sign').textContent=cny?'¥':'$'; $('amount').textContent=fmt(amount); $('amount').classList.toggle('long-price',$('amount').textContent.length>=9);
    if (!gold) status(quoteTried?'金价不可用':'连接中');
    else if (cny && !fx) status(fxTried?'汇率不可用':'查询汇率中');
    else if (!quoteOK || (cny && !fxOK)) status('缓存报价','aged');
    else if (Date.now()-gold.time>5*60000 || (cny && Date.now()-fx.time>30*60000)) status('行情延迟','aged');
    else status('已更新','live');
    $('quoteChart').title=`${currency} / ${unitName()} · ${$('status').textContent}${gold?' · 金价 '+local(gold.time):''}\n点击或右键查看分时与 K 线`;
    document.querySelectorAll('[data-unit]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.unit===unit));
    $('goldSource').textContent='Gold API'+(gold?' · '+local(gold.time):' · 等待报价');
    $('fxSource').textContent=fx?`${fmt(fx.value,4)} · ${local(fx.time)}${fxOK?'':'（缓存）'}`:(fxTried?'中行 · 暂不可用':'中行 · 查询中');
    document.querySelectorAll('[data-currency]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.currency===currency));
    document.querySelectorAll('[data-refresh]').forEach(b=>b.setAttribute('aria-pressed',+b.dataset.refresh===refresh));
  }
  async function getFX() {
    if (fxPromise) return fxPromise;
    fxPromise=(async()=>{try{const q=M.fx(await requestFeed('fx')); if (!fx || q.time>=fx.time) fx=q; save('fx',fx); fxOK=true;}
      catch {fxOK=false;} finally {fxTried=true;render();}})();
    try {await fxPromise;} finally {fxPromise=null;}
  }
  async function getGold() {
    if(fetching)return;fetching=true;
    try {const q=M.gold(await fetchTimed('https://api.gold-api.com/price/XAU','json'));if (!gold||q.time>=gold.time) gold=q;save('gold',gold);quoteOK=true;}
    catch {quoteOK=false;} finally {quoteTried=true;fetching=false;render();}
  }
  function schedule() {clearInterval(timer);timer=setInterval(getGold,refresh*1000);}
  let history=read('history'), historyBusy=false, histError=false, bars=[], selected=0;
  if (!Array.isArray(history?.days)||!history.days.length||!M.positive(history.lastTime)||!M.positive(history.fetched)||!history.days.every(b=>b&&M.positive(b.time)&&[b.open,b.high,b.low,b.close].every(M.positive))) history=null;
  const hbase='https://data.forexsb.com/datafeed/';
  async function loadHistory(force=false) {
    if (historyBusy) {setBars();return;}
    if (!force && history && Date.now()-history.fetched < 3600000) {setBars();return;}
    historyBusy=true;histError=false;setBars();
    try {
      const [meta,data]=await Promise.all([fetchTimed(hbase+'info/dukascopy.json.gz','json'),fetchTimed(hbase+'data/dukascopy/XAUUSD30.lb.gz','arrayBuffer',40000)]);
      if (meta.XAUUSD?.priceIn !== 'USD') throw Error('品种不符');
      const parsed=M.decodeDays(data,meta.XAUUSD.priceScale);
      if (!parsed.days.length) throw Error('历史为空');
      history={...parsed,fetched:Date.now()};save('history',history);
    } catch {histError=true;} finally {historyBusy=false;setBars();}
  }
  function setBars(){if(period==='I')return;bars=history?M.aggregate(history.days,period).slice(-36):[];selected=bars.length-1;draw();}
  const sNS='http://www.w3.org/2000/svg', plot=$('plot');
  function svg(name, attrs, text) {const e=document.createElementNS(sNS,name);for(const [k,v] of Object.entries(attrs))e.setAttribute(k,v);if(text!==undefined)e.textContent=text;plot.append(e);}
  function draw() {
    plot.replaceChildren();
    $('chartMsg').hidden=!!bars.length;$('chartMsg').textContent=historyBusy?'正在获取历史行情…':'历史行情暂不可用';$('retry').hidden=!histError;
    $('historyTime').textContent=history?`${histError?'离线缓存 · ':historyBusy?'刷新中 · ':''}最后数据 ${new Date(history.lastTime).toISOString().slice(0,16).replace('T',' ')} UTC · 末根可能未收盘`:'';
    for (const k of ['open','high','low','close']) $(k).textContent=fmt(M.convert(bars[selected]?.[k], 'USD', null, unit));
    const b=bars[selected];$('barDate').textContent=b?(period==='M'?isoDate(b.time).slice(0,7):isoDate(b.time))+(period==='W'?' 当周':''):'—';
    $('barMove').textContent=b?`${b.close>=b.open?'+':''}${fmt((b.close/b.open-1)*100)}%  本柱`:'';$('barMove').className=b&&b.close<b.open?'down':'up';
    if(!b)return;
    let lo=Math.min(...bars.map(d=>d.low)),hi=Math.max(...bars.map(d=>d.high));const pad=(hi-lo)*.08||1;lo-=pad;hi+=pad;
    const W=302, step=W/bars.length, x=i=>(i+.5)*step, y=v=>5+(hi-v)/(hi-lo)*108;
    for(let i=0;i<=3;i++){const val=hi-(hi-lo)*i/3, yy=y(val);svg('line',{x1:0,y1:yy,x2:W,y2:yy,stroke:'#363a3e','stroke-dasharray':'2 3'});svg('text',{x:359,y:yy+3,'text-anchor':'end'},fmt(M.convert(val, 'USD', null, unit),unit==='g'?2:0));}
    svg('line',{x1:x(selected),y1:0,x2:x(selected),y2:114,stroke:'#a59a80','stroke-dasharray':'2 2'});
    bars.forEach((d,i)=>{const color=d.close>=d.open?'#85cdad':'#ee9a94';svg('line',{x1:x(i),y1:y(d.high),x2:x(i),y2:y(d.low),stroke:color});svg('rect',{x:x(i)-step*.28,y:Math.min(y(d.open),y(d.close)),width:step*.56,height:Math.max(1,Math.abs(y(d.close)-y(d.open))),fill:color});});
    const axis=t=>isoDate(t).slice(period==='M'?0:5,period==='M'?7:10);svg('text',{x:0,y:128},axis(bars[0].time));svg('text',{x:W,y:128,'text-anchor':'end'},axis(bars[bars.length-1].time));
  }
  const minutes = createIntradayView({
    request:()=>requestFeed('minutes'), read, save,
    price:value=>fmt(M.convert(value,'USD',null,unit)),
    active:()=>view==='chart' && period==='I'
  });
  function enterChart() {
    const intra=period==='I';
    document.querySelectorAll('[data-period]').forEach(b=>b.setAttribute('aria-pressed',period===b.dataset.period));
    $('candles').hidden=intra; $('minutes').hidden=!intra;
    minutes.stop(); if(intra)minutes.start(); else loadHistory();
  }
  function show(v) {view=v;document.body.dataset.view=v;for(const id of ['quote','chart','settings'])$(id).hidden=id!==v;$('back').hidden=v==='quote';for(const id of ['chart','settings'])$(id+'Button').classList.toggle('on',id===v);host('view',{view:v});if(v==='chart')enterChart();else minutes.stop();render();}
  $('chartButton').onclick=()=>show(view==='chart'?'quote':'chart');$('settingsButton').onclick=()=>show(view==='settings'?'quote':'settings');$('back').onclick=()=>show('quote');$('exit').onclick=()=>host('exit');$('exit').hidden=!mac&&!win&&!android;
  $('quoteChart').onclick=()=>show('chart');$('petSettings').onclick=()=>show('settings');
  $('retry').onclick=()=>loadHistory(true);
  document.querySelectorAll('[data-period]').forEach(b=>b.onclick=()=>{period=b.dataset.period;enterChart();});
  document.querySelectorAll('[data-currency]').forEach(b=>b.onclick=()=>{currency=b.dataset.currency;persistPrefs();render();if(currency==='CNY'&&!fxOK)getFX();});
  document.querySelectorAll('[data-refresh]').forEach(b=>b.onclick=()=>{refresh=+b.dataset.refresh;persistPrefs();schedule();render();});
  document.querySelectorAll('[data-unit]').forEach(b=>b.onclick=()=>{unit=b.dataset.unit;persistPrefs();render();draw();});
  function pick(e){if(!bars.length)return;const rect=plot.getBoundingClientRect();const i=Math.max(0,Math.min(bars.length-1,Math.floor((e.clientX-rect.left)/rect.width*360/302*bars.length)));if(selected!==i){selected=i;draw();}}
  $('chartbox').onpointerdown=pick;$('chartbox').onpointermove=pick;$('chartbox').onkeydown=e=>{if(!bars.length||!['ArrowLeft','ArrowRight'].includes(e.key))return;e.preventDefault();selected=Math.max(0,Math.min(bars.length-1,selected+(e.key==='ArrowLeft'?-1:1)));draw();};
  document.addEventListener('contextmenu',e=>{e.preventDefault();if(view!=='chart')show('chart');});
  let press, start;const cancel=()=>{clearTimeout(press);start=null;};
  $('quoteChart').onpointerdown=e=>{if(e.pointerType==='mouse')return;cancel();start=[e.clientX,e.clientY];press=setTimeout(()=>{cancel();show('chart');},520);};
  document.addEventListener('pointermove',e=>{if(start&&Math.hypot(e.clientX-start[0],e.clientY-start[1])>8)cancel();});['pointerup','pointercancel'].forEach(t=>document.addEventListener(t,cancel));
  document.addEventListener('keydown',e=>{if(e.key==='Escape')show('quote');});for(const id of ['pet','handle'])$(id).onpointerdown=e=>{if(win&&e.button===0)host('drag');};
  render();getGold();getFX();schedule();setInterval(getFX,60000);setInterval(()=>{render();if(view==='chart'&&period!=='I'&&!histError)loadHistory();},60000);
})();
