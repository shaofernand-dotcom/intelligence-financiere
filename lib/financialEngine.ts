/**
 * financialEngine.ts — Unique source de vérité mathématique de l'application.
 *
 * Règles impératives :
 *  - Fonctions pures, déterministes, sans effet de bord, sans accès réseau/DOM.
 *  - Les montants FCFA en entrée/sortie publique sont des entiers stricts.
 *  - Les calculs intermédiaires (taux, actualisation) utilisent Decimal.js ;
 *    l'arrondi au FCFA le plus proche (Math.round) n'intervient qu'à la toute
 *    fin, au moment de restituer un résultat destiné à l'affichage.
 *  - Jamais d'opérations flottantes JS non contrôlées sur des montants.
 */

import Decimal from "decimal.js";
import type {
  Asset,
  BudgetCategory,
  BudgetLine,
  Decision,
  FinancialProfile,
  FixedCommitment,
  HealthScoreDetail,
  HealthScoreResult,
  Income,
  Liability,
  Loan,
  NetWorthResult,
  ReliabilityBadge,
  RentalInvestmentParams,
  SavingsPocket,
  TaxRate,
  VtcInvestmentParams,
} from "./types";

Decimal.set({ precision: 28, rounding: Decimal.ROUND_HALF_UP });

// ---------------------------------------------------------------------------
// Primitives
// ---------------------------------------------------------------------------

/** Arrondit au FCFA le plus proche. Seul point d'arrondi monétaire autorisé. */
export function roundFCFA(value: Decimal.Value): number {
  return new Decimal(value).toDecimalPlaces(0, Decimal.ROUND_HALF_UP).toNumber();
}

/**
 * Applique un facteur (ex: variation de scénario ±15%, indexation) à un montant FCFA et
 * renvoie un entier strict. Point d'entrée centralisé obligatoire dès qu'un montant FCFA
 * est multiplié par un pourcentage/taux : évite qu'une imprécision flottante JS
 * (ex: 90 000 * 1.15 = 103 499.99999999999) ne remonte jusqu'à une fonction du moteur
 * qui exige un entier. Ne s'applique jamais à un taux/une VAN/un TRI (non concernés par
 * la contrainte d'entier FCFA).
 */
export function scaleFCFA(amountFCFA: number, multiplier: number): number {
  assertNonNegativeInt(amountFCFA, "amountFCFA");
  assertNonNegative(multiplier, "multiplier");
  return roundFCFA(new Decimal(amountFCFA).times(multiplier));
}

function assertNonNegative(value: number, fieldName: string): void {
  if (!Number.isFinite(value)) {
    throw new RangeError(`${fieldName} doit être un nombre fini (reçu: ${value}).`);
  }
  if (value < 0) {
    throw new RangeError(`${fieldName} ne peut pas être négatif (reçu: ${value}).`);
  }
}

function assertNonNegativeInt(value: number, fieldName: string): void {
  assertNonNegative(value, fieldName);
  if (!Number.isInteger(value)) {
    throw new RangeError(`${fieldName} doit être un entier (FCFA) (reçu: ${value}).`);
  }
}

// ---------------------------------------------------------------------------
// MODULE 1 — Bilan patrimonial (Patrimoine Net = Actifs valorisés - Passifs réels)
// ---------------------------------------------------------------------------

const EMERGENCY_STALE_MONTHS = 12;

/** Valeur actuelle d'un actif après dépréciation annuelle depuis sa date de valorisation. */
export function computeDepreciatedValue(asset: Asset, asOfDate: Date = new Date()): Decimal {
  assertNonNegativeInt(asset.valuationAmount, "valuationAmount");
  assertNonNegative(asset.annualDepreciationRate, "annualDepreciationRate");

  const valuationDate = new Date(asset.valuationDate);
  const msPerYear = 365.25 * 24 * 3600 * 1000;
  const yearsElapsed = Math.max(0, (asOfDate.getTime() - valuationDate.getTime()) / msPerYear);

  if (asset.annualDepreciationRate === 0) {
    return new Decimal(asset.valuationAmount);
  }

  const retentionRate = new Decimal(1).minus(asset.annualDepreciationRate);
  const factor = retentionRate.pow(yearsElapsed);
  return new Decimal(asset.valuationAmount).times(Decimal.max(factor, 0));
}

/** Valeur de réalisation rapide (après décote de liquidité), utilisée pour le patrimoine net réalisable. */
export function computeRealizableValue(asset: Asset, asOfDate: Date = new Date()): Decimal {
  assertNonNegative(asset.liquidityDiscountRate, "liquidityDiscountRate");
  const depreciated = computeDepreciatedValue(asset, asOfDate);
  const discountFactor = new Decimal(1).minus(asset.liquidityDiscountRate);
  return depreciated.times(Decimal.max(discountFactor, 0));
}

export function isValuationStale(asset: Asset, asOfDate: Date = new Date()): boolean {
  const valuationDate = new Date(asset.valuationDate);
  const monthsElapsed =
    (asOfDate.getFullYear() - valuationDate.getFullYear()) * 12 +
    (asOfDate.getMonth() - valuationDate.getMonth());
  return monthsElapsed > EMERGENCY_STALE_MONTHS;
}

