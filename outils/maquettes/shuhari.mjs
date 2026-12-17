// Maquettes de la proposition Shu, Ha, Ri (docs/spec-shuhari.md). Usage : node shuhari.mjs <dossier-sortie>
// Rendu PNG : rsvg-convert, ou cairosvg (python3 -m cairosvg). Les kanji demandent une police
// japonaise (IPAGothic ici) : ils sont dans un <tspan> à part pour que le moteur de rendu la trouve.
import { writeFileSync } from 'node:fs';
const out = process.argv[2];
const C = { fond:'#1f1424', surface:'#2e1f35', alt:'#3a2742', bord:'#47304f', texte:'#fff4ec', doux:'#d6bfca', accent:'#ffa577', sur:'#1f1424', lueur:'#ffd9b8' };
const F = 'font-family="Carlito, DejaVu Sans, sans-serif"';
const FK = 'font-family="IPAGothic, Noto Sans CJK JP, sans-serif"';
const W = 360, H = 760;
const t = (x,y,s,txt,{c=C.texte,w=400,a='start',ls=0,o=1}={}) => `<text x="${x}" y="${y}" ${F} font-size="${s}" font-weight="${w}" fill="${c}" text-anchor="${a}" letter-spacing="${ls}" opacity="${o}">${txt}</text>`;
const kanji = (x,y,s,k,{c=C.lueur,a='start',o=1}={}) => `<text x="${x}" y="${y}" font-size="${s}" fill="${c}" text-anchor="${a}" opacity="${o}"><tspan ${FK}>${k}</tspan></text>`;
const TEMPS = { shu:{k:'守',nom:'Shu',verbe:'Suivre'}, ha:{k:'破',nom:'Ha',verbe:'Adapter'}, ri:{k:'離',nom:'Ri',verbe:'Créer'} };
let g = 11; const r = () => (g = (g*16807)%2147483647)/2147483647;
const etoiles = Array.from({length:70},()=>({x:r()*W,y:80+r()*(H-80),o:0.2+r()*0.5}));

const burger = `<circle cx="314" cy="44" r="22" fill="none" stroke="${C.bord}"/><path d="M304 37h20M304 44h20M304 51h20" stroke="${C.doux}" stroke-width="2.2" stroke-linecap="round"/>`;
function feuille(h, contenu){ return `<rect x="0" y="0" width="${W}" height="${H}" fill="#000" opacity="0.45"/><g transform="translate(0,${H-h})"><rect width="${W}" height="${h+30}" rx="28" fill="${C.surface}"/><rect x="162" y="10" width="36" height="4" rx="2" fill="${C.bord}"/>${contenu}</g>`; }
const bouton=(x,y,w,txt,prim=true,sel=false)=>prim?`<rect x="${x}" y="${y}" width="${w}" height="52" rx="26" fill="${C.accent}"/>${t(x+w/2,y+33,17,txt,{a:'middle',c:C.sur,w:600})}`:`<rect x="${x+1}" y="${y+1}" width="${w-2}" height="50" rx="25" fill="${sel?C.alt:'none'}" stroke="${sel?C.accent:C.bord}" stroke-width="2"/>${t(x+w/2,y+33,17,txt,{a:'middle',w:600})}`;
const ecran=(contenu)=>`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><clipPath id="k"><rect width="${W}" height="${H}" rx="26"/></clipPath><g clip-path="url(#k)"><rect width="${W}" height="${H}" fill="${C.fond}"/>${contenu}</g></svg>`;
const retour=(titre)=>`<path d="M34 40 l-8 8 l8 8" stroke="${C.doux}" stroke-width="2.4" fill="none"/>${t(56,54,18,titre,{w:600})}`;
const surtitre=(y,txt,x=24)=>t(x,y,12,txt,{c:C.doux,w:600,ls:1.4});
const visage=(x,y,rr=20)=>`<g transform="translate(${x},${y}) scale(${rr/20})"><circle r="20" fill="${C.alt}" stroke="${C.texte}" stroke-width="2"/><circle cx="-6" cy="-3" r="2.6" fill="${C.texte}"/><circle cx="6" cy="-3" r="2.6" fill="${C.texte}"/><path d="M-6 6 Q0 11 6 6" stroke="${C.texte}" stroke-width="2" fill="none"/></g>`;
const soleil=(x,y,rr,allume)=>{let s='';for(let i=0;i<12;i++){const a=i*Math.PI/6;s+=`<line x1="${(x+Math.cos(a)*(rr+4)).toFixed(1)}" y1="${(y+Math.sin(a)*(rr+4)).toFixed(1)}" x2="${(x+Math.cos(a)*(rr+10)).toFixed(1)}" y2="${(y+Math.sin(a)*(rr+10)).toFixed(1)}" stroke="${allume?C.lueur:C.bord}" stroke-width="2.2" stroke-linecap="round"/>`;}
  return s+`<circle cx="${x}" cy="${y}" r="${rr}" fill="${allume?C.accent:C.surface}" stroke="${C.lueur}" stroke-width="2" opacity="${allume?1:0.9}"/>`;};

