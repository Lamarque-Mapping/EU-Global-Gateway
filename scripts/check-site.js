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
for(const m of read('index.html').matchAll(/(?:href|src)="((?:vendor\/)?[^":]+)"/g)) ok(fs.existsSync('dist/'+m[1].split(/[?#]/)[0]));
ok(JSON.parse(read('assets/world.json')).countries.features.length>100);
ok(JSON.parse(read('data/network.json')).railroads.length>10);
console.log(parents.size,'projects',a.length,'investments',a.filter(x=>x.xy.length).length,'mapped');
const core = a.filter(p=>!p.euOnly), wider = a.filter(p=>p.euOnly);
ok.equal(d.review.filter(x=>x.source_group==='Council flagship').length,256);
const profiles = new Map(d.corridors.map(c=>[c.i,c]));
ok.equal(a.length,core.length+wider.length);
for (const p of a) {
 const c=profiles.get(p.c[0]);
 ok.equal(c.euOnly,p.euOnly);
 ok.equal(c.designation,p.designation);
 ok.equal(p.country.split(' · ').every(t=>c.countryList.includes(t)),true);
 ok(c.secs.some(x=>x[0]===p.id));
 if (p.euOnly) {
   ok(!c.listed && p.designation==='EU support · GG unconfirmed');
   ok(p.support && p.support!=='Unconfirmed');
 }
}
ok.equal(new Set(a.filter(p=>p.operatorId).map(p=>p.operatorId)).size,a.filter(p=>p.operatorId).length);
ok(JSON.parse(read('data/network.json')).admin.length>100);
console.log(core.length,'Global Gateway works,',core.filter(p=>p.xy.length).length,'mapped,',wider.length,'other EU-backed works');

// Cross-check visible categories, exported evidence and release totals.
const same = (v, w, id) => ok.equal(v,w,id);
const unique = rows => new Set(rows.map(p=>p.c[0])).size;
const reviews = new Map(d.review.filter(x=>x.decision==='Included').map(x=>[x.id,x]));
for(const c of profiles.values()){
 const rows=a.filter(x=>x.c[0]===c.i),review=reviews.get(c.code);
 ok(rows.length && review,c.code);
 same(review.investments,rows.length,c.code);
 same(review.located,rows.filter(x=>x.xy.length).length,c.code);
 same(c.secs.length,rows.length,c.code);
 ok.equal(new Set(c.secs.map(x=>x[0])).size,rows.length,c.code);
}
for(const p of a){
 same(p.c.length,1,p.id);
 same(p.precision,p.xy.length>1?'Route':p.xy.length?'Place':'Unmapped',p.id);
 if(p.xy.length===1)ok(['Site reference','Locality or area'].includes(p.tier),p.id);
 else same(p.tier,p.xy.length?'Route':'Unplaced',p.id);
 ok(['','Programme','Works'].includes(p.supportScope),p.id);
 same(p.supportScope==='',p.support==='Unconfirmed',p.id);
 if(p.cuts)same(p.cuts.reduce((x,y)=>x+y,0),p.xy.length,p.id);
 for(const [year,stage,summary,link,kind] of p.events){
   ok(Number.isInteger(year)&&year>=2021&&year<=2026&&stage&&summary&&/^https?:/.test(link),p.id);
   ok(['milestone','observation','review','list'].includes(kind),p.id);
 }
}
same(new Set(core.map(p=>p.type)).size,18);
same(d.statements.length-1,d.corridors.concat(a).reduce((n,c)=>n+c.money.length,0));
same(new Set(d.statements.slice(1).map(s=>s[0])).size,d.statements.length-1);
for(const key of ['scope','currency','date_or_period_as_reported','source_urls']){
 const j=d.statements[0].indexOf(key);
 ok(j>=0 && d.statements.slice(1).every(s=>s[j]),key);
}
const last=Object.fromEntries(d.updates[0].map((k,i)=>[k,d.updates.at(-1)[i]]));
const mapped=core.filter(p=>p.xy.length);
same(last.works,core.length);same(last.projects,unique(core));same(last.mapped,mapped.length);
same(last.represented,unique(mapped));same(last.unplaced,core.length-mapped.length);
same(last.sites+last.localities+last.routes,mapped.length);
same(last.unconfirmed,core.filter(p=>p.support==='Unconfirmed').length);
for(const file of ['app.js','style.css','data/investments.json','data/reference.json']){
 const hash=require('node:crypto').createHash('sha256').update(read(file)).digest('hex').slice(0,10);
 ok(read(file.startsWith('data/')?'app.js':'index.html').includes(file+'?v='+hash),file);
}
console.log('Verified profiles, location tiers, timeline evidence, financial register and release totals.');


