// Kasinos regler og computerspillere. Bruges både af spillet i browseren og af serveren.
const S5=4,S2=1,D10=35,suit=c=>c/13|0,rank=c=>c%13+1;
const vals=c=>c===S2?[2,15]:c===D10?[10,16]:rank(c)===1?[1,14]:[rank(c)];
const ival=t=>t.v?[t.v]:vals(t.c[0]);
const cname=c=>(['A',2,3,4,5,6,7,8,9,10,'J','Q','K'][c%13])+'♠♥♦♣'[suit(c)]+'\uFE0E';
// T[mask]: bit V er sat, hvis kortene i mask kan give V som én gruppe
function sums(items){
  const n=items.length,N=1<<n,T=new Int32Array(N);let fix=0;
  items.forEach((t,i)=>{if(t.fix)fix|=1<<i});T[0]=1;
  for(let m=1;m<N;m++){const low=m&-m,i=31-Math.clz32(low),r=m^low;
    if((m&fix)&&r||!T[r])continue; // en låst bygning står altid alene
    for(const v of ival(items[i]))T[m]|=T[r]<<v&0x1FFFF}
  return T}
// ok[mask]: mask kan deles i grupper, der hver giver V
function cover(T,V){const ok=new Uint8Array(T.length);ok[0]=1;
  for(let m=1;m<T.length;m++){const low=m&-m,rest=m^low;
    for(let s=rest;;s=(s-1)&rest){const g=s|low;if(T[g]>>V&1&&ok[m^g]){ok[m]=1;break}if(!s)break}}
  return ok}
const full=(items,V)=>{const ok=cover(sums(items),V);return !!ok[ok.length-1]};
const mine=(G,p)=>G.table.find(t=>t.v&&t.own===p);
const holds=(hand,v)=>hand.some(c=>vals(c).includes(v));
// træk: {h,type:'tag'|'ryd'|'byg'|'ud',keys,V}; returnerer '' hvis lovligt, ellers en forklaring
function why(G,p,m){
  const P=G.players[p];if(!P.hand.includes(m.h))return'Du har ikke kortet.';
  const rest=P.hand.filter(c=>c!==m.h),own=mine(G,p),S=G.table.filter(t=>m.keys.includes(t.c[0]));
  if(m.type==='ud')return own?`Du har bygget ${own.v}, så du skal tage et stik eller bygge videre.`:'';
  if(m.type==='ryd')return m.h===S5&&G.table.length?'':'Kun spar 5 rydder bordet.';
  if(!S.length)return'Vælg kort på bordet.';
  if(m.type==='tag'){
    if(!vals(m.h).some(V=>full(S,V)))return'De kort passer ikke sammen med dit kort.';
    if(own&&!S.includes(own)&&!holds(rest,own.v))return`Du skal gemme kortet til din egen bygning på ${own.v}.`;
    return''}
  if(own&&!S.includes(own))return'Du har allerede en bygning på bordet.';
  if(!holds(rest,m.V))return`Du skal have ${m.V} på hånden for at bygge den.`;
  return full([{c:[m.h]},...S],m.V)?'':'Det kan ikke bygges.'}
const buildVals=(G,p,h,keys)=>{const o=new Set;G.players[p].hand.forEach(c=>{if(c!==h)vals(c).forEach(v=>o.add(v))});
  return[...o].sort((a,b)=>a-b).filter(V=>!why(G,p,{h,type:'byg',keys,V}))};
// alle lovlige valg af kort på bordet (som bitmasker) for håndkortet h, både til at tage og bygge
const MAXT=12;
function legalSets(G,p,h){
  const it=G.table.slice(0,MAXT),N=1<<it.length,L=new Uint8Array(N),own=mine(G,p),oi=own?it.indexOf(own):-1,ob=oi<0?0:1<<oi,
    rest=G.players[p].hand.filter(c=>c!==h),keep=!own||holds(rest,own.v),T=sums(it);
  for(const V of vals(h)){const ok=cover(T,V);for(let m=1;m<N;m++)if(ok[m]&&(keep||m&ob))L[m]=1}
  const B=sums([{c:[h]},...it]);
  for(const V of new Set(rest.flatMap(vals))){const ok=cover(B,V);for(let m=1;m<N;m++)if(ok[m*2+1]&&(!own||m&ob))L[m]=1}
  return L}
