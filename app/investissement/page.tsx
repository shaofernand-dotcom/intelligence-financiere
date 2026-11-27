"use client";

import { useMemo, useState } from "react";
import { useFinancialStore } from "@/lib/store";
import {
  computeDebtVsCashArbitrage,
  computeInvestmentScenarios,
  computeRentalInvestment,
  computeVtcInvestment,
  scaleFCFA,
  type InvestmentResult,
} from "@/lib/financialEngine";
import { formatFCFA, formatPercent } from "@/lib/format";
import { StatCard } from "@/components/StatCard";
import { Trash2 } from "lucide-react";
import type { InvestmentProject, RentalInvestmentParams, VtcInvestmentParams } from "@/lib/types";

function num(params: Record<string, number | string | boolean>, key: string): number {
  const v = params[key];
  return typeof v === "number" ? v : Number(v) || 0;
}

function evaluateProject(project: InvestmentProject): InvestmentResult | null {
  const p = project.inputParams;
  const financing = { mode: project.financingMode, monthlyLoanPayment: num(p, "monthlyLoanPayment"), cashDown: num(p, "cashDown") };

  if (project.projectType === "immobilier_locatif" || project.projectType === "terrain_nu" || project.projectType === "construction") {
    const rentalParams: RentalInvestmentParams = {
      purchasePrice: num(p, "purchasePrice"),
      acquisitionFeesRate: num(p, "acquisitionFeesRate"),
      monthlyRentGross: num(p, "monthlyRentGross"),
      vacancyRate: num(p, "vacancyRate"),
      managementFeesRate: num(p, "managementFeesRate"),
      majorWorksProvisionRate: num(p, "majorWorksProvisionRate"),
      nonRecoverableChargesMonthly: num(p, "nonRecoverableChargesMonthly"),
      annualPropertyTax: num(p, "annualPropertyTax"),
    };
    return computeRentalInvestment(rentalParams, financing);
  }

  if (project.projectType === "transport_vtc") {
    const vtcParams: VtcInvestmentParams = {
      vehiclePrice: num(p, "vehiclePrice"),
      downtimeDaysPerMonth: num(p, "downtimeDaysPerMonth"),
      dailyRevenueGross: num(p, "dailyRevenueGross"),
      maintenanceCostMonthly: num(p, "maintenanceCostMonthly"),
      driverSalaryMonthly: num(p, "driverSalaryMonthly"),
      insuranceMonthly: num(p, "insuranceMonthly"),
      platformCommissionRate: num(p, "platformCommissionRate"),
      contingencyProvisionRate: num(p, "contingencyProvisionRate"),
    };
    return computeVtcInvestment(vtcParams, financing);
  }

  return null;
}

const projectTypeLabels: Record<string, string> = {
  immobilier_locatif: "Immobilier locatif",
  terrain_nu: "Terrain nu",
  construction: "Construction",
  commerce: "Commerce",
  transport_vtc: "Transport (VTC / logistique)",
  numerique: "Numérique",
  placement_financier: "Placement financier",
  formation: "Formation",
};

export default function InvestissementPage() {
  const { investmentProjects, removeInvestmentProject } = useFinancialStore();

  return (
    <div className="flex flex-col gap-8">
      <header>
        <h1 className="text-2xl font-semibold text-brand-900">Simulateur d&apos;Investissement &amp; Levier Bancaire</h1>
        <p className="text-sm text-brand-500">
          Coûts cachés obligatoires inclus — l&apos;emprunt n&apos;est jamais validé sur la seule base du plafond
          bancaire de 33%.
        </p>
      </header>

      {investmentProjects.map((project) => {
        const result = evaluateProject(project);
        if (!result) return null;
        const scenarios = computeInvestmentScenarios((revMult, costMult) => {
          const p = project.inputParams;
          if (project.projectType === "transport_vtc") {
            return computeVtcInvestment(
              {
                vehiclePrice: num(p, "vehiclePrice"),
                downtimeDaysPerMonth: num(p, "downtimeDaysPerMonth"),
                dailyRevenueGross: scaleFCFA(num(p, "dailyRevenueGross"), revMult),
                maintenanceCostMonthly: scaleFCFA(num(p, "maintenanceCostMonthly"), costMult),
                driverSalaryMonthly: num(p, "driverSalaryMonthly"),
                insuranceMonthly: num(p, "insuranceMonthly"),
                platformCommissionRate: num(p, "platformCommissionRate"),
                contingencyProvisionRate: num(p, "contingencyProvisionRate"),
              },
              { mode: project.financingMode, monthlyLoanPayment: num(p, "monthlyLoanPayment"), cashDown: num(p, "cashDown") }
            );
          }
          return computeRentalInvestment(
            {
              purchasePrice: num(p, "purchasePrice"),
              acquisitionFeesRate: num(p, "acquisitionFeesRate"),
              monthlyRentGross: scaleFCFA(num(p, "monthlyRentGross"), revMult),
              vacancyRate: num(p, "vacancyRate"),
              managementFeesRate: num(p, "managementFeesRate"),
              // majorWorksProvisionRate est un taux (%), pas un montant FCFA : aucun arrondi entier requis.
              majorWorksProvisionRate: num(p, "majorWorksProvisionRate") * costMult,
              nonRecoverableChargesMonthly: scaleFCFA(num(p, "nonRecoverableChargesMonthly"), costMult),
              annualPropertyTax: scaleFCFA(num(p, "annualPropertyTax"), costMult),
            },
            { mode: project.financingMode, monthlyLoanPayment: num(p, "monthlyLoanPayment"), cashDown: num(p, "cashDown") }
          );
        });

        return (
          <section key={project.id} className="card p-5">
            <div className="flex justify-between items-start mb-4">
              <div>
                <h2 className="font-semibold text-brand-900">{project.label}</h2>
                <p className="text-xs text-brand-500">{projectTypeLabels[project.projectType]} · Financement : {project.financingMode}</p>
              </div>
              <button onClick={() => removeInvestmentProject(project.id)} className="text-brand-400 hover:text-risk-high">
                <Trash2 size={16} />
              </button>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
              <StatCard label="Rentabilité brute" value={formatPercent(result.grossYieldRate)} />
              <StatCard label="Rentabilité nette" value={formatPercent(result.netYieldRate)} />
              <StatCard
                label="Cash-flow mensuel net"
                value={formatFCFA(result.monthlyNetCashflow)}
                tone={result.monthlyNetCashflow >= 0 ? "positive" : "negative"}
              />
              <StatCard label="ROI annuel" value={formatPercent(result.roi)} />
            </div>

            <h3 className="font-medium text-brand-800 mb-2">Scénarios (±15%)</h3>
            <div className="grid grid-cols-3 gap-4 text-sm">
              <ScenarioCard label="Pessimiste" result={scenarios.pessimiste} />
              <ScenarioCard label="Central" result={scenarios.central} />
              <ScenarioCard label="Optimiste" result={scenarios.optimiste} />
            </div>
          </section>
        );
      })}

      <DebtVsCashCalculator />
    </div>
  );
}