// Shared contracts, work replacements and changes to date evidence.
const refs = new Map(d.instruments.slice(1).map(row=>[row[0],row]));
same(refs.size,d.instruments.length-1);
for(const [id,rec] of refs) {
 const ids = new Set(rec[2].split(' | '));
 ok(/^https?:/.test(rec.at(-1)),id);
 ok.deepEqual(new Set(a.filter(p=>[p.buildReference,...(p.financeReference||'').split(' | ')].includes(id)).map(p=>p.id)),ids,id);
}
const byID=new Map(a.map(r=>[r.id,r]));
for(const p of a) {
 for(const id of [p.buildReference,...(p.financeReference||'').split(' | ')].filter(Boolean))ok(refs.has(id),p.id);
 ok(p.events.every((e,i)=>!i||e[0]>=p.events[i-1][0]),p.id);
 if(p.build.length)ok(['Programme','Works'].includes(p.buildScope),p.id);
}
for (const [parent,oldID,,newID] of d.replacements.slice(1)) {
 for(const key of [oldID,newID]) same(profiles.get(byID.get(key).c[0]).code,parent,key);
}
ok(byID.get('GG-H144-01').events.some(e=>e[0]===2025&&e[1]==='Completed'&&e[4]==='milestone'));
ok(!byID.get('GG-H144-01').events.some(e=>e[0]===2026&&e[1]==='Completed'&&e[4]==='milestone'));
ok(reviews.get('GG-106').countries.includes('Nicaragua'));
console.log('Verified',refs.size,'reviewed packages,',d.replacements.length-1,'component links and updated delivery evidence.');

same(new Set(d.corridors.map(c=>c.code)).size,d.corridors.length);
ok.deepEqual(d.updates.slice(-40).map(r=>r[1]),Array.from({length:40},(_,i)=>40+i));
for(const [id,r] of reviews){
 const c=profiles.get(a.find(p=>profiles.get(p.c[0]).code===id).c[0]);
 ok.deepEqual(new Set(r.countries_with_works.split('; ')),new Set(c.countryList),id);
}
for(const p of a){
 ok(p.revisions.every(n=>n>=54&&n<=65),p.id);
 if(p.addedProject)ok(p.revisions.some(n=>n>=58&&n<=60)&&!p.euOnly,p.id);
 if(p.cuts)ok(p.cuts.every(n=>n>1),p.id);
}
const stations=d.review69[1].slice(1);
same(new Set(stations.map(x=>x[0])).size,stations.length);
for(const [id,,,,,lon,lat] of stations){
 const row=byID.get(id);
 ok(row.revisions.includes(61)&&row.country==='India'&&row.xy.length===1,id);
 ok(Math.abs(row.xy[0][0]-Number(lon))<.00002&&Math.abs(row.xy[0][1]-Number(lat))<.00002,id);
}
console.log('Verified country lists, 40 checkpoints and',stations.length,'station source coordinates.');
same(d.review.filter(v=>v.source_group==='Council flagship').length,256);
same(d.review.filter(v=>v.identifier_review).length,4);
same(d.lobito.length,10);
same(d.lobito.filter(r=>byID.get(r[0]).xy.length).length,8);
same(d.screen79.single.length,170);
same(d.screen79.gaps.length,164);
same(d.ledger.length,293);
ok.deepEqual(new Set(d.transactions.map(v=>v.statement_id)),new Set(d.ledger.map(v=>v.statement_id)));
same(new Set(d.transactions.map(v=>v.event_id)).size,d.transactions.length);
ok(d.transactions.filter(v=>v.event_type==='Payment').every(v=>v.payment_date&&v.payment_amount&&v.source_urls&&!v.signed_amount));
ok(d.transactions.every(v=>!v.payment_amount||v.event_type==='Payment'));
same(core.filter(p=>p.since69).length,81);
same(core.filter(p=>p.edition79.includes(76)).length,111);
ok(d.towns.length>14000 && d.tradeRoads.length>500);
console.log('Verified initiative register, location review, Lobito membership, screening and financial links.',d.towns.length,'context places.');