// deler kortene i så mange grupper som muligt, der hver giver V
function groups(items,V){const T=sums(items),ok=cover(T,V),memo={},bits=m=>items.filter((t,i)=>m>>i&1);
  const go=m=>{if(!m)return[];if(memo[m])return memo[m];const low=m&-m,rest=m^low;let best=null;
    for(let x=rest;;x=(x-1)&rest){const g=x|low;if(T[g]>>V&1&&ok[m^g]){const q=[g,...go(m^g)];if(!best||q.length>best.length)best=q}if(!x)break}
    return memo[m]=best};
  return ok[ok.length-1]?go(ok.length-1).map(bits):[]}
// skriver en gruppe som regnestykke, fx "9 + 4"
function sumText(g,V){
  const go=(i,left)=>{if(i===g.length)return left===0?[]:null;
    for(const v of ival(g[i])){const q=go(i+1,left-v);if(q)return[v,...q]}return null};
  return(go(0,V)||[]).sort((a,b)=>b-a).join(' + ')}
function calc(G,m){ // regnestykkerne bag et træk
  const S=G.table.filter(t=>m.keys.includes(t.c[0])),it=m.type==='byg'?[{c:[m.h]},...S]:S,
    V=m.type==='byg'?m.V:vals(m.h).find(v=>full(S,v));
  return groups(it,V).filter(g=>g.length>1).map(g=>sumText(g,V)+' = '+V).join(' og ')}
const isMore=(G,m)=>groups([{c:[m.h]},...G.table.filter(t=>m.keys.includes(t.c[0]))],m.V).length>1;

const NAMES=['Du','Karla','Viggo','Asta'];
function shuffle(a){for(let i=a.length-1;i>0;i--){const j=Math.random()*(i+1)|0;[a[i],a[j]]=[a[j],a[i]]}return a}
function newGame(opt,names=NAMES){const G={opt,round:0,dealer:opt.n,players:names.slice(0,opt.n+1).map(name=>({name,score:0}))};deal(G);return G}
function deal(G){G.round++;G.deck=shuffle([...Array(52).keys()]);G.table=G.deck.splice(0,4).map(c=>({c:[c]}));
  for(const P of G.players){P.hand=G.deck.splice(0,4);P.pile=[];P.sv=0}
  G.turn=(G.dealer+1)%G.players.length;G.last=-1;G.phase='play';G.res=null;G.log=G.players[G.turn].name+' begynder.'}
function say(G,m){const n=G.players[G.turn].name,S=G.table.filter(t=>m.keys.includes(t.c[0])),
  l=S.map(t=>t.v?'bygningen på '+t.v:cname(t.c[0])),j=l.length>1?l.slice(0,-1).join(', ')+' og '+l.at(-1):l[0];
  return m.type==='ud'?`${n} lægger ${cname(m.h)} ud.`:m.type==='ryd'?`${n} rydder bordet med spar 5. Svupper!`:
  m.type==='tag'?`${n} tager ${j} med ${cname(m.h)}.`+(S.length===G.table.length?' Svupper!':''):
  `${n} lægger ${cname(m.h)} på ${j} og bygger ${isMore(G,m)?'mere ':''}${m.V}.`}
