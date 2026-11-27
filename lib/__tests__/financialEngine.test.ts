import { describe, expect, it } from "vitest";
import type { Asset, FinancialProfile, Income, Liability, Loan, TaxRate } from "../types";
import {
  applyTax,
  compareLoanScenarios,
  computeBudgetSummary,
  computeDebtRatio,
  computeDebtVsCashArbitrage,
  computeDecisionExecutionReview,
  computeDepreciatedValue,
  computeHealthScore,
  computeIRR,
  computeInvestmentScenarios,
  computeLongTermProjection,
  computeMonthlyPayment,
  computeNPV,
  computeNetWorth,
  computePoidsEngagements,
  computeRealizableValue,
  computeRentalInvestment,
  computeSavingsPocketProjection,
  computeVtcInvestment,
  generateAmortizationSchedule,
  getApplicableTaxRate,
  roundFCFA,
  scaleFCFA,
} from "../financialEngine";

// ---------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------

function makeLoan(overrides: Partial<Loan> = {}): Loan {
  return {
    id: "loan-1",
    label: "Crédit immobilier",
    initialAmount: 20_000_000,
    principalRemaining: 15_000_000,
    nominalRate: 0.07,
    tegRate: 0.075,
    rateType: "fixe",
    initialDurationMonths: 240,
    remainingDurationMonths: 180,
    monthlyPayment: 0,
    borrowerInsuranceMonthly: 10_000,
    originationFees: 150_000,
    earlyRepaymentPenaltyRate: 0.03,
    startDate: "2022-01-01",
    ...overrides,
  };
}

function makeIncome(overrides: Partial<Income> = {}): Income {
  return {
    id: "inc-1",
    label: "Salaire",
    category: "salaire",
    netMonthlyAmount: 1_000_000,
    isRegular: true,
    ...overrides,
  };
}

function makeAsset(overrides: Partial<Asset> = {}): Asset {
  return {
    id: "asset-1",
    label: "Compte courant",
    category: "liquide",
    valuationAmount: 500_000,
    valuationDate: new Date().toISOString().slice(0, 10),
    annualDepreciationRate: 0,
    liquidityDiscountRate: 0,
    isEmergencyReachable48h: true,
    ...overrides,
  };
}

// ---------------------------------------------------------------------------
// roundFCFA
// ---------------------------------------------------------------------------

describe("roundFCFA", () => {
  it("arrondit au FCFA le plus proche", () => {
    expect(roundFCFA(1234.4)).toBe(1234);
    expect(roundFCFA(1234.5)).toBe(1235);
    expect(roundFCFA(0.1 + 0.2)).toBe(0); // pas d'erreur flottante propagée
  });
});

// ---------------------------------------------------------------------------
// scaleFCFA — régression du bug "annualPropertyTax doit être un entier (reçu: 103499.99999999999)"
// ---------------------------------------------------------------------------

describe("scaleFCFA", () => {
  it("retourne un entier malgré l'imprécision flottante JS (90 000 * 1.15)", () => {
    expect(90_000 * 1.15).not.toBe(103_500); // démontre l'imprécision flottante native
    expect(scaleFCFA(90_000, 1.15)).toBe(103_500);
    expect(Number.isInteger(scaleFCFA(90_000, 1.15))).toBe(true);
  });

  it("gère le facteur pessimiste et optimiste d'un scénario ±15% sans jamais produire de décimale", () => {
    const amounts = [90_000, 180_000, 8_000, 20_000, 10_000];
    const multipliers = [0.85, 1, 1.15];
    for (const amount of amounts) {
      for (const multiplier of multipliers) {
        expect(Number.isInteger(scaleFCFA(amount, multiplier))).toBe(true);
      }
    }
  });

  it("rejette un montant de base négatif ou non entier", () => {
    expect(() => scaleFCFA(-1, 1.15)).toThrow(RangeError);
    expect(() => scaleFCFA(100.5, 1.15)).toThrow(RangeError);
  });

  it("rejette un facteur négatif", () => {
    expect(() => scaleFCFA(100_000, -0.1)).toThrow(RangeError);
  });

  it("permet à computeInvestmentScenarios de faire varier un montant FCFA ±15% sans lever d'erreur", () => {
    const run = () =>
      computeInvestmentScenarios((revMult, costMult) =>
        computeRentalInvestment(
          {
            purchasePrice: 22_000_000,
            acquisitionFeesRate: 0.08,
            monthlyRentGross: scaleFCFA(180_000, revMult),
            vacancyRate: 0.05,
            managementFeesRate: 0.08,
            majorWorksProvisionRate: 0.05 * costMult,
            nonRecoverableChargesMonthly: scaleFCFA(8_000, costMult),
            annualPropertyTax: scaleFCFA(90_000, costMult),
          },
          { mode: "credit", monthlyLoanPayment: 160_000, cashDown: 4_000_000 }
        )
      );
    expect(run).not.toThrow();
  });
});

