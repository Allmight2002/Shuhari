// Maquettes du lot R (spec-ressources-et-profil.md). Usage : node ressources-et-profil.mjs <dossier-sortie>
// Les titres de livres et de vidéos sont des emplacements d'exemple, pas des conseils.
import { writeFileSync } from 'node:fs';
const out = process.argv[2];
const C = { fond:'#1f1424', surface:'#2e1f35', alt:'#3a2742', bord:'#47304f', texte:'#fff4ec', doux:'#d6bfca', accent:'#ffa577', sur:'#1f1424', lueur:'#ffd9b8' };
const F = 'font-family="Carlito, DejaVu Sans, sans-serif"';
const W = 360, H = 760;
const t = (x,y,s,txt,{c=C.texte,w=400,a='start',ls=0}={}) => `<text x="${x}" y="${y}" ${F} font-size="${s}" font-weight="${w}" fill="${c}" text-anchor="${a}" letter-spacing="${ls}">${txt}</text>`;
let g = 7; const r = () => (g = (g*16807)%2147483647)/2147483647;
const etoiles = Array.from({length:70},()=>({x:r()*W,y:90+r()*(H-90),o:0.25+r()*0.6}));
const pts = [
  {x:180,y:170,k:'p',e:'fait'},{x:110,y:250,k:'p',e:'fait'},{x:210,y:335,k:'p',e:'cours'},{x:130,y:440,k:'p',e:'venir'},{x:190,y:525,k:'s',e:'venir'},
  {x:120,y:585,k:'p',e:'venir'},{x:210,y:655,k:'p',e:'venir'},{x:160,y:730,k:'p',e:'venir'},
];
function carte(){
  let s = etoiles.map(e=>`<circle cx="${e.x.toFixed(1)}" cy="${e.y.toFixed(1)}" r="1.6" fill="${C.doux}" opacity="${e.o.toFixed(2)}"/>`).join('');
  for (let i=0;i<pts.length-1;i++){const a=pts[i],b=pts[i+1];const fait=a.e==='fait';
    s+=`<line x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" stroke="${fait?C.accent:C.bord}" stroke-width="3" ${fait?'':'stroke-dasharray="4 6"'}/>`;}
  pts.forEach(p=>{
    if(p.k==='s') s+=`<circle cx="${p.x}" cy="${p.y}" r="22" fill="${C.surface}" stroke="${C.bord}" stroke-width="3"/>`;
    else if(p.e==='fait') s+=`<circle cx="${p.x}" cy="${p.y}" r="14" fill="${C.accent}"/>`;
    else if(p.e==='cours') s+=`<circle cx="${p.x}" cy="${p.y}" r="46" fill="${C.lueur}" opacity="0.10"/><circle cx="${p.x}" cy="${p.y}" r="32" fill="${C.lueur}" opacity="0.22"/><circle cx="${p.x}" cy="${p.y}" r="22" fill="${C.accent}" opacity="0.35" stroke="${C.lueur}" stroke-width="3"/>`;
    else s+=`<circle cx="${p.x}" cy="${p.y}" r="14" fill="${C.surface}" stroke="${C.bord}" stroke-width="3"/>`;
  });
  const c = pts[2];
  s+=`<g transform="translate(${c.x+52},${c.y})"><circle r="20" fill="${C.alt}" stroke="${C.texte}" stroke-width="2"/><circle cx="-6" cy="-3" r="2.6" fill="${C.texte}"/><circle cx="6" cy="-3" r="2.6" fill="${C.texte}"/><path d="M-6 6 Q0 11 6 6" stroke="${C.texte}" stroke-width="2" fill="none"/></g>`;
  return s;
}
const burger = `<circle cx="314" cy="44" r="22" fill="none" stroke="${C.bord}"/><path d="M304 37h20M304 44h20M304 51h20" stroke="${C.doux}" stroke-width="2.2" stroke-linecap="round"/>`;
function entete(){ return `${t(24,44,15,'Séance 3 sur 43',{c:C.doux})}<rect x="24" y="54" width="150" height="6" rx="3" fill="${C.bord}"/><rect x="24" y="54" width="12" height="6" rx="3" fill="${C.accent}"/>${burger}`; }
function pastilles(){
  const p=(x,w,titre,sous,actif,point)=>`<rect x="${x}" y="22" width="${w}" height="48" rx="24" fill="${actif?C.alt:'none'}" stroke="${actif?C.accent:C.bord}" stroke-width="${actif?2:1.5}"/>${t(x+16,42,14,titre,{w:600,c:actif?C.texte:C.doux})}${t(x+16,60,12.5,sous,{c:C.doux})}${point?`<circle cx="${x+w-14}" cy="34" r="5" fill="${C.lueur}"/>`:''}`;
  return p(16,128,'Algèbre','Séance 3/43',true,false)+p(152,128,'Courir 5 km','Séance 9/20',false,true)+burger;
}
function feuille(h, contenu){ return `<rect x="0" y="0" width="${W}" height="${H}" fill="#000" opacity="0.45"/><g transform="translate(0,${H-h})"><rect width="${W}" height="${h+30}" rx="28" fill="${C.surface}"/><rect x="162" y="10" width="36" height="4" rx="2" fill="${C.bord}"/>${contenu}</g>`; }
const bouton=(x,y,w,txt,prim=true)=>prim?`<rect x="${x}" y="${y}" width="${w}" height="52" rx="26" fill="${C.accent}"/>${t(x+w/2,y+33,17,txt,{a:'middle',c:C.sur,w:600})}`:`<rect x="${x+1}" y="${y+1}" width="${w-2}" height="50" rx="25" fill="none" stroke="${C.bord}" stroke-width="2"/>${t(x+w/2,y+33,17,txt,{a:'middle',w:600})}`;
const ecran=(contenu)=>`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><clipPath id="k"><rect width="${W}" height="${H}" rx="26"/></clipPath><g clip-path="url(#k)"><rect width="${W}" height="${H}" fill="${C.fond}"/>${contenu}</g></svg>`;
const retour=(titre)=>`<path d="M34 40 l-8 8 l8 8" stroke="${C.doux}" stroke-width="2.4" fill="none"/>${t(56,54,18,titre,{w:600})}`;
const surtitre=(y,txt)=>t(24,y,12,txt,{c:C.doux,w:600,ls:1.4});
const etiquette=(x,y,txt)=>{const w=txt.length*7.2+18;return `<rect x="${x}" y="${y}" width="${w}" height="22" rx="11" fill="${C.alt}"/>${t(x+w/2,y+15.5,12,txt,{a:'middle',c:C.lueur,w:600})}`;};
const case_=(x,y,coche)=>`<rect x="${x}" y="${y}" width="20" height="20" rx="5" fill="${coche?C.accent:'none'}" stroke="${coche?C.accent:C.doux}" stroke-width="2"/>${coche?`<path d="M${x+5} ${y+10} l4 4 l7 -8" stroke="${C.sur}" stroke-width="2.4" fill="none"/>`:''}`;

