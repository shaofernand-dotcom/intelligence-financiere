# Intelligence Financière

Application d'aide à la décision et d'arbitrage patrimonial pour la zone UEMOA (Côte d'Ivoire), en Franc CFA (XOF).

## ⚠️ Node.js non disponible dans l'environnement de génération

Ce projet a été généré entièrement (code, tests, schéma SQL) sans pouvoir exécuter `npm install`, `npm test` ni
`npm run build` localement : **Node.js n'est pas installé sur la machine utilisée pour la génération**. Avant toute
utilisation réelle, il est impératif d'exécuter ces commandes dans un environnement disposant de Node.js 18+
(GitHub Codespaces, StackBlitz, votre poste une fois Node installé, etc.) et de corriger toute erreur de
compilation ou de test résiduelle.

## Démarrage rapide

### Option A — GitHub Codespaces
1. Poussez ce dossier dans un dépôt GitHub.
2. Ouvrez-le dans un Codespace (bouton **Code → Codespaces → Create codespace**).
3. Dans le terminal du Codespace :
   ```bash
   npm install
   npm run typecheck
   npm test
   npm run build
   npm run dev
   ```
4. Ouvrez l'URL de prévisualisation exposée par Codespaces sur le port 3000.

### Option B — StackBlitz
1. Allez sur https://stackblitz.com/ → **Import from GitHub** (après avoir poussé le dossier sur GitHub), ou
   glissez-déposez le dossier dans un projet Node vide.
2. StackBlitz installe les dépendances automatiquement. Lancez ensuite :
   ```bash
   npm test
   npm run build
   ```

### Option C — Poste local avec Node.js installé
```bash
npm install
npm run dev
```
Puis ouvrez http://localhost:3000.

## Mode Local / Démo (par défaut)

Sans aucune configuration, l'application fonctionne à 100% avec :
- Stockage persistant via `localStorage` + Zustand (`lib/store.ts`).
- Un jeu de données réaliste préchargé **« Cadre Abidjan »** (`lib/demoData.ts`).
- Un Conseiller IA basé sur un moteur de règles expertes déterministe (`lib/advisorFallback.ts`) si
  `ANTHROPIC_API_KEY` n'est pas renseignée.

## Mode Production (Supabase)

Renseignez dans `.env.local` (copiez `.env.example`) :
```
NEXT_PUBLIC_SUPABASE_URL=...
NEXT_PUBLIC_SUPABASE_ANON_KEY=...
ANTHROPIC_API_KEY=...   # optionnel — sinon le moteur de repli est utilisé
```
Puis appliquez `supabase/schema.sql` (RLS activée sur toutes les tables) dans votre projet Supabase
(SQL Editor, ou `supabase db push` si vous utilisez la CLI).

L'application bascule **automatiquement** en mode Production dès que les deux variables Supabase sont présentes
(`lib/supabase.ts`).

## Architecture

- `lib/financialEngine.ts` — **unique source de vérité mathématique**. Fonctions pures et déterministes,
  montants FCFA en entiers stricts, calculs intermédiaires via `decimal.js`, arrondi uniquement à l'affichage final.
- `lib/__tests__/financialEngine.test.ts` — suite Vitest couvrant notamment taux 0%, durée 0, montants négatifs
  et données manquantes.
- `lib/store.ts` — état global Zustand persistant (localStorage).
- `lib/demoData.ts` — jeu de données « Cadre Abidjan ».
- `lib/fiscalConfig.ts` — configuration fiscale paramétrable (jamais de taux codé en dur dans le moteur).
- `app/api/advisor/route.ts` — route serveur sécurisée pour le Conseiller IA (jamais d'appel LLM côté client).
- `app/*` — les 7 modules fonctionnels (Profil, Budget, Crédit, Investissement, Conseiller IA, Journal, Projections).
- `supabase/schema.sql` — schéma PostgreSQL complet avec Row Level Security sur toutes les tables utilisateur.

## Modules

1. **Profil, Bilan Patrimonial & Score de Santé** — `/profil`
2. **Budget, Flux & Poches d'épargne** — `/budget`
3. **Ingénierie & Simulation de Crédit** — `/credit`
4. **Simulateur d'Investissement & Levier Bancaire** — `/investissement`
5. **Conseiller Financier IA** — `/conseiller`
6. **Historique & Performance des Décisions** — `/journal`
7. **Projections Long Terme & Exports** — `/projections` (tableau de bord synthétique sur `/`)

## Tests

```bash
npm test
```
Couvre notamment : taux 0%, durée de crédit 0, montants négatifs (rejetés par des gardes explicites), et
données manquantes (revenus/budget absents → scores et ratios à 0 ou badge « insuffisante », jamais de crash).
Inclut aussi une régression dédiée pour `scaleFCFA` (bug d'imprécision flottante corrigé dans le comparateur
de scénarios d'investissement : `90000 * 1.15` ≠ un entier en JS natif).

## Classeur Excel autonome (generate_excel.py)

En plus de l'application web, un classeur Excel **entièrement autonome** (sans Supabase ni API IA) est
généré par un script Python, avec les mêmes règles financières que `lib/financialEngine.ts` et le même
profil démo « Cadre Abidjan » que `lib/demoData.ts`, sous forme de **formules Excel dynamiques** (PMT, NPV,
IRR, SUMIFS, INDEX, IFERROR...) — jamais de résultats pré-calculés collés en dur.

```bash
pip install -r requirements.txt
python generate_excel.py
pytest tests/
```

Produit `Intelligence_Financiere_UEMOA.xlsx` (7 onglets : Tableau de Bord, Bilan Patrimonial, Budget & Flux
UEMOA, Poches d'Épargne, Simulateur de Crédit, Simulateur d'Investissement, Projections & Décisions).

**Important** : `openpyxl` n'évalue jamais les formules qu'il écrit. `python generate_excel.py` produit un
fichier dont les cellules de formule ne montrent un résultat qu'une fois **ouvert dans Microsoft Excel ou
LibreOffice Calc** (le classeur est configuré pour tout recalculer automatiquement à l'ouverture). Les tests
`pytest tests/test_generate_excel.py` vérifient donc la structure, les formules et les données d'entrée —
jamais un résultat chiffré, qui nécessite une vérification manuelle dans Excel.

Cellules jaune pâle = modifiables par l'utilisateur ; cellules vert pâle = calculées par formule.
