// Maquettes de la simplification (spec-simplification.md). Usage : node maquettes.mjs <dossier-sortie>
import { writeFileSync } from 'node:fs';
const out = process.argv[2];
const C = { fond:'#1f1424', surface:'#2e1f35', alt:'#3a2742', bord:'#47304f', texte:'#fff4ec', doux:'#d6bfca', accent:'#ffa577', sur:'#1f1424', lueur:'#ffd9b8' };
const F = 'font-family="Carlito, DejaVu Sans, sans-serif"';
const W = 360, H = 760;
const t = (x,y,s,txt,{c=C.texte,w=400,a='start',ls=0}={}) => `<text x="${x}" y="${y}" ${F} font-size="${s}" font-weight="${w}" fill="${c}" text-anchor="${a}" letter-spacing="${ls}">${txt}</text>`;
// pseudo-aléatoire fixe pour les étoiles
let g = 7; const r = () => (g = (g*16807)%2147483647)/2147483647;
const etoiles = Array.from({length:70},()=>({x:r()*W,y:60+r()*(H-60),o:0.25+r()*0.6}));
// route : étapes (planètes) et soleils
const pts = [
  {x:180,y:140,k:'p',e:'fait'},{x:110,y:220,k:'p',e:'fait'},{x:210,y:305,k:'p',e:'cours'},{x:130,y:410,k:'p',e:'venir'},{x:190,y:500,k:'s',e:'venir'},
  {x:120,y:560,k:'p',e:'venir'},{x:210,y:635,k:'p',e:'venir'},{x:160,y:720,k:'p',e:'venir'},
];
function carte({halo=true,indice=true,bulle=true,choisi=null}={}) {
  let s = etoiles.map(e=>`<circle cx="${e.x.toFixed(1)}" cy="${e.y.toFixed(1)}" r="1.6" fill="${C.doux}" opacity="${e.o.toFixed(2)}"/>`).join('');
  for (let i=0;i<pts.length-1;i++){const a=pts[i],b=pts[i+1];const fait=a.e==='fait';
    s+=`<line x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" stroke="${fait?C.accent:C.bord}" stroke-width="3" ${fait?'':'stroke-dasharray="4 6"'}/>`;}
  pts.forEach((p,i)=>{
    if(p.k==='s'){s+=`<circle cx="${p.x}" cy="${p.y}" r="22" fill="${C.surface}" stroke="${C.bord}" stroke-width="3"/>`;}
    else if(p.e==='fait'){s+=`<circle cx="${p.x}" cy="${p.y}" r="14" fill="${C.accent}"/>`;}
    else if(p.e==='cours'){
      if(halo){s+=`<circle cx="${p.x}" cy="${p.y}" r="46" fill="${C.lueur}" opacity="0.10"/><circle cx="${p.x}" cy="${p.y}" r="32" fill="${C.lueur}" opacity="0.22"/>`;}
      s+=`<circle cx="${p.x}" cy="${p.y}" r="22" fill="${C.accent}" opacity="0.35" stroke="${C.lueur}" stroke-width="3"/>`;
    } else {s+=`<circle cx="${p.x}" cy="${p.y}" r="14" fill="${C.surface}" stroke="${C.bord}" stroke-width="3"/>`;}
    if(choisi===i){s+=`<circle cx="${p.x}" cy="${p.y}" r="${p.k==='s'?30:22}" fill="none" stroke="${C.texte}" stroke-width="1.5" stroke-dasharray="3 3"/>`;}
  });
  // compagnon à côté de la planète en cours
  const c = pts[2];
  s+=`<g transform="translate(${c.x+52},${c.y})"><circle r="20" fill="${C.alt}" stroke="${C.texte}" stroke-width="2"/><circle cx="-6" cy="-3" r="2.6" fill="${C.texte}"/><circle cx="6" cy="-3" r="2.6" fill="${C.texte}"/><path d="M-6 6 Q0 11 6 6" stroke="${C.texte}" stroke-width="2" fill="none"/></g>`;
  if(bulle){s+=`<g transform="translate(${c.x-20},${c.y-112})"><rect width="160" height="50" rx="16" fill="${C.surface}" stroke="${C.bord}"/><path d="M62 49 L74 70 L84 49 Z" fill="${C.surface}"/>${t(14,22,14,'Mira et toi avancez')}${t(14,40,14,'ensemble.')}</g>`;}
  if(indice){s+=`<g transform="translate(${c.x-70},${c.y+40})"><rect width="140" height="32" rx="16" fill="${C.alt}"/>${t(70,21,14,'Touche ta planète',{a:'middle',c:C.lueur,w:600})}</g>`;}
  return s;
}
function entete(){
  return `${t(24,44,15,'Séance 3 sur 43',{c:C.doux})}<rect x="24" y="54" width="150" height="6" rx="3" fill="${C.bord}"/><rect x="24" y="54" width="12" height="6" rx="3" fill="${C.accent}"/>
  <circle cx="314" cy="44" r="22" fill="none" stroke="${C.bord}"/><path d="M304 37h20M304 44h20M304 51h20" stroke="${C.doux}" stroke-width="2.2" stroke-linecap="round"/>`;
}
function feuille(h, contenu){
  return `<rect x="0" y="0" width="${W}" height="${H}" fill="#000" opacity="0.45"/><g transform="translate(0,${H-h})"><rect width="${W}" height="${h+30}" rx="28" fill="${C.surface}"/><rect x="162" y="10" width="36" height="4" rx="2" fill="${C.bord}"/>${contenu}</g>`;
}
const bouton=(x,y,w,txt,prim=true)=>prim?`<rect x="${x}" y="${y}" width="${w}" height="52" rx="26" fill="${C.accent}"/>${t(x+w/2,y+33,17,txt,{a:'middle',c:C.sur,w:600})}`:`<rect x="${x+1}" y="${y+1}" width="${w-2}" height="50" rx="25" fill="none" stroke="${C.bord}" stroke-width="2"/>${t(x+w/2,y+33,17,txt,{a:'middle',w:600})}`;
const ecran=(contenu)=>`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><clipPath id="k"><rect width="${W}" height="${H}" rx="26"/></clipPath><g clip-path="url(#k)"><rect width="${W}" height="${H}" fill="${C.fond}"/>${contenu}</g></svg>`;