// 1. Feuille du jour : plus de lien vers une ressource.
const e1 = ecran(carte()+entete()+feuille(300,
  `${surtitre(50,'SÉANCE DU JOUR · 30 MIN')}${t(24,82,22,'Faire 10 exercices de',{w:600})}${t(24,108,22,'factorisation',{w:600})}
   ${bouton(24,134,312,'C’est fait')}${bouton(24,196,312,'Pas aujourd’hui',false)}
   ${t(24,276,15,'+ Ce que je retiens',{c:C.accent,w:600})}${t(336,276,15,'Je bloque',{c:C.accent,w:600,a:'end'})}`));

// 2. Lectures conseillées.
function lecture(y,format,titre,auteur,pourquoi,action,pour){
  const h = pour?132:112;
  return `<g transform="translate(16,${y})"><rect width="328" height="${h}" rx="18" fill="${C.surface}" stroke="${C.bord}"/>${etiquette(14,14,format)}
  ${t(14,60,16,titre,{w:600})}${t(14,80,13.5,auteur,{c:C.doux})}${t(14,102,13.5,pourquoi,{c:C.doux})}${pour?t(14,122,12.5,pour,{c:C.lueur}):''}
  ${t(314,30,14,action,{a:'end',c:C.accent,w:600})}</g>`;
}
const e2 = ecran(`${retour('Lectures conseillées')}
  ${t(24,90,14,'Des titres pour tes lectures, à ton rythme.',{c:C.doux})}${t(24,108,14,'Shuhari ne suit pas ce que tu lis.',{c:C.doux})}
  ${surtitre(146,'SHU · POUR COMMENCER')}${etiquette(232,131,'Ton niveau')}
  ${lecture(158,'Livre','Titre du livre (exemple)','Autrice · 2015','Conseil : les bases expliquées sans jargon.','Copier le titre','Pour : Résoudre une équation')}
  ${lecture(300,'Vidéo','Titre de la vidéo (exemple)','Nom de la chaîne','Conseil : 12 minutes pour voir la méthode.','Regarder ↗',null)}
  ${surtitre(446,'HA · POUR APPROFONDIR')}
  ${lecture(458,'Documentaire','Titre du documentaire','Nom de la chaîne','Conseil : l’histoire des idées derrière.','Regarder ↗',null)}
  ${surtitre(600,'RI · POUR ALLER PLUS LOIN')}
  ${lecture(612,'Livre','Titre d’un ouvrage de référence','Auteur · 1998','Conseil : exigeant, à garder pour plus tard.','Copier le titre',null)}`);

