// Script historique désactivé : l'ancienne version supprimait followed_cases
// avec CASCADE, ce qui pouvait effacer des données et des dépendances.
console.error('Ce script destructif est désactivé. Ne pas supprimer/recréer followed_cases en production.');
console.error('Utilisez une migration PostgreSQL contrôlée après sauvegarde et vérification du schéma.');
process.exit(1);
