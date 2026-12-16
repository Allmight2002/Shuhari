import { StyleSheet } from 'react-native';

export const COULEURS = {
  fond: '#0f1226',
  carte: '#191d3d',
  bord: '#2a2f5e',
  accent: '#5b6cff',
  accentFond: '#232859',
  texte: '#e8e9f3',
  doux: '#c4c6da',
  attenue: '#8b8fb0',
  alerte: '#ffb86b',
};

export const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: COULEURS.fond },
  contenu: { padding: 16, paddingBottom: 48, gap: 12 },
  titre: { fontSize: 22, fontWeight: '600', color: COULEURS.texte },
  sous: { fontSize: 16, fontWeight: '600', color: COULEURS.texte, marginTop: 8 },
  texte: { fontSize: 15, lineHeight: 22, color: COULEURS.doux },
  petit: { fontSize: 13, lineHeight: 18, color: COULEURS.attenue },
  fort: { color: COULEURS.texte, fontWeight: '600' },
  carte: { backgroundColor: COULEURS.carte, borderRadius: 12, padding: 14, gap: 6 },
  champ: {
    backgroundColor: COULEURS.carte,
    borderWidth: 1,
    borderColor: COULEURS.bord,
    borderRadius: 10,
    padding: 12,
    color: COULEURS.texte,
    fontSize: 15,
  },
  erreur: { color: COULEURS.alerte, fontSize: 14 },
});
