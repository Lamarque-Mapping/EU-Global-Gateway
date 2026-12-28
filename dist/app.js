'use strict';
const $=id=>document.getElementById(id), esc=v=>String(v??'').replace(/[<>&"']/g,x=>({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;',"'":'&#39;'}[x]));
const uniq=a=>[...new Set(a)], norm=v=>String(v).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
const svg=(p,w=1.75)=>'<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="'+w+'" stroke-linecap="round" stroke-linejoin="round"><path d="'+p+'"/></svg>';
const keys=['Railway','Highway','Seaport','Airport','Border post','Logistics','Bridge','Urban transit','Power','Grid','Digital','Water','Waste','Industry','Health','Education','Environment','Other'];
// One set of signs for the map, key, hover cards and investment details.
const signs={
 'Highway':'<path d="M7 22C7 13 17 11 17 2" stroke-width="10.8" stroke-linecap="butt"/><path d="M7 22C7 13 17 11 17 2" stroke="var(--stripe,white)" stroke-width="2.1" stroke-dasharray="4.3 2.45" stroke-linecap="butt"/>',
 'Railway':'<path stroke-width="2.8" d="M9 2 5 22M15 2l4 20"/><path stroke-width="2.4" d="M6.7 4h10.6M5.5 8h13M4 13h16M2 19h20"/>',
 'Seaport':'<circle cx="12" cy="5" r="2.9"/><path d="M12 8v13M7.5 10.5h9M2.4 14.5Q5 21 12 21.5q7-.5 9.6-7M2.4 17.9v-3.4h3.4M18.2 14.5h3.4v3.4"/>',
 'Border post':'<path d="M2 21.3h8M4 20v-8h4v8M18.8 15v6M7.8 12H22"/><path stroke-width="3.7" d="m6 11 14-8"/><path stroke="var(--stripe,white)" stroke-width="1.45" stroke-linecap="butt" d="m9.2 7.1 1.9 3.4m2.8-6.1 1.9 3.4"/>',
 'Dry port':'<rect x="2" y="5" width="20" height="14" rx="1.6"/><path stroke-width="2.15" d="M7 9v6m5-6v6m5-6v6M3.3 20v.7M20.7 20v.7"/>',
 'Bridge':'<path d="M1.5 16h21M6 4v16.5M18 4v16.5M1.5 11Q4.5 9 6 5q6 12 12 0 1.5 4 4.5 6"/><path stroke-width="1.8" d="M12 11v5"/>',
 'Logistics':'<path d="M2 20.5V9l10-6 10 6v11.5h-5V12H7v8.5H2Z"/><path stroke-width="2" d="M8 16h8m-8 4h8"/>'
};
const pictogram=k=>'<svg class="pictogram" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round" focusable="false" aria-hidden="true">'+signs[k]+'</svg>';

const motion=()=>!matchMedia('(prefers-reduced-motion: reduce)').matches;
let boot=true, lastSelection='', lastSeen=new Map(), firstOpen=true, panelKey='', hoverId='', activeMarkers=new Map(), activeLines=new Map();
const midpointCache=new WeakMap();
let spot=[], piles=new Map();
const pointName=p=>p.loc||'';
const spotMembers=()=>spot.map(project).filter(p=>p&&shown.includes(p));
const spreadLimit=12;
let spokeLayer,spreadId='',focusOrigin='';
const centrePoint=p=>map.latLngToContainerPoint(ll(centreOf(p)));
function groupName(list){
 const names=new Map();
 for(const p of list){const name=pointName(p);if(name)names.set(name,(names.get(name)||0)+1)}
 const places=[...names].sort((a,b)=>b[1]-a[1]).map(a=>a[0]);
 if(places.length>2)return places[0]+' and nearby locations';
 if(places.length)return places.join(' / ');
 return uniq(list.flatMap(p=>p.country.split(' · '))).join(' / ')
}
function locationCount(list){
 const n=new Set(list.map(p=>centreOf(p).join(','))).size;
 return n===1?'1 reference point':n+' reference points'
}
function groupPaint(rows){
 // Fractions are shares of records by asset/stage, or of mentions by role.
 if(rows.length===1)return colour(rows[0][0]);
 let ordered=rows.slice();
 if(s.view==='type'||s.view==='stage'){
  const order=s.view==='type'?types:stages;
  ordered.sort((a,b)=>order.indexOf(a[0])-order.indexOf(b[0]))
 }
 const total=ordered.reduce((v,r)=>v+r[1],0);
 let start=0;
 const stop=ordered.map(([key,n])=>{
  const from=start;start+=360*n/total;
  const gap=Math.min((start-from)*.10,1.7);
  return colour(key)+' '+from+'deg '+(start-gap)+'deg, white '+(start-gap)+'deg '+start+'deg'
 });
 return 'conic-gradient('+stop.join(',')+')'
}
function groupPins(records,radius){
 // Bucket identical positions before proximity grouping. Dense locations stay
 // anchored to a real reference point even if the data file is reordered.
 const sites=new Map(), buckets=[], chosen=new Set(spot);
 for(const p of records){
  const pt=centrePoint(p), key=pt.x+'/'+pt.y;
  if(!sites.has(key))sites.set(key,{pt,list:[]});
  sites.get(key).list.push(p)
 }
 const pts=[...sites.values()];
 for(const site of pts){
  site.list.sort((a,b)=>Number(b.id===selected)-Number(a.id===selected)||a.id.localeCompare(b.id));
  site.order=site.list[0].id===selected?2:site.list.some(p=>chosen.has(p.id))?1:0;
 }
 pts.sort((a,b)=>b.order-a.order||b.list.length-a.list.length||a.list[0].id.localeCompare(b.list[0].id));
 // Reconsider membership after all seeds are known, avoiding chains of
 // neighbouring groups stretching from one city to the next.
 const bins=new Map(),cell=pt=>Math.floor(pt.x/radius)*1048576+Math.floor(pt.y/radius);
 const nearest=pt=>{
  let best,limit=radius*radius;
  const key=cell(pt);
  for(let dx=-1;dx<=1;dx++)for(let dy=-1;dy<=1;dy++){
   const list=bins.get(key+1048576*dx+dy);
   if(!list)continue;
   for(const b of list){
    const d=(b.pt.x-pt.x)**2+(b.pt.y-pt.y)**2;
    if(d<limit||(d===limit&&best&&b.order<best.order)){best=b;limit=d}
   }
  }
  return best
 };
 for(const {pt} of pts)if(!nearest(pt)){
  const key=cell(pt),bucket={pt,list:[],order:buckets.length};
  if(!bins.has(key))bins.set(key,[]);
  bins.get(key).push(bucket);buckets.push(bucket)
 }
 for(const {pt,list} of pts)nearest(pt).list.push(...list);
 for(const b of buckets){
  b.p=b.list[0];b.colours=mapRank(b.list,s.view);
  b.active=b.list.some(p=>chosen.has(p.id))
 }
 return buckets
}
// Keep the radial symbols in screen space. Lines originate at the real
// reference coordinates, which remain unchanged in records and downloads.
function expandPoints(members){
 if(members.length<2||members.length>spreadLimit||selected)return null;
 const origins=members.map(centrePoint),n=origins.length;
 const centre=origins.reduce((sum,pt)=>sum.add(pt),L.point(0,0)).divideBy(n).round();
 const reach=Math.max(...origins.map(pt=>pt.distanceTo(centre)));
 if(reach>68)return null;
 const step=2*Math.PI/n;
 const r=Math.ceil(Math.max(mobile()?47:43,(mobile()?46:41)/(2*Math.sin(Math.PI/n)),reach+24));
 const order=members.map((p,i)=>({p,from:origins[i],a:Math.atan2(origins[i].y-centre.y,origins[i].x-centre.x)}))
  .sort((a,b)=>a.a-b.a||keys.indexOf(a.p.type)-keys.indexOf(b.p.type)||a.p.id.localeCompare(b.p.id));
 // Rotate the fan to keep leader lines short, with no arbitrary jitter.
 let rot=n===2?0:-Math.PI/2,best=Infinity;
 for(let j=0;j<2*n;j++){
  const theta=(n===2?0:-Math.PI/2)+j*step/2;
  const cost=order.reduce((v,q,i)=>v-Math.cos(theta+i*step-q.a)*q.from.distanceTo(centre),0);
  if(cost<best-1e-6){rot=theta;best=cost}
 }
 const points=order.map(({p,from},i)=>{
  const t=rot+i*step,pt=centre.add(L.point(Math.cos(t)*r,Math.sin(t)*r)).round();
  return {p,pt,from,list:[p],active:true,index:i}
 });
 return {centre,r,points}
}
// The reset control floats in the map corner, outside the Leaflet pane.
function resetCorner(){
 const button=$('resetMap').getBoundingClientRect(),canvas=$('map').getBoundingClientRect();
 return {left:button.left-canvas.left,top:button.top-canvas.top};
}
function mapFrame(){
 const m=map.getSize(),phone=mobile();
 return {left:6,top:phone?74:77,right:m.x-(phone?6:$('panel').offsetWidth+26),
   bottom:m.y-($('time').offsetHeight+Math.max($('pocket').offsetHeight,$('groupStrip').offsetHeight)+39)}
}
function keepFanInView(fan){
 if(!fan)return;
 const {centre:pt,r}=fan,rect=mapFrame(),pad=r+32;
 const corner=resetCorner();
 if(pt.x+pad>corner.left)rect.bottom=Math.min(rect.bottom,corner.top-6);
 function delta(value,lo,hi){
  const margin=Math.min(pad,(hi-lo)/2);
  return value-Math.max(lo+margin,Math.min(value,hi-margin))
 }
 const shift=L.point(delta(pt.x,rect.left,rect.right),delta(pt.y,rect.top,rect.bottom)).round();
 if(shift.x||shift.y)map.panBy(shift,{animate:motion(),duration:.28})
}
function zoomMembers(){
 const a=spotMembers();if(!a.length)return;
 closeSheet();
 fit(a.map(centreOf),Math.max(map.getZoom(),9));
}
function selectGroup(g){
 stop();spot=g.list.map(a=>a.id);selected='';focusOrigin=g.p.id;panel();
 closeSheet();draw();
 const fan=expandPoints(g.list);
 if(fan)keepFanInView(fan);
 else zoomMembers()
}
function groupStrip(){
 const strip=$('groupStrip');
 strip.hidden=!spot.length||!!selected;
 if(!strip.hidden)$('stripList').textContent='View '+spot.length+' investments';
 $('stage').classList.toggle('has-group',!strip.hidden)
}


function spotList(){
 let a=spot.map(project).filter(p=>shown.includes(p));
 if(!a.length){spot=[];return panel()}
 const t=groupName(a);
 $('panel').innerHTML='<div class="panel-heading"><button data-act="controls" class="link" style="margin-left:0">Map controls</button><button class="icon-button" aria-label="Close list" data-act="back">×</button></div><div class="scroll"><h2 class="sideTitle">'+esc(t)+'</h2><p class="hint">'+a.length+' works · '+countOf(uniqueParents(a),'project')+' · '+locationCount(a)+'</p>'+sharedSummary(a)+keys.map(k=>{
 let rows=a.filter(p=>p.type===k);
 return rows.length?'<div class="section"><h3>'+symbol(k)+esc(k)+' · '+countOf(unitCount(rows),unitName())+'</h3>'+rows.map(p=>'<button class="projectRow" data-id="'+p.id+'">'+esc(p.name)+'<small>'+stageSummary(p)+'</small></button>').join('')+'</div>':''
 }).join('')+'</div><div class="foot"><button class="primary" data-act="near">Fit group</button><button class="desktop-close" data-act="back">Close</button><button class="mobile" data-act="minimise">Show on map</button></div>';
 panelKey='near';if(motion())$('panel').querySelector('.scroll').animate([{opacity:0,transform:'translateX(10px)'},{opacity:1,transform:'none'}],{duration:190,easing:'ease-out'})
}
function pileTip(b){
 const total=b.list.length,byRole=s.view==='fund'||s.view==='build';
 const limit=s.view==='type'?7:5;
 const summary=b.colours.slice(0,limit).map(([k,n])=>'<div class="tipstage">'+(s.view==='type'?symbol(k):tag(k))+'<span>'+esc(label(k))+'</span><b>'+n+'</b></div>').join('');
 return '<b>'+esc(groupName(b.list))+'</b><div class="tipcountry">'+total+' investments · '+countOf(uniqueParents(b.list),'project')+(byRole?' · roles can overlap':'')+'</div>'+summary+geoHint(b.list)+sharedSummary(b.list)+(b.colours.length>limit?'<div class="tipcountry">+ '+(b.colours.length-limit)+' more</div>':'')+'<div class="tipfoot">'+(total<=spreadLimit?'Select to separate works':'Select to zoom in and explore')+'</div>'
}
function groupFocus(id){
 emphasis(id);
 for(const row of $('panel').querySelectorAll('.projectRow[data-id]'))row.classList.toggle('linked-row',!!id&&row.dataset.id===id)
}
function attachMarker(p,point){
 const holder=L.marker(point,{keyboard:true,autoPanOnFocus:false,bubblingMouseEvents:false,icon:L.divIcon({className:'site-point',iconSize:[32,32],html:'<span class="inner"><span class="plate">'+pictogram(p.type)+'</span><span class="pin-n" aria-hidden="true"></span></span>'})}).addTo(map);
 const el=holder.getElement();el.holder=holder;
 el.addEventListener('keydown',e=>{
  if(e.key!=='Enter'&&e.key!==' ')return;
  e.preventDefault();e.stopPropagation();if(e.repeat)return;
  holder.closeTooltip();holder.fire('click');
  if(mobile()&&!$('groupStrip').hidden&&!$('stage').classList.contains('open'))$('stripList').focus({preventScroll:true});
  else $('panel').querySelector('button')?.focus({preventScroll:true})
 });
 el.addEventListener('focus',()=>{if(el.matches(':focus-visible')){groupFocus(p.id);holder.openTooltip()}});
 el.addEventListener('blur',()=>{groupFocus('');holder.closeTooltip()});
 holder.bindTooltip(' ',{direction:'auto',offset:[17,0],className:'project-tip',opacity:1})
 .on('mouseover',()=>{if(!el.classList.contains('cluster'))groupFocus(p.id)})
 .on('mouseout',()=>groupFocus(''))
 .on('click',ev=>{
  if(ev.originalEvent)L.DomEvent.stopPropagation(ev.originalEvent);
  const g=piles.get(p.id);
  if(!g)return;
  holder.closeTooltip();groupFocus('');
  if(g.list.length>1&&selected!==p.id)selectGroup(g);
  else openProject(p.id)
 });
 return holder
}
function drawPins(visible,taken,size,near,wide,last,changedSelection,previous){
 groupStrip();
 spokeLayer.clearLayers();
 const small=mobile(),fan=expandPoints(spotMembers()),focus=new Set(spot);
 const nextFan=fan?spot.join('/'):'',opening=!!fan&&nextFan!==spreadId;
 spreadId=nextFan;
 const radius=small?(near?36:35):(near?37:wide?39:42);
 const grouped=spot.length&&!selected;
 const groups=groupPins(grouped?mapOnly().filter(p=>focus.has(p.id)):mapOnly(),radius);
 if(grouped){
  if(fan)groups.length=0;
  // Do not change a selected group's totals by drawing a nearby investment
  // inside it as the zoom level changes. Leave space around the active pins.
  const background=groupPins(mapOnly().filter(p=>!focus.has(p.id)),radius);
  const front=groups.slice();
  for(const node of background)if(!front.some(f=>node.pt.distanceTo(f.pt)<radius))groups.push(node)
 }
 if(fan){
  const origins=new Set();
  for(const node of fan.points){
   const start=ll(centreOf(node.p)),end=map.containerPointToLatLng(node.pt);
   const style={renderer:inkLayer,interactive:false,lineCap:'round'};
   L.polyline([start,end],{...style,color:'white',opacity:.9,weight:3.6}).addTo(spokeLayer);
   const line=L.polyline([start,end],{...style,color:'#53796e',weight:1.35,opacity:.93}).addTo(spokeLayer);
   if(motion()&&opening){
    const len=node.pt.distanceTo(node.from);
    line.getElement().animate([{strokeDasharray:len+' '+len,strokeDashoffset:len},{strokeDasharray:len+' '+len,strokeDashoffset:0}],{duration:245,easing:'ease-out'})
   }
   origins.add(start.join(','));
   groups.push(node)
  }
  for(const origin of origins)L.circleMarker(origin.split(',').map(Number),{renderer:inkLayer,interactive:false,color:'#fff',weight:1.6,radius:4.2,fillColor:'#205349',fillOpacity:1}).addTo(spokeLayer);
  taken.push({pt:fan.centre,diam:2*fan.r+31,fan:true})
 }
 piles=new Map(groups.map(b=>[b.p.id,b]));
 for(const b of groups){
  const {p,pt,list}=b;
  if(!visible(pt))continue;
  const picked=selected===p.id,more=list.length>1&&!picked,spoke=!!b.from;
  const tucked=fan&&!spoke&&pt.distanceTo(fan.centre)<fan.r+32;
  const multi=!more&&vals(p).length>1;
  const old=previous.get(p.id),point=map.containerPointToLatLng(pt);
  const holder=old?.holder||attachMarker(p,point);
  if(old){previous.delete(p.id);holder.setLatLng(point)}
  const el=holder.getElement(),inner=el.firstChild;
  const displayCount=unitCount(list),count=inner.querySelector('.pin-n'),changedCount=old&&more&&count.textContent!==String(displayCount);
  const diam=more?Math.min(small?29:34,(small?20:22)+Math.ceil(1.7*Math.log2(displayCount))):spoke?(small?33:31):size+(multi?2:0);
  holder.setTooltipContent(more?pileTip(b):tip(p));
  holder.setZIndexOffset(spoke?3500:picked?3000:b.active?1900:1000);
  el.setAttribute('aria-label',more?countOf(displayCount,unitName())+' · '+groupName(list):p.name+' · '+locationLabel(p));
  el.setAttribute('tabindex',pt.x<0||pt.y<0||pt.x>map.getSize().x||pt.y>map.getSize().y||tucked?'-1':'0');
  el.classList.toggle('siteRef',!more&&p.tier==='Site reference');el.classList.toggle('areaRef',!more&&p.tier==='Locality or area');
  el.classList.toggle('otherEU',list.some(v=>v.euOnly));el.classList.toggle('cluster',more);el.classList.toggle('spread-mark',spoke);
  el.classList.toggle('by-type',s.view==='type');el.classList.toggle('multi',multi);
  el.classList.toggle('chosen',picked);
  const recent=railwayView()&&list.some(thisYear);
  el.classList.toggle('railnow',recent&&!picked);
  if(old&&recent&&motion()&&last.get(p.id)!==s.year&&!tucked&&!selected&&!spot.length){
   inner.animate([{boxShadow:'0 0 0 0 rgba(12,89,80,.54)'},{boxShadow:'0 0 0 12px rgba(12,89,80,0)'}],{duration:1100,easing:'ease-out'})
  }
  el.classList.toggle('muted-mark',selected?!picked:!!spot.length&&!b.active);
  el.classList.toggle('behind-fan',!!tucked);
  el.classList.remove('quiet-mark','highlight');
  const paint=more?groupPaint(b.colours):dots(p);
  el.style.setProperty('--paint',paint);el.style.setProperty('--inkpoint',more?'#235c52':colour(vals(p)[0]));el.style.setProperty('--sz',diam+'px');
  activeMarkers.set(p.id,el);
  count.textContent=more?displayCount:'';
  if(!tucked)taken.push({pt,diam,more,p,list,from:b.from});
  if(!motion())continue;
  if(spoke&&opening){
   inner.getAnimations().forEach(x=>x.cancel());
   const offset=b.from.subtract(pt);
   inner.animate([{transform:'translate('+offset.x+'px,'+offset.y+'px) scale(.5)',opacity:0},{transform:'translate(0,0) scale(1)',opacity:1}],{duration:270,delay:b.index*9,fill:'backwards',easing:'cubic-bezier(.18,.85,.25,1.08)'});
  }else if(!old||picked&&changedSelection||(!more&&!railwayView()&&last.get(p.id)!==stage(p))){
   const delay=firstOpen?Math.max(0,Math.min(140,pt.y/6)):0;
   inner.getAnimations().forEach(x=>x.cancel());
   inner.animate([{transform:'scale(.82)',opacity:0},{transform:'scale(1)',opacity:1}],{duration:205,delay,fill:'backwards',easing:'ease-out'})
  }else if(changedCount){
   count.animate([{transform:'scale(.90)'},{transform:'scale(1)'}],{duration:195,easing:'ease-out'})
  }
 }
}


function centreOf(p){
 if(p.xy.length===1)return p.xy[0];
 if(midpointCache.has(p))return midpointCache.get(p);
 const cuts=new Set();let total=0;for(const n of p.cuts||[])cuts.add(total+=n);
 const pts=p.xy.map(ll).map(x=>L.latLng(x)),length=pts.slice(1).map((pt,i)=>cuts.has(i+1)?0:pt.distanceTo(pts[i]));
 let dist=length.reduce((n,x)=>n+x,0)/2,pt=p.xy[0];
 for(let i=0;i<length.length;i++){
  if(dist<=length[i]){const r=dist/(length[i]||1);pt=p.xy[i].map((x,j)=>x+(p.xy[i+1][j]-x)*r);break}
  dist-=length[i];
 }
 midpointCache.set(p,pt);return pt;
}
function emphasis(id){
 hoverId=id;
 for(const [key,el] of activeMarkers)el.classList.toggle('highlight',!!id&&(key===id||piles.get(key)?.list.some(p=>p.id===id)));
 for(const [key,els] of activeLines)for(const el of els)el.classList.toggle('highlight',key===id);
}
function emphasisGroup(k){
 for(const [id,el] of activeMarkers)el.classList.toggle('quiet-mark',!!k&&!(piles.get(id)?.list||[project(id)]).some(p=>vals(p).includes(k)));
 for(const [id,els] of activeLines)for(const el of els)el.classList.toggle('quiet-route',!!k&&!vals(project(id)).includes(k));
}
function interact(layer,p,opts){
 layer.bindTooltip(tip(p),{...opts,className:'project-tip',opacity:1});
 layer.on('mouseover focus',()=>emphasis(p.id)).on('mouseout blur',()=>emphasis('')).on('click',ev=>{
  if(ev.originalEvent)L.DomEvent.stopPropagation(ev.originalEvent);
  openProject(p.id)
 });
}
function focusRoute(c){
 const o={color:'#277d70',opacity:.68,weight:4,interactive:false};
 let temp;
 return {mouseover(){if(selected||s.route)return;temp=L.polyline((railwayView()?c.rail:[...c.roads,...c.rail]).map(l=>l.map(ll)),o).addTo(under)},
  mouseout(){if(temp){under.removeLayer(temp);temp=null}},
  click(e){if(e.originalEvent)L.DomEvent.stopPropagation(e.originalEvent);selectLine(c.i)}};
}
let inkLayer;
const colours={Railway:'#1967b3',Highway:'#425365',Seaport:'#007a69','Border post':'#8142a0','Dry port':'#b63756',Bridge:'#b75423',Logistics:'#617821',Completed:'#207d68',Construction:'#bf740b',Financed:'#8054a5',Unconfirmed:'#818b88',Multilateral:'#477987',EU:'#4c64a6',China:'#bd5146',Europe:'#4663a5',Africa:'#258363',Japan:'#96568a',Americas:'#b26a12',Gulf:'#967345','Other Asia':'#587c28'};
const types=keys, stages=['Planned','Preparation','Financed','Construction','Completed'], stageName={Planned:'Planned',Preparation:'Preparation',Financed:'Financed',Construction:'Construction',Completed:'Completed'}, views={type:'Infrastructure type',rail:'Railway change',fund:'Financiers',build:'Contractors',stage:'Investment stage'}, grouping=['Institution or company','Individual country','Geopolitical grouping'];
const pal=['#2f7493','#a95473','#577f2d','#996229','#7556a2','#287969','#b6483e','#3260a1','#9d7421','#9c4e9a','#3e8390','#76821c','#a15139','#646eba','#91395f','#608958','#456875','#267c4b','#b86624','#615683','#ab4f5c','#379895','#82601e','#496237','#4d4a90','#7d3f33'];
const defaults={alert:'',edition:'',finance:'',contractor:'',unit:'works',delivery:'',kind:'',region:'World',country:'',scope:'',batch:'',borders:true,location:'',route:0,section:'',view:'type',group:0,party:'',type:'',stage:'',work:'',railTag:'',base:true,archive:false,track:'',labels:true,year:2026,one:false,within:''};
let s={...defaults},geo,all,world,map,under,marks,labels,shown=[],selected='',page='Map',timer=0,frame=0,fnames=[],datasetQ='',notifyTimer;
const mobile=()=>window.innerWidth<=760,rte=n=>projIndex.get(n),project=id=>indexById.get(id);
const corridors=()=>geo.corridors.filter(c=>scopeOK(c)&&filterCountries(c)&&(!s.route||s.route===c.i)&&(s.region==='World'||s.region===c.region));
// A later entry can document finance for work already under construction.
// For repeated reports of the same stage, keep its latest evidence.
function evidenceAt(p,year=s.year){
 let highest,latest,rank=-1;
 for(const e of p.events){
  if(e[0]>year)continue;
  if(!latest||e[0]>=latest[0])latest=e;
  const r=stages.indexOf(e[1]);
  if(!highest||r>rank||(r===rank&&e[0]>=highest[0])){highest=e;rank=r}
 }
 return {highest,latest}
}
const eventFor=p=>evidenceAt(p).latest,stageAt=(p,year)=>evidenceAt(p,year).highest?.[1],stage=p=>stageAt(p,s.year);
function stageSummary(p){
 const {highest,latest}=evidenceAt(p);if(!highest)return 'No entry';
 if(highest[1]==='Completed')return completionLabel(p,s.year);
 const summary=label(highest[1])+' · '+(highest[4]==='review'?'undated':highest[4]==='observation'?'reported '+highest[0]:highest[4]==='list'?'listed '+highest[0]:highest[0]);
 return highest===latest?summary:summary+'<br>Latest entry · '+esc(eventTitle(latest))+' '+latest[0]
}
// Railway projects remain single investments, including those with two ends
// or multiple historical line fragments. Never connect missing stretches.
const railwayView=()=>s.view==='rail', workTypes=['New','Upgrade','Mixed','Unclassified'];
const workNames={New:'New works',Upgrade:'Upgrades',Mixed:'Mixed',Unclassified:'Unresolved'};
Object.assign(colours,{New:'#1668b1',Upgrade:'#107969',Mixed:'#9152a1',Unclassified:'#7c7970'});
const railwayFilter=p=>!railwayView()||!!p.rail&&(!s.railTag||p.rail.tags.includes(s.railTag));
const legendField=()=>role()?'party':railwayView()?'work':s.view;
const railTags=()=>uniq(all.flatMap(p=>p.rail?.tags||[])).sort();
const endsOf=p=>p.rail?.ends||[],boundsOf=p=>endsOf(p).length?[...p.xy,...endsOf(p).map(e=>e[1])]:p.xy;
function fragments(p){
 if(!p.cuts)return [p.xy];
 let from=0;return p.cuts.map(n=>p.xy.slice(from,from+=n))
}
const wider=p=>p.xy.length>1&&p.xy.length<10||/schematic/i.test(p.basis);
const thisYear=p=>p.events.some(e=>eventOK(e)&&e[0]===s.year);
const railChange=k=>k;
function annualRail(){
 const rows=shown.flatMap(p=>p.events.filter(e=>eventOK(e)&&e[0]===s.year).map(e=>[p,e]));
 const counts=stages.map(k=>[k,rows.filter(([,e])=>e[1]===k).length]);
 return `<section class="annualrail">
 <div class="row"><strong>${s.year} entries</strong><button class="link" data-act="annual" ${rows.length?'':'disabled'}>${rows.length?'View '+rows.length:'None recorded'}</button></div>
 <div class="annualnums">${counts.map(([k,n])=>`<span><b>${n}</b>${railChange(k)}</span>`).join('')}</div></section>`
}
function railEvents(root){
 const rows=shown.filter(thisYear);
 panelKey='year';
 root.innerHTML=`<div class="panel-heading"><button data-act="allRail" class="link">Back to filters</button>${mobileClose}</div>
 <div class="scroll"><h2>${s.year} entries</h2><p class="hint">${countOf(rows.length,'investment')} · ${esc(s.route?rte(s.route).name:s.region)}</p>
 ${stages.slice().reverse().map(k=>{
  const matching=rows.flatMap(p=>p.events.filter(e=>eventOK(e)&&e[0]===s.year&&e[1]===k).map(e=>[p,e]));
  return matching.length?`<div class="section"><h3>${railChange(k)}</h3>${matching.map(([p,e])=>`<button class="projectRow" data-id="${p.id}">${esc(p.name)}<small>${esc(p.country)} · ${esc(e[2])}</small></button>`).join('')}</div>`:''
 }).join('')}</div>`
}
function railDetail(p){return '<div class="section"><h3>'+esc(p.loc||p.country)+'</h3><div class="hint"><strong>'+esc(locationLabel(p))+'</strong> · '+esc(p.basis)+(p.xy.length?'':' · No map position')+'</div><p>'+esc(p.note)+'</p>'+(parent(p).review?'<p>'+esc(parent(p).review)+'</p>':'')+'</div>'}
function endpoints(p,taken){
 if(!endsOf(p).length)return;
 const colourAt=colour(vals(p)[0]);
 for(const [name,xy] of p.rail.ends){
  const pt=map.latLngToContainerPoint(ll(xy)),marker=map.latLngToContainerPoint(ll(p.xy[0]));
  const beside=pt.distanceTo(marker)<23||shown.some(q=>map.latLngToContainerPoint(ll(centreOf(q))).distanceTo(pt)<18);
  const r=beside?18:6,style={renderer:inkLayer,radius:r,fill:false,interactive:false};
  L.circleMarker(ll(xy),{...style,color:'white',weight:5}).addTo(marks);
  L.circleMarker(ll(xy),{...style,color:colourAt,weight:2.5}).addTo(marks);
  taken.push({pt,diam:2*r+5});
  if(s.labels&&map.getZoom()>5){
   L.marker(ll(xy),{interactive:false,keyboard:false,zIndexOffset:-900,icon:L.divIcon({className:'endplace',iconSize:[110,18],iconAnchor:[55,r+22],html:esc(name)})}).addTo(labels);
   taken.push({pt:pt.subtract(L.point(0,r+13)),diam:54});
  }
 }
}
function railHelp(){
 return '<div class="railhelp"><span><i></i>Route</span><span><i class="dashed"></i>Wider or indicative</span></div>'+
 '<p class="hint">Lines are approximate. Markers count investments. Select one to check its location and evidence.</p>'
}


const reviewModes=['designation','precision','sector','tier','support','supportScope'];
const reviewView=()=>reviewModes.includes(s.view);
const role=()=>s.view==='fund'||s.view==='build'||reviewView();
Object.assign(views,{designation:'Project list',precision:'Geometry',tier:'Location quality',support:'Financing evidence',supportScope:'Financing scope',sector:'EU partnership area'});
function vals(p,v=s.view,group=s.group){return v==='rail'?[p.work]:reviewModes.includes(v)?[p[v]||(v==='supportScope'?'Unconfirmed':'Outside review')]:v==='type'?[p.type]:v==='stage'?[stage(p)]:p[v].length?uniq(p[v].map(f=>f[group])):['Unconfirmed']}
function colour(k){const idx=fnames.indexOf(k);return colours[k]||(idx<pal.length?pal[Math.max(0,idx)]:'hsl('+Math.round(idx*137.51%360)+', '+(38+idx%5*6)+'%, '+(32+idx%3*7)+'%)')}
function dots(p){const a=vals(p).map(colour);return a.length===1?a[0]:'conic-gradient('+a.map((c,i)=>c+' '+i*100/a.length+'% '+(i+1)*100/a.length+'%').join(',')+')'}
const label=k=>({Works:'Individual work',Programme:'Shared programme'}[k])||stageName[k]||(railwayView()&&workNames[k])||k,tag=k=>'<i class="dot" style="--c:'+colour(k)+'"></i>',symbol=k=>'<i class="swatch" aria-hidden="true" style="--inkpoint:'+colour(k)+'">'+pictogram(k)+'</i>';
const amount=a=>typeof a==='string'?a:a[0]+' '+a[1].toLocaleString('en-GB',{minimumFractionDigits:Number.isInteger(a[1])?0:2,maximumFractionDigits:2});
const link=a=>'<a href="'+esc(a[1])+'" target="_blank" rel="noopener noreferrer">'+esc(a[0])+'</a>';
const locationTypes=[['','All location types'],['Site reference','Site reference'],['Locality or area','Locality or area'],['Route','All routes'],['Schematic','Schematic routes'],['Existing','Existing road or rail'],['Design','Design alignment'],['Indicative','Indicative or wider routes'],['Unplaced','Unplaced works']];
const isSchematic=p=>p.tier==='Route'&&/schematic/i.test(p.basis);
const routeClass=p=>p.tier!=='Route'?'':isSchematic(p)?'Schematic':/^Existing/.test(p.basis)?'Existing':p.basis==='Design alignment'?'Design':'Indicative';
const locationLabel=p=>p.tier!=='Route'?p.tier:isSchematic(p)?'Schematic route':p.basis;
const locateOK=p=>!s.location||p.tier===s.location||p.precision===s.location||(routeClass(p)===s.location);
function geoHint(list){
 const totals={};for(const p of list){const k=locationLabel(p);totals[k]=(totals[k]||0)+1}
 return '<div class="geoHint">'+Object.entries(totals).map(([k,n])=>esc(k)+' '+fmt(n)).join(' · ')+'</div>'
}
let focusIDs=new Set(),lastIDs='';
function inScope(p){if(!s.within)return true;if(lastIDs!==s.within){lastIDs=s.within;focusIDs=new Set(s.within.split(','))}return focusIDs.has(p.id)}
const match=(p,ignore='')=>{
 if(!facilityOK(p)||!locateOK(p)||!railwayFilter(p)||!inScope(p)||(s.section&&!p.secs.includes(s.section)))return false;
 if(!deliveryOK(p)||!p.events.some(e=>eventOK(e)&&(s.one?e[0]===s.year:e[0]<=s.year)))return false;
 return (!s.route||p.c.includes(s.route))&&(s.region==='World'||p.c.some(n=>rte(n).region===s.region))&&(!s.type||ignore==='type'||typeHit(p.type))&&(!s.stage||ignore==='stage'||stage(p)===s.stage)&&(!s.work||ignore==='work'||s.work===p.work)&&(!role()||!s.party||ignore==='party'||vals(p).includes(s.party))
};
// Count each parent once in a category, even if several works share it.
const projectsMode=()=>s.unit==='projects';
const unitCount=rows=>projectsMode()?uniqueParents(rows):rows.length;
const unitName=()=>projectsMode()?'project':'work';
function mapRank(rows,v){
 if(!projectsMode())return rank(rows,v);
 const groups=new Map();
 for(const p of rows)for(const k of vals(p,v)){
  if(!groups.has(k))groups.set(k,new Set());
  groups.get(k).add(p.c[0])
 }
 return [...groups].map(([k,a])=>[k,a.size]).sort((a,b)=>a[0]==='Unconfirmed'?1:b[0]==='Unconfirmed'?-1:b[1]-a[1]||a[0].localeCompare(b[0]))
}
function unitSwitch(){
 return '<div class="total units" role="group" aria-label="Count on map">'+
 [['works',shown.length,'work'],['projects',uniqueParents(shown),'project']].map(([id,n,label])=>
 '<button data-unit="'+id+'" aria-pressed="'+(s.unit===id)+'" title="Count '+id+' in each group and category"><b>'+fmt(n)+'</b> '+label+(n===1?'':'s')+'</button>').join('')+'</div>'
}
function rank(list,v,group=s.group){let a=new Map();for(let p of list)for(let k of vals(p,v,group))a.set(k,(a.get(k)||0)+1);return [...a].sort((a,b)=>a[0]==='Unconfirmed'?1:b[0]==='Unconfirmed'?-1:b[1]-a[1]||a[0].localeCompare(b[0]))}
function notify(text){$('toast').hidden=false;$('toast').textContent=text;clearTimeout(notifyTimer);notifyTimer=setTimeout(()=>$('toast').hidden=true,2500)}
const rng=()=>s.one||s.year===2021?s.year:'2021–'+s.year;
function mapParams(position=true){
 const params=new URLSearchParams();for(const k in defaults)if(s[k]!==defaults[k])params.set(k,k==='within'?encodeSelection(s[k]):s[k]);
 if(selected)params.set('id',selected);
 if(!position||!map)return params;
 const c=map.getCenter();params.set('map',[c.lat.toFixed(5),c.lng.toFixed(5),map.getZoom().toFixed(2)].join(','));
 return params
}
function save(){
 const params=page==='Profile'?profileParams():page==='Dataset'?recordParams():mapParams();
 const href=location.href.split('#')[0]+'#'+params;
 try{history.replaceState(null,'','#'+params)}catch{}
 navigator.clipboard?.writeText(href).then(()=>notify('View link copied')).catch(()=>prompt('Copy this view link',href))??prompt('Copy this view link',href)
}
function restore(){
 const params=new URLSearchParams(location.hash.slice(1));
 if(readProfile(params))return;
 for(const k in defaults)if(params.has(k)){const v=params.get(k);s[k]=typeof defaults[k]==='boolean'?v==='true':typeof defaults[k]==='number'?Number(v):v}
 if(!Number.isInteger(s.year)||s.year<2021||s.year>2026||!Object.hasOwn(views,s.view)||![0,1,2].includes(s.group)||!(s.route===0||Number.isInteger(s.route)&&rte(s.route))||!corridors().length)s={...defaults};
 if(!sectionFor(rte(s.route),s.section))s.section='';if(s.route&&!scopeOK(rte(s.route)))s.scope=scopeFor(rte(s.route));
 s.track='';
 if(railwayView())s.type='';
 if(!railwayView()||!railTags().includes(s.railTag))s.railTag='';
 if(s.work&&!workTypes.includes(s.work))s.work='';
 if(s.within){const ids=new Set(decodeSelection(s.within).split(','));s.within=all.filter(p=>ids.has(p.id)).map(p=>p.id).join(',')}
 for(const k in evidenceFilters)if(!evidenceFilters[k].some(v=>v[0]===s[k]))s[k]='';
 if(!deliveries.some(v=>v[0]===s.delivery))s.delivery='';
 if(!eventKinds.some(a=>a[0]===s.kind))s.kind='';
 if(![...locationTypes.map(a=>a[0]),'Unmapped','Place'].includes(s.location))s.location='';
 if(!['works','projects'].includes(s.unit))s.unit='works';
 s.type=uniq(selectedTypes()).join('|');
 if(!s.archive&&params.has('id'))selected=all.find(p=>p.id===params.get('id')||p.legacy===params.get('id'))?.id||'';
 const loc=params.get('map')?.split(',').map(Number);if(loc?.length===3&&loc.every(Number.isFinite)&&Math.abs(loc[0])<80&&Math.abs(loc[1])<225&&loc[2]>=0&&loc[2]<=12)return loc
}
// Only the Pacific view wraps eastern island groups across the date line.
// The underlying location records stay in WGS84 for exports and profiles.
const ll=p=>[p[1],s.region==='Asia & Pacific'&&p[0]<-145?p[0]+360:p[0]];
let islands;
function pacificLayer(){
 if(!map)return;
 if(s.region!=='Asia & Pacific'){if(islands)map.removeLayer(islands);return}
 if(!islands){
  const polygons=[];
  for(const f of world.countries.features){
   const g=f.geometry;
   for(const a of g.type==='MultiPolygon'?g.coordinates:g.type==='Polygon'?[g.coordinates]:[]){
    if(a[0].every(pt=>pt[0]<-145))polygons.push(a.map(r=>r.map(([x,y])=>[x+360,y])));
   }
  }
  islands=L.geoJSON({type:'MultiPolygon',coordinates:polygons},{interactive:false,style:{color:'#bccdc5',weight:.88,fillColor:'#f8f9f6',fillOpacity:1}});
 }
 if(!map.hasLayer(islands))islands.addTo(map);
}
function fit(coords,maxZoom=8){
 if(!coords.length){notify("No verified position for this selection");return}
 const right=mobile()?20:$('panel').offsetWidth+41;
 const anim=motion()&&!boot&&map.getSize().x>0;
 const opt={reset:boot,animate:anim,duration:.52,paddingTopLeft:[mobile()?26:43,Math.max(mobile()?84:46,s.route||s.country?$('status').offsetHeight+28:0)],paddingBottomRight:[right,mobile()?(Math.max($('pocket').offsetHeight,$('groupStrip').offsetHeight)+126):129],maxZoom};
 // Leave space for the reset control on close-up fits.
 if(maxZoom>5){
  const clearance=mobile()?216:176;
  const room=Math.max(0,map.getSize().y-opt.paddingTopLeft[1]-84);
  opt.paddingBottomRight[1]=Math.min(room,Math.max(clearance,opt.paddingBottomRight[1]));
 }
 if(anim){map.stop();map.flyToBounds(coords.map(ll),opt)}else map.fitBounds(coords.map(ll),opt)
}
function fitInitial(pos){
 if(pos)map.setView(pos.slice(0,2),pos[2]);
 else if(s.archive)fitArea();
 else if(selected)fit(boundsOf(project(selected)));
 else if(s.one&&s.route&&shown.length)fitResults();
 else fitArea()
}
function fitResults(){if(s.archive)return fitArea();if(mapOnly().length)fit(shown.flatMap(boundsOf),s.route||shown.some(p=>p.tier==="Site reference")?12:9);else fitArea()}
function initMap(){
 map=L.map('map',{minZoom:0,maxZoom:12,zoomSnap:.05,zoomDelta:.75,preferCanvas:true,attributionControl:false,zoomAnimation:motion(),fadeAnimation:motion(),markerZoomAnimation:motion(),scrollWheelZoom:true});
 map.setView([16,8],1);map.createPane('investments');map.getPane('investments').style.zIndex=410; inkLayer=L.svg({pane:'investments',padding:.6}).addTo(map);
 makeCountries();
 L.geoJSON(world.disputed,{interactive:false,style:{color:'#9aa59d',weight:.9,dashArray:'4 4',fill:false}}).addTo(map);
 under=L.layerGroup().addTo(map);marks=L.layerGroup().addTo(map);spokeLayer=L.layerGroup().addTo(map);labels=L.layerGroup().addTo(map);
 map.on('moveend',()=>{cancelAnimationFrame(frame);frame=requestAnimationFrame(()=>draw())});
 map.on('click',()=>{if(selected||spot.length)back();else closeSheet()});
}
function archiveLink(){
 const params=mapParams(false);
 try{history.replaceState(null,'','#'+params)}catch{}
}
function viewRail(mode){
 map?.closePopup();stop();selected='';spot=[];s.track='';panelKey='';closeSheet();
 if(mode==='profile'){
  s={...defaults,unit:s.unit,scope:scopeFor(rte(profileId)),route:profileId,section:profileSection,region:rte(profileId).region,archive:true};
  const ready=!!map;show('Map');if(ready)fitArea()
 }else{
  if(mode==='investments'){
   const {region,route,section,labels,country,scope}=s;
   s={...defaults,region,route,section,labels,country,scope,view:'rail'}
  }else s.archive=mode==='archive';
  update(true)
 }
 archiveLink()
}
function chooseTrack(){}
function draw(){
 if(page!=='Map'||!all||boot)return;
 const z=map.getZoom(),wide=z>5.3,near=z>7,active=s.route>0;
 networkDraw(z);
 const last=lastSeen, changedSelection=selected!==lastSelection;
 lastSelection=selected;
 lastSeen=new Map(shown.map(p=>[p.id,railwayView()?s.year:stage(p)]));
 const small=mobile(),size=small?(wide?23:20):(near?27:wide?25:22);
 const toDraw=s.archive?[]:shown.slice().sort((a,b)=>Number(a.id===selected)-Number(b.id===selected));
 marks.clearLayers();labels.clearLayers();activeLines.clear();hoverId='';
 const previous=activeMarkers;activeMarkers=new Map();
 const taken=[],bounds=map.getSize();
 const visible=(p,pad=50)=>p.x>-pad&&p.y>-pad&&p.x<bounds.x+pad&&p.y<bounds.y+pad;
 for(const p of toDraw)if(p.xy.length>1){
  const pts=fragments(p).map(part=>part.map(ll)),col=vals(p).map(colour),chosen=p.id===selected,w=(wide?4.4:3.2)+(chosen?1.9:0);
  const subdued=selected?!chosen:spot.length&&!spot.includes(p.id);
  const line=(opt)=>L.polyline(pts,{renderer:inkLayer,smoothFactor:.25,interactive:false,bubblingMouseEvents:false,...opt}).addTo(marks);
  line({color:'#fff',weight:w+2.7,opacity:subdued?.45:.92});
  if(chosen)line({color:col[0],weight:w+9,opacity:.15});
  const traceDash=({Schematic:'4 6',Design:'13 4 2 4',Indicative:'10 4'})[routeClass(p)]||null;if(p.euOnly)line({color:'#d4872d',weight:w+5,opacity:.84});
  const freshRail=railwayView()&&thisYear(p)&&!subdued&&last.get(p.id)!==s.year;
  if(freshRail&&motion()){
   const halo=line({color:col[0],weight:w+8,opacity:0,dashArray:traceDash});
   halo.getElement().animate([{opacity:.46},{opacity:0}],{duration:1250,easing:'ease-out'})
  }
  let strokes=col.map((c,i)=>{
   const l=line({color:c,weight:w,opacity:subdued?.32:railwayView()&&!chosen&&!thisYear(p)?.69:1,dashArray:i?'8 '+((col.length-1)*8):traceDash,dashOffset:String(i*8),lineCap:'round',className:'trace'});
   const el=l.getElement();el.style.setProperty('--sw',w+'px');
   if(!p.rail&&motion()&&(!last.has(p.id)||changedSelection&&chosen)&&!i&&col.length===1){
    const len=el.getTotalLength();if(len>10)el.animate([{strokeDasharray:len+' '+len,strokeDashoffset:len},{strokeDasharray:len+' '+len,strokeDashoffset:0}],{duration:420,easing:'cubic-bezier(.15,.55,.3,1)'})
   }
   return el;
  });
  // Centre markings only on linework retained from the original atlas.
  if(s.view==='type'&&col.length===1&&wide&&!traceDash&&['Highway','Railway'].includes(p.type)){
   const road=p.type==='Highway';
   line({color:'#fff',weight:road?1.15:1.75,opacity:subdued?.35:.95,lineCap:'butt',dashArray:road?'5 5':'4 2.4'});
  }
  activeLines.set(p.id,strokes);
  const hit=line({color:'transparent',weight:14,interactive:true});interact(hit,p,{sticky:true})
 }
 if(!s.archive&&selected)endpoints(project(selected),taken);
 if(!s.archive)drawPins(visible,taken,size,near,wide,last,changedSelection,previous);
 for(const el of previous.values())map.removeLayer(el.holder);
 firstOpen=false;
 if(s.labels)drawLabels(taken,size,z);
}
function tip(p){return '<div class="tiphead">'+symbol(p.type)+esc(p.type)+(p.work==='Unclassified'?'':' · '+esc(p.work))+'</div><b>'+esc(p.name)+'</b><div class="tipcountry">'+esc(p.country)+(p.rail?' · '+esc(p.rail.form):'')+'</div><div class="tipstage">'+tag(stage(p))+'<span>'+stageSummary(p)+'</span></div>'+'<div class="geoHint">'+esc(locationLabel(p))+(p.basis&&p.basis!==locationLabel(p)?' · '+esc(p.basis):'')+'</div>'+sharedHint(p)+(role()?'<div class="tipcountry">'+esc(vals(p).join(' · '))+'</div>':'')}
let labelMeasure;
const keyCities=['Nairobi','Lobito','Mombasa','Dar es Salaam','Lagos','Cairo','Kampala','Luanda','Dakar','Douala','Lusaka','Abidjan','Dhaka','Bogotá','Karachi','Lima','Manila'];
const displayName=n=>s.route===120010?n.replace(/, Bogotá$/,''):({Tanger:'Tangier',Bobo:'Bobo-Dioulasso',Boulai:'Garoua-Boulaï',Gabes:'Gabès'})[n]||n;
const coast=new Set(['Dakar','Conakry','Walvis Bay','Abidjan','Pointe-Noire','Lobito','Douala','Casablanca','Tanger']);
function drawLabels(taken,size,z){
 const {right,bottom}=mapFrame(),phone=mobile();
 const boxes=taken.map(({pt:p,diam:d})=>[p.x-d/2-2,p.y-d/2-2,p.x+d/2+2,p.y+d/2+2]);
 boxes.push([0,0,$('status').offsetWidth+65,Math.max(80,$('status').offsetHeight+20)]);
 const corner=resetCorner();
 boxes.push([corner.left-6,corner.top-6,right,bottom]);
 if(phone)boxes.push([right-87,0,right,58]);
 const high=z>=5.1||!!s.route,priority=keyCities,anchors=[];
 const nations=labelRows.filter(x=>z>=(phone?x.min+.4:x.min)&&z<5.55);
 const candidates=z<3.45?nations:[];
 const localLabels=[];
 for(const entry of taken){
  if(!entry.p||entry.from||entry.more||entry.p.xy.length!==1)continue;
  const full=pointName(entry.p);
  if(!full)continue;
  const name=z<8.8?full.split(/,| · /)[0].trim():full;
  const target=entry.p.id===selected;
  if(!target&&(z<6.45&&!s.route||name.length>(z<7.5?17:z<9?24:35)))continue;
  if(!target&&z<7.5&&/school|schoolhouse|hospital|clinic|station|facility|primary|library|centre|park |hotel|district|substation|airport|church|square|secondary|municip|village|university|farm|area|cable|road|junction/i.test(name))continue;
  if(name.length<44)localLabels.push({name,xy:centreOf(entry.p),local:true,target})
 }
 if(z>=3.45){
  const area=map.getBounds();
  const towns=[];
  for(const [name,x,y,min]of geo.towns){
   if(min>z)break;
   if(x<area.getWest()||x>area.getEast()||y<area.getSouth()||y>area.getNorth())continue;
   towns.push({name,xy:[x,y],anchor:true})
  }
  towns.sort((a,b)=>Number(priority.includes(b.name))-Number(priority.includes(a.name)));
  const cap=phone?5:z<5?9:z<7?15:10;
  candidates.push(...localLabels.filter(v=>v.target),...towns.slice(0,cap),...nations,...localLabels.filter(v=>!v.target),...towns.slice(cap))
 }

 const placed=new Set(selected&&z>5?endsOf(project(selected)).map(e=>e[0]):[]),h=phone?15:17,fs=phone?11:12;
 labelMeasure??=document.createElement('canvas').getContext('2d');
 labelMeasure.font='550 '+fs+'px Atlas, Arial, sans-serif';
 for(const {name,xy,local,country,anchor} of candidates){
  const pt=map.latLngToContainerPoint(ll(xy)),text=displayName(name);
  if(placed.has(text)||pt.x<0||pt.y<0||pt.x>right||pt.y>bottom)continue;
  if(placed.size>=(phone?(high?20:12):(high?44:27)))break;
  const w=Math.ceil(labelMeasure.measureText(text).width)+4;
  const at=taken.find(q=>q.pt.distanceTo(pt)<q.diam/2+4);
  if(at?.fan||local&&placed.has(name.replace(/ area$/i,'')))continue;
  if(anchor&&anchors.some(q=>q.distanceTo(pt)<(phone?72:z<5?108:z<7?94:82)))continue;
  const gap=at?Math.ceil(at.diam/2)+6:6;
  const xRight=[gap,-h/2],xLeft=[-gap-w,-h/2];
  const options=[...(coast.has(name)?[xLeft,xRight]:[xRight,xLeft]),[-w/2,-h-gap],[-w/2,gap]];
  const r=Math.ceil(gap*.78);
  options.push([r,r],[-w-r,-h-r],[r,-h-r],[-w-r,r]);
  if(!at&&priority.includes(name))options.push([gap+8,-h/2],[-gap-8-w,-h/2]);
  for(let [x,y] of options){
   const a=pt.x+x,b=pt.y+y,c=a+w,d=b+h;
   if(a<5||c>right||b<4||d>bottom||boxes.some(([l,t,r,f])=>l<c+3&&r>a-3&&t<d+2&&f>b-2))continue;
   placed.add(text);if(anchor)anchors.push(pt);boxes.push([a,b,c,d]);
   L.marker(ll(xy),{interactive:false,keyboard:false,zIndexOffset:-1500,icon:L.divIcon({className:'loc'+(country?' countrylabel':local?' locality':anchor?' cityRef':''),iconSize:[w,h],iconAnchor:[-x,-y],html:esc(text)})}).addTo(labels);
   if(!at&&!local&&!country)L.circleMarker(ll(xy),{radius:2,weight:1,color:'#557165',fillColor:'#fff',fillOpacity:1,interactive:false}).addTo(labels);
   break
  }
 }
}


const select=(key,choices,value=s[key],title=key)=>'<select aria-label="'+esc(title)+'" data-field="'+key+'">'+choices.map(([v,name])=>'<option value="'+esc(v)+'" '+(String(value)===String(v)?'selected':'')+'>'+esc(name)+'</option>').join('')+'</select>';
const field=(name,k,choices,cl='')=>'<label class="field '+cl+'"><span>'+name+'</span>'+select(k,choices,s[k],name)+'</label>';
const groupChoices=[1,2,0].map(i=>[i,grouping[i]]);
const mobileClose='<button class="link mobile" data-act="done">Done</button>';
function panel(){
 groupStrip();
 const root=$('panel'),sc=root.querySelector('.scroll')?.scrollTop||0;
 if(selected)return details(project(selected));if(spot.length)return spotList();
 let c=rte(s.route),regs=optionsForRegions(),cs=geo.corridors.filter(c=>filterRegion(c)&&filterCountries(c)&&scopeOK(c));
 const ctry=uniq(geo.corridors.filter(c=>filterRegion(c)&&scopeOK(c)).flatMap(c=>c.countryList)).sort();
 const nPlaced=unitCount(mapOnly());
 if(s.archive)return railPanel(root,cs,regs,sc);
 let k=legendField(),choices=mapRank(all.filter(p=>match(p,k)),s.view);
 if(!role())choices=(railwayView()?workTypes:s.view==='type'?types:stages).map(a=>[a,choices.find(([t])=>t===a)?.[1]||0]).filter(([a,n])=>n||(k==='type'?typeHit(a)&&!!s.type:s[k]===a)||s.view!=='type');
 if(k!=='type'&&s[k]&&!choices.some(([key])=>key===s[k]))choices.unshift([s[k],0]);
 const graphic=s.view==='type'&&shown.length?'<div class="shares" aria-hidden="true">'+types.map(k=>'<i style="flex:'+unitCount(shown.filter(p=>p.type===k))+';background:'+colour(k)+'"></i>').join('')+'</div>':'';
 let keyHTML=choices.map(([a,n])=>'<button class="key" aria-pressed="'+((k==='type'?typeHit(a)&&!!s.type:s[k]===a))+'" data-key="'+esc(a)+'" '+(n||(k==='type'?typeHit(a)&&!!s.type:s[k]===a)?'':'disabled')+'>'+(s.view==='type'?symbol(a):tag(a))+'<span>'+esc(s.view==='type'?({Grid:'Energy grid',Highway:'Roads',Seaport:'Seaports',Airport:'Airports',Railway:'Railways',Bridge:'Bridges'}[a]||a):label(a))+'</span><small>'+fmt(n)+'</small></button>').join('');
 panelControls(root,c,regs,cs,ctry,sc,nPlaced,choices,keyHTML,graphic);
}

// Keep the full source wording and operator codes available in the record.
function recordText(p){
 const c=parent(p),wifi=c.i===160,solar=String(p.operatorId||'').startsWith('SESCO-');
 const text=(p.note||'').trim();
 const feeder=c.i===243&&text.match(/^.+? · (.+? district)\. The impact assessment identifies an? ([.\d]+) km road link\./);
 const motorway=text.match(/^WBIF (?:investment|section) .+?\. The (published package|reported design) length is ([.\d]+) km\./);
 let title=p.name,subtitle='',copy='',projectName=c.name;
 if(wifi){
  const [town,place]=p.name.split(' · ');
  title='Free public Wi-Fi in '+town;
  subtitle=place;projectName='WiFi4WB';
  copy=p.basis==='Municipality reference'?'The map shows the municipality. The exact hotspot location is unconfirmed.':
   p.basis==='Address reference'?'The marker shows the listed address. The transmitter’s position is unconfirmed.':
   p.tier==='Site reference'?'The marker shows the public space or building. The exact hotspot location is unconfirmed.':
   'The marker shows the local area. The exact hotspot location is unconfirmed.'
 }else if(solar){
  const [site,rating]=p.name.split(' · ');
  title='Solar power at '+site;
  subtitle=rating?.includes('kWp')?rating:'';
  copy=!p.xy.length?'The installation is listed by SESCO. Its location is unconfirmed.':
   p.tier==='Site reference'?'The marker identifies the facility. The exact panel position is unconfirmed.':
   'The marker shows the surrounding area. The exact installation site is unconfirmed.'
 }else if(feeder){
  title=p.name.replace(/ · P[123]_\w+$/,'');
  subtitle=feeder[2]+' km road upgrade · '+feeder[1];
  if(p.tier==='Locality or area')copy='The marker shows a settlement along the road.'
 }else if(motorway){
  subtitle=motorway[2]+' km · '+(motorway[1]==='reported design'?'design length':'published section length');
  if(p.tier==='Locality or area'){
   const place=text.match(/The reference is ([^.]+)\./);
   copy=place?'The marker shows '+place[1]+'. The route is not plotted.':'The marker shows a nearby settlement. The route is not plotted.'
  }
 }else{
  // End the preview at a complete sentence. Keep longer notes intact below.
  const first=text.match(/^.{28,155}?[.!?](?=\s+[A-ZÀ-Ž“0-9]|$)/u);
  copy=text.length<=155?text:first?.[0]||'';
  if(!copy&&p.xy.length)copy=p.loc!==title?p.loc:''
 }
 if(!p.xy.length&&!solar)copy='No verified map location.'+(!feeder&&p.loc&&p.loc!==p.country&&p.loc!==p.name?' '+p.loc:'');
 return {title,subtitle,copy,projectName,showNote:!!text&&text!==copy}
}
function recordIntro(p,desc=recordText(p)){
 const c=parent(p),{title,subtitle,copy,projectName}=desc;
 const basis=isSchematic(p)?'Schematic route':['Design alignment','Indicative route'].includes(p.basis)?p.basis:'';
 return `<div class="recordIntro">
  <div class="recordType">${symbol(p.type)}<span>${esc(p.type)} · ${esc(p.country)}</span></div>
  <h2 class="sideTitle" tabindex="-1">${esc(title)}</h2>
  ${subtitle?`<div class="recordPlace">${esc(subtitle)}</div>`:''}
  <div class="recordStatus">${tag(stage(p))}<span>${stageSummary(p)}${s.year<2026?' · through '+s.year:''}</span></div>
  ${noteEU(p)}
  ${basis?'<div class="routeCaption">'+basis+'</div>':''}
  ${copy?`<p class="recordSummary">${esc(copy)}</p>`:''}
  ${caution(p)?'<div class="issueFlag">'+esc(caution(p))+'</div>':''}
  <button class="recordProfile" data-profile="${c.i}" title="Project profile" aria-label="Project profile · ${esc(c.name)}"><span>${projectName===title?'Project profile':esc(projectName)}</span>${svg('M6 18 18 6M6 6h12v12')}</button>
 </div>`
}
function details(p){
 const fresh=panelKey!==p.id;panelKey=p.id;
 const c=parent(p),panel=$('panel'),desc=recordText(p);
 const state=fresh?null:{scroll:panel.querySelector('.detail')?.scrollTop||0,open:new Set([...panel.querySelectorAll('.recordRow[open]')].map(r=>r.dataset.fold))};
 function fold(k,title,body,extra=''){
  return `<details class="recordRow" data-fold="${k}" ${state?.open.has(k)?'open':''}><summary>${title}${extra?'<small>'+esc(extra)+'</small>':''}</summary><div class="recordBody">${body}</div></details>`
 }
 function people(k){
  return p[k].map(a=>`<div class="pair"><button class="link" data-person="${esc(a[0])}" data-role="${k}">${esc(a[0])}</button><small>${esc(uniq(a.slice(1).filter(t=>t!==a[0])).join(' · '))}</small></div>`).join('')||'<p class="hint">Unconfirmed</p>'
 }
 const location=`<h3>${esc(p.loc||p.country)}</h3>
  <p class="recordMeta">${esc(uniq([locationLabel(p),p.basis].filter(Boolean)).join(' · '))}</p>
  ${desc.showNote?'<p>'+esc(p.note)+'</p>':''}
  ${relatedSites(p)}
  <h3>Project</h3><p>${esc(c.name)}</p>
  <p class="recordMeta">${esc([c.designation,p.sector,p.work==='Unclassified'?'':workNames[p.work]].filter(Boolean).join(' · '))}</p>
  ${p.group&&c.i!==160?'<p class="recordMeta">'+esc(p.group)+'</p>':''}
  <button class="link" data-route="${c.i}">View project on map</button>
  ${c.review?'<p>'+esc(c.review)+'</p>':''}${relation(c)}`;
 const history=`<button class="link" data-workhistory="${p.id}">Compare progress, procurement and finance</button>
  ${p.eventScope==='Programme'?'<p class="hint">Programme dates may differ from dates for this work.</p>':''}
  ${[...p.prior,...p.events].map(eventBody).join('')}`;
 const finance=`${financeScope(p,true)}
  <h3>${p.fundScope==='Programme'?'Programme financiers':'Financiers'}</h3>${people('fund')}
  <h3>${p.buildScope==='Programme'?'Programme contractors':'Contractors'}</h3>${people('build')}
  ${p.money.length?'<h3>Reported amounts</h3>'+p.money.map(a=>'<div class="pair"><b>'+esc(amount(a))+'</b></div>').join('')+(p.money.length>1?'<p class="hint">Amounts may overlap.</p>':''):!c.money.length&&p.supportScope!=='Programme'?'<p class="hint">No verified amount recorded.</p>':''}
  ${fundNote(c)}`;
 const sources=`<p class="recordMeta">${esc(p.id)} · ${esc(p.name)}</p>
  <div class="sources">${p.sources.map((v,i)=>link([(i+1)+' · '+v[0],v[1]])).join('')}</div>
  ${p.xy.length?'<p class="recordMeta">Locations and alignments are approximate.</p>':''}
  ${p.checks.map(([v,n])=>'<div class="checkNote"><h3>'+esc(v)+'</h3><p>'+esc(n)+'</p></div>').join('')}`;
 const back=spot.length?'Back to group':'Map controls';
 panel.innerHTML=`<div class="panel-heading recordHead">
  <button data-act="${spot.length?'list':'controls'}" class="link">${svg('M15 5 8 12l7 7')}${back}</button>
  <button aria-label="Close record" class="icon-button" data-act="back">×</button></div>
  <div class="scroll detail workRecord">
  ${returnRecord?.id===p.id?'<button class="link" id="backResults" data-backresults="1">← Back to results</button>':''}
  ${recordIntro(p,desc)}
  ${fold('place','Location &amp; project',location)}
  ${fold('timeline','History',history)}
  ${fold('money','Funding &amp; contractors',finance)}
  ${fold('sources','Sources',sources,p.sources.length)}
  </div>
  <div class="foot recordFoot"><button data-act="zoom" class="primary" ${!p.xy.length?'disabled':''}>${p.xy.length?'Locate on map':'Location unresolved'}</button><button data-act="save">Copy view link</button></div>`;
 const el=panel.querySelector('.workRecord');
 el.scrollTop=state?.scroll||0;
 el.style.setProperty('--accent',colour(p.type));
 for(const row of el.querySelectorAll('.recordRow')){
  row.addEventListener('toggle',()=>{
   if(!row.open||state?.open.delete(row.dataset.fold))return;
   const box=el.getBoundingClientRect(),r=row.getBoundingClientRect();
   if(r.bottom>box.bottom)el.scrollTop+=Math.min(r.top-box.top,r.bottom-box.bottom)
  })
 }
 if(fresh){
  if(motion())el.animate([{opacity:.25,transform:'translateY(4px)'},{opacity:1,transform:'translateY(0)'}],{duration:155,easing:'ease-out'});
  requestAnimationFrame(()=>{if(el.isConnected&&page==='Map'&&(!mobile()||$('stage').classList.contains('open')))el.querySelector('h2').focus({preventScroll:true})})
 }
}

function update(refit=false){
 pacificLayer();
 $('stage').classList.toggle('historical',s.archive);
 $('stage').classList.toggle('railmode',railwayView()&&!s.archive);
 $('time').hidden=s.archive;$('railShelf').hidden=!s.archive;
 $('filters').textContent=s.archive?'Routes':'Filters';
 if(s.archive){selected='';spot=[]}
 $('search').placeholder=$('search').offsetWidth<243?'Search':$('search').offsetWidth<275?'Search the atlas':'Search projects or locations';
 $('pocket').innerHTML=mobile()&&!s.archive?typePicker('pocket'):'';
 shown=all.filter(p=>match(p));
 if(selected&&!shown.includes(project(selected)))selected='';
 if(spot.length)spot=spot.filter(id=>shown.includes(project(id)));
 const title=s.archive?'Railway reference':s.route?rte(s.route).name:s.country||showRegion(s.region);
 const tc=uniq(shown.map(p=>p.c[0])).length;
 $('status').innerHTML='<strong>'+esc(title)+(s.route||s.archive?'':' · '+(projectsMode()?countOf(shown.length,'work'):countOf(tc,'project')))+'</strong><span>'+(s.archive?'Natural Earth · Service unverified':fmt(unitCount(mapOnly()))+' of '+countOf(unitCount(shown),unitName())+' mapped'+(mobile()?'':' · '+rng()))+'</span>';
 if(railwayView()&&!s.archive){
  const n=shown.filter(thisYear).length;
  $('status').innerHTML='<strong>'+esc(s.route?rte(s.route).name:s.region==='World'?'Railway change':s.region)+' · '+s.year+'</strong><span>'+countOf(n,'investment')+' · '+countOf(shown.reduce((a,p)=>a+p.events.filter(e=>eventOK(e)&&e[0]===s.year).length,0),'entry')+'</span>';
 }
 countryTint();countryStatus();filterStatus();panel();if(!s.archive)timeline();if(refit)fitArea();draw()
}
const showSheet=()=>$('stage').classList.add('open'),closeSheet=()=>$('stage').classList.remove('open');
function back(){
 const origin=focusOrigin,keyboard=$('panel').contains(document.activeElement)||$('groupStrip').contains(document.activeElement);
 spot=[];selected='';focusOrigin='';closeSheet();update();
 if(origin&&keyboard){
  const key=[...piles].find(([,g])=>g.list.some(p=>p.id===origin))?.[0];
  const target=activeMarkers.get(key);if(target?.tabIndex===0)target.focus({preventScroll:true})
 }
}
function routeOpen(n){
 stop();spot=[];s={...defaults,unit:s.unit,scope:scopeFor(rte(n)),route:n,region:rte(n).region};selected='';show('Map');closeSheet();fitArea();draw()
}
function openProject(id,focus=false){
 s.archive=false;s.track='';
 stop();if(!spot.includes(id)||focus){spot=[];focusOrigin=id;}const p=project(id);if(!match(p))s={...defaults,unit:s.unit,scope:scopeFor(p)};selected=id;show('Map');showSheet();
 if((focus||endsOf(p).length)&&p.xy.length){fit(boundsOf(p),p.tier==="Site reference"||p.xy.length>10?11.8:8)}
}
function change(k,v){
 if(k==='profileArea'){profileSection=v;profileYear=0;refreshProfile('[data-field="profileArea"]');return}
 if(k==='datasetType'){
  if(railwayView()){s.view='type';s.party='';s.railTag=''}
  recordPage=0;s.type=v;selected='';spot=[];dataset();$('page').querySelector('[data-field=datasetType]').focus({preventScroll:true});return
 }
 if(k==='type'&&railwayView()){s.view='type';s.party='';s.railTag=''}
 if(k==='type'&&v&&s.view==='designation'&&s.party&&!all.some(p=>p.type===v&&p.designation===s.party))s.party='';
 if(['region','route','section'].includes(k)){s.track='';map?.closePopup()}
 if(['region','scope','route'].includes(k))s.batch='';if(k==='scope')s.country='';if(['region','route','batch'].includes(k))s.section='';
 if(k==='compare'){compareBy=Number(v);analysis();$('page').querySelector('[data-field="compare"]').focus({preventScroll:true});return}
 stop();selected='';
 spot=[];if(['region','view','route','section','type','group'].includes(k))panelKey='';if(k==='region')s.country='';if(['scope','region'].includes(k)){s.route=0;s.section='';s.within=''}
 if(k==='group'||k==='view'||k==='scope')s.party='';
 if(k==='view'){
  if(v==='rail'||railwayView()){s.type='';s.work=''}
  s.railTag=''
 }
 s[k]=k==='route'||k==='group'?Number(v):v;
 update(['route','region','section','country','scope','batch'].includes(k));
 if(k==='type'&&page==='Map'&&mobile()&&!$('stage').classList.contains('open')&&!shown.length)notify('No matches. Change the type or reset the map.');
 if(s.archive){archiveLink();if(mobile()&&k!=='labels')closeSheet()}
}

const eventKinds=[['','All entries'],['milestone','Dated milestones'],['observation','Status reports'],['list','Flagship listings'],['review','Research reviews']];
const kindName=k=>eventKinds.find(a=>a[0]===k)?.[1]||'All entries';
const eventOK=e=>!s.kind||s.kind===e[4];
const eventText={milestone:'A dated action such as a tender, financing announcement, signature, start or opening. The stage shows which action was reported.',observation:'A status reported by this year. The exact date of the change may be unknown.',list:'The parent project appeared on a flagship list. This establishes inclusion only.',review:'A research assessment with no confirmed year for the change in status.'};
function eventTotals(year,expanded=false){
 const actionRows=new Set();
 const groups=new Map(eventKinds.map(([k])=>[k,projectsMode()&&!expanded?new Set():[]]));
 for(const p of all){
  if(!deliveryOK(p,year)||!facilityOK(p)||!locateOK(p)||!railwayFilter(p)||!inScope(p)||(s.section&&!p.secs.includes(s.section))||(s.route&&!p.c.includes(s.route))||(s.region!=='World'&&parent(p).region!==s.region)||(s.type&&!typeHit(p.type))||(s.work&&p.work!==s.work)||(role()&&s.party&&!vals(p).includes(s.party))||(s.stage&&stageAt(p,year)!==s.stage))continue;
  for(const e of p.events)if(e[0]===year)for(const k of ['',e[4]]){
   if(expanded&&k==='milestone')actionRows.add(p);
   if(projectsMode()&&!expanded)groups.get(k).add(p.c[0]);else groups.get(k).push(p)
  }
 }
 if(expanded)return countOf(groups.get('milestone').length,'dated action')+' · '+countOf(actionRows.size,'work')+' · '+countOf(uniqueParents([...actionRows]),'project');
 return Object.fromEntries([...groups].map(([k,a])=>[k,projectsMode()?a.size:a.length]))
}
function showTimeKey(){
 stop();
 const dlg=$('timeKey'),counts=eventTotals(s.year);
 dlg.innerHTML='<div class="countryHead"><h2>Timeline · '+s.year+'</h2><button aria-label="Close timeline guide">×</button></div>'+
  '<p class="deliveryMeta">'+eventTotals(s.year,true)+'</p>'+deliveryButtons()+'<p>Choose the evidence to include across the timeline. '+(projectsMode()?'Counts show distinct projects in each year. Categories may overlap.':'Counts show entries. A project or work can have several entries.')+'</p>'+
   eventKinds.map(([k,label])=>'<button class="kindRow" data-kind="'+k+'" aria-pressed="'+(s.kind===k)+'"><span><strong>'+label+'</strong><b>'+fmt(counts[k])+'</b></span><small>'+esc(eventText[k]||'Show the complete record, including listings and reviews.')+'</small></button>').join('')+
  '<p class="hint">Through year includes earlier evidence. Single year requires an entry in the chosen year. Stage colours show the highest stage reported by that year across the full history.</p>';
 dlg.querySelector('.countryHead button').onclick=()=>dlg.close();
 dlg.querySelectorAll('[data-delivery]').forEach(b=>b.onclick=()=>{dlg.close();const k=b.dataset.delivery;s.kind='';s.one=false;change('delivery',s.delivery===k?'':k);$('milestones').focus({preventScroll:true})});
 dlg.querySelectorAll('[data-kind]').forEach(b=>b.onclick=()=>{dlg.close();change('kind',b.dataset.kind);$('milestones').focus({preventScroll:true})});
 dlg.showModal()
}
function histogram(){
 const bins=Array.from({length:6},(_,i)=>eventTotals(i+2021)[s.kind]);
 const top=Math.max(1,...bins);
 const h=$('hist'); if(!h.childElementCount)h.innerHTML=bins.map((n,i)=>'<button data-year="'+(i+2021)+'" style="left:'+i*20+'%"><i></i></button>').join('');
 const unit=projectsMode()?'project':'entry';
 [...h.children].forEach((el,i)=>{
  const y=i+2021,n=bins[i];el.firstChild.style.height=(n?Math.max(3,Math.round(n/top*22)):0)+'px';el.className=y===s.year?'thisyear':(y<s.year&&!s.one?'before':'');
  el.dataset.n=fmt(n);el.setAttribute('aria-label',y+' · '+countOf(n,unit)+' · '+kindName(s.kind));
 });
 const count=bins[s.year-2021],summary=countOf(count,unit)+' in '+s.year;
 const key=$('milestones');
 key.innerHTML='<span>'+esc(s.kind?kindName(s.kind):summary)+'</span>'+svg('M4 20V11h4v9zm6 0V4h4v16zm6 0V8h4v12z');
 key.setAttribute('aria-label','Timeline evidence · '+kindName(s.kind)+' · '+summary);key.title=key.getAttribute('aria-label');key.classList.toggle('applied',!!s.kind);
 return bins
}

function timeline(){
 $('play').innerHTML=timer?svg('M8 5v14m8-14v14',3):'<svg viewBox="0 0 24 24" fill="white"><path d="M6 3l15 9-15 9z"/></svg>';
 $('play').setAttribute('aria-label',timer?'Pause timeline':'Play timeline');
 $('slider').value=s.year;$('yearLabel').textContent=rng();$('period').textContent=s.one?'Single year':'Through year';
 $('ticks').style.setProperty('--progress',s.one?'0%':(s.year-2021)*20+'%');
 let ts='',ys='';for(let i=0;i<6;i++){const y=2021+i;ts+='<i style="left:'+i*20+'%" class="'+(y<=s.year&&!s.one?'past':'')+'"></i>';ys+='<button data-year="'+y+'" aria-pressed="'+(s.year===y)+'" style="left:'+i*20+'%">'+y+'</button>'}
 $('ticks').innerHTML=ts;$('years').innerHTML=ys;histogram();
}
function stop(){if(timer){clearInterval(timer);timer=0;timeline()}}
function play(){
 if(timer)return stop();selected='';spot=[];if(s.year===2026)s.year=2021;
 timer=setInterval(()=>{s.year++;if(s.year===2026)stop();update()},railwayView()?2400:1400);if(railwayView())closeSheet();update()
}
let returnView=null;
function show(next){
 if(page==='Map'&&next!=='Map'&&map){
  if(map._animatingZoom)map.stop();
  returnView={center:map.getCenter(),zoom:map.getZoom()}
 }
 stop();const prev=page;page=next;
 if(s.archive&&['Analysis','Dataset'].includes(page)){
  s={...defaults,route:s.route,region:s.region,section:s.section,scope:s.scope,country:s.country,type:'Railway',labels:s.labels};
  archiveLink()
 }
 if(prev==='Profile'&&page!=='Profile'&&new URLSearchParams(location.hash.slice(1)).has('profile')){
  try{history.pushState(null,'',page==='Map'?'#'+mapParams(false):'#'+page.toLowerCase())}catch{}
 }
 if(page!=='Profile'&&['#overview','#analysis','#dataset','#methods'].includes(location.hash)){
  try{history.replaceState(null,'',page==='Map'?'#'+mapParams(false):'#'+page.toLowerCase())}catch{}
 }
 const tab=page==='Profile'?'Overview':page;
 if(page==='Analysis'&&prev!=='Analysis'){compareProjects=projectsMode();useSelection=hasSelection();compareBy=defaults.group}
 if(page==='Overview'&&prev!=='Overview'&&prev!=='Profile')projectSelection=hasSelection();
 $('stage').hidden=page!=='Map';$('page').hidden=page==='Map';
 document.querySelectorAll('nav button').forEach(b=>{b.classList.toggle('active',b.dataset.page===tab);if(b.dataset.page===tab)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current')});
 $('matches').hidden=true;$('search').value='';window.scrollTo(0,0);
 if(page==='Map'){
  if(!map){initMap();update();fitInitial();boot=false;draw()}
  else{
   map.invalidateSize({pan:false});
   if(prev!=='Map'&&returnView){
    map.setView(returnView.center,returnView.zoom,{reset:true,animate:false});
    returnView=null
   }
   update()
  }
  return
 }
 if(motion()&&page!==prev)$('page').animate([{opacity:0,transform:'translateY(6px)'},{opacity:1,transform:'none'}],{duration:210,easing:'ease-out'});
 shown=all.filter(p=>match(p));if(prev!=='Dataset'){datasetQ='';recordPage=0}
 if(page==='Dataset')dataset();else if(page==='Analysis')analysis();else if(page==='Overview')overview();else if(page==='Profile'){
  profile();$('page').querySelector('.profile h2').focus({preventScroll:true})
 }else methods()
}
function stats(arr){return '<div class="statrow">'+arr.map(([n,t])=>'<span><strong>'+fmt(n)+'</strong>'+t+'</span>').join('')+'</div>'}
// A section is a documented link to an investment, never a spatial clip.
// A package may belong to several sections and several corridors.
const sectionFor=(c,id)=>c?.secs.find(sec=>sec[0]===id);
const profileRecords=(c,section='')=>section?(byProject.get(c.i)||[]).filter(p=>p.secs.includes(section)):(byProject.get(c.i)||[]);
const countOf=(n,unit)=>fmt(n)+' '+(n!==1&&unit==='entry'?'entries':unit+(n===1?'':'s'));
function coverage(c){
 const rows=profileRecords(c);
 return c.secs.map(([id,area,note,leads])=>({id,area,note,leads,n:project(id)?1:0}));
}
function sectionControls(c){
 const secs=coverage(c).filter(x=>facilityOK(project(x.id))),sec=secs.find(x=>x.id===s.section);
 return field('Investment','section',[['','All investments'],...secs.map(x=>[x.id,x.area+(x.n?'':' · Evidence gap')])])+
 `<div class="profile-access"><button class="link" data-profile="${c.i}" data-sec="${esc(s.section)}">Project profile ${svg('M4 12h16m-6-6 6 6-6 6')}</button>${link(['Source',c.src[1]])}</div>`+
 (sec&&!sec.n?'<p class="gap-text">Evidence gap · No qualifying record in 2021–2026. The map shows the wider corridor.</p>':'')
}
function sectionNotes(x){
 return `<details class="section-notes"><summary>${esc(x.area)} · ${x.n?x.n+' recorded':'Evidence gap'}${x.leads.length?' · '+x.leads.length+' open':''}</summary>
 <p class="hint">${esc(x.note)}</p>${x.leads.map(([name,reason,urls])=>`<div class="lead"><b>${esc(name)}</b><p>${esc(reason)}</p>${urls.map(link).join(' ')}</div>`).join('')}</details>`
}
function sections(c){
 return '<div class="section"><h3>Section evidence · All years</h3>'+coverage(c).filter(x=>!s.section||s.section===x.id).map(sectionNotes).join('')+'</div>'
}

let profileId=0,profileSection='',profileYear=0;
function readProfile(params){
 const id=Number(params.get('profile')),c=Number.isInteger(id)&&id>0&&rte(id);
 if(!c)return false;
 profileId=id;profileSection=sectionFor(c,params.get('section'))?.[0]||'';
 const y=Number(params.get('year'));
 profileYear=Number.isInteger(y)&&y>=2021&&y<=2026?y:0;
 return true
}
function profileParams(){
 const params=new URLSearchParams({profile:profileId});
 if(profileSection)params.set('section',profileSection);
 if(profileYear)params.set('year',profileYear);
 return params
}
function setProfileHash(push=false){
 try{history[push?'pushState':'replaceState'](null,'','#'+profileParams())}catch{}
}
let profileOrigin=false;
function openProfile(id,sec='',fromMap=page==='Overview'?projectSelection:hasSelection()){
 profileOrigin=fromMap&&currentSelection().some(p=>p.c[0]===id);
 if(page==='Overview')try{history.replaceState(null,'','#overview')}catch{}
 if(page==='Map')try{history.replaceState(null,'','#'+mapParams())}catch{}
 profileId=id;profileSection=sectionFor(rte(id),sec)?.[0]||'';
 profileYear=profileOrigin&&s.one?s.year:0;
 setProfileHash(page!=='Profile');show('Profile')
}
function mapProfile(id=''){
 const c=rte(profileId);
 const linked=profileOrigin&&(!id||currentSelection().some(p=>p.id===id))&&(!profileSection||currentSelection().some(p=>p.id===profileSection));
 if(linked){
  if(selected||spot.length)s.within=currentSelection().map(p=>p.id).join(',');
  s.route=c.i;s.section=profileSection||s.section;
  if(profileYear){s.year=profileYear;s.one=true}
 }else s={...defaults,unit:s.unit,scope:scopeFor(c),route:c.i,region:c.region,section:profileSection,one:!!profileYear,year:profileYear||2026};
 selected='';spot=[];panelKey='';closeSheet();
 if(id)openProject(id,true);
 else{
  const loaded=!!map;show('Map');
  if(loaded){if(profileYear&&shown.length)fitResults();else fitArea()}
 }
}
function choosePeriod(y){
 profileYear=y&&y===profileYear?0:y;
 refreshProfile('[data-period="'+y+'"]')
}
function refreshProfile(focus){
 setProfileHash();profile();$('page').querySelector(focus)?.focus({preventScroll:true})
}
function profileTimeline(rows){
 const bins=Array.from({length:6},(_,i)=>({year:2021+i,total:0,Planned:0,Preparation:0,Financed:0,Construction:0,Completed:0}));
 for(const p of rows)for(const [y,k] of p.events){bins[y-2021][k]++;bins[y-2021].total++}
 const max=Math.max(1,...bins.map(b=>b.total));
 const chosen=bins[profileYear-2021];
 return `<div class="timeline-heading"><h3>Investment history</h3><button data-period="0" aria-pressed="${!profileYear}">All years</button></div>
 <div class="profile-legend">${stages.map(k=>`<span>${tag(k)}${k==='Financed'?'Financing':k==='Completed'?'Completion':k}${chosen?' <b>'+chosen[k]+'</b>':''}</span>`).join('')}</div>
 <div class="profile-bars">${bins.map(b=>{
 const msg=b.year+' · '+countOf(b.total,'entry')+' · '+stages.map(k=>label(k)+' '+b[k]).join(' · ');
 return `<button data-period="${b.year}" title="${msg}" aria-label="${msg}" aria-pressed="${profileYear===b.year}" ${b.total||profileYear===b.year?'':'disabled'}>
 <span class="column"><b>${b.total||'–'}</b>${stages.slice().reverse().map(k=>b[k]?`<i style="height:${b[k]*78/max}%;background:${colour(k)}"></i>`:'').join('')}</span>
 <span class="bar-year"><span>20</span>${b.year%100}</span></button>`
 }).join('')}</div>
 <p class="chart-caption">${chosen?'The key shows entry counts for '+profileYear+'.':'Select a year to see its entries.'} Full evidence history, including listings, reports and reviews. One work may have several entries in a year.</p>`
}

function profileEntry(p){
 const events=p.events.filter(e=>!profileYear||e[0]===profileYear);
 const stage=stageAt(p,profileYear||2026);
 const people=k=>p[k].map(a=>esc(a[0])+' ('+esc(a[1])+')').join(' · ')||'Unconfirmed';
 return `<details class="entry"><summary>${symbol(p.type)}<span><b>${esc(p.name)}</b><small>${esc(p.country)} · ${esc(p.type)}${p.work==='Unclassified'?'':' · '+esc(p.work)}</small></span>
 <span class="events">${events.map(e=>`<span>${tag(e[1])}${e[0]} · ${esc(eventTitle(e))}</span>`).join('')}</span></summary>
 <div class="entry-body"><div class="entry-actions"><strong>${esc(p.id)} · Highest stage through ${profileYear||2026} · ${label(stage)}</strong>
 <button class="quiet" data-locate="${esc(p.id)}">${p.xy.length?'View on map':'Open record'}</button></div>
 ${noteEU(p)}${financeScope(p)}${railDetail(p)}${!profileYear?p.prior.map(eventBody).join(''):''}${events.map(eventBody).join('')}
 <dl><dt>Financiers</dt><dd>${people('fund')}</dd><dt>Contractors</dt><dd>${people('build')}</dd><dt>Reported amounts</dt><dd>${p.money.map(a=>esc(amount(a))).join('<br>')||'Unconfirmed'}${p.money.length>1?'<br>Figures may overlap.':''}</dd><dt>Sources</dt><dd>${p.sources.map((v,i)=>link([(i+1)+' · '+v[0],v[1]])).join(' ')}</dd></dl></div></details>`
}
function profile(){
 const c=rte(profileId),secs=coverage(c),sec=secs.find(x=>x.id===profileSection);
 const full=profileRecords(c),rows=profileRecords(c,profileSection);
 const visible=rows.filter(p=>!profileYear||p.events.some(e=>e[0]===profileYear))
 .sort((a,b)=>(profileYear?0:b.events.at(-1)[0]-a.events.at(-1)[0])||a.name.localeCompare(b.name));
 const entries=visible.reduce((sum,p)=>sum+p.events.filter(e=>!profileYear||profileYear===e[0]).length,0);
 const review=sec?[sec]:secs,leads=review.reduce((sum,x)=>sum+x.leads.length,0);
 const sectionButton=(id,name,n)=>`<button data-section="${esc(id)}" aria-pressed="${id===profileSection}"><span>${esc(name)}</span><b>${n||'Evidence gap'}</b></button>`;
 const title=sec?sec.area:'Whole project';
 const gap=sec&&!sec.n;
 const note=gap?'The register has no qualifying record here for 2021–2026. Work may have taken place outside the available evidence.':'No investment has a recorded entry here in '+profileYear+'.';
 $('page').innerHTML=`<article class="profile">
 <div class="profile-head"><div><div class="trail"><button class="link" data-page="Overview">${svg('M20 12H4m6-6-6 6 6 6')} Projects</button><span>${esc(c.region)} · ${esc(c.code)}</span></div>
 <h2 tabindex="-1">${esc(c.name)}</h2>${noteEU(c)}<small class="hint">${esc(c.linkBasis)} · ${full.filter(p=>p.xy.length).length} of ${full.length} mapped</small></div>
 <div class="action"><button data-page="Map">Return to map</button><button data-historyproject="${c.i}">Progress &amp; decisions</button><button data-act="copyProfile">Copy profile link</button><button data-act="printBrief">Print brief</button><button class="primary" data-act="mapProfile">${visible.some(p=>p.xy.length)?'View on map':'Open map records'} ${svg('M4 12h16m-6-6 6 6-6 6')}</button></div></div>
 ${profileOrigin?'<p class="profileContext">Map selection · '+countOf(currentSelection().filter(p=>p.c[0]===profileId).length,'matching work')+' · '+sub()+'. This profile includes the full project history.</p>':''}
 ${projectProgress(c,profileYear||2026)}
 <div class="profile-layout"><div class="section-nav">
 <div class="profile-subhead"><h3>Investments</h3><span>2021–2026</span></div>
 <div class="section-choices">${sectionButton('','Whole project',full.length)}${secs.map(x=>sectionButton(x.id,x.area,x.n)).join('')}</div>
 <div class="compact-choices">${select('profileArea',[['','Whole project · '+full.length],...secs.map(x=>[x.id,x.area+' · '+(x.n||'Evidence gap')])],profileSection,'Profile section')}</div>
 <p class="chart-caption"><b>${esc(c.alias)}</b><br>${esc(c.sector)}<br>${esc(c.designation)}${c.listed?' · '+c.listed+' cohort':''}${c.euid?'<br>EU ID '+esc(c.euid):''}</p></div>
 <aside class="profile-evidence">
 <button class="locator" aria-label="Open ${esc(c.name)} on map" data-act="mapProfile"><canvas id="locator" aria-hidden="true"></canvas></button>
 <div class="mini-caption">${visible.some(p=>p.xy.length)?'Approximate investment locations':'No mapped site'} · Natural Earth</div>
 ${full.some(p=>p.type==='Railway')?'<button class="link rail-open" data-act="profileRail">Railway archive '+svg('M4 12h16m-6-6 6 6-6 6')+'</button>':''}
 <div class="profile-subhead"><h3>Project evidence</h3></div><p class="hint">${esc(c.official)}</p><div class="sources">${c.sources.map(link).join('')}</div>${fundNote(c)}${relation(c)}</aside>
 <div class="profile-main">
 ${rows.length?`<section class="milestones">${profileTimeline(rows)}</section>`:''}
 <section class="profile-register">
 <div class="profile-subhead" aria-live="polite"><h3>${esc(title)} · ${profileYear||'2021–2026'}</h3>
 <span>${countOf(visible.length,'investment')} · ${countOf(entries,'entry')}</span></div>
 ${visible.length?`<div class="profile-mix">${types.map(t=>[t,visible.filter(p=>p.type===t).length]).filter(([,n])=>n).map(([t,n])=>`<span>${symbol(t)} ${t} <b>${n}</b></span>`).join('')}</div>
 <div class="finance-note">${visible.filter(p=>p.fund.length).length} with a named financier · ${visible.filter(p=>p.build.length).length} with a named contractor · ${visible.filter(p=>p.money.length).length} with a reported amount</div>
 <p class="chart-caption">Open an investment for ${profileYear?'that year’s entries, ':''}finance, contractors and sources. ${profileYear?'Financial details cover the full project.':''}</p>
 ${listWorks(visible)}`:`<div class="no-profile-rows"><h3>${gap?'Evidence gap':'No recorded entry'}</h3><p>${note}</p>
 ${gap?`<h4>Section review</h4><p>${esc(sec.note)}</p><button data-section="">See whole project</button>`:'<button data-period="0">Show all years</button>'}</div>`}</section></div></div></article>`;
 bindWorks(visible);drawLocator(c,visible);
 if(gap){
  const detail=$('page').querySelector('.section-notes');
  detail.querySelector('p').remove();
  if(sec.leads.length){detail.querySelector('summary').textContent='Open leads';detail.open=true}
  else detail.remove()
 }
}

// Keep a constant corridor extent when comparing sections. Plot only supplied
// coordinates. The points in c.axis describe bounds, never a path to connect.
const insetBounds=new WeakMap();
function insetExtent(f){
 if(insetBounds.has(f))return insetBounds.get(f);
 const b=[Infinity,Infinity,-Infinity,-Infinity];
 function visit(a){
  if(typeof a[0]==='number'){
   b[0]=Math.min(b[0],a[0]);b[1]=Math.min(b[1],a[1]);b[2]=Math.max(b[2],a[0]);b[3]=Math.max(b[3],a[1])
  }else a.forEach(visit)
 }
 visit(f.geometry.coordinates);insetBounds.set(f,b);return b
}
function profileLocator(){
 const c=rte(profileId);
 drawLocator(c,profileRecords(c,profileSection).filter(p=>!profileYear||p.events.some(e=>e[0]===profileYear)))
}
function drawLocator(c,records){
 const canvas=$('locator'),ctx=canvas.getContext('2d');
 const w=canvas.clientWidth,h=canvas.clientHeight,ratio=Math.min(2,window.devicePixelRatio||1);
 if(!w||!h||!ctx)return;
 canvas.width=w*ratio;canvas.height=h*ratio;ctx.scale(ratio,ratio);
 const extent=profileRecords(c).flatMap(boundsOf);
 if(!extent.length){ctx.fillStyle='#445b54';ctx.font='14px Atlas, sans-serif';ctx.fillText('Location unresolved',18,h/2);return}
 const xs=extent.map(a=>a[0]),ys=extent.map(a=>a[1]);
 const x0=Math.min(...xs),x1=Math.max(...xs),y0=Math.min(...ys),y1=Math.max(...ys);
 const cos=Math.cos(Math.PI*(y0+y1)/360),scale=Math.min((w-48)/Math.max(3,(x1-x0)*cos),(h-38)/Math.max(2,y1-y0));
 const xy=([x,y])=>[w/2+(x-(x0+x1)/2)*cos*scale,h/2-(y-(y0+y1)/2)*scale];
 function path(points){
  ctx.moveTo(...xy(points[0]));
  for(let i=1;i<points.length;i++)ctx.lineTo(...xy(points[i]))
 }
 function trace(coords){
  if(typeof coords[0][0]==='number')path(coords);
  else coords.forEach(trace)
 }
 ctx.fillStyle='#f9faf7';ctx.strokeStyle='#b8c9c4';ctx.lineWidth=.85;ctx.lineJoin='round';
 for(const layer of [world.countries,world.disputed]){
  if(layer===world.disputed)ctx.setLineDash([4,3]);
  for(const f of layer.features){
   const b=insetExtent(f);
   if(b&&(xy([b[0],b[1]])[0]>w||xy([b[2],b[3]])[0]<0||xy([b[0],b[1]])[1]<0||xy([b[2],b[3]])[1]>h))continue;
   ctx.beginPath();trace(f.geometry.coordinates);if(layer===world.countries)ctx.fill('evenodd');ctx.stroke()
  }
 }
 ctx.setLineDash([]);ctx.lineWidth=1.35;ctx.strokeStyle='#9dafaa';
 for(const points of c.roads){ctx.beginPath();path(points);ctx.stroke()}
 ctx.setLineDash([4,3]);ctx.strokeStyle='#657f8d';
 for(const points of c.rail){ctx.beginPath();path(points);ctx.stroke()}
 ctx.setLineDash([]);
 ctx.strokeStyle='#176e60';ctx.lineWidth=2.3;ctx.lineCap='round';
 for(const p of records)if(p.xy.length>1){ctx.beginPath();for(const line of fragments(p))path(line);ctx.save();if(wider(p))ctx.setLineDash([4,3]);ctx.stroke();ctx.restore()}
 ctx.lineWidth=1.3;ctx.strokeStyle='#fff';ctx.fillStyle='#176e60';
 for(const p of records)if(p.xy.length===1){ctx.beginPath();ctx.arc(...xy(p.xy[0]),3.3,0,Math.PI*2);ctx.fill();ctx.stroke()}
 const boxes=[];
 ctx.font='600 12px Atlas, sans-serif';ctx.lineWidth=3.5;ctx.fillStyle='#244e46';
 for(const name of uniq([...keyCities.filter(n=>c.cities.includes(n)),...c.cities])){
  if(!geo.cities[name])continue;
  const [x,y]=xy(geo.cities[name]),width=ctx.measureText(name).width;
  if(x<4||x>w-4||y<5||y>h-6)continue;
  const left=x+6+width>w-4?x-width-6:x+6;
  if(left<3||boxes.some(([a,b,d])=>Math.abs(y-b)<18&&left<a+d+9&&left+width+9>a))continue;
  boxes.push([left,y,width]);ctx.strokeText(name,left,y+4);ctx.fillText(name,left,y+4);
  if(boxes.length>=6)break
 }
}


function sub(){return esc([s.route?rte(s.route).name:s.region,s.country,scopeName(),s.batch,sectionFor(rte(s.route),s.section)?.[1],...Object.keys(evidenceFilters).filter(k=>s[k]).map(filterLabel),rng(),railwayView()?'Railway change':typeTitle(s.type),s.railTag,s.location,s.delivery?deliveryName(s.delivery):'',s.kind?kindName(s.kind):'',s.work,label(s.stage),s.party,s.within?'Within selection':''].filter(Boolean).join(' · '))}
// Analysis owns its scope and grouping. Reading a chart never changes the map.
let useSelection=false, compareBy=0, projectSelection=false;
function hasSelection(){
 return !!(Object.keys(evidenceFilters).some(k=>s[k])||s.type||s.route||s.country||s.within||s.section||s.region!=='World'||s.work||s.party||s.stage||s.year!==2026||s.one||s.batch||s.location||s.kind||s.delivery||spot.length||selected||railwayView())
}
function scopeTools(active,route){
 const selection=currentSelection(),layer=all.filter(scopeOK);
 return '<div class="scopeTools" role="group" aria-label="Choose records">'+
 [[true,'Map selection',selection],[false,'Full layer',layer]].map(([a,label,rows])=>'<button data-collection="'+route+'" data-use="'+a+'" aria-pressed="'+(a===active)+'">'+label+' <b>'+fmt(unitCount(rows))+'</b></button>').join('')+
 '<span>'+esc(projectsMode()?'Projects':'Works')+' · '+(active?sub():esc(scopeName()))+'</span></div>'
}
function appliedFilters(){
 const labels={...Object.fromEntries(Object.keys(evidenceFilters).map(k=>[k,filterLabel(k)])),delivery:deliveryName(s.delivery),kind:s.kind?kindName(s.kind):'',location:s.location,region:showRegion(s.region),country:s.country,route:rte(s.route)?.name,stage:s.stage,work:s.work,scope:scopeName(),party:s.party,batch:s.batch,section:sectionFor(rte(s.route),s.section)?.[1],railTag:s.railTag};
 const active=Object.entries(labels).filter(([k,v])=>v&&s[k]!==defaults[k]);
 if(!active.length)return '';
 return '<div class="picks" aria-label="Remove a filter">'+active.map(([k,v])=>'<button data-drop="'+k+'" title="Remove '+esc(v)+'" aria-label="Remove '+esc(v)+'">'+esc(v)+' ×</button>').join('')+'</div>'
}
function currentSelection(){
 const matches=all.filter(p=>match(p));
 return selected?matches.filter(p=>p.id===selected):spot.length?matches.filter(p=>spot.includes(p.id)):matches
}
function analysis(){
 const selection=currentSelection(),records=useSelection?selection:all.filter(scopeOK),through=useSelection?s.year:defaults.year;
 const counts={fund:ranking(records,'fund'),build:ranking(records,'build')};
 const max=Math.max(1,...[...counts.fund,...counts.build].map(r=>r[1]));
 function chart(v,title){
  return '<div class="section"><h3>'+title+'</h3>'+counts[v].map(([k,n])=>'<button class="bar" data-role="'+v+'" data-party="'+esc(k)+'"><span>'+tag(k)+esc(k)+'</span><i class="trackBar"><i style="width:'+(n/max*100)+'%;background:'+colour(k)+'"></i></i><b>'+n+'</b></button>').join('')+'</div>'
 }
 const scopeButton=(key,title,count,on)=>'<button data-scope="'+key+'" aria-pressed="'+on+'">'+title+' <span>'+fmt(count)+' '+(compareProjects?'projects':'works')+'</span></button>';
 const caption=useSelection?((selected?esc(project(selected).name)+' · ':spot.length?'Selected group · ':'')+sub()):scopeName()+' · 2021–2026';
 $('page').innerHTML='<div class="pagetop analysis-head"><div><h2>Delivery, finance and construction</h2><p aria-live="polite">'+caption+'</p></div><button data-page="Map" class="primary">Return to map</button></div>'+
 '<div class="analysis-tools"><div class="scope" role="group" aria-label="Records to analyse">'+scopeButton('all','Full layer',compareProjects?uniqueParents(all.filter(scopeOK)):all.filter(scopeOK).length,!useSelection)+scopeButton('map','Map selection',compareProjects?uniqueParents(selection):selection.length,useSelection)+'</div><label>Compare by '+select('compare',groupChoices,compareBy,'Compare by')+'</label></div>'+
 layerNote(records)+scalePanel(records,through)+yearPanel(records,through)+deliveryReport(records,through)+supportAnalysis(records)+contractCoverage(records)+'<div class="action"><button data-corridor="lobito">Lobito Corridor</button><button id="openAwards">Contractor packages</button><button id="ledgerAnalysis">Contributions &amp; payments</button><button id="figuresAnalysis">Reported amounts</button><button data-act="countProjects" aria-pressed="'+compareProjects+'">'+(compareProjects?'Count investments instead':'Count projects instead')+'</button><button data-act="countryView">Country profiles</button></div>'+stats([[uniqueParents(records),'Projects'],[records.length,'Investment records'],...stages.map(k=>[records.filter(p=>stageAt(p,through)===k).length,label(k)]),[records.filter(p=>p.money.length).length,'With work-level figures']])+
 (records.length?'<p>Each bar counts '+(compareProjects?'distinct projects':'investments')+' involving a financier or contractor. Some roles are documented at programme level. Joint investments can appear in several rows. Both columns use the same scale. Select a row to see its investments on the map.</p><div class="overview">'+chart('fund','Financiers')+chart('build','Contractors')+'</div>':'<p>No investments match this selection. Choose the full dataset or adjust the filters on the map.</p>')
 if($('page').querySelector('[data-scale]'))$('page').querySelector('[data-scale]').onclick=()=>scaleView(records,through);
 yearEvents(records,through);
 $('openAwards').onclick=()=>awardView(records);$('openAwards').disabled=!records.some(p=>p.build.length);$('ledgerAnalysis').onclick=()=>ledgerView(records);$('ledgerAnalysis').disabled=!instrumentRows(records).length;$('figuresAnalysis').disabled=!statementRows(records).length;$('figuresAnalysis').onclick=()=>moneyView(records);
 if($('reviewCSV'))$('reviewCSV').onclick=()=>exportData('Reviewed_finance_and_awards.csv',registerFor(records));
}
function mapBar(roleKey,party){
 // A second participant filter, an open record or a pin group can define a
 // narrower set than region and time alone. Keep it when switching roles.
 if(!useSelection)s={...defaults,unit:s.unit,scope:s.scope,labels:s.labels,base:s.base};
 else if(selected||spot.length||railwayView()||(role()&&s.party)){
  s.within=currentSelection().map(p=>p.id).join(',')
 }
 s.group=compareBy;s.railTag='';s.view=roleKey;s.party=party;selected='';spot=[];
 show('Map');closeSheet();fitResults()
}
function indexText(p){const c=parent(p);return norm([p.group,p.operatorId,p.id.replace(/-/g,''),c.code,c.code.replace(/-/g,''),p.country.split(' · ').flatMap(namesFor).join(' '),typeTitle(p.type),p.support,p.financeInstrument,p.tier,p.id,p.name,p.country,p.type,p.work,p.loc,p.basis,p.fund.flat(),p.build.flat(),c.name,c.euid,c.official,c.region,p.note,p.sector,p.designation].join(' '))}
function matches(p,q){return !q||norm(q).split(' ').every(t=>(p.text||indexText(p)).includes(t))}
function tableRows(){return currentSelection().filter(p=>matches(p,datasetQ)).sort(sortRecords)}
function dataset(){
 $('page').innerHTML='<div class="pagetop"><div><h2>Investment records</h2><p>'+sub()+'</p></div><div class="action"><button data-page="Map">Return to map</button><button data-act="save" id="dataLink">Copy data link</button><button data-act="export" class="primary" id="workCsv">Works CSV</button><button id="projectCsv">Projects CSV</button><button id="geoExport">GeoJSON</button></div></div><div class="action recordsTools">'+typePicker('data')+'<input type="search" id="dq"  value="'+esc(datasetQ)+'" aria-label="Filter records" placeholder="Search these records"><b id="dc"></b><span id="exactNation"></span><button id="figuresData">Amounts</button></div><div class="historyTools"><label><input id="fullHistory" type="checkbox"> Include full timeline in Works CSV</label><span id="exportScope"></span></div><p class="dataNote">GeoJSON contains mapped works only. Stage follows the selected year. The Works CSV includes events from the selected period unless full history is ticked. Source notes and amounts reflect the latest research. Shared amounts can overlap.</p><div class="dataNav"></div><div class="datawrap"><div class="dataRow heading"><span>Investment</span><span>Country</span><span>Highest stage</span><span>Financiers</span><span>Contractors</span><span>Reported amounts</span></div><div id="rows"></div></div><div class="dataNav"></div>';
 $('projectCsv').onclick=downloadProjects;$('geoExport').onclick=saveGeo;
 $('fullHistory').onchange=csvScope;csvScope();
 $('dq').oninput=e=>{recordPage=0;datasetQ=e.target.value;table()};table()
}
function table(){
 const rows=tableRows();$('dc').textContent=countOf(rows.length,'work')+' · '+countOf(uniqueParents(rows),'project')+' · '+scopeName();
 const mapped=rows.filter(p=>p.xy.length).length;
 $('geoExport').disabled=!mapped;$('geoExport').textContent='GeoJSON · '+fmt(mapped)+' mapped';
 $('projectCsv').disabled=$('workCsv').disabled=!rows.length;
 const amounts=statementRows(rows);
 $('figuresData').textContent='Reported amounts ('+fmt(amounts.length)+')';$('figuresData').disabled=!amounts.length;$('figuresData').onclick=()=>moneyView(rows);
 countryShortcut();const start=dataNav(rows.length);
 $('rows').innerHTML=rows.slice(start,start+pageSize).map(p=>'<button class="dataRow" data-id="'+p.id+'"><span><small class="recID">'+esc(p.id)+'</small><b>'+esc(p.name)+'</b>'+noteEU(p)+'<small>'+esc(p.type)+' · '+esc(p.basis)+'</small></span><span>'+esc(p.country)+'</span><span>'+tag(stage(p))+' '+stageSummary(p)+'</span><span>'+esc(p.fund.map(a=>a[0]).join(', ')||'Unconfirmed')+'<small>'+esc(p.support)+(p.supportScope?' · '+esc(label(p.supportScope)):'')+'</small></span><span>'+esc(p.build.map(a=>a[0]).join(', ')||'Unconfirmed')+'</span><span>'+esc(p.money.length>1?p.money.length+' figures':p.money.length?amount(p.money[0]):'Unconfirmed')+'</span></button>').join('')||'<p style="padding:10px">No matching records.</p>'
}
const fmt = n => typeof n === 'number' ? n.toLocaleString('en-GB') : n;
const typeTitles = {
  Highway:'Roads & highways', Railway:'Railways', Seaport:'Seaports', Airport:'Airports',
  'Border post':'Border posts', Bridge:'Bridges', Grid:'Energy networks', Power:'Power',
  Digital:'Digital connectivity', Water:'Water & sanitation', Other:'Other infrastructure'
};
const typeTitle = t => t?.includes('|')?selectedTypes(t).map(k=>typeTitles[k]||k).join(' + '):typeTitles[t]||t;

function typePicker(where){
  const current = railwayView() ? 'Railway' : s.type;
  const options = [...types].sort((a,b)=>typeTitle(a).localeCompare(typeTitle(b),'en'));
  const multi=current.includes('|');
  const icon = current&&!multi ? symbol(current) : svg('M3 5h18M6 12h12m-9 7h6');
  const fieldKey = where==='data' ? 'datasetType' : 'type';
  return '<div class="multiPick"><div class="typePicker '+(current?'chosen':'')+'">'+
    '<span class="filterIcon" aria-hidden="true">'+icon+'</span>'+
    select(fieldKey,[['','All infrastructure types'],...(multi?[[current,countOf(selectedTypes().length,'type')+' selected']]:[]),...options.map(t=>[t,typeTitle(t)])],current,'Infrastructure type')+
    (current?'<button class="removeType" data-act="removeType" aria-label="Clear infrastructure type" title="All infrastructure types">'+svg('M6 6l12 12M6 18 18 6',2)+'</button>':'')+'</div><button class="chooseTypes" data-act="moreTypes" aria-label="Select multiple infrastructure types">'+(multi?'Edit':'Multiple')+'</button></div>';
}

function clearState(){
  returnRecord=null;document.querySelectorAll("dialog[open]").forEach(d=>d.close());
  stop();
  map?.stop();
  map?.closePopup();
  const dlg=$('countrySheet');
  if(dlg?.open)dlg.close();
  selected='';spot=[];focusOrigin='';panelKey='';hoverId='';
  profileId=0;profileSection='';profileYear=0;
  useSelection=false;projectSelection=false;compareBy=defaults.group;compareProjects=false;
  datasetQ='';recordSort='country';recordPage=0;s={...defaults};
  $('search').value='';$('matches').hidden=true;$('matches').replaceChildren();
  $('page').replaceChildren();
  closeSheet();
  clearTimeout(notifyTimer);$('toast').hidden=true;
  try{history.replaceState(null,'',location.pathname+location.search)}catch{}
}

function reset(){
  const ready=!!map;
  clearState();
  // A shared profile or a data link may have opened before Leaflet was initialised.
  boot=true;
  show('Map');
  if(ready)fitArea();
  boot=false;
  if(ready)draw();
}

function filterStatus(){
  if(s.archive)return;
  const chips=[];
  if(s.scope){
    const text = s.scope===outside?'EU support · GG unconfirmed':s.scope==='Both'?'Global Gateway + other EU support':scopeName();
    chips.push('<span class="layerFlag'+(s.scope===outside||s.scope==='Both'?' amber':'')+'">'+esc(text)+'</span>');
  }
  if(s.type&&!mobile())chips.push('<span class="typeFlag">'+esc(s.type.includes('|')?countOf(selectedTypes().length,'type'):typeTitle(s.type))+'</span>');
  if(chips.length)$('status').insertAdjacentHTML('beforeend',chips.join(''));
  const n=[...Object.keys(evidenceFilters).map(k=>s[k]),s.region!=='World',s.country,s.route,s.batch,s.section,s.type,s.stage,s.work,s.scope,s.location,s.party,s.within,s.delivery,s.kind,s.railTag,s.one||s.year!==2026,railwayView()].filter(Boolean).length;
  $('filters').textContent=n?'Filters · '+n:'Filters';
}

function panelActions(c){
  const tools='<div class="section layers"><h3>Map layers</h3><button data-corridor="lobito">Explore Lobito Corridor</button><button data-act="limitArea">Select works in this view</button><p class="hint">Includes visible points and lines crossing the map window, including schematic routes. Works without locations are excluded.</p>'+
    '<div class="layerOptions">'+[['labels','Place names'],['borders','Regional borders'],['base','Transport network']].map(([key,title])=>
    '<label class="check"><input type="checkbox" data-field="'+key+'" '+(s[key]?'checked':'')+'>'+title+'</label>').join('')+'</div>'+
    precisionKey()+
    '<div class="profile-access browse"><button class="link" data-act="archive">Railway archive '+svg('M4 12h16m-6-6 6 6-6 6')+'</button>'+
    (!railwayView()?'<button class="link" data-act="railInvestments">Railway changes</button>':'')+'</div></div>';
  const items=c?relation(c)+'<div class="section"><h3>Works in this project</h3>'+shown.map(p=>'<button class="projectRow" data-id="'+p.id+'">'+esc(p.name)+'<small>'+stageSummary(p)+'</small></button>').join('')+'</div>':'';
  return tools+items;
}

function panelControls(root,c,regs,cs,ctry,sc,nPlaced,choices,keyHTML,graphic){
 const selectedType=railwayView()?'Railway':s.type;
 const available=selectedType?new Set(all.filter(p=>facilityOK(p)&&typeHit(p.type,selectedType)).map(p=>p.c[0])):null;
 const projects=cs.filter(x=>!available||available.has(x.i)||x.i===s.route);
 const geography='<div class="inline geoPair">'+
  select('region',regs.map(r=>[r,r==='World'?'All regions':r]),s.region,'World region')+
  select('country',[['','All countries'],...placesForSelect(uniq([...ctry,...(s.country?[s.country]:[])]))],s.country,'Country')+'</div>';
 const lists=field('Coverage','scope',scopeChoices);
 const projectField=field('Project','route',[[0,'All projects ('+projects.length+')'],...projects.map(x=>[x.i,x.name+' · '+x.alias])]);
 const stagesField=select('stage',[['','All stages'],...stages.map(x=>[x,label(x)])],s.stage,'Investment stage');
 const workField=select('work',[['','All works'],['New','New works'],['Upgrade','Upgrades'],['Mixed','Mixed works'],['Unclassified','Unclassified']],s.work,'New works or upgrades');
 const roles=role()&&!reviewView()?field('Group by','group',groupChoices)+field(s.view==='fund'?'Financier':'Contractor','party',[['','All participants'],...uniq(all.filter(scopeOK).flatMap(p=>vals(p))).sort().map(v=>[v,v])]):'';
 const note = !shown.length?'<div class="emptyNote"><strong>No works match these filters.</strong>'+allForCountry()+remedies()+'<button class="link" data-act="reset">Clear filters and reset map</button></div>':
 !nPlaced?'<p class="emptyNote">These works have no verified map location. <button data-page="Dataset" class="link">Read the records</button></p>':'';
 const help=railwayView()?annualRail()+railHelp():
 '<p class="legendHelp">Select a row to filter. Map numbers follow the Works or Projects switch.</p>';
 const head='<div class="panel-heading controlHead"><h2>Map filters</h2><button class="link" data-act="countryView">Country profiles '+svg('M4 12h16m-6-6 6 6-6 6')+'</button>'+
 '<button class="mobile icon-button" data-act="done" aria-label="Close filters">'+svg('M6 6l12 12M6 18 18 6')+'</button></div>';
 const limit=s.within?'<div class="scope-note">Within '+countOf(s.within.split(',').length,'selected work')+'<button class="link" data-act="release">Remove limit</button></div>':'';
 const byType=s.view==='type';
 const summary='<div class="row mapNumbers"><div class="locationSum">'+fmt(nPlaced)+' mapped'+
  (unitCount(shown)>nPlaced?' · '+fmt(unitCount(shown)-nPlaced)+' unplaced':'')+'</div><button class="link" data-page="Dataset">View records '+svg('M4 12h16m-6-6 6 6-6 6')+'</button></div>'+
  (projectsMode()?mappingChoices(shown)+'<p class="unitNote">A project can appear in several types or map groups. Totals count each project once.</p>':'')+note+layerNote(shown);
 const keys='<div class="keys '+(!byType&&!railwayView()?'long ':'')+(choices.length>7?'many':'')+'"'+
   (byType?' role="group" aria-label="Filter by infrastructure type"':'')+'>'+keyHTML+'</div>';
 const fields=appliedFilters()+geography+lists+projectField+
 (c?projectGroups(c)+sectionControls(c):'')+
 '<div class="inline">'+stagesField+workField+'</div>'+
 (railwayView()?field('Rail works','railTag',[['','All rail works'],...railTags().map(x=>[x,x])]):'')+
 '<div class="section colourOptions">'+field('Colour by','view',Object.entries(views),'view')+roles+field('Location','location',locationTypes)+field('Timeline','kind',eventKinds)+field('Delivery','delivery',deliveries)+evidenceKeys()+'</div>';
 const legend=byType?
  '<div class="typeGrid">'+graphic+keys+'</div><div class="section totals">'+summary+'</div>':
  '<div class="section totals">'+summary+(shown.length?help:'')+keys+
    (role()&&!reviewView()?'<p class="hint">Shared roles can appear in more than one count.</p>':'')+'</div>';
 root.innerHTML=head+'<div class="scroll controlScroll'+(byType?' byType':'')+'">'+typePicker('panel')+unitSwitch()+
   (byType?legend+limit+fields:limit+fields+legend)+panelActions(c)+'</div>'+
 '<div class="foot mapFoot"><button data-act="fit">Fit to results</button><button data-act="save">Copy map link</button><button class="mobile primary" data-act="done">Show map</button></div>';
 for(const el of root.querySelectorAll('select[data-field]')){
  const k=el.dataset.field;
  const active=s[k]!==defaults[k] || (k==='type'&&railwayView());
  el.classList.toggle('applied',active);
  el.title=el.getAttribute('aria-label')+' · '+(el.selectedOptions[0]?.textContent||'');
 }
 root.querySelector('.scroll').scrollTop=panelKey==='controls'?sc:0;
 panelKey='controls';
}

function bind(){
 $('milestones').onclick=showTimeKey;
 $('panel').addEventListener('pointerover',e=>{if(e.pointerType!=='mouse')return;const el=e.target.closest('.key, .projectRow');if(el?.dataset.key)emphasisGroup(el.dataset.key);if(el?.dataset.id)emphasis(el.dataset.id)});
 $('panel').addEventListener('pointerout',e=>{const el=e.target.closest('.key, .projectRow');if(el&&!el.contains(e.relatedTarget)){emphasisGroup('');emphasis('')}});
 $('panel').addEventListener('focusin',e=>{const el=e.target.closest('.key, .projectRow');if(el?.dataset.key)emphasisGroup(el.dataset.key);if(el?.dataset.id)emphasis(el.dataset.id)});
 $('panel').addEventListener('focusout',()=>{emphasisGroup('');emphasis('')});
 accessibleNav();searchKeys();$('search').oninput=search;$('search').onfocus=search;
 $('search').onkeydown=e=>{if(e.key==='Enter'||e.key==='ArrowDown'){e.preventDefault();if($('matches').hidden)return;const b=$('matches').querySelector('button');if(e.key==='Enter')b?.click();else b?.focus()}};
 document.addEventListener('keydown',e=>{if(e.key==='Escape'){if(document.querySelector('dialog[open]'))return;if(!$('matches').hidden){$('matches').hidden=true;$('search').blur()}else if(page!=='Map')show('Map');else if(s.archive){if($('stage').classList.contains('open'))closeSheet();else if(s.track)chooseTrack('');else viewRail('exit')}else if(selected&&spot.length){selected='';panel();draw();if(mobile())closeSheet()}else back()}});
 $('filters').onclick=()=>{spot=[];selected='';panel();showSheet();draw()};
 $('play').onclick=play;$('slider').oninput=e=>{stop();s.year=Number(e.target.value);selected='';spot=[];update()};
 $('period').onclick=()=>{stop();selected='';s.one=!s.one;spot=[];update()};
 $('today').onclick=()=>{stop();s.one=false;s.year=2026;selected='';spot=[];update()};
 document.addEventListener('change',e=>{
  const el=e.target,k=el.dataset.field;if(!k)return;
  const container=el.closest('#panel, #pocket');
  change(k,el.type==='checkbox'?el.checked:el.value);
  if(container&&container.offsetWidth){
   const replacement=container.querySelector('[data-field="'+k+'"]');
   replacement?.focus({preventScroll:true});
   // Keep the control in reach when a shorter list of types changes the panel height.
   if(replacement&&container.id==='panel'&&container.querySelector('.byType')&&k!=='type'){
    const box=container.querySelector('.controlScroll'), bounds=box.getBoundingClientRect();
    const rect=replacement.getBoundingClientRect();
    if(rect.top<bounds.top+3)box.scrollTop+=rect.top-bounds.top-6;
    else if(rect.bottom>bounds.bottom-3)box.scrollTop+=rect.bottom-bounds.bottom+6;
   }
  }
 });
 document.addEventListener('click',e=>{
  if(!e.target.closest('.header-search'))$('matches').hidden=true;
  const b=e.target.closest('button');if(!b)return;
  const d=b.dataset;
  if(d.nationsearch){chooseNation(d.nationsearch);return}
  if(d.act==='moreTypes'){typeMenu();return}
  if(d.act==='limitArea'){limitArea();return}
  if(d.relax){if(d.relax==='year')s.one=false;change(d.relax,defaults[d.relax]);return}
  if(d.delta){recordPage+=Number(d.delta);table();const n=document.querySelector('.dataNav');n.scrollIntoView({block:'start'});n.querySelector('button:not(:disabled)')?.focus({preventScroll:true});return}
  if(d.act==='printBrief'){printBrief();return}
  if(d.revision){s={...defaults,edition:d.revision};spot=[];selected='';show('Map');fitResults();return}
  if(d.backresults){backToRecords();return}
  if(d.countryall){s={...defaults,country:s.country,scope:s.scope,unit:s.unit};selected='';spot=[];update(true);return}
  if(d.exact){s.country=d.exact;selected='';spot=[];recordPage=0;datasetQ='';shown=all.filter(p=>match(p));dataset();return}
  if(d.register){registerView();return}
  if(d.entry||d.unpack){const c=geo.corridors.find(x=>x.code===(d.entry||d.unpack));$('atlasTool').close();if(d.entry)openProfile(c.i,'',false);else toolRows(byProject.get(c.i));return}
  if(d.historyproject||d.workhistory){historyView(d.historyproject?byProject.get(+d.historyproject):[project(d.workhistory)]);return}
  if(d.showpoints){sharedView(shown);return}
  if(d.corridor){corridorView();return}
  if(d.screens){screensView();return}
  if(d.drop){change(d.drop,defaults[d.drop]);return}
  if(d.coverage&&b.closest('#panel')){show('Overview');projectSelection=true;overview(d.coverage);return}
  if(d.collection==='projects'){projectSelection=d.use==='true';overview();return}
  if(d.unit){
   s.unit=d.unit;stop();update();
   $('panel').querySelector('[data-unit="'+s.unit+'"]').focus({preventScroll:true});return
  }
  if(d.act==='countryView'){stop();countryView(s.country);return}
  if(d.act==='countProjects'){compareProjects=!compareProjects;s.unit=compareProjects?'projects':'works';analysis();return}
  if(d.act==='toggleEU'){s.scope=s.scope==='Both'?'':'Both';if(s.route&&!scopeOK(rte(s.route))){s.route=0;s.section='';s.batch=''}spot=[];selected='';projectSelection=hasSelection();overview();return}
  if(d.act==='extra'){s={...defaults,scope:'Additional project'};selected='';spot=[];show('Map');fitResults();return}
  if(d.page){show(d.page);return}
  if(d.act==='openArchive'){s={...defaults,archive:true};selected='';spot=[];const loaded=!!map;show('Map');closeSheet();if(loaded)fitArea();archiveLink();return}
  if(d.act==='archive'){viewRail('archive');return}
  if(d.act==='exitRail'){viewRail('exit');return}
  if(d.act==='profileRail'){viewRail('profile');return}
  if(d.act==='annual'){stop();railEvents($('panel'));$('panel').querySelector('button').focus({preventScroll:true});return}
  if(d.act==='allRail'){panel();$('panel').querySelector('[data-act=annual]')?.focus({preventScroll:true});return}
  if(d.act==='railInvestments'){viewRail('investments');return}
  if(d.railRoute!==undefined){change('route',d.railRoute);return}
  if(d.track!==undefined){map.closePopup();chooseTrack(d.track);return}
  if(d.profile){openProfile(Number(d.profile),d.sec);return}
  if(d.section!==undefined){profileSection=d.section;profileYear=0;refreshProfile('[data-section="'+d.section+'"]');return}
  if(d.period!==undefined){choosePeriod(Number(d.period));return}
  if(d.locate){mapProfile(d.locate);return}
  if(d.act==='mapProfile'){mapProfile();return}
  if(d.act==='copyProfile'){save();return}
  if(d.scope){
   if(useSelection===(d.scope==='map'))return;
   useSelection=d.scope==='map';analysis();
   $('page').querySelector('[data-scope="'+d.scope+'"]').focus({preventScroll:true});return
  }
  if(d.region){change('region',d.region);return}
  if(d.route){
   if(page==='Overview'&&projectSelection){
    if(spot.length||selected)s.within=currentSelection().map(x=>x.id).join(',');
    s.route=Number(d.route);selected='';spot=[];show('Map');closeSheet();fitResults()
   }else routeOpen(Number(d.route));
   return
  }
  if(d.year){stop();s.year=Number(d.year);selected='';spot=[];update();return}
  if(d.key){
   const k=legendField();
   change(k,s[k]===d.key?'':d.key);
   if(k==='type'&&e.detail===0){
    const target=[...$('panel').querySelectorAll('[data-key]')].find(el=>el.dataset.key===d.key);
    target?.focus({preventScroll:true});
    target?.scrollIntoView({block:'nearest'});
   }
   return
  }
  if(d.id){if(page==='Dataset'&&b.closest('#rows'))rememberRecords(d.id);openProject(d.id,panelKey==='year'||!!b.closest('#matches,#rows,#page'));return}
  if(d.role){
   if(d.party&&page==='Analysis'){mapBar(d.role,d.party);return}
   if(d.person){s={...defaults,scope:s.scope,group:0}}
   selected='';spot=[];s.view=d.role;s.party=d.party||d.person;show('Map');closeSheet();fitResults();return
  }
  switch(d.act){
   case 'back':back();break;
   case 'near':zoomMembers();break;
   case 'members':panel();showSheet();$('panel').querySelector('button')?.focus({preventScroll:true});break;
   case 'minimise':closeSheet();$('stripList').focus({preventScroll:true});break;
   case 'list':selected='';panel();draw();showSheet();break;
   case 'controls':spot=[];selected='';update();showSheet();break;
   case 'done':closeSheet();break;
   case 'zoom':fit(boundsOf(project(selected)),Math.max(map.getZoom(),9));closeSheet();break;
   case 'reset':case 'clear':reset();$('resetMap').focus({preventScroll:true});break;
   case 'removeType':{
    const owner=b.closest('#pocket,#page,#panel');
    change(page==='Dataset'?'datasetType':'type','');
    owner?.querySelector('.typePicker select')?.focus({preventScroll:true});break
   }
   case 'release':change('within','');break;
   case 'fit':fitResults();closeSheet();break;
   case 'save':save();break;
   case 'export':download();break;
   case 'find':{const q=$('search').value;s={...defaults,scope:s.scope};selected='';spot=[];show('Dataset');datasetQ=q;dataset();break}
  }
 });
 window.addEventListener('hashchange',()=>{
  const params=new URLSearchParams(location.hash.slice(1));
  if(readProfile(params)){show('Profile');return}
  const name=['Overview','Analysis','Dataset','Methods'].find(n=>location.hash==='#'+n.toLowerCase());
  if(name){show(name);return}
  if(!location.hash&&page==='Profile'){show('Map');return}
  selected='';spot=[];s={...defaults};closeSheet();
  profileId=0;const pos=restore();if(openRecordsLink())return;show('Map');fitInitial(pos);if(selected)showSheet();restoreComparison();restoreTool()
 });
 let oldWidth=innerWidth;
 window.addEventListener('resize',()=>{
  const largeShift=Math.abs(oldWidth-innerWidth)>125||((oldWidth>760)!==(innerWidth>760));
  oldWidth=innerWidth;
  if(page==='Profile')profileLocator();
  if(page==='Map'){
   const home=largeShift&&!s.route&&!s.country&&!s.within&&s.region==='World'&&!selected&&!spot.length&&!s.archive&&map.getZoom()<2.6;
   map.invalidateSize({pan:false});update();if(home)fitArea()
  }
 });
}
async function start(){
 [geo,all,world,network]=window.__atlas||await Promise.all(['data/reference.json?v=a2feaa1538','data/investments.json?v=67aead87d4','assets/world.json','data/network.json'].map(async url=>{const r=await fetch(url);if(!r.ok)throw Error('Missing '+url);return r.json()}));
 geo.corridors.sort((a,b)=>a.name.localeCompare(b.name));projIndex=new Map(geo.corridors.map(c=>[c.i,c]));
 for(const p of all){
  if(!byProject.has(p.c[0]))byProject.set(p.c[0],[]);
  byProject.get(p.c[0]).push(p);
  const c=parent(p);p.euOnly=!!c.euOnly;
  p.support=p.support||'Unconfirmed';
  p.text=indexText(p);
 }
 Object.assign(colours,{[outside]:'#c07720','EU grant':'#187567','EIB finance':'#5066a2','EU support':'#426573','Guarantee':'#995230','Unconfirmed':'#90968e','Other finance':'#7b588d','Site reference':'#1f6450','Locality or area':'#4379a2','Unplaced':'#807572'});indexById=new Map(all.map(p=>[p.id,p]));
 const major=new Set(['Canada','United States of America','Brazil','Argentina','Mexico','Russia','Australia','China','India','Kazakhstan','South Africa','Algeria','Mongolia','Nigeria','Indonesia','Türkiye','Egypt','Ethiopia','Spain','Iran','Peru','Kenya','Colombia','Japan','Pakistan','Ukraine','France','Germany','Sudan','Saudi Arabia']);
 labelRows=world.countries.features.map(f=>f.properties).filter(a=>a.NAME&&a.LABEL_Y&&a.LABEL_X&&a.NAME!=='Antarctica').map(a=>({name:a.NAME==='United States of America'?'United States':a.NAME,xy:[a.LABEL_X,a.LABEL_Y],country:true,min:major.has(a.NAME)?1.05:3.7})).sort((a,b)=>a.min-b.min);
  fnames=uniq(all.flatMap(p=>[...p.fund,...p.build].flatMap(a=>a.slice(0,3)).concat(reviewModes.map(v=>p[v])))).filter(x=>!Object.hasOwn(colours,x)).sort();
 indexShared();const pos=restore();bind();
 const landing=['Overview','Analysis','Dataset','Methods'].find(n=>location.hash==='#'+n.toLowerCase());
 if(!profileId&&!landing&&openRecordsLink())return;
 if(!profileId&&!landing){initMap();update();fitInitial(pos);boot=false;draw();if(selected)showSheet()}
 if(profileId)show('Profile');
 else if(landing)show(landing);
 if(page==='Map'){restoreComparison();restoreTool()}
 document.fonts?.ready.then(()=>{if(page==='Map')draw();else if(page==='Profile')profileLocator()});
}
const palette={Power:'#b5790e',Grid:'#bb4a36',Digital:'#7443aa',Water:'#16819d',Waste:'#788325',Industry:'#53667a',Health:'#c7395d',Education:'#18755e',Environment:'#43822c',Other:'#6f6a64',Airport:'#31588f','Urban transit':'#8c5178',Planned:'#82918f',Preparation:'#35778d','Council flagship':'#267565','Additional project':'#bd6f26',Place:'#287567',Route:'#285d92',Unmapped:'#85847a'};
Object.assign(colours,palette);
const extraSigns={Power:'M14 2 4 14h7l-1 8 10-13h-7z',Grid:'M6 22 12 2l6 20M5 8h14M3 14h18M7 21l9-7M17 21l-9-7M5 8v3m14-3v3',Digital:'M2 8q10-9 20 0M5 12q7-6 14 0M8 16q4-3 8 0M12 20h.1',Water:'M12 2C10 6 4 11 4 15a8 8 0 0 0 16 0c0-4-6-9-8-13M8 15q0 3 3 3',Waste:'M4 6h16M6 6l1 15h10l1-15M10 6V3h4v3M10 10v7m4-7v7',Industry:'M3 21V10l7-5v6l7-5v5h1V3h3v18zM7 16h1m4 0h1m4 0h1',Health:'M9 3h6v6h6v6h-6v6H9v-6H3V9h6z',Education:'M2 9l10-6 10 6-10 5zM6 12v5q6 5 12 0v-5M22 9v8',Environment:'M4 18C1 7 11 6 21 3c0 12-4 18-14 16M3 22l12-12',Other:'M12 2 22 12 12 22 2 12z',Airport:'M12 2v20M3 14l9-7 9 7M8 21l4-3 4 3','Urban transit':'M5 4Q12 1 19 4v13H5zM5 11h14M8 14h.1M16 14h.1M9 17l-3 5M15 17l3 5'};
for(const [k,d] of Object.entries(extraSigns))signs[k]='<path d="'+d+'"/>';
let network,globalNetworkCache='',labelRows=[],indexById,projIndex;
const regionLabels={'World':'World','Africa':'Africa','Asia & Pacific':'Asia-Pacific','Latin America & Caribbean':'Americas','Western Balkans & Türkiye':'W. Balkans + Türkiye','Eastern Neighbourhood':'Eastern neighbours','Southern Neighbourhood':'S. neighbours','Other regions':'Other'};
const showRegion=k=>regionLabels[k]||k;
const mapOnly=()=>shown.filter(p=>p.xy.length);
const parent=p=>rte(p.c[0]);
const filterCountries=(c)=>!s.country||c.countryList.includes(s.country);
const filterRegion=(c)=>s.region==='World'||s.region===c.region;
function optionsForRegions(){
 return ['World',...Object.keys(regionLabels).filter(r=>r!=='World'&&geo.corridors.some(c=>c.region===r))];
}
function networkDraw(z){
 const visibleBox=map.getBounds(), b=visibleBox.pad(.38),box='context';
 const key=[box,s.base,s.borders,s.archive,railwayView(),z].join(':');
 if(key===globalNetworkCache&&backgroundBox?.contains(visibleBox))return;
 backgroundBox=b;
 globalNetworkCache=key;under.clearLayers();
 if(s.borders&&z>=4.9&&!s.archive&&network.admin){
  const paths=contextLines('admin',b);
  if(paths.length)L.polyline(paths,{weight:z<6?.72:1.0,color:'#91a99f',opacity:z<6?.42:.57,interactive:false,dashArray:'4 4',smoothFactor:1.15}).addTo(under);
 }
 if(!s.archive&&(!s.base||z<3.6))return;
 const [w,t,e,n]=[b.getWest(),b.getSouth(),b.getEast(),b.getNorth()];
 for(const k of (s.archive||railwayView()?['railroads']:['roads','railroads'])){
  const isRail=k==='railroads',lines=contextLines(k,b);
  if(!isRail&&z>=3.6)lines.push(...contextLines('tradeRoads',b));
  if(!lines.length)continue;
  const layer=L.polyline(lines,{color:isRail?'#547180':'#99aca2',weight:s.archive?(z<4?.82:z<6?1.4:2.6):(z<4.55?.95:z<5.3?1.55:z<7?2.12:2.95),interactive:s.archive,opacity:s.archive?.76:z<4.55?.45:z<5.3?.61:isRail?.68:.79,dashArray:!s.archive&&isRail?'4 4':null,smoothFactor:1.2}).addTo(under);
  if(s.archive)layer.bindTooltip('Reference railway · service unverified',{sticky:true});
 }
 if(!s.archive&&!railwayView()&&z>=5)for(let [name,x,y] of network.ports)if(x>=w&&x<=e&&y>=t&&y<=n)L.circleMarker([y,x],{radius:3.4,weight:1.2,fillColor:'white',fillOpacity:1,color:'#426b5f'}).addTo(under).bindTooltip(esc(name)+' · Reference port');
}
function fitArea(){
 if(s.country&&!s.route&&!s.archive&&focusNation(s.country))return;
 if(!s.route&&!s.country&&s.region==='World')return fit([[-176,-53],[178,70]],5);
 const cs=corridors().filter(c=>filterCountries(c)&&scopeOK(c)),pts=all.filter(p=>cs.includes(parent(p))&&facilityOK(p)&&(!s.section||p.secs.includes(s.section))).flatMap(boundsOf);
 if(pts.length)return fit(pts,s.route&&pts.some(p=>p[0]!==pts[0][0]||p[1]!==pts[0][1])?12:7.75);
 const places=world.countries.features.map(f=>f.properties).filter(a=>cs.some(c=>c.countryList.some(q=>[a.NAME,a.ADMIN,a.NAME_LONG].includes(q)))).map(a=>[a.LABEL_X,a.LABEL_Y]).filter(p=>p.every(Number.isFinite));
 if(places.length)return fit(places,4);
 fit([[-176,-53],[178,70]],5)
}
function railPanel(root,cs,regs,sc){
 root.innerHTML='<div class="panel-heading"><h2>Railway network</h2><button class="link" data-act="exitRail">Back</button>'+mobileClose+'</div><div class="scroll"><p class="hint">Natural Earth reference alignments. Track geometry and service are unverified. These lines are excluded from investment totals.</p>'+field('Region','region',regs.map(r=>[r,r]))+'<div class="section"><h3>Railway investments</h3>'+cs.filter(c=>profileRecords(c).some(p=>p.rail)).map(c=>'<button class="projectRow" data-route="'+c.i+'">'+esc(c.name)+'<small>'+esc(c.alias)+'</small></button>').join('')+'</div></div><div class="foot"><button data-act="exitRail">Exit archive</button><button data-act="railInvestments" class="primary">Railway change</button></div>'
}
function eventTitle(e){return e[4]==='history'?'Project history · '+label(e[1]):e[4]==='list'?'Flagship listing':e[4]==='review'?'Review · '+label(e[1]):e[4]==='observation'?'Status report · '+label(e[1]):e[4]==='milestone'?'Milestone · '+label(e[1]):label(e[1])}
function eventBody(e){return '<div class="stageDot"><strong>'+tag(e[1])+e[0]+' · '+esc(eventTitle(e))+'</strong><p>'+esc(e[2])+' '+(e[3]?link(['Source',e[3]]):'')+'</p></div>'}
function fundNote(c){return c.money.length?'<div class="section"><h3>Project-wide figures</h3>'+c.money.map(s=>'<p class="hint">'+esc(s)+'</p>').join('')+'<p class="hint">Shared across the project. Figures may overlap.</p></div>':''}
function relation(c){return c.related&&rte(c.related)?'<div class="section"><h3>Related project</h3><button class="link" data-profile="'+c.related+'">'+esc(rte(c.related).name)+'</button></div>':''}
function overview(firstCoverage=''){
 const through=projectSelection?s.year:2026;
 const eligible=projectSelection?currentSelection():all.filter(scopeOK), subset=new Set(eligible);
 const entries=geo.corridors.filter(scopeOK).map(c=>({c,rows:profileRecords(c).filter(p=>subset.has(p))})).filter(x=>x.rows.length);
 const covered=eligible.filter(p=>p.xy.length),extras=entries.filter(x=>!x.c.listed&&!x.c.euOnly);
 $('page').innerHTML='<div class="pagetop"><div><h2>Project profiles</h2><p>'+esc(scopeName())+' · Select a project for its investments, locations and evidence.</p></div><div class="action"><button data-page="Methods">Sources &amp; method</button><button data-page="Map" class="primary">Return to map</button></div></div>'+
 scopeTools(projectSelection,'projects')+stats([[entries.length,'Projects'],[extras.length,'Beyond the 2026 list'],[eligible.length,'Investments'],[covered.length,'Mapped'],[eligible.length-covered.length,'Location unresolved'],[new Set(eligible.flatMap(p=>p.sources.map(s=>s[1]))).size,'Source links']])+
 '<div class="action"><button data-act="countryView">Country profiles</button><button data-corridor="lobito">Lobito Corridor</button><button data-register="1">Initiative register</button><button data-act="toggleEU">'+(s.scope==='Both'?'Global Gateway only':'Show both layers')+'</button></div>'+layerNote(eligible)+'<div class="action">'+projectFilter(entries,through)+'<input id="indexQ"   type="search" placeholder="Find a project or place" aria-label="Find a project or place"><button id="extraOnly" aria-pressed="false">Beyond the 2026 list</button></div>'+mappingChoices(eligible)+'<div id="byRegion" class="overview"></div>';
 function render(){
  const q=$('indexQ').value, found=entries.filter(({c,rows})=>(!$('deliveryStatus').value||deliveryGroup(byProject.get(c.i),through)===$('deliveryStatus').value)&&($('extraOnly').ariaPressed!=='true'||(!c.listed&&!c.euOnly))&&(!coverageKey||locationGroup(rows)===coverageKey)&&rows.some(p=>matches(p,q)));
  $('byRegion').innerHTML=optionsForRegions().slice(1).map(r=>{
   const a=found.filter(e=>e.c.region===r);if(!a.length)return '';
   return '<div class="section"><h3>'+esc(r)+' · '+a.length+'</h3>'+a.map(({c,rows})=>'<div class="route"><small>'+esc(c.code)+'</small><div><button class="link" data-profile="'+c.i+'">'+esc(c.name)+'</button><small>'+esc(c.alias)+' · '+countOf(rows.length,'work')+' · '+resultText[deliveryGroup(byProject.get(c.i),through)]+(c.euOnly?' · EU support only':c.listed?'':' · Beyond list')+'</small></div><button class="quiet" data-route="'+c.i+'">'+(rows.some(p=>p.xy.length)?'Map':'View')+'</button></div>').join('')+'</div>'
  }).join('')||'<p>No matching projects.</p>'
 }
 let coverageKey=firstCoverage;
 $('page').querySelectorAll('[data-coverage]').forEach(b=>{
  b.ariaPressed=String(coverageKey===b.dataset.coverage);
  b.onclick=()=>{coverageKey=coverageKey===b.dataset.coverage?'':b.dataset.coverage;
  $('page').querySelectorAll('[data-coverage]').forEach(v=>v.ariaPressed=String(v.dataset.coverage===coverageKey));render()}
 });
 $('deliveryStatus').onchange=render;$('indexQ').oninput=render;for(const id of ['extraOnly'])$(id).onclick=()=>{$(id).ariaPressed=$(id).ariaPressed==='true'?'false':'true';render()};render()
}
function download(){
 const data=[['investment_id','project_id','eu_initiative_id','project','investment','countries','region','source_group','policy_area','type','works','through_year','stage','stage_evidence','latest_record','reported_events','event_selection','delivery_evidence','site_group','operator_id','location_quality','updated_in_stages','financing_evidence','evidence_scope','financing_instrument','finance_reference','delivery_contract','contract_reference','finance_review','event_scope','financier_scope','contractor_scope','financiers','contractors','investment_amounts','project_wide_figures_do_not_sum','location','basis','coordinates_lon_lat','notes','sources']];
 for(const p of tableRows()){
  const c=parent(p),{highest,latest}=evidenceAt(p);
  data.push([p.id,c.code,c.euid,c.name,p.name,p.country,c.region,c.designation,c.sector,p.type,p.work,s.year,highest[1],highest[4]||highest[0],latest[0],historyRows(p).map(e=>e[0]+' '+eventTitle(e)+' · '+e[2]).join(' | '),historyScope(),completionLabel(p,s.year),p.group,p.operatorId,p.tier,[...p.revisions,...p.edition79].join(' | '),p.support,p.supportScope,p.financeInstrument||'',p.financeReference||'',p.buildRole||'',p.buildReference||'',p.financeReview||'',p.eventScope||'',p.fundScope,p.buildScope,...['fund','build'].map(k=>p[k].map(a=>a[0]).join(' | ')),p.money.join(' | '),c.money.join(' | '),p.loc,p.basis,JSON.stringify(p.xy),p.note,p.sources.map(a=>a[1]).join(' | ')])
 }
 exportData('Global_Gateway_works_'+rng()+($('fullHistory').checked?'_full_history':'')+'.csv',data)
}
function exportData(name,data){
 const csv=data.map(row=>row.map(v=>'"'+String(v??'').replace(/"/g,'""')+'"').join(',')).join('\r\n'),url=URL.createObjectURL(new Blob(['\ufeff'+csv],{type:'text/csv;charset=utf-8'}));
 const a=document.createElement('a');a.href=url;a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),2000)
}
function missingList(un){
 const placed=new Set(all.filter(p=>p.xy.length&&scopeOK(p)).map(p=>p.c[0]));
 return [false,true].map(partial=>{
  const rows=un.filter(p=>placed.has(p.c[0])===partial);
  if(!rows.length)return '';
  return '<details class="gap-index"><summary>'+countOf(uniqueParents(rows),'project')+(partial?' with partial coverage':' without a mapped work')+' · '+countOf(rows.length,'work')+' awaiting locations</summary>'+
   uniq(rows.map(parent)).sort((a,b)=>a.name.localeCompare(b.name)).map(c=>'<div class="section"><button class="link" data-profile="'+c.i+'">'+esc(c.name)+'</button>'+rows.filter(p=>p.c[0]===c.i).map(p=>'<button data-id="'+p.id+'">'+esc(p.name)+' · '+esc(p.basis)+'</button>').join('')+'</div>').join('')+'</details>'
 }).join('')
}
const periodOK=(e,y=s.year,one=s.one)=>one?e[0]===y:e[0]>=2021&&e[0]<=y;
function historyRows(p){return $('fullHistory')?.checked?[...p.prior,...p.events]:p.events.filter(e=>periodOK(e)&&eventOK(e))}
function historyScope(){return $('fullHistory')?.checked?'Full history, including entries outside the filter':rng()+' · '+kindName(s.kind)}
function csvScope(){$('exportScope').textContent='History · '+historyScope()}
function groupedProjects(rows){
 const groups=new Map();
 for(const p of rows){
  const c=parent(p);
  if(!groups.has(c))groups.set(c,[]);
  groups.get(c).push(p)
 }
 return [...groups]
}
function downloadProjects(){
 const data=[['project_id','eu_initiative_id','project','source_group','countries_in_selection','region','types_in_selection','matching_works','mapped_matching_works','unplaced_matching_works','all_project_works','period','evidence_filter','highest_stages_of_matching_works','matched_work_ids','whole_project_delivery','project_finance_do_not_sum','project_source']];
 for(const [c,rows] of groupedProjects(tableRows())){
  const mapped=rows.filter(p=>p.xy.length).length,join=x=>uniq(x).sort().join(' | ');
  data.push([c.code,c.euid,c.name,c.designation,join(rows.flatMap(p=>p.country.split(' · '))),c.region,join(rows.map(p=>typeTitle(p.type))),rows.length,mapped,rows.length-mapped,c.secs.length,rng(),kindName(s.kind),join(rows.map(stage)),rows.map(p=>p.id).join(' | '),resultText[deliveryGroup(byProject.get(c.i),s.year)],c.money.join(' | '),c.src[1]])
 }
 exportData('Global_Gateway_projects_'+rng()+'.csv',data)
}

const deliveries=[['','All delivery evidence'],['year','Opened or completed in year'],['by','Reported complete by year'],['undated','Complete · date unknown'],['pending','No completion reported']];
const deliveryName=k=>deliveries.find(v=>v[0]===k)?.[1]||'';
function datedCompletion(p,year){
 return p.events.find(e=>e[0]<=year&&e[1]==='Completed'&&e[4]==='milestone')
}
function delivered(p,y){return p.events.some(e=>e[0]<=y&&e[1]==='Completed')}
function deliveryOK(p,y=s.year){
 if(!s.delivery)return true;
 if(s.delivery==='pending')return !delivered(p,y);
 if(s.delivery==='year')return datedCompletion(p,y)?.[0]===y;
 return delivered(p,y)&&(s.delivery!=='undated'||!datedCompletion(p,y))
}
function completionLabel(p,y){
 const e=datedCompletion(p,y);
 return e?'Opening or completion · '+e[0]:delivered(p,y)?'Reported complete · date unknown':'No completion reported'
}
function deliveryGroup(rows,y){
 const n=rows.filter(p=>delivered(p,y)).length;
 return !n?'none':n===rows.length?'all':'some'
}
const resultText={all:'All recorded works reported complete',some:'Some works reported complete',none:'No completion reported'};
function projectProgress(c,y){
 const a=byProject.get(c.i),d=a.filter(p=>delivered(p,y)).length,t=a.filter(p=>datedCompletion(p,y)).length;
 return '<div class="deliveryText"><b>'+resultText[deliveryGroup(a,y)]+'</b> · '+fmt(d)+' of '+countOf(a.length,'work')+' by '+y+' · '+fmt(t)+' with a dated opening or completion</div>'
}
function projectFilter(entries,y){
 const totals={all:0,some:0,none:0};
 for(const {c}of entries)totals[deliveryGroup(byProject.get(c.i),y)]++;
 return '<label class="projChooser">Delivery by '+y+'<select id="deliveryStatus" aria-label="Project delivery"><option value="">All projects</option>'+['all','some','none'].map(k=>'<option value="'+k+'">'+resultText[k]+' ('+totals[k]+')</option>').join('')+'</select></label>'
}
function deliveryReport(rows,through){
 const complete=rows.filter(p=>delivered(p,through)),inYear=complete.filter(p=>datedCompletion(p,through)?.[0]===through).length;
 const dated=complete.filter(p=>datedCompletion(p,through)).length;
 return '<div class="deliveryBox"><strong>Delivery through '+through+'</strong><div><span>'+fmt(inYear)+' opened or completed in '+through+'</span><span>'+fmt(dated)+' with dated delivery by '+through+'</span><span>'+fmt(complete.length-dated)+' complete, date unknown</span></div><small>These figures count works. Report dates and programme listings alone cannot establish when an asset opened.</small></div>'
}
function deliveryButtons(){
 const t=[['year','Opened or completed in '+s.year],['by','Reported complete by '+s.year]];
 return '<div class="deliveryBtns">'+t.map(([k,a])=>'<button data-delivery="'+k+'" aria-pressed="'+(s.delivery===k)+'">'+a+'</button>').join('')+'</div>'
}

// Compare unique works. An international work belongs to every named column but occurs once in the union.
const regionOnly=new Set(['Neighbourhood','West and Central Africa']);
function placesForSelect(names){
 const opts=a=>a.map(n=>[n,regionOnly.has(n)?'Regional · '+n:n]);
 return opts(names.filter(n=>!regionOnly.has(n))).concat(opts(names.filter(n=>regionOnly.has(n))))
}
const hitsPlace=(p,names)=>p.country.split(' · ').some(n=>names.includes(n));
function compareState(active){
 const state=active?{...s}:{...defaults,scope:s.scope,unit:s.unit};
 if(active&&(selected||spot.length))state.within=currentSelection().map(p=>p.id).join(',');
 state.country='';state.archive=false;
 return state
}
function comparisonData(active){
 const old=s;
 try{s=compareState(active);return all.filter(p=>match(p))}finally{s=old}
}
function linkComparison(names,active){
 const params=new URLSearchParams(),state=compareState(active);
 for(const k in defaults)if(state[k]!==defaults[k])params.set(k,k==='within'?encodeSelection(state[k]):state[k]);
 params.set('compare',names.join('|'));params.set('filtered',active?'1':'0');
 return location.href.split('#')[0]+'#'+params
}
function comparePlaces(names=[],active=false,focus=''){
 const dlg=$('countrySheet');
 if(!dlg){countryView();return comparePlaces(names,active,focus)}
 stop();
 const list=comparisonData(active),year=active?s.year:2026;
 const options=uniq(all.filter(scopeOK).flatMap(p=>p.country.split(' · '))).filter(n=>!regionOnly.has(n)).sort((a,b)=>a.localeCompare(b));
 names=uniq(names).filter(n=>options.includes(n)).slice(0,3);
 dlg.classList.add('compareMode');
 const columns=names.map(n=>list.filter(p=>hitsPlace(p,[n])));
 const union=list.filter(p=>hitsPlace(p,names)),groups=[...columns,union];
 const data=[],rows=[];
 const button=(label,set,value,cl='')=>{
  const id=data.push({label,set})-1;
  return '<button class="metric '+cl+'" data-cset="'+id+'" '+(!set.length?'disabled':'')+' title="'+esc(label)+'" aria-label="'+esc(label+' · '+value)+'">'+esc(value)+'</button>'
 };
 const metric=(label,filter=()=>true,val=a=>fmt(a.length),tone='')=>{
  rows.push('<tr><th scope="row">'+label+'</th>'+groups.map((g,i)=>{
   const a=g.filter(filter);
   return '<td>'+button((names[i]||'Combined')+' · '+label,a,val(a,g),tone)+'</td>'
  }).join('')+'</tr>')
 };
 const rule=label=>rows.push('<tr class="compSub"><th colspan="'+(groups.length+1)+'">'+label+'</th></tr>');
 metric('Projects',undefined,a=>fmt(uniqueParents(a)));metric('Works');
 metric('Mapped',p=>p.xy.length,(a,g)=>fmt(a.length)+' · '+(g.length?Math.round(a.length*100/g.length):0)+'%');
 metric('Unplaced',p=>!p.xy.length);
 rule('Delivery evidence · works by '+year);
 metric('Dated completion',p=>datedCompletion(p,year));metric('Complete, date unknown',p=>delivered(p,year)&&!datedCompletion(p,year));metric('No completion reported',p=>!delivered(p,year));
 rule('Evidence · works');
 metric('Work-specific finance',p=>p.supportScope==='Works');
 metric('Programme finance',p=>p.supportScope==='Programme');
 metric('Finance unconfirmed',p=>p.support==='Unconfirmed');
 metric('Contractor named',p=>p.build.length);
 rule('Infrastructure · '+(projectsMode()?'distinct projects per type':'works'));
 for(const [k] of mapRank(union,'type'))metric(typeTitle(k),p=>p.type===k,a=>fmt(unitCount(a)));
 const table='<div class="compareTable" tabindex="0" role="region" aria-label="Country comparison. Scroll sideways on small screens."><table><thead><tr><th scope="col">Selection</th>'+[...names,'Combined'].map(q=>'<th scope="col">'+esc(q)+'</th>').join('')+'</tr></thead><tbody>'+rows.join('')+'</tbody></table></div>';
 const leaders=columns.map((g,i)=>'<div><b>'+esc(names[i])+'</b>'+groupedProjects(g).sort((a,b)=>b[1].length-a[1].length||a[0].name.localeCompare(b[0].name)).slice(0,3).map(([c,r])=>button(names[i]+' · '+c.name,r,c.name+' · '+countOf(r.length,'work'),'leader')).join('')+'</div>').join('');
 const selectors=[0,1,2].map(i=>'<select aria-label="Country '+(i+1)+'" id="slot'+i+'"><option value="">'+(i?'Add a country':'Choose a country')+'</option>'+options.filter(n=>!names.includes(n)||names[i]===n).map(n=>'<option '+(names[i]===n?'selected':'')+'>'+esc(n)+'</option>').join('')+'</select>').join('');
 dlg.innerHTML='<div class="countryHead"><small>'+esc(scopeName())+' · '+(active?rng():'2021–2026')+'</small><button aria-label="Close comparison" id="closeCountry">×</button></div><div class="compHeader"><h2>Compare countries</h2><button id="solo">Single profile</button></div>'+
 '<div class="compScope"><button id="wholeSet" aria-pressed="'+!active+'">Full layer</button><button id="filterSet" aria-pressed="'+active+'">Map filters</button><span>'+(active?'Keeps other filters while comparing countries.':'Choose up to three countries or territories.')+'</span></div>'+
 '<div class="compSelect">'+selectors+'</div>'+
 (names.length?'<div class="compBar"><span id="unionCount">'+countOf(uniqueParents(union),'project')+' · '+countOf(union.length,'work')+'</span><button id="briefComp">Two-page brief</button><button id="compareCSV">CSV</button><button id="shareComp">Copy comparison link</button>'+button('Combined works',union,'View records','combined')+'</div><p class="hint">Combined counts each work and project once. Select a figure to inspect the records. Only named countries and territories enter this comparison.</p>'+table+
 '<h3 class="rankTitle">Largest programmes by recorded works</h3><div class="leaderGrid">'+leaders+'</div>':'<p class="hint">'+(options.length?'Choose a country above to start.':'No named countries in this selection. Try the full layer.')+'</p>')+
 '<div class="compResults" hidden></div>';
 const el=sel=>dlg.querySelector(sel);
 el('#closeCountry').onclick=()=>dlg.close();
 if(el('#briefComp')){el('#briefComp').disabled=!union.length;el('#briefComp').onclick=()=>reportView(union,names,year,false,active)}
 if(el('#compareCSV'))el('#compareCSV').onclick=()=>comparisonExport(names,groups,year,active);
 el('#solo').onclick=()=>countryView(names[0]||'',false);
 el('#wholeSet').onclick=()=>comparePlaces(names,false,'wholeSet');
 el('#filterSet').onclick=()=>comparePlaces(names,true,'filterSet');
 dlg.querySelectorAll('.compSelect select').forEach((input,i)=>input.onchange=()=>{
  const next=names.slice();next[i]=input.value;comparePlaces(next.filter(Boolean),active,input.id)
 });
 if(names.length){
  el('#shareComp').onclick=async()=>{
   const address=linkComparison(names,active);
   try{await navigator.clipboard.writeText(address);el('#shareComp').textContent='Link copied'}catch{prompt('Copy comparison link',address)}
  };
  dlg.querySelectorAll('[data-cset]').forEach(btn=>btn.onclick=()=>{
   const item=data[+btn.dataset.cset],block=el('.compResults');
   const groups=groupedProjects(item.set);
   block.hidden=false;
   block.innerHTML='<div class="compBar"><b tabindex="-1">'+esc(item.label)+' · '+countOf(item.set.length,'work')+'</b><button id="compData">Data</button><button class="primary" id="compMap">View map</button><button id="closeRecords">Back</button></div>'+
    groups.map(([c,a])=>'<details><summary>'+esc(c.name)+' · '+countOf(a.length,'work')+'</summary>'+a.map(p=>'<button class="workLink" data-one="'+p.id+'">'+esc(p.name)+'<small>'+esc(p.country)+' · '+esc(locationLabel(p))+'</small></button>').join('')+'</details>').join('');
   function apply(pageTo,one){
    const base=compareState(active);
    s={...base,within:item.set.map(p=>p.id).join(',')};selected=one||'';spot=[];datasetQ='';dlg.close();show(pageTo);
    if(pageTo==='Map'){fitResults();if(one){openProject(one,true)}else closeSheet()}
   }
   el('#compMap').onclick=()=>apply('Map');el('#compData').onclick=()=>apply('Dataset');
   block.querySelectorAll('[data-one]').forEach(b=>b.onclick=()=>apply('Map',b.dataset.one));
   el('#closeRecords').onclick=()=>{block.hidden=true;btn.focus()};
   block.querySelector('b').focus({preventScroll:true});block.scrollIntoView({block:'start'})
  })
 }
 if(!dlg.open)dlg.showModal();
 dlg.onscroll=null;dlg.scrollTop=0;
 if(focus)el('#'+focus)?.focus({preventScroll:true})
}
function restoreComparison(){
 const q=new URLSearchParams(location.hash.slice(1));
 if(q.has('compare'))comparePlaces(q.get('compare').split('|'),q.get('filtered')==='1')
}

function locationGroup(rows){
 const some=rows.some(p=>p.xy.length);
 return some?(rows.every(p=>p.xy.length)?'full':'partial'):'none'
}
function mappingChoices(rows){
 const counts={full:0,partial:0,none:0};
 for(const [,a]of groupedProjects(rows))counts[locationGroup(a)]++;
 return '<div class="mapBreakdown" aria-label="Project mapping in this selection">'+[['full','All mapped'],['partial','Partly'],['none','None']].map(([k,v])=>'<button data-coverage="'+k+'" aria-pressed="false" '+(!counts[k]?'disabled':'')+'><strong>'+fmt(counts[k])+'</strong> '+v+'</button>').join('')+'</div>'
}
function missingInCountry(rows){
 const a=rows.filter(p=>!p.xy.length);
 if(!a.length)return '';
 return '<details class="unplacedList"><summary>'+countOf(a.length,'work')+' without a map reference</summary><p class="hint">These works remain in the register. Open one to read its location evidence.</p>'+a.map(p=>'<button class="workLink" data-missing="'+esc(p.id)+'">'+esc(p.name)+'<small>'+esc(p.country)+' · '+esc(p.basis)+'</small></button>').join('')+'</details>'
}

let sharedPoints=new Map();
const pointKey=p=>p.xy.length===1?p.xy[0].join(','):'';
function indexShared(){
 for(const p of all){
  const k=pointKey(p);if(!k)continue;
  if(!sharedPoints.has(k))sharedPoints.set(k,[]);
  sharedPoints.get(k).push(p)
 }
}
function sharedHere(p){return (sharedPoints.get(pointKey(p))||[]).filter(scopeOK)}
function sharedHint(p){
 const a=sharedHere(p);
 return a.length>1?'<div class="geoHint">Shared reference · '+countOf(a.length,'work')+' in this layer</div>':''
}
function sharedSummary(a){
 const counts=new Map();
 for(const p of a){const k=pointKey(p);if(k)counts.set(k,(counts.get(k)||0)+1)}
 const share=[...counts.values()].filter(n=>n>1);
 return !share.length?'':'<p class="sharedMsg">'+countOf(share.reduce((a,b)=>a+b,0),'work')+' share '+countOf(share.length,'reference point')+'. Markers may represent the same locality or facility. Spokes separate the symbols for reading.</p><button class="link" data-showpoints="1">Browse shared locations</button>'
}
function relatedSites(p){
 const a=sharedHere(p);
 if(a.length<2)return '';
 return '<details class="unplacedList"><summary>'+countOf(a.length,'work')+' at this map reference</summary><p class="hint">All works in this layer sharing the same point. Nearby symbols may be spread apart for clarity.</p>'+a.filter(x=>x!==p).map(x=>'<button class="workLink" data-id="'+esc(x.id)+'">'+esc(x.name)+'<small>'+esc(x.loc)+' · '+esc(x.basis)+'</small></button>').join('')+'</details>'
}

function registerFor(rows){
 const keys=new Set(rows.flatMap(p=>[...(p.financeReference||'').split(' | '),p.buildReference]).filter(Boolean));
 return [geo.instruments[0],...geo.instruments.slice(1).filter(r=>keys.has(r[0]))]
}
function contractCoverage(rows){
 const arr=rows.filter(p=>p.build.length);
 const scope=arr.filter(p=>p.buildScope==='Works').length;
 const packages=registerFor(rows).slice(1),count=packages.length;
 const awards=packages.filter(r=>r[3]==='Delivery contract').length;
 return '<div class="contractStrip"><div><strong>Contractors named for '+fmt(arr.length)+' of '+countOf(rows.length,'work')+'</strong><span>'+countOf(uniqueParents(arr),'project')+' represented · '+fmt(scope)+' work-specific · '+fmt(arr.length-scope)+' programme-wide</span><span>'+countOf(awards,'delivery package')+' in the reviewed packages · shared contracts count once</span></div>'+
  (count?'<button id="reviewCSV">Download reviewed packages ('+count+')</button>':'')+'<small>A single award can cover many works. Use Projects for a comparison less affected by large programmes. Rankings count records involving a participant. They do not measure spending. The package register covers the last two research rounds and lists shared awards once. One Gambian solar programme covers 915 installations under four awards.</small></div>'
}
function orderRef(p){
 if(!p.buildReference&&!p.financeReference)return '';
 const regs=registerFor([p]),k=regs[0];
 return regs.slice(1).map(row=>{
  const r=Object.fromEntries(k.map((key,i)=>[key,row[i]]));
  return '<details class="registerInfo"><summary>'+esc(r.instrument_or_contract||r.role)+'</summary><div>'+esc(r.participants)+' · '+esc(r.reported_date)+'</div><p>'+esc(r.assessment)+'</p><small>'+esc(r.identifier)+' · '+esc(label(r.scope))+'</small><div>'+String(r.source_urls).split(' | ').filter(s=>/^https?:/.test(s)).map((s,i)=>link(['Source '+(i+1),s])).join(' · ')+'</div></details>'
 }).join('')
}

function geoFeatures(rows){
 const features=[];
 for(const p of rows){
  if(!p.xy.length)continue;
  const c=parent(p),parts=fragments(p);
  const geometry=p.xy.length===1?{type:'Point',coordinates:p.xy[0]}:
   parts.length>1?{type:'MultiLineString',coordinates:parts}:{type:'LineString',coordinates:p.xy};
  const properties={
   work_id:p.id,project_id:c.code,project:c.name,work:p.name,countries:p.country,region:c.region,coverage:c.designation,
   type:typeTitle(p.type),work_type:p.work,location:p.loc,precision:locationLabel(p),location_basis:p.basis,route_character:routeClass(p),reference_tier:p.tier,shared_point_count:pointKey(p)?sharedHere(p).length:null,updated_in_stages:[...p.revisions,...p.edition79],
   stage:stage(p),period:String(rng()),evidence_filter:kindName(s.kind),delivery_evidence:completionLabel(p,s.year),
   finance:p.support,finance_scope:p.supportScope,finance_reference:p.financeReference||'',contract_reference:p.buildReference||'',
   notes:p.note,sources:p.sources.map(x=>x[1]).join(' | '),profile:'https://lamarque-mapping.github.io/EU-Global-Gateway/#profile='+c.i
  };
  features.push({type:'Feature',id:p.id,geometry,properties})
 }
 return {type:'FeatureCollection',features}
}
function saveGeo(rows,name){
 const fc=geoFeatures(Array.isArray(rows)?rows:tableRows());
 if(!fc.features.length){notify('No mapped works in this selection');return}
 const a=document.createElement('a');
 const url=URL.createObjectURL(new Blob([JSON.stringify(fc)],{type:'application/geo+json;charset=utf-8'}));
 a.href=url;a.download=name||'Global_Gateway_mapped_works_'+rng()+'.geojson';
 document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),2000)
}

let highlightedName='',nationalLayers=new Map(),countryNames=[],countriesShowing=new Set();
const landNormal={color:'#bccdc5',weight:.88,fillColor:'#f8f9f6',fillOpacity:1};
function landStyle(n){
 return n===s.country&&n?{color:'#408577',fillColor:'#e0eee6',weight:1.75,fillOpacity:1}:landNormal
}
function countryTint(){
 const active=uniq(all.filter(scopeOK).flatMap(p=>p.country.split(' · ')));
 countriesShowing=new Set(s.archive?[]:active);
 if(highlightedName!==s.country){nationalLayers.get(highlightedName)?.setStyle(landNormal);highlightedName=s.country;nationalLayers.get(s.country)?.setStyle(landStyle(s.country))}
}
function chooseNation(name){
 stop();closeSheet();selected='';spot=[];
 s={...s,country:name,archive:false,track:''};
 show('Map');focusNation(name)||fitArea();if(!shown.length&&mobile())showSheet()
}
function makeCountries(){
 const aliases={'Dem. Rep. Congo':'DR Congo','Democratic Republic of the Congo':'DR Congo','Turkey':'Türkiye','São Tomé and Principe':'São Tomé and Príncipe','Sao Tome and Principe':'São Tomé and Príncipe'};
 countryNames=uniq(all.flatMap(p=>p.country.split(' · '))).filter(n=>!regionOnly.has(n)).sort();
 const drawCountry=(feature,name)=>{
  const layer=L.geoJSON(feature,{interactive:!!name,bubblingMouseEvents:false,style:landNormal}).addTo(map);
  if(!name)return;
  nationalLayers.set(name,layer);
  const tooltip=L.tooltip({sticky:true,direction:'top',offset:[0,-10],className:'nationalTip'});
  layer.on('mouseover',e=>{
   if(!countriesShowing.has(name)||selected||spot.length)return;
   layer.setStyle({color:'#6ba194',weight:1.5,fillColor:'#ebf4ee'});
   tooltip.setContent(esc(name)+' · '+countryTip(name)).setLatLng(e.latlng).addTo(map)
  }).on('mousemove',e=>tooltip.setLatLng(e.latlng)).on('mouseout',()=>{tooltip.remove();layer.setStyle(landStyle(name))});
  layer.on('click',e=>{
   tooltip.remove();
   if(selected||spot.length){back();return}
   if(!countriesShowing.has(name)){closeSheet();return}
   if(s.country===name&&!s.route){countryView(name);return}
   chooseNation(name)
  })
 };
 for(const f of world.countries.features){
  const a=f.properties;
  const name=[a.NAME,a.ADMIN,a.NAME_LONG,a.BRK_NAME].map(k=>aliases[k]||k).find(k=>countryNames.includes(k));
  if(name==='France'&&f.geometry.type==='MultiPolygon'){
   const part=f.geometry.coordinates,west=x=>x[0][0][0]<-50&&x[0][0][0]>-55&&x[0][0][1]>1&&x[0][0][1]<7;
   for(const [n,co]of [['French Guiana',part.filter(west)],['France',part.filter(x=>!west(x))]])if(co.length)drawCountry({...f,geometry:{type:'MultiPolygon',coordinates:co}},n)
  }else drawCountry(f,name)
 }
}

function focusNation(name){
 const land=nationalLayers.get(name);
 if(!land)return false;
 const geometry=land.toGeoJSON().features[0].geometry;
 const polys=(geometry.type==='Polygon'?[geometry.coordinates]:geometry.coordinates).map(a=>a[0]);
 if(!polys.length)return false;
 const size=a=>Math.abs(a.slice(1).reduce((t,p,i)=>t+a[i][0]*p[1]-p[0]*a[i][1],0));
 polys.sort((a,b)=>size(b)-size(a));
 const lead=polys[0],origin=lead[0][0];
 const points=polys.filter(a=>Math.abs(a[0][0]-origin)<(name==='France'?12:55)).flat();
 const pad=shown.filter(p=>p.country===name).flatMap(boundsOf).filter(x=>Math.abs(x[0]-origin)<55);
 fit(points.concat(pad),9);return true
}
function countryStatus(){
 if(!s.country||s.route||selected||spot.length||s.archive||railwayView())return;
 $('status').insertAdjacentHTML('beforeend','<div class="countryLinks"><button class="link" data-act="countryView">Profile</button><button class="link" data-page="Dataset">Records</button><button class="link" aria-label="Clear country" title="Clear country" data-drop="country">×</button></div>')
}

function nationSlices(rows,y){
 const top=groupedProjects(rows).sort((a,b)=>b[1].length-a[1].length)[0];
 return [
  ['Work-specific finance',rows.filter(p=>p.supportScope==='Works'),'#146f60'],
  ['Programme finance',rows.filter(p=>p.supportScope==='Programme'),'#5889a8'],
  ['Finance unconfirmed',rows.filter(p=>p.support==='Unconfirmed'),'#9c7854'],
  ['Dated completion by '+y,rows.filter(p=>datedCompletion(p,y)),'#337a48'],
  ['Complete, date unknown',rows.filter(p=>delivered(p,y)&&!datedCompletion(p,y)),'#9b7955'],
  ['Contractor named',rows.filter(p=>p.build.length),'#6b6395'],
  ['Largest project · '+(top?.[0].name||''),top?.[1]||[],'#28685c']
 ]
}
function nationChart(rows,y){
 if(!rows.length)return '';
 const slices=nationSlices(rows,y);
 return '<div class="natCharts"><div class="natTitle"><h3>Evidence by work</h3><span>Share of '+fmt(rows.length)+' works</span></div><div class="natCols">'+slices.map(([k,a,color],i)=>{
  const pc=100*a.length/rows.length;
  return '<button data-nation="'+i+'" '+(!a.length?'disabled':'')+'><span>'+esc(k)+'</span><b>'+fmt(a.length)+' · '+(pc>0&&pc<1?'&lt;1':Math.round(pc))+'%</b><i><i style="width:'+pc+'%;background:'+color+'"></i></i></button>'
 }).join('')+'</div></div>'
}
function inspectSet(rows,active,view='Dataset'){
 if(!rows.length)return;
 const ids=rows.map(p=>p.id);
 const scope=s.scope,unit=s.unit;
 if(!active)s={...defaults,scope,unit};
 s.within=ids.join(',');selected='';spot=[];datasetQ='';closeSheet();show(view);
 if(view==='Map')fitResults()
}
function bindNation(dlg,rows,active){
 const slices=nationSlices(rows,active?s.year:2026);
 dlg.querySelectorAll('[data-nation]').forEach(b=>b.onclick=()=>{dlg.close();inspectSet(slices[+b.dataset.nation][1],active)})
}

function comparisonExport(names,groups,y,active){
 const data=[['coverage','period','selection','metric','unit',...names,'Combined']];
 const add=(metric,unit,fn)=>data.push([scopeName(),active?rng():'2021–2026',active?'Map filters':'Full layer',metric,unit,...groups.map(fn)]);
 add('Projects','projects',uniqueParents);
 add('Works','works',a=>a.length);
 add('Mapped','works',a=>a.filter(p=>p.xy.length).length);
 add('Mapped share','percent',a=>a.length?(100*a.filter(p=>p.xy.length).length/a.length).toFixed(2):'');
 add('Unplaced','works',a=>a.filter(p=>!p.xy.length).length);
 for(const [i,[k]]of nationSlices([],y).slice(0,6).entries())add(k,'works',a=>nationSlices(a,y)[i][1].length);
 add('No completion reported','works',a=>a.filter(p=>!delivered(p,y)).length);
 for(const t of types)if(groups.at(-1).some(p=>p.type===t)){
  add(typeTitle(t),'works',a=>a.filter(p=>p.type===t).length);
  add(typeTitle(t),'projects',a=>uniqueParents(a.filter(p=>p.type===t)))
 }
 exportData('Global_Gateway_comparison_'+y+'.csv',data)
}

const countryAliases={'DR Congo':['DRC','DR Congo','Democratic Republic of the Congo','Congo Kinshasa','RDC'],'Congo':['Republic of the Congo','Congo Brazzaville'],'Türkiye':['Turkey'],'Gambia':['The Gambia'],"Côte d'Ivoire":['Ivory Coast','Cote d Ivoire'],'Cabo Verde':['Cape Verde'],'Laos':['Lao PDR'],'Vietnam':['Viet Nam'],'São Tomé and Príncipe':['Sao Tome'],'Bosnia and Herzegovina':['Bosnia'],'Kyrgyzstan':['Kyrgyz Republic'],'North Macedonia':['Macedonia'],'Papua New Guinea':['PNG']};
const namesFor=q=>[q,...(countryAliases[q]||[])];
function relevance(str,t){
 const a=norm(str),h=a.replaceAll(' ',''),q=t.replaceAll(' ','');
 return a===t?0:h===q?1:a.startsWith(t)?2:a.includes(' '+t)?3:a.includes(t)?4:5
}
function search(){
 const t=norm($('search').value.trim()),dst=$('matches');dst.hidden=!t;if(!t){dst.replaceChildren();return}
 const good=(names)=>Math.min(...names.map(v=>relevance(v,t)));
 const places=uniq(all.filter(scopeOK).flatMap(p=>p.country.split(' · '))).filter(n=>!regionOnly.has(n)).map(n=>[n,good(namesFor(n))]).filter(([n,i])=>i<5).sort((a,b)=>a[1]-b[1]).slice(0,3);
 const cs=geo.corridors.filter(scopeOK).map(c=>[c,good([c.code,c.name,c.euid,c.official,c.alias])]).filter(([c,i])=>i<5||norm(c.cities.join(' ')).includes(t)).sort((a,b)=>a[1]-b[1]).slice(0,5);
 const list=all.filter(p=>scopeOK(p)&&matches(p,t)),ranked=list.map(p=>[p,good([p.id,p.name,p.loc,p.operatorId])]).sort((a,b)=>a[1]-b[1]);
 const cand=[...places.map(([n,i])=>[i,'<button data-nationsearch="'+esc(n)+'">'+esc(n)+'<small>Country or territory · '+countryTip(n)+'</small></button>']),
 ...cs.map(([c,i])=>[i,'<button data-route="'+c.i+'">'+esc(c.name)+'<small>Project · '+esc(c.code)+' · '+esc(c.alias)+'</small></button>']),
 ...ranked.slice(0,8).map(([p,i])=>[i,'<button data-id="'+p.id+'">'+esc(p.name)+'<small>'+esc(p.id)+' · '+esc(p.country)+' · '+esc(typeTitle(p.type))+'</small></button>'])];
 dst.innerHTML=cand.sort((a,b)=>a[0]-b[0]).map(x=>x[1]).join('')+(list.length?'<button data-act="find">Show '+fmt(list.length)+' matching records</button>':'')+(!cand.length?'<p>No results in this layer. Try a place, project name or ID.</p>':'')
}
function searchKeys(){
 $('matches').onkeydown=e=>{
  const items=[...$('matches').querySelectorAll('button')],i=items.indexOf(e.target);
  if(e.key==='Escape'){e.preventDefault();e.stopPropagation();$('search').focus();$('matches').hidden=true;return}
  if(!['ArrowDown','ArrowUp'].includes(e.key))return;
  e.preventDefault();(items[i+(e.key==='ArrowDown'?1:-1)]||$('search')).focus()
 };
 $('search').setAttribute('aria-controls','matches');
 $('search').closest('.header-search').addEventListener('focusout',()=>requestAnimationFrame(()=>{
  if(!document.activeElement?.closest('.header-search'))$('matches').hidden=true
 }))
}

function selectedTypes(t=s.type){return t?t.split('|').filter(k=>types.includes(k)):[]}
const typeHit=(k,t=s.type)=>!t||k===t||t.includes('|')&&t.split('|').includes(k);
function typeMenu(){
 const dlg=$('typeSheet'),set=new Set(selectedTypes());
 if(railwayView())set.add('Railway');
 
 dlg.innerHTML='<div class="countryHead"><h2>Infrastructure types</h2><button aria-label="Close type selection" data-close>×</button></div><p>Choose one or more types. Works matching any selected type are included.</p><div class="typeChecks">'+types.map(k=>'<label><input type="checkbox" value="'+k+'" '+(set.has(k)?'checked':'')+'>'+symbol(k)+'<span>'+esc(typeTitle(k))+'</span></label>').join('')+'</div><div class="typeSubmit"><button data-clear>Clear choices</button><button class="primary" data-apply></button></div>';
 const chosen=()=>[...dlg.querySelectorAll('input:checked')].map(e=>e.value);
 const redraw=()=>{let list=chosen();dlg.querySelector('[data-apply]').textContent=list.length?'Apply '+countOf(list.length,'type'):'Show all types'};
 dlg.onchange=redraw;redraw();dlg.querySelector('[data-clear]').onclick=()=>{dlg.querySelectorAll('input').forEach(e=>e.checked=false);redraw()};
 dlg.querySelector('[data-close]').onclick=()=>dlg.close();
 dlg.querySelector('[data-apply]').onclick=()=>{
  const keys=chosen();dlg.close();change(page==='Dataset'?'datasetType':'type',keys.length===types.length?'':keys.join('|'));
  if(mobile()&&page==='Map')closeSheet();
  if(page==='Map')$('panel').querySelector('.chooseTypes')?.focus({preventScroll:true})
 };
 dlg.showModal()
}

const evidenceFilters={
 alert:[['','All decisions'],['hold','Funding hold reported'],['procedure','Procedure cancelled'],['pending','Financial close pending · Ruzizi III']],
 edition:[['','All records'],['added79','Added since Stage 69'],['geo79','Locations since Stage 69'],['any','New or updated works'],['new','Works in new projects'],['components','New components'],['location','Location changes'],['funding','Finance updates'],['awards','New contractor links'],['activity','Timeline changes']],
 finance:[['','Any finance evidence'],['Works','Work-specific finance'],['Programme','Programme finance'],['missing','Finance unconfirmed'],['eu','EU or EIB support recorded'],['other','Other finance']],
 contractor:[['','Any contractor evidence'],['named','Named contractor'],['Works','Work-specific contractor'],['Programme','Programme contractor'],['missing','Contractor unidentified']]
};
function covers(p,k){
 const t=s[k];if(!t)return true;
 if(k==='alert')return t==='hold'?p.events.some(e=>/funding was on hold/i.test(e[2])):t==='procedure'?p.id==='GG-T002-07':p.id==='GG-013-01';
 if(k==='edition')return editionChoice(p,t);
 if(k==='contractor')return t==='named'?!!p.build.length:t==='missing'?!p.build.length:p.buildScope===t;
 return t==='missing'?p.support==='Unconfirmed':t==='other'?p.support==='Other finance':t==='eu'?['EU grant','EU support','EIB finance','Guarantee'].includes(p.support):p.supportScope===t
}
function filterLabel(k){return evidenceFilters[k].find(r=>r[0]===s[k])?.[1]||''}
function evidenceKeys(){return Object.keys(evidenceFilters).map(k=>field({finance:'Finance',contractor:'Builder',edition:'Edition',alert:'Decision'}[k],k,evidenceFilters[k])).join('')}

function inFrame(){
 const frame=mapFrame(),rect=L.bounds(L.point(frame.left,frame.top),L.point(frame.right,frame.bottom));
 const toPt=v=>map.latLngToContainerPoint(ll(v));
 return shown.filter(p=>p.xy.length&&fragments(p).some(a=>{
  const z=a.map(toPt);
  return z.some((pt,i)=>rect.contains(pt)||(i>0&&L.LineUtil.clipSegment(z[i-1],pt,rect)))
 }))
}
function limitArea(){
 const items=inFrame();
 if(!items.length){notify('No mapped work in this window. Zoom out or change the filters.');return}
 if(items.length===shown.length){notify('All matching works are already in view.');return}
 stop();spot=[];selected='';s.within=items.map(p=>p.id).join(',');closeSheet();update();
 notify(countOf(items.length,'mapped work')+' selected. The selection stays fixed as you move.')
}

function remedies(){
 const old=s,answers=[];
 try{
  for(const k of ['country','type','stage','work','location','contractor','finance','delivery','edition','alert','kind','within','party','route','region','year']){
   if(!(k in old)||old[k]===defaults[k]&&!(k==='year'&&old.one))continue;
   s={...old,[k]:defaults[k]};
   if(k==='year')s.one=false;
   if(k==='route'){s.section='';s.batch=''}
   const n=all.filter(p=>match(p)).length;if(!n)continue;
   answers.push([k,n])
  }
 }finally{s=old}
 const labels={within:'area limit',year:'year limit',kind:'timeline filter',party:'participant',route:'project',type:'infrastructure type',work:'work category'};
 return answers.sort((a,b)=>a[1]-b[1]).slice(0,3).map(([k,n])=>'<button class="link remedy" data-relax="'+k+'">Clear '+(labels[k]||k)+' · '+countOf(n,'work')+'</button>').join('')
}

let recordSort='country',recordPage=0;
const pageSize=50,sorts={country:'Country',project:'Project',type:'Infrastructure type',name:'Work',stage:'Stage · most advanced first',year:'Latest evidence first',id:'Record ID'};
function sortRecords(a,b){
 const byName=()=>a.name.localeCompare(b.name);
 const cmp=recordSort==='stage'?stages.indexOf(stage(b))-stages.indexOf(stage(a)):
  recordSort==='year'?evidenceAt(b).latest[0]-evidenceAt(a).latest[0]:
  recordSort==='project'?parent(a).name.localeCompare(parent(b).name):
  recordSort==='type'?typeTitle(a.type).localeCompare(typeTitle(b.type)):
  String(a[recordSort]).localeCompare(String(b[recordSort]));
 return cmp||byName()||a.id.localeCompare(b.id)
}
function dataNav(n){
 const pages=Math.max(1,Math.ceil(n/pageSize));
 recordPage=Math.max(0,Math.min(pages-1,recordPage));
 const start=recordPage*pageSize,end=Math.min(n,start+pageSize);
 const here=(n?fmt(start+1)+'–'+fmt(end):'0')+' of '+fmt(n);
 document.querySelectorAll('.dataNav').forEach((el,i)=>{
  el.innerHTML=(i?'':'<label>Sort by <select id="sortRecords">'+Object.entries(sorts).map(([v,n])=>'<option value="'+v+'" '+(v===recordSort?'selected':'')+'>'+n+'</option>').join('')+'</select></label>')+
   '<span aria-live="polite">'+here+'</span><div><button data-delta="-1" '+(!start?'disabled':'')+'>Previous</button><button data-delta="1" '+(end>=n?'disabled':'')+'>Next</button></div>';
 });
 $('sortRecords').onchange=e=>{recordSort=e.target.value;recordPage=0;table();$('sortRecords').focus({preventScroll:true})};
 return start
}

function printBrief(){
 const c=rte(profileId),rows=profileRecords(c,profileSection).filter(p=>!profileYear||p.events.some(e=>e[0]===profileYear)),y=profileYear||2026;
 const sorted=rows.slice().sort((a,b)=>a.name.localeCompare(b.name));
 const refs=[],ref=r=>{if(!refs.includes(r[1]))refs.push(r[1]);return '<a href="'+esc(r[1])+'">['+(refs.indexOf(r[1])+1)+']</a>'};
 const list=sorted.slice(0,8),scope=profileYear?'Entries in '+y:'Through '+y;
 const dest='https://lamarque-mapping.github.io/EU-Global-Gateway/#'+profileParams();
 const sheet=document.createElement('article');sheet.id='printBrief';
 sheet.innerHTML='<header>EU GLOBAL GATEWAY &nbsp; / &nbsp; INFRASTRUCTURE ATLAS &nbsp; / &nbsp; '+esc(c.code)+'</header><h1>'+esc(c.name)+'</h1><p>'+esc(c.alias)+' · '+esc(c.designation)+' · '+scope+' '+ref(c.src)+'</p>'+
 '<div class="briefStats">'+[[rows.length,'Works'],[rows.filter(p=>p.xy.length).length,'Mapped'],[rows.filter(p=>delivered(p,y)).length,'Reported complete'],[rows.filter(p=>datedCompletion(p,y)).length,'Dated completions']].map(([n,k])=>'<div><strong>'+fmt(n)+'</strong>'+k+'</div>').join('')+'</div>'+
 '<h2>Physical works'+(rows.length>list.length?' · first eight by name':'')+'</h2><table><thead><tr><th>Work</th><th>Location basis</th><th>Highest recorded stage</th></tr></thead><tbody>'+list.map(p=>{const e=evidenceAt(p,y).highest;return '<tr><td>'+esc(p.name)+'<small>'+p.id+'</small></td><td>'+esc(p.loc||p.country)+'<small>'+esc(locationLabel(p))+'</small></td><td>'+esc(label(e[1]))+' '+ref(['',e[3]])+'<small>'+e[0]+' · '+esc(eventTitle(e))+'</small></td></tr>'}).join('')+'</tbody></table>'+
 '<h2>Financing evidence</h2><p>'+rows.filter(p=>p.supportScope==='Works').length+' work-specific · '+rows.filter(p=>p.supportScope==='Programme').length+' programme-wide · '+rows.filter(p=>!p.supportScope).length+' unconfirmed. Finance reflects the latest review. Programme figures can overlap.</p>'+
 '<p>'+esc(c.money.slice(0,2).join(' · '))+'</p>'+
 '<h2>Sources and scope</h2><p>'+refs.map((u,i)=>'<a href="'+esc(u)+'">['+(i+1)+'] '+esc(new URL(u).hostname)+'</a>').join(' &nbsp; ')+'</p><p>Only dated openings or completions confirm the delivery year. Some points identify an area and some lines only connect endpoints. The linked profile contains the full evidence and all works.</p>'+
 '<footer><a href="'+esc(dest)+'">'+esc(dest)+'</a><br>Independent mapping by Hugh Lamarque · 27 December 2026</footer>';
 $('printBrief')?.remove();document.body.appendChild(sheet);document.body.classList.add('printingBrief');
 const clear=()=>{sheet.remove();document.body.classList.remove('printingBrief')};
 window.addEventListener('afterprint',clear,{once:true});window.print()
}

function statementRows(rows){
 const ids=new Set(rows.map(p=>p.id)),ps=new Set(rows.map(p=>parent(p).code));
 return geo.statements.slice(1).filter(r=>r[4]?ids.has(r[4]):ps.has(r[2]))
}
function moneyView(rows){
 const dialog=$('figureSheet'),items=statementRows(rows),fields=geo.statements[0];
 function choices(i,label){
  return '<select aria-label="'+label+'" id="fig'+i+'"><option value="">All '+label.toLowerCase()+'</option>'+uniq(items.map(r=>r[i])).sort().map(k=>'<option>'+esc(k)+'</option>').join('')+'</select>'
 }
 dialog.innerHTML='<div class="countryHead"><h2>Reported amounts</h2><button aria-label="Close reported amounts" id="figClose">×</button></div>'+
 '<p>Programme figures can cover other works. Announcements, costs, loans and grants may overlap. The original amount and currency are shown without conversion or addition.</p>'+
 '<div class="toolLine"><button id="openLedger">View signed amounts and payments</button></div><div class="figFilters"><input type="search" id="figQuery" aria-label="Search statements" placeholder="Search projects or amounts">'+choices(7,'Currencies')+choices(6,'Scopes')+'</div>'+
 '<div class="figSummary"><b id="figTotal" aria-live="polite"></b><button id="figCsv">Statements CSV</button></div><div id="figList"></div>';
 function list(){
  const q=norm($('figQuery').value);
  const a=items.filter(r=>[6,7].every(i=>!$('fig'+i).value||$('fig'+i).value===r[i])&&(!q||norm(r.join(' ')).includes(q)));
  $('figTotal').textContent=countOf(a.length,'statement')+' · '+countOf(uniq(a.map(r=>r[2])).length,'project');
  $('figCsv').disabled=!a.length;$('figCsv').onclick=()=>exportData('Reported_amounts_selection.csv',[fields,...a]);
  $('figList').innerHTML=a.map(r=>'<section><small>'+esc(r[2])+' · '+esc(r[6])+' · '+esc(r[12])+'</small><h3>'+esc(r[5]||r[3])+'</h3><div>'+esc(r[13])+'</div><small>'+esc(r[10])+' · '+esc(r[11])+'</small><div class="figRefs">'+r[15].split(' | ').filter(x=>/^https?:/.test(x)).map((x,i)=>link(['Source '+(i+1),x])).join(' ')+'</div></section>').join('')||'<p>No matching statements. Clear a filter to broaden the search.</p>'
 }
 $('openLedger').disabled=!instrumentRows(rows).length;$('openLedger').onclick=()=>ledgerView(rows);$('figClose').onclick=()=>dialog.close();dialog.oninput=list;list();dialog.showModal();dialog.scrollTop=0
}

function yearlyRows(records,y){
 const result=[];
 for(let year=2021;year<=y;year++){
  const action=records.filter(p=>p.events.some(e=>e[0]===year&&e[4]==='milestone'));
  const delivery=action.filter(p=>datedCompletion(p,year)?.[0]===year);
  result.push([year,action,delivery])
 }
 return result
}
function yearPanel(records,y){
 if(!records.length)return '';
 const series=yearlyRows(records,y);
 const count=group=>compareProjects?uniqueParents(group):group.length;
 const max=Math.max(1,...series.map(v=>count(v[1])));
 const bar=(rows,year,k)=>{
  const n=count(rows);
  return '<button data-evidenceyear="'+year+'" data-series="'+k+'" '+(n?'':'disabled')+' aria-label="'+year+' · '+(k===1?'Dated action':'Dated completion')+' · '+fmt(n)+'"><i><i style="width:'+100*n/max+'%"></i></i><b>'+fmt(n)+'</b></button>'
 };
 return '<section class="annualChart"><div class="annualHead"><h3>Activity by year</h3><button id="annualCSV">Annual CSV</button></div><p>Each '+(compareProjects?'project':'work')+' counts once per year in each column. Dated completions are included in actions. The chart follows the history of the selected records through '+y+'.</p><div class="annualGrid"><span>Year</span><strong>Dated action</strong><strong>Dated completion</strong>'+series.map(([year,a,d])=>'<b>'+year+'</b>'+bar(a,year,1)+bar(d,year,2)).join('')+'</div></section>'
}
function yearEvents(records,y){
 if(!$('annualCSV'))return;
 const series=yearlyRows(records,y);
 $('annualCSV').onclick=()=>exportData('Global_Gateway_years.csv',[['year','works_with_action','projects_with_action','works_with_dated_completion','projects_with_dated_completion'],...series.map(([k,a,d])=>[k,a.length,uniqueParents(a),d.length,uniqueParents(d)])]);
 for(const b of document.querySelectorAll('[data-evidenceyear]'))b.onclick=()=>{
  const rows=series.find(a=>a[0]===Number(b.dataset.evidenceyear))[+b.dataset.series];
  if(!rows.length)return;
  s={...defaults,scope:s.scope,unit:s.unit,year:+b.dataset.evidenceyear,one:true,kind:'milestone',delivery:b.dataset.series==='2'?'year':''};
  inspectSet(rows,true)
 }
}

// Ranges refer to stable work IDs, independently of array order in a future edition.
function encodeSelection(ids){
 const chunks=new Map();
 for(const id of ids.split(',')){
  const m=id.match(/^GG-(\w+)-(\d+)$/);if(!m)return ids;
  const key=m[1]+'_'+m[2].length;
  if(!chunks.has(key))chunks.set(key,[]);
  chunks.get(key).push(Number(m[2]))
 }
 const out=[];
 for(const [key,nums] of chunks){
  const blocks=[];nums.sort((a,b)=>a-b);
  for(const n of nums){
   const b=blocks.at(-1);
   if(b&&b[1]+1===n)b[1]=n;else blocks.push([n,n])
  }
  out.push(key+'.'+blocks.map(([a,b])=>a===b?a:a+'-'+b).join('.'))
 }
 const value='~'+out.join('~');
 return value.length<ids.length?value:ids
}
function decodeSelection(value){
 if(!value.startsWith('~'))return value;
 const ids=new Set();
 for(const group of value.slice(1).split('~')){
  const [key,...runs]=group.split('.'),[project,width]=key.split('_');
  if(!/^[A-Z0-9]+$/.test(project)||!/^[1-6]$/.test(width))continue;
  for(const run of runs){
   if(!/^\d{1,6}(-\d{1,6})?$/.test(run))continue;
   const [start,end=start]=run.split('-').map(Number);
   if(end-start>all.length)continue;
   for(let i=start;i<=end;i++){
    ids.add('GG-'+project+'-'+String(i).padStart(+width,'0'));
    if(ids.size>=all.length)return [...ids].join(',')
   }
  }
 }
 return [...ids].join(',')
}
function recordParams(){
 const params=mapParams(false);
 params.set('tab','data');params.delete('id');
 if(spot.length||selected)params.set('within',encodeSelection(currentSelection().map(p=>p.id).join(',')));
 if(datasetQ)params.set('q',datasetQ);
 if(recordSort!=='country')params.set('sort',recordSort);
 if(recordPage)params.set('p',recordPage+1);
 return params
}
function openRecordsLink(){
 const q=new URLSearchParams(location.hash.slice(1));
 if(q.get('tab')!=='data')return false;
 selected='';spot=[];show('Dataset');recordSort=Object.hasOwn(sorts,q.get('sort'))?q.get('sort'):'country';
 recordPage=Math.max(0,Number.parseInt(q.get('p'),10)-1||0);
 datasetQ=q.get('q')||'';dataset();return true
}

function editionChoice(p,t){
 const marks=p.revisions||[];if(t==='added79')return !!p.since69;if(t==='geo79')return p.edition79.includes(76);
 if(t==='any')return marks.length>0;
 if(t==='new')return p.addedProject;
 if(t==='components')return marks.includes(61);
 if(t==='location')return marks.some(n=>n>=54&&n<=57);
 if(t==='funding')return marks.includes(62);
 if(t==='awards')return marks.includes(63);
 if(t==='activity')return marks.some(n=>n===64||n===65);
 return false
}
function updateRibbon(){
 const metrics=evidenceFilters.edition.slice(3).map(([v,name])=>{
  const n=all.filter(p=>!p.euOnly&&editionChoice(p,v)).length;
  return '<button data-revision="'+v+'"><b>'+fmt(n)+'</b>'+esc(name)+'</button>'
 });
 return '<h3>Previous review · Stages 40–69</h3><div class="revisionGrid">'+metrics.join('')+'</div><p>Figures count Global Gateway works. One work can have several changes. Select a figure to open the corresponding records, or use the Edition filter on the map.</p>'
}

function accessibleNav(){
 $('skipNav').onclick=()=>{
  if(page==='Map'){
   if(mobile())showSheet();
   const target=$('panel').querySelector('.typePicker select')||$('panel').querySelector('button');
   target?.focus({preventScroll:true});target?.scrollIntoView({block:'nearest'})
  }else{
   const target=$('page').querySelector('h2')||$('page');target.tabIndex=-1;target.focus()
  }
 };
 $('search').setAttribute('aria-keyshortcuts','/');
 document.addEventListener('keydown',e=>{
  if(e.ctrlKey||e.altKey||e.metaKey||e.key!=='/'||document.querySelector('dialog[open]')||e.target.matches('input,select,textarea,[contenteditable=true]'))return;
  if($('search').offsetWidth){e.preventDefault();$('search').focus();$('search').select()}
 });
 const ctrl=$('filters');
 const sync=()=>ctrl.setAttribute('aria-expanded',String($('stage').classList.contains('open')));
 new MutationObserver(sync).observe($('stage'),{attributes:true,attributeFilter:['class']});sync()
}

const atlasHome='https://lamarque-mapping.github.io/EU-Global-Gateway/';
function toolsheet(title,body){
 const box=$('atlasTool');box.oninput=box.onchange=box.onclick=null;
 box.innerHTML=`<div class="toolHead"><h2 id="toolTitle">${esc(title)}</h2><button id="toolClose" aria-label="Close window">×</button></div><div class="toolInner">${body}</div>`;
 if(!box.open)box.showModal();
 $('toolClose').onclick=()=>box.close();box.scrollTop=0;return box
}
function toolSource(ref){return ref?.[1]?link(ref):''}
function toolRows(rows,view='Dataset'){
 if(!rows.length)return;
 document.querySelectorAll('dialog[open]').forEach(x=>x.close());
 s={...defaults,scope:rows.some(p=>p.euOnly)?'Both':''};
 inspectSet(rows,false,view)
}
function toolLink(params){
 const href=atlasHome+'#'+new URLSearchParams(params);
 navigator.clipboard?.writeText(href).then(()=>notify('Link copied')).catch(()=>prompt('Copy link',href))??prompt('Copy link',href)
}
function selectedIds(rows){return encodeSelection(rows.map(p=>p.id).join(','))}
function fromIds(encoded){
 const ids=new Set(decodeSelection(encoded||'').split(','));
 return all.filter(p=>ids.has(p.id))
}
function summaryCounts(rows,y){
 const groups=groupedProjects(rows),state=[0,0,0];
 for(const [c,a] of groups){
  const n=a.filter(p=>delivered(p,y)).length;
  state[!n?2:n===a.length?0:1]++
 }
 return [rows.length,groups.length,rows.filter(p=>delivered(p,y)).length,rows.filter(p=>datedCompletion(p,y)).length,...state]
}
function drivers(rows){
 return groupedProjects(rows).sort((a,b)=>b[1].length-a[1].length||a[0].name.localeCompare(b[0].name)).slice(0,3)
}
function contributors(rows,y,interactive=false,omit=[]){
 const done=rows.filter(p=>delivered(p,y)).length;
 const share=(n,d)=>d?(n*100/d).toFixed(1)+'%':'—';
 return drivers(rows).map(([c,a])=>{
  const n=a.filter(p=>delivered(p,y)).length;
  const label=`<span><b>${esc(c.name)}</b><small>${fmt(a.length)} works (${share(a.length,rows.length)}) · ${fmt(n)} reported complete (${share(n,done)} of completions)</small><i style="width:${100*a.length/rows.length}%"></i></span>`;
  return interactive?`<label class="contributor"><input type="checkbox" value="${c.i}" ${omit.includes(c.i)?'checked':''}>${label}</label>`:'<div class="contributor">'+label+'</div>'
 }).join('')
}
function scalePanel(rows,y){
 return rows.length?`<section class="scaleCard"><div class="toolLine"><h3>Which projects shape these figures?</h3><button data-scale="${y}">Compare totals</button></div><div class="scaleGrid">${contributors(rows,y)}</div></section>`:''
}
function scaleView(rows,y=2026,omit=[]){
 const dialog=toolsheet('How the largest projects affect the figures',`<p>Through ${y} · Check a project to set it aside here. The underlying map stays unchanged. Completion groups refer to the works in this selection.</p>
 <div id="drivers">${contributors(rows,y,true,omit)}</div><div aria-live="polite" id="scaleSummary"></div>
 <div class="toolLine"><button id="restoreAll">Restore all</button><button id="compareCSV">Download comparison</button><button id="compareShare">Copy comparison link</button><button id="compareRead">Read remaining works</button></div>`);
 function recalc(){
  const skip=[...dialog.querySelectorAll('#drivers input:checked')].map(e=>Number(e.value)),rest=rows.filter(p=>!skip.includes(p.c[0]));
  const names=skip.map(i=>rte(i).name).join(' · ');
  const a=summaryCounts(rows,y),b=summaryCounts(rest,y),labels=['Works','Distinct projects','Works reported complete','With a completion year','Projects · all complete','Projects · some complete','Projects · none reported complete'];
  $('scaleSummary').innerHTML=`<p><b>Set aside</b> · ${esc(names||'None')}</p><table><thead><tr><th>Through ${y}</th><th>Original</th><th>Remaining</th></tr></thead><tbody>${labels.map((v,i)=>`<tr><th>${v}</th><td>${fmt(a[i])}</td><td>${fmt(b[i])}</td></tr>`).join('')}</tbody></table>`;
  $('compareRead').disabled=!rest.length;$('compareRead').onclick=()=>toolRows(rest);
  $('compareCSV').onclick=()=>exportData('Programme_comparison.csv',[['through','set_aside','excluded_project_ids','measure','original','remaining','original_work_ids'],...labels.map((v,i)=>[y,names,skip.map(i=>rte(i).code).join('|'),v,a[i],b[i],selectedIds(rows)])]);
  $('compareShare').onclick=()=>toolLink({scale:selectedIds(rows),through:y,omit:skip.join(',')})
 }
 $('drivers').onchange=recalc;$('restoreAll').onclick=()=>{dialog.querySelectorAll('#drivers input').forEach(e=>e.checked=false);recalc()};recalc()
}
function restoreTool(){
 const q=new URLSearchParams(location.hash.slice(1));
 if(q.has('brief')){restoreBrief(q);return}
 if(q.get('corridor')==='lobito'){corridorView(q.get('segment'));return}
 if(q.has('scale')){
  const rows=fromIds(q.get('scale'));
  if(rows.length)scaleView(rows,Math.min(2026,Math.max(2021,Number(q.get('through'))||2026)),(q.get('omit')||'').split(',').map(Number))
 }
}

let returnRecord;
function rememberRecords(id){
 returnRecord={id,state:{...s},selected,spot:spot.slice(),q:datasetQ,sort:recordSort,n:recordPage,x:scrollX,y:scrollY,history:$('fullHistory').checked,offset:document.querySelector('.datawrap').scrollLeft,view:map?{center:map.getCenter(),zoom:map.getZoom()}:null}
}
function backToRecords(){
 const r=returnRecord;if(!r)return;
 returnRecord=null;s=r.state;selected=r.selected;spot=r.spot;
 if(r.view&&map)map.setView(r.view.center,r.view.zoom,{reset:true,animate:false});
 closeSheet();show('Dataset');datasetQ=r.q;recordPage=r.n;recordSort=r.sort;dataset();
 $('fullHistory').checked=r.history;csvScope();
 document.querySelector('.datawrap').scrollLeft=r.offset;
 document.querySelector('#rows [data-id="'+r.id+'"]')?.focus({preventScroll:true});const align=()=>{if(page==='Dataset')window.scrollTo({left:r.x,top:r.y,behavior:'instant'})};align();requestAnimationFrame(()=>requestAnimationFrame(align))
}
function countryTotal(name){return all.filter(p=>scopeOK(p)&&hitsPlace(p,[name])).length}
function countryMatch(name){
 const old=s;
 try{s={...s,country:name};return all.filter(p=>match(p)).length}
 finally{s=old}
}
function countryTip(name){return fmt(countryMatch(name))+' matching · '+countOf(countryTotal(name),'work')+' in layer'}
function allForCountry(){
 const total=s.country&&countryTotal(s.country);
 return total?'<button class="link" data-countryall="yes">Show all '+fmt(total)+' works in '+esc(s.country)+'</button>':''
}
function countryShortcut(){
 const q=datasetQ.trim().toLowerCase(),name=q&&uniq(all.flatMap(p=>p.country.split(' · '))).find(n=>n.toLowerCase()===q);
 $('exactNation').innerHTML=name?'<span>Text search includes mentions in notes. </span><button class="link" data-exact="'+esc(name)+'">Filter by country · '+esc(name)+' ('+fmt(countryMatch(name))+')</button>':''
}

function objectCSV(file,entries){
 if(!entries.length)return;const fields=Object.keys(entries[0]);
 exportData(file,[fields,...entries.map(d=>fields.map(k=>d[k]))])
}
function toolOptions(id,name,options){
 return '<select aria-label="'+esc(name)+'" id="'+id+'">'+options.map(a=>'<option value="'+esc(a[0])+'">'+esc(a[1])+'</option>').join('')+'</select>'
}
function toolSearch(id,label){return '<input id="'+id+'" type="search" aria-label="'+esc(label)+'" placeholder="'+esc(label)+'">'}
function toolHits(a,q){return !q||norm(Object.values(a).join(' ')).includes(norm(q))}
function toolList(items,render,root,step=25){
 let n=0;root.replaceChildren();
 function add(){
  root.querySelector('.moreRows')?.remove();
  root.insertAdjacentHTML('beforeend',items.slice(n,n+=step).map(render).join(''));
  if(n<items.length){
   root.insertAdjacentHTML('beforeend','<button class="moreRows">Show more · '+fmt(items.length-n)+' remaining</button>');
   root.querySelector('.moreRows').onclick=add
  }
 }
 add()
}
function registerView(q='',mode='Council flagship'){
 const dialog=toolsheet('From official listings to physical works',`<p>The 2026 Council list includes 256 entries. A project can contain many works or have no identifiable infrastructure. The atlas also covers projects supported by other Global Gateway sources.</p>
 <div class="toolLine">${toolSearch('regQ','Search title, ID or country')}${toolOptions('regSrc','Register',[['Council flagship','Council list'],['Additional project','Beyond the list'],['other','Other EU support']])}${toolOptions('regDecision','Decision',[['','All decisions'],['Included','Included'],['Excluded','Excluded'],['flag','Shared identifiers'],['no','No mapped works']])}</div>
 <div class="toolLine"><p id="regCount" aria-live="polite"></p><button id="regCSV">Export matches</button></div><div id="regList"></div>`);
 $('regSrc').value=mode;$('regQ').value=q;
 function drawListing(){
  const m=$('regSrc').value,f=$('regDecision').value;
  const items=geo.review.filter(r=>(m==='other'?!['Council flagship','Additional project'].includes(r.source_group):m===r.source_group)&&(!f||(f==='flag'?r.identifier_review:f==='no'?r.investments&&!r.located:r.decision===f))&&toolHits(r,$('regQ').value));
  $('regCount').textContent=items.length+' entries · '+items.filter(r=>r.decision==='Included').length+' included · '+items.filter(r=>r.decision==='Excluded').length+' excluded';
  $('regCSV').disabled=!items.length;$('regCSV').onclick=()=>objectCSV('Initiative_decisions.csv',items);
  toolList(items,r=>`<article class="toolItem"><small>${esc(r.id)} · ${esc(r.eu_id||r.source_group)} · ${esc(r.countries)}</small><h3>${esc(r.title)}</h3><p>${esc(r.decision)} · ${esc(r.reason)}</p>
  ${r.identifier_review?'<p class="issueFlag">'+esc(r.identifier_review)+'</p>':''}
  <div class="toolLine">${r.investments?`<button data-entry="${esc(r.id)}">Project profile</button><button data-unpack="${esc(r.id)}">${r.located} mapped · ${r.investments-r.located} unplaced</button>`:''}
  ${link([r.source_group==='Council flagship'?'Council p. '+r.source.split('page=').pop():r.link_basis,r.source])}
  ${r.ec_url&&r.ec_url!==r.source?link(['Commission profile',r.ec_url]):''}</div></article>`,$('regList'))
 }
 dialog.oninput=drawListing;drawListing()
}

function historyTracks(p,e){
 const [y,stage,text,url,kind]=e;
 if(kind==='list')return ['Listing & review'];
 const tags=[];
 if(/tender|procur|supervis|bidder|contractor|contract award|civil works agreement|contract signed|contract for|work[s]? contract|contracting/i.test(text))tags.push('Procurement');
 if(stage==='Financed'||/funding|loan|financ|lending|disburs|grants?\b|guarantee|credit line|investment agreement/i.test(text))tags.push('Finance');
 if(stage==='Completed'||stage==='Construction'&&!/cancellation of an earlier supervision/i.test(text))tags.push('Physical progress');
 return tags.length?tags:['Listing & review']
}
function caution(p){
 return p.id==='GG-T002-07'?'Supervision procedure cancelled in 2024, confirmed in 2026. This concerns supervision only.':
 p.id==='GG-T002-11'?'Opened in 2022. The 2024 EU funding hold concerns the Ivan tunnel subsection.':
 ['GG-T002-02','GG-T002-05'].includes(p.id)?'EU funding reported on hold in 2024 for this section.':
 p.id==='GG-013-01'?'A 2023 listing does not establish financial close. In 2025 the lender still described it as pending.':''
}
function trackRows(rows){
 return rows.flatMap(p=>p.events.flatMap(e=>historyTracks(p,e).map(track=>({
  work_id:p.id,work:p.name,track,year:e[0],basis:e[4]==='list'?'Listing only':e[1]==='Completed'?(e[4]==='milestone'?'Dated opening or completion':'Known complete by review · date unknown'):kindName(e[4]),note:e[2],source:e[3],scope_note:caution(p)
 })))).sort((a,b)=>a.year-b.year||a.work.localeCompare(b.work))
}
function historyView(rows){
 const data=trackRows(rows);
 const box=toolsheet('Progress and decisions',`<p><b>${esc(rows.length===1?rows[0].name:parent(rows[0]).name)}</b></p><p>The year can refer to an observation or listing. Only dated openings and completions enter annual delivery counts. One source can describe several decisions.</p>
 <div class="toolLine">${toolOptions('trackPick','History',[['','All histories'],...['Physical progress','Procurement','Finance','Listing & review'].map(t=>[t,t])])}${toolSearch('trackQ','Work, year or event')}<button id="trackCSV">Download history</button></div><div id="trackItems"></div>`);
 function render(){
  const dataSet=data.filter(r=>(!$('trackPick').value||r.track===$('trackPick').value)&&toolHits(r,$('trackQ').value));
  $('trackCSV').disabled=!dataSet.length;$('trackCSV').onclick=()=>objectCSV('Work_histories.csv',dataSet);
  $('trackItems').innerHTML='';
  for(const name of ['Physical progress','Procurement','Finance','Listing & review']){
   if($('trackPick').value&&$('trackPick').value!==name)continue;
   const items=dataSet.filter(r=>r.track===name);
   $('trackItems').insertAdjacentHTML('beforeend','<h3>'+name+' · '+fmt(items.length)+'</h3><div></div>');
   const root=$('trackItems').lastChild;
   if(!items.length){root.textContent='No matching timeline evidence.';continue}
   toolList(items,r=>`<div class="toolItem"><small>${r.year} · ${esc(r.basis)} · ${esc(r.work)} (${r.work_id})</small>${esc(r.note)} ${link(['Source',r.source])}${r.scope_note?'<div class="issueFlag">'+esc(r.scope_note)+'</div>':''}</div>`,root,10)
  }
 }
 box.oninput=render;render()
}

function moneyIds(rows){return new Set(statementRows(rows).map(r=>r[0]))}
function instrumentRows(rows,events=true){
 const ids=moneyIds(rows);return (events?geo.transactions:geo.ledger).filter(r=>ids.has(r.statement_id))
}
function sourceSet(urls){return uniq((urls||'').split(' | ').filter(x=>/^https?:/.test(x))).map((url,i)=>link(['Source '+(i+1),url])).join(' · ')}
function amountText(n,c){return n?(c||'')+' '+(Number.isFinite(Number(n))?Number(n).toLocaleString('en-GB',{maximumFractionDigits:4}):n):'Unconfirmed'}
function ledgerView(rows){
 const items=instrumentRows(rows),base=instrumentRows(rows,false),tot=uniqueParents(rows);
 const codes=new Map(geo.corridors.map(c=>[c.code,c.name]));
 const dlg=toolsheet('Contributions, contracts and payments',`<p>Follow the reported figure to a financing instrument or payment. Individual components replace their parent packages where known. Related amounts can still overlap. A signed loan sets a ceiling. It does not show how much was paid.</p>
 <div class="toolLine">${toolOptions('moneyType','Evidence',[['','All instruments'],['signed','Signed amounts'],['paid','Confirmed payments'],['verified','Source checked'],['gap','Statement without confirmed payment']])}
 ${toolOptions('moneyCat','Instrument',[['','All instruments and costs'],...uniq(items.map(x=>x.instrument)).sort().map(t=>[t,t])])}
 ${toolSearch('moneyQ','Project, party or currency')}</div>
 <div class="toolLine"><p id="moneyCount" aria-live="polite"></p><button id="ledgerExport">Instrument CSV</button><button id="ledgerOriginal">Original ledger</button></div><div id="moneyItems"></div>`);
 $('ledgerOriginal').onclick=()=>objectCSV('Statement_ledger.csv',base);
 function list(){
  const m=$('moneyType').value,t=$('moneyCat').value;
  const paid=new Set(items.filter(r=>r.payment_amount).map(r=>r.statement_id));const a=items.filter(r=>(!t||t===r.instrument)&&(!m||(m==='paid'?r.payment_amount&&r.payment_date:m==='gap'?!paid.has(r.statement_id):m==='verified'?r.review==='Source checked':r.signed_amount))&&toolHits({...r,project:codes.get(r.project_id)},$('moneyQ').value));
  $('moneyCount').textContent=fmt(a.length)+' entries · '+uniq(a.map(r=>r.project_id)).length+' of '+tot+' selected projects';
  $('ledgerExport').disabled=!a.length;$('ledgerExport').onclick=()=>objectCSV('Instrument_evidence.csv',a);
  toolList(a,r=>`<article class="toolItem"><small>${esc(r.project_id)} · ${esc(codes.get(r.project_id))} · ${esc(r.work_id||'Programme')}</small>
   <h3>${esc(r.instrument)} · ${esc(r.status)} · ${esc(r.date||'Undated')}</h3>
   <p>${esc(r.contributor)} → ${esc(r.beneficiary)}<br>${esc(r.scope)}</p>
   <div class="moneyCols"><span>Reported<span>${esc(amountText(r.amount,r.currency))} ${esc(r.qualifier)}</span></span><span>Signed<span>${esc(amountText(r.signed_amount,r.currency))}</span></span><span>Payment<span>${esc(amountText(r.payment_amount,r.currency))} ${esc(r.payment_date)}</span></span></div>
   <small>${esc(r.review)} · ${esc(r.evidence)}</small><small>${esc(r.relationship)} · Group ${esc(r.overlap_group)}</small>
   <small>${esc(r.instrument_id)} · ${esc(r.statement_id)} · ${sourceSet(r.source_urls)}</small></article>`,$('moneyItems'));
  if(!a.length)$('moneyItems').textContent='No evidence matches these filters. Missing payment evidence does not establish that no money was paid.'
 }
 dlg.oninput=list;list()
}

function awardView(rows){
 const firms=uniq(rows.flatMap(p=>p.build.map(r=>r[0]))).sort();
 const packages=registerFor(rows).slice(1).filter(r=>r[3]==='Delivery contract');
 const tagged=new Set(packages.map(r=>r[0]));
 const shared=/^CON-GG-(126-PV[1-4]|160-(AL|BA|ME))$/;
 const box=toolsheet('Contractors and delivery packages',`<p>Each identified award or delivery package appears once. A programme link can cover many works. Counts cannot establish legal contract numbers, company shares or fees. A separate supervision award does not establish who built the asset.</p>
 <div class="toolLine">${toolOptions('awardFirm','Contractor',[['','Every contractor'],...firms.map(n=>[n,n])])}
 ${toolOptions('awardFilter','Award selection',[['','All named works'],['shared','Gambian solar and Wi-Fi lots'],['Works','Work-specific awards'],['Programme','Programme awards'],['missing','No package identifier']])}
 ${toolSearch('awardQ','Package, lot or role')}</div>
 <div class="toolLine"><p id="awardTotal" aria-live="polite"></p><button id="awardRead">Matching works</button><button id="awardExport">Export links</button></div><div id="awardItems"></div>`);
 const keyed=new Map(packages.map(r=>[r[0],r]));
 function render(){
  const firm=$('awardFirm').value,m=$('awardFilter').value,q=$('awardQ').value;
  const found=rows.filter(p=>p.build.length&&(!firm||p.build.some(r=>r[0]===firm))&&(!m||(m==='shared'?shared.test(p.buildReference):m==='missing'?!tagged.has(p.buildReference):p.buildScope===m))&&toolHits([p.name,p.id,p.buildRole,p.buildReference,...(keyed.get(p.buildReference)||[])],q));
  const links=new Map();for(const p of found){if(!links.has(p.buildReference))links.set(p.buildReference,[]);links.get(p.buildReference).push(p)}
  const shown=packages.filter(r=>links.has(r[0])),missing=found.filter(p=>!tagged.has(p.buildReference));
  $('awardTotal').textContent=fmt(shown.length)+' identified packages · '+fmt(found.length)+' works · '+uniqueParents(found)+' projects · '+fmt(missing.length)+' works without a package ID';
  $('awardRead').disabled=$('awardExport').disabled=!found.length;
  $('awardRead').onclick=()=>toolRows(found);
  $('awardExport').onclick=()=>exportData('Contractor_work_links.csv',[['work','project','participants','role','scope','package','status_or_reference','reported_date','package_members','sources'],...found.map(p=>{const r=keyed.get(p.buildReference)||[];return [p.id,parent(p).code,p.build.map(r=>r[0]).join(' | '),p.buildRole||r[5],p.buildScope,r[0],r[6],r[7],r[8],r[10]||p.sources.map(x=>x[1]).join(' | ')]})]);
  toolList([...shown,...missing],v=>Array.isArray(v)?`<article class="toolItem"><small>${esc(v[0])} · ${esc(v[4])} · ${esc(v[7])}</small><h3>${esc(v[5])}</h3>
   <b>${esc(v[8])}</b><p>${esc(v[6])}</p><small>${esc(v[9])}</small><div class="toolLine"><button data-packageid="${esc(v[0])}">View ${fmt(links.get(v[0]).length)} matching works</button>${sourceSet(v[10])}</div></article>`:
   `<article class="toolItem"><small>${v.id} · Package ID unconfirmed · ${esc(v.buildScope)}</small><b>${esc(v.name)}</b><p>${esc(v.build.map(r=>r[0]).join(' · '))} · ${esc(v.buildRole||'Role not specified')}</p><button data-unlinked="${v.id}">Read work</button></article>`,$('awardItems'));
  $('awardItems').onclick=e=>{const d=e.target.dataset;if(d.packageid)toolRows(links.get(d.packageid));if(d.unlinked)toolRows([project(d.unlinked)])}
 }
 box.oninput=render;render()
}

function precisionKey(){
 return `<div class="precisionKey"><span><i></i>Facility or site</span><span><i class="localRing"></i>Town or area</span><span><em></em>Existing route</span><span><em class="planLine"></em>Design</span><span><em class="broadLine"></em>Indicative</span><span><em class="shortLine"></em>Schematic</span></div>
 <p class="hint">Muted roads, railways and town dots provide geographic context only. A facility position may differ from the installed equipment. Numbered groups can mix precisions. Schematic lines connect reference places and cannot establish distance.</p><button data-showpoints="1">Browse shared locations</button>`
}
function sharedView(rows){
 const set=new Set(rows);
 const groups=[...sharedPoints.values()].map(a=>a.filter(p=>set.has(p))).filter(a=>a.length>1).sort((a,b)=>b.length-a.length);
 const dialog=toolsheet('Shared locations',toolSearch('pointQ','Place or facility')+'<p id="pointTotals"></p><div id="pointList"></div>');
 function render(){
  const q=norm($('pointQ').value),hits=groups.filter(a=>a.some(p=>norm([p.loc,p.country,p.id,p.name]).includes(q)));
  $('pointTotals').textContent=fmt(hits.length)+' shared points · '+fmt(hits.flat().length)+' matching or co-located works. A shared point can represent a town or a facility.';
  toolList(hits,a=>`<article class="toolItem"><h3>${esc((a[0].loc||a[0].country))} · ${a.length} works</h3><small>${esc(a[0].country)} · ${a[0].xy[0].map(t=>t.toFixed(4)).join(', ')} (longitude, latitude)</small>
  <div class="toolLine"><button data-pointgroup="${a[0].id}">View group on map</button></div>
  ${a.map(p=>`<div><button class="link" data-pointwork="${p.id}">${esc(p.name)}</button> ${esc(p.basis)}</div>`).join('')}</article>`,$('pointList'),10)
 }
 dialog.onclick=e=>{
  const d=e.target.dataset;
  if(d.pointgroup)toolRows(groups.find(g=>g[0].id===d.pointgroup),'Map');
  if(d.pointwork){dialog.close();openProject(d.pointwork,true)}
 };
 dialog.oninput=render;render()
}

function selectionMap(canvas,rows,focus='',corridor=false,names=[]){
 const ctx=canvas.getContext('2d'),w=840,h=320;
 canvas.width=w*2;canvas.height=h*2;ctx.scale(2,2);
 ctx.fillStyle='#e2eeed';ctx.fillRect(0,0,w,h);
 const pts=rows.flatMap(p=>p.xy);
 if(!pts.length){ctx.fillStyle='#27534d';ctx.font='20px Atlas, sans-serif';ctx.fillText('No verified map positions in this selection',35,155);return}
 const [x0,x1,y0,y1]=pts.reduce(([l,r,b,t],[x,y])=>[Math.min(l,x),Math.max(r,x),Math.min(y,b),Math.max(t,y)],[180,-180,90,-90]);
 const cos=Math.cos(Math.PI*(y0+y1)/360),scale=Math.min((w-126)/Math.max(1.7,(x1-x0)*cos),(h-88)/Math.max(1,y1-y0));
 const xy=([x,y])=>[w/2+(x-(x0+x1)/2)*cos*scale,h/2-(y-(y0+y1)/2)*scale];
 function path(points){ctx.moveTo(...xy(points[0]));for(let i=1;i<points.length;i++)ctx.lineTo(...xy(points[i]))}
 function trace(c){if(typeof c[0][0]==='number')path(c);else c.forEach(trace)}
 ctx.strokeStyle='#a6bcb6';ctx.lineWidth=1;
 const labels=[];
 for(const f of world.countries.features){
  const b=insetExtent(f);
  if(b&&(xy([b[0],b[1]])[0]>w||xy([b[2],b[3]])[0]<0||xy([b[0],b[1]])[1]<0||xy([b[2],b[3]])[1]>h))continue;
  const a=f.properties,n=[a.NAME,a.ADMIN,a.NAME_LONG,a.BRK_NAME].map(z=>z==='Dem. Rep. Congo'?'DR Congo':z).find(z=>names.includes(z));
  ctx.beginPath();trace(f.geometry.coordinates);ctx.fillStyle=n?'#e0eadb':'#f9f9f3';ctx.fill('evenodd');ctx.stroke();
  if(n&&!corridor)labels.push([n,[a.LABEL_X,a.LABEL_Y]])
 }
 ctx.lineJoin='round';
 const ordered=rows.filter(p=>p.xy.length).sort((a,b)=>Number(a.id===focus)-Number(b.id===focus)||Number(a.xy.length===1)-Number(b.xy.length===1));
 for(const p of ordered){
  const hit=p.id===focus;
  ctx.globalAlpha=focus&&!hit?.36:1;
  const col=p.euOnly?'#bb6e16':corridor&&p.id==='GG-249-05'?'#9c4c89':p.xy.length>1?'#225982':'#126950';
  ctx.beginPath();
  if(p.xy.length>1){
   for(const a of fragments(p))path(a);
   ctx.strokeStyle='white';ctx.lineWidth=hit?10:6;ctx.stroke();
   ctx.setLineDash(({Design:[15,4,3,4],Schematic:[5,5],Indicative:[11,4]})[routeClass(p)]||[]);
   ctx.lineWidth=hit?7:3.7;ctx.strokeStyle=col;ctx.stroke()
  }else{
   const [x,y]=xy(p.xy[0]);ctx.arc(x,y,hit?10:rows.length>180?4:6.5,0,Math.PI*2);
   ctx.fillStyle=p.tier==='Site reference'?col:'#fff';ctx.fill();ctx.strokeStyle=p.tier==='Site reference'?'#fff':col;ctx.lineWidth=2;ctx.stroke()
  }
  ctx.globalAlpha=1;ctx.setLineDash([])
 }
 const label=(title,pos,dx=0,dy=0)=>{
  const [x,y]=xy(pos);if(x<12||x>w-12||y<14||y>h-6)return;
  ctx.font='600 16px Atlas, sans-serif';ctx.textAlign='center';ctx.lineWidth=4;ctx.strokeStyle='#fafbf6';ctx.fillStyle='#263f41';
  const half=ctx.measureText(title).width/2+5,l=Math.min(w-half,Math.max(half,x+dx));
  ctx.strokeText(title,l,y+dy);ctx.fillText(title,l,y+dy)
 };
 if(corridor){
  [['Lobito',[13.57,-12.37],0,-16],['Caála',[15.56,-12.85],0,27],['EN140',[16.4,-9.78],0,-15],['Luau / Dilolo',[22.28,-10.7],-26,-20],['Jimbe',[24.02,-11.11],-2,28],['Kolwezi',[25.46,-10.71],16,-18],['Chingola',[27.88,-12.53],-30,29],['Sakania',[28.56,-12.75],40,-8],['Angola',[18,-11.25]],['DR Congo',[26.4,-9.57]],['Zambia',[25.1,-13.1]]].forEach(a=>label(...a))
 }else if(rows.length<500)labels.forEach(a=>label(...a))
}
function corridorRows(){return geo.lobito.map(t=>project(t[0]))}
function corridorView(id=''){
 const rows=corridorRows();
 const parts=['Atlantic terminal and Angolan line','DR Congo · existing line','Zambia · proposed extension and crossing','EN140 · feeder road'];
 const dialog=toolsheet('Lobito Corridor',`<p>Angola, DR Congo and Zambia · 10 works in two projects. Eight have map references. Pick a component to follow its evidence.</p>
 <canvas id="lobitoMap" class="reportMap" role="img" aria-label="Lobito terminal and railway to DR Congo, proposed line to Chingola, Jimbe border post and EN140 feeder road"></canvas>
 <p class="subtle">Blue shows the existing corridor and feeder road. Purple shows the proposed railway to Zambia. Dashes indicate approximate connections. Natural Earth boundaries.</p>
 <div id="lobitoPaths">${parts.map((t,i)=>`<div><b>${t}</b>${geo.lobito.filter(r=>r[1]===i).map(r=>`<button data-segment="${r[0]}">${esc(r[2])}</button>`).join('')}</div>`).join('')}</div>
 <div id="segBody" aria-live="polite"></div><div class="toolLine"><button id="briefLobito">Two-page brief</button><button id="wholeLobito">All components</button><button id="lobitoMapGo">Map</button><button id="lobitoRead">Works</button><button id="lobitoCopy">Copy corridor link</button></div>`);
 function segment(id){
  const data=geo.lobito.find(r=>r[0]===id),p=data&&project(id),chosen=p?[p]:rows;
  selectionMap($('lobitoMap'),rows,p?.id||'',true,['Angola','DR Congo','Zambia']);
  dialog.querySelectorAll('[data-segment]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.segment===p?.id)));
  $('segBody').innerHTML=p?`<h3>${esc(p.name)}</h3><small>${esc(p.country)} · ${esc(p.basis)} · ${p.id}</small><p>${esc(data[3])} ${esc(p.note)}</p><p>${link(['Corridor source',data[4]])} · ${link(['Work evidence',data[5]])}</p>
   <b>${esc(p.support)} · ${esc(p.supportScope||'Scope unconfirmed')}</b><p>${esc([...parent(p).money,...p.money].map(r=>Array.isArray(r)?r.join(' · '):r).join(' / ')||'No amount identified.')} Programme amounts may be shared.</p>
   ${trackRows([p]).map(r=>`<p class="subtle">${r.year} · ${r.track} · ${esc(r.note)} ${link(['Source',r.source])}</p>`).join('')}`:
   '<p>One shared crossing counts once. The bridge and drainage packages have no verified positions. A planned alignment does not establish construction. Select a work to see its funding and history.</p>';
  $('lobitoMapGo').disabled=!chosen.some(r=>r.xy.length);$('lobitoMapGo').onclick=()=>toolRows(chosen,'Map');
  $('lobitoRead').onclick=()=>toolRows(chosen);$('lobitoCopy').onclick=()=>toolLink({corridor:'lobito',segment:p?.id||''})
 }
 $('briefLobito').onclick=()=>reportView(rows,['Angola','DR Congo','Zambia'],2026,true);$('wholeLobito').onclick=()=>segment('');
 $('lobitoPaths').onclick=e=>{if(e.target.dataset.segment)segment(e.target.dataset.segment)};
 segment(id)
}

function editionUpdate(){
 const a=all.filter(p=>!p.euOnly),fresh=a.filter(p=>p.since69==='project'),component=a.filter(p=>p.since69==='component');
 return `<section class="scaleCard"><h3>What changed since Stage 69?</h3>
 <p>${uniqueParents(fresh)} new Global Gateway projects account for ${fresh.length} new works. A further ${component.length} were identified in existing projects. No previous work was removed or replaced. The location review placed 15 of 164 previously unplaced works and refined another 96 records. Seven additions have no position. ${a.filter(p=>!p.xy.length).length} works still lack a location.</p>
 <p>Operator entries now support individual Gambian solar status reports directly. The finance review separates proposed and signed currencies, including the Nigerian hybrid mini-grid loan. An unresolved ID conflict remains in the Commission profiles.</p>
 <div class="toolLine"><button data-revision="added79">New works</button><button data-revision="geo79">Location review</button><button data-screens="1">Inclusion and location decisions</button></div></section>`
}
function screensView(){
 const box=toolsheet('Scope and location decisions',`<p>Decisions reflect the evidence available in this edition. A programme figure alone cannot identify individual facilities. The review of 170 single-work projects includes checks against earlier records.</p>
 <div class="toolLine">${toolOptions('screenMode','Review',[['pilots','Priority programmes'],['expansion','Additional projects'],['single','Single-work projects'],['gaps','Location gaps at Stage 69']])}${toolSearch('screenQ','Programme or decision')}<button id="reviewDownload">Download matches</button></div><p id="screenTotal"></p><div id="screenItems"></div>`);
 function render(){
  const rows=geo.screen79[$('screenMode').value].filter(r=>toolHits(r,$('screenQ').value));
  $('screenTotal').textContent=fmt(rows.length)+' decisions';
  $('reviewDownload').disabled=!rows.length;$('reviewDownload').onclick=()=>objectCSV('Screening_'+$('screenMode').value+'.csv',rows);
  toolList(rows,r=>`<article class="toolItem"><small>${esc(r.code||r.work_id)} · ${esc(r.region||r.country)}</small><h3>${esc(r.work_id?r.work:r.project)}</h3><b>${esc(r.decision)}</b><p>${esc(r.rationale||r.assessment)}</p>
  ${sourceSet(r.evidence||r.sources||r.check_references||r.existing_references)}</article>`,$('screenItems'))
 }
 box.oninput=render;render()
}

const editionTag='GG-79 · 27 December 2026';
function reportView(rows,names,y=2026,corridor=false,filtered=false){
 if(!rows.length)return;
 const title=corridor?'Lobito Corridor':names.join(' / ')||'Worldwide';
 const count=summaryCounts(rows,y),mapped=rows.filter(p=>p.xy.length),unplaced=rows.length-mapped.length;
 const projectCount=uniqueParents(rows),eu=rows.filter(p=>p.euOnly).length;
 const events=instrumentRows(rows),number=t=>uniq(events.filter(r=>!t||r.event_type===t).map(r=>r.project_id)).length;
 const codes=new Map(rows.map(p=>[parent(p).code,parent(p)]));
 const params={brief:corridor?'lobito':'countries',places:names.join('|'),through:y,edition:'79',set:selectedIds(rows),subset:filtered?'1':'0'};
 const dest=atlasHome+'#'+new URLSearchParams(params);
 const label=corridor?'Corridor brief':names.length>1?'Country comparison':'Geographic brief';
 const heading=n=>`<div class="paperHead">EU Global Gateway &nbsp; / &nbsp; Infrastructure atlas <span>${n} / 2</span></div>`;
 const foot=`<div class="paperFoot"><span>Mapping by Hugh Lamarque · ${editionTag}</span> <a href="${esc(dest)}" target="_blank" rel="noopener">Reopen this selection ↗</a></div>`;
 const refs=new Map();
 function cite(code,description,url){
  if(url&&/^https?:/.test(url)&&!refs.has(url))refs.set(url,[code,description,url])
 }
 const leaders=drivers(rows);
 for(const [c,a] of leaders){
  cite(c.code,c.name,c.src[1]);
  const p=a.find(p=>datedCompletion(p,y))||a[0];
  const e=datedCompletion(p,y)||p.events.filter(e=>e[0]<=y&&e[4]!=='list').at(-1);
  if(e)cite(p.id,p.name,e[3])
 }
 if(corridor)for(const r of geo.lobito)cite(r[0],'Corridor connection',r[4]);
 for(const r of events.filter(t=>t.review==='Source checked').sort((a,b)=>Number(!!b.payment_date)-Number(!!a.payment_date)))cite(r.project_id,r.instrument+' · '+r.status,r.source_urls.split(' | ')[0]);
 for(const p of rows)for(const r of p.sources)cite(p.id,r[0],r[1]);
 const short=v=>esc(v.length>80?v.slice(0,77)+'…':v);
 const metrics=(a)=>'<div class="paperStats">'+a.map(([n,t])=>`<span><b>${fmt(n)}</b>${t}</span>`).join('')+'</div>';
 const selectedGeo=names.map(n=>esc(n)+' · '+fmt(rows.filter(p=>hitsPlace(p,[n])).length)).join(' &nbsp; / &nbsp; ');
 const pct=(n,d)=>d?(n*100/d).toFixed(1)+'%':'—';
 const sources=[...refs.values()].slice(0,7);
 const box=toolsheet(label,`<div class="toolLine briefTools"><button id="printSelection">Print or save PDF</button><button id="briefCSV">Selection CSV</button><button id="briefGeo">GeoJSON</button><button id="briefLink">Copy link</button><button id="briefRead">Records</button></div>
 <div id="reportPaper"><section class="atlasPaper">${heading(1)}
 <h1>${esc(title)}</h1><p>${label} · Through ${y} · ${filtered?'Selected works':'Full selection'} · ${eu?fmt(eu)+' other EU-backed works included, marked in amber':'Global Gateway'}</p>
 ${metrics([[count[0],'Distinct works'],[count[1],'Projects'],[mapped.length,'Mapped'],[unplaced,'Unplaced']])}
 <canvas class="reportMap" id="briefMap" role="img" aria-label="Map of ${esc(title)} with ${mapped.length} works with geographic references"></canvas>
 <p class="paperKey"><b>●</b> Facility or site &nbsp; <b>○</b> Locality or area &nbsp; <strong>━</strong> Existing reference &nbsp; <strong>┄</strong> Approximate or design route ${corridor?' &nbsp; <i>┄ Proposed Zambia railway</i>':''}</p>
 <p class="subtle">Natural Earth · © OpenStreetMap contributors · GeoNames. Positions may coincide. A mapped facility does not identify individual equipment. ${corridor?'The bridge and drainage packages on EN140 remain unplaced.':'Linework can show a wider route than the works cover.'}</p>
 ${names.length>1?`<p>${selectedGeo}. Shared works count once in the combined figure.</p>`:''}
 <h2>Largest programmes in this selection</h2>
 ${leaders.map(([c,a])=>`<div class="paperBar"><span>${short(c.name)}</span><b>${fmt(a.length)} · ${pct(a.length,rows.length)}</b><i style="width:${100*a.length/rows.length}%"></i></div>`).join('')}
 <p>These ${leaders.length} leading projects account for ${pct(leaders.reduce((n,[,a])=>n+a.length,0),rows.length)} of works. Each work has equal weight regardless of cost or size.</p>
 ${foot}</section>
 <section class="atlasPaper">${heading(2)}<h1>Delivery and evidence</h1>
 <p>${esc(title)} · Through ${y} · ${fmt(rows.length)} works</p>
 ${metrics([[count[2],'Reported complete'],[count[3],'Dated completions'],[count[2]-count[3],'Date unknown'],[count[0]-count[2],'No completion report']])}
 <p>Of ${count[1]} projects, ${count[4]} have all selected works reported complete, ${count[5]} have some and ${count[6]} have none. A listing or the date of a status report cannot establish an opening year.</p>
 <h2>Financial evidence · full edition</h2>
 <p>${number()} of ${projectCount} projects have reported amounts. ${number('Signature')} have financing signature evidence and ${number('Payment')} have a confirmed payment in this review. A programme loan may cover several facilities. Missing evidence does not establish zero spending.</p>
 <h2>Selected sources</h2><table><thead><tr><th>Atlas ID</th><th>Subject</th><th>Source</th></tr></thead><tbody>${sources.map(([id,text,url])=>`<tr><td>${esc(id)}</td><td>${short(text)}</td><td>${link([new URL(url).hostname.replace(/^www\./,'').replace('data.consilium.europa.eu','Council of the EU').replace('international-partnerships.ec.europa.eu','European Commission').replace('eeas.europa.eu','EEAS'),url])}</td></tr>`).join('')}</tbody></table>
 <p>For the full work list and source links, save the selection CSV and GeoJSON with this brief. Unplaced works have null geometry. The link reopens the listed IDs using the available edition.</p>
 <p class="subtle">Suggested citation · Hugh Lamarque, <em>EU Global Gateway infrastructure atlas</em>, ${esc(title)}, ${editionTag}. Independent research. Global Gateway connections are distinguished from other EU support.</p>
 ${foot}</section></div>`);
 box.classList.add('paperMode');box.addEventListener('close',()=>box.classList.remove('paperMode'),{once:true});
 selectionMap($('briefMap'),rows,'',corridor,names);
 $('briefLink').onclick=()=>toolLink(params);$('briefRead').onclick=()=>toolRows(rows);
 const records=rows.map(p=>({edition:editionTag,selection:title,through:y,work_id:p.id,work:p.name,project_id:parent(p).code,project:parent(p).name,countries:p.country,designation:p.designation,infrastructure:p.type,location:p.loc,precision:p.tier,basis:p.basis,reported_complete:delivered(p,y)?'Yes':'Unconfirmed',completion_year:datedCompletion(p,y)?.[0]||'',support:p.support,scope:p.supportScope,finance_ids:statementRows([p]).map(r=>r[0]).join(' | '),source_urls:uniq([...p.sources.map(r=>r[1]),...p.events.filter(e=>e[0]<=y).map(e=>e[3])]).join(' | '),profile:atlasHome+'#profile='+p.c[0]}));
 $('briefCSV').onclick=()=>objectCSV('GG_79_selection.csv',records);
 $('briefGeo').onclick=()=>{
  const geometry=new Map(geoFeatures(mapped).features.map(r=>[r.id,r.geometry]));
  const fc={type:'FeatureCollection',name:title,features:records.map(r=>({type:'Feature',id:r.work_id,properties:r,geometry:geometry.get(r.work_id)||null}))};
  const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(fc)],{type:'application/geo+json'}));a.download='GG_79_selection.geojson';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000)
 };
 $('printSelection').onclick=()=>{
  $('paperPrint')?.remove();const el=document.createElement('div');el.id='paperPrint';el.innerHTML=$('reportPaper').innerHTML;
  const image=document.createElement('img');image.className='reportMap';image.alt=$('briefMap').getAttribute('aria-label');image.src=$('briefMap').toDataURL();el.querySelector('canvas').replaceWith(image);
  document.body.append(el);document.body.classList.add('printingAtlas');
  addEventListener('afterprint',()=>{el.remove();document.body.classList.remove('printingAtlas')},{once:true});
  window.print()
 }
}
function restoreBrief(q){
 const rows=fromIds(q.get('set'));
 if(!rows.length){notify('This selection has no matching works in this edition.');return}
 const names=uniq((q.get('places')||'').split('|').filter(n=>countryNames.includes(n))).slice(0,3);
 reportView(rows,names,Math.min(2026,Math.max(2021,Number(q.get('through'))||2026)),q.get('brief')==='lobito'&&rows.length===10&&rows.every(p=>corridorRows().includes(p)),q.get('subset')==='1')
}