const e1 = ecran(carte()+entete());
const e2 = ecran(carte({indice:false,bulle:false})+entete()+feuille(330,
  `${t(24,50,12,'SÉANCE DU JOUR · 30 MIN',{c:C.doux,w:600,ls:1.5})}${t(24,82,22,'Premiers pas dans le',{w:600})}${t(24,108,22,'navigateur',{w:600})}
   ${t(24,140,16,'Ouvrir la ressource ↗',{c:C.accent,w:600})}
   ${bouton(24,162,312,'C’est fait')}${bouton(24,224,312,'Pas aujourd’hui',false)}
   ${t(24,304,15,'+ Ce que je retiens',{c:C.accent,w:600})}${t(336,304,15,'Je bloque',{c:C.accent,w:600,a:'end'})}`));
const e3 = ecran(carte({indice:false,bulle:false,choisi:4})+entete()+feuille(210,
  `${t(24,50,12,'COMPÉTENCE · À VENIR',{c:C.doux,w:600,ls:1.5})}${t(24,82,22,'Faire décider et répéter',{w:600})}
   ${t(24,114,16,'3 étapes à parcourir.',{c:C.doux})}${t(24,150,16,'Le soleil s’allume quand elles sont',{c:C.doux})}${t(24,172,16,'toutes validées.',{c:C.doux})}`));
const ligne=(y,titre,sous)=>`${t(24,y,18,titre,{w:600})}${sous?t(24,y+22,14,sous,{c:C.doux}):''}<path d="M330 ${y-10} l7 7 l-7 7" stroke="${C.doux}" stroke-width="2" fill="none"/><line x1="24" x2="336" y1="${y+(sous?40:20)}" y2="${y+(sous?40:20)}" stroke="${C.bord}"/>`;
const e4 = ecran(`<path d="M34 40 l-8 8 l8 8" stroke="${C.doux}" stroke-width="2.4" fill="none"/>${t(56,54,18,'Menu',{w:600})}
  ${ligne(112,'Mon parcours','Compétences, bilans, date d’arrivée')}
  ${ligne(180,'Je bloque','Revoir, essayer autre chose, alléger')}
  ${ligne(248,'Comment lire la carte',null)}
  ${ligne(296,'Réglages','Couleurs, compagnon, messages')}
  ${ligne(364,'Sauvegarde',null)}
  ${ligne(412,'Changer de parcours',null)}`);
const cadres=[['1. L’accueil : la carte',e1],['2. Toucher sa planète',e2],['3. Toucher un autre astre',e3],['4. Le menu',e4]];
cadres.forEach(([,s],i)=>writeFileSync(`${out}/simplification-${i+1}.svg`,s));
const GAP=40, TW=cadres.length*W+(cadres.length+1)*GAP;
const planche=`<svg xmlns="http://www.w3.org/2000/svg" width="${TW}" height="${H+110}"><rect width="100%" height="100%" fill="#f4ece6"/>${cadres.map(([titre,s],i)=>{const x=GAP+i*(W+GAP);return `<text x="${x}" y="50" ${F} font-size="22" font-weight="600" fill="#2e1f35">${titre}</text><g transform="translate(${x},70)">${s.replace(/<svg[^>]*>/,'').replace('</svg>','').replace(/id="k"/,`id="k${i}"`).replace('url(#k)',`url(#k${i})`)}</g>`}).join('')}</svg>`;
writeFileSync(`${out}/simplification.svg`,planche);
