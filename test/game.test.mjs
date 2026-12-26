import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,player,start,reset,step,kick} from '../server/game.mjs';
test('match starts with both teams and goalkeepers',()=>{let g=createGame(2);g.players.push(player('a','A',0,0));start(g);assert.equal(g.players.length,6);assert.equal(g.players.filter(p=>p.keeper).length,2);assert.equal(g.phase,'playing');});
test('movement is normalized and bounded',()=>{let g=createGame(1);g.players.push(player('a','A',0,0));start(g);g.freeze=0;let p=g.players[0];p.input={x:1,z:1,sprint:true};for(let i=0;i<180;i++)step(g);assert.ok(Math.abs(p.x)<12&&Math.abs(p.z)<18);assert.ok(Math.hypot(p.vx,p.vz)<=10.001);});
test('goal updates score and resets ball',()=>{let g=createGame(1);start(g);g.freeze=0;g.ball.x=0;g.ball.z=17.68;g.ball.vz=25;step(g);assert.equal(g.score[0],1);assert.equal(g.ball.z,0);assert.ok(g.freeze>0);});
test('kick requires proximity and cooldown',()=>{let g=createGame(1);g.players.push(player('a','A',0,0));start(g);g.freeze=0;let p=g.players[0];assert.equal(kick(g,p,'shot',1),false);p.x=0;p.z=-1;assert.equal(kick(g,p,'shot',1),true);assert.ok(g.ball.vz>25);assert.equal(kick(g,p,'shot',1),false);});
test('clock ends match',()=>{let g=createGame(1);start(g);g.freeze=0;g.seconds=.01;step(g);assert.equal(g.phase,'ended');});
test('first touch controls the ball and movement keeps it at the feet',()=>{
 let g=createGame(1);const p=player('a','A',0,0);g.players.push(p);start(g);g.players=[p];g.freeze=0;
 Object.assign(p,{x:0,z:0,dx:0,dz:1});Object.assign(g.ball,{x:0,z:.9,vx:0,vz:0});step(g);assert.equal(g.ball.owner,p.id);
 p.input={x:1,z:0};for(let i=0;i<40;i++){step(g);assert.equal(g.ball.owner,p.id);assert.ok(Math.hypot(g.ball.x-p.x,g.ball.z-p.z)<1);}
 assert.ok(g.ball.x>p.x);p.input={x:0,z:0};for(let i=0;i<30;i++)step(g);assert.equal(g.ball.owner,p.id);assert.ok(Math.abs(g.ball.x-p.x-.87)<.001);
});
test('pass releases controlled ball and a teammate receives it',()=>{
 let g=createGame(2);let p=player('a','A',0,0),q=player('b','B',0,1);g.players=[p,q];g.phase='playing';
 Object.assign(p,{x:0,z:0,dx:0,dz:1});Object.assign(q,{x:0,z:5,dx:0,dz:1});g.ball.z=.9;step(g);assert.equal(g.ball.owner,p.id);
 assert.equal(kick(g,p,'pass'),true);assert.equal(g.ball.owner,null);
 for(let i=0;i<60&&g.ball.owner!==q.id;i++)step(g);
 assert.equal(g.ball.owner,q.id);
});
test('opponent cannot kick a held ball without tackle; nearby tackle transfers possession',()=>{
 let g=createGame(1);let p=player('a','A',0,0),q=player('b','B',1,0);g.players=[p,q];g.phase='playing';
 Object.assign(p,{x:0,z:0,dx:0,dz:1});Object.assign(q,{x:0,z:2,dx:0,dz:-1});g.ball.z=.9;step(g);assert.equal(g.ball.owner,p.id);
 assert.equal(kick(g,q,'shot',1),false);assert.equal(kick(g,q,'tackle'),true);assert.equal(g.ball.owner,q.id);assert.equal(kick(g,p,'tackle'),false);
});
test('a shot releases control and shooter cannot instantly recollect it',()=>{
 let g=createGame(1);let p=player('a','A',0,0);g.players=[p];g.phase='playing';g.ball.z=.9;step(g);assert.equal(g.ball.owner,p.id);assert.equal(kick(g,p,'shot',1),true);
 step(g);assert.equal(g.ball.owner,null);assert.ok(g.ball.z>1.3);
});
