import './style.css';
import {Engine} from '@babylonjs/core/Engines/engine.js';
import {Scene} from '@babylonjs/core/scene.js';
import {FreeCamera} from '@babylonjs/core/Cameras/freeCamera.js';
import {Camera} from '@babylonjs/core/Cameras/camera.js';
import {Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {Color3,Color4} from '@babylonjs/core/Maths/math.color.js';
import {HemisphericLight} from '@babylonjs/core/Lights/hemisphericLight.js';
import {DirectionalLight} from '@babylonjs/core/Lights/directionalLight.js';
import {StandardMaterial} from '@babylonjs/core/Materials/standardMaterial.js';
import {CreateBox} from '@babylonjs/core/Meshes/Builders/boxBuilder.js';
import {CreateSphere} from '@babylonjs/core/Meshes/Builders/sphereBuilder.js';
import {CreateGround} from '@babylonjs/core/Meshes/Builders/groundBuilder.js';
import {CreateTorus} from '@babylonjs/core/Meshes/Builders/torusBuilder.js';
import {TransformNode} from '@babylonjs/core/Meshes/transformNode.js';
import {io} from 'socket.io-client';
import {createGame,player,start,step,kick,snapshot,dribblePoint} from '../server/game.mjs';

const $=id=>document.getElementById(id);
let socket, myId, team=0, room=null, latest=null, local=null, engine,scene,camera,ball,models=new Map(), active=false, ping=null, lastSnap=0, lastScore='', lastTickTime=0;
const input={x:0,z:0,sprint:false},keys=new Set();
let joy=null, joyX=0,joyZ=0,passDown=false,shotDown=0,toastTimer,localAccumulator=0, lastAction=0;
function screen(id){for(const x of ['home','lobby','play'])$(x).classList.toggle('hidden',x!==id);active=id==='play';if(active)requestAnimationFrame(resize);}
function toast(s){$('toast').textContent=s;$('toast').classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').classList.remove('show'),2500);}
function err(s){$('error').textContent=s;}
function name(){return $('name').value.trim().slice(0,20)||'Jogador';}
function connect(){
 if(socket)return socket;
 socket=io(import.meta.env.VITE_GAME_SERVER_URL||undefined,{autoConnect:false,transports:['websocket','polling'],timeout:6000});
 socket.on('lobby',d=>{room=d;showLobby(d);});
 socket.on('started',s=>{latest=s;lastSnap=performance.now();enterGame();});
 socket.on('state',s=>{latest=s;lastSnap=performance.now();});
 socket.on('disconnect',()=>{if(!local&&room){room=null;latest=null;screen('home');err('Ligação perdida. Entra numa nova sala.');}});
 return socket;
}
async function request(event,data){
 const s=connect();if(!s.connected){s.connect();await new Promise((resolve,reject)=>{let t=setTimeout(()=>{s.off('connect',ok);s.off('connect_error',bad);reject(Error('Servidor indisponível. Verifica o endereço do backend.'));},6500);function ok(){clearTimeout(t);s.off('connect_error',bad);resolve();}function bad(){clearTimeout(t);s.off('connect',ok);reject(Error('Não foi possível ligar ao servidor.'));}s.once('connect',ok);s.once('connect_error',bad);});}
 return new Promise((resolve,reject)=>s.timeout(5000).emit(event,data,(e,d)=>e?reject(Error('Sem resposta do servidor.')):d?.ok?resolve(d):reject(Error(d?.error||'Erro na sala.'))));
}
async function make(join=false){err('');local=null;try{const d=await request(join?'join':'create',{name:name(),size:+$('size').value,minutes:+$('minutes').value,code:$('code').value});myId=d.id;team=d.team;screen('lobby');if(room)showLobby(room);}catch(e){err(e.message);}}
$('create').onclick=()=>make();$('join').onclick=()=>make(true);
function showLobby(r){$('roomCode').textContent=r.code;$('roster').replaceChildren();for(const p of r.players){let row=document.createElement('div');row.className='member';let n=document.createElement('span');n.textContent=p.name+(p.id===myId?' (tu)':'');let t=document.createElement('span');t.className=p.team===0?'red':'blue';t.textContent=p.team===0?'Vermelhos':'Azuis';row.append(n,t);$('roster').append(row);}$('start').classList.toggle('hidden',r.host!==(myId||socket?.id));$('waiting').textContent=r.players.length+' / '+(r.size*2)+' jogadores · IA completa as vagas';}
$('share').onclick=async()=>{let u=new URL(location.href);u.searchParams.set('room',room.code);try{await navigator.clipboard.writeText(u.href);toast('Convite copiado');}catch{toast('Código: '+room.code);}};
$('start').onclick=async()=>{try{await request('start',{});}catch(e){toast(e.message);}};
$('train').onclick=()=>{local=createGame(+$('size').value,+$('minutes').value);room=null;myId='local';team=0;local.players.push(player(myId,name(),0,0));start(local);latest=snapshot(local);enterGame();};
for(const b of document.querySelectorAll('.leave'))b.onclick=()=>{socket?.emit('leave');local=room=latest=null;resetInput();screen('home');};
$('debug').onclick=()=>$('perf').classList.toggle('hidden');
$('code').value=new URL(location.href).searchParams.get('room')||'';

function mat(name,color){let m=new StandardMaterial(name,scene);m.diffuseColor=Color3.FromHexString(color);m.specularColor=new Color3(.08,.08,.08);return m;}
let materials={};
function box(n,x,y,z,w,h,d,m,parent){let b=CreateBox(n,{width:w,height:h,depth:d},scene);b.position.set(x,y,z);b.material=m;if(parent)b.parent=parent;return b;}
function sphere(n,x,y,z,size,m,parent){let b=CreateSphere(n,{diameter:size,segments:10},scene);b.position.set(x,y,z);b.material=m;if(parent)b.parent=parent;return b;}
function ground(n,x,z,w,d,m,y=.012){let g=CreateGround(n,{width:w,height:d},scene);g.position.set(x,y,z);g.material=m;return g;}
function line(x1,z1,x2,z2,w=.075,m=materials.white){let dx=x2-x1,dz=z2-z1;let mesh=box('line',(x1+x2)/2,.035,(z1+z2)/2,w,.035,Math.hypot(dx,dz),m);mesh.rotation.y=Math.atan2(dx,dz);return mesh;}
function ring(n,r,thick,m){let t=CreateTorus(n,{diameter:r*2,thickness:thick,tessellation:48},scene);t.material=m;return t;}
function initScene(){
 engine=new Engine($('canvas'),true,{preserveDrawingBuffer:false,stencil:false,adaptToDeviceRatio:false});
 engine.setHardwareScalingLevel(Math.max(1,window.devicePixelRatio/1.5));
 scene=new Scene(engine);scene.clearColor=new Color4(.035,.10,.077,1);
 camera=new FreeCamera('Overhead',new Vector3(0,45,0),scene);camera.upVector=new Vector3(0,0,1);camera.setTarget(Vector3.Zero());camera.mode=Camera.ORTHOGRAPHIC_CAMERA;camera.minZ=.1;camera.maxZ=100;scene.activeCamera=camera;
 new HemisphericLight('ambient',new Vector3(0,1,0),scene).intensity=.9;
 new DirectionalLight('sun',new Vector3(-.5,-1,.4),scene).intensity=1.2;
 for(const [k,v] of Object.entries({green:'#26844a',green2:'#2a9452',rim:'#254437',white:'#e6f4df',red:'#f3424d',blue:'#2c86ef',skin:'#e0a678',hair:'#332a24',shorts:'#e9eef2',shoe:'#17252d',shadow:'#1b5834',mint:'#78ffa9',black:'#222a2e',keeper0:'#ffad45',keeper1:'#55c6e8'}))materials[k]=mat(k,v);
 ground('rim',0,0,26,40,materials.rim,0);
 for(let i=0;i<10;i++)ground('grass',0,-16.2+i*3.6,24,3.6,i%2?materials.green:materials.green2);
 line(-12,-18,12,-18);line(-12,18,12,18);line(-12,-18,-12,18);line(12,-18,12,18);line(-12,0,12,0);
 let mid=ring('circle',3.3,.085,materials.white);mid.position.y=.045;
 ground('center',0,0,.2,.2,materials.white,.053);
 for(let sign of [-1,1]){
  let end=18*sign,inside=sign*13;
  line(-7,end,-7,inside);line(7,end,7,inside);line(-7,inside,7,inside);
  let inner=sign*16;line(-3.5,end,-3.5,inner);line(3.5,end,3.5,inner);line(-3.5,inner,3.5,inner);
  ground('spot',0,sign*12,.18,.18,materials.white,.05);
  for(let x of [-3.5,3.5]){box('post',x,.65,end,.16,1.3,.16,materials.white);box('post-back',x,.65,end+sign*1.25,.12,1.3,.12,materials.white);box('side-net',x,.06,end+sign*.62,.08,.06,1.25,materials.white);}
  box('crossbar',0,1.3,end,7.15,.12,.12,materials.white);box('backbar',0,1.3,end+sign*1.25,7.15,.1,.1,materials.white);
  for(let x=-3.4;x<=3.5;x+=.48)box('net',x,.08,end+sign*.65,.035,.025,1.25,materials.white);
  for(let z=0;z<=1.25;z+=.25)line(-3.5,end+sign*z,3.5,end+sign*z,.035);
 }
 for(let x of [-12.6,12.6]){box('rail',x,.35,0,.1,.7,38,materials.rim);for(let z=-18;z<=18;z+=3)box('post',x,.65,z,.2,1.3,.2,materials.rim);}
 ball=sphere('football',0,.26,0,.55,materials.white);let mark=sphere('ball mark',0,.22,0,.23,materials.black,ball);mark.scaling.y=.3;
 engine.runRenderLoop(render);
 new ResizeObserver(resize).observe($('field'));
}
function resize(){if(!engine||!active)return;engine.resize();let w=engine.getRenderWidth(),h=engine.getRenderHeight();if(!w||!h)return;let halfY=Math.max(20.3,13.2*h/w),halfX=halfY*w/h;camera.orthoLeft=-halfX;camera.orthoRight=halfX;camera.orthoTop=halfY;camera.orthoBottom=-halfY;}
function avatar(p){
 let root=new TransformNode('player'+p.id,scene);
 let shadow=ground('shadow',0,0,.88,.72,materials.shadow,.045);shadow.parent=root;
 let torso=sphere('torso',0,.55,.02,.65,p.keeper?materials['keeper'+p.team]:materials[p.team===0?'red':'blue'],root);torso.scaling.y=1.45;torso.scaling.x=.82;
 let head=sphere('head',0,1.04,.04,.48,materials.skin,root);
 let hair=sphere('hair',0,1.17,.01,.46,materials.hair,root);hair.scaling.y=.58;
 let arms=[],feet=[];
 for(let s of [-1,1]){
  let a=sphere('arm',s*.34,.57,.0,.22,materials.skin,root);a.scaling.z=1.5;arms.push(a);
  let f=box('boot',s*.16,.16,.13,.22,.23,.36,materials.shoe,root);feet.push(f);
 }
 let marker=ring('selection',.65,.10,materials.mint);marker.parent=root;marker.position.y=.065;marker.setEnabled(p.id===myId);
 root.position.set(p.x,0,p.z);
 return {root,arms,feet,marker,x:p.x,z:p.z};
}
function enterGame(){
 screen('play');for(const m of models.values())m.root.dispose();models.clear();lastScore='';localAccumulator=0;resetInput();
 try{if(!engine)initScene();camera.upVector=new Vector3(0,0,team===0?1:-1);camera.setTarget(Vector3.Zero());resize();}catch(e){screen('home');err('WebGL indisponível neste dispositivo: '+e.message);return;}
}
function render(){
 if(!active||!latest)return;
 let dt=Math.min(.05,engine.getDeltaTime()/1000),now=performance.now();
 if(local){local.players.find(p=>p.id===myId).input={...input};localAccumulator+=dt;while(localAccumulator>=1/60){step(local);localAccumulator-=1/60;}latest=snapshot(local);lastSnap=now;}
 const s=latest,me=s.players.find(p=>p.id===myId);
 let elapsed=Math.min(.12,Math.max(0,(now-lastSnap)/1000));
 for(const p of s.players){
  let m=models.get(p.id);if(!m){m=avatar(p);models.set(p.id,m);}
  let tx=p.x+p.vx*elapsed,tz=p.z+p.vz*elapsed;
  if(p.id===myId&&!local&&s.phase==='playing'&&s.freeze<=0){
   const sp=input.sprint?10:7.3;
   m.x+=input.x*sp*dt;m.z+=input.z*sp*dt;
   let a=Math.min(1,dt*11);m.x+=(tx-m.x)*a;m.z+=(tz-m.z)*a;
  }else{let a=Math.min(1,dt*18);m.x+=(tx-m.x)*a;m.z+=(tz-m.z)*a;}
  if(s.freeze>0||Math.hypot(m.x-tx,m.z-tz)>3){m.x=tx;m.z=tz;}
  m.root.position.set(m.x,0,m.z);const predictedHeading=p.id===myId&&!local&&Math.hypot(input.x,input.z)>.08; m.root.rotation.y=predictedHeading?Math.atan2(input.x,input.z):Math.atan2(p.dx,p.dz);
  let speed=Math.hypot(p.vx,p.vz),swing=Math.sin(now*.018)*Math.min(.2,speed*.028);
  m.feet[0].position.z=.12+swing;m.feet[1].position.z=.12-swing;m.arms[0].position.z=-swing;m.arms[1].position.z=swing;
 }
 const b=s.ball;const owner=s.players.find(p=>p.id===b.owner), holder=owner&&models.get(owner.id);
 if(holder){const pos=dribblePoint({...owner,x:holder.x,z:holder.z,dx:Math.sin(holder.root.rotation.y),dz:Math.cos(holder.root.rotation.y)});ball.position.x=pos.x;ball.position.z=pos.z;}
 else{let bx=b.x+b.vx*elapsed,bz=b.z+b.vz*elapsed;let a=Math.min(1,dt*24);if(s.freeze>0||Math.hypot(ball.position.x-bx,ball.position.z-bz)>3){ball.position.x=bx;ball.position.z=bz;}else{ball.position.x+=(bx-ball.position.x)*a;ball.position.z+=(bz-ball.position.z)*a;}}
 ball.rotation.x+=b.vz*dt;ball.rotation.z-=b.vx*dt;
 $('score').textContent=s.score.join(' : ');let seconds=Math.ceil(s.seconds);$('time').textContent=String(Math.floor(seconds/60)).padStart(2,'0')+':'+String(seconds%60).padStart(2,'0');
 let score=s.score.join(':');$('notice').textContent=s.phase==='ended'?'FIM DA PARTIDA':s.freeze>0?(score!=='0:0'?'GOLO!':'PREPARA-TE'):'';
 const near=me&&b.owner===me.id;$('pass').textContent=near?'PASSE':'SPRINT';$('shot').textContent=near?'REMATE':'DESARME';
 if(!$('perf').classList.contains('hidden'))$('perf').textContent=Math.round(engine.getFps())+' FPS · '+(local?'treino':(ping??'—')+' ms');
 scene.render();
}
function resetInput(){joy=null;joyX=joyZ=0;keys.clear();passDown=false;shotDown=0;input.x=input.z=0;input.sprint=false;$('stick').style.transform='';}
function updateInput(){
 let x=joyX,z=joyZ;if(keys.has('ArrowLeft')||keys.has('a'))x--;if(keys.has('ArrowRight')||keys.has('d'))x++;if(keys.has('ArrowUp')||keys.has('w'))z++;if(keys.has('ArrowDown')||keys.has('s'))z--;
 let l=Math.hypot(x,z)||1,sign=team===0?1:-1;input.x=x/Math.max(1,l)*sign;input.z=z/Math.max(1,l)*sign;input.sprint=passDown||keys.has('Shift');
}
function joyMove(e){let r=$('joystick').getBoundingClientRect(),dx=e.clientX-r.left-r.width/2,dy=e.clientY-r.top-r.height/2,range=r.width*.34,d=Math.hypot(dx,dy),k=Math.max(range,d);joyX=dx/k;joyZ=-dy/k;$('stick').style.transform='translate('+joyX*range+'px,'+-joyZ*range+'px)';updateInput();}
$('joystick').onpointerdown=e=>{if(joy!==null)return;joy=e.pointerId;$('joystick').setPointerCapture(joy);joyMove(e);};
$('joystick').onpointermove=e=>{if(e.pointerId===joy)joyMove(e);};
function endJoy(e){if(e.pointerId!==joy)return;joy=null;joyX=joyZ=0;$('stick').style.transform='';updateInput();}
$('joystick').onpointerup=$('joystick').onpointercancel=$('joystick').onlostpointercapture=endJoy;
function action(type,power){if(!active||performance.now()-lastAction<90)return;lastAction=performance.now();if(local){let p=local.players.find(p=>p.id===myId);kick(local,p,type,power);}else socket?.emit('action',{type,power});}
function hasBall(){return latest?.ball?.owner===myId;}
$('pass').onpointerdown=e=>{$('pass').setPointerCapture(e.pointerId);if(hasBall())action('pass',.5);else passDown=true;updateInput();};
$('pass').onpointerup=$('pass').onpointercancel=$('pass').onlostpointercapture=()=>{passDown=false;updateInput();};
$('shot').onpointerdown=e=>{$('shot').setPointerCapture(e.pointerId);shotDown=performance.now();};
$('shot').onpointerup=()=>{if(shotDown)action(hasBall()?'shot':'tackle',Math.min(1,(performance.now()-shotDown)/700));shotDown=0;};
$('shot').onpointercancel=$('shot').onlostpointercapture=()=>{shotDown=0;};
addEventListener('keydown',e=>{if(!active)return;let k=e.key.length===1?e.key.toLowerCase():e.key;if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown',' '].includes(k))e.preventDefault();if(!e.repeat&&k==='j')action('pass',.5);if(!e.repeat&&(k==='k'||k===' '))shotDown=performance.now();keys.add(k);updateInput();});
addEventListener('keyup',e=>{let k=e.key.length===1?e.key.toLowerCase():e.key;keys.delete(k);if(active&&(k==='k'||k===' ')&&shotDown){action(hasBall()?'shot':'tackle',Math.min(1,(performance.now()-shotDown)/700));shotDown=0;}updateInput();});
addEventListener('blur',resetInput);document.addEventListener('visibilitychange',()=>{if(document.hidden)resetInput();});
setInterval(()=>{if(active&&!local&&socket?.connected)socket.volatile.emit('input',input);},1000/30);
setInterval(()=>{if(active&&!local&&socket?.connected){let t=performance.now();socket.timeout(2000).emit('latency',e=>{if(!e)ping=Math.round(performance.now()-t)});}},2000);