// ---------------------------------------------------------------------------
// computeMonthlyPayment — cas limites : taux 0%, durée 0, montants négatifs
// ---------------------------------------------------------------------------

describe("computeMonthlyPayment", () => {
  it("calcule une mensualité standard", () => {
    const payment = computeMonthlyPayment(10_000_000, 0.09, 120);
    expect(payment).toBeGreaterThan(0);
    expect(Number.isInteger(payment)).toBe(true);
  });

  it("gère un taux de 0% (mensualité = capital / durée)", () => {
    const payment = computeMonthlyPayment(1_200_000, 0, 12);
    expect(payment).toBe(100_000);
  });

  it("gère une durée de 0 mois (mensualité nulle)", () => {
    expect(computeMonthlyPayment(1_000_000, 0.05, 0)).toBe(0);
  });

  it("rejette un capital négatif", () => {
    expect(() => computeMonthlyPayment(-100, 0.05, 12)).toThrow(RangeError);
  });

  it("rejette un taux négatif", () => {
    expect(() => computeMonthlyPayment(100_000, -0.01, 12)).toThrow(RangeError);
  });

  it("rejette une durée non entière ou négative", () => {
    expect(() => computeMonthlyPayment(100_000, 0.05, -1)).toThrow(RangeError);
    expect(() => computeMonthlyPayment(100_000, 0.05, 1.5)).toThrow(RangeError);
  });
});

// ---------------------------------------------------------------------------
// generateAmortizationSchedule
// ---------------------------------------------------------------------------

describe("generateAmortizationSchedule", () => {
  it("produit un tableau vide pour une durée restante de 0", () => {
    const loan = makeLoan({ remainingDurationMonths: 0 });
    expect(generateAmortizationSchedule(loan)).toEqual([]);
  });

  it("produit un tableau vide pour un capital restant de 0", () => {
    const loan = makeLoan({ principalRemaining: 0 });
    expect(generateAmortizationSchedule(loan)).toEqual([]);
  });

  it("amortit intégralement le capital à la dernière échéance, taux 0%", () => {
    const loan = makeLoan({
      tegRate: 0,
      principalRemaining: 1_200_000,
      remainingDurationMonths: 12,
      monthlyPayment: 0,
    });
    const schedule = generateAmortizationSchedule(loan);
    expect(schedule).toHaveLength(12);
    expect(schedule[schedule.length - 1]?.balance).toBe(0);
    const totalPrincipal = schedule.reduce((acc, r) => acc + r.principal, 0);
    expect(totalPrincipal).toBe(1_200_000);
    schedule.forEach((r) => expect(r.interest).toBe(0));
  });

  it("amortit intégralement le capital à taux non nul", () => {
    const loan = makeLoan({ principalRemaining: 5_000_000, remainingDurationMonths: 60, tegRate: 0.08 });
    const schedule = generateAmortizationSchedule(loan);
    expect(schedule[schedule.length - 1]?.balance).toBe(0);
  });

  it("rejette un capital restant négatif", () => {
    const loan = makeLoan({ principalRemaining: -1 });
    expect(() => generateAmortizationSchedule(loan)).toThrow(RangeError);
  });
});

// ---------------------------------------------------------------------------
// compareLoanScenarios
// ---------------------------------------------------------------------------