export function computeNetWorth(
  profile: Pick<FinancialProfile, "assets" | "liabilities">,
  asOfDate: Date = new Date()
): NetWorthResult {
  let totalActifsLiquides = new Decimal(0);
  let totalActifsImmobilises = new Decimal(0);
  let totalActifsProductifs = new Decimal(0);
  let totalCreancesBloquees = new Decimal(0);
  let totalActifsBruts = new Decimal(0);
  let totalActifsValeurRealisation = new Decimal(0);
  let liquiditeImmediate = new Decimal(0);

  for (const asset of profile.assets) {
    const depreciated = computeDepreciatedValue(asset, asOfDate);
    const realizable = computeRealizableValue(asset, asOfDate);
    totalActifsBruts = totalActifsBruts.plus(depreciated);
    totalActifsValeurRealisation = totalActifsValeurRealisation.plus(realizable);

    switch (asset.category) {
      case "liquide":
        totalActifsLiquides = totalActifsLiquides.plus(depreciated);
        if (asset.isEmergencyReachable48h) {
          liquiditeImmediate = liquiditeImmediate.plus(depreciated);
        }
        break;
      case "immobilise_usage":
        totalActifsImmobilises = totalActifsImmobilises.plus(depreciated);
        break;
      case "productif":
        totalActifsProductifs = totalActifsProductifs.plus(depreciated);
        break;
      case "creance_bloquee":
        // Une tontine en cours non perçue reste une créance, jamais une liquidité immédiate.
        totalCreancesBloquees = totalCreancesBloquees.plus(depreciated);
        break;
    }
  }

  let totalPassifs = new Decimal(0);
  for (const liability of profile.liabilities) {
    assertNonNegativeInt(liability.principalRemaining, "principalRemaining");
    totalPassifs = totalPassifs.plus(liability.principalRemaining);
  }

  const patrimoineNet = totalActifsBruts.minus(totalPassifs);
  const patrimoineNetRealisable = totalActifsValeurRealisation.minus(totalPassifs);

  return {
    totalActifsLiquides: roundFCFA(totalActifsLiquides),
    totalActifsImmobilises: roundFCFA(totalActifsImmobilises),
    totalActifsProductifs: roundFCFA(totalActifsProductifs),
    totalCreancesBloquees: roundFCFA(totalCreancesBloquees),
    totalActifsBruts: roundFCFA(totalActifsBruts),
    totalActifsValeurRealisation: roundFCFA(totalActifsValeurRealisation),
    totalPassifs: roundFCFA(totalPassifs),
    patrimoineNet: roundFCFA(patrimoineNet),
    patrimoineNetRealisable: roundFCFA(patrimoineNetRealisable),
    liquiditeImmediate: roundFCFA(liquiditeImmediate),
  };
}

// ---------------------------------------------------------------------------
// Ratios d'endettement
// ---------------------------------------------------------------------------

export function sumRegularNetIncome(incomes: Income[]): Decimal {
  return incomes
    .filter((i) => i.isRegular)
    .reduce((acc, i) => acc.plus(assertNonNegativeIntReturn(i.netMonthlyAmount, "netMonthlyAmount")), new Decimal(0));
}

function assertNonNegativeIntReturn(value: number, fieldName: string): number {
  assertNonNegativeInt(value, fieldName);
  return value;
}

export function sumTotalNetIncome(incomes: Income[]): Decimal {
  return incomes.reduce(
    (acc, i) => acc.plus(assertNonNegativeIntReturn(i.netMonthlyAmount, "netMonthlyAmount")),
    new Decimal(0)
  );
}

function sumLoanMonthlyPayments(loans: Loan[]): Decimal {
  return loans.reduce(
    (acc, l) => acc.plus(l.monthlyPayment).plus(l.borrowerInsuranceMonthly),
    new Decimal(0)
  );
}

/** Taux d'endettement bancaire = mensualités de crédits (capital+intérêts+assurance) / revenus nets réguliers. */
export function computeDebtRatio(loans: Loan[], incomes: Income[]): number {
  const regularIncome = sumRegularNetIncome(incomes);
  if (regularIncome.isZero()) return 0;
  const monthlyPayments = sumLoanMonthlyPayments(loans);
  return monthlyPayments.dividedBy(regularIncome).toNumber();
}

/** Poids réel des engagements = (mensualités crédits + loyer + soutien familial fixe) / revenus nets totaux. */
export function computePoidsEngagements(
  loans: Loan[],
  fixedCommitments: FixedCommitment[],
  incomes: Income[]
): number {
  const totalIncome = sumTotalNetIncome(incomes);
  if (totalIncome.isZero()) return 0;

  const loanPayments = sumLoanMonthlyPayments(loans);
  const commitmentsTotal = fixedCommitments
    .filter((c) => c.category === "loyer" || c.category === "soutien_familial")
    .reduce((acc, c) => acc.plus(c.monthlyAmount), new Decimal(0));

  return loanPayments.plus(commitmentsTotal).dividedBy(totalIncome).toNumber();
}

// ---------------------------------------------------------------------------
// MODULE 1 — Score de santé financière (/100), transparent et nuancé
// ---------------------------------------------------------------------------

function computeSolvabiliteScore(loans: Loan[], incomes: Income[]): { score: number; details: HealthScoreDetail[] } {
  const details: HealthScoreDetail[] = [];
  const maxPoints = 30;
  const debtRatio = computeDebtRatio(loans, incomes);

  let score = maxPoints;
  if (debtRatio > 0.33) {
    const lost = Math.min(maxPoints, roundFCFA(new Decimal(debtRatio - 0.33).times(100)));
    score -= lost;
    details.push({
      label: "Solvabilité",
      pointsLost: lost,
      reason: `Taux d'endettement bancaire de ${(debtRatio * 100).toFixed(1)}% supérieur au seuil prudentiel de 33%.`,
    });
  } else if (debtRatio > 0.25) {
    score -= 5;
    details.push({
      label: "Solvabilité",
      pointsLost: 5,
      reason: `Taux d'endettement de ${(debtRatio * 100).toFixed(1)}% proche du seuil de 33% — marge de sécurité réduite.`,
    });
  }
  return { score: Math.max(0, score), details };
}

function computeLiquiditeScore(
  netWorth: NetWorthResult,
  fixedCommitments: FixedCommitment[],
  loans: Loan[],
  incomes: Income[]
): { score: number; details: HealthScoreDetail[] } {
  const details: HealthScoreDetail[] = [];
  const maxPoints = 25;

  const monthlyOutflow = sumLoanMonthlyPayments(loans)
    .plus(fixedCommitments.reduce((acc, c) => acc.plus(c.monthlyAmount), new Decimal(0)));

  let monthsOfCoverage = Infinity;
  if (!monthlyOutflow.isZero()) {
    monthsOfCoverage = new Decimal(netWorth.liquiditeImmediate).dividedBy(monthlyOutflow).toNumber();
  } else if (netWorth.liquiditeImmediate === 0) {
    monthsOfCoverage = 0;
  }

  let score = maxPoints;
  const targetMonths = 6;
  if (monthsOfCoverage < targetMonths) {
    const ratio = Math.max(0, monthsOfCoverage) / targetMonths;
    const lost = Math.round(maxPoints * (1 - ratio));
    score -= lost;
    details.push({
      label: "Liquidité d'urgence",
      pointsLost: lost,
      reason: `Fonds mobilisables sous 48h couvrant ${monthsOfCoverage.toFixed(1)} mois de charges fixes, contre un objectif prudentiel de ${targetMonths} mois.`,
    });
  }
  return { score: Math.max(0, score), details };
}

