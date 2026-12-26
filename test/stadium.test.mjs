import test from 'node:test';
import assert from 'node:assert/strict';
import {crowdLayout,stadiumFrustum,STADIUM_HALF_X,STADIUM_HALF_Z,buildStadium} from '../src/stadium.js';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine.js';
import {Scene} from '@babylonjs/core/scene.js';
test('crowd is deterministic, on all four sides and outside playing area',()=>{
 const people=crowdLayout();assert.deepEqual(people,crowdLayout());assert.ok(people.length>300);
 for(const axis of ['x','z'])for(const sign of [-1,1])assert.ok(people.some(p=>p.axis===axis&&p.sign===sign));
 for(const p of people){assert.ok(Math.abs(p.x)>12||Math.abs(p.z)>18);assert.ok(Math.abs(p.x)<STADIUM_HALF_X&&Math.abs(p.z)<STADIUM_HALF_Z);}
});
test('orthographic camera fits stadium in portrait and landscape',()=>{
 for(const a of [.45,.65,1,1.8]){const {halfX,halfY}=stadiumFrustum(a);assert.ok(halfX>=STADIUM_HALF_X-.00001);assert.ok(halfY>=STADIUM_HALF_Z-.00001);assert.ok(Math.abs(halfX/halfY-a)<.00001);}
});
test('stadium scene geometry builds headlessly',()=>{
 const engine=new NullEngine(),scene=new Scene(engine);try{
 const info=buildStadium(scene);assert.ok(info.spectators>300);
 assert.equal(scene.meshes.filter(m=>m.name.startsWith('mown grass')).length,12);
 assert.ok(scene.meshes.some(m=>m.name==='concrete terrace'));
 }finally{scene.dispose();engine.dispose();}
});