describe("compareLoanScenarios", () => {
  it("compare conservation, remboursement partiel, total, rééchelonnement et rachat", () => {
    const loan = makeLoan({ monthlyPayment: computeMonthlyPayment(15_000_000, 0.075, 180) });
    const results = compareLoanScenarios(loan, {
      earlyRepaymentAmount: 2_000_000,
      rescheduleNewDurationMonths: 120,
      refinanceNewRate: 0.06,
      refinanceNewDurationMonths: 150,
      refinanceFees: 100_000,
    });

    const byScenario = Object.fromEntries(results.map((r) => [r.scenario, r]));
    expect(byScenario.conservation).toBeDefined();
    expect(byScenario.remboursement_anticipe_partiel).toBeDefined();
    expect(byScenario.remboursement_anticipe_total).toBeDefined();
    expect(byScenario.reechelonnement).toBeDefined();
    expect(byScenario.rachat_credit).toBeDefined();

    // Le remboursement anticipé total doit toujours coûter capital restant + IRA.
    expect(byScenario.remboursement_anticipe_total?.totalCostRemaining).toBe(
      15_000_000 + roundFCFA(15_000_000 * 0.03)
    );

    // La comparaison porte sur le coût total restant, pas seulement la mensualité.
    expect(byScenario.rachat_credit?.totalCostRemaining).toBeGreaterThan(0);
  });

  it("ne produit que le scénario de conservation si aucune option n'est fournie", () => {
    const loan = makeLoan({ monthlyPayment: computeMonthlyPayment(15_000_000, 0.075, 180) });
    const results = compareLoanScenarios(loan, {});
    expect(results).toHaveLength(2); // conservation + remboursement total (toujours calculé)
  });
});

// ---------------------------------------------------------------------------
// Ratios d'endettement
// ---------------------------------------------------------------------------

describe("computeDebtRatio / computePoidsEngagements", () => {
  it("retourne 0 si aucun revenu renseigné (données manquantes)", () => {
    expect(computeDebtRatio([makeLoan()], [])).toBe(0);
    expect(computePoidsEngagements([makeLoan()], [], [])).toBe(0);
  });

  it("calcule le taux d'endettement bancaire sur les revenus réguliers uniquement", () => {
    const loan = makeLoan({ monthlyPayment: 200_000, borrowerInsuranceMonthly: 10_000 });
    const incomes = [makeIncome({ netMonthlyAmount: 1_000_000, isRegular: true })];
    expect(computeDebtRatio([loan], incomes)).toBeCloseTo(0.21, 5);
  });

  it("inclut loyer et soutien familial dans le poids réel des engagements", () => {
    const loan = makeLoan({ monthlyPayment: 200_000, borrowerInsuranceMonthly: 0 });
    const incomes = [makeIncome({ netMonthlyAmount: 1_000_000 })];
    const commitments = [
      { id: "c1", label: "Loyer", category: "loyer" as const, monthlyAmount: 100_000 },
      { id: "c2", label: "Soutien", category: "soutien_familial" as const, monthlyAmount: 50_000 },
    ];
    expect(computePoidsEngagements([loan], commitments, incomes)).toBeCloseTo(0.35, 5);
  });
});

// ---------------------------------------------------------------------------
// Patrimoine net
// ---------------------------------------------------------------------------

describe("computeNetWorth", () => {
  it("calcule patrimoine net = actifs - passifs", () => {
    const assets: Asset[] = [
      makeAsset({ category: "liquide", valuationAmount: 1_000_000, isEmergencyReachable48h: true }),
      makeAsset({ id: "a2", category: "productif", valuationAmount: 3_000_000 }),
    ];
    const liabilities: Liability[] = [
      { id: "l1", label: "Crédit auto", category: "credit", principalRemaining: 500_000, asOfDate: "2026-01-01" },
    ];
    const result = computeNetWorth({ assets, liabilities });
    expect(result.totalActifsBruts).toBe(4_000_000);
    expect(result.totalPassifs).toBe(500_000);
    expect(result.patrimoineNet).toBe(3_500_000);
    expect(result.liquiditeImmediate).toBe(1_000_000);
  });

  it("classe une tontine non perçue en créance bloquée, jamais en liquidité immédiate", () => {
    const assets: Asset[] = [
      makeAsset({ category: "creance_bloquee", valuationAmount: 200_000, isEmergencyReachable48h: false }),
    ];
    const result = computeNetWorth({ assets, liabilities: [] });
    expect(result.totalCreancesBloquees).toBe(200_000);
    expect(result.liquiditeImmediate).toBe(0);
  });

  it("applique la décote de liquidité sur la valeur de réalisation rapide", () => {
    const asset = makeAsset({ category: "immobilise_usage", valuationAmount: 10_000_000, liquidityDiscountRate: 0.15 });
    expect(roundFCFA(computeRealizableValue(asset))).toBe(8_500_000);
  });

  it("rejette un passif avec capital restant négatif", () => {
    const liabilities: Liability[] = [
      { id: "l1", label: "x", category: "credit", principalRemaining: -1, asOfDate: "2026-01-01" },
    ];
    expect(() => computeNetWorth({ assets: [], liabilities })).toThrow(RangeError);
  });
});

