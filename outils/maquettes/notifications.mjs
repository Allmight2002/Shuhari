// Maquettes des rappels légers (spec-notifications.md). Usage : node notifications.mjs <dossier-sortie>
import { writeFileSync } from 'node:fs';
const out = process.argv[2];
const C = { fond:'#1f1424', surface:'#2e1f35', alt:'#3a2742', bord:'#47304f', texte:'#fff4ec', doux:'#d6bfca', accent:'#ffa577', sur:'#1f1424', lueur:'#ffd9b8',
  verrou:'#15101a', notif:'#f3eef2', notifTexte:'#1d1a20', notifDoux:'#5d5662', bouton:'#7a3f22' };
const F = 'font-family="Carlito, DejaVu Sans, sans-serif"';
const W = 360, H = 760;
const t = (x,y,s,txt,{c=C.texte,w=400,a='start',ls=0}={}) => `<text x="${x}" y="${y}" ${F} font-size="${s}" font-weight="${w}" fill="${c}" text-anchor="${a}" letter-spacing="${ls}">${txt}</text>`;
const ecran=(contenu,fond=C.fond)=>`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><clipPath id="k"><rect width="${W}" height="${H}" rx="26"/></clipPath><g clip-path="url(#k)"><rect width="${W}" height="${H}" fill="${fond}"/>${contenu}</g></svg>`;

// Une notification Android : en-tête (app · heure · canal), titre, corps sur n lignes, boutons.
function notif(y,{heure,canal,titre,corps=[],boutons=[],grise=false}){
  const h = 62 + corps.length*19 + (boutons.length?40:0);
  const fond = grise ? '#d9d2d8' : C.notif;
  let s = `<g transform="translate(14,${y})"><rect width="${W-28}" height="${h}" rx="22" fill="${fond}"/>`;
  s += `<circle cx="22" cy="22" r="9" fill="${C.accent}"/>${t(38,27,12.5,`Shuhari · ${heure}${canal?' · '+canal:''}`,{c:C.notifDoux})}`;
  s += t(18,50,16,titre,{c:C.notifTexte,w:600});
  corps.forEach((l,i)=>{ s += t(18,72+i*19,14.5,l,{c:C.notifTexte}); });
  let bx = 18; const by = 62 + corps.length*19 + 22;
  boutons.forEach(b=>{ s += t(bx,by,14,b.toUpperCase(),{c:C.bouton,w:700,ls:0.6}); bx += b.length*9.6+26; });
  return { svg: s+'</g>', h };
}
function pile(y0, liste){ let y=y0, s=''; for(const n of liste){ const r=notif(y,n); s+=r.svg; y+=r.h+10; } return s; }
const horloge=(h,date)=>`${t(W/2,96,64,h,{a:'middle',w:300})}${t(W/2,124,15,date,{a:'middle',c:C.doux})}`;

// 1. La journée vue sur l'écran verrouillé : les trois notifications d'un jour de séance.
const e1 = ecran(horloge('18:02','Jeudi 18 décembre') + t(24,168,12,'TROIS AU PLUS PAR JOUR',{c:C.doux,w:600,ls:1.5}) + pile(180,[
  {heure:'08:00',canal:'sans son',titre:'Bien dormi, Bonheur ?',corps:['Mot du jour : « ulna ». Montre-le sur','l’avant-bras d’un ami : côté petit doigt.'],boutons:['Oui','Non']},
  {heure:'15:00',canal:'sans son',titre:'Ta journée se passe bien ?',corps:['Ta séance est prévue à 18 h.'],boutons:['Oui','Bof','Non']},
  {heure:'18:00',titre:'Ta séance de 18 h · 30 min',corps:['On est ensemble sur « Le membre','supérieur ». Une séance aujourd’hui ?'],boutons:['J’ai fait','Je retiens','Demain']},
]),C.verrou);

