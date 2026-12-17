# Fiches de suivi

Application web de fiches de suivi des élèves pour un collège : la direction (ou un professeur principal délégué) crée des fiches,
les professeurs les complètent en quelques secondes depuis leur téléphone, la direction et les PP en font la synthèse.

**Données chiffrées de bout en bout** : tout est chiffré dans le navigateur avant d'être envoyé. Le serveur (Vercel + base Neon)
ne stocke que des données illisibles et ne connaît aucun mot de passe.

## État d'avancement

| Étape | Contenu | État |
|---|---|---|
| 1 | Socle, chiffrement, 3 mots de passe, import de l'emploi du temps MBN (XML) | ✅ |
| 2 | Création des fiches (direction ou PP délégués) : élèves, professeurs déduits de l'emploi du temps, objectif, dates | ✅ |
| 3 | Saisie professeur sur téléphone (QR code, cours en cours, tendance, remarques du jour) | ✅ |
| 4 | Synthèses, profil élève, bilan hebdomadaire à signer (PDF), bilans annuels et purge | ✅ |

## Mise en ligne (une seule fois)

1. **GitHub** : créez un dépôt **privé et vide** (sans README) sur le compte voulu, puis double-cliquez sur `mettre-a-jour-github.command` → `a` (ajouter un compte) → collez l'adresse du dépôt. À la demande de mot de passe, collez un **jeton** du compte (github.com → Settings → Developer settings → Personal access tokens → Tokens (classic) → case « repo »).
2. **Vercel** : sur vercel.com → *Add New… → Project* → importez le dépôt. Ne changez aucun réglage → *Deploy*.
3. **Base de données** : dans le projet Vercel → onglet *Storage* → *Create Database* → **Neon** (Postgres).
   Choisissez la région **Frankfurt (eu-central-1)**, puis *Connect* au projet. Vercel ajoute seul la variable `DATABASE_URL`.
