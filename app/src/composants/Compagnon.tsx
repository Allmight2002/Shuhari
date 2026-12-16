import { Text, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import type { Palier, Registre } from '../../../src/index.js';
import { type Apparence, apparenceCompagnon, vueCompagnon } from '../logique/compagnon';
import type { Parcours, VueDuJour } from '../parcours';
import { COULEURS, s } from '../theme';

/**
 * Carte du compagnon en tête de l'écran Aujourd'hui (lot A6).
 * Registre « personnage » : le soi idéal, une silhouette par palier, et son
 * message du jour à la première personne. Registre « sobre » : un repère en
 * cercle, la même information en chiffres et en phrases neutres.
 * L'apparence est provisoire jusqu'au test Magicien d'Oz.
 */
export function Compagnon({ vue, parcours }: { vue: VueDuJour; parcours: Parcours }) {
  const c = vueCompagnon(parcours, vue);
  const sobre = c.registre === 'sobre';
  return (
    <View style={s.carte}>
      <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
        <Figure apparence={c.apparence} taille={sobre ? 44 : 64} />
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={s.petit}>{c.nom}</Text>
          <Text style={s.fort}>{c.situation}</Text>
        </View>
      </View>
      {c.message && (
        <Text style={[s.texte, sobre ? null : { fontStyle: 'italic' }]}>
          {sobre ? c.message.texte : `« ${c.message.texte} »`}
        </Text>
      )}
      <Piste utilisateur={c.partUtilisateur} compagnon={c.partCompagnon} libelle={sobre ? 'plan' : 'soi idéal'} />
      {c.chiffres.map((ligne, i) => (
        <Text key={i} style={i === 0 ? s.texte : s.petit}>
          {ligne}
        </Text>
      ))}
    </View>
  );
}

/** Silhouette du compagnon (ou repère en registre sobre), réutilisable ailleurs : galaxie, lot A5. */
export function FigureCompagnon({ palier, registre, taille = 64 }: { palier: Palier; registre: Registre; taille?: number }) {
  return <Figure apparence={apparenceCompagnon(palier, registre)} taille={taille} />;
}

function Figure({ apparence: a, taille }: { apparence: Apparence; taille: number }) {
  const orbite = a.rayon + 12;
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={a.description}>
      <Svg width={taille} height={taille} viewBox="0 0 100 100">
        {a.forme === 'repere' ? (
          <>
            <Circle cx={50} cy={50} r={a.rayon} stroke={COULEURS.doux} strokeWidth={4} fill="none" />
            <Circle cx={50} cy={50} r={4} fill={COULEURS.doux} />
          </>
        ) : (
          <>
            {a.halo && <Circle cx={50} cy={50} r={48} fill={COULEURS.accentFond} />}
            {a.satellites > 0 && <Circle cx={50} cy={50} r={orbite} stroke={COULEURS.bord} strokeWidth={1.5} fill="none" />}
            {Array.from({ length: a.satellites }, (_, i) => {
              const angle = -Math.PI / 2 + (i * 2 * Math.PI) / a.satellites;
              return (
                <Circle key={i} cx={50 + orbite * Math.cos(angle)} cy={50 + orbite * Math.sin(angle)} r={4} fill={COULEURS.alerte} />
              );
            })}
            <Circle cx={50} cy={50} r={a.rayon} fill={COULEURS.accent} />
            <Circle cx={50 - a.rayon * 0.35} cy={50 - a.rayon * 0.15} r={a.rayon * 0.12} fill={COULEURS.texte} />
            <Circle cx={50 + a.rayon * 0.35} cy={50 - a.rayon * 0.15} r={a.rayon * 0.12} fill={COULEURS.texte} />
          </>
        )}
      </Svg>
    </View>
  );
}

/** Piste du parcours : la barre suit l'utilisateur, le trait la courbe prévue (le compagnon). */
function Piste({ utilisateur, compagnon, libelle }: { utilisateur: number; compagnon: number; libelle: string }) {
  const pct = (x: number) => `${Math.round(x * 1000) / 10}%` as const;
  return (
    <View
      accessible
      accessibilityLabel={`Avancement : toi ${Math.round(utilisateur * 100)} %, ${libelle} ${Math.round(compagnon * 100)} %`}
      style={{ marginVertical: 6, gap: 4 }}
    >
      <View style={{ height: 6, borderRadius: 3, backgroundColor: COULEURS.bord }}>
        <View style={{ width: pct(utilisateur), height: 6, borderRadius: 3, backgroundColor: COULEURS.accent }} />
        <View
          style={{ position: 'absolute', left: pct(compagnon), top: -4, width: 3, height: 14, marginLeft: -1, backgroundColor: COULEURS.texte }}
        />
      </View>
      <Text style={s.petit}>Barre : toi · trait : {libelle}</Text>
    </View>
  );
}