describe("computeDepreciatedValue", () => {
  it("ne déprécie pas un actif à taux 0%", () => {
    const asset = makeAsset({ valuationAmount: 1_000_000, annualDepreciationRate: 0 });
    expect(roundFCFA(computeDepreciatedValue(asset))).toBe(1_000_000);
  });

  it("déprécie un véhicule après un an révolu", () => {
    const oneYearAgo = new Date();
    oneYearAgo.setFullYear(oneYearAgo.getFullYear() - 1);
    const asset = makeAsset({
      valuationAmount: 10_000_000,
      valuationDate: oneYearAgo.toISOString().slice(0, 10),
      annualDepreciationRate: 0.2,
    });
    const value = roundFCFA(computeDepreciatedValue(asset));
    expect(value).toBeLessThan(10_000_000);
    expect(value).toBeGreaterThan(7_900_000);
    expect(value).toBeLessThan(8_100_000);
  });
});

// ---------------------------------------------------------------------------
// Score de santé financière
// ---------------------------------------------------------------------------

describe("computeHealthScore", () => {
  it("retourne un score /100 avec sous-scores transparents", () => {
    const profile: FinancialProfile = {
      incomes: [makeIncome()],
      assets: [makeAsset({ valuationAmount: 3_000_000, isEmergencyReachable48h: true })],
      liabilities: [],
      loans: [],
      fixedCommitments: [],
    };
    const result = computeHealthScore(profile, []);
    expect(result.total).toBe(result.solvabilite + result.liquidite + result.epargne + result.resilience);
    expect(result.total).toBeGreaterThanOrEqual(0);
    expect(result.total).toBeLessThanOrEqual(100);
  });

  it("marque la fiabilité comme insuffisante si aucune donnée n'est renseignée", () => {
    const profile: FinancialProfile = { incomes: [], assets: [], liabilities: [], loans: [], fixedCommitments: [] };
    const result = computeHealthScore(profile, []);
    expect(result.reliability).toBe("insuffisante");
  });

  it("ne pénalise pas un salarié qui capitalise sainement sur un seul actif productif", () => {
    const profile: FinancialProfile = {
      incomes: [makeIncome()],
      assets: [makeAsset({ category: "productif", valuationAmount: 5_000_000 })],
      liabilities: [],
      loans: [],
      fixedCommitments: [],
    };
    const result = computeHealthScore(profile, []);
    const diversificationPenalty = result.details.find((d) => d.reason.includes("actif productif"));
    expect(diversificationPenalty).toBeUndefined();
  });
});

// ---------------------------------------------------------------------------
// Budget & poches d'épargne
// ---------------------------------------------------------------------------

describe("computeBudgetSummary", () => {
  it("agrège prévisionnel, réalisé et écart par catégorie", () => {
    const summary = computeBudgetSummary([
      { id: "b1", period: "2026-01-01", category: "alimentation", plannedAmount: 100_000, actualAmount: 120_000 },
      { id: "b2", period: "2026-01-01", category: "transport_carburant", plannedAmount: 50_000, actualAmount: 40_000 },
    ]);
    expect(summary.totalPlanned).toBe(150_000);
    expect(summary.totalActual).toBe(160_000);
    expect(summary.totalEcart).toBe(-10_000);
  });

  it("rejette un montant négatif (données invalides)", () => {
    expect(() =>
      computeBudgetSummary([{ id: "b1", period: "2026-01-01", category: "loisirs", plannedAmount: -1, actualAmount: 0 }])
    ).toThrow(RangeError);
  });
});

