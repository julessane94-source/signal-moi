# Signal-Moi — Application citoyenne mobile indépendante

Cette application Expo / React Native est un nouveau client mobile natif de la plateforme Signal-Moi.
Elle est isolée dans `application-mobile/` et ne dépend pas de l'ancien dossier `mobile/` ni de son workflow APK.

## Fonctionnalités de cette première version

- Connexion avec le compte citoyen existant de Signal-Moi.
- Tableau de bord citoyen et indicateurs personnels.
- Signalements citoyens (sécurité, voirie, urgences et préoccupations locales).
- Alertes environnementales Signal-Moi Vert.
- Ajout facultatif de position GPS et de pièces photo/vidéo.
- Consultation et suivi des signalements citoyens et environnementaux.
- Notifications, campagnes communautaires et profil.
- Conservation locale des brouillons en cas d'échec réseau et possibilité de réessayer.

## Validation continue\n\nLe workflow indépendant `mobile-application-validation.yml` valide la configuration Expo et exporte le bundle Android. Il ne compile pas l'ancien APK et ne dépend pas du dossier `mobile/`.\n\n## Démarrer

```bash
cd application-mobile
npm install
npx expo start
```

## API

L'application consomme l'API de production existante :
`https://signal-moi-backend.onrender.com/api`

Les jetons de session sont stockés dans le stockage sécurisé du système avec Expo SecureStore.

## Identité mobile distincte

- Android applicationId : `sn.signalmoi.citoyen`
- iOS bundleIdentifier : `sn.signalmoi.citoyen`
- Expo slug : `signal-moi-citoyen`

Le workflow `.github/workflows/mobile-application-apk.yml` compile et teste l'APK indépendant après les modifications de ce dossier sur les branches configurées. La version 1.0.1 inclut la synchronisation des alertes climatiques Signal-Moi Vert.

## Préparation iPhone / iOS

Le workflow indépendant `.github/workflows/mobile-application-ios.yml` s'exécute automatiquement après une modification de l'application ou peut être lancé manuellement depuis GitHub Actions :
- génère le projet natif iOS avec Expo ;
- compile l'application pour le simulateur iPhone avec Xcode ;
- installe et lance l'application dans un simulateur iPhone ;
- conserve une archive du build simulateur comme artefact GitHub Actions.

Cette archive est destinée au simulateur et **n'est pas un fichier IPA installable sur un iPhone physique**. La distribution sur appareil réel et sur l'App Store exige une signature Apple (certificat et profil de provisioning), ainsi qu'un compte Apple Developer. Ces éléments devront être configurés avant la publication iOS.

