// Development preview only. Native apps do not need a web server.
import http from 'node:http';import {readFile} from 'node:fs/promises';
const root=new URL('../web/',import.meta.url);
http.createServer(async(req,res)=>{
  try{if(req.method!=='GET'){res.writeHead(405).end();return;}
    if(req.url==='/api/fx'){const r=await fetch('https://www.boc.cn/sourcedb/whpj/',{signal:AbortSignal.timeout(12000)});if(!r.ok)throw Error('upstream');res.setHeader('Content-Type','text/html;charset=utf-8');res.end(await r.text());return;}
    const name=req.url==='/'?'index.html':req.url.slice(1);const types={'index.html':'text/html','style.css':'text/css','app.js':'application/javascript','market.js':'application/javascript'};
    if(!Object.hasOwn(types,name)){res.writeHead(404).end();return;}res.setHeader('Content-Type',types[name]+';charset=utf-8');res.end(await readFile(new URL(name,root)));
  }catch{res.writeHead(502).end('Data unavailable');}
}).listen(8787,'127.0.0.1',()=>console.log('Browser preview: http://127.0.0.1:8787 (compact quote: 222 × 56; no always-on-top in browser)'));