// 1. La carte en trois temps (plan d'exemple Python : 4 compétences → Shu 2, Ha 1, Ri 1).
function carte(ici='shu',cours=3,dy=0){
  const zones=[['shu',82,352],['ha',352,492],['ri',492,656]].map(([z,a,b])=>[z,a,b,z===ici]);
  let s = zones.map(([z,y0,y1,actuelle],i)=>`<rect x="0" y="${y0}" width="${W}" height="${y1-y0}" fill="${i===0?C.accent:i===1?C.lueur:C.doux}" opacity="${actuelle?0.07:0.035}"/>${i>0?`<line x1="0" y1="${y0}" x2="${W}" y2="${y0}" stroke="${C.bord}" stroke-width="1.5" stroke-dasharray="3 7"/>`:''}${kanji(16,y0+34,24,TEMPS[z].k,{o:actuelle?0.95:0.5})}${t(46,y0+24,12,`${TEMPS[z].nom.toUpperCase()}`,{c:C.doux,w:600,ls:1.4,o:actuelle?1:0.6})}${t(46,y0+39,12,TEMPS[z].verbe,{c:C.doux,o:actuelle?1:0.6})}`).join('');
  s += etoiles.filter(e=>e.y<656).map(e=>`<circle cx="${e.x.toFixed(1)}" cy="${e.y.toFixed(1)}" r="1.5" fill="${C.doux}" opacity="${e.o.toFixed(2)}"/>`).join('');
  const pts=[{x:200,y:112,k:'p'},{x:250,y:160,k:'p'},{x:190,y:212,k:'s'},{x:250,y:270,k:'p'},{x:180,y:318,k:'s'},
    {x:250,y:390,k:'p'},{x:190,y:448,k:'s'},{x:250,y:528,k:'p'},{x:200,y:604,k:'o'}].map((p,i)=>({...p,e:i<cours?(p.k==='s'?'allume':'fait'):i===cours?'cours':'venir'}));
  for (let i=0;i<pts.length-1;i++){const a=pts[i],b=pts[i+1];const fait=a.e==='fait'||a.e==='allume';
    s+=`<line x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" stroke="${fait?C.accent:C.bord}" stroke-width="3" ${fait?'':'stroke-dasharray="4 6"'}/>`;}
  pts.forEach(p=>{
    if(p.k==='s') s+=soleil(p.x,p.y,22,p.e==='allume');
    else if(p.k==='o') s+=soleil(p.x,p.y,28,false);
    else if(p.e==='fait') s+=`<circle cx="${p.x}" cy="${p.y}" r="10" fill="${C.accent}"/>`;
    else if(p.e==='cours') s+=`<circle cx="${p.x}" cy="${p.y}" r="38" fill="${C.lueur}" opacity="0.10"/><circle cx="${p.x}" cy="${p.y}" r="26" fill="${C.lueur}" opacity="0.22"/><circle cx="${p.x}" cy="${p.y}" r="12" fill="${C.accent}" opacity="0.5" stroke="${C.lueur}" stroke-width="3"/>`;
    else s+=`<circle cx="${p.x}" cy="${p.y}" r="10" fill="${C.surface}" stroke="${C.bord}" stroke-width="3"/>`;
  });
  return dy?`<g transform="translate(0,${-dy})">${s}</g>`:s;
}
const entete=(txt='Shu · Séance 3 sur 43',f=3/43)=>`${t(24,40,15,txt,{c:C.doux})}<rect x="24" y="52" width="170" height="6" rx="3" fill="${C.bord}"/><rect x="24" y="52" width="${Math.max(10,170*f)}" height="6" rx="3" fill="${C.accent}"/>${burger}`;
const bandeau=`<g transform="translate(0,664)"><rect width="${W}" height="96" fill="${C.surface}"/><line x1="0" y1="0" x2="${W}" y2="0" stroke="${C.bord}"/>${visage(42,40,20)}${t(76,34,15,'Mira et toi avancez ensemble.')}${t(76,56,14,'Touche ta planète',{c:C.lueur,w:600})}</g>`;
const e1 = ecran(carte()+`<rect width="${W}" height="80" fill="${C.fond}"/>`+entete()+bandeau);

