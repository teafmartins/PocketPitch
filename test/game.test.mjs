import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,player,start,reset,step,kick} from '../server/game.mjs';
test('match starts with both teams and goalkeepers',()=>{let g=createGame(2);g.players.push(player('a','A',0,0));start(g);assert.equal(g.players.length,6);assert.equal(g.players.filter(p=>p.keeper).length,2);assert.equal(g.phase,'playing');});
test('movement is normalized and bounded',()=>{let g=createGame(1);g.players.push(player('a','A',0,0));start(g);g.freeze=0;let p=g.players[0];p.input={x:1,z:1,sprint:true};for(let i=0;i<180;i++)step(g);assert.ok(Math.abs(p.x)<12&&Math.abs(p.z)<18);assert.ok(Math.hypot(p.vx,p.vz)<=10.001);});
test('goal updates score and resets ball',()=>{let g=createGame(1);start(g);g.freeze=0;g.ball.x=0;g.ball.z=17.68;g.ball.vz=25;step(g);assert.equal(g.score[0],1);assert.equal(g.ball.z,0);assert.ok(g.freeze>0);});
test('kick requires proximity and cooldown',()=>{let g=createGame(1);g.players.push(player('a','A',0,0));start(g);g.freeze=0;let p=g.players[0];assert.equal(kick(g,p,'shot',1),false);p.x=0;p.z=-1;assert.equal(kick(g,p,'shot',1),true);assert.ok(g.ball.vz>25);assert.equal(kick(g,p,'shot',1),false);});
test('clock ends match',()=>{let g=createGame(1);start(g);g.freeze=0;g.seconds=.01;step(g);assert.equal(g.phase,'ended');});