function computeEpargneScore(
  budgetLines: BudgetLine[],
  incomes: Income[]
): { score: number; details: HealthScoreDetail[] } {
  const details: HealthScoreDetail[] = [];
  const maxPoints = 25;

  const totalIncome = sumTotalNetIncome(incomes);
  const savingsLines = budgetLines.filter((b) => b.category === "investissements");
  const totalSaved = savingsLines.reduce((acc, b) => acc.plus(b.actualAmount), new Decimal(0));

  if (totalIncome.isZero()) {
    details.push({ label: "Capacité d'épargne", pointsLost: maxPoints, reason: "Revenus non renseignés." });
    return { score: 0, details };
  }

  const savingsRate = totalSaved.dividedBy(totalIncome).toNumber();
  const targetRate = 0.2; // 20% recommandé

  let score = maxPoints;
  if (savingsRate < targetRate) {
    const ratio = Math.max(0, savingsRate) / targetRate;
    const lost = Math.round(maxPoints * (1 - ratio));
    score -= lost;
    details.push({
      label: "Capacité d'épargne",
      pointsLost: lost,
      reason: `Taux d'épargne effectif de ${(savingsRate * 100).toFixed(1)}%, inférieur à l'objectif de ${targetRate * 100}% des revenus nets.`,
    });
  }
  return { score: Math.max(0, score), details };
}

function computeResilienceScore(
  netWorth: NetWorthResult,
  assets: Asset[]
): { score: number; details: HealthScoreDetail[] } {
  const details: HealthScoreDetail[] = [];
  const maxPoints = 20;
  let score = maxPoints;

  const totalActifs = netWorth.totalActifsBruts;
  if (totalActifs === 0) {
    details.push({ label: "Résilience & diversification", pointsLost: maxPoints, reason: "Aucun actif renseigné." });
    return { score: 0, details };
  }

  // Diversification : pénalise seulement la concentration excessive, jamais la détention saine
  // d'un seul type d'actif productif (ex: un salarié qui capitalise sainement sur un placement).
  const productifShare = netWorth.totalActifsProductifs / totalActifs;
  if (productifShare < 0.1 && netWorth.totalActifsProductifs === 0) {
    score -= 8;
    details.push({
      label: "Résilience & diversification",
      pointsLost: 8,
      reason: "Aucun actif productif identifié — le patrimoine ne génère pas de revenus complémentaires.",
    });
  }

  const staleCount = assets.filter((a) => isValuationStale(a)).length;
  if (staleCount > 0) {
    const lost = Math.min(12, staleCount * 4);
    score -= lost;
    details.push({
      label: "Résilience & diversification",
      pointsLost: lost,
      reason: `${staleCount} actif(s) avec une valorisation vieille de plus de 12 mois — fiabilité du bilan réduite.`,
    });
  }

  return { score: Math.max(0, score), details };
}

function computeReliabilityBadge(profile: FinancialProfile, budgetLines: BudgetLine[]): ReliabilityBadge {
  const hasIncomes = profile.incomes.length > 0;
  const hasAssetsOrLiabilities = profile.assets.length > 0 || profile.liabilities.length > 0;
  const hasBudget = budgetLines.length > 0;

  const signalsPresent = [hasIncomes, hasAssetsOrLiabilities, hasBudget].filter(Boolean).length;
  if (signalsPresent === 3) return "complete";
  if (signalsPresent >= 1) return "partielle";
  return "insuffisante";
}

/**
 * Score de santé financière /100 — indicateur pédagogique, non une notation bancaire officielle.
 * Combine 4 sous-scores transparents et explique chaque perte de points.
 */
export function computeHealthScore(
  profile: FinancialProfile,
  budgetLines: BudgetLine[]
): HealthScoreResult {
  const netWorth = computeNetWorth(profile);

  const solvabilite = computeSolvabiliteScore(profile.loans, profile.incomes);
  const liquidite = computeLiquiditeScore(netWorth, profile.fixedCommitments, profile.loans, profile.incomes);
  const epargne = computeEpargneScore(budgetLines, profile.incomes);
  const resilience = computeResilienceScore(netWorth, profile.assets);

  const total = solvabilite.score + liquidite.score + epargne.score + resilience.score;

  return {
    total,
    solvabilite: solvabilite.score,
    liquidite: liquidite.score,
    epargne: epargne.score,
    resilience: resilience.score,
    reliability: computeReliabilityBadge(profile, budgetLines),
    details: [...solvabilite.details, ...liquidite.details, ...epargne.details, ...resilience.details],
  };
}

// ---------------------------------------------------------------------------
// MODULE 2 — Budget & Poches d'épargne
// ---------------------------------------------------------------------------

export interface BudgetSummaryLine {
  category: BudgetCategory;
  planned: number;
  actual: number;
  ecart: number; // planned - actual (positif = sous le budget)
  resteADepenser: number; // planned - actual, plafonné à 0 minimum
}

export function computeBudgetSummary(lines: BudgetLine[]): {
  lines: BudgetSummaryLine[];
  totalPlanned: number;
  totalActual: number;
  totalEcart: number;
} {
  const byCategory = new Map<BudgetCategory, { planned: Decimal; actual: Decimal }>();

  for (const line of lines) {
    assertNonNegativeInt(line.plannedAmount, "plannedAmount");
    assertNonNegativeInt(line.actualAmount, "actualAmount");
    const existing = byCategory.get(line.category) ?? { planned: new Decimal(0), actual: new Decimal(0) };
    existing.planned = existing.planned.plus(line.plannedAmount);
    existing.actual = existing.actual.plus(line.actualAmount);
    byCategory.set(line.category, existing);
  }

  const summaryLines: BudgetSummaryLine[] = [];
  let totalPlanned = new Decimal(0);
  let totalActual = new Decimal(0);

  for (const [category, { planned, actual }] of byCategory) {
    const ecart = planned.minus(actual);
    summaryLines.push({
      category,
      planned: roundFCFA(planned),
      actual: roundFCFA(actual),
      ecart: roundFCFA(ecart),
      resteADepenser: roundFCFA(Decimal.max(ecart, 0)),
    });
    totalPlanned = totalPlanned.plus(planned);
    totalActual = totalActual.plus(actual);
  }

  return {
    lines: summaryLines,
    totalPlanned: roundFCFA(totalPlanned),
    totalActual: roundFCFA(totalActual),
    totalEcart: roundFCFA(totalPlanned.minus(totalActual)),
  };
}

