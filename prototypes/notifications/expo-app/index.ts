import { registerRootComponent } from 'expo';

// La tâche des réponses est définie avant tout le reste, pour exister aussi quand
// Android charge l'application en arrière-plan, sans écran.
import './src/tache';
import App from './App';

registerRootComponent(App);
