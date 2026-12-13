# GEMINI.md — RÈGLES & ARCHITECTURE ARCADA
- Site : Arcada (`Enzo-LAMANNA/arcada`), GitHub Pages statique (HTML5/CSS3/JS Vanilla, zéro bundler) + Supabase (`https://gdbbytcliagphquojiyl.supabase.co`).
- Admin principal : `Intakk_II` (étoile multicolore). Badges spéciaux pixel art (insensibles à la casse, affichés partout) : `bxstien` (Collaborateur), `larpmanna` (Tryharder). Joueurs notables : `BBT`, `Sigfus`, `zebi`, `Hello_world`.
- Fichiers clés : `index.html`, `styles.css`, `leaderboard.html`, `profile.html`, `online.html`, `boutique.html`, `suggestions.html`, `succes.html`, `js/arcada-auth.js`, `js/ranks.js`, `js/achievements.js`, `js/chat.js`, `js/pixel-icons.js`, `games/common.js`, `games/common.css`, `games/duo.html`, `games/<slug>/index.html`, `supabase/*.sql`.
- Vague 1A (implémentée) :
  - `supabase/vague1a_migration.sql` : sauvegarde `scores_backup`, unicité `LOWER(username)`, colonne `profiles.arcoins` (défaut 0, lecture publique, écriture client bloquée), suggestions 3h / max 3/jour RAZ 00h00 (`Europe/Paris`), VOID.EXE 25/25 1er ex-aequo, corrections scores (`zebi` → 0, `bxstien` Dino → 6 862, `BBT` Dino → 4 780, `turbo-dash` → 67, `platformer` → 0).
  - Session persistante Supabase (`persistSession`, `autoRefreshToken`, `localStorage`, refresh fond 15 min + focus/online), compteur Arcoins pixel art + infobulle navbar/profil, cache local classements 30 s (invalidé immédiatement si record battu) + mention `Ctrl + F5`, synchro temps réel `best_score` (correctif throttle `games/common.js` + `dino-runner`, `piano-tiles`, `rc-racing`, `platformer`), toast « Nouveau Record ! » et indicateur de sauvegarde fin de partie.
- Règles absolues :
  1. Rendu 100 % Pixel Art 16-bit (`image-rendering: pixelated`, `imageSmoothingEnabled = false`, zéro primitive vectorielle lisse).
  2. Zéro émoji partout sur le site (uniquement des icônes/sprites pixel art).
  3. Boucle de jeu à delta-time fixe (60 FPS constants) et zéro fuite mémoire.
  4. Ne jamais supprimer les comptes, trophées ou scores existants (sauf demande explicite).
  5. Ciblage strict : lis uniquement les fichiers nécessaires à la demande, ne scanne pas tout le dépôt, applique directement sans long résumé et mets à jour ce fichier `GEMINI.md` à chaque ajout.