let backgroundBox;
const geoCache=new Map();
function contextLines(key,box){
 if(!geoCache.has(key)){
  const src=key==='tradeRoads'?geo.tradeRoads:network[key];
  geoCache.set(key,src.map(line=>{
   let x0=180,x1=-180,y0=90,y1=-90;
   for(const [x,y] of line){x0=Math.min(x0,x);y0=Math.min(y0,y);x1=Math.max(x1,x);y1=Math.max(y1,y)}
   return {x0,y0,x1,y1,line}
  }))
 }
 const w=box.getWest(),e=box.getEast(),t=box.getNorth(),b=box.getSouth(),out=[];
 for(const r of geoCache.get(key))if(r.x1>=w&&r.x0<=e&&r.y0<=t&&r.y1>=b)out.push(r.ll??=r.line.map(ll));
 return out
}

function methods(){
 const audit=geo.review,ex=audit.filter(v=>v.decision==='Excluded'),un=all.filter(p=>scopeOK(p)&&!p.xy.length);
 $('page').innerHTML=`<article class="article"><div class="pagetop"><h2>Sources &amp; method</h2><div class="action"><button data-page="Overview">Project profiles</button><button data-page="Map" class="primary">Return to map</button></div></div>
 <p>Independent research by Hugh Lamarque · 27 December 2026</p><p>For corrections or enquiries, contact <a href="mailto:hugh.lamarque@gmail.com?subject=EU%20Global%20Gateway%20Atlas">hugh.lamarque@gmail.com</a>. A project name or map link helps identify the record.</p>
 ${editionUpdate()}${updateRibbon()}<details class="gap-index release"><summary>Release notes · Stages 24–79 · 27 December 2026</summary><ol start="40">${geo.updates.slice(17).map(row=>'<li>'+esc(row[2])+'</li>').join('')}</ol><details><summary>Previous edition · Stages 24–39</summary><ol start="24">${geo.updates.slice(1,17).map(row=>'<li>'+esc(row[2])+'</li>').join('')}</ol><p>Of 14 additional candidates, eight were included and six were deferred or already represented. Seven earlier works now have 64 component records between them. Each earlier link opens the first component. Six electricity works were also added under the existing Central American programme.</p></details><div class="action"><button id="changesCSV">Dated change log</button><button id="latestScreen">New project decisions</button><button id="splitCSV">Stage 37 work IDs</button><button id="candidateCSV">Stage 37 decisions</button></div></details>
 <h3>Using the atlas</h3><p>Choose <b>Multiple</b> to combine infrastructure types. <b>Map layers</b> lets you select works in the map window. That group stays fixed until you remove the limit. In <b>Analysis</b> select a year bar to inspect the works behind the chart. The <b>Data</b> screen sorts records, searches amounts and copies a link to the current results.</p><p>Select a country on the map or in Map filters. Choose an infrastructure type to narrow the results. Open Country profiles and select Compare countries to examine up to three countries. A combined figure counts a shared work only once. Choose a number to see its works, map or export them. Use <b>Colour by</b> to compare stages, funding or location quality. Select a numbered group to explore its sites. <b>Reset map</b> clears every filter, stops playback and returns to the worldwide Global Gateway layer. To include other EU-backed works, choose <b>Both layers</b> under Coverage.</p>
 ${addGuide()}<h3>What is included?</h3><p>The country list in an official announcement can differ from the countries with identified physical works. The screening download keeps these fields separate. Country counts use the work records.</p><p>This independent atlas follows named physical works that official sources associate with Global Gateway. It covers infrastructure across all five partnership areas, including proposed works. Browse <button class="link" data-act="extra">projects outside the 2026 flagship list</button> or select a project to check the original evidence. The register is a snapshot. Coverage varies and gaps do not establish an absence of investment.</p>
 <p>We compared the <a href="https://data.consilium.europa.eu/doc/document/ST-16415-2025-INIT/en/pdf" target="_blank" rel="noopener">2026 Council list</a> with earlier editions, the <a href="https://international-partnerships.ec.europa.eu/policies/global-gateway/global-gateway-projects_en" target="_blank" rel="noopener">Commission directory</a> and EU delegation, government, operator and lender records. Flagship status alone does not establish EU financing. A project may remain eligible if it has separate evidence beyond the list.</p>
 <button data-register="1">Explore initiative register</button> <button id="screenCSV">Download screening register</button>
 <details class="gap-index"><summary>${ex.length} excluded or consolidated candidates</summary>${ex.map(v=>'<p><b>'+link([v.title,v.source])+'</b><br>'+esc(v.reason)+'</p>').join('')}</details>
 ${missingList(un)}
 <h3>Reading the map</h3><p>A project may contain several separate physical investments. Numbers count mapped works or distinct projects per group. Projects may span several groups and types. Counts reflect the detail of the sources, not investment value. Rings show the mix of categories or participant mentions. Select a group to zoom in or spread the symbols. Fine spokes point back to their original locations. Unlocated works stay in the totals, profiles and Dataset. Use Location to filter by precision or see unplaced works without changing map colours.</p>
 <p>Points include settlement, island and area references. Short dashes show schematic connections. Longer dashes mark indicative routes. A site reference may still refer to the vicinity of a facility. Even a detailed line may follow an older alignment. These locations cannot establish exact boundaries or distances. Select a symbol to see its location basis. A country filter follows component-level tags when available. International works retain their linked countries.</p>
 <h3>Time and evidence</h3><p>Delivery distinguishes a dated opening, commissioning or completion from an observed status. The delivery year is the first such milestone in the active timeline. A project can have some completed works while other works are planned or under construction. Project status covers the whole recorded project, even in a filtered view.</p><p>The timeline begins in December 2021. Under Data, download one row per selected work or parent project. The project export reports matching works and the full project size separately. GeoJSON exports a point or line per mapped work, including approximate locations. Several works can share a reference. Events before the launch and 2021 events with no confirmed month appear in project history only. An earlier stage may be carried forward when the project enters the register. The chart button separates dated actions, status reports, flagship listings and research reviews. Annual bars count entries in Works mode and distinct parent projects in Projects mode. A project may appear in several categories. Actions include tender notices and financing announcements. A report that a site is operating does not establish its opening date. A listing shows programme inclusion only. Review entries carry no claim that work occurred in 2026. The project history names each kind of evidence. A blank year means we found no dated entry for that selection.</p>
 <p>Through year retains earlier records. Single year requires an entry in the chosen year. Colours show the furthest recorded stage through that year. Planned works include proposals. Preparation covers studies, approval and tendering. Financing covers documented commitments. Construction and completion require reports of works or delivery. Newer preparatory work may coexist with earlier financing. Project profiles can include physical entries before an initiative first appeared on a flagship list. Future targets are excluded from the playback.</p>
 <h3>Finance and construction</h3><button id="contractCSV">Download reviewed finance and contracts · both layers</button><p>One delivery package can include several legal contracts and cover multiple works. The last two reviews link each identified programme or work package to its sources. One row can cover several works. Dates can refer to an announcement, contract or confirmation. A review identifier links the same instrument across different work records.</p><p>Analysis follows active map filters. Select Full layer to compare all records in the chosen layer. Switch between works and distinct parent projects. Map selection uses the open investment, selected group or active filters, including records outside the viewport. A project is counted once per organisation when comparing projects. Multiple organisations may share a record. Where supplied only at programme level, participant names identify the wider project. A named finance partner does not imply a verified contribution to every component.</p>
 <p>Use Colour by → Financing scope to separate shared programmes from work-level evidence. Financing evidence identifies a documented form of backing, including non-EU finance. Grants, loans, guarantees and contracts may cover the same investment. Read the amount labels and linked evidence before comparing them. Shared project figures can appear on multiple cards. Do not sum these figures. Blank or unconfirmed fields mean evidence was insufficient. Origin identifies an institution’s home base where known. It does not identify the source of every euro or the nationality of site workers.</p>
 <button id="amountCSV">Download financial statements · both layers</button>
 <p>Each row records a reported figure or a group of related figures, the original source, scope, currency and date where given. A blank numeric field indicates a combined or unresolved amount. Some figures describe proposals.</p>
 <h3>Geography and licences</h3><p>Selected background roads in Africa come from Hugh Lamarque’s <a href="https://lamarque-mapping.github.io/Transport-Corridors/" target="_blank" rel="noopener">African Trade Corridors</a>. They do not indicate Global Gateway funding. Place references include <a href="https://www.geonames.org/" target="_blank" rel="noopener">GeoNames</a> (CC BY 4.0). Ugandan school references credit the Uganda Bureau of Statistics and HOT Uganda. Sierra Leone boundary checks use geoBoundaries and SimpleMaps (CC BY 4.0). The selection files preserve source links. Corridor diagrams illustrate documented connections and do not provide measured route lengths.</p><p>Selected rail, road, school and address references © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap contributors</a> via Geofabrik extracts. Adapted reference geometry is available under the <a href="https://opendatacommons.org/licenses/odbl/1-0/" target="_blank" rel="noopener">ODbL 1.0</a>. Indian metro station positions © OpenStreetMap contributors via <a href="https://bharatlas.com/view/urban_rail_stations" target="_blank" rel="noopener">Bharatlas</a>, ODbL 1.0. Selected place references use <a href="https://www.gem.wiki/Gorou_Banda_solar_farm" target="_blank" rel="noopener">Global Energy Monitor</a> for Gorou Banda and <a href="https://openadmindata.org/kh/communes/kaoh-khsach-tonlea-081004/" target="_blank" rel="noopener">Open Admin Data</a> for Cambodia. Rail positions describe reference locations and do not establish where work has started. The following extracts include the station nodes, source ways and revised geometry. Adapted OpenStreetMap features are available under ODbL 1.0.</p><div class="action"><button id="sourceStations">Station positions</button><button id="trackIDs">Railway references</button><button id="revisedGeo">Revised locations · GeoJSON</button></div><p>World boundaries, disputed lines, ports, roads and the railway archive use <a href="https://www.naturalearthdata.com/" target="_blank" rel="noopener">Natural Earth</a> public-domain data. Roads and ports use version 5.0.0 and railways use 4.1.0 at 1:10 million, simplified for display. Reference networks appear when zoomed in. They do not confirm service or describe current investment. Names and boundaries imply no position on legal status.</p>
 <p>Bogotá Line 2 station footprints and route were adapted from Empresa Metro de Bogotá, Datos Abiertos Bogotá (<a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a>). Positions refer to planned works. The additional location review draws on national agencies, project documents, <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap contributors</a> via Mapcarta and the Juru Western Chui survey (CC BY 4.0). Some health facility positions are adapted from <a href="https://data.humdata.org/dataset/health-facilities-in-sub-saharan-africa" target="_blank" rel="noopener">Maina et al., Health Facilities in Sub-Saharan Africa (2019), via HDX</a>, CC BY 4.0. Location references include <a href="https://www.geonames.org/" target="_blank" rel="noopener">GeoNames</a> (<a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a>), project documents and the sources on each investment. Map software by <a href="https://leafletjs.com/" target="_blank" rel="noopener">Leaflet</a>. The interface derives from <a href="https://lamarque-mapping.github.io/Transport-Corridors/" target="_blank" rel="noopener">African Trade Corridors</a>.</p></article>`;
 $('splitCSV').onclick=()=>exportData('Replaced_works.csv',geo.replacements);
 $('candidateCSV').onclick=()=>exportData('Project_decisions.csv',geo.candidates);
 $('latestScreen').onclick=()=>exportData('Global_Gateway_candidate_decisions.csv',geo.review69[0]);
 $('sourceStations').onclick=()=>exportData('Metro_stations_ODbL.csv',geo.review69[1]);
 $('trackIDs').onclick=()=>exportData('Rail_references_ODbL.csv',geo.review69[2]);
 $('revisedGeo').onclick=()=>{
  const past=s;try{s={...defaults};saveGeo(all.filter(p=>p.revisions.some(i=>i>=54&&i<=61)),'Global_Gateway_revised_locations.geojson')}finally{s=past}
 };
 $('changesCSV').onclick=()=>exportData('Global_Gateway_changes_2026-12-27.csv',geo.updates);
 $('contractCSV').onclick=()=>exportData('Reviewed_packages.csv',geo.instruments);
 $('amountCSV').onclick=()=>exportData('Reported_figures_2026-12-27.csv',geo.statements);
 $('screenCSV').onclick=()=>{const fields=Object.keys(audit[0]);exportData('Screening_register.csv',[fields,...audit.map(v=>fields.map(k=>v[k]))])}
}

