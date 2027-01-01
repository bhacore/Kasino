// Kører reglerne igennem med enkelttilfælde og hele partier
const src=require('fs').readFileSync(__dirname+'/../docs/engine.js','utf8');
new Function('A',src+`
const mk=(hand,table,o={})=>({opt:{n:1,lv:1,sp:2,ko:1,cancel:true,diff:false,...o},deck:[],turn:0,last:-1,table,players:[{name:'Du',hand,pile:[],sv:0,score:0},{name:'K',hand:[50],pile:[],sv:0,score:0}]});
const H=n=>13+n-1,K=n=>39+n-1,L=c=>({c:[c]});
let G=mk([H(9),H(2),K(7)],[L(K(3)),L(K(6)),L(K(9)),L(H(7))]);
A.equal(why(G,0,{h:H(9),type:'tag',keys:[K(3),K(6),K(9)]}),'');
A.ok(why(G,0,{h:H(9),type:'tag',keys:[K(3),K(9)]}));
A.deepEqual(buildVals(G,0,H(2),[H(7)]),[9]);
A.deepEqual(buildVals(G,0,K(7),[H(7)]),[]);
G=mk([H(4),K(4),H(8)],[L(17-1+13)]);G.table=[L(26+3)];
A.deepEqual(buildVals(G,0,H(4),[29]),[4,8]);
A.equal(isMore(G,{h:H(4),keys:[29],V:4}),true);A.equal(isMore(G,{h:H(4),keys:[29],V:8}),false);
apply(G,{h:H(4),type:'byg',keys:[29],V:8});G.turn=0;
A.ok(why(G,0,{h:K(4),type:'ud',keys:[]}));A.equal(why(G,0,{h:H(8),type:'tag',keys:[29]}),'');
G=mk([D10,S2],[L(H(12)),L(K(3)),L(H(1))]);A.equal(why(G,0,{h:D10,type:'tag',keys:[H(12),K(3),H(1)]}),'');
let w=[0,0],mx=0,cnt={};
for(let g=0;g<160;g++){const G=newGame({n:1+g%3,lv:1,sp:2,ko:1,cancel:g%2==0,diff:g%8==7});let r=0;
 while(G.phase!=='done'&&r++<40){while(G.phase==='play'){const t=Date.now(),e=g%3==0&&G.turn===1,m=think(G,e);mx=Math.max(mx,Date.now()-t);A.ok(m);A.equal(why(G,G.turn,m),'');cnt[m.type]=(cnt[m.type]||0)+1;apply(G,m);
   if(G.phase==='play'){const n=G.deck.length+G.table.flatMap(t=>t.c).length+G.players.reduce((a,q)=>a+q.hand.length+q.pile.length,0);A.equal(n,52);
   G.players.forEach((q,i)=>{const o=G.table.filter(t=>t.own===i);A.ok(o.length<2);if(o[0])A.ok(holds(q.hand,o[0].v))})}}
  A.equal(G.players.reduce((a,q)=>a+q.pile.length,0),52);if(G.phase==='score'){G.dealer=(G.dealer+1)%G.players.length;deal(G)}}
 A.equal(G.phase,'done');if(g%3==0)w[G.win[0]]++}
A.ok(why(mk([25,31,40,51],[L(44),L(50),L(2),L(9)]),0,{h:51,type:'tag',keys:[44,2,9]}));
let chk=0;for(let g=0;g<60;g++){const G=newGame({n:1+g%3,lv:1,sp:2,ko:1,cancel:true,diff:g%5==4});
 while(G.phase==='play'){const p=G.turn;if(G.table.length<8)for(const h of G.players[p].hand){const L=legalSets(G,p,h);for(let m=1;m<L.length;m++){const keys=G.table.filter((t,i)=>m>>i&1).map(t=>t.c[0]);
  A.equal(!!L[m],!why(G,p,{h,type:'tag',keys})||buildVals(G,p,h,keys).length>0);chk++}}apply(G,think(G,true))}}
console.log('markering = regler,',chk,'valg');console.log('ok; øvet mod let',w,'maks ms',mx,cnt)`)(require('assert'));