// 3. Mes parcours.
function carteParcours(y,titre,ligne1,ligne2,lien){
  return `<g transform="translate(16,${y})"><rect width="328" height="${lien?112:92}" rx="18" fill="${C.surface}" stroke="${C.bord}"/>${t(14,30,17,titre,{w:600})}${t(14,54,14,ligne1,{c:C.doux})}${t(14,74,14,ligne2,{c:C.doux})}${lien?t(14,100,14,lien,{c:C.accent,w:600}):''}</g>`;
}
const e3 = ecran(`${retour('Mes parcours')}
  ${surtitre(98,'EN COURS · 2 SUR 2')}
  ${carteParcours(110,'Algèbre','Séance 3 sur 43 · 0 compétence validée','Commencé le 18 décembre','Arrêter ce parcours')}
  ${carteParcours(232,'Courir 5 km','Séance 9 sur 20 · 1 compétence validée','Commencé le 1er décembre','Arrêter ce parcours')}
  ${surtitre(380,'COMMENCER UN PARCOURS')}
  <g transform="translate(16,392)"><rect width="328" height="74" rx="18" fill="none" stroke="${C.bord}" stroke-dasharray="5 5"/>${t(14,30,14,'Tu suis déjà deux parcours. Termine',{c:C.doux})}${t(14,50,14,'ou arrête l’un d’eux pour en commencer',{c:C.doux})}${t(14,68,14,'un autre.',{c:C.doux})}</g>
  ${surtitre(504,'TERMINÉS ET ARRÊTÉS')}
  ${carteParcours(516,'Python débutant','Terminé · sept. à nov. 2026','4 compétences validées sur 4','Voir le bilan')}
  ${t(180,676,15,'Ce que Shuhari sait de toi',{a:'middle',c:C.accent,w:600})}`);

// 4. Ce que Shuhari sait de toi.
const e4 = ecran(`${retour('Ce que Shuhari sait de toi')}
  ${t(24,92,14,'Seulement ce que l’application a mesuré.',{c:C.doux})}${t(24,110,14,'Ni tes notes, ni ton humeur.',{c:C.doux})}
  ${surtitre(148,'ACQUIS')}
  ${t(24,176,16,'Python débutant',{w:600})}
  ${['Écrire et lancer un programme','Utiliser des variables et du texte','Répéter avec des boucles','Ranger dans des fonctions'].map((x,i)=>`<circle cx="30" cy="${196+i*24}" r="4" fill="${C.accent}"/>${t(42,201+i*24,14.5,x)}`).join('')}
  ${t(24,312,16,'Courir 5 km',{w:600})}<circle cx="30" cy="332" r="4" fill="${C.accent}"/>${t(42,337,14.5,'Courir 20 minutes sans s’arrêter')}
  ${surtitre(384,'RYTHME')}
  ${t(24,412,14.5,'Python débutant : 2,4 séances par semaine,')}${t(24,432,14.5,'sur 3 prévues.')}
  ${t(24,458,14.5,'Courir 5 km : 3 séances par semaine, sur 3.')}
  ${surtitre(504,'PARCOURS GARDÉS')}
  <g transform="translate(16,516)"><rect width="328" height="66" rx="16" fill="${C.surface}" stroke="${C.bord}"/>${t(14,28,16,'Python débutant',{w:600})}${t(14,50,13.5,'Terminé en novembre 2026',{c:C.doux})}${t(314,40,14,'Retirer',{a:'end',c:C.accent,w:600})}</g>`);