export interface SavingsPocketProjection {
  monthsToTarget: number | null; // null si contribution nulle et cible non atteinte
  estimatedDate: string | null;
  requiredMonthlyContribution: number | null; // pour atteindre targetDate si fournie
}

export function computeSavingsPocketProjection(
  pocket: SavingsPocket,
  fromDate: Date = new Date()
): SavingsPocketProjection {
  assertNonNegativeInt(pocket.targetAmount, "targetAmount");
  assertNonNegativeInt(pocket.currentAmount, "currentAmount");
  assertNonNegativeInt(pocket.monthlyContribution, "monthlyContribution");

  const remaining = new Decimal(pocket.targetAmount).minus(pocket.currentAmount);

  let monthsToTarget: number | null = null;
  let estimatedDate: string | null = null;
  if (remaining.lte(0)) {
    monthsToTarget = 0;
    estimatedDate = fromDate.toISOString().slice(0, 10);
  } else if (pocket.monthlyContribution > 0) {
    monthsToTarget = Math.ceil(remaining.dividedBy(pocket.monthlyContribution).toNumber());
    const date = new Date(fromDate);
    date.setMonth(date.getMonth() + monthsToTarget);
    estimatedDate = date.toISOString().slice(0, 10);
  }

  let requiredMonthlyContribution: number | null = null;
  if (pocket.targetDate) {
    const target = new Date(pocket.targetDate);
    const monthsAvailable = Math.max(
      1,
      (target.getFullYear() - fromDate.getFullYear()) * 12 + (target.getMonth() - fromDate.getMonth())
    );
    requiredMonthlyContribution = remaining.gt(0)
      ? roundFCFA(remaining.dividedBy(monthsAvailable))
      : 0;
  }

  return { monthsToTarget, estimatedDate, requiredMonthlyContribution };
}

// ---------------------------------------------------------------------------
// MODULE 3 — Ingénierie & simulation de crédit
// ---------------------------------------------------------------------------

export interface AmortizationRow {
  month: number;
  payment: number;
  interest: number;
  principal: number;
  insurance: number;
  balance: number;
}

/**
 * Mensualité d'un prêt amortissable à taux fixe (formule des annuités constantes).
 * Gère le cas particulier taux = 0% (mensualité = capital / durée) et durée = 0.
 */
export function computeMonthlyPayment(principal: number, annualRate: number, durationMonths: number): number {
  assertNonNegativeInt(principal, "principal");
  assertNonNegative(annualRate, "annualRate");
  if (!Number.isInteger(durationMonths) || durationMonths < 0) {
    throw new RangeError(`durationMonths doit être un entier >= 0 (reçu: ${durationMonths}).`);
  }

  if (durationMonths === 0) return 0;

  const monthlyRate = new Decimal(annualRate).dividedBy(12);

  if (monthlyRate.isZero()) {
    return roundFCFA(new Decimal(principal).dividedBy(durationMonths));
  }

  const onePlusR = new Decimal(1).plus(monthlyRate);
  const factor = onePlusR.pow(durationMonths);
  const numerator = new Decimal(principal).times(monthlyRate).times(factor);
  const denominator = factor.minus(1);
  return roundFCFA(numerator.dividedBy(denominator));
}

/** Tableau d'amortissement complet pour un prêt, à partir de son capital restant dû actuel. */
export function generateAmortizationSchedule(loan: Loan): AmortizationRow[] {
  assertNonNegativeInt(loan.principalRemaining, "principalRemaining");
  assertNonNegative(loan.tegRate, "tegRate");
  if (!Number.isInteger(loan.remainingDurationMonths) || loan.remainingDurationMonths < 0) {
    throw new RangeError("remainingDurationMonths doit être un entier >= 0.");
  }

  const schedule: AmortizationRow[] = [];
  if (loan.remainingDurationMonths === 0 || loan.principalRemaining === 0) {
    return schedule;
  }

  const monthlyRate = new Decimal(loan.tegRate).dividedBy(12);
  let balance = new Decimal(loan.principalRemaining);
  const payment =
    loan.monthlyPayment > 0
      ? new Decimal(loan.monthlyPayment)
      : new Decimal(computeMonthlyPayment(loan.principalRemaining, loan.tegRate, loan.remainingDurationMonths));

  for (let month = 1; month <= loan.remainingDurationMonths; month++) {
    const interest = monthlyRate.isZero() ? new Decimal(0) : balance.times(monthlyRate);
    let principalPortion = payment.minus(interest);
    if (principalPortion.gt(balance) || month === loan.remainingDurationMonths) {
      principalPortion = balance;
    }
    balance = balance.minus(principalPortion);
    schedule.push({
      month,
      payment: roundFCFA(principalPortion.plus(interest)),
      interest: roundFCFA(interest),
      principal: roundFCFA(principalPortion),
      insurance: loan.borrowerInsuranceMonthly,
      balance: roundFCFA(Decimal.max(balance, 0)),
    });
    if (balance.lte(0)) break;
  }

  return schedule;
}

export interface RemainingCostResult {
  totalRemainingPayments: number;
  totalRemainingInterest: number;
  totalRemainingCapital: number;
  totalRemainingInsurance: number;
}

/** Coût total restant à payer à partir de maintenant (capital + intérêts + assurance), pas seulement la mensualité. */
export function computeRemainingCost(loan: Loan): RemainingCostResult {
  const schedule = generateAmortizationSchedule(loan);
  const totalInterest = schedule.reduce((acc, r) => acc.plus(r.interest), new Decimal(0));
  const totalPrincipal = schedule.reduce((acc, r) => acc.plus(r.principal), new Decimal(0));
  const totalInsurance = new Decimal(loan.borrowerInsuranceMonthly).times(schedule.length);

  return {
    totalRemainingPayments: roundFCFA(totalInterest.plus(totalPrincipal).plus(totalInsurance)),
    totalRemainingInterest: roundFCFA(totalInterest),
    totalRemainingCapital: roundFCFA(totalPrincipal),
    totalRemainingInsurance: roundFCFA(totalInsurance),
  };
}

export type LoanScenarioType =
  | "conservation"
  | "remboursement_anticipe_partiel"
  | "remboursement_anticipe_total"
  | "reechelonnement"
  | "rachat_credit";