const outside='EU support · GG unconfirmed';
const scopeChoices=[['','Global Gateway'],['Council flagship','2026 Council flagships'],['Additional project','Beyond the 2026 list'],[outside,'Other EU support'],['Both','Both layers']];
const scopeOK=o=>s.scope==='Both'||(s.scope?o.designation===s.scope:!o.euOnly);
const facilityOK=p=>Object.keys(evidenceFilters).every(k=>covers(p,k))&&(!s.country||p.country.split(' · ').includes(s.country))&&scopeOK(p)&&(!s.batch||p.group===s.batch);
const byProject=new Map();
const uniqueParents=rows=>new Set(rows.map(p=>p.c[0])).size;
function layerNote(rows){
 const n=rows.filter(p=>p.euOnly).length;
 return n?'<div class="widerNote">'+n+(n===1?' EU-backed record':' EU-backed records')+' with no confirmed Global Gateway link. Amber outlines mark these on the map.</div>':''
}
const noteEU=p=>p.euOnly?'<span class="widerTag">EU support · GG unconfirmed</span>':'';
const scopeName=()=>scopeChoices.find(v=>v[0]===s.scope)?.[1]||'Global Gateway';
const scopeFor=c=>scopeOK(c)?s.scope:c.euOnly?outside:'';
let compareProjects=false;
function ranking(rows,k){
 if(!compareProjects)return rank(rows,k,compareBy);
 const sets=new Map();
 for(const p of rows)for(const v of vals(p,k,compareBy)){
  if(!sets.has(v))sets.set(v,new Set());sets.get(v).add(p.c[0])
 }
 return [...sets].map(([v,m])=>[v,m.size]).sort((a,b)=>a[0]==='Unconfirmed'?1:b[0]==='Unconfirmed'?-1:b[1]-a[1]||a[0].localeCompare(b[0]))
}
function projectGroups(c){
 const groups=uniq(profileRecords(c).map(p=>p.group).filter(Boolean)).sort();
 return groups.length?field('Group','batch',[['','All groups'],...groups.map(t=>[t,t])]):''
}
const fieldTypes={Power:'Energy',Grid:'Energy',Water:'Water & environment',Waste:'Water & environment',Environment:'Water & environment',Digital:'Digital',Health:'Social infrastructure',Education:'Social infrastructure',Industry:'Industry',Other:'Other'};
function countryView(which,active=page==='Overview'?projectSelection:page==='Analysis'?useSelection:hasSelection()){
 let dlg=$('countrySheet');
 if(!dlg){dlg=document.createElement('dialog');dlg.id='countrySheet';dlg.setAttribute('aria-label','Country profile');document.body.appendChild(dlg)}
 dlg.classList.remove('compareMode');
 const records=active?currentSelection():all.filter(scopeOK), options=uniq(records.flatMap(p=>p.country.split(' · '))).sort((a,b)=>a.localeCompare(b));
 if(!options.includes(which))which='';
 const rows=which?records.filter(p=>p.country.split(' · ').includes(which)):records;
 const titles=uniq(rows.map(parent)).sort((a,b)=>a.name.localeCompare(b.name));
 const bucket=(fn)=>{
  const groups=new Map();
  for(const p of rows){let a=fn(p);if(!groups.has(a))groups.set(a,[]);groups.get(a).push(p)}
  return [...groups].map(([k,g])=>[k,g.length,uniqueParents(g)]).sort((a,b)=>b[projectsMode()?2:1]-a[projectsMode()?2:1]||a[0].localeCompare(b[0]))
 };
 function bars(a,k){
  const unit=projectsMode()?2:1;let max=Math.max(1,...a.map(v=>v[unit]));
  return a.map(([name,n,p])=>'<button class="cbar" data-f="'+k+'" data-v="'+esc(name)+'"><span>'+esc(name)+'</span><b>'+p+'</b><b>'+n+'</b><i style="width:'+100*(projectsMode()?p:n)/max+'%;background:'+colour(name)+'"></i></button>').join('');
 }
 const cap='<div class="miniCap"><span></span><b>Projects</b><b>Works</b></div>';
 dlg.innerHTML='<div class="countryHead"><small>'+esc(scopeName())+' &nbsp; / &nbsp; '+(active?rng():'2021–2026')+'</small><button aria-label="Close country profile" id="closeCountry">×</button></div>'+scopeTools(active,'country')+'<div class="countryTitle">'+select('countryCard',[['','World'],...placesForSelect(options)],which,'Select a country')+'<button id="openCompare">Compare countries</button><button class="primary" id="visitCountry">View map</button></div>'+
 stats([[titles.length,'Projects'],[rows.length,'Investments'],[rows.filter(p=>p.xy.length).length,'Mapped'],[rows.filter(p=>!p.xy.length).length,'Unplaced']])+
 (rows.some(p=>p.euOnly)?'<p class="widerNote">Includes EU-backed works whose Global Gateway link is unconfirmed.</p>':'')+
 '<div class="toolLine"><button id="countryBrief">Two-page brief</button></div>'+scalePanel(rows,active?s.year:2026)+nationChart(rows,active?s.year:2026)+missingInCountry(rows)+'<p class="hint">Select a bar for its map. A project can appear under several types, stages or countries.</p><div class="countryCols"><div><h3>Infrastructure</h3>'+cap+bars(bucket(p=>p.type),'type')+'</div><div><h3>Highest recorded stage</h3>'+cap+bars(bucket(p=>stageAt(p,active?s.year:2026)),'stage')+'<h3>Project list</h3>'+cap+bars(bucket(p=>p.designation),'scope')+'</div></div><div class="cprojects"><h3>Projects</h3>'+titles.map(c=>{let set=rows.filter(p=>parent(p)===c);return '<button data-countryproject="'+c.i+'"><span>'+esc(c.name)+noteEU(c)+'</span><small>'+set.filter(p=>p.xy.length).length+' of '+set.length+' mapped</small></button>'}).join('')+'</div>';
 $('countryBrief').disabled=!rows.length;$('countryBrief').onclick=()=>reportView(rows,which?[which]:[],active?s.year:2026,false,active);
 if(dlg.querySelector('[data-scale]'))dlg.querySelector('[data-scale]').onclick=e=>{e.stopPropagation();scaleView(rows,active?s.year:2026)};
 dlg.querySelector('#closeCountry').onclick=()=>dlg.close();
 dlg.querySelector('select').onchange=e=>{e.stopPropagation();countryView(e.target.value,active)};
 dlg.querySelectorAll('[data-collection]').forEach(el=>el.onclick=()=>countryView(which,el.dataset.use==='true'));
 function go(k,v){
  dlg.close();stop();
  if(active&&!k&&which===s.country){show('Map');closeSheet();return}
  if(!active)s={...defaults,unit:s.unit,scope:s.scope};
  else if(selected||spot.length||(which!==s.country&&s.country))s.within=records.map(p=>p.id).join(',');
  s.country=which;if(k)s[k]=v;
  selected='';spot=[];show('Map');closeSheet();fitResults()
 }
 dlg.querySelectorAll('[data-missing]').forEach(b=>b.onclick=()=>{dlg.close();openProject(b.dataset.missing,true)});
 bindNation(dlg,rows,active);dlg.querySelector('#openCompare').onclick=()=>comparePlaces([which],active);
 dlg.querySelector('#visitCountry').onclick=()=>go();
 dlg.querySelectorAll('.cbar').forEach(el=>el.onclick=()=>go(el.dataset.f,el.dataset.v));
 dlg.querySelectorAll('[data-countryproject]').forEach(el=>el.onclick=()=>{dlg.close();openProfile(+el.dataset.countryproject,'',active)});
 if(!dlg.open)dlg.showModal();dlg.scrollTop=0
}
function listWorks(rows){
 if(rows.length<50)return rows.map(profileEntry).join('');
 return '<div class="subfind"><input type="search" id="workquery" placeholder="Search investments or places" aria-label="Search project investments"><select id="workbatch" aria-label="Group"><option value="">All groups</option>'+uniq(rows.map(p=>p.group).filter(Boolean)).sort().map(t=>'<option>'+esc(t)+'</option>').join('')+'</select></div><div id="worklist"></div>'
}
function bindWorks(rows){
 if(!$('workquery'))return;
 let num=50;
 const redraw=()=>{const q=$('workquery').value,v=$('workbatch').value;const filtered=rows.filter(p=>(!v||p.group===v)&&matches(p,q));$('worklist').innerHTML='<p class="hint">'+Math.min(num,filtered.length)+' of '+filtered.length+' works</p>'+filtered.slice(0,num).map(profileEntry).join('')+(filtered.length>num?'<button class="quiet" id="loadMore">Show 50 more</button>':'');if($('loadMore'))$('loadMore').onclick=()=>{num+=50;redraw()}};
 $('workquery').oninput=$('workbatch').onchange=()=>{num=50;redraw()};redraw()
}
function financeScope(p,compact=false){
 const a=p.fundScope==='Programme',b=p.buildScope==='Programme';
 const shared=p.supportScope==='Programme';
 const kind=p.support==='Unconfirmed'?'Financing unconfirmed':p.support;
 const copy=p.financeInstrument||'';
 return orderRef(p)+'<div class="fundCard"><strong>'+esc(kind)+'</strong>'+
  (p.supportScope?'<span>'+esc(shared?'Shared programme':'Individual work')+'</span>':'')+
  (p.financeReview==='Indexed source extract'?'<div>Evidence from an indexed extract. Consult the linked original.</div>':'')+(copy?'<div>'+esc(copy)+'</div>':'')+
  (p.support==='Other finance'?'<div>Other financing is documented. This alone does not establish an EU contribution.</div>':'')+
  (shared&&compact?'<div>No separate amount is assigned to this work.</div>':shared?'<div>The instrument covers a wider programme. No separate share is assigned here.</div>':'')+'</div>'+
  (!compact&&p.eventScope==='Programme'?'<p class="hint">The timeline includes programme evidence. Component dates may differ.</p>':'')+
  (!compact&&(a||b)?'<p class="hint">'+(a&&b?'Financier and contractor names':a?'Financier names':'Contractor names')+' refer to the programme.</p>':'')+
  (!compact&&p.group?'<p class="hint">'+esc(p.group)+'</p>':'')
}
function supportAnalysis(rows){
 if(!rows.length)return '';
 const counts={'Works':0,'Programme':0,'Unconfirmed':0};
 for(const p of rows)counts[p.supportScope||'Unconfirmed']++;
 return '<div class="financeSummary"><strong>Financing evidence by work</strong><span>'+fmt(counts.Works)+' work-specific</span><span>'+fmt(counts.Programme)+' programme-wide</span><span>'+fmt(counts.Unconfirmed)+' unconfirmed</span><small>These counts describe the scope of the evidence. Other finance can include domestic or multilateral lending. A Global Gateway designation alone does not establish EU funding for each work.</small></div>'
}
function addGuide(){
 const summary=geo.corridors.filter(c=>!c.euOnly), ext=geo.corridors.filter(c=>c.euOnly), r=all.filter(p=>!p.euOnly),mapped=r.filter(p=>p.xy.length),large=summary.slice().sort((a,b)=>b.secs.length-a.secs.length).slice(0,2);
 return '<h3>Coverage in this edition</h3><p>Of 256 Council flagships, '+summary.filter(c=>c.listed).length+' have infrastructure records. Another '+summary.filter(c=>!c.listed).length+' projects have separate Global Gateway evidence. Together these account for '+fmt(r.length)+' works, '+fmt(mapped.length)+' of which have location references. The '+ext.length+' projects in Other EU support have an EU contribution, loan or guarantee but no verified link to Global Gateway. They are excluded by default.</p><p>The largest programmes are '+large.map(c=>'<button class="link" data-profile="'+c.i+'">'+esc(c.name)+'</button> ('+c.secs.length+' works)').join(' and ')+'. The register covers individual facilities where sources identify them and aggregated packages elsewhere. The Gambia register contains 915 operator installation IDs. Some share a locality or campus. A public Wi-Fi location counts once even if it has several access points. In Analysis, choose “Count projects instead” to compare programmes independently of site counts.</p><p>The financing view highlights one documented role per record. Works evidence takes priority over programme evidence. EU grants and guarantees are identified where the instrument is specified. Other finance indicates a named partner without a verified EU role in the recorded funding. Reported figures can include proposals. An EU contribution can predate the strategy, and does not by itself establish Global Gateway status.</p><p>Location quality distinguishes route, area, site reference and unresolved records. Municipal coordinates and operator place references may be shared. A named site may only have a municipality marker. An ongoing study, shortlisted investment or programme-level loan does not prove that site construction has begun. Lists of candidates are labelled in the record details.</p><p>At closer zoom, dashed administrative boundaries use the simplified Natural Earth 1:10m first-order boundary lines (5.1.0). The lines are for orientation. Operator directories include <a href="https://wifi4wb.eu/en/hotspots" target="_blank" rel="noopener">WiFi4WB</a> and <a href="https://www.sesco.gm/projects/gsep" target="_blank" rel="noopener">SESCO</a>.</p>'
}

start().catch(e=>{console.error(e);$('status').innerHTML='The atlas could not load. <br>Refresh the page to try again.'});
