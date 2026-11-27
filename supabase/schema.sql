-- ============================================================================
-- INTELLIGENCE FINANCIÈRE — Schéma Supabase (PostgreSQL)
-- Zone UEMOA / Côte d'Ivoire — Devise XOF (Franc CFA BCEAO)
-- Toutes les tables sont protégées par Row Level Security (RLS) : chaque
-- utilisateur ne voit et ne modifie que ses propres données (auth.uid()).
-- ============================================================================

create extension if not exists "uuid-ossp";

-- ----------------------------------------------------------------------------
-- 1. PROFIL
-- ----------------------------------------------------------------------------
create table if not exists profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text,
  country text not null default 'CI',
  currency text not null default 'XOF',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ----------------------------------------------------------------------------
-- 2. REVENUS
-- ----------------------------------------------------------------------------
create table if not exists incomes (
  id uuid primary key default uuid_generate_v4(),
  user_id uuid not null references auth.users(id) on delete cascade,
  label text not null,
  category text not null check (category in ('salaire','independant','locatif','pension','autre')),
  net_monthly_amount bigint not null check (net_monthly_amount >= 0), -- FCFA entiers
  is_regular boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ----------------------------------------------------------------------------
-- 3. ACTIFS (patrimoine) — liquides / immobilisés (usage) / productifs
-- ----------------------------------------------------------------------------
create table if not exists assets (
  id uuid primary key default uuid_generate_v4(),
  user_id uuid not null references auth.users(id) on delete cascade,
  label text not null,
  category text not null check (category in ('liquide','immobilise_usage','productif','creance_bloquee')),
  subtype text, -- ex: 'compte_courant','residence_principale','terrain_nu','vehicule','immobilier_locatif','parts_entreprise','placement'
  valuation_amount bigint not null check (valuation_amount >= 0),
  valuation_date date not null,
  annual_depreciation_rate numeric(6,4) not null default 0, -- ex 0.10 = -10%/an (véhicules)
  liquidity_discount_rate numeric(6,4) not null default 0,  -- ex 0.15 = -15% décote réalisation rapide
  is_emergency_reachable_48h boolean not null default false,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ----------------------------------------------------------------------------
-- 4. PASSIFS RÉELS — uniquement capital restant dû + dettes exigibles fermes
--    (jamais les loyers futurs ni la scolarité prévisionnelle)
-- ----------------------------------------------------------------------------
create table if not exists liabilities (
  id uuid primary key default uuid_generate_v4(),
  user_id uuid not null references auth.users(id) on delete cascade,
  label text not null,
  category text not null check (category in ('credit','dette_personnelle','engagement_ferme')),
  principal_remaining bigint not null check (principal_remaining >= 0),
  as_of_date date not null,
  loan_id uuid, -- FK ajoutée plus bas (alter table) une fois la table loans créée
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ----------------------------------------------------------------------------
-- 5. CRÉDITS — paramètres complets pour simulation (Module 3)
-- ----------------------------------------------------------------------------
create table if not exists loans (
  id uuid primary key default uuid_generate_v4(),
  user_id uuid not null references auth.users(id) on delete cascade,
  label text not null,
  initial_amount bigint not null check (initial_amount >= 0),
  principal_remaining bigint not null check (principal_remaining >= 0),
  nominal_rate numeric(7,5) not null,          -- taux nominal annuel, ex 0.08500
  teg_rate numeric(7,5) not null,              -- taux effectif global annuel
  rate_type text not null check (rate_type in ('fixe','variable')),
  initial_duration_months int not null check (initial_duration_months > 0),
  remaining_duration_months int not null check (remaining_duration_months >= 0),
  monthly_payment bigint not null check (monthly_payment >= 0),
  borrower_insurance_monthly bigint not null default 0,
  origination_fees bigint not null default 0,
  early_repayment_penalty_rate numeric(6,4) not null default 0, -- IRA, ex 0.03 = 3%
  start_date date not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table liabilities
  drop constraint if exists liabilities_loan_id_fkey,
  add constraint liabilities_loan_id_fkey foreign key (loan_id) references loans(id) on delete set null;

-- ----------------------------------------------------------------------------
-- 6. ENGAGEMENTS FIXES RÉCURRENTS (loyer, soutien familial...) — jamais au passif
-- ----------------------------------------------------------------------------
create table if not exists fixed_commitments (
  id uuid primary key default uuid_generate_v4(),
  user_id uuid not null references auth.users(id) on delete cascade,
  label text not null,
  category text not null check (category in ('loyer','soutien_familial','scolarite','autre')),
  monthly_amount bigint not null check (monthly_amount >= 0),
  created_at timestamptz not null default now()
);

-- ----------------------------------------------------------------------------
-- 7. BUDGET — catégories UEMOA, prévisionnel vs réalisé
-- ----------------------------------------------------------------------------
create table if not exists budget_lines (
  id uuid primary key default uuid_generate_v4(),
  user_id uuid not null references auth.users(id) on delete cascade,
  period date not null, -- premier jour du mois
  category text not null check (category in (
    'logement','alimentation','eau_electricite','transport_carburant','scolarite',
    'sante','assurances','soutien_familial','dimes_dons','abonnements','loisirs',
    'remboursements_credits','investissements','imprevus'
  )),
  planned_amount bigint not null default 0,
  actual_amount bigint not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, period, category)
);

-- ----------------------------------------------------------------------------
-- 8. POCHES D'ÉPARGNE
-- ----------------------------------------------------------------------------
create table if not exists savings_pockets (
  id uuid primary key default uuid_generate_v4(),
  user_id uuid not null references auth.users(id) on delete cascade,
  label text not null,
  category text not null check (category in ('urgence','precaution','scolarite','famille','projets','investissement','retraite')),
  target_amount bigint not null check (target_amount >= 0),
  current_amount bigint not null default 0,
  monthly_contribution bigint not null default 0,
  target_date date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ----------------------------------------------------------------------------
-- 9. PROJETS D'INVESTISSEMENT (Module 4)
-- ----------------------------------------------------------------------------
create table if not exists investment_projects (
  id uuid primary key default uuid_generate_v4(),
  user_id uuid not null references auth.users(id) on delete cascade,
  label text not null,
  project_type text not null check (project_type in (
    'immobilier_locatif','terrain_nu','construction','commerce','transport_vtc','numerique','placement_financier','formation'
  )),
  input_params jsonb not null default '{}'::jsonb, -- paramètres spécifiques au type (coûts cachés inclus)
  financing_mode text not null check (financing_mode in ('cash','credit','mixte')),
  linked_loan_id uuid references loans(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ----------------------------------------------------------------------------
-- 10. JOURNAL PATRIMONIAL — décisions suivies dans le temps (Module 6)
-- ----------------------------------------------------------------------------
create table if not exists decisions_log (
  id uuid primary key default uuid_generate_v4(),
  user_id uuid not null references auth.users(id) on delete cascade,
  decided_at date not null,
  title text not null,
  justification text,
  target_metric text not null check (target_metric in ('epargne_mensuelle','patrimoine_net','remboursement_anticipe','autre')),
  target_value bigint not null,
  review_history jsonb not null default '[]'::jsonb, -- [{date, observed_value, note}]
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ----------------------------------------------------------------------------
-- 11. CONFIGURATION FISCALE — paramétrable par pays / type de revenu / placement
-- ----------------------------------------------------------------------------
create table if not exists tax_config (
  id uuid primary key default uuid_generate_v4(),
  country text not null default 'CI',
  revenue_type text not null, -- 'salaire','locatif','plus_value_mobiliere','dividendes','bic'
  investment_type text,       -- 'brvm','immobilier','fcp', etc. (nullable si non applicable)
  rate numeric(6,4) not null,
  source text not null,       -- référence officielle (ex: "DGI Côte d'Ivoire — CGI Art. ...")
  valid_from date not null,
  valid_to date,
  created_at timestamptz not null default now()
);

-- ----------------------------------------------------------------------------
-- 12. SNAPSHOTS DE SCORE / PROJECTIONS (historisation, Module 7)
-- ----------------------------------------------------------------------------
create table if not exists net_worth_snapshots (
  id uuid primary key default uuid_generate_v4(),
  user_id uuid not null references auth.users(id) on delete cascade,
  snapshot_date date not null,
  total_assets bigint not null,
  total_liabilities bigint not null,
  net_worth bigint not null,
  health_score int,
  created_at timestamptz not null default now(),
  unique (user_id, snapshot_date)
);

-- ============================================================================
-- ROW LEVEL SECURITY
-- ============================================================================
alter table profiles enable row level security;
alter table incomes enable row level security;
alter table assets enable row level security;
alter table liabilities enable row level security;
alter table loans enable row level security;
alter table fixed_commitments enable row level security;
alter table budget_lines enable row level security;
alter table savings_pockets enable row level security;
alter table investment_projects enable row level security;
alter table decisions_log enable row level security;
alter table net_worth_snapshots enable row level security;
-- tax_config est une table de référence partagée en lecture, non liée à un utilisateur.
alter table tax_config enable row level security;

create policy "profiles_self" on profiles
  for all using (auth.uid() = id) with check (auth.uid() = id);

create policy "incomes_owner" on incomes
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "assets_owner" on assets
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "liabilities_owner" on liabilities
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "loans_owner" on loans
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "fixed_commitments_owner" on fixed_commitments
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "budget_lines_owner" on budget_lines
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "savings_pockets_owner" on savings_pockets
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "investment_projects_owner" on investment_projects
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "decisions_log_owner" on decisions_log
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "net_worth_snapshots_owner" on net_worth_snapshots
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "tax_config_read_all" on tax_config
  for select using (true);
-- Écriture réservée au rôle service (migrations), aucune policy insert/update/delete pour les utilisateurs.

-- ----------------------------------------------------------------------------
-- Seed fiscal minimal — Côte d'Ivoire (à confirmer / mettre à jour selon DGI)
-- ----------------------------------------------------------------------------
insert into tax_config (country, revenue_type, investment_type, rate, source, valid_from) values
  ('CI', 'salaire', null, 0.00, 'Estimation avant impôts — barème progressif ITS à confirmer', '2024-01-01'),
  ('CI', 'locatif', 'immobilier', 0.10, 'CGI Côte d''Ivoire — Impôt sur le revenu foncier (estimation) — à confirmer', '2024-01-01'),
  ('CI', 'plus_value_mobiliere', 'brvm', 0.00, 'BRVM — exonération plus-values résidents UEMOA (estimation) — à confirmer', '2024-01-01'),
  ('CI', 'dividendes', 'brvm', 0.10, 'IRVM Côte d''Ivoire (estimation) — à confirmer', '2024-01-01')
on conflict do nothing;