export interface LoanScenarioResult {
  scenario: LoanScenarioType;
  totalCostRemaining: number; // coût total restant à payer à partir de maintenant
  interestSavingsVsConservation: number;
  newMonthlyPayment: number;
  newRemainingDurationMonths: number;
  oneTimeCost: number; // IRA, frais de dossier, frais de rachat
  resteAVivreDelta: number; // variation de la mensualité (négatif = charge en plus)
}

export interface LoanComparisonInputs {
  earlyRepaymentAmount?: number;
  rescheduleNewDurationMonths?: number;
  refinanceNewRate?: number;
  refinanceNewDurationMonths?: number;
  refinanceFees?: number;
}

export function compareLoanScenarios(loan: Loan, inputs: LoanComparisonInputs): LoanScenarioResult[] {
  const conservation = computeRemainingCost(loan);
  const results: LoanScenarioResult[] = [
    {
      scenario: "conservation",
      totalCostRemaining: conservation.totalRemainingPayments,
      interestSavingsVsConservation: 0,
      newMonthlyPayment: loan.monthlyPayment,
      newRemainingDurationMonths: loan.remainingDurationMonths,
      oneTimeCost: 0,
      resteAVivreDelta: 0,
    },
  ];

  // --- Remboursement anticipé partiel ---
  if (inputs.earlyRepaymentAmount && inputs.earlyRepaymentAmount > 0) {
    assertNonNegativeInt(inputs.earlyRepaymentAmount, "earlyRepaymentAmount");
    const ira = roundFCFA(new Decimal(inputs.earlyRepaymentAmount).times(loan.earlyRepaymentPenaltyRate));
    const newPrincipal = Math.max(0, loan.principalRemaining - inputs.earlyRepaymentAmount);
    const hypotheticalLoan: Loan = {
      ...loan,
      principalRemaining: newPrincipal,
      monthlyPayment: 0, // recalculée pour garder la durée, afin de réduire la mensualité
    };
    const newMonthlyPayment = computeMonthlyPayment(newPrincipal, loan.tegRate, loan.remainingDurationMonths);
    const scheduleAfter = generateAmortizationSchedule({ ...hypotheticalLoan, monthlyPayment: newMonthlyPayment });
    const interestAfter = scheduleAfter.reduce((acc, r) => acc.plus(r.interest), new Decimal(0));
    const insuranceAfter = new Decimal(loan.borrowerInsuranceMonthly).times(scheduleAfter.length);
    const totalCostRemaining = roundFCFA(
      interestAfter.plus(newPrincipal).plus(insuranceAfter).plus(inputs.earlyRepaymentAmount).plus(ira)
    );
    results.push({
      scenario: "remboursement_anticipe_partiel",
      totalCostRemaining,
      interestSavingsVsConservation: conservation.totalRemainingPayments - totalCostRemaining,
      newMonthlyPayment,
      newRemainingDurationMonths: scheduleAfter.length,
      oneTimeCost: ira,
      resteAVivreDelta: loan.monthlyPayment - newMonthlyPayment,
    });
  }

  // --- Remboursement anticipé total ---
  {
    const ira = roundFCFA(new Decimal(loan.principalRemaining).times(loan.earlyRepaymentPenaltyRate));
    const totalCostRemaining = loan.principalRemaining + ira;
    results.push({
      scenario: "remboursement_anticipe_total",
      totalCostRemaining,
      interestSavingsVsConservation: conservation.totalRemainingPayments - totalCostRemaining,
      newMonthlyPayment: 0,
      newRemainingDurationMonths: 0,
      oneTimeCost: ira,
      resteAVivreDelta: loan.monthlyPayment,
    });
  }

  // --- Rééchelonnement (même taux, nouvelle durée) ---
  if (inputs.rescheduleNewDurationMonths && inputs.rescheduleNewDurationMonths > 0) {
    const newMonthlyPayment = computeMonthlyPayment(
      loan.principalRemaining,
      loan.tegRate,
      inputs.rescheduleNewDurationMonths
    );
    const rescheduled: Loan = {
      ...loan,
      monthlyPayment: newMonthlyPayment,
      remainingDurationMonths: inputs.rescheduleNewDurationMonths,
    };
    const remaining = computeRemainingCost(rescheduled);
    results.push({
      scenario: "reechelonnement",
      totalCostRemaining: remaining.totalRemainingPayments,
      interestSavingsVsConservation: conservation.totalRemainingPayments - remaining.totalRemainingPayments,
      newMonthlyPayment,
      newRemainingDurationMonths: inputs.rescheduleNewDurationMonths,
      oneTimeCost: 0,
      resteAVivreDelta: loan.monthlyPayment - newMonthlyPayment,
    });
  }

  // --- Rachat de crédit (nouveau taux, nouvelle durée, frais de rachat) ---
  if (inputs.refinanceNewRate !== undefined && inputs.refinanceNewDurationMonths) {
    assertNonNegative(inputs.refinanceNewRate, "refinanceNewRate");
    const fees = inputs.refinanceFees ?? 0;
    assertNonNegativeInt(fees, "refinanceFees");
    const newMonthlyPayment = computeMonthlyPayment(
      loan.principalRemaining,
      inputs.refinanceNewRate,
      inputs.refinanceNewDurationMonths
    );
    const refinanced: Loan = {
      ...loan,
      tegRate: inputs.refinanceNewRate,
      nominalRate: inputs.refinanceNewRate,
      monthlyPayment: newMonthlyPayment,
      remainingDurationMonths: inputs.refinanceNewDurationMonths,
    };
    const remaining = computeRemainingCost(refinanced);
    const totalCostRemaining = remaining.totalRemainingPayments + fees;
    results.push({
      scenario: "rachat_credit",
      totalCostRemaining,
      interestSavingsVsConservation: conservation.totalRemainingPayments - totalCostRemaining,
      newMonthlyPayment,
      newRemainingDurationMonths: inputs.refinanceNewDurationMonths,
      oneTimeCost: fees,
      resteAVivreDelta: loan.monthlyPayment - newMonthlyPayment,
    });
  }

  return results;
}

// ---------------------------------------------------------------------------
// MODULE 4 — Investissement & levier bancaire
// ---------------------------------------------------------------------------

export interface InvestmentResult {
  grossYieldRate: number; // rentabilité brute annuelle
  netYieldRate: number; // rentabilité nette annuelle
  monthlyNetCashflow: number;
  breakEvenMonthlyRevenue: number; // seuil de rentabilité (charges mensuelles totales)
  roi: number; // sur apport initial
  annualNetCashflow: number;
}

