# Signal-Moi Vert — spécification fonctionnelle et technique du MVP

> Statut : document de cadrage à valider avant tout développement fonctionnel ou déploiement.  
> Projet suivi dans [l’issue #27](https://github.com/julessane94-source/signal-moi/issues/27).

## 1. Vision

Faire évoluer Signal-Moi en une plateforme commune organisée autour de trois dimensions complémentaires, sans créer trois applications indépendantes :

1. **Signal-Moi Citoyen** : signalements citoyens, dialogue local et suivi des préoccupations.
2. **Signal-Moi Vert** : veille environnementale communautaire, alertes vérifiées et suivi des actions de terrain.
3. **Observatoire territorial** : indicateurs, cartographie et rapports d’aide à la décision pour les acteurs autorisés.

Le MVP porte d’abord sur Signal-Moi Vert. Les deux autres dimensions continuent de fonctionner sur leur socle actuel.

## 2. Principes non négociables

- Préserver les parcours existants de signalement citoyen, le direct vidéo, le GPS, les preuves et le traitement par les services compétents.
- Ajouter les fonctions environnementales de manière additive et isolée ; aucune suppression ou refonte du parcours citoyen dans ce chantier.
- Ne pas présenter Signal-Moi comme un service officiel d’urgence ou comme une garantie d’intervention. Les numéros et procédures officielles restent prioritaires et visibles.
- Prévoir une utilisation avec connexion faible ou intermittente.
- Limiter l’accès aux données personnelles, aux coordonnées précises et aux preuves selon les rôles.
- Faire vérifier les alertes par une personne habilitée avant leur diffusion institutionnelle ou leur qualification comme incident confirmé.
- Ne jamais exposer publiquement l’identité d’un déclarant ou les coordonnées sensibles d’une zone.

## 3. Périmètre fonctionnel du MVP

### 3.1 Déclaration environnementale

Un utilisateur autorisé peut créer une alerte avec :

- catégorie et sous-catégorie ;
- description factuelle ;
- date et heure de constat ;
- commune/localité, position GPS et précision disponible ;
- photos ou autres preuves autorisées ;
- niveau de priorité indicatif, non assimilé à une décision officielle ;
- état de synchronisation et identifiant de suivi.

Catégories initiales proposées, à confirmer avec les acteurs locaux pendant le diagnostic :

- feux de brousse et fumées ;
- déboisement et dégradation des terres ;
- déchets et pollution ;
- eau et ressources naturelles ;
- biodiversité et atteintes aux habitats ;
- reboisement et restauration ;
- résilience climatique et autres observations environnementales.

### 3.2 Circuit de traitement

États proposés :

1. **Brouillon** : déclaration locale non envoyée.
2. **En attente de synchronisation** : enregistrée sur l’appareil, transfert non confirmé.
3. **Reçue** : enregistrée par le serveur.
4. **À vérifier** : en attente de contrôle par un relais habilité.
5. **Vérifiée** ou **non confirmée** : résultat du contrôle documenté.
6. **Transmise** : adressée au service ou partenaire compétent.
7. **En cours de traitement** : action signalée par le service/partenaire.
8. **Résolue** ou **clôturée sans suite** : motif et éléments de clôture enregistrés.

Chaque transition doit conserver l’auteur habilité, la date, le commentaire et, si nécessaire, une preuve. Les rôles autorisés à effectuer chaque transition seront définis dans la matrice d’accès.

### 3.3 Relais locaux et Ambassadeurs verts

Fonctions du premier périmètre :

- consulter les alertes de leur zone d’affectation ;
- vérifier les informations et demander un complément ;
- consigner les constats de terrain ;
- transmettre aux services/partenaires préalablement identifiés ;
- enregistrer les campagnes de sensibilisation et activités communautaires.

Pour le suivi des plantations, enregistrer au minimum : site, date, espèce, quantité plantée, responsable, méthode de comptage et dates de suivi. Les suivis distinguent plants vivants, morts, non retrouvés et non contrôlés. Un taux de survie ne doit être calculé que si le dénominateur et la méthode de contrôle sont connus.

### 3.4 Observatoire territorial — première version

Tableau de bord réservé aux rôles autorisés, comprenant :

- volumes d’alertes par catégorie, période et commune ;
- états des alertes et évolution dans le temps ;
- délais entre déclaration, vérification, transmission et clôture ;
- activités des Ambassadeurs verts ;
- résultats des campagnes et suivis de plantations ;
- export de rapports périodiques avec date d’extraction, périmètre, définitions et limites des données.

La carte publique, si elle est envisagée ultérieurement, devra agréger ou flouter les positions sensibles. Les coordonnées précises restent réservées aux personnes habilitées.

## 4. Rôles et permissions à formaliser

| Rôle proposé | Accès minimal |
|---|---|
| Citoyen / déclarant | Créer ses alertes, consulter leur état et les réponses qui lui sont destinées |
| Ambassadeur vert | Déclarer des observations et consulter les dossiers de sa zone |
| Relais vérificateur | Vérifier, demander des compléments et documenter les constats |
| Service/partenaire destinataire | Consulter les dossiers qui lui sont transmis et renseigner les actions |
| Coordinateur territorial | Suivre les alertes et activités de son périmètre |
| Administrateur plateforme | Gérer les rôles, catégories, paramètres et accès |
| Observateur autorisé | Consulter les tableaux de bord et rapports agrégés |

Cette matrice est une proposition : elle doit être adaptée aux institutions réellement engagées. Le rôle administrateur technique ne donne pas automatiquement accès à toutes les preuves personnelles sans nécessité opérationnelle et journalisation.

## 5. Fonctionnement en connectivité faible

- Enregistrer les formulaires non envoyés dans une file locale persistante.
- Afficher explicitement les états « enregistré sur cet appareil », « en attente », « envoyé » et « échec ».
- Reprendre les envois lorsque le réseau revient, sans créer de doublons.
- Utiliser un identifiant client unique/idempotent pour chaque déclaration et chaque pièce jointe.
- Compresser les images avant transfert, sans dégrader les éléments nécessaires à la vérification ; conserver l’original si les règles de preuve l’exigent.
- Permettre de consulter les informations déjà synchronisées et les brouillons locaux.
- Ne jamais afficher « transmis » ou « reçu par le service » avant confirmation réelle du serveur ou du destinataire.

Les contraintes de stockage local, de chiffrement et de durée de conservation devront être vérifiées selon les capacités réelles des applications web et mobile.

## 6. Architecture cible et stratégie d’intégration

Le README du dépôt décrit actuellement un backend Node.js/Express avec Sequelize et PostgreSQL, un frontend Next.js/React, une application Expo/React Native et des migrations SQL. Le MVP doit réutiliser ce socle.

Approche recommandée :

- isoler les fonctions Vert dans un module métier et des routes/API dédiées ;
- réutiliser l’authentification et les mécanismes de pièces jointes seulement après audit de leur comportement et de leurs permissions ;
- ajouter des tables/migrations versionnées, sans réinitialiser ni écraser les données existantes ;
- garder des contrats API explicites et documentés ;
- intégrer les écrans Vert dans la navigation existante sans modifier le parcours citoyen ;
- préparer les tableaux de bord à partir de données validées et historisées.

**Avant toute migration**, l’équipe doit inspecter les modèles Sequelize, routes, middleware d’autorisation, système de fichiers/preuves, synchronisation mobile, migrations déjà appliquées et stratégie de sauvegarde. Les noms de tables et modèles ne sont volontairement pas présumés dans ce document.

## 7. Données, sécurité et gouvernance

Avant le pilote, documenter :

- responsable du traitement et finalités ;
- base juridique/consentement selon les cas et information des personnes ;
- données strictement nécessaires ;
- règles d’accès par rôle et territoire ;
- journalisation des consultations et changements sensibles ;
- durée de conservation et procédure de suppression/archivage ;
- sauvegarde, restauration et gestion des incidents ;
- procédure de correction d’une alerte erronée ;
- protocole de partage avec autorités et partenaires ;
- protection des personnes qui signalent des faits sensibles.

Les photos peuvent contenir des visages, plaques, coordonnées ou métadonnées : prévoir contrôle d’accès, règles de publication et suppression des métadonnées non nécessaires. Les alertes publiques ne doivent pas révéler des personnes exposées à un risque.

## 8. Phasage proposé

### Phase 0 — Diagnostic participatif (6 semaines)

- cartographier les acteurs, services compétents et circuits d’alerte ;
- conduire des consultations communautaires ;
- recenser les risques environnementaux et les zones sensibles ;
- définir les catégories et niveaux de priorité locaux ;
- sélectionner les trois communes pilotes à partir de critères transparents et des résultats du diagnostic ;
- confirmer les relais, Ambassadeurs verts et partenaires ;
- valider les indicateurs, règles de données et protocoles d’escalade.

Les trois communes ne sont donc pas choisies à l’avance dans le code ou le présent document.

### Phase 1 — MVP Signal-Moi Vert

- matrice des rôles et périmètres ;
- création et suivi d’alertes ;
- vérification et transmission ;
- pièces jointes et historique ;
- file hors-ligne / reprise de synchronisation ;
- notifications non sensibles ;
- formation initiale et accompagnement des relais.

### Phase 2 — Observatoire et évaluation

- tableaux de bord et rapports agrégés ;
- cartographie à accès contrôlé ;
- mesure des délais et des résultats ;
- évaluation de la qualité des données et de l’adoption ;
- corrections avant toute extension territoriale.

Horizon indicatif global : 24 mois, à confirmer selon financement, disponibilité des partenaires et résultats du diagnostic.

## 9. Critères d’acceptation du MVP

Le MVP ne sera considéré comme prêt au pilote que si :

1. un citoyen peut créer une alerte environnementale sans perdre l’accès au parcours de signalement citoyen existant ;
2. une alerte hors-ligne est conservée, puis synchronisée une seule fois après retour du réseau ;
3. chaque état et chaque action sont horodatés et attribués à un rôle autorisé ;
4. un relais peut vérifier ou marquer une alerte non confirmée avec justification ;
5. une transmission n’est marquée comme effectuée qu’après confirmation ;
6. un destinataire autorisé peut consigner une action et joindre un compte rendu ;
7. un utilisateur non autorisé ne peut pas consulter les preuves ou positions précises ;
8. le tableau de bord calcule les indicateurs à partir des événements réellement enregistrés ;
9. les tests de non-régression confirment que signalements citoyens, GPS, direct vidéo, preuves et flux Police continuent de fonctionner ;
10. les sauvegardes et la procédure de restauration sont vérifiées avant toute migration de production.

## 10. Décisions à prendre après le diagnostic

- liste définitive des catégories environnementales ;
- institutions et services destinataires, avec leurs points focaux ;
- critères de sélection des trois communes ;
- personnes habilitées à vérifier et à clôturer ;
- indicateurs prioritaires de l’Observatoire ;
- règles de conservation, consentement et publication des données ;
- modalités de gestion des alertes urgentes et renvoi vers les procédures officielles.

## 12. Audit technique préliminaire du dépôt

Inspection initiale de la branche `master` (base du PR) :

- `backend/src/models/index.js` référence déjà les modèles `User`, `Signalement`, `Fichier`, `Campagne`, `InscriptionCampagne`, `Message`, `FollowedCase` et `Post`. Les associations existantes relient notamment les signalements aux utilisateurs et aux fichiers.
- `backend/src/routes/signalement.routes.js` contient déjà un parcours de création de signalement, une authentification JWT, le téléversement de plusieurs fichiers, des règles d’accès aux preuves et des mécanismes de notification vers les collaborateurs et la Police.
- Le parcours de signalement utilise des requêtes SQL directes dans le schéma PostgreSQL `signal_moi`. Il ne faut donc pas supposer que l’ajout d’un modèle Sequelize seul suffit à rendre une nouvelle fonction opérationnelle.
- `backend/src/config/database-init.js` applique une liste explicite de scripts SQL au démarrage. Toute nouvelle migration devra être idempotente, relue, testée sur une base de test et ajoutée à cette séquence seulement après validation.
- Le dépôt comporte déjà des notions de campagnes et d’inscriptions, potentiellement réutilisables pour certaines activités communautaires, sous réserve d’audit de leurs champs et permissions.

### Conséquences pour la conception

1. Réutiliser le mécanisme existant de signalement seulement si l’ajout de catégories Vert ne modifie pas les règles de routage et de traitement Police. Les types environnementaux doivent être explicitement séparés des types Police.
2. Auditer les règles d’accès aux pièces jointes avant de les réutiliser pour les alertes environnementales ; les preuves peuvent contenir des données personnelles ou des informations de localisation sensibles.
3. Préférer des tables complémentaires dédiées au domaine Vert et un historique d’événements plutôt que d’élargir immédiatement les tables citoyennes avec de nombreux champs spécifiques.
4. Vérifier la persistance hors-ligne dans le client mobile : la recherche initiale n’a pas encore établi l’existence d’une file locale fiable et idempotente. Cette capacité reste à auditer et tester sur appareil.
5. Examiner précisément l’enregistrement des routes, les migrations existantes, les tests, le stockage des médias, les permissions et les comportements mobiles avant de choisir les noms définitifs des tables et endpoints.

Cet audit est préliminaire : il ne constitue pas encore une validation complète du code ni un test de fonctionnement en production.

## 14. Audit approfondi complémentaire — constats et risques

L’inspection du code existant permet de préciser plusieurs points avant l’implémentation.

### 14.1 Parcours citoyen et catégories

- L’API existante est montée sous `/api/signalements` dans `backend/src/server.js`.
- Le parcours utilise une authentification JWT, le schéma PostgreSQL `signal_moi`, des fichiers joints et des notifications déjà utilisées par les collaborateurs et la Police.
- Le mobile propose déjà une catégorie générique `environnement`, ainsi que `dechet` et `eau_sale`.
- La migration 016 maintient une table commune `signal_moi.signalement_types`, référencée par les tables de routage Police et collaborateurs.

**Risque à éviter :** ajouter simplement de nouveaux codes environnementaux à la table commune pourrait les rendre éligibles à des règles de routage existantes. Le module Vert devra avoir une règle d’aiguillage explicitement séparée et des tests démontrant qu’aucune alerte environnementale n’est envoyée par erreur à la Police. Les circuits d’urgence officiels et les circuits environnementaux doivent être distincts, même si une interface commune est conservée.

### 14.2 Hors-ligne : une base existe, mais l’idempotence manque

- Le mobile utilise déjà AsyncStorage et un service `offlineReports.js` qui met en file les signalements et tente de les synchroniser.
- L’écran citoyen déclenche une synchronisation au montage et permet aussi un envoi manuel.
- La file actuelle génère un identifiant local, mais l’appel serveur de création ne transmet pas de clé d’idempotence persistante reconnue par l’API. Si le serveur enregistre un dossier mais que la réponse réseau est perdue, une nouvelle tentative peut créer un doublon.
- Les pièces jointes sont stockées dans le payload local ; leur disponibilité après fermeture de l’application, redémarrage du téléphone ou expiration d’un URI temporaire doit être testée.

**Décision technique :** réutiliser le mécanisme hors-ligne après renforcement, avec identifiant stable transmis au serveur, contrainte d’unicité côté base, reprise contrôlée des pièces jointes et tests de coupure réseau à chaque étape. Ne pas annoncer une synchronisation fiable avant ces tests.

### 14.3 Tests et intégration continue

- Le backend expose un script Jest `npm test`, mais le workflow CI autorise actuellement `--passWithNoTests`. Le contrôle peut donc réussir même si aucun test n’est découvert.
- Le workflow vérifie également la compilation de production Next.js.
- Il faut inventorier les tests réellement présents et rendre obligatoires des tests ciblés sur les nouvelles routes, permissions, migrations, transitions d’état, idempotence et non-régression Police/direct.

### 14.4 Modèle de données recommandé pour le MVP

Après validation du diagnostic et de la matrice d’accès, envisager des tables Vert dédiées, par exemple :

- `environmental_reports` : dossier environnemental et métadonnées de localisation ;
- `environmental_report_events` : historique immuable des vérifications, transmissions et actions ;
- `environmental_assignments` : affectation à un relais, service ou partenaire ;
- `green_activities` : campagnes, sensibilisations et interventions de terrain ;
- `planting_sites` et `planting_surveys` : sites de plantation et contrôles de survie.

Ces noms sont des propositions de conception, pas des objets déjà créés. Les relations avec utilisateurs et fichiers ne seront établies qu’après audit des clés, permissions et règles de conservation existantes.

### 14.6 Base de données et statistiques existantes

- Le schéma initial crée déjà les tables `users`, `signalements`, `fichiers`, `campagnes`, `notifications` et `historiques_signalements` dans `signal_moi`.
- La route `/api/statistics` expose déjà des statistiques générales (par type, mois et vue d’ensemble), mais elle est actuellement réservée aux rôles administrateur/administrateur. Les données portent sur les signalements citoyens généraux, pas sur un registre environnemental vérifié.
- La table `historiques_signalements` peut inspirer le journal Vert, mais sa couverture et ses règles d’écriture doivent être auditées avant toute réutilisation.

**Décision :** ne pas mélanger les indicateurs Vert aux statistiques citoyennes générales sans filtre métier explicite. Les tableaux de bord Vert doivent s’appuyer sur les dossiers environnementaux et leurs événements de traitement, avec des autorisations territoriales et des agrégations adaptées.

### 14.7 Couverture de tests constatée

Le script backend exécute Jest, mais l’inventaire préliminaire n’a pas permis d’identifier de suite de tests métier existante ; le workflow autorise actuellement une exécution sans test. Le MVP devra ajouter des tests explicites et retirer `--passWithNoTests` du contrôle bloquant une fois la suite initiale en place.

### 14.5 Matrice préliminaire « existant / réutilisable / à créer »

| Domaine | État constaté | Décision |
|---|---|---|
| Authentification et rôles | JWT et rôles présents | Réutiliser après revue des permissions |
| Signalement citoyen | API et écran existants | Préserver sans rupture |
| Fichiers et preuves | Upload et contrôle d’accès existants | Réutiliser après tests d’accès et de conservation |
| Catégories | Table commune et catégorie environnement générique | Créer une séparation de routage Vert/Police |
| File hors-ligne | AsyncStorage et synchronisation présentes | Renforcer idempotence et gestion des médias |
| Vérification environnementale | Pas de circuit Vert dédié identifié | À créer |
| Ambassadeurs verts | Campagnes existantes, pas de suivi Vert spécialisé confirmé | À compléter |
| Historique des actions | Suivi existant côté signalement à auditer | Créer un journal Vert explicite si nécessaire |
| Observatoire territorial | Route statistiques existante à auditer | Créer des indicateurs Vert agrégés et autorisés |
| Tests Vert | Aucun test Vert identifié dans cette inspection | À créer avant pilote |


## 15. Prochaine étape technique

Réaliser un audit ciblé du dépôt et produire une matrice « existant / réutilisable / à créer » pour les modèles, routes, permissions, pièces jointes, synchronisation mobile et tests. Aucun changement de base de production, déploiement ou remplacement d’un parcours existant ne doit être entrepris avant validation de cette matrice et des tests de non-régression.