// 2. Passage d'un temps à l'autre, dans le bilan de compétence.
const e2 = ecran(`${retour('Bilan')}
  ${surtitre(98,'COMPÉTENCE ACQUISE')}${t(24,124,17,'Utiliser des variables et du texte',{w:600})}
  <circle cx="180" cy="238" r="78" fill="${C.lueur}" opacity="0.08"/><circle cx="180" cy="238" r="58" fill="${C.alt}" stroke="${C.lueur}" stroke-width="2"/>${kanji(180,266,76,'破',{a:'middle'})}
  ${t(180,354,26,'Tu entres dans Ha',{a:'middle',w:600})}
  ${t(180,384,15,'Tu as suivi les bases comme prévu.',{a:'middle',c:C.doux})}${t(180,404,15,'Maintenant, tu peux les adapter à toi.',{a:'middle',c:C.doux})}
  ${surtitre(452,'CE QUI CHANGE')}
  ${['« À ma façon » dans ta séance du jour','Mira te guide moins, te demande plus','Les lectures Ha pour approfondir'].map((x,i)=>`<circle cx="30" cy="${476+i*26}" r="4" fill="${C.accent}"/>${t(42,481+i*26,15,x)}`).join('')}
  <g transform="translate(16,566)"><rect width="328" height="64" rx="16" fill="${C.surface}" stroke="${C.bord}"/>${visage(40,32,18)}${t(70,28,14.5,'Mira a changé :')}${t(70,48,14.5,'+ capuche semée d’étoiles.',{c:C.doux})}</g>
  ${bouton(24,676,312,'Continuer')}`);

// 3. Feuille du jour en Ha : « À ma façon » ouvert.
const radio=(x,y,sel)=>`<circle cx="${x}" cy="${y}" r="10" fill="none" stroke="${sel?C.accent:C.doux}" stroke-width="2"/>${sel?`<circle cx="${x}" cy="${y}" r="5" fill="${C.accent}"/>`:''}`;
const e3 = ecran(carte('ha',5,220)+`<rect width="${W}" height="80" fill="${C.fond}"/>`+entete('Ha · Séance 21 sur 43',21/43)+feuille(500,
  `${surtitre(50,'HA · SÉANCE DU JOUR · 30 MIN')}${t(24,82,22,'Écrire une boucle qui compte',{w:600})}${t(24,108,22,'les voyelles d’un texte',{w:600})}
   ${bouton(24,130,312,'C’est fait')}${bouton(24,192,152,'À ma façon',false,true)}${bouton(184,192,152,'Pas aujourd’hui',false)}
   <g transform="translate(16,258)"><rect width="328" height="176" rx="18" fill="${C.alt}"/>
     ${t(16,28,15,'Comment l’as-tu faite ?',{w:600})}
     ${radio(26,54,true)}${t(46,59,15,'Plus courte, 15 min')}
     ${radio(26,86,false)}${t(46,91,15,'Autrement')}
     <rect x="16" y="108" width="296" height="40" rx="12" fill="${C.surface}" stroke="${C.bord}"/>${t(30,133,14,'Ce que j’ai changé (facultatif)',{c:C.doux})}
     ${t(16,166,12.5,'Compte comme une séance faite.',{c:C.lueur})}</g>
   ${t(24,470,15,'+ Ce que je retiens',{c:C.accent,w:600})}${t(336,470,15,'Je bloque',{c:C.accent,w:600,a:'end'})}`));