export function computeRentalInvestment(
  params: RentalInvestmentParams,
  financing: { mode: "cash" | "credit" | "mixte"; monthlyLoanPayment?: number; cashDown: number }
): InvestmentResult {
  assertNonNegativeInt(params.purchasePrice, "purchasePrice");
  assertNonNegative(params.acquisitionFeesRate, "acquisitionFeesRate");
  assertNonNegativeInt(params.monthlyRentGross, "monthlyRentGross");
  assertNonNegative(params.vacancyRate, "vacancyRate");
  assertNonNegative(params.managementFeesRate, "managementFeesRate");
  assertNonNegative(params.majorWorksProvisionRate, "majorWorksProvisionRate");
  assertNonNegativeInt(params.nonRecoverableChargesMonthly, "nonRecoverableChargesMonthly");
  assertNonNegativeInt(params.annualPropertyTax, "annualPropertyTax");

  const grossAnnualRent = new Decimal(params.monthlyRentGross).times(12);
  const vacancyLoss = grossAnnualRent.times(params.vacancyRate);
  const managementFees = grossAnnualRent.times(params.managementFeesRate);
  const majorWorksProvision = grossAnnualRent.times(params.majorWorksProvisionRate);
  const nonRecoverableChargesAnnual = new Decimal(params.nonRecoverableChargesMonthly).times(12);
  const loanAnnual = new Decimal(financing.monthlyLoanPayment ?? 0).times(12);

  const totalAcquisitionCost = new Decimal(params.purchasePrice).times(
    new Decimal(1).plus(params.acquisitionFeesRate)
  );

  const netAnnualRevenue = grossAnnualRent
    .minus(vacancyLoss)
    .minus(managementFees)
    .minus(majorWorksProvision)
    .minus(nonRecoverableChargesAnnual)
    .minus(params.annualPropertyTax);

  const netAnnualCashflow = netAnnualRevenue.minus(loanAnnual);

  const grossYieldRate = totalAcquisitionCost.isZero()
    ? 0
    : grossAnnualRent.dividedBy(totalAcquisitionCost).toNumber();
  const netYieldRate = totalAcquisitionCost.isZero()
    ? 0
    : netAnnualRevenue.dividedBy(totalAcquisitionCost).toNumber();

  const monthlyCharges = vacancyLoss
    .plus(managementFees)
    .plus(majorWorksProvision)
    .plus(nonRecoverableChargesAnnual)
    .plus(params.annualPropertyTax)
    .plus(loanAnnual)
    .dividedBy(12);

  const cashDown = Math.max(0, financing.cashDown);
  const roi = cashDown === 0 ? 0 : netAnnualCashflow.dividedBy(cashDown).toNumber();

  return {
    grossYieldRate,
    netYieldRate,
    monthlyNetCashflow: roundFCFA(netAnnualCashflow.dividedBy(12)),
    breakEvenMonthlyRevenue: roundFCFA(monthlyCharges),
    roi,
    annualNetCashflow: roundFCFA(netAnnualCashflow),
  };
}

export function computeVtcInvestment(
  params: VtcInvestmentParams,
  financing: { mode: "cash" | "credit" | "mixte"; monthlyLoanPayment?: number; cashDown: number }
): InvestmentResult {
  assertNonNegativeInt(params.vehiclePrice, "vehiclePrice");
  assertNonNegative(params.downtimeDaysPerMonth, "downtimeDaysPerMonth");
  assertNonNegativeInt(params.dailyRevenueGross, "dailyRevenueGross");
  assertNonNegativeInt(params.maintenanceCostMonthly, "maintenanceCostMonthly");
  assertNonNegativeInt(params.driverSalaryMonthly, "driverSalaryMonthly");
  assertNonNegativeInt(params.insuranceMonthly, "insuranceMonthly");
  assertNonNegative(params.platformCommissionRate, "platformCommissionRate");
  assertNonNegative(params.contingencyProvisionRate, "contingencyProvisionRate");

  const activeDays = Math.max(0, 30 - params.downtimeDaysPerMonth);
  const grossMonthlyRevenue = new Decimal(params.dailyRevenueGross).times(activeDays);
  const platformCommission = grossMonthlyRevenue.times(params.platformCommissionRate);
  const contingencyProvision = grossMonthlyRevenue.times(params.contingencyProvisionRate);
  const loanMonthly = new Decimal(financing.monthlyLoanPayment ?? 0);

  const monthlyCharges = platformCommission
    .plus(contingencyProvision)
    .plus(params.maintenanceCostMonthly)
    .plus(params.driverSalaryMonthly)
    .plus(params.insuranceMonthly)
    .plus(loanMonthly);

  const netMonthlyCashflow = grossMonthlyRevenue.minus(monthlyCharges);

  const cashDown = Math.max(0, financing.cashDown);
  const annualNetCashflow = netMonthlyCashflow.times(12);
  const roi = cashDown === 0 ? 0 : annualNetCashflow.dividedBy(cashDown).toNumber();
  const grossYieldRate = params.vehiclePrice === 0 ? 0 : grossMonthlyRevenue.times(12).dividedBy(params.vehiclePrice).toNumber();
  const netYieldRate = params.vehiclePrice === 0 ? 0 : annualNetCashflow.dividedBy(params.vehiclePrice).toNumber();

  return {
    grossYieldRate,
    netYieldRate,
    monthlyNetCashflow: roundFCFA(netMonthlyCashflow),
    breakEvenMonthlyRevenue: roundFCFA(monthlyCharges),
    roi,
    annualNetCashflow: roundFCFA(annualNetCashflow),
  };
}

/** Valeur Actuelle Nette : somme des flux actualisés au taux donné (flux[0] = investissement initial, négatif). */
export function computeNPV(cashflows: number[], annualDiscountRate: number): number {
  assertNonNegative(annualDiscountRate, "annualDiscountRate");
  const rate = new Decimal(annualDiscountRate);
  let npv = new Decimal(0);
  cashflows.forEach((cf, index) => {
    const discountFactor = new Decimal(1).plus(rate).pow(index);
    npv = npv.plus(new Decimal(cf).dividedBy(discountFactor));
  });
  return roundFCFA(npv);
}