function ScenarioCard({ label, result }: { label: string; result: InvestmentResult }) {
  return (
    <div className="border border-brand-100 rounded-lg p-3">
      <p className="text-xs text-brand-500 mb-1">{label}</p>
      <p className="money font-medium">{formatFCFA(result.monthlyNetCashflow)}/mois</p>
      <p className="text-xs text-brand-500">ROI {formatPercent(result.roi)}</p>
    </div>
  );
}

function DebtVsCashCalculator() {
  const [projectCost, setProjectCost] = useState("5000000");
  const [availableCash, setAvailableCash] = useState("5000000");
  const [loanRate, setLoanRate] = useState("7");
  const [duration, setDuration] = useState("36");
  const [altReturn, setAltReturn] = useState("8");

  const result = useMemo(
    () =>
      computeDebtVsCashArbitrage({
        projectCost: Math.round(Number(projectCost) || 0),
        availableCash: Math.round(Number(availableCash) || 0),
        loanAnnualRate: Number(loanRate) / 100,
        loanDurationMonths: Math.round(Number(duration) || 1),
        expectedProjectAnnualReturnRate: 0,
        alternativeCashInvestmentAnnualReturnRate: Number(altReturn) / 100,
      }),
    [projectCost, availableCash, loanRate, duration, altReturn]
  );

  return (
    <section className="card p-5">
      <h2 className="font-semibold text-brand-900 mb-1">Arbitrage Crédit vs Cash</h2>
      <p className="text-xs text-brand-500 mb-4">
        « Est-il financièrement intelligent d&apos;emprunter pour ce projet compte tenu de ma situation actuelle ? »
      </p>
      <div className="flex flex-wrap gap-2 mb-4">
        <input className="input w-40" placeholder="Coût du projet" type="number" value={projectCost} onChange={(e) => setProjectCost(e.target.value)} />
        <input className="input w-40" placeholder="Cash disponible" type="number" value={availableCash} onChange={(e) => setAvailableCash(e.target.value)} />
        <input className="input w-28" placeholder="Taux crédit %" type="number" value={loanRate} onChange={(e) => setLoanRate(e.target.value)} />
        <input className="input w-28" placeholder="Durée (mois)" type="number" value={duration} onChange={(e) => setDuration(e.target.value)} />
        <input
          className="input w-40"
          placeholder="Rendement alternatif du cash %"
          type="number"
          value={altReturn}
          onChange={(e) => setAltReturn(e.target.value)}
        />
      </div>
      <div className="grid grid-cols-3 gap-4 mb-4">
        <StatCard label="Coût total du crédit" value={formatFCFA(result.totalLoanCost)} />
        <StatCard label="Opportunité du cash conservé" value={formatFCFA(result.opportunityCostOfCash)} />
        <StatCard
          label="Avantage net au crédit"
          value={formatFCFA(result.netAdvantageCredit)}
          tone={result.netAdvantageCredit > 0 ? "positive" : "negative"}
        />
      </div>
      <div
        className={`rounded-lg p-3 text-sm font-medium ${
          result.recommendation === "credit"
            ? "bg-brand-50 text-brand-700"
            : result.recommendation === "cash"
            ? "bg-amber-50 text-amber-800"
            : "bg-brand-50 text-brand-700"
        }`}
      >
        Recommandation : {result.recommendation === "credit" ? "Emprunter" : result.recommendation === "cash" ? "Financer cash" : "Indifférent"}
        <p className="font-normal mt-1">{result.rationale}</p>
      </div>
    </section>
  );
}
