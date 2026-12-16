// Dans cet ordre : la solution de repli, puis la tâche des réponses aux
// notifications, définie avant tout le reste pour exister aussi quand Android
// lance l'application en arrière-plan, sans écran.
import './src/repli';
import './src/tache';
import 'expo-router/entry';