// 2. Une journée difficile : réponses notées, score −2, le rappel du soir devient la version courte.
const e2 = ecran(horloge('18:00','Jeudi 18 décembre') + pile(160,[
  {heure:'08:04',titre:'Noté',corps:['Repose-toi quand tu peux. Pense à','« ulna » aujourd’hui.'],grise:true},
  {heure:'15:10',titre:'Noté',corps:['On allège ce soir : 10 minutes suffisent.'],grise:true},
  {heure:'18:00',titre:'Version courte ce soir · 10 min',corps:['Journée chargée. 10 minutes de','« Le membre supérieur » comptent plus','qu’une séance sautée.'],boutons:['J’ai fait','Je retiens','Demain']},
]) + `<g transform="translate(14,520)"><rect width="${W-28}" height="200" rx="18" fill="${C.surface}" stroke="${C.bord}"/>
  ${t(16,28,12,'CE QUE LE TÉLÉPHONE A CALCULÉ',{c:C.doux,w:600,ls:1.2})}
  ${t(16,58,15,'Bien dormi ? Non')}${t(W-44,58,15,'−1',{a:'end',c:C.accent,w:700})}
  ${t(16,84,15,'Ta journée se passe bien ? Non')}${t(W-44,84,15,'−1',{a:'end',c:C.accent,w:700})}
  ${t(16,110,15,'Séance d’hier faite ?  Non')}${t(W-44,110,15,'0',{a:'end',c:C.accent,w:700})}
  <line x1="16" x2="${W-44}" y1="124" y2="124" stroke="${C.bord}"/>
  ${t(16,150,15,'Score du jour',{w:600})}${t(W-44,150,15,'−2',{a:'end',c:C.accent,w:700})}
  ${t(16,178,14,'−2 ou moins : version courte de 10 min.',{c:C.doux})}</g>`, C.verrou);

// 3. Installation : le prénom (étape Bienvenue) et l'heure de la séance (étape Moments).
const champ=(y,label,valeur,aide)=>`${t(24,y,14,label,{c:C.doux,w:600})}<rect x="24" y="${y+10}" width="312" height="48" rx="14" fill="${C.alt}" stroke="${C.bord}"/>${t(40,y+41,17,valeur)}${aide?t(24,y+80,13.5,aide,{c:C.doux}):''}`;
const e3 = ecran(`${t(24,48,13,'Étape 2 sur 5',{c:C.doux})}<rect x="24" y="58" width="312" height="5" rx="2.5" fill="${C.bord}"/><rect x="24" y="58" width="125" height="5" rx="2.5" fill="${C.accent}"/>
  ${t(24,112,26,'Bienvenue',{w:600})}
  ${t(24,146,16,'Je t’accompagne jusqu’à ton objectif,',{c:C.doux})}${t(24,168,16,'une séance après l’autre.',{c:C.doux})}
  ${champ(216,'Comment t’appelles-tu ?','Bonheur','Facultatif. Je l’utilise pour te saluer.')}
  <line x1="24" x2="336" y1="340" y2="340" stroke="${C.bord}" stroke-dasharray="4 5"/>
  ${t(24,372,12,'ÉTAPE 5 · TES MOMENTS',{c:C.doux,w:600,ls:1.4})}
  ${champ(400,'À quelle heure fais-tu ta séance ?','18:00','Je te le rappelle à cette heure-là.')}
  ${t(24,530,14,'Tes messages arrivent entre',{c:C.doux})}${t(24,550,14,'08:00 et 21:00, trois par jour au plus.',{c:C.doux})}
  <rect x="24" y="676" width="312" height="52" rx="26" fill="${C.accent}"/>${t(180,709,17,'Continuer',{a:'middle',c:C.sur,w:600})}`);

