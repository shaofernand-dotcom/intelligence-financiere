import { v4 as uuid } from "uuid";
import type {
  Asset,
  BudgetLine,
  Decision,
  FixedCommitment,
  Income,
  InvestmentProject,
  Liability,
  Loan,
  SavingsPocket,
} from "./types";

/**
 * Jeu de données de démonstration "Cadre Abidjan" — profil réaliste préchargé
 * permettant de tester 100% de l'application sans aucune configuration.
 */

const today = new Date();
const currentMonth = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-01`;
const twoYearsAgo = new Date(today);
twoYearsAgo.setFullYear(twoYearsAgo.getFullYear() - 2);
const sixMonthsAgo = new Date(today);
sixMonthsAgo.setMonth(sixMonthsAgo.getMonth() - 6);
const fourteenMonthsAgo = new Date(today);
fourteenMonthsAgo.setMonth(fourteenMonthsAgo.getMonth() - 14);

export const demoIncomes: Income[] = [
  { id: uuid(), label: "Salaire net — Cadre entreprise", category: "salaire", netMonthlyAmount: 950_000, isRegular: true },
  { id: uuid(), label: "Revenu locatif — Studio Cocody", category: "locatif", netMonthlyAmount: 120_000, isRegular: true },
  { id: uuid(), label: "Mission conseil ponctuelle", category: "independant", netMonthlyAmount: 150_000, isRegular: false },
];

export const demoAssets: Asset[] = [
  {
    id: uuid(),
    label: "Compte courant NSIA Banque",
    category: "liquide",
    subtype: "compte_courant",
    valuationAmount: 850_000,
    valuationDate: sixMonthsAgo.toISOString().slice(0, 10),
    annualDepreciationRate: 0,
    liquidityDiscountRate: 0,
    isEmergencyReachable48h: true,
  },
  {
    id: uuid(),
    label: "Épargne disponible — Fonds d'urgence",
    category: "liquide",
    subtype: "epargne",
    valuationAmount: 1_200_000,
    valuationDate: sixMonthsAgo.toISOString().slice(0, 10),
    annualDepreciationRate: 0,
    liquidityDiscountRate: 0,
    isEmergencyReachable48h: true,
  },
  {
    id: uuid(),
    label: "Tontine mensuelle (non perçue ce mois)",
    category: "creance_bloquee",
    subtype: "tontine",
    valuationAmount: 300_000,
    valuationDate: sixMonthsAgo.toISOString().slice(0, 10),
    annualDepreciationRate: 0,
    liquidityDiscountRate: 0,
    isEmergencyReachable48h: false,
    notes: "Créance / épargne bloquée — ne compte pas comme liquidité immédiate.",
  },
  {
    id: uuid(),
    label: "Résidence principale — Villa Cocody",
    category: "immobilise_usage",
    subtype: "residence_principale",
    valuationAmount: 45_000_000,
    valuationDate: fourteenMonthsAgo.toISOString().slice(0, 10), // > 12 mois → alerte fraîcheur
    annualDepreciationRate: 0,
    liquidityDiscountRate: 0.15,
    isEmergencyReachable48h: false,
  },
  {
    id: uuid(),
    label: "Véhicule personnel — SUV",
    category: "immobilise_usage",
    subtype: "vehicule",
    valuationAmount: 12_000_000,
    valuationDate: twoYearsAgo.toISOString().slice(0, 10),
    annualDepreciationRate: 0.15,
    liquidityDiscountRate: 0.2,
    isEmergencyReachable48h: false,
  },
  {
    id: uuid(),
    label: "Studio locatif — Cocody Angré",
    category: "productif",
    subtype: "immobilier_locatif",
    valuationAmount: 18_000_000,
    valuationDate: sixMonthsAgo.toISOString().slice(0, 10),
    annualDepreciationRate: 0,
    liquidityDiscountRate: 0.1,
    isEmergencyReachable48h: false,
  },
  {
    id: uuid(),
    label: "Portefeuille actions BRVM",
    category: "productif",
    subtype: "placement",
    valuationAmount: 2_500_000,
    valuationDate: sixMonthsAgo.toISOString().slice(0, 10),
    annualDepreciationRate: 0,
    liquidityDiscountRate: 0.05,
    isEmergencyReachable48h: false,
  },
];

export const demoLoans: Loan[] = [
  {
    id: uuid(),
    label: "Crédit immobilier — Villa Cocody",
    initialAmount: 35_000_000,
    principalRemaining: 28_500_000,
    nominalRate: 0.072,
    tegRate: 0.0785,
    rateType: "fixe",
    initialDurationMonths: 240,
    remainingDurationMonths: 192,
    monthlyPayment: 268_000,
    borrowerInsuranceMonthly: 14_500,
    originationFees: 350_000,
    earlyRepaymentPenaltyRate: 0.03,
    startDate: twoYearsAgo.toISOString().slice(0, 10),
  },
  {
    id: uuid(),
    label: "Crédit auto — SUV",
    initialAmount: 12_000_000,
    principalRemaining: 6_800_000,
    nominalRate: 0.085,
    tegRate: 0.092,
    rateType: "fixe",
    initialDurationMonths: 60,
    remainingDurationMonths: 36,
    monthlyPayment: 205_000,
    borrowerInsuranceMonthly: 5_000,
    originationFees: 80_000,
    earlyRepaymentPenaltyRate: 0.03,
    startDate: twoYearsAgo.toISOString().slice(0, 10),
  },
];

export const demoLiabilities: Liability[] = demoLoans.map((loan) => ({
  id: uuid(),
  label: loan.label,
  category: "credit",
  principalRemaining: loan.principalRemaining,
  asOfDate: today.toISOString().slice(0, 10),
  loanId: loan.id,
}));

export const demoFixedCommitments: FixedCommitment[] = [
  { id: uuid(), label: "Soutien familial mensuel", category: "soutien_familial", monthlyAmount: 80_000 },
  { id: uuid(), label: "Scolarité des enfants (mensualisée)", category: "scolarite", monthlyAmount: 60_000 },
];

export const demoBudgetLines: BudgetLine[] = [
  { id: uuid(), period: currentMonth, category: "logement", plannedAmount: 50_000, actualAmount: 48_000 },
  { id: uuid(), period: currentMonth, category: "alimentation", plannedAmount: 180_000, actualAmount: 205_000 },
  { id: uuid(), period: currentMonth, category: "eau_electricite", plannedAmount: 45_000, actualAmount: 52_000 },
  { id: uuid(), period: currentMonth, category: "transport_carburant", plannedAmount: 90_000, actualAmount: 85_000 },
  { id: uuid(), period: currentMonth, category: "scolarite", plannedAmount: 60_000, actualAmount: 60_000 },
  { id: uuid(), period: currentMonth, category: "sante", plannedAmount: 30_000, actualAmount: 15_000 },
  { id: uuid(), period: currentMonth, category: "assurances", plannedAmount: 25_000, actualAmount: 25_000 },
  { id: uuid(), period: currentMonth, category: "soutien_familial", plannedAmount: 80_000, actualAmount: 80_000 },
  { id: uuid(), period: currentMonth, category: "dimes_dons", plannedAmount: 40_000, actualAmount: 40_000 },
  { id: uuid(), period: currentMonth, category: "abonnements", plannedAmount: 20_000, actualAmount: 22_000 },
  { id: uuid(), period: currentMonth, category: "loisirs", plannedAmount: 50_000, actualAmount: 70_000 },
  { id: uuid(), period: currentMonth, category: "remboursements_credits", plannedAmount: 473_000, actualAmount: 473_000 },
  { id: uuid(), period: currentMonth, category: "investissements", plannedAmount: 150_000, actualAmount: 100_000 },
  { id: uuid(), period: currentMonth, category: "imprevus", plannedAmount: 30_000, actualAmount: 45_000 },
];

export const demoSavingsPockets: SavingsPocket[] = [
  { id: uuid(), label: "Fonds d'urgence", category: "urgence", targetAmount: 3_000_000, currentAmount: 1_200_000, monthlyContribution: 100_000 },
  { id: uuid(), label: "Précaution santé", category: "precaution", targetAmount: 1_000_000, currentAmount: 400_000, monthlyContribution: 30_000 },
  { id: uuid(), label: "Rentrée scolaire", category: "scolarite", targetAmount: 900_000, currentAmount: 300_000, monthlyContribution: 50_000, targetDate: `${today.getFullYear()}-09-01` },
  { id: uuid(), label: "Projet immobilier locatif", category: "projets", targetAmount: 5_000_000, currentAmount: 1_500_000, monthlyContribution: 150_000 },
  { id: uuid(), label: "Retraite complémentaire", category: "retraite", targetAmount: 20_000_000, currentAmount: 2_500_000, monthlyContribution: 70_000 },
];

export const demoInvestmentProjects: InvestmentProject[] = [
  {
    id: uuid(),
    label: "Studio locatif additionnel — Angré",
    projectType: "immobilier_locatif",
    financingMode: "credit",
    inputParams: {
      purchasePrice: 22_000_000,
      acquisitionFeesRate: 0.08,
      monthlyRentGross: 180_000,
      vacancyRate: 0.05,
      managementFeesRate: 0.08,
      majorWorksProvisionRate: 0.05,
      nonRecoverableChargesMonthly: 8_000,
      annualPropertyTax: 90_000,
      cashDown: 4_000_000,
      monthlyLoanPayment: 160_000,
    },
  },
  {
    id: uuid(),
    label: "Véhicule VTC",
    projectType: "transport_vtc",
    financingMode: "credit",
    inputParams: {
      vehiclePrice: 9_000_000,
      downtimeDaysPerMonth: 3,
      dailyRevenueGross: 22_000,
      maintenanceCostMonthly: 55_000,
      driverSalaryMonthly: 130_000,
      insuranceMonthly: 18_000,
      platformCommissionRate: 0.15,
      contingencyProvisionRate: 0.05,
      cashDown: 1_500_000,
      monthlyLoanPayment: 180_000,
    },
  },
];

export const demoDecisions: Decision[] = [
  {
    id: uuid(),
    decidedAt: sixMonthsAgo.toISOString().slice(0, 10),
    title: "Porter l'épargne mensuelle à 150 000 FCFA",
    justification: "Reconstituer le fonds d'urgence à 3 mois de charges avant tout nouvel investissement.",
    targetMetric: "epargne_mensuelle",
    targetValue: 150_000,
    reviewHistory: [
      { date: sixMonthsAgo.toISOString().slice(0, 10), observedValue: 100_000, note: "Démarrage progressif." },
      { date: today.toISOString().slice(0, 10), observedValue: 100_000, note: "Écart persistant — dépenses imprévues en hausse." },
    ],
  },
];