function apply(G,m){
  const p=G.turn,P=G.players[p];G.log=say(G,m);
  const S=m.type==='ryd'?G.table.slice():G.table.filter(t=>m.keys.includes(t.c[0])),more=m.type==='byg'&&isMore(G,m);
  P.hand=P.hand.filter(c=>c!==m.h);
  if(m.type==='ud')G.table.push({c:[m.h]});
  else{G.table=G.table.filter(t=>!S.includes(t));const cs=S.flatMap(t=>t.c);
    if(m.type==='byg')G.table.push({c:[...cs,m.h],v:m.V,own:p,fix:more});
    else{P.pile.push(...cs,m.h);G.last=p;if(!G.table.length)P.sv++}}
  G.turn=(p+1)%G.players.length;
  if(G.players.every(q=>!q.hand.length)){
    if(G.deck.length){for(const q of G.players)q.hand=G.deck.splice(0,4);if(!G.deck.length)G.log+=' Sidsten!'}
    else finish(G)}}
function finish(G){
  if(G.last>=0)G.players[G.last].pile.push(...G.table.flatMap(t=>t.c));G.table=[];
  const ps=G.players,most=f=>{const a=ps.map(f),x=Math.max(...a);return a.filter(v=>v===x).length>1?-1:a.indexOf(x)},
  sp=q=>q.pile.filter(c=>suit(c)===0).length,ms=most(sp),mk=most(q=>q.pile.length),cut=G.opt.cancel?Math.min(...ps.map(q=>q.sv)):0;
  G.res=ps.map((q,i)=>{const r={spar:sp(q),kort:q.pile.length,sv:q.sv,p:[i===ms?G.opt.sp:0,i===mk?G.opt.ko:0,q.pile.includes(D10)?2:0,q.pile.includes(S2)?1:0,q.pile.filter(c=>rank(c)===1).length,q.sv-cut,i===G.last?1:0]};
    r.sum=r.p.reduce((a,b)=>a+b);q.score+=r.sum;return r});
  const over=ps.map(q=>q.score).filter(s=>s>=21),w=over.length?Math.min(...over):0,win=ps.map((q,i)=>i).filter(i=>w&&ps[i].score===w);
  G.phase=win.length===1?'done':'score';G.win=win}

// Computerspillere: 0 = Let (ser på, hvad den får nu), 1 = Øvet (vejer også risiko og næste tur), 2 = Ekspert (prøver trækkene af)
const worth=c=>.1+(suit(c)===0?.25:0)+(c===D10?2:c===S2||rank(c)===1?1:0);
const tw=t=>t.c.reduce((a,c)=>a+worth(c),0);
function bests(table,want){ // bedste stik for hver værdi
  const cut=table.length>8,it=cut?[...table].sort((a,b)=>tw(b)-tw(a)).slice(0,8):table,T=sums(it),W=it.map(tw),g=new Float32Array(17);
  for(const V of want){const ok=cover(T,V);for(let m=1;m<T.length;m++)if(ok[m]){let w=0;for(let i=0;i<it.length;i++)if(m>>i&1)w+=W[i];if(!cut&&m===T.length-1)w+=.8;if(w>g[V])g[V]=w}}
  return g}
