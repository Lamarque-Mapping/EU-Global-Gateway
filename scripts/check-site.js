const fs = require('node:fs');
const ok = require('node:assert/strict');
const read = p => fs.readFileSync('dist/'+p,'utf8');
const d = JSON.parse(read('data/reference.json'));
const a = JSON.parse(read('data/investments.json'));
const parents = new Set(d.corridors.map(c=>c.i));
ok.equal(parents.size,d.corridors.length);
ok.equal(new Set(a.map(x=>x.id)).size,a.length);
ok.equal(d.review.filter(x=>x.decision==='Included').length,parents.size);
ok.equal(d.review.reduce((n,r)=>n+r.investments,0),a.length);
for (const p of a) {
 ok(parents.has(p.c[0]));
 ok(p.sources.length && p.events.length);
 ok(p.sources.every(r=>/^https?:/.test(r[1])));
 ok(p.xy.every(([x,y])=>Math.abs(x)<=180&&Math.abs(y)<=85));
}
for(const m of read('index.html').matchAll(/(?:href|src)="((?:vendor\/)?[^":]+)"/g)) ok(fs.existsSync('dist/'+m[1]));
ok(JSON.parse(read('assets/world.json')).countries.features.length>100);
ok(JSON.parse(read('data/network.json')).railroads.length>10);
console.log(parents.size,'projects',a.length,'investments',a.filter(x=>x.xy.length).length,'mapped');