/** Taux de Rendement Interne — recherche par dichotomie (bisection) sur [-0.99, 10]. */
export function computeIRR(cashflows: number[]): number | null {
  if (cashflows.length < 2) return null;

  const npvAt = (rate: number): number => {
    let total = new Decimal(0);
    cashflows.forEach((cf, index) => {
      total = total.plus(new Decimal(cf).dividedBy(new Decimal(1).plus(rate).pow(index)));
    });
    return total.toNumber();
  };

  let low = -0.99;
  let high = 10;
  const npvLow = npvAt(low);
  const npvHigh = npvAt(high);
  if (npvLow * npvHigh > 0) return null; // pas de racine détectable dans l'intervalle

  let mid = 0;
  for (let i = 0; i < 200; i++) {
    mid = (low + high) / 2;
    const npvMid = npvAt(mid);
    if (Math.abs(npvMid) < 1) break;
    if (npvAt(low) * npvMid < 0) {
      high = mid;
    } else {
      low = mid;
    }
  }
  return mid;
}

export interface ScenarioVariationResult {
  pessimiste: InvestmentResult;
  central: InvestmentResult;
  optimiste: InvestmentResult;
}

/** Applique une variation symétrique (ex: ±15%) sur le revenu brut pour générer les 3 scénarios. */
export function computeInvestmentScenarios(
  computeFn: (revenueMultiplier: number, costMultiplier: number) => InvestmentResult,
  variationRate = 0.15
): ScenarioVariationResult {
  return {
    pessimiste: computeFn(1 - variationRate, 1 + variationRate),
    central: computeFn(1, 1),
    optimiste: computeFn(1 + variationRate, 1 - variationRate),
  };
}

export interface DebtVsCashArbitrageInput {
  projectCost: number;
  availableCash: number;
  loanAnnualRate: number; // TEG du crédit envisagé
  loanDurationMonths: number;
  expectedProjectAnnualReturnRate: number; // rendement attendu du projet si financé par le cash
  alternativeCashInvestmentAnnualReturnRate: number; // ce que rapporterait le cash s'il restait investi ailleurs
}

export interface DebtVsCashArbitrageResult {
  recommendation: "credit" | "cash" | "indifferent";
  netAdvantageCredit: number; // valeur actualisée de l'avantage à emprunter plutôt que payer cash (FCFA)
  totalLoanCost: number;
  opportunityCostOfCash: number;
  rationale: string;
}

/**
 * Arbitrage mathématique crédit vs cash : compare le coût total du crédit au coût d'opportunité
 * de mobiliser le cash disponible (sans jamais valider un emprunt sur la seule base du taux
 * d'endettement de 33%, qui reste un garde-fou de solvabilité distinct).
 */
export function computeDebtVsCashArbitrage(input: DebtVsCashArbitrageInput): DebtVsCashArbitrageResult {
  assertNonNegativeInt(input.projectCost, "projectCost");
  assertNonNegativeInt(input.availableCash, "availableCash");
  assertNonNegative(input.loanAnnualRate, "loanAnnualRate");
  assertNonNegative(input.expectedProjectAnnualReturnRate, "expectedProjectAnnualReturnRate");
  assertNonNegative(input.alternativeCashInvestmentAnnualReturnRate, "alternativeCashInvestmentAnnualReturnRate");

  const years = input.loanDurationMonths / 12;
  const monthlyPayment = computeMonthlyPayment(input.projectCost, input.loanAnnualRate, input.loanDurationMonths);
  const totalLoanCost = roundFCFA(new Decimal(monthlyPayment).times(input.loanDurationMonths));
  const totalInterestCost = totalLoanCost - input.projectCost;

  // Si le cash reste investi ailleurs (au lieu de financer cash le projet), il rapporte ce rendement alternatif.
  const opportunityCostOfCash = roundFCFA(
    new Decimal(input.availableCash)
      .times(new Decimal(1).plus(input.alternativeCashInvestmentAnnualReturnRate).pow(years).minus(1))
  );

  const netAdvantageCredit = opportunityCostOfCash - totalInterestCost;

  let recommendation: DebtVsCashArbitrageResult["recommendation"] = "indifferent";
  let rationale: string;
  if (Math.abs(netAdvantageCredit) < input.projectCost * 0.01) {
    recommendation = "indifferent";
    rationale = "Le coût du crédit et le coût d'opportunité du cash sont quasi équivalents : l'arbitrage dépend d'autres critères (trésorerie de précaution, flexibilité).";
  } else if (netAdvantageCredit > 0) {
    recommendation = "credit";
    rationale = `Emprunter coûte ${totalInterestCost.toLocaleString("fr-FR")} FCFA d'intérêts, mais laisser le cash investi ailleurs rapporterait ${opportunityCostOfCash.toLocaleString("fr-FR")} FCFA sur la période — l'avantage net au crédit est de ${netAdvantageCredit.toLocaleString("fr-FR")} FCFA.`;
  } else {
    recommendation = "cash";
    rationale = `Le coût du crédit (${totalInterestCost.toLocaleString("fr-FR")} FCFA d'intérêts) dépasse le gain d'opportunité à conserver le cash investi (${opportunityCostOfCash.toLocaleString("fr-FR")} FCFA) — financer cash est mathématiquement préférable.`;
  }

  return { recommendation, netAdvantageCredit, totalLoanCost, opportunityCostOfCash, rationale };
}

// ---------------------------------------------------------------------------
// Fiscalité paramétrable
// ---------------------------------------------------------------------------

export function getApplicableTaxRate(
  taxConfig: TaxRate[],
  params: { country: string; revenueType: string; investmentType?: string; asOfDate?: Date }
): TaxRate | null {
  const asOf = params.asOfDate ?? new Date();
  const candidates = taxConfig.filter((t) => {
    if (t.country !== params.country || t.revenueType !== params.revenueType) return false;
    if (params.investmentType && t.investmentType && t.investmentType !== params.investmentType) return false;
    const validFrom = new Date(t.validFrom);
    const validTo = t.validTo ? new Date(t.validTo) : null;
    return validFrom <= asOf && (!validTo || validTo >= asOf);
  });
  if (candidates.length === 0) return null;
  return candidates.sort((a, b) => new Date(b.validFrom).getTime() - new Date(a.validFrom).getTime())[0] ?? null;
}