describe("computeSavingsPocketProjection", () => {
  it("calcule le nombre de mois pour atteindre l'objectif", () => {
    const projection = computeSavingsPocketProjection({
      id: "p1",
      label: "Urgence",
      category: "urgence",
      targetAmount: 1_200_000,
      currentAmount: 200_000,
      monthlyContribution: 100_000,
    });
    expect(projection.monthsToTarget).toBe(10);
  });

  it("retourne 0 mois si la cible est déjà atteinte", () => {
    const projection = computeSavingsPocketProjection({
      id: "p1",
      label: "Urgence",
      category: "urgence",
      targetAmount: 100_000,
      currentAmount: 200_000,
      monthlyContribution: 0,
    });
    expect(projection.monthsToTarget).toBe(0);
  });

  it("retourne null si contribution nulle et objectif non atteint (donnée manquante)", () => {
    const projection = computeSavingsPocketProjection({
      id: "p1",
      label: "Urgence",
      category: "urgence",
      targetAmount: 1_000_000,
      currentAmount: 0,
      monthlyContribution: 0,
    });
    expect(projection.monthsToTarget).toBeNull();
  });
});

// ---------------------------------------------------------------------------
// Investissement
// ---------------------------------------------------------------------------

describe("computeRentalInvestment", () => {
  it("calcule rentabilité brute/nette et cash-flow mensuel", () => {
    const result = computeRentalInvestment(
      {
        purchasePrice: 30_000_000,
        acquisitionFeesRate: 0.08,
        monthlyRentGross: 250_000,
        vacancyRate: 0.05,
        managementFeesRate: 0.08,
        majorWorksProvisionRate: 0.05,
        nonRecoverableChargesMonthly: 10_000,
        annualPropertyTax: 100_000,
      },
      { mode: "credit", monthlyLoanPayment: 150_000, cashDown: 3_000_000 }
    );
    expect(result.grossYieldRate).toBeGreaterThan(0);
    expect(result.monthlyNetCashflow).toBeDefined();
    expect(Number.isInteger(result.monthlyNetCashflow)).toBe(true);
  });

  it("rejette un prix d'achat négatif", () => {
    expect(() =>
      computeRentalInvestment(
        {
          purchasePrice: -1,
          acquisitionFeesRate: 0,
          monthlyRentGross: 0,
          vacancyRate: 0,
          managementFeesRate: 0,
          majorWorksProvisionRate: 0,
          nonRecoverableChargesMonthly: 0,
          annualPropertyTax: 0,
        },
        { mode: "cash", cashDown: 0 }
      )
    ).toThrow(RangeError);
  });
});

describe("computeVtcInvestment", () => {
  it("calcule le cash-flow net en tenant compte des jours d'immobilisation", () => {
    const result = computeVtcInvestment(
      {
        vehiclePrice: 8_000_000,
        downtimeDaysPerMonth: 4,
        dailyRevenueGross: 20_000,
        maintenanceCostMonthly: 50_000,
        driverSalaryMonthly: 120_000,
        insuranceMonthly: 20_000,
        platformCommissionRate: 0.15,
        contingencyProvisionRate: 0.05,
      },
      { mode: "cash", cashDown: 8_000_000 }
    );
    expect(result.monthlyNetCashflow).toBeDefined();
  });
});

describe("computeNPV / computeIRR", () => {
  it("calcule une VAN cohérente", () => {
    const npv = computeNPV([-1_000_000, 300_000, 300_000, 300_000, 300_000, 300_000], 0.1);
    expect(npv).toBeGreaterThan(0);
  });

  it("calcule un TRI proche du taux attendu pour un flux simple", () => {
    const irr = computeIRR([-1_000_000, 1_100_000]);
    expect(irr).not.toBeNull();
    expect(irr as number).toBeCloseTo(0.1, 1);
  });

  it("retourne null si moins de deux flux sont fournis (donnée manquante)", () => {
    expect(computeIRR([-1_000_000])).toBeNull();
  });
});

describe("computeDebtVsCashArbitrage", () => {
  it("recommande le crédit quand le cash rapporte plus ailleurs que le crédit ne coûte", () => {
    const result = computeDebtVsCashArbitrage({
      projectCost: 5_000_000,
      availableCash: 5_000_000,
      loanAnnualRate: 0.06,
      loanDurationMonths: 36,
      expectedProjectAnnualReturnRate: 0.1,
      alternativeCashInvestmentAnnualReturnRate: 0.12,
    });
    expect(result.recommendation).toBe("credit");
  });

  it("ne valide jamais automatiquement sur la seule base du plafond de 33%", () => {
    const result = computeDebtVsCashArbitrage({
      projectCost: 5_000_000,
      availableCash: 5_000_000,
      loanAnnualRate: 0.2,
      loanDurationMonths: 12,
      expectedProjectAnnualReturnRate: 0.05,
      alternativeCashInvestmentAnnualReturnRate: 0.02,
    });
    expect(result.recommendation).toBe("cash");
  });
});

