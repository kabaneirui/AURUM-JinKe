'use strict';
// Separate session cache and chart state from daily/weekly/monthly candles.
function createIntradayView({request, read, save, price, active}) {
  const $=id=>document.getElementById(id), plot=$('minutePlot'), box=$('minuteBox');
  const W=302, NS='http://www.w3.org/2000/svg', MINUTE=60000;
  const dateTime=t=>new Date(t+8*3600000).toISOString().slice(0,16).replace('T',' ');
  let cache=read('minutes'), timer=null, busy=false, failed=false, selectedTime=null, xScale;
  if(!Market.validMinutes(cache?.points) || !Market.positive(cache.fetched) || cache.fetched>Date.now())cache=null;
  const points=()=>cache?.points || [];
  function svg(tag,attrs,text) {
    const node=document.createElementNS(NS,tag);
    for(const [k,v] of Object.entries(attrs))node.setAttribute(k,v);
    if(text!=null)node.textContent=text;
    plot.append(node);return node;
  }
  function nearest(time) {
    const p=points();let lo=0,hi=p.length-1;
    while(lo<hi){const mid=(lo+hi)>>1;if(p[mid].time<time)lo=mid+1;else hi=mid;}
    return lo>0 && time-p[lo-1].time<p[lo].time-time ? lo-1 : lo;
  }
  function current(){const p=points();return selectedTime===null ? p.length-1 : nearest(selectedTime);}
  function highlight() {
    const p=points(), pt=p[current()], first=p[0];
    $('minuteDate').textContent=pt?dateTime(pt.time)+' 分时':'—';
    $('minutePrice').textContent=pt?price(pt.value):'—';
    const move=pt?(pt.value/first.value-1)*100:0;
    $('minuteMove').textContent=pt?`${move>=0?'+':''}${move.toFixed(2)}% 较首点`:'';
    $('minuteMove').className=move>=0?'up':'down';
    if(!pt)return;
    const x=xScale.x(pt.time);
    $('minuteCursor').setAttribute('x1',x);$('minuteCursor').setAttribute('x2',x);
    $('minuteDot').setAttribute('cx',x);$('minuteDot').setAttribute('cy',xScale.y(pt.value));
  }
  function draw() {
    if(!active())return;
    const p=points(), first=p[0], last=p[p.length-1];
    plot.replaceChildren();$('minuteMsg').hidden=!!p.length;
    $('minuteMsg').textContent=busy?'正在获取分时行情…':'分时行情暂不可用';$('minuteRetry').hidden=!failed||busy;
    const values=p.map(v=>v.value), high=Math.max(...values), low=Math.min(...values);
    $('minuteFirst').textContent=first?price(first.value):'—';
    $('minuteHigh').textContent=p.length?price(high):'—';$('minuteLow').textContent=p.length?price(low):'—';
    const state=failed?'离线缓存':busy?'刷新中':last && Date.now()-last.time>5*MINUTE?'延迟或休市':'分钟报价';
    $('minuteTime').textContent=last?`${state} · 最后数据 ${dateTime(last.time)} · ${p.length} 个点`:'';
    if(!last){highlight();return;}
    const pad=(high-low)*.1 || Math.max(.01,low*.0001), bottom=low-pad, top=high+pad;
    const range=Math.max(MINUTE,last.time-first.time), x=t=>2+(t-first.time)/range*(W-4), y=v=>5+(top-v)/(top-bottom)*105;
    xScale={x,y,range};
    for(let i=0;i<4;i++){
      const val=top-(top-bottom)*i/3, yy=y(val);
      svg('line',{x1:0,x2:W,y1:yy,y2:yy,stroke:'#363a3e','stroke-dasharray':'2 3'});
      svg('text',{x:359,y:yy+3,'text-anchor':'end'},price(val));
    }
    // Break at any missing minute, including overnight trading breaks.
    let path='';
    for(let i=0;i<p.length;i++){
      const pt=p[i], start=!i || pt.time-p[i-1].time!==MINUTE;
      path+=`${start?'M':'L'}${x(pt.time).toFixed(2)},${y(pt.value).toFixed(2)} `;
      if(start && (!p[i+1] || p[i+1].time-pt.time!==MINUTE))svg('circle',{cx:x(pt.time),cy:y(pt.value),r:1.5,fill:'#f3cc82'});
    }
    svg('path',{d:path,fill:'none',stroke:'#f3cc82','stroke-width':1.55,'stroke-linejoin':'round'});
    svg('text',{x:0,y:128},dateTime(first.time).slice(11));
    if(p.length>1)svg('text',{x:W,y:128,'text-anchor':'end'},dateTime(last.time).slice(11));
    svg('line',{id:'minuteCursor',y1:0,y2:113,stroke:'#978c75','stroke-dasharray':'2 3'});
    svg('circle',{id:'minuteDot',r:3,fill:'#ffe8a6',stroke:'#55442b'});highlight();
  }
  async function refresh(force=false) {
    if(busy || !active())return;
    if(!force && !failed && cache && Date.now()-cache.fetched<MINUTE)return;
    busy=true;failed=false;draw();
    try {
      const next=Market.intraday(JSON.parse(await request())), prev=points();
      if(prev.length && next[next.length-1].time<prev[prev.length-1].time)throw Error('分时时间倒退');
      if(!prev.length || next[0].time!==prev[0].time)selectedTime=null;
      cache={points:next,fetched:Date.now()};save('minutes',cache);
    }catch{failed=true;}finally{busy=false;draw();}
  }
  function select(i){const p=points();if(!p.length)return;selectedTime=i===p.length-1?null:p[i].time;highlight();}
  function pick(e){if(!points().length || !xScale)return;const r=plot.getBoundingClientRect();select(nearest(points()[0].time+((e.clientX-r.left)/r.width*360-2)/(W-4)*xScale.range));}
  box.onpointerdown=box.onpointermove=pick;
  box.onkeydown=e=>{if(!points().length || !['ArrowLeft','ArrowRight'].includes(e.key))return;e.preventDefault();select(Math.max(0,Math.min(points().length-1,current()+(e.key==='ArrowLeft'?-1:1))));};
  $('minuteRetry').onclick=()=>refresh(true);
  return {start(){draw();refresh();timer=setInterval(()=>refresh(true),MINUTE);},stop(){clearInterval(timer);timer=null;}};
}
