// Le moteur (../src) et les données (../data) sont hors du dossier de l'application.
const fs = require('fs');
const path = require('path');
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);
const racine = path.resolve(__dirname, '..');
const moteur = path.join(racine, 'src');

// Lot 3 : ia/ porte le contrat partagé avec la fonction serveur qui écrit le plan.
config.watchFolders = [moteur, path.join(racine, 'data'), path.join(racine, 'ia')];

// Le moteur s'importe avec l'extension « .js » (modules ES), depuis le moteur comme depuis
// l'application : un import relatif « x.js » désigne « x.ts » quand ce fichier existe.
config.resolver.resolveRequest = (context, nom, plateforme) => {
  if (nom.startsWith('.') && nom.endsWith('.js')) {
    const cible = path.resolve(path.dirname(context.originModulePath), nom.replace(/\.js$/, '.ts'));
    if (fs.existsSync(cible)) return context.resolveRequest(context, nom.replace(/\.js$/, '.ts'), plateforme);
  }
  return context.resolveRequest(context, nom, plateforme);
};

module.exports = config;
