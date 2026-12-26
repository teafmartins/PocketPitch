import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {randomBytes} from 'node:crypto';
import {Server} from 'socket.io';
import {createGame,player,start,step,kick,snapshot} from './game.mjs';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../dist');
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.json':'application/json','.png':'image/png'};
const server=http.createServer(async(req,res)=>{
 if(req.url==='/health'){res.setHeader('content-type','application/json');return res.end(JSON.stringify({ok:true,rooms:rooms.size}));}
 try{let pathname=decodeURIComponent(new URL(req.url,'http://localhost').pathname);let f=path.resolve(root,'.'+(pathname==='/'?'/index.html':pathname));if(!f.startsWith(root+path.sep)){res.writeHead(403);return res.end();}let data=await fs.readFile(f);res.setHeader('content-type',mime[path.extname(f)]||'application/octet-stream');res.setHeader('cache-control',pathname.startsWith('/assets/')?'public,max-age=31536000,immutable':'no-cache');res.end(data);}
 catch{res.writeHead(404);res.end('Not found');}
});
const allowed=[...(process.env.ALLOWED_ORIGINS||'').split(','),process.env.RENDER_EXTERNAL_URL||''].map(x=>x.trim()).filter(Boolean);
const io=new Server(server,{maxHttpBufferSize:4096,pingInterval:10000,pingTimeout:15000,cors:{origin:allowed.length?allowed:false},allowRequest:(req,cb)=>{const origin=req.headers.origin;const same=!origin||origin===('http://'+req.headers.host)||origin===('https://'+req.headers.host);cb(null,same||allowed.includes(origin));}});
const rooms=new Map();
const code=()=>randomBytes(3).toString('hex').toUpperCase();
const cleanName=s=>String(s||'Player').trim().slice(0,20)||'Player';
function lobby(r){io.to(r.code).emit('lobby',{code:r.code,host:r.host,size:r.game.size,players:r.game.players.filter(p=>!p.bot).map(({id,name,team})=>({id,name,team})),phase:r.game.phase});}
function detach(s){
 const r=rooms.get(s.data.room);if(!r)return;
 s.leave(r.code);let p=r.game.players.find(p=>p.id===s.id);
 if(p&&r.game.phase==='playing'){p.bot=true;p.name='BOT';p.input={x:0,z:0};}
 else r.game.players=r.game.players.filter(p=>p.id!==s.id);
 const humans=r.game.players.filter(p=>!p.bot);
 if(!humans.length)rooms.delete(r.code);else{if(r.host===s.id)r.host=humans[0].id;lobby(r);}
 s.data.room=null;
}
function join(s,r,name){
 detach(s);if(r.game.phase!=='lobby')throw Error('A partida já começou.');
 let teams=[0,1].map(t=>r.game.players.filter(p=>p.team===t).length);
 if(teams[0]+teams[1]>=r.game.size*2)throw Error('Sala cheia.');
 let team=teams[0]<=teams[1]?0:1,slot=0;while(r.game.players.some(p=>p.team===team&&p.slot===slot))slot++;
 r.game.players.push(player(s.id,cleanName(name),team,slot));s.join(r.code);s.data.room=r.code;lobby(r);
 return {code:r.code,id:s.id,team};
}
io.on('connection',s=>{
 const reply=(fn,cb)=>{try{let result=fn();if(typeof cb==='function')cb({ok:true,...result});}catch(e){if(typeof cb==='function')cb({ok:false,error:e.message});}};
 s.on('create',(d,cb)=>reply(()=>{if(rooms.size>=100)throw Error('Servidor ocupado.');let c=code();while(rooms.has(c))c=code();let r={code:c,host:s.id,game:createGame(d?.size===1?1:2,[2,3,5].includes(d?.minutes)?d.minutes:3)};rooms.set(c,r);return join(s,r,d?.name);},cb));
 s.on('join',(d,cb)=>reply(()=>{let r=rooms.get(String(d?.code||'').trim().toUpperCase());if(!r)throw Error('Sala inexistente.');if(s.data.room===r.code)throw Error('Já estás nesta sala.');return join(s,r,d?.name);},cb));
 s.on('start',(_,cb)=>reply(()=>{let r=rooms.get(s.data.room);if(!r||r.host!==s.id||r.game.phase!=='lobby')throw Error('Não é possível iniciar.');start(r.game);io.to(r.code).emit('started',snapshot(r.game));return {};},cb));
 s.on('input',d=>{let r=rooms.get(s.data.room),p=r?.game.players.find(p=>p.id===s.id);if(!p||!d)return; p.input={x:Math.max(-1,Math.min(1,Number(d.x)||0)),z:Math.max(-1,Math.min(1,Number(d.z)||0)),sprint:d.sprint===true};p.lastInput=Date.now();});
 s.on('action',d=>{let r=rooms.get(s.data.room),p=r?.game.players.find(p=>p.id===s.id);if(p&&['pass','shot','tackle'].includes(d?.type))kick(r.game,p,d.type,Number(d.power)||0);});
 s.on('latency',cb=>{if(typeof cb==='function')cb();});
 s.on('leave',()=>detach(s));s.on('disconnect',()=>detach(s));
});
let counter=0,last=performance.now(),acc=0;
setInterval(()=>{let now=performance.now();acc+=Math.min(.1,(now-last)/1000);last=now;while(acc>=1/60){for(let r of rooms.values()){for(let p of r.game.players)if(!p.bot&&Date.now()-(p.lastInput||0)>500)p.input={x:0,z:0};step(r.game);}acc-=1/60;if(++counter%2===0)for(let r of rooms.values())if(r.game.phase!=='lobby')io.to(r.code).volatile.emit('state',snapshot(r.game));}},8);
server.listen(Number(process.env.PORT)||3001,process.env.HOST||'0.0.0.0',()=>console.log('PocketPitch listening on '+server.address().port));
