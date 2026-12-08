# Sankofa — Rencontres dans le monde entier

Application de rencontres full-stack complète, en français, ouverte à tous les pays et à toutes les cultures : membres sur les cinq continents, plus de quarante langues et une centaine de pays dans les filtres. Le produit, la marque **Sankofa**, les textes et les données sont originaux ; les portraits et photos d'histoires sont générés par IA pour la démonstration. Les profils sont fictifs ; les abonnements sont réglés en Mobile Money via **SebPay** (clés `test` pour la démonstration, clés `live` pour de vrais débits).

## Démarrage rapide

Prérequis : **Node.js 22+** et un projet **Supabase** (PostgreSQL).

1. Copiez `.env.example` vers `.env.local` et renseignez la chaîne de connexion `DATABASE_URL` (pooler Session, port 5432), les clés Supabase et les clés SebPay (`SEBPAY_PUBLIC_KEY`, `SEBPAY_SECRET_KEY`). Ce fichier est ignoré par git et chargé automatiquement au démarrage. Sans clés SebPay, le paiement Mobile Money est désactivé mais l'application reste utilisable.
2. Initialisez la base :

```bash
npm install
npm run db:check  # teste la connexion, crée les tables si besoin
npm run seed      # ou npm run migrate pour reprendre les données SQLite existantes
npm run dev       # API sur http://localhost:4000 + Vite sur http://localhost:5173
```

Ouvrez ensuite <http://localhost:5173>. Le serveur Express est le seul à parler à Postgres (rôle `postgres`, via `DATABASE_URL`) : les tables ont la RLS activée sans policy, donc les clés `publishable`/`anon` ne peuvent ni lire ni écrire.

### Compte de démonstration

| E-mail | Mot de passe |
| --- | --- |
| `demo@sankofa.app` | `Sankofa2026!` |

Le compte Kofi arrive avec des matchs, trois conversations, des likes reçus et des notifications. Les profils de démonstration (`*@sankofa.demo`) répondent automatiquement aux messages après quelques secondes.

## Scripts

| Commande | Rôle |
| --- | --- |
| `npm run dev` | Lance l'API et le client Vite en parallèle |
| `npm run dev:server` | API seule, avec rechargement à chaud |
| `npm run dev:client` | Client Vite seul (proxy `/api` et `/uploads` vers 4000) |
| `npm run seed` | Réinitialise la base de démonstration (`--force`) |
| `npm run migrate` | Copie les données de `data/sankofa.db` vers Supabase |
| `npm run db:check` | Vérifie la connexion Postgres et l'état des tables |
| `npm run build` | Build de production dans `dist/` |
| `npm start` | Sert l'API (et `dist/` s'il existe) |
| `npm run typecheck` | Vérification TypeScript stricte |

Variables utiles : `PORT` (défaut `4000`), `DATABASE_URL`, `AUTH_SECRET` (sinon généré dans `data/secret.key`), `ADMIN_EMAIL` / `ADMIN_PASSWORD` (compte admin initial), `PGPOOL_MAX` (défaut `12`), `SEBPAY_PUBLIC_KEY`, `SEBPAY_SECRET_KEY`, `SEBPAY_API_BASE`, `PUBLIC_APP_URL`, `SEBPAY_CALLBACK_URL`.

## Fonctionnalités

**Site public** — landing éditoriale (héro, compatibilité, témoignages, formules, FAQ), pages Histoires, Sécurité, Tarifs, Connexion, Inscription.