4. Onglet *Deployments* → les trois points du dernier déploiement → *Redeploy* (pour qu'il voie la base).
5. Ouvrez l'adresse du site : l'écran de **mise en service** demande le nom de l'établissement et les trois mots de passe,
   puis affiche la **clé de secours** à imprimer.

## Mises à jour

Double-cliquez sur `mettre-a-jour-github.command`. Il affiche les comptes GitHub enregistrés (➜ = compte utilisé) :
**Entrée** publie avec ce compte, un **numéro** en choisit un autre, **a** ajoute un compte, **s** en retire un de la liste.
La liste reste sur ce Mac (fichier `.comptes-github`, jamais envoyé sur GitHub). Le projet Vercel relié au dépôt redéploie automatiquement.

## Changer de compte GitHub et de compte Vercel

1. Avec le nouveau compte GitHub : créez le dépôt privé (sans README ; s'il en a un, le script propose de le remplacer).
2. `mettre-a-jour-github.command` → `a` → adresse du nouveau dépôt → jeton du nouveau compte. Le code y est envoyé.
3. Sur vercel.com, connecté avec le nouveau compte Vercel (le plus simple : *Continue with GitHub* avec le compte de l'établissement) :
   refaites les étapes 2 à 5 de « Mise en ligne ». Le nouveau site a une nouvelle adresse et une base vide :
   nouvelle mise en service, nouvel import de l'emploi du temps, et **réimprimez le QR code** (il pointe vers l'adresse du site).
4. Quand tout fonctionne, l'ancien projet Vercel et l'ancien dépôt peuvent être supprimés (Settings → tout en bas), et l'ancien compte retiré de la liste (`s`).

## Import

Un seul fichier : l'**export XML de l'emploi du temps MBN** (`schedulesExport….xml`, logiciel EMP-Kosmos).
Il apporte les élèves et leurs groupes, les aménagements individuels, les professeurs, les cours avec leurs semaines,
les annulations, les remplacements et le calendrier (vacances, fériés). Réimportez-le régulièrement pour suivre les changements.

## Les trois profils

| Profil | Mot de passe | Peut |
|---|---|---|
| Équipe de direction | propre à la direction (10 caractères min.) | tout : import, mots de passe, fiches, synthèses |
| PP délégués | commun à tous les PP délégués | créer des fiches, consulter les synthèses (étapes 2 et 4) |
| Professeurs | commun à tous les professeurs | compléter les fiches (étape 3) |

Changer un mot de passe ferme toutes les sessions ouvertes avec l'ancien.

## Côté professeurs

- **Accès** : onglet « Accès et mots de passe » → QR code et « Affiche à imprimer » à mettre en salle. Le professeur scanne, tape le mot de passe des professeurs, puis choisit son nom (une seule fois par téléphone). Conseil : « Ajouter à l'écran d'accueil » pour avoir une icône.
- **Cours proposé** : celui en cours d'après l'emploi du temps (15 min avant le début), sinon le dernier commencé. Les autres cours du jour restent accessibles ; les jours précédents non.
- **Élèves affichés** : élèves présents (groupes et aménagements compris) dont la fiche désigne ce professeur ; pour une séance exceptionnelle ou un remplacement, toutes les fiches des élèves présents.
- **Saisie** : Travail et Comportement (vert, orange, rouge), étiquettes facultatives propres à chaque niveau, une phrase, « RAS » ou « Absent » en un clic. Correction ou effacement possibles le jour même.
- **Étiquettes** (direction) : onglet « Étiquettes » pour ajouter ou retirer les étiquettes de chaque niveau. Une étiquette retirée reste dans les saisies passées et peut être remise.
- **Tendance** : 3 pastilles par champ (T, C) = ses 3 derniers cours avec l'élève. « Aujourd'hui · N » affiche les remarques du jour des collègues.
- **Repli** : « Pas le bon cours ? Choisir une classe » quand l'emploi du temps ne correspond pas.
- Le mot de passe étant commun, le nom choisi est déclaratif : le serveur limite les professeurs à la journée en cours (écriture et lecture des remarques des collègues) et à leur propre historique récent.

## Synthèses et bilans (direction et PP délégués)

- **Synthèses et bilans** : jour, semaine, mois, période de l'emploi du temps ou année ; filtre par classe. Répartition Bien / Moyen / Difficile, tableau par élève (un élève suivi sans saisie apparaît en orange), par matière et par type d'observation.
- **Profil d'un élève** (clic sur son nom) : progression semaine par semaine, par matière, toutes les saisies avec le professeur.
- **Bilan de la semaine** à faire signer par la famille : pour un élève (profil) ou pour tous les élèves de la liste (vue Semaine). Les phrases des professeurs peuvent être retirées. Pas de nom de professeur sur le bilan.
- **PDF** : bouton « Imprimer ou enregistrer en PDF », puis « Enregistrer au format PDF » dans la fenêtre d'impression.
- **Fin d'année** (direction) : « Préparer les bilans annuels » (un bilan par élève, à enregistrer en PDF), puis « Effacer définitivement » (taper PURGER) : toutes les fiches et saisies sont supprimées ; l'emploi du temps et les mots de passe restent.

## Sécurité, en bref

- Une clé d'établissement (AES-256) chiffre tout. Chaque mot de passe, étiré par PBKDF2 (600 000 tours), « enveloppe » une copie de cette clé.
- Le serveur reçoit seulement un jeton dérivé du mot de passe (il n'en garde qu'une empreinte) et applique les droits de chaque profil.
- L'export de l'emploi du temps est lu dans le navigateur ; seules les données utiles (nom, prénom, date de naissance, classe, groupes des élèves ; cours) sont chiffrées et envoyées.
- **Clé de secours** : imprimée à la mise en service, elle permet de redéfinir le mot de passe de la direction. Sans elle et sans ce mot de passe, les données sont perdues.
- Dépôt GitHub : le `.gitignore` et les scripts refusent tout fichier `.xml`, `.xlsx` ou `.csv` (exports contenant des élèves).

## Développement

```
npm install
npm run dev      # http://localhost:5173 — base Postgres embarquée dans .dev-db/, pas besoin de Vercel
npm test         # tests (chiffrement, imports, serveur)
npm run build
```
Node.js 20 ou plus. Le lecteur de l'export MBN est dans `src/imports/kosmos.ts`.
