# Mise en route du système de comptes & classements Arcada (Supabase 100 % gratuit)

Tout le code front-end, la base SQL sécurisée (RLS, RPC, Storage) et l'Edge Function de récupération sont déjà prêts dans le dépôt. Il ne reste que **4 étapes rapides (~5 minutes)** sur votre compte gratuit Supabase pour tout activer en ligne.

---

## Étape 1 — Créer le projet gratuit Supabase
1. Allez sur https://supabase.com et créez un compte gratuit (connexion GitHub possible).
2. Cliquez sur **New project**, choisissez un nom (ex. `arcada`), un mot de passe de base de données et la région **West EU (Paris / Frankfurt)**, puis attendez ~1 minute.

## Étape 2 — Désactiver la confirmation d'e-mail (inscription sans e-mail)
1. Dans votre projet Supabase, ouvrez **Authentication → Providers → Email**.
2. Vérifiez que **Enable Email provider** est activé.
3. **DÉSACTIVEZ** l'option **Confirm email** puis cliquez sur **Save**.
   *(Arcada génère un identifiant interne invisible `<pseudo>@users.arcada.local` : vos joueurs ne saisissent jamais d'e-mail et sont connectés immédiatement !)*

## Étape 3 — Créer toutes les tables, règles de sécurité RLS, RPC et le bucket Avatars
1. Ouvrez **SQL Editor → New query**.
2. Copiez tout le contenu du fichier `supabase/schema.sql` de ce dépôt.
3. Collez-le dans l'éditeur et cliquez sur **Run**.

Cela crée automatiquement :
- `profiles` (pseudo unique insensible à la casse, bio ≤ 160 car., drapeau ISO, avatar sécurisé)
- `games_meta` (les 35 jeux classés + règle chrono croissant pour RC Racing + bornes anti-abus)
- `scores` (écriture directe bloquée par RLS, soumission uniquement via `RPC submit_score`)
- `account_recovery` (table totalement invisible au client, codes hachés en bcrypt via `pgcrypto`)
- Les classements `get_game_leaderboard`, `get_global_leaderboard` (moyenne normalisée `/1000` avec seuil $K = 5$) et `get_total_players`
- Le bucket Storage `avatars` limité côté serveur à `image/png` et `image/jpeg`, `512 Ko` max, avec dossier strictement isolé par utilisateur (`<uid>/avatar.png|jpeg`).

## Étape 4 — Connecter le site GitHub Pages (UNIQUEMENT la clé publique `anon`)
1. Dans Supabase, allez dans **Project Settings → API** (ou **Data API / API Keys**).
2. Copiez :
   - **Project URL** (`https://xxxxxxxx.supabase.co`)
   - **anon / publishable public key** (`eyJ...` ou `sb_publishable_...`)
   - **⚠️ NE COPIEZ JAMAIS la clé `service_role` / `secret` dans GitHub !**
3. Collez uniquement ces deux valeurs publiques dans `config/supabase-config.js` :
   ```js
   window.ARCADA_SUPABASE_CONFIG = {
     url: 'https://VOTRE-PROJET.supabase.co',
     anonKey: 'VOTRE-CLE-PUBLIQUE-ANON'
   };
   ```
4. Faites `git add config/supabase-config.js && git commit -m "Activation Supabase" && git push` : les comptes, profils, avatars et classements mondiaux fonctionnent instantanément sur https://enzo-lamanna.github.io/arcada/ !

---

## Étape 5 (Optionnelle, 2 min) — Activer la réinitialisation par code de secours
Le code de secours est déjà généré et haché dès l'inscription. Pour que l'onglet **CODE SECOURS** puisse réinitialiser un mot de passe oublié côté serveur :
1. Installez la CLI Supabase ou utilisez l'éditeur d'Edge Functions dans le tableau de bord Supabase (**Edge Functions → Deploy a new function → `reset-password`**).
2. Collez le contenu de `supabase/functions/reset-password/index.ts` et déployez-la avec **Verify JWT désactivé** (`--no-verify-jwt`, car l'utilisateur qui a oublié son mot de passe n'est pas connecté).
   *(Les variables `SUPABASE_URL` et `SUPABASE_SERVICE_ROLE_KEY` sont injectées automatiquement côté serveur Supabase sans jamais toucher à GitHub.)*

## Mise à jour des suggestions, des classements et de RC Racing en ligne

Sur une base Arcada déjà à jour (schéma, tchat, suggestions, sécurité V3 et rangs VOID.EXE), appliquer dans cet ordre :

1. [arcada_balance_and_suggestions.sql](supabase/arcada_balance_and_suggestions.sql) pour le quota des suggestions et les seuils.
2. [rc_racing_online.sql](supabase/rc_racing_online.sql) pour les amis, salons et courses RC Racing.
3. Si le propriétaire du classement valide le record historique de bxstien, [restore_bxstien_dino_score.sql](supabase/restore_bxstien_dino_score.sql). Un record déjà supérieur est conservé.

Valider les migrations sur une base de test avant de publier le front-end. Les suggestions utilisent l’heure Europe/Paris. Le compteur quotidien repart à zéro à minuit et le délai de 3 h reste applicable après minuit.

Les courses RC Racing en ligne sont amicales. Le salon choisit un départ commun et synchronise la position des voitures. Les voitures des autres joueurs s’affichent sans collision et les chronos n’alimentent pas le classement public.

Les classements solo continuent d’utiliser les sessions signées V3 et les contrôles serveur sur les scores. La simulation reste dans le navigateur, où une extension peut intervenir. Une validation complète du résultat demanderait une simulation serveur ou des replays vérifiables.
