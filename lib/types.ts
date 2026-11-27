// Tous les montants FCFA sont des entiers stricts (bigint-safe en JS number, XOF n'a pas de sous-unité).

export type IncomeCategory = "salaire" | "independant" | "locatif" | "pension" | "autre";

export interface Income {
  id: string;
  label: string;
  category: IncomeCategory;
  netMonthlyAmount: number; // FCFA
  isRegular: boolean;
}

export type AssetCategory = "liquide" | "immobilise_usage" | "productif" | "creance_bloquee";

export interface Asset {
  id: string;
  label: string;
  category: AssetCategory;
  subtype?: string;
  valuationAmount: number; // FCFA
  valuationDate: string; // ISO date
  annualDepreciationRate: number; // ex 0.10
  liquidityDiscountRate: number; // ex 0.15
  isEmergencyReachable48h: boolean;
  notes?: string;
}

export type LiabilityCategory = "credit" | "dette_personnelle" | "engagement_ferme";

export interface Liability {
  id: string;
  label: string;
  category: LiabilityCategory;
  principalRemaining: number; // FCFA, capital restant dû uniquement
  asOfDate: string;
  loanId?: string;
}

export type RateType = "fixe" | "variable";

export interface Loan {
  id: string;
  label: string;
  initialAmount: number;
  principalRemaining: number;
  nominalRate: number; // annuel, ex 0.085
  tegRate: number; // annuel
  rateType: RateType;
  initialDurationMonths: number;
  remainingDurationMonths: number;
  monthlyPayment: number;
  borrowerInsuranceMonthly: number;
  originationFees: number;
  earlyRepaymentPenaltyRate: number; // IRA, ex 0.03
  startDate: string;
}

export type FixedCommitmentCategory = "loyer" | "soutien_familial" | "scolarite" | "autre";

export interface FixedCommitment {
  id: string;
  label: string;
  category: FixedCommitmentCategory;
  monthlyAmount: number;
}

export type BudgetCategory =
  | "logement"
  | "alimentation"
  | "eau_electricite"
  | "transport_carburant"
  | "scolarite"
  | "sante"
  | "assurances"
  | "soutien_familial"
  | "dimes_dons"
  | "abonnements"
  | "loisirs"
  | "remboursements_credits"
  | "investissements"
  | "imprevus";

export interface BudgetLine {
  id: string;
  period: string; // "YYYY-MM-01"
  category: BudgetCategory;
  plannedAmount: number;
  actualAmount: number;
}

export type SavingsPocketCategory =
  | "urgence"
  | "precaution"
  | "scolarite"
  | "famille"
  | "projets"
  | "investissement"
  | "retraite";

export interface SavingsPocket {
  id: string;
  label: string;
  category: SavingsPocketCategory;
  targetAmount: number;
  currentAmount: number;
  monthlyContribution: number;
  targetDate?: string;
}

export type InvestmentProjectType =
  | "immobilier_locatif"
  | "terrain_nu"
  | "construction"
  | "commerce"
  | "transport_vtc"
  | "numerique"
  | "placement_financier"
  | "formation";

export interface RentalInvestmentParams {
  purchasePrice: number;
  acquisitionFeesRate: number; // frais d'acquisition, % du prix
  monthlyRentGross: number;
  vacancyRate: number; // % de vacance locative annuelle
  managementFeesRate: number; // % des loyers
  majorWorksProvisionRate: number; // % des loyers, provision gros travaux
  nonRecoverableChargesMonthly: number;
  annualPropertyTax: number; // impôts fonciers
  propertyTaxRate?: number; // si paramétré en %, sinon montant fixe ci-dessus
}

export interface VtcInvestmentParams {
  vehiclePrice: number;
  downtimeDaysPerMonth: number;
  dailyRevenueGross: number;
  maintenanceCostMonthly: number;
  driverSalaryMonthly: number;
  insuranceMonthly: number;
  platformCommissionRate: number; // % du CA
  contingencyProvisionRate: number; // % du CA
}

export interface InvestmentProject {
  id: string;
  label: string;
  projectType: InvestmentProjectType;
  financingMode: "cash" | "credit" | "mixte";
  inputParams: Record<string, number | string | boolean>;
  linkedLoanId?: string;
}

export type DecisionTargetMetric =
  | "epargne_mensuelle"
  | "patrimoine_net"
  | "remboursement_anticipe"
  | "autre";

export interface DecisionReview {
  date: string;
  observedValue: number;
  note?: string;
}

export interface Decision {
  id: string;
  decidedAt: string;
  title: string;
  justification?: string;
  targetMetric: DecisionTargetMetric;
  targetValue: number;
  reviewHistory: DecisionReview[];
}

export interface TaxRate {
  country: string;
  revenueType: string;
  investmentType?: string;
  rate: number;
  source: string;
  validFrom: string;
  validTo?: string;
}

export interface FinancialProfile {
  incomes: Income[];
  assets: Asset[];
  liabilities: Liability[];
  loans: Loan[];
  fixedCommitments: FixedCommitment[];
}

export type ReliabilityBadge = "complete" | "partielle" | "insuffisante";

export interface HealthScoreDetail {
  label: string;
  pointsLost: number;
  reason: string;
}

export interface HealthScoreResult {
  total: number; // /100
  solvabilite: number; // /30
  liquidite: number; // /25
  epargne: number; // /25
  resilience: number; // /20
  reliability: ReliabilityBadge;
  details: HealthScoreDetail[];
}

export interface NetWorthResult {
  totalActifsLiquides: number;
  totalActifsImmobilises: number;
  totalActifsProductifs: number;
  totalCreancesBloquees: number;
  totalActifsBruts: number;
  totalActifsValeurRealisation: number; // après décote de liquidité
  totalPassifs: number;
  patrimoineNet: number;
  patrimoineNetRealisable: number;
  liquiditeImmediate: number; // actifs liquides sous 48h uniquement
}
