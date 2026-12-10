# Vérification juridique avant mise en production

Ce document accompagne les Conditions générales de Signal-Moi. Il ne constitue pas un avis juridique et ne remplace pas la validation par un juriste sénégalais.

## Références intégrées aux conditions

- Loi n° 2008-12 du 25 janvier 2008 relative à la protection des données à caractère personnel et décret d'application n° 2008-721 du 30 juin 2008.
- Loi n° 2008-08 du 25 janvier 2008 sur les transactions électroniques.
- Loi n° 2008-11 du 25 janvier 2008 relative à la cybercriminalité.
- Dispositions pertinentes du Code pénal et du Code de procédure pénale du Sénégal.
- Règles applicables en matière de droit d'auteur et de propriété intellectuelle.

## Contrôles techniques ajoutés

- Acceptation explicite, non précochée, des CGU et de la politique de confidentialité sur le formulaire web et mobile.
- Refus de création du compte par l'API si l'acceptation et la version attendue ne sont pas transmises.
- Même contrôle pour la création d'un nouveau compte Google, sans bloquer la connexion des comptes Google déjà existants.
- Conservation de la version des conditions acceptée et de son horodatage dans `signal_moi.users`.
- Migration SQL idempotente `029_add_user_terms_acceptance.sql`, appliquée au démarrage du backend.
- Test de la migration dans la CI PostgreSQL.

## Contrôles restant à effectuer par l'association

1. Compléter les mentions légales avec la dénomination juridique exacte de l'éditeur, sa forme, son adresse et son numéro de récépissé ou d'immatriculation applicable.
2. Confirmer qui est juridiquement responsable du traitement des données personnelles et qui agit comme sous-traitant.
3. Vérifier auprès de la Commission de Protection des Données Personnelles les déclarations, autorisations et formalités requises pour chaque traitement.
4. Faire valider la politique de confidentialité, les durées de conservation, les transferts éventuels hors du Sénégal et les procédures d'exercice des droits.
5. Faire relire les CGU par un juriste sénégalais avant de les présenter comme contrat juridiquement validé.
6. Tester en environnement de préproduction les parcours d'inscription web, mobile et Google avec et sans acceptation.

## Limites

Les conditions ne peuvent pas supprimer les droits impératifs des utilisateurs ni exclure une responsabilité que la loi interdit d'exclure. Le simple fait d'afficher les références légales ne garantit pas à lui seul la conformité de la plateforme.