// 5. Carte avec deux parcours en cours.
const e5 = ecran(carte()+pastilles()+`<g transform="translate(196,390)"><rect width="140" height="32" rx="16" fill="${C.alt}"/>${t(70,21,14,'Touche ta planète',{a:'middle',c:C.lueur,w:600})}</g>`);

// 6. Créer un plan : ce qui part avec la demande.
const e6 = ecran(`${retour('Créer mon plan')}
  ${t(24,96,14,'… les réponses du diagnostic, plus haut.',{c:C.doux})}
  ${surtitre(136,'SÉANCES PAR SEMAINE')}
  ${[2,3,4,5].map((n,i)=>`<rect x="${24+i*78}" y="148" width="66" height="44" rx="22" fill="${n===2?C.accent:'none'}" stroke="${n===2?C.accent:C.bord}" stroke-width="2"/>${t(57+i*78,176,16,String(n),{a:'middle',w:600,c:n===2?C.sur:C.texte})}`).join('')}
  ${t(24,218,13.5,'Avec Courir 5 km (3 par semaine), cela fera',{c:C.doux})}${t(24,236,13.5,'5 séances par semaine.',{c:C.doux})}
  ${surtitre(282,'CE QUE J’ENVOIE AUSSI')}
  <g transform="translate(16,294)"><rect width="328" height="104" rx="18" fill="${C.surface}" stroke="${C.bord}"/>${case_(14,16,true)}${t(46,32,16,'Python débutant · terminé',{w:600})}${t(46,54,13.5,'4 compétences validées',{c:C.doux})}${t(46,74,13.5,'Rythme tenu : 2,4 sur 3 par semaine',{c:C.doux})}${t(46,94,13.5,'Niveau déclaré : débutant complet',{c:C.doux})}</g>
  <g transform="translate(16,408)"><rect width="328" height="84" rx="18" fill="${C.surface}" stroke="${C.bord}"/>${case_(14,16,true)}${t(46,32,16,'Courir 5 km · en cours',{w:600})}${t(46,54,13.5,'1 compétence validée',{c:C.doux})}${t(46,74,13.5,'Rythme tenu : 3 sur 3 par semaine',{c:C.doux})}</g>
  ${t(24,530,13.5,'Tes réponses et le résumé des parcours cochés',{c:C.doux})}${t(24,548,13.5,'partent chez DeepSeek pour écrire le plan. Pas',{c:C.doux})}${t(24,566,13.5,'de nom, ni tes notes, ni ton humeur.',{c:C.doux})}
  ${bouton(24,676,312,'Créer mon plan')}`);

const cadres=[['1. Feuille du jour',e1],['2. Lectures conseillées',e2],['3. Mes parcours',e3],['4. Ce que Shuhari sait de toi',e4],['5. Deux parcours sur la carte',e5],['6. Ce qui part avec la demande',e6]];
cadres.forEach(([,s],i)=>writeFileSync(`${out}/ressources-et-profil-${i+1}.svg`,s));
const GAP=40, PAR=3, TW=PAR*W+(PAR+1)*GAP, RH=H+90;
const planche=`<svg xmlns="http://www.w3.org/2000/svg" width="${TW}" height="${2*RH+30}"><rect width="100%" height="100%" fill="#f4ece6"/>${cadres.map(([titre,s],i)=>{const x=GAP+(i%PAR)*(W+GAP), y=Math.floor(i/PAR)*RH;return `<text x="${x}" y="${y+50}" ${F} font-size="22" font-weight="600" fill="#2e1f35">${titre}</text><g transform="translate(${x},${y+70})">${s.replace(/<svg[^>]*>/,'').replace('</svg>','').replace(/id="k"/,`id="k${i}"`).replace('url(#k)',`url(#k${i})`)}</g>`}).join('')}</svg>`;
writeFileSync(`${out}/ressources-et-profil.svg`,planche);
