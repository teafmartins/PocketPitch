import {Matrix} from '@babylonjs/core/Maths/math.vector.js';
import {Color3} from '@babylonjs/core/Maths/math.color.js';
import {StandardMaterial} from '@babylonjs/core/Materials/standardMaterial.js';
import {RawTexture} from '@babylonjs/core/Materials/Textures/rawTexture.js';
import {Texture} from '@babylonjs/core/Materials/Textures/texture.js';
import {CreateBox} from '@babylonjs/core/Meshes/Builders/boxBuilder.js';
import {CreateGround} from '@babylonjs/core/Meshes/Builders/groundBuilder.js';
import {CreateSphere} from '@babylonjs/core/Meshes/Builders/sphereBuilder.js';
import '@babylonjs/core/Meshes/thinInstanceMesh.js';

// Camera bounds include the entire pitch, goals and compact stands.
export const STADIUM_HALF_X=15.25, STADIUM_HALF_Z=22.3;
export function stadiumFrustum(aspect){
 const halfY=Math.max(STADIUM_HALF_Z,STADIUM_HALF_X/aspect);
 return {halfY,halfX:halfY*aspect};
}
function random(seed){return ()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};}
export function crowdLayout(){
 const rng=random(84201),spectators=[];
 for(const axis of ['x','z'])for(const sign of [-1,1])for(let row=0;row<3;row++){
  const longHalf=axis==='x'?18.1:12.15,edge=axis==='x'?13.30:19.90;
  for(let n=-Math.floor(longHalf/.64);n<=Math.floor(longHalf/.64);n++){
   if(n%14===0||rng()<.10)continue; // aisles and a few empty seats
   const along=n*.64+(row%2)*.10+(rng()-.5)*.11;
   if(Math.abs(along)>longHalf-.22)continue;
   const outward=sign*(edge+row*.58),height=.20+row*.24;
   spectators.push({x:axis==='x'?outward:along,z:axis==='z'?outward:along,y:height,axis,sign,
    shirt:Math.floor(rng()*8),skin:Math.floor(rng()*3),scale:.84+rng()*.23});
  }
 }
 return spectators;
}
export function buildStadium(scene){
 const material=(name,hex)=>{let m=new StandardMaterial(name,scene);m.diffuseColor=Color3.FromHexString(hex);m.specularColor=Color3.Black();return m;};
 const block=(name,x,y,z,w,h,d,m)=>{const mesh=CreateBox(name,{width:w,height:h,depth:d},scene);mesh.position.set(x,y,z);mesh.material=m;mesh.isPickable=false;mesh.freezeWorldMatrix();return mesh;};
 const ground=(name,x,z,w,d,m,y)=>{const mesh=CreateGround(name,{width:w,height:d},scene);mesh.position.set(x,y,z);mesh.material=m;mesh.isPickable=false;mesh.freezeWorldMatrix();return mesh;};
 const grassA=material('turf deep green','#126b31'),grassB=material('turf light green','#208940');
 // Small tileable GPU texture, created once: fine grass grain without extra geometry.
 const rng=random(119),data=new Uint8Array(128*128*4);
 for(let i=0;i<128*128;i++){const c=200+Math.floor(rng()*55);data.set([c,c,Math.max(0,c-5),255],i*4);}
 const texture=RawTexture.CreateRGBATexture(data,128,128,scene,true,false,Texture.TRILINEAR_SAMPLINGMODE);
 texture.name='procedural-turf-grain';texture.wrapU=texture.wrapV=Texture.WRAP_ADDRESSMODE;texture.uScale=12;texture.vScale=1.8;
 grassA.diffuseTexture=grassB.diffuseTexture=texture;
 const apron=material('stadium walkway','#5c6e67'),track=material('pitch apron','#264e39'),
  concrete=material('terrace concrete','#a1b1b2'),seat=material('dark seating','#354d60'),stair=material('aisle','#71828c'),
  rail=material('outer barrier','#233741'),edge=material('terrace edge','#e4e9e9');
 ground('stadium foundation',0,0,30.2,44.0,apron,-.06);
 ground('pitch surrounding grass',0,0,25.9,39.5,track,0);
 for(let i=0;i<12;i++)ground('mown grass '+i,0,-16.5+i*3,24,3,i%2?grassA:grassB,.012);
 for(const axis of ['x','z'])for(const sign of [-1,1]){
  const side=axis==='x',length=side?37.1:25.0,inner=side?12.96:19.56;
  for(let row=0;row<3;row++){
   const h=.2+row*.24, offset=sign*(inner+.34+row*.58);
   const x=side?offset:0,z=side?0:offset;
   block('concrete terrace',x,h/2,z,side?.66:length,h,side?length:.66,concrete);
   block('seat row',x,h+.045,z,side?.32:length-.25,.09,side?length-.25:.32,seat);
   block('tier edging',side?offset-sign*.30:0,h+.015,side?0:offset-sign*.30,side?.075:length,.03,side?length:.075,edge);
  }
  // Three transverse aisles on each side and a continuous perimeter wall.
  for(let k=-1;k<=1;k++){
   let along=k*length*.27;
   block('terrace aisle',side?sign*(inner+.92):along,.79,side?along:sign*(inner+.92),side?1.8:.34,.025,side?.34:1.8,stair);
  }
  let outer=sign*(inner+1.88);
  block('outer perimeter',side?outer:0,.55,side?0:outer,side?.13:length+.15,1.10,side?length+.15:.13,rail);
 }
 const palettes=['#e6e9e7','#f24f57','#397ee4','#efad38','#19966c','#20374e','#c36cd2','#f0ece1'].map((hex,i)=>material('supporter shirts '+i,hex));
 const skin=['#edb68d','#ad7350','#6e4534'].map((hex,i)=>material('supporter heads '+i,hex));
 const people=crowdLayout();
 const groups=new Map();
 function add(m,part,x,y,z,sx,sy,sz){
  const key=m.name+part;if(!groups.has(key))groups.set(key,{m,part,items:[]});
  groups.get(key).items.push({x,y,z,sx,sy,sz});
 }
 const instances=scene.getEngine().getCaps().instancedArrays;
 // Keep the entire crowd under a handful of draw calls when hardware instancing is supported.
 for(let i=0;i<people.length;i++){
  if(!instances&&i%5!==0)continue;
  const p=people[i],t=p.scale;
  add(palettes[p.shirt],'body',p.x,p.y+.21,p.z,.47*t,.44*t,.43*t);
  add(skin[p.skin],'head',p.x-(p.axis==='x'?p.sign*.075:0),p.y+.46,p.z-(p.axis==='z'?p.sign*.075:0),.26*t,.26*t,.26*t);
 }
 for(const {m,part,items} of groups.values()){
  if(instances){
   const mesh=CreateSphere('crowd '+m.name+part,{diameter:1,segments:5},scene);mesh.material=m;mesh.isPickable=false;
   const transforms=new Float32Array(items.length*16);
   items.forEach((p,i)=>{Matrix.Scaling(p.sx,p.sy,p.sz).multiply(Matrix.Translation(p.x,p.y,p.z)).copyToArray(transforms,i*16);});
   mesh.thinInstanceSetBuffer('matrix',transforms,16,true);mesh.freezeWorldMatrix();
  }else{
   for(const p of items){const mesh=CreateSphere('spectator '+part,{diameter:1,segments:5},scene);mesh.material=m;mesh.scaling.set(p.sx,p.sy,p.sz);mesh.position.set(p.x,p.y,p.z);mesh.isPickable=false;mesh.freezeWorldMatrix();}
  }
 }
 return {spectators:people.length,instanced:!!instances};
}