const ALL=[1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16];
function think(G,lv=1,prøver=150){
  const p=G.turn,P=G.players[p],tb=G.table.length>10?[...G.table].sort((a,b)=>tw(b)-tw(a)+((b.own===p)-(a.own===p))*9).slice(0,10):G.table;
  const T=sums(tb),out=[],keysOf=m=>tb.filter((t,i)=>m>>i&1).map(t=>t.c[0]);
  for(const h of P.hand){
    if(!why(G,p,{h,type:'ud',keys:[]}))out.push({h,type:'ud',keys:[],s:0});
    if(h===S5&&G.table.length)out.push({h,type:'ryd',keys:G.table.map(t=>t.c[0]),s:G.table.reduce((a,t)=>a+tw(t),worth(h)+.8)});
    for(const V of vals(h)){const ok=cover(T,V),l=[];
      for(let m=1;m<ok.length;m++)if(ok[m]){const keys=keysOf(m);l.push({h,type:'tag',keys,s:tb.reduce((a,t,i)=>a+(m>>i&1?tw(t):0),worth(h)+(keys.length===G.table.length?.8:0)+(G.deck.length?0:.15*(5-P.hand.length)))})}
      l.sort((a,b)=>b.s-a.s);out.push(...l.filter(m=>!why(G,p,m)).slice(0,4))}
    if(P.hand.length>1)for(let m=1;m<T.length;m++){let k=0;for(let x=m;x;x&=x-1)k++;if(k>3)continue;const keys=keysOf(m);
      for(const V of buildVals(G,p,h,keys))out.push({h,type:'byg',keys,V,s:0,b:tb.reduce((a,t,i)=>a+(m>>i&1?tw(t):0),worth(h))})}
  }
  if(lv===0){for(const m of out)m.t=m.s+(m.b||0)*.3+Math.random()*.9;return out.sort((a,b)=>b.t-a.t)[0]}
  out.sort((a,b)=>b.s+(b.b||0)*.5-a.s-(a.b||0)*.5);
  const lay=out.filter(m=>m.type==='ud'),cand=[...out.filter(m=>m.type!=='ud').slice(0,18),...lay];
  const seen=new Set([...P.hand,...G.table.flatMap(t=>t.c),...G.players.flatMap(q=>q.pile)]),un=[...Array(52).keys()].filter(c=>!seen.has(c));
  const k=G.players.reduce((a,q,i)=>a+(i===p?0:q.hand.length),0),pr=un.length?Math.min(1,k/un.length):0;
  for(const m of cand){
    const S=m.type==='ryd'?G.table:G.table.filter(t=>m.keys.includes(t.c[0])),tbl=G.table.filter(t=>!S.includes(t)),rest=P.hand.filter(c=>c!==m.h);
    if(m.type==='ud')tbl.push({c:[m.h]});if(m.type==='byg')tbl.push({c:[...S.flatMap(t=>t.c),m.h],v:m.V,own:p,fix:isMore(G,m)});
    let risk=0,fut=0;const sikre=new Set(G.table.filter(t=>t.v&&t.own!==p).map(t=>t.v)); // den, der har bygget, har også kortet
    if(tbl.length){const g=bests(tbl,ALL),all=tbl.reduce((a,t)=>a+tw(t),.8);
      const e=[...un.map(c=>[c===S5?all:Math.max(0,...vals(c).map(v=>g[v])),pr]),...[...sikre].map(v=>[g[v],1])].filter(x=>x[0]).sort((a,b)=>b[0]-a[0]);let q=1;
      for(const [x,w] of e){risk+=q*w*x;q*=1-w}
      for(const c of rest)fut=Math.max(fut,...vals(c).map(v=>g[v]?g[v]+worth(c):0));fut*=.25+.45*q}
    m.t=m.s-risk*.85+fut*.8+Math.random()*.02}
  cand.sort((a,b)=>b.t-a.t);return lv===2&&cand.length>1?expert(G,cand.slice(0,12),un,prøver):cand[0]}

