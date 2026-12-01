# Préparation de migration du front-end vers Netlify

## Objectif

Créer un déploiement de prévisualisation Netlify du front-end Next.js sans modifier le déploiement Vercel, le domaine `signal-moi.sn`, le backend Render ou la base de données.

## Configuration

- Répertoire de base : `frontend`
- Commande de build : `npm run build`
- Répertoire publié : `.next`
- Node.js : `20.19.0`
- Adaptateur : `@netlify/plugin-nextjs`

Le projet utilise Next.js 14 avec App Router et un fichier de configuration Next.js contenant une configuration i18n. Le build Netlify doit donc être vérifié sur une prévisualisation avant toute bascule.

## Variables d'environnement

Configurer dans Netlify, pour le contexte Deploy Preview et Production, les variables nécessaires à partir des valeurs de l'environnement actuellement utilisé :

- `NEXT_PUBLIC_API_URL` : URL publique actuelle de l'API Render.
- `NEXT_PUBLIC_SOCKET_URL` : URL WebSocket actuelle si elle est utilisée.
- `NEXT_PUBLIC_GOOGLE_CLIENT_ID` : uniquement si la connexion Google est activée.
- `NEXT_PUBLIC_MAPBOX_TOKEN` : uniquement si Mapbox est utilisé.

Ne pas recopier automatiquement un fichier `.env.local` depuis GitHub. Ajouter uniquement les variables nécessaires, et ne jamais placer de secret serveur dans une variable `NEXT_PUBLIC_*`.

## Vérifications avant toute bascule

1. Vérifier que le build de prévisualisation aboutit.
2. Tester l'accueil, les routes App Router et les redirections www/non-www.
3. Tester authentification, appels API Render, WebSocket, signalements, géolocalisation, caméra/micro et lecture des médias.
4. Vérifier les en-têtes de sécurité et le comportement du cache.
5. Comparer le temps de chargement avec le site Vercel.
6. Ne modifier les DNS de `signal-moi.sn` qu'après validation explicite et tests concluants.

## Limites

La création de cette configuration ne connecte pas le dépôt à un compte Netlify et ne crée pas à elle seule un déploiement. Le propriétaire doit autoriser la connexion GitHub dans Netlify. Aucun changement DNS ou déploiement de production n'est effectué par cette branche.
