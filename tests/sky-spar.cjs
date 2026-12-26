'use strict';
// Give both sides the same AI, at each difficulty, with a repeatable stream
// of choices. No win-rate threshold. A bot duel isn't a human playtest.
const assert=require('node:assert/strict');
const {duel,heroes}=require('./sim.cjs');
let seed=742;
const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
let ticks=0,bouts=0;
const fighters=process.argv.length>2 ? process.argv.slice(2):['astra','echo'];
for (const id of fighters) {
  const hero=heroes.findIndex(h=>h.id===id);
  assert.ok(hero>=0);
  const results={wins:0,ties:0,losses:0,dodges:0,specials:0};
  for (let level=0;level<3;level++) {
    for (const [other] of heroes.entries()) for (const side of [0,1]) {
      const match=duel(side?[other,hero]:[hero,other],600);
      match.level=level;
      for (const p of match.f) p.energy=60;
      const scenario=id+' vs '+heroes[other].id+', side '+side+', level '+level;
      for (let n=0;n<12000 && !match.outro;n++) {
        const input=match.f.map((p,i)=>match.ai(p,match.f[1-i],1/120,random));
        match.step(1/120,input);
        ticks++;
        for (const p of match.f) {
          assert.ok(p.hp>=0 && p.hp<=100 && p.energy>=0 && p.energy<=100,scenario);
          assert.ok(p.x>=70 && p.x<=1210 && p.y>=0 && Number.isFinite(p.y),scenario);
        }
      }
      assert.ok(match.outro>0,'Unfinished round '+scenario);
      results[match.winner===side?'wins':match.winner<0?'ties':'losses']++;
      results.dodges+=match.stats[side].dodges;
      results.specials+=match.stats[side].specials;
      bouts++;
    }
  }
  console.log(id,results);
}
console.log({ticks,bouts});