// 4. Feuille du jour en Ri : la séance du plan devient une idée.
const e4 = ecran(carte('ri',7,330)+`<rect width="${W}" height="80" fill="${C.fond}"/>`+entete('Ri · Séance 37 sur 43',37/43)+feuille(430,
  `${surtitre(50,'RI · TA SÉANCE · 30 MIN')}${t(24,82,22,'Aujourd’hui, tu choisis',{w:600})}${t(24,108,22,'ce que tu travailles.',{w:600})}
   <g transform="translate(16,128)"><rect width="328" height="60" rx="16" fill="${C.alt}"/>${t(16,25,12,'IDÉE DU PLAN',{c:C.doux,w:600,ls:1.4})}${t(16,46,15,'Écrire un petit jeu de devinettes')}</g>
   <rect x="16" y="200" width="328" height="64" rx="14" fill="${C.fond}" stroke="${C.bord}"/>${t(30,228,15,'Ce que je fais aujourd’hui…',{c:C.doux})}${t(30,250,12.5,'Une ligne, pour toi et pour ton bilan',{c:C.doux,o:0.7})}
   ${bouton(24,280,312,'C’est fait')}${bouton(24,342,312,'Pas aujourd’hui',false)}
   ${t(336,418,15,'Je bloque',{c:C.accent,w:600,a:'end'})}`));

// 5. Mon parcours : les trois temps et les compétences rangées dedans.
function bande(y){
  const seg=(x,w,z,etat)=>`<rect x="${x}" y="${y}" width="${w}" height="10" rx="5" fill="${etat==='fait'?C.accent:C.bord}"/>${etat==='cours'?`<rect x="${x}" y="${y}" width="${w*0.4}" height="10" rx="5" fill="${C.accent}"/>`:''}${kanji(x,y+40,20,TEMPS[z].k,{o:etat==='venir'?0.5:1})}${t(x+26,y+33,13,TEMPS[z].nom,{w:600,o:etat==='venir'?0.6:1})}${t(x+26,y+49,12,etat==='fait'?'Fait':etat==='cours'?'Tu es ici':'À venir',{c:etat==='cours'?C.lueur:C.doux,o:etat==='venir'?0.6:1})}`;
  return seg(24,100,'shu','fait')+seg(130,100,'ha','cours')+seg(236,100,'ri','venir');
}
const ligneComp=(y,txt,etat)=>`${etat==='fait'?`<circle cx="34" cy="${y-5}" r="7" fill="${C.accent}"/>`:etat==='cours'?`<circle cx="34" cy="${y-5}" r="7" fill="none" stroke="${C.accent}" stroke-width="2.4"/>`:`<circle cx="34" cy="${y-5}" r="7" fill="none" stroke="${C.bord}" stroke-width="2"/>`}${t(50,y,15,txt,{c:etat==='venir'?C.doux:C.texte})}`;
const e5 = ecran(`${retour('Mon parcours')}
  ${visage(52,110,26)}${t(92,104,16,'21 séances sur 43',{w:600})}${t(92,126,14,'Arrivée prévue le 13 avril',{c:C.doux})}
  ${surtitre(178,'LES TROIS TEMPS')}${bande(192)}
  ${surtitre(290,'SHU · SUIVRE')}${ligneComp(318,'Écrire et lancer un programme','fait')}${ligneComp(346,'Utiliser des variables et du texte','fait')}
  ${surtitre(392,'HA · ADAPTER')}${ligneComp(420,'Répéter avec des boucles','cours')}${t(50,442,13,'3 séances faites à ta façon',{c:C.lueur})}
  ${surtitre(488,'RI · CRÉER')}${ligneComp(516,'Ranger dans des fonctions','venir')}${t(50,538,13,'Ton objectif : écrire ton propre programme',{c:C.doux})}
  <g transform="translate(16,588)"><rect width="328" height="84" rx="16" fill="${C.surface}" stroke="${C.bord}"/>${t(16,30,14.5,'« Une boucle, c’est une habitude',{c:C.doux})}${t(16,50,14.5,'pour l’ordinateur. »',{c:C.doux})}${t(312,72,13,'Mira',{a:'end',c:C.doux})}</g>`);