// Eksperten: uddeler de ukendte kort tilfældigt (men så det passer med bygningerne), spiller hænderne færdige
// efter hvert muligt træk og vælger det, der i snit giver størst forspring. Modstandernes point tæller altså imod.
function expert(G,cand,un,prøver){
  const me=G.turn,N=G.players.length,o=G.opt,sidst=!G.deck.length,leder=(G.dealer+1)%N,sum=cand.map(()=>0);
  const pt=c=>c===D10?2:c===S2||rank(c)===1?1:0;
  const start=G.players.map(q=>({sp:q.pile.filter(c=>suit(c)===0).length,ko:q.pile.length,pt:q.pile.reduce((a,c)=>a+pt(c),0),sv:q.sv}));
  const tag=(X,p,cs)=>{const q=X.q[p];for(const c of cs){q.ko++;if(suit(c)===0)q.sp++;q.pt+=pt(c)}};
  const flyt=(X,p,h,S,V,fix)=>{ // S = det, der tages eller bygges på; V = ny bygning
    X.h[p]=X.h[p].filter(c=>c!==h);X.turn=(p+1)%N;
    if(!S.length){X.t.push({c:[h]});return}
    X.t=X.t.filter(t=>!S.includes(t));const cs=S.flatMap(t=>t.c);
    if(V)X.t.push({c:[...cs,h],v:V,own:p,fix});else{tag(X,p,cs);tag(X,p,[h]);X.last=p;if(!X.t.length)X.q[p].sv++}};
  const grådig=X=>{const p=X.turn,H=X.h[p],egen=X.t.find(t=>t.v&&t.own===p);
    const it=X.t.length>7?[...X.t].sort((a,b)=>(b===egen)*9-(a===egen)*9+tw(b)-tw(a)).slice(0,7):X.t,T=sums(it),W=it.map(tw),oi=egen?it.indexOf(egen):-1;
    let best=-1,bh,bS;
    for(const h of H){
      if(h===S5&&X.t.length){const w=X.t.reduce((a,t)=>a+tw(t),.9);if(w>best){best=w;bh=h;bS=X.t}}
      const gem=oi<0||H.some(c=>c!==h&&vals(c).includes(egen.v));
      for(const V of vals(h)){const ok=cover(T,V);for(let m=1;m<ok.length;m++)if(ok[m]&&(gem||m>>oi&1)){
        let w=worth(h);for(let i=0;i<it.length;i++)if(m>>i&1)w+=W[i];if(m===ok.length-1&&it.length===X.t.length)w+=.9;
        if(w>best){best=w;bh=h;bS=it.filter((t,i)=>m>>i&1)}}}}
    if(best<0){bh=H.reduce((a,c)=>worth(c)<worth(a)?c:a);bS=[]}
    flyt(X,p,bh,bS)};
  const kamp=(a,i,tilbage,point)=>{const x=Math.max(...a.filter((_,k)=>k!==i));return tilbage?point/(1+Math.exp(-1.7*(a[i]-x)/Math.sqrt(tilbage))):a[i]>x?point:0};
  const værdi=X=>{
    if(sidst&&X.last>=0){tag(X,X.last,X.t.flatMap(t=>t.c));X.q[X.last].pt++}
    const sp=X.q.map(q=>q.sp),ko=X.q.map(q=>q.ko),ts=sidst?0:13-sp.reduce((a,b)=>a+b),tk=sidst?0:52-ko.reduce((a,b)=>a+b),cut=o.cancel?Math.min(...X.q.map(q=>q.sv)):0;
    const u=X.q.map((q,i)=>q.pt+q.sv-cut+kamp(sp,i,ts,o.sp)+kamp(ko,i,tk,o.ko));
    if(!sidst)u[leder]+=.15*X.t.reduce((a,t)=>a+tw(t),0);
    const andre=u.filter((_,i)=>i!==me);return u[me]-(Math.max(...andre)+andre.reduce((a,b)=>a+b)/andre.length)/2};
  const mere=cand.map(m=>m.type==='byg'&&isMore(G,m));
  for(let n=0;n<prøver;n++){
    const pulje=shuffle([...un]),hænder=G.players.map((q,i)=>{if(i===me)return q.hand;
      const b=mine(G,i),h=[];if(b){const k=pulje.findIndex(c=>vals(c).includes(b.v));if(k>=0)h.push(...pulje.splice(k,1))}return h});
    G.players.forEach((q,i)=>{if(i!==me)hænder[i].push(...pulje.splice(0,q.hand.length-hænder[i].length))});
    cand.forEach((m,k)=>{
      const X={t:G.table.slice(),h:hænder.map(h=>h.slice()),q:start.map(q=>({...q})),last:G.last,turn:me};
      flyt(X,me,m.h,m.type==='ryd'?X.t.slice():X.t.filter(t=>m.keys.includes(t.c[0])),m.type==='byg'?m.V:0,mere[k]);
      while(X.h[X.turn].length)grådig(X);
      sum[k]+=værdi(X)})}
  return cand[sum.indexOf(Math.max(...sum))]}

if(typeof module!=='undefined')module.exports={vals,why,calc,isMore,newGame,deal,say,apply,think,legalSets,buildVals};