// ---------------------------------------------------------------------------
// Fiscalité
// ---------------------------------------------------------------------------

describe("applyTax / getApplicableTaxRate", () => {
  const taxConfig: TaxRate[] = [
    { country: "CI", revenueType: "locatif", investmentType: "immobilier", rate: 0.1, source: "DGI", validFrom: "2024-01-01" },
  ];

  it("applique le taux fiscal applicable à une date donnée", () => {
    const rate = getApplicableTaxRate(taxConfig, { country: "CI", revenueType: "locatif", investmentType: "immobilier" });
    expect(rate?.rate).toBe(0.1);
    const result = applyTax(1_000_000, rate);
    expect(result.taxAmount).toBe(100_000);
    expect(result.net).toBe(900_000);
  });

  it("retourne un net = brut avec mention explicite si aucun taux n'est configuré (donnée manquante)", () => {
    const result = applyTax(1_000_000, null);
    expect(result.net).toBe(1_000_000);
    expect(result.source).toContain("à confirmer");
  });
});

// ---------------------------------------------------------------------------
// Projections long terme
// ---------------------------------------------------------------------------

describe("computeLongTermProjection", () => {
  it("produit un point de projection par horizon demandé", () => {
    const profile: FinancialProfile = {
      incomes: [makeIncome({ netMonthlyAmount: 1_500_000 })],
      assets: [makeAsset({ category: "productif", valuationAmount: 2_000_000 })],
      liabilities: [],
      loans: [makeLoan({ monthlyPayment: computeMonthlyPayment(15_000_000, 0.075, 180) })],
      fixedCommitments: [{ id: "c1", label: "Loyer", category: "loyer", monthlyAmount: 100_000 }],
    };
    const points = computeLongTermProjection(profile, {
      inflationRate: 0.02,
      salaryGrowthRate: 0.03,
      productiveAssetReturnRate: 0.05,
      horizonYears: [1, 3, 5, 10, 20],
    });
    expect(points.map((p) => p.year)).toEqual([1, 3, 5, 10, 20]);
    points.forEach((p) => expect(Number.isInteger(p.netWorth)).toBe(true));
  });

  it("gère un profil sans aucune donnée (horizon vide ou nul)", () => {
    const profile: FinancialProfile = { incomes: [], assets: [], liabilities: [], loans: [], fixedCommitments: [] };
    const points = computeLongTermProjection(profile, {
      inflationRate: 0,
      salaryGrowthRate: 0,
      productiveAssetReturnRate: 0,
      horizonYears: [1],
    });
    expect(points).toHaveLength(1);
    expect(points[0]?.netWorth).toBe(0);
  });
});

// ---------------------------------------------------------------------------
// Journal patrimonial
// ---------------------------------------------------------------------------

describe("computeDecisionExecutionReview", () => {
  it("calcule l'écart entre prévision et dernière exécution observée", () => {
    const review = computeDecisionExecutionReview({
      id: "d1",
      decidedAt: "2026-01-01",
      title: "Épargner 100 000 FCFA/mois",
      targetMetric: "epargne_mensuelle",
      targetValue: 100_000,
      reviewHistory: [
        { date: "2026-02-01", observedValue: 80_000 },
        { date: "2026-03-01", observedValue: 90_000 },
      ],
    });
    expect(review.lastObservedValue).toBe(90_000);
    expect(review.deviation).toBe(-10_000);
  });

  it("retourne des valeurs nulles si aucune exécution n'a encore été observée", () => {
    const review = computeDecisionExecutionReview({
      id: "d1",
      decidedAt: "2026-01-01",
      title: "Nouvelle décision",
      targetMetric: "autre",
      targetValue: 0,
      reviewHistory: [],
    });
    expect(review.lastObservedValue).toBeNull();
    expect(review.deviation).toBeNull();
  });
});