export function applyTax(grossAmount: number, taxRate: TaxRate | null): { net: number; taxAmount: number; source: string } {
  assertNonNegativeInt(grossAmount, "grossAmount");
  if (!taxRate) {
    return { net: grossAmount, taxAmount: 0, source: "Estimation avant impôts — fiscalité à confirmer" };
  }
  const taxAmount = roundFCFA(new Decimal(grossAmount).times(taxRate.rate));
  return { net: grossAmount - taxAmount, taxAmount, source: taxRate.source };
}

// ---------------------------------------------------------------------------
// MODULE 7 — Projections long terme (1, 3, 5, 10, 20 ans)
// ---------------------------------------------------------------------------

export interface ProjectionEvent {
  yearOffset: number; // année relative à aujourd'hui
  amount: number; // + apport exceptionnel, - dépense exceptionnelle
  label: string;
}

export interface ProjectionParams {
  inflationRate: number;
  salaryGrowthRate: number;
  productiveAssetReturnRate: number;
  horizonYears: number[]; // ex [1,3,5,10,20]
  exceptionalEvents?: ProjectionEvent[];
}

export interface YearProjectionPoint {
  year: number;
  netWorth: number;
  liquidAssets: number;
  productiveAssets: number;
  remainingDebt: number;
  annualCashflow: number;
}

/**
 * Simule l'évolution du patrimoine net et du cash-flow annuel en intégrant : inflation,
 * progression salariale, extinction progressive des crédits (amortissement réel),
 * intérêts composés sur les actifs productifs, et événements exceptionnels ponctuels.
 */
export function computeLongTermProjection(
  profile: FinancialProfile,
  params: ProjectionParams
): YearProjectionPoint[] {
  assertNonNegative(params.inflationRate, "inflationRate");
  assertNonNegative(params.salaryGrowthRate, "salaryGrowthRate");
  assertNonNegative(params.productiveAssetReturnRate, "productiveAssetReturnRate");

  const maxYears = Math.max(0, ...params.horizonYears, 0);
  const netWorthInitial = computeNetWorth(profile);

  let liquidAssets = new Decimal(netWorthInitial.totalActifsLiquides);
  let productiveAssets = new Decimal(netWorthInitial.totalActifsProductifs);
  let fixedAssets = new Decimal(netWorthInitial.totalActifsImmobilises).plus(netWorthInitial.totalCreancesBloquees);

  const loanSchedules = profile.loans.map((loan) => ({
    loan,
    schedule: generateAmortizationSchedule(loan),
  }));

  let monthlyIncome = sumTotalNetIncome(profile.incomes);
  let monthlyFixedCommitments = profile.fixedCommitments.reduce(
    (acc, c) => acc.plus(c.monthlyAmount),
    new Decimal(0)
  );

  const points: YearProjectionPoint[] = [];
  const horizonSet = new Set(params.horizonYears);

  for (let year = 1; year <= maxYears; year++) {
    // Revalorisation annuelle des revenus et charges (inflation / progression salariale).
    monthlyIncome = monthlyIncome.times(new Decimal(1).plus(params.salaryGrowthRate));
    monthlyFixedCommitments = monthlyFixedCommitments.times(new Decimal(1).plus(params.inflationRate));

    let remainingDebtEndOfYear = new Decimal(0);
    let annualLoanPayments = new Decimal(0);
    for (const { loan, schedule } of loanSchedules) {
      const monthsElapsed = (year - 1) * 12;
      const rowsThisYear = schedule.slice(monthsElapsed, monthsElapsed + 12);
      annualLoanPayments = annualLoanPayments.plus(
        rowsThisYear.reduce((acc, r) => acc.plus(r.payment).plus(r.insurance), new Decimal(0))
      );
      const lastRow = schedule[Math.min(monthsElapsed + 11, schedule.length - 1)];
      remainingDebtEndOfYear = remainingDebtEndOfYear.plus(lastRow ? lastRow.balance : 0);
    }

    const annualIncome = monthlyIncome.times(12);
    const annualFixedCommitments = monthlyFixedCommitments.times(12);
    const annualCashflow = annualIncome.minus(annualFixedCommitments).minus(annualLoanPayments);

    // Les flux positifs non consommés viennent grossir les actifs liquides (hypothèse d'épargne résiduelle).
    liquidAssets = liquidAssets.plus(Decimal.max(annualCashflow, 0));
    productiveAssets = productiveAssets.times(new Decimal(1).plus(params.productiveAssetReturnRate));
    fixedAssets = fixedAssets.times(new Decimal(1).minus(0)); // valorisation immobilisée stable par défaut (hors dépréciation déjà modélisée ailleurs)

    for (const event of params.exceptionalEvents ?? []) {
      if (event.yearOffset === year) {
        liquidAssets = liquidAssets.plus(event.amount);
      }
    }

    if (horizonSet.has(year)) {
      const totalAssets = liquidAssets.plus(productiveAssets).plus(fixedAssets);
      points.push({
        year,
        netWorth: roundFCFA(totalAssets.minus(remainingDebtEndOfYear)),
        liquidAssets: roundFCFA(liquidAssets),
        productiveAssets: roundFCFA(productiveAssets),
        remainingDebt: roundFCFA(remainingDebtEndOfYear),
        annualCashflow: roundFCFA(annualCashflow),
      });
    }
  }

  return points;
}

// ---------------------------------------------------------------------------
// MODULE 6 — Journal patrimonial (suivi prévision vs exécution)
// ---------------------------------------------------------------------------

export interface DecisionExecutionReview {
  decisionId: string;
  title: string;
  targetValue: number;
  lastObservedValue: number | null;
  lastReviewDate: string | null;
  deviation: number | null; // observé - cible
  deviationRate: number | null;
}

export function computeDecisionExecutionReview(decision: Decision): DecisionExecutionReview {
  const sorted = [...decision.reviewHistory].sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
  const last = sorted[sorted.length - 1];

  if (!last) {
    return {
      decisionId: decision.id,
      title: decision.title,
      targetValue: decision.targetValue,
      lastObservedValue: null,
      lastReviewDate: null,
      deviation: null,
      deviationRate: null,
    };
  }

  const deviation = last.observedValue - decision.targetValue;
  const deviationRate = decision.targetValue === 0 ? null : deviation / decision.targetValue;

  return {
    decisionId: decision.id,
    title: decision.title,
    targetValue: decision.targetValue,
    lastObservedValue: last.observedValue,
    lastReviewDate: last.date,
    deviation,
    deviationRate,
  };
}