// 6. Ce que Shuhari sait de toi : le temps de chaque parcours.
const lignePar=(y,titre,z,detail)=>`<g transform="translate(16,${y})"><rect width="328" height="72" rx="16" fill="${C.surface}" stroke="${C.bord}"/>${kanji(18,46,28,TEMPS[z].k)}${t(60,30,16,titre,{w:600})}${t(60,52,13.5,detail,{c:C.doux})}</g>`;
const e6 = ecran(`${retour('Ce que Shuhari sait de toi')}
  ${t(24,92,14,'Seulement ce que l’application a mesuré.',{c:C.doux})}${t(24,110,14,'Ni tes notes, ni ton humeur.',{c:C.doux})}
  ${surtitre(150,'OÙ TU EN ES, PAR PARCOURS')}
  ${lignePar(162,'Python débutant','ri','Ri atteint · terminé en novembre 2026')}
  ${lignePar(244,'Courir 5 km','ha','Ha depuis le 9 décembre · en cours')}
  ${lignePar(326,'Algèbre','shu','Shu · commencé le 18 décembre')}
  ${t(24,430,13.5,'Chaque parcours a ses trois temps. Commencer',{c:C.doux})}${t(24,448,13.5,'un nouvel art, c’est toujours repartir de Shu.',{c:C.doux})}
  ${surtitre(492,'ACQUIS')}
  ${t(24,520,16,'Python débutant',{w:600})}
  ${['Écrire et lancer un programme','Utiliser des variables et du texte','Répéter avec des boucles','Ranger dans des fonctions'].map((x,i)=>`<circle cx="30" cy="${540+i*24}" r="4" fill="${C.accent}"/>${t(42,545+i*24,14.5,x)}`).join('')}
  ${t(24,662,16,'Courir 5 km',{w:600})}<circle cx="30" cy="682" r="4" fill="${C.accent}"/>${t(42,687,14.5,'Courir 20 minutes sans s’arrêter')}`);

const cadres=[['1. La carte en trois temps',e1],['2. Passage de Shu à Ha',e2],['3. Séance en Ha : à ma façon',e3],['4. Séance en Ri : tu choisis',e4],['5. Mon parcours',e5],['6. Ce que Shuhari sait de toi',e6]];
cadres.forEach(([,s],i)=>writeFileSync(`${out}/shuhari-${i+1}.svg`,s));
const GAP=40, PAR=3, TW=PAR*W+(PAR+1)*GAP, RH=H+90;
const planche=`<svg xmlns="http://www.w3.org/2000/svg" width="${TW}" height="${2*RH+30}"><rect width="100%" height="100%" fill="#f4ece6"/>${cadres.map(([titre,s],i)=>{const x=GAP+(i%PAR)*(W+GAP), y=Math.floor(i/PAR)*RH;return `<text x="${x}" y="${y+50}" ${F} font-size="22" font-weight="600" fill="#2e1f35">${titre}</text><g transform="translate(${x},${y+70})">${s.replace(/<svg[^>]*>/,'').replace('</svg>','').replace(/id="k"/,`id="k${i}"`).replace('url(#k)',`url(#k${i})`)}</g>`}).join('')}</svg>`;
writeFileSync(`${out}/shuhari.svg`,planche);