// 4. Accueil : salutation, énergie du jour, feuille du jour en version courte, question encore ouverte.
let etoiles=''; let g=7; const r=()=> (g=(g*16807)%2147483647)/2147483647;
for(let i=0;i<50;i++) etoiles+=`<circle cx="${(r()*W).toFixed(1)}" cy="${(90+r()*300).toFixed(1)}" r="1.5" fill="${C.doux}" opacity="${(0.25+r()*0.5).toFixed(2)}"/>`;
const e4 = ecran(`${etoiles}
  ${t(24,40,18,'Bonsoir, Bonheur',{w:600})}
  <g transform="translate(238,24)"><rect width="98" height="26" rx="13" fill="${C.alt}"/>${[0,1,2].map(i=>`<circle cx="${18+i*13}" cy="13" r="4.5" fill="${i<1?C.accent:C.bord}"/>`).join('')}${t(60,18,12.5,'basse',{c:C.doux})}</g>
  ${t(24,70,14,'Séance 3 sur 43',{c:C.doux})}<rect x="24" y="78" width="150" height="5" rx="2.5" fill="${C.bord}"/><rect x="24" y="78" width="12" height="5" rx="2.5" fill="${C.accent}"/>
  <line x1="190" y1="150" x2="120" y2="240" stroke="${C.accent}" stroke-width="3"/><line x1="120" y1="240" x2="200" y2="330" stroke="${C.bord}" stroke-width="3" stroke-dasharray="4 6"/>
  <circle cx="190" cy="150" r="14" fill="${C.accent}"/><circle cx="120" cy="240" r="30" fill="${C.lueur}" opacity="0.2"/><circle cx="120" cy="240" r="20" fill="${C.accent}" opacity="0.4" stroke="${C.lueur}" stroke-width="3"/><circle cx="200" cy="330" r="14" fill="${C.surface}" stroke="${C.bord}" stroke-width="3"/>
  <rect x="0" y="0" width="${W}" height="${H}" fill="#000" opacity="0.35"/>
  <g transform="translate(0,330)"><rect width="${W}" height="460" rx="28" fill="${C.surface}"/><rect x="162" y="10" width="36" height="4" rx="2" fill="${C.bord}"/>
  <rect x="20" y="30" width="320" height="72" rx="16" fill="${C.alt}"/>${t(36,58,15,'Ta journée se passe bien ?',{w:600})}
  ${['Oui','Bof','Non'].map((b,i)=>`<rect x="${36+i*78}" y="68" width="66" height="26" rx="13" fill="none" stroke="${C.accent}"/>${t(69+i*78,86,13.5,b,{a:'middle',c:C.accent,w:600})}`).join('')}
  ${t(24,136,12,'SÉANCE DU JOUR · VERSION COURTE · 10 MIN',{c:C.doux,w:600,ls:1.2})}
  ${t(24,166,22,'Le membre supérieur',{w:600})}
  ${t(24,194,15,'Journée chargée : fais seulement le début.',{c:C.doux})}${t(24,214,15,'Ça compte comme une séance.',{c:C.doux})}
  ${t(24,244,16,'Ouvrir la ressource ↗',{c:C.accent,w:600})}
  <rect x="24" y="262" width="312" height="52" rx="26" fill="${C.accent}"/>${t(180,295,17,'C’est fait',{a:'middle',c:C.sur,w:600})}
  <rect x="25" y="325" width="310" height="50" rx="25" fill="none" stroke="${C.bord}" stroke-width="2"/>${t(180,357,17,'Pas aujourd’hui',{a:'middle',w:600})}
  ${t(24,402,14,'Séance normale (30 min)',{c:C.accent,w:600})}</g>`);

// 5. Réglages > Messages.
const inter=(y,titre,sous,on=true)=>`${t(24,y,17,titre,{w:600})}${t(24,y+21,13.5,sous,{c:C.doux})}<rect x="286" y="${y-16}" width="50" height="28" rx="14" fill="${on?C.accent:C.bord}"/><circle cx="${on?322:300}" cy="${y-2}" r="11" fill="${C.texte}"/><line x1="24" x2="336" y1="${y+38}" y2="${y+38}" stroke="${C.bord}"/>`;
const e5 = ecran(`<path d="M34 40 l-8 8 l8 8" stroke="${C.doux}" stroke-width="2.4" fill="none"/>${t(56,54,18,'Réglages',{w:600})}
  ${t(24,100,12,'TOI',{c:C.doux,w:600,ls:1.5})}
  ${champ(126,'Ton prénom','Bonheur',null)}
  ${t(24,222,12,'MESSAGES',{c:C.doux,w:600,ls:1.5})}
  ${champ(248,'Heure de ta séance','18:00',null)}
  ${inter(352,'Mot du jour','Le matin, un mot de ton étape à placer')}
  ${inter(422,'Petites questions','Sommeil, journée : la séance s’adapte')}
  ${t(24,500,14,'Trois messages par jour au plus, entre',{c:C.doux})}${t(24,520,14,'08:00 et 21:00. Les questions et le mot',{c:C.doux})}${t(24,540,14,'du jour arrivent sans son ni vibration.',{c:C.doux})}
  ${t(24,580,15,'Plage horaire : 08:00 – 21:00',{c:C.accent,w:600})}`);

const cadres=[['1. Une journée de séance',e1],['2. Journée difficile',e2],['3. Prénom et heure',e3],['4. L’accueil ce soir-là',e4],['5. Réglages',e5]];
cadres.forEach(([,s],i)=>writeFileSync(`${out}/notifications-${i+1}.svg`,s));
const GAP=40, TW=cadres.length*W+(cadres.length+1)*GAP;
const planche=`<svg xmlns="http://www.w3.org/2000/svg" width="${TW}" height="${H+110}"><rect width="100%" height="100%" fill="#f4ece6"/>${cadres.map(([titre,s],i)=>{const x=GAP+i*(W+GAP);return `<text x="${x}" y="50" ${F} font-size="22" font-weight="600" fill="#2e1f35">${titre}</text><g transform="translate(${x},70)">${s.replace(/<svg[^>]*>/,'').replace('</svg>','').replace(/id="k"/,`id="k${i}"`).replace('url(#k)',`url(#k${i})`)}</g>`}).join('')}</svg>`;
writeFileSync(`${out}/planche.svg`,planche);