**Inscription en 4 étapes** — compte, identité (âge ≥ 18 ans, ville, pays), profil (≥ 3 centres d'intérêt, langues, métier), préférences et consentement, avec aperçu de profil en direct.

**Découverte** — recherche texte, genre, tranche d'âge, pays, projet de relation, centres d'intérêt, en ligne, vérifiés, masquer les profils déjà likés ; tris compatibilité / activité / nouveauté / âge ; pagination et panneau de filtres mobile.

**Profils & compatibilité** — score de compatibilité calculé (intérêts, langues, projet, origine, âge), galerie photos, badges vérifié/en ligne, signalement et blocage.

**Likes & matchs** — like, coup de cœur (réservé aux abonnés), passe, quota de 15 likes/jour en formule gratuite, likes reçus floutés pour les comptes Standard, matchs réciproques avec modale de célébration, onglets « Likes reçus », « Mes likes », « Matchs ».

**Messagerie** — conversations avec non-lus, recherche, envoi (Entrée ou bouton), polling des nouveaux messages, accusés de lecture, notifications. Écrire à un non-match est réservé à Gold/Platinum ; les matchs restent toujours joignables.

**Sans portefeuille** — les membres n'ont ni solde ni cagnotte à alimenter : les abonnements Gold (2 $/mois, soit 1 500 FCFA) et Platinum (3 $/mois, soit 2 250 FCFA) sont réglés en Mobile Money via SebPay, sans reconduction automatique. Les rencontres sélectionnées sont intégralement financées par Sankofa.

**Rencontres financées par Sankofa** — depuis une conversation avec un match, l'un des partenaires propose une rencontre. Quand l'autre confirme, le couple entre dans le **tirage Sankofa** (statut « en tirage »). Depuis le back-office, l'équipe lance un tirage aléatoire : plusieurs couples sont sélectionnés et leur rencontre passe au statut « financée ». Sankofa prend alors en charge **voyage, hôtel, dîner aux chandelles et sécurité**, puis contacte le couple pour organiser le moment.

**Notifications** — centre d'alertes (likes, matchs, messages, système), compteurs dans la barre latérale et le mobile, tout marquer comme lu.

**Abonnements Mobile Money** — Gold à **2 $/mois (1 500 FCFA)** et Platinum à **3 $/mois (2 250 FCFA)** via SebPay. Paiement ponctuel, aucun débit automatique. Historique de facturation en FCFA avec prix de référence USD, confirmation par webhook signé et vérification serveur avant activation.

**Paramètres** — profil et identité, galerie photos (photo principale, ajout/suppression), préférences de rencontre, confidentialité et notifications, mode incognito (Platinum), mot de passe, comptes bloqués, abonnement, suppression de compte.

**Coque applicative** — barre latérale desktop, navigation mobile fixe, recherche globale, menu utilisateur, toasts, modales accessibles, mode réduit pour les animations.

## Back-office

L’administration est accessible sur <http://localhost:5173/admin> (connexion dédiée, séparée des comptes membres).

| E-mail | Mot de passe |
| --- | --- |
| `admin@sankofa.app` | `AdminSankofa2026!` |

Ce compte est créé automatiquement au démarrage uniquement si la table `admins` est vide. Changez ces valeurs avec `ADMIN_EMAIL` et `ADMIN_PASSWORD` avant le premier lancement, puis modifiez le mot de passe depuis **Administrateurs**. La session admin utilise un jeton HMAC distinct (`sankofa.adminToken`), valable 12 heures et révocable côté serveur. Les accès dépendent du rôle (voir « Sécurité de la plateforme »).

**Pages disponibles**

| Page | Contenu |
| --- | --- |
| Tableau de bord | KPI communauté, activité sur 14 jours, répartition des offres et pays, signalements, rencontres et audit récents |
| Membres | Recherche et filtres (offre, statut), fiche complète : profil, abonnement, relations, vérification, suspension/réactivation, changement d’offre, suppression |
| Modération | File de signalements (ouverts, traités, classés) avec note de résolution |
| Rencontres | Couples en tirage et rencontres financées, **tirage aléatoire** (1 à 5 couples), statut de suivi (à traiter, contact établi, planifiée, réalisée, annulée) et note interne ; le couple est notifié à chaque changement |
| Abonnements | Revenus en USD, membres premium, paiements SebPay, sessions en attente, panier moyen et historique des paiements |
| Communication | Diffusion de notifications ciblée (tous, actifs, Standard, Gold, Platinum, vérifiés, suspendus) avec compteur de destinataires et confirmation |
| Journal d’audit | Traçabilité de chaque action sensible, recherche et export CSV de la page |
| Administrateurs | Équipe et rôles — réservé aux super administrateurs |

**Rôles** : `superadmin` (tout, dont la gestion des accès), `moderator` (modération, membres, rencontres), `support` (consultation et assistance). Les mots de passe admin sont hachés avec `scrypt` ; le login est limité à 8 échecs par 10 minutes et par IP. Chaque action d’administration alimente `admin_audit`. Les données sensibles restent côté serveur : la clé `service_role` n’est jamais exposée au navigateur.

## Architecture

```
server/
  index.js      API Express (auth, profils, likes, matchs, conversations, rencontres, facturation, réglages)
  admin.js      API et règles du back-office (/api/admin), tirages, audit, rôles
  sebpay.js     Client SebPay v2 : sessions Checkout, confirmation, signature HMAC, pays et prix Mobile Money
  db.js         Pool Postgres (Supabase), helpers (matching, compatibilité, quotas), transactions
  schema.sql    Schéma des 16 tables + RLS activée
  auth.js       scrypt + jetons HMAC (membres et administrateurs)
  seed.js       Données de démonstration
  migrate.js    Import des données SQLite vers Supabase
  check.js      Diagnostic de connexion
  seedData.js   Profils, textes, avatars
  avatars.js    Génération d'avatars SVG illustrés
src/
  admin/        Back-office : AdminLogin, AdminLayout, Dashboard, Membres, Modération,
                Rencontres (tirage), Abonnements, Communication, Audit, Administrateurs
  pages/        Landing, Register, Login, Discover, ProfileDetail, Matches, Messages,
                Notifications, Pricing, PaymentReturn, Settings, Histoires, Sécurité, NotFound
  components/   AppShell, PublicLayout, ProfileCard, MatchModal, UpgradeDialog, Modal, Avatar…
  context/      AuthContext (session + utilisateur), ToastContext
  lib/          api.ts (client typé), types.ts, utils.ts
  styles.css    Design system complet (tokens, composants, responsive)
  admin/admin.css  Styles dédiés au back-office
public/avatars/ Avatars SVG de secours (nouveaux comptes)
public/photos/  Portraits photoréalistes générés par IA (36 profils de démo, 4 histoires)
data/           Base SQLite d'origine (migrable) et secret de session
```

### API (aperçu)

- `POST /api/auth/register`, `POST /api/auth/login`, `GET /api/auth/me`, réinitialisation simulée
- `GET /api/config` (pays, intérêts, langues, formules publiques, options Mobile Money)
- `GET /api/profiles`, `GET /api/profiles/:id`, `POST /api/profiles/:id/like`, `POST /api/profiles/:id/pass`, signalement, blocage
- `GET /api/matches`, `GET /api/likes/received`, `GET /api/likes/sent`
- `GET/POST /api/conversations`, messages, lecture
- `POST /api/conversations/:id/meet`, `POST /api/meets/:id/accept` (entrée dans le tirage Sankofa), `POST /api/meets/:id/decline`
- `GET /api/notifications`, marquage lu
- `GET /api/billing`, `POST /api/billing/sebpay/checkout`, `POST /api/billing/sebpay/confirm`, `POST /api/billing/downgrade`
- `POST /api/payments/sebpay/webhook` (signature `X-SebPay-Signature`, corps brut)
- `PATCH /api/me/profile`, photos, préférences, confidentialité, mot de passe, suppression
- `POST /api/admin/auth/login`, `GET /api/admin/dashboard`, membres (détail, vérification, suspension, offre, suppression)
- `GET /api/admin/reports`, `POST /api/admin/reports/:id/resolve`, `GET /api/admin/meets`, `POST /api/admin/meets/draw` (tirage aléatoire), `PATCH /api/admin/meets/:id`, abonnements
- `POST /api/admin/broadcast`, `GET /api/admin/audit`, gestion des administrateurs (superadmin)
- Fichiers servis : `/avatars/*`, `/uploads/*`

L'authentification utilise un jeton porteur signé (HMAC) stocké dans `localStorage` (`sankofa.token`). Les mots de passe sont hachés avec `scrypt` + sel aléatoire.

## Paiement Mobile Money (SebPay)

Le paiement utilise le **Checkout hébergé** de SebPay v2 : Sankofa ne collecte aucune coordonnée bancaire, le choix de l'opérateur et la confirmation Mobile Money se font sur la page SebPay.

### Flux

1. Le membre choisit Gold ou Platinum et son pays depuis la page Tarifs.
2. `POST /api/billing/sebpay/checkout` crée une session SebPay (`external_reference` de la forme `SNK-...`), enregistre une ligne `sebpay_checkouts` au statut `pending` et renvoie `checkout_url`.
3. Le navigateur est redirigé vers SebPay. Après le paiement, SebPay renvoie vers `/paiement/retour?checkout_session_id=...`.
4. Le serveur vérifie **toujours** le statut réel via `GET /checkout/sessions/{id}` ; seul `transaction_status = approved` active la formule. Le webhook signé accélère l'activation si le navigateur a été fermé.
5. L'activation est idempotente : verrou de ligne, passage à `approved`, une seule écriture `billing` par `external_reference`, une seule notification. Un webhook rejoué ne double pas l'abonnement.

### Configuration

| Variable | Rôle |
| --- | --- |
| `SEBPAY_PUBLIC_KEY` | Clé publique (`pk_test_...` ou `pk_live_...`), en-tête `X-Public-Key` |
| `SEBPAY_SECRET_KEY` | Clé secrète (`sk_test_...` ou `sk_live_...`), en-tête `X-Secret-Key` et signature du webhook |
| `SEBPAY_API_BASE` | Défaut `https://newapi.sebpay.bj/api/v1` |
| `PUBLIC_APP_URL` | URL publique HTTPS de l'application, utilisée pour le retour et le webhook |
| `SEBPAY_CALLBACK_URL` | Facultatif : URL exacte du webhook si elle diffère de `PUBLIC_APP_URL/api/payments/sebpay/webhook` |

Les clés sont lues uniquement côté serveur : ne jamais utiliser de préfixe `VITE_`, ne jamais les exposer au navigateur ni les committer. Les clés `live` traitent de vrais débits.

URL de webhook à déclarer côté SebPay :

```text
https://votre-domaine.tld/api/payments/sebpay/webhook
```

En local (`http://localhost:5173`), aucun webhook n'est envoyé : la page `/paiement/retour` confirme le paiement par appel serveur. En production, l'URL doit être accessible en HTTPS.

### Prix et pays

Les montants Mobile Money sont définis dans `server/sebpay.js` :

| Offre | XOF / XAF | Référence USD |
| --- | --- | --- |
| Gold | 1 500 FCFA | 2 $ |
| Platinum | 2 250 FCFA | 3 $ |

Les prix USD restent la référence comptable dans `billing` ; le débit réel est stocké dans `provider_amount` / `provider_currency`. La liste des pays Mobile Money est également dans `server/sebpay.js` : ajoutez-y un pays si SebPay l'active.

### Sécurité

- Signature `X-SebPay-Signature` : HMAC-SHA256 **hexadécimal** calculé sur le corps brut, comparé avec `crypto.timingSafeEqual` ; signature absente ou invalide = `401`.
- Le montant, la devise et la `external_reference` renvoyés par SebPay sont revalidés avant toute activation.
- Le retour navigateur ne prouve jamais le paiement : seul le statut approuvé renvoyé par SebPay active la formule.
- Un webhook `rejected` ne clôt pas la session ; le membre peut réessayer tant que la session est ouverte. Une session expire au bout de 30 minutes.
- Aucun renouvellement automatique : chaque mois est acheté séparément, sans prélèvement récurrent.

## Sécurité de la plateforme

| Domaine | Mesure |
| --- | --- |
| Sessions | Jetons HMAC signés portant une **version de session** : changer de mot de passe, « Déconnecter tous mes appareils » ou une suspension révoquent immédiatement tous les jetons émis. Idem côté back-office (déconnexion, désactivation, changement de rôle ou de mot de passe). |
| Mots de passe | scrypt salé ; 8 caractères minimum avec lettres et chiffres (12 pour les admins), refus des mots de passe courants ; vérification à temps constant, même pour un e-mail inconnu (pas d’énumération de comptes). |
| Force brute & spam | Limitation de débit par compte **et** par IP sur les connexions (membres et admins), et par membre sur l’inscription, les messages (anti-répétition), likes, signalements, envois d’images, KYC et paiements. |
| En-têtes HTTP | CSP stricte, `X-Frame-Options: DENY`, HSTS (HTTPS), `nosniff`, `Referrer-Policy`, `Permissions-Policy`, `Cache-Control: no-store` sur l’API. Mêmes en-têtes dans `vercel.json`. |
| CORS | Limité à `PUBLIC_APP_URL` (+ `ALLOWED_ORIGINS`), au lieu de toutes les origines. |
| Fichiers | Photos et pièces d’identité validées par **signature binaire** (PNG/JPEG/WebP), servies avec une CSP `sandbox` ; pièces KYC hors du dossier public, en `0600`, effacées à la suppression du compte. Corps de requête limités par route. |
| Vie privée | Les autres membres ne voient plus la date de naissance exacte ni les préférences de recherche ; les profils suspendus disparaissent de la découverte et ne peuvent plus être likés ni contactés ; le mode incognito est réellement réservé à Platinum. |
| Back-office | Rôles appliqués côté serveur : *support* (consultation, suivi des rencontres), *moderator* (+ modération, KYC, audit), *superadmin* (+ offres, diffusion, suppression, tirage, équipe). Chaque consultation de dossier KYC est tracée dans le journal d’audit ; impossible de supprimer le dernier super administrateur. |
| Production | `AUTH_SECRET` obligatoire sur Vercel ; sans `ADMIN_PASSWORD`, le mot de passe admin initial est aléatoire (affiché une fois dans les logs) au lieu d’une valeur connue. |
| Compte | Suppression du compte confirmée par mot de passe. |

## Déploiement

Prérequis : Node.js 22+, une base PostgreSQL accessible, un domaine HTTPS public et les variables `SEBPAY_*`, `PUBLIC_APP_URL`, `DATABASE_URL`, `AUTH_SECRET`, `ADMIN_PASSWORD`.

### Render

Le fichier `render.yaml` décrit le service web (build Vite + API Express). Après la création du Blueprint, renseignez les secrets dans le dashboard Render :

- `DATABASE_URL` (Supabase Session pooler, port 5432) ;
- `SEBPAY_PUBLIC_KEY` et `SEBPAY_SECRET_KEY` ;
- `PUBLIC_APP_URL` avec l'URL HTTPS Render (ou le domaine personnalisé) ;
- `ADMIN_PASSWORD` avec un mot de passe fort.

Le schéma est appliqué automatiquement au démarrage (`initDb()`), puis le seed de démonstration s'exécute si la base est vide. Vérifiez `https://votre-service.onrender.com/api/health`.

Le disque Render gratuit est éphémère : les photos uploadées, les pièces KYC et `data/secret.key` peuvent disparaître lors d'un redéploiement. Pour la production, montez un disque persistant ou utilisez un stockage objet, et fixez `AUTH_SECRET`.

### Docker

```bash
docker build -t sankofa .
docker run --rm -p 4000:4000 --env-file .env.local sankofa
```

L'image finale ne contient ni `.env.local` ni secrets : fournissez-les au runtime. `NODE_ENV=production` est défini dans l'image, donc `PUBLIC_APP_URL` est obligatoire.

### Railway / Heroku

Un `Procfile` est fourni (`web: node server/index.js`). Configurez les mêmes variables, puis lancez `npm run build` dans la commande de build.

### Après le premier déploiement

1. Déclarez l'URL de webhook dans le dashboard SebPay.
2. Effectuez un paiement test avec des clés `test`, vérifiez l'activation et l'historique.
3. Basculez sur les clés `live` uniquement après validation.
4. Changez le mot de passe admin initial depuis **Administrateurs**.
5. Vérifiez que `PUBLIC_APP_URL` correspond exactement à l'URL publique (schéma et domaine).

## Limites assumées (démonstration)

- Le paiement Mobile Money dépend de SebPay et de la disponibilité des opérateurs. Les clés `live` traitent de vrais débits ; aucun remboursement automatisé n'est implémenté.
- Pas de reconduction automatique : chaque mois est acheté séparément. Un abonnement arrivé à échéance repasse en formule Standard.
- Le webhook exige une URL HTTPS publique et une réponse en moins de 10 secondes ; si SebPay est lent, le serveur répond en erreur et SebPay réessaie (30 s puis 2 min, 3 envois maximum). La page de retour reste le filet de sécurité.
- Les fichiers uploadés et les pièces KYC restent sur le disque local (`server/uploads`, `server/kyc-files`), sans CDN. Sur un hébergeur à disque éphémère, ils sont perdus au redéploiement.
- Le tirage Sankofa est déclenché manuellement depuis le back-office (`POST /api/admin/meets/draw`, 1 à 5 couples, sélection `ORDER BY RANDOM()`). Aucun tirage planifié automatique n’est mis en place dans cette démonstration.
- Pas de Supabase Auth, Storage ni Edge Functions : l'authentification est gérée par Express (scrypt + HMAC) et le serveur se connecte à Postgres avec le rôle `postgres` via `DATABASE_URL`. Ne jamais exposer `SUPABASE_SERVICE_ROLE_KEY` au navigateur (aucun préfixe `VITE_`).
- RLS activée sur toutes les tables sans policy : tout accès passe par l'API. Les fichiers uploadés restent sur le disque local (`server/uploads`), sans CDN ni modération automatique.- La base de démonstration est mono-instance (pas de file d'attente ni de cache distribué).
- Pas d'e-mails transactionnels (vérification, réinitialisation) ; le flux de réinitialisation est simulé.
- Les profils de démonstration répondent via un script côté serveur ; il ne s'agit pas d'un vrai moteur conversationnel.
- Aucune modération automatisée des contenus ; signalement et blocage sont fonctionnels.
- Le back-office utilise une authentification applicative (HMAC, 12 h) sans 2FA ni SSO. La désactivation d’un administrateur prend effet immédiatement, mais un jeton volé reste valable jusqu’à expiration. La création du compte initial repose sur `ADMIN_EMAIL` / `ADMIN_PASSWORD` : changez le mot de passe après la première connexion.
- Les diffusions créent une notification par destinataire dans l’application ; aucun e-mail ni SMS n’est envoyé.

## Crédits

Direction artistique, textes et code originaux. Portraits et photos d'histoires générés par IA pour la démonstration (personnes fictives) ; avatars SVG illustrés en secours pour les nouveaux comptes. Polices Fraunces et Manrope via Google Fonts.
