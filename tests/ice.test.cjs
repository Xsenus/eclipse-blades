const {test} = require('node:test');
const assert = require('node:assert/strict');
const {duel,step} = require('./sim.cjs');
for (const side of [0,1]) for (const [dist,jump,interrupt] of [[470],[485],[470,true],[470,false,true]]) {
  test('Ледолом '+[side,dist,!!jump,!!interrupt],()=>{
    const input=[{},{}];
    input[side].special=true;
    if (jump) input[1-side].jump=true;
    const m=duel(side?[0,4]:[4,0],dist);
    const attacker=m.f[side],target=m.f[1-side];
    attacker.energy=60;
    step(m,1,...input);
    assert(m.sounds.includes('iceWind'));
    if (interrupt) m.set(attacker,'hurt');
    step(m,41);
    assert.equal(target.hp,100);
    step(m);
    const hit=!!(dist===470 && !jump && !interrupt);
    assert.equal(target.hp,hit?69:100);
    assert.equal(m.effects.some(e=>e.type==='ice' && e.x===target.x && e.age===0),hit);
    assert.equal(m.sounds.includes('iceBreak'),hit);
    assert.equal(m.effects.some(e=>e.type==='quake'),!interrupt);
  });
}
