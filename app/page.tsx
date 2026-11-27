"use client";

import { useMemo } from "react";
import { useFinancialStore } from "@/lib/store";
import {
  computeBudgetSummary,
  computeDebtRatio,
  computeHealthScore,
  computeNetWorth,
  computePoidsEngagements,
} from "@/lib/financialEngine";
import { formatFCFA, formatPercent } from "@/lib/format";
import { StatCard } from "@/components/StatCard";
import { AlertTriangle, ArrowRight } from "lucide-react";
import Link from "next/link";

export default function DashboardPage() {
  const store = useFinancialStore();

  const netWorth = useMemo(() => computeNetWorth(store), [store]);
  const health = useMemo(() => computeHealthScore(store, store.budgetLines), [store]);
  const budget = useMemo(() => computeBudgetSummary(store.budgetLines), [store.budgetLines]);
  const debtRatio = useMemo(() => computeDebtRatio(store.loans, store.incomes), [store.loans, store.incomes]);
  const poidsEngagements = useMemo(
    () => computePoidsEngagements(store.loans, store.fixedCommitments, store.incomes),
    [store.loans, store.fixedCommitments, store.incomes]
  );

  const monthlyIncome = store.incomes.reduce((acc, i) => acc + i.netMonthlyAmount, 0);
  const resteADepenser = budget.totalPlanned - budget.totalActual;

  const priorityActions = useMemo(() => {
    const actions: string[] = [];
    if (debtRatio > 0.33) {
      actions.push(
        `Taux d'endettement bancaire à ${formatPercent(debtRatio)} — au-dessus du seuil prudentiel de 33%, éviter tout nouvel engagement de crédit.`
      );
    }
    if (resteADepenser < 0) {
      actions.push(`Dépassement budgétaire de ${formatFCFA(Math.abs(resteADepenser))} ce mois — revoir les postes en écart.`);
    }
    const lowPockets = store.savingsPockets.filter((p) => p.currentAmount < p.targetAmount * 0.3);
    if (lowPockets.length > 0) {
      actions.push(`${lowPockets.length} poche(s) d'épargne sous 30% de l'objectif : ${lowPockets.map((p) => p.label).join(", ")}.`);
    }
    if (actions.length < 3) {
      actions.push("Vérifier la fraîcheur des valorisations d'actifs (> 12 mois) dans le Module Profil & Bilan.");
    }
    return actions.slice(0, 3);
  }, [debtRatio, resteADepenser, store.savingsPockets]);

  return (
    <div className="flex flex-col gap-8">
      <header>
        <h1 className="text-2xl font-semibold text-brand-900">Tableau de bord</h1>
        <p className="text-sm text-brand-500">Synthèse de votre situation financière — mode local démo (modifiable).</p>
      </header>

      <section>
        <h2 className="text-sm font-semibold uppercase tracking-wide text-brand-500 mb-3">Mon Argent</h2>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <StatCard label="Revenus nets mensuels" value={formatFCFA(monthlyIncome)} />
          <StatCard
            label="Reste à dépenser (mois)"
            value={formatFCFA(resteADepenser)}
            tone={resteADepenser < 0 ? "negative" : "positive"}
          />
          <StatCard label="Taux d'endettement bancaire" value={formatPercent(debtRatio)} tone={debtRatio > 0.33 ? "negative" : "default"} />
          <StatCard label="Poids réel des engagements" value={formatPercent(poidsEngagements)} />
        </div>
      </section>

      <section>
        <h2 className="text-sm font-semibold uppercase tracking-wide text-brand-500 mb-3">Ma Situation</h2>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <StatCard label="Patrimoine net" value={formatFCFA(netWorth.patrimoineNet)} tone="positive" />
          <StatCard label="Patrimoine net réalisable" value={formatFCFA(netWorth.patrimoineNetRealisable)} />
          <StatCard label="Liquidité immédiate (48h)" value={formatFCFA(netWorth.liquiditeImmediate)} />
          <StatCard
            label="Score de santé financière"
            value={`${health.total} / 100`}
            sub={`Fiabilité : ${health.reliability}`}
            tone={health.total >= 60 ? "positive" : health.total >= 40 ? "default" : "negative"}
          />
        </div>
        <p className="text-xs text-brand-500 mt-2 flex items-center gap-1">
          <AlertTriangle size={12} /> Indicateur pédagogique, non une notation bancaire officielle.
        </p>
      </section>

      <section>
        <h2 className="text-sm font-semibold uppercase tracking-wide text-brand-500 mb-3">Mon Avenir</h2>
        <div className="card p-5 flex items-center justify-between">
          <div>
            <p className="text-sm text-brand-700">
              Consultez les projections à 1, 3, 5, 10 et 20 ans de votre patrimoine net et de votre cash-flow.
            </p>
          </div>
          <Link href="/projections" className="inline-flex items-center gap-1 text-brand-600 font-medium text-sm">
            Voir les projections <ArrowRight size={16} />
          </Link>
        </div>
      </section>

      <section>
        <h2 className="text-sm font-semibold uppercase tracking-wide text-brand-500 mb-3">
          Mes Décisions — 3 actions prioritaires du mois
        </h2>
        <ul className="card divide-y divide-brand-100">
          {priorityActions.map((action, idx) => (
            <li key={idx} className="p-4 text-sm text-brand-800 flex gap-3">
              <span className="font-semibold text-brand-500">{idx + 1}.</span>
              {action}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
