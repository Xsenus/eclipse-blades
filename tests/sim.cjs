const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const {runInNewContext} = require('node:vm');
const source = ['data.js','combat.js'].map(file=>readFileSync(join(__dirname,'..',file),'utf8')).join('\n');
const {Match,heroes,arenas,lessons} = runInNewContext(source+'\n;({Match,heroes,arenas,lessons})');
function duel(ids, distance=150, mode='versus') {
  const sounds=[];
  const m=new Match(mode,ids,0,1,name=>sounds.push(name));
  m.sounds=sounds;
  m.intro=0;
  m.f[0].x=640-distance/2;
  m.f[1].x=640+distance/2;
  return m;
}
function step(match,count=1,a={},b={}) {
  for (let i=0;i<count;i++) match.step(1/120,[a,b]);
}
module.exports={duel, step, Match, heroes, arenas, lessons};
