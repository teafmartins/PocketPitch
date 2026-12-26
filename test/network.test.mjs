import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {io} from 'socket.io-client';
import {once} from 'node:events';
import {setTimeout as delay} from 'node:timers/promises';
const waitEvent=(s,n)=>Promise.race([once(s,n).then(x=>x[0]),delay(6000).then(()=>{throw Error('Timeout '+n)})]);
const send=(s,n,d)=>new Promise((resolve,reject)=>s.timeout(3000).emit(n,d,(e,r)=>e?reject(e):resolve(r)));
test('two real websocket clients share a room, start and move',async()=>{
 const port=31991;let proc=spawn(process.execPath,['server/index.mjs'],{env:{...process.env,PORT:String(port),HOST:'127.0.0.1'},stdio:['ignore','pipe','inherit']});
 let a,b;
 try{await Promise.race([once(proc.stdout,'data'),delay(4000).then(()=>{throw Error('Server did not start')})]);let url='http://127.0.0.1:'+port;
 a=io(url,{transports:['websocket'],reconnection:false});b=io(url,{transports:['websocket'],reconnection:false});await Promise.all([waitEvent(a,'connect'),waitEvent(b,'connect')]);
 let res=await send(a,'create',{name:'A',size:1});assert.equal(res.ok,true);let join=await send(b,'join',{name:'B',code:res.code});assert.equal(join.ok,true);assert.notEqual(res.team,join.team);
 let sa=waitEvent(a,'started'),sb=waitEvent(b,'started');assert.equal((await send(a,'start',{})).ok,true);let [x,y]=await Promise.all([sa,sb]);assert.deepEqual(x.score,y.score);assert.equal(x.players.length,4);
 await delay(1750);let before=(await waitEvent(a,'state')).players.find(p=>p.id===a.id).x;
 let interval=setInterval(()=>a.emit('input',{x:1,z:0}),30);await delay(400);clearInterval(interval);
 let after=(await waitEvent(b,'state')).players.find(p=>p.id===a.id).x;assert.ok(after>before+.5);
 }finally{a?.disconnect();b?.disconnect();proc.kill();}
});
