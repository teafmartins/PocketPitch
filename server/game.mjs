export const W=24,L=36,GOAL=7,DT=1/60;
export const CONTROL_RADIUS=1.15, ACTION_RADIUS=1.65, DRIBBLE_OFFSET=.87;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const norm=(x,z)=>{let l=Math.hypot(x,z);return l>1?[x/l,z/l]:[x,z]};
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const facing=p=>{const l=Math.hypot(p.dx,p.dz);return l>.05?[p.dx/l,p.dz/l]:[0,p.team===0?1:-1];};
export function dribblePoint(p){
 const [dx,dz]=facing(p),x=clamp(p.x+dx*DRIBBLE_OFFSET,-W/2+.3,W/2-.3);
 let z=p.z+dz*DRIBBLE_OFFSET;
 if(Math.abs(x)>=GOAL/2-.3)z=clamp(z,-L/2+.3,L/2-.3);
 return {x,z};
}
export function createGame(size=2,minutes=3){
 return {size,seconds:minutes*60,score:[0,0],phase:'lobby',freeze:0,ball:{x:0,z:0,vx:0,vz:0,owner:null,last:null},players:[],tick:0};
}
export function player(id,name,team,slot,bot=false,keeper=false){
 return {id,name,team,slot,bot,keeper,x:0,z:0,vx:0,vz:0,dx:0,dz:team===0?1:-1,input:{x:0,z:0,sprint:false},cool:0,stats:{goals:0,shots:0}};
}
export function reset(g){
 for(const p of g.players){p.x=p.keeper?0:(g.size===1?0:(p.slot===0?-5:5));p.z=(p.team===0?-1:1)*(p.keeper?16:6);p.vx=p.vz=0;p.dx=0;p.dz=p.team===0?1:-1;p.cool=0;}
 Object.assign(g.ball,{x:0,z:0,vx:0,vz:0,owner:null,last:null});g.freeze=1.6;
}
export function start(g){
 g.players=g.players.filter(p=>!p.bot);
 for(let t=0;t<2;t++){
  for(let i=0;i<g.size;i++)if(!g.players.some(p=>p.team===t&&p.slot===i))g.players.push(player('bot'+t+i,'BOT',t,i,true));
  g.players.push(player('keeper'+t,'GR',t,-1,true,true));
 }
 g.phase='playing';reset(g);
}
function possess(g,p){
 const b=g.ball;Object.assign(b,dribblePoint(p),{owner:p.id,last:p.id,vx:p.vx,vz:p.vz});
}
export function kick(g,p,type,power=0.5){
 if(g.phase!=='playing'||g.freeze>0||p.cool>0||!['shot','pass','tackle'].includes(type))return false;
 const b=g.ball,owner=g.players.find(q=>q.id===b.owner);
 if(type==='tackle'){
  if(owner===p||distance(p,b)>ACTION_RADIUS)return false;
  if(owner&&owner.team===p.team)return false;
  if(owner)owner.cool=.42;
  possess(g,p);p.cool=.14;return true;
 }
 if(owner&&owner!==p)return false;
 if(!owner&&distance(p,b)>ACTION_RADIUS)return false;
 let [dx,dz]=facing(p);
 if(type==='pass'){
  const mates=g.players.filter(q=>q.team===p.team&&!q.keeper&&q.id!==p.id).sort((a,b)=>distance(a,p)-distance(b,p));
  if(mates.length){dx=mates[0].x-p.x;dz=mates[0].z-p.z;}
 }
 const len=Math.hypot(dx,dz)||1;dx/=len;dz/=len;
 const speed=type==='pass'?13:16+clamp(Number(power)||0,0,1)*16;
 // Release in the actual kick direction, clear of the player's collision radius.
 b.owner=null;b.x=p.x+dx*1.04;b.z=p.z+dz*1.04;b.vx=dx*speed;b.vz=dz*speed;b.last=p.id;p.cool=.40;
 if(type==='shot')p.stats.shots++;
 return true;
}
function checkGoalOrWall(g){
 const b=g.ball;
 if(Math.abs(b.x)>W/2-.3){b.x=Math.sign(b.x)*(W/2-.3);b.vx*=-.8;}
 if(Math.abs(b.z)>L/2-.3){
  if(Math.abs(b.x)<GOAL/2-.3){
   const team=b.z>0?0:1;g.score[team]++;
   const scorer=g.players.find(p=>p.id===b.last&&p.team===team);if(scorer)scorer.stats.goals++;
   reset(g);return true;
  }
  b.z=Math.sign(b.z)*(L/2-.3);b.vz*=-.8;
 }
 return false;
}
export function step(g,dt=DT){
 if(g.phase!=='playing')return;
 g.tick++;
 if(g.freeze>0){g.freeze=Math.max(0,g.freeze-dt);return;}
 g.seconds=Math.max(0,g.seconds-dt);
 if(g.seconds===0){g.phase='ended';return;}
 const b=g.ball;
 for(const p of g.players){
  p.cool=Math.max(0,p.cool-dt);
  let input=p.input;
  if(p.bot){
   const own=p.team===0?-1:1;
   let tx=b.x,tz=b.z;const holder=g.players.find(q=>q.id===b.owner);
   if(holder===p){tx=0;tz=-own*17;
    if(p.keeper||Math.abs(p.z-tz)<11){p.dx=tx-p.x;p.dz=tz-p.z;kick(g,p,'shot',.55);}
   }else if(p.keeper){tx=clamp(b.x,-3,3);tz=own*16.1;if(Math.abs(b.z-own*16)<2)tz=clamp(b.z,own<0?-17:14,own<0?-14:17);}
   else if(holder?.team===p.team||g.players.some(q=>q!==p&&q.team===p.team&&!q.keeper&&distance(q,b)+1<distance(p,b))){tx=p.slot===0?-6:6;tz=clamp(b.z-own*3,-13,13);}
   if(holder&&holder.team!==p.team&&distance(p,b)<=ACTION_RADIUS)kick(g,p,'tackle');
   let dx=tx-p.x,dz=tz-p.z,l=Math.hypot(dx,dz);input={x:l>.2?dx/Math.max(1,l):0,z:l>.2?dz/Math.max(1,l):0,sprint:false};
  }
  let [ix,iz]=norm(Number(input.x)||0,Number(input.z)||0);
  let speed=p.keeper?6:input.sprint?10:7.3;
  const blend=Math.min(1,dt*22);
  p.vx+=(ix*speed-p.vx)*blend;p.vz+=(iz*speed-p.vz)*blend;
  if(Math.hypot(ix,iz)>.08){p.dx=ix;p.dz=iz;}
  p.x=clamp(p.x+p.vx*dt,-W/2+.65,W/2-.65);
  p.z=clamp(p.z+p.vz*dt,-L/2+.65,L/2-.65);
 }
 for(let i=0;i<g.players.length;i++)for(let j=i+1;j<g.players.length;j++){
  const a=g.players[i],c=g.players[j];let dx=c.x-a.x,dz=c.z-a.z,d=Math.hypot(dx,dz);
  if(d<1.12){if(d<.001){dx=1;dz=0;d=1;}let k=(1.12-d)/2;a.x-=dx/d*k;a.z-=dz/d*k;c.x+=dx/d*k;c.z+=dz/d*k;}
 }
 const owner=g.players.find(p=>p.id===b.owner);
 if(owner){
  possess(g,owner);checkGoalOrWall(g);return;
 }
 b.owner=null;
 // Controlled first touch: nearby available player collects a pass/loose ball.
 const candidate=g.players.filter(p=>p.cool<=0&&distance(p,b)<=CONTROL_RADIUS&&Math.hypot(b.vx-p.vx,b.vz-p.vz)<=(p.keeper?36:20)).sort((a,c)=>distance(a,b)-distance(c,b))[0];
 if(candidate){possess(g,candidate);checkGoalOrWall(g);return;}
 // Fast shots can still rebound. Ignore the kicker until the ball has left the feet.
 for(const p of g.players){
  if(b.last===p.id&&p.cool>0)continue;
  let dx=b.x-p.x,dz=b.z-p.z,d=Math.hypot(dx,dz);
  if(d<.98&&d>.001){let nx=dx/d,nz=dz/d;b.x=p.x+nx*.98;b.z=p.z+nz*.98;let v=(b.vx-p.vx)*nx+(b.vz-p.vz)*nz;if(v<0){b.vx-=1.55*v*nx;b.vz-=1.55*v*nz;b.last=p.id;}b.vx+=p.vx*.12;b.vz+=p.vz*.12;}
 }
 b.x+=b.vx*dt;b.z+=b.vz*dt;
 b.vx*=Math.pow(.68,dt);b.vz*=Math.pow(.68,dt);
 checkGoalOrWall(g);
}
export function snapshot(g){return {phase:g.phase,seconds:g.seconds,score:g.score,freeze:g.freeze,ball:g.ball,tick:g.tick,players:g.players.map(({id,name,team,slot,bot,keeper,x,z,vx,vz,dx,dz,stats})=>({id,name,team,slot,bot,keeper,x,z,vx,vz,dx,dz,stats}))};}
