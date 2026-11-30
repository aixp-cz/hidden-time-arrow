(() => {
'use strict';
const $ = s => document.querySelector(s);
const ns = 'http://www.w3.org/2000/svg';
const state = {bias:40, noise:0, length:6, pattern:'001011', showHidden:false, running:false, frame:0, path:null, step:0, seed:17, reduced:matchMedia('(prefers-reduced-motion: reduce)')};
const fmtPct = v => Math.round(v*100)+' %';
const fmtProb = v => v.toLocaleString('cs-CZ',{style:'percent',minimumFractionDigits:2,maximumFractionDigits:2});
const fmtRate = v => Number.isFinite(v) ? v.toLocaleString('cs-CZ',{maximumFractionDigits:3}) : '∞';
function makeModel() {
 const bias=state.bias/100;
 return TimeArrow.createRing({labels:[...document.querySelector('input[name="necklace"]:checked').value].map(Number),p:(.9+bias)/2,q:(.9-bias)/2,stay:.1,noise:state.noise/100});
}
function ensurePath(m) { state.seed+=1; state.path=TimeArrow.simulate(m,{length:96,seed:state.seed}); state.step=0; }
function updateOrbit() {
 const s=state.path?.hiddenStates[state.step] ?? 0;
 document.querySelectorAll('.orbit-node').forEach((g,i)=>{
  g.classList.toggle('is-lit',state.pattern[i]==='1'); g.classList.toggle('is-current',i===s);
  g.querySelector('.node-index').setAttribute('visibility',state.showHidden?'visible':'hidden');
 });
 const angle=-Math.PI/2+Math.PI*2*s/state.pattern.length;
 $('#walker').setAttribute('cx',String(260+116*Math.cos(angle)));
 $('#walker').setAttribute('cy',String(180+116*Math.sin(angle)));
 $('#hidden-state-label').textContent=state.showHidden?'skrytý stav: '+s:'';
 $('#direction-arrow').setAttribute('d',state.bias>=0?'M337 94 A116 116 0 0 1 374 149':'M374 149 A116 116 0 0 1 337 94');
 const word=state.path?.word ?? '', bits=word.slice(Math.max(0,state.step-13),state.step+1), strip=$('#signal-strip');
 strip.replaceChildren();
 for(const bit of bits){const el=document.createElement('span');el.className='signal-bit'+(bit==='1'?' one':'');el.textContent=bit;el.setAttribute('aria-hidden','true');strip.append(el);}
 strip.setAttribute('aria-label','Posledních '+bits.length+' pozorovaných signálů: '+bits.split('').join(' '));
}
function buildOrbit(){
 const group=$('#orbit-nodes'); group.replaceChildren();
 for(let i=0;i<state.pattern.length;i++){
  const a=-Math.PI/2+Math.PI*2*i/state.pattern.length,x=260+116*Math.cos(a),y=180+116*Math.sin(a),g=document.createElementNS(ns,'g');
  g.setAttribute('class','orbit-node');
  const c=document.createElementNS(ns,'circle');c.setAttribute('cx',x);c.setAttribute('cy',y);c.setAttribute('r','19');
  const bit=document.createElementNS(ns,'text');bit.setAttribute('x',x);bit.setAttribute('y',y+1);bit.textContent=state.pattern[i];
  const ix=document.createElementNS(ns,'text');ix.setAttribute('x',x);ix.setAttribute('y',y+32);ix.setAttribute('class','node-index');ix.setAttribute('visibility',state.showHidden?'visible':'hidden');ix.textContent=String(i);
  g.append(c,bit,ix);group.append(g);
 }
 updateOrbit();
}
function renderChart(m){
 const profile=TimeArrow.blockProfile(m,10),hidden=TimeArrow.hiddenEntropyRate(m),values=profile.slice(1).map(d=>d.perTransition),max=Math.max(.04,...[...values,hidden].filter(Number.isFinite)),ymax=Math.ceil(max*10)/10||.1;
 const w=540,h=210,l=43,r=13,t=12,b=35,pw=w-l-r,ph=h-t-b;
 const x=L=>l+(L-2)/8*pw,y=v=>t+ph-(Number.isFinite(v)?v/ymax:1)*ph;
 let grid='',ticks='';
 for(let i=0;i<=4;i++){const v=i*ymax/4,yy=y(v);grid+='<line class="grid-line" x1="'+l+'" y1="'+yy+'" x2="'+(w-r)+'" y2="'+yy+'"></line><text x="'+(l-7)+'" y="'+(yy+3)+'" text-anchor="end">'+v.toLocaleString('cs-CZ',{maximumFractionDigits:2})+'</text>';}
 for(let L=2;L<=10;L++){ticks+='<text x="'+x(L)+'" y="'+(h-17)+'" text-anchor="middle">'+L+'</text>';}
 let path='',dots='';
 values.forEach((v,i)=>{path+=(i?' L ':'M ')+x(i+2)+' '+y(v);dots+='<circle class="observed-dot" cx="'+x(i+2)+'" cy="'+y(v)+'" r="'+(i+2===state.length?5:3)+'"><title>L='+ (i+2)+': '+fmtRate(v)+' naty/krok</title></circle>';});
 const hiddenMarkup=Number.isFinite(hidden)?'<path class="hidden-line" d="M '+l+' '+y(hidden)+' H '+(w-r)+'"></path><circle class="hidden-dot" cx="'+(w-r-2)+'" cy="'+y(hidden)+'" r="3"><title>Skrytý proces: '+fmtRate(hidden)+' naty/krok</title></circle>':'';
 $('#chart').innerHTML='<svg viewBox="0 0 '+w+' '+h+'" role="img" aria-labelledby="plot-title plot-desc"><title id="plot-title">Směrová informace pro délky oken 2 až 10</title><desc id="plot-desc">Zelená čára ukazuje informaci ze světla na krok. Přerušovaná zlatá čára ukazuje mez pro znalost skrytého stavu.</desc>'+grid+hiddenMarkup+'<path class="observed-line" d="'+path+'"></path>'+dots+ticks+'<text x="'+(l+pw/2)+'" y="'+(h-2)+'" text-anchor="middle">délka okna L</text></svg>';
 const rate=state.length>1?fmtRate(profile[state.length-1].perTransition):'nedefinována';
 $('#raw-divergence').textContent=fmtRate(profile[state.length-1].raw)+' natů';
 $('#chart').setAttribute('aria-label','Při délce okna L='+state.length+' je pozorovaná informace '+rate+' naty na krok. Skrytý proces: '+fmtRate(hidden)+' naty na krok.');
 return profile;
}
function renderWords(m){
 const dist=TimeArrow.wordDistribution(m,state.length),byWord=new Map(dist.map(d=>[d.word,d.probability]));
 const pairs=dist.filter(d=>d.word<=[...d.word].reverse().join('')).map(d=>{const rev=[...d.word].reverse().join(''),rp=byWord.get(rev)||0;return d.probability>=rp?d:{word:rev,probability:rp};}).sort((a,b)=>b.probability-a.probability).slice(0,8),body=$('#word-rows');body.replaceChildren();
 const sumAbs=dist.reduce((sum,d)=>sum+Math.abs(d.probability-(byWord.get([...d.word].reverse().join(''))||0)),0);
 $('#accuracy-value').textContent=(50+25*sumAbs).toLocaleString('cs-CZ',{minimumFractionDigits:1,maximumFractionDigits:1})+' %';
 for(const d of pairs){const rev=[...d.word].reverse().join(''),rp=byWord.get(rev)||0,ratio=rp===0?(d.probability===0?'—':'∞'):(d.probability/rp).toLocaleString('cs-CZ',{maximumFractionDigits:2})+'×',tr=document.createElement('tr');
  if(d.word!==rev&&Math.abs(d.probability-rp)>1e-12)tr.className='is-pair';
  for(const v of [d.word,fmtProb(d.probability),fmtProb(rp),ratio]){const td=document.createElement('td');td.textContent=v;tr.append(td);}
  body.append(tr);
 }
 $('#table-length').textContent=String(state.length);
}
function renderInsight(m,profile){
 const L=state.length,current=L>1?profile[L-1].perTransition:null,hidden=TimeArrow.hiddenEntropyRate(m);let note;
 if(m.noise===.5)note='Při 50% chybě je každý pozorovaný bit náhodný. Světlo už nenese informaci o skrytém pohybu.';
 else if(Math.abs(m.p-m.q)<1e-12)note='Vpřed i vzad jsou stejně pravděpodobné. Skrytý proces nemá preferovaný směr a signál je časově symetrický.';
 else if(state.pattern==='000111'||state.pattern==='010101')note='Tento vzor je po otočení kruhu zrcadlově stejný. Pozorované světlo směr neodhalí při žádné délce záznamu.';
 else if(L<4)note='Pro každý stacionární binární proces platí D₂ = D₃ = 0. Při L = '+L+' je ideální úspěšnost právě 50 %, přestože skrytý pohyb nese '+fmtRate(hidden)+' naty na krok.';
 else if((state.pattern==='0001100111'&&L<6)||(state.pattern==='000110011011'&&L<7))note='Čtyři symboly jsou jen obecná dolní hranice; tento vzor směr prozradí až při delším záznamu.';
 else if(current<1e-10)note='V tomto nastavení zůstává obrat záznamu stejně pravděpodobný. Směr je slabý nebo ho vybraný signál neodhalí.';
 else note='Pro L = '+L+' vychází D_L/(L − 1) = '+fmtRate(current)+' naty na krok. Skrytý pohyb nese '+fmtRate(hidden)+'; pozorování zachytí jen část informace.';
 $('#short-window-note').textContent=note;
}
function updateMotionControls(){
 const btn=$('#motion-toggle'),reduced=state.reduced.matches;btn.disabled=reduced;btn.setAttribute('aria-pressed',String(state.running));btn.textContent=state.running?'Ⅱ Pozastavit pohyb':'▶ Spustit pohyb';$('#motion-note').textContent=reduced?'omezeno dle nastavení pohybu':'';
}
function render(){
 state.pattern=document.querySelector('input[name="necklace"]:checked').value;
 const m=makeModel();
 $('#bias-value').textContent='p − q = '+(state.bias/100).toLocaleString('cs-CZ',{minimumFractionDigits:2,maximumFractionDigits:2,signDisplay:'always'});
 $('#noise-value').textContent=fmtPct(state.noise/100);
 $('#length-value').textContent=state.length+' '+(state.length===1?'znak':state.length<5?'znaky':'znaků');
 $('#p-value').textContent=fmtPct(m.p);$('#q-value').textContent=fmtPct(m.q);
 const profile=renderChart(m);renderWords(m);renderInsight(m,profile);if(!state.path)ensurePath(m);buildOrbit();updateMotionControls();
}
function tick(){if(!state.running)return;state.step++;if(state.step>=state.path.hiddenStates.length)ensurePath(makeModel());updateOrbit();state.frame=setTimeout(tick,850);}
$('#bias').addEventListener('input',e=>{state.bias=Number(e.target.value);state.path=null;render();});
$('#noise').addEventListener('input',e=>{state.noise=Number(e.target.value);state.path=null;render();});
$('#length').addEventListener('input',e=>{state.length=Number(e.target.value);render();});
document.querySelectorAll('input[name="necklace"]').forEach(e=>e.addEventListener('change',()=>{state.path=null;render();}));
$('#hidden-toggle').addEventListener('click',e=>{state.showHidden=!state.showHidden;e.currentTarget.setAttribute('aria-pressed',String(state.showHidden));e.currentTarget.textContent=state.showHidden?'Skrýt číslování':'Zobrazit číslování';updateOrbit();});
$('#motion-toggle').addEventListener('click',()=>{if(state.reduced.matches)return;state.running=!state.running;if(state.running)tick();else clearTimeout(state.frame);updateMotionControls();});
state.reduced.addEventListener?.('change',()=>{if(state.reduced.matches){state.running=false;clearTimeout(state.frame);}updateMotionControls();});
render();
})();