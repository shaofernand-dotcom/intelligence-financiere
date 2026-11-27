"use client";

import { useMemo, useState } from "react";
import { useFinancialStore } from "@/lib/store";
import { computeBudgetSummary, computeSavingsPocketProjection } from "@/lib/financialEngine";
import { formatFCFA } from "@/lib/format";
import { StatCard } from "@/components/StatCard";
import { Trash2 } from "lucide-react";
import type { BudgetCategory, SavingsPocketCategory } from "@/lib/types";

const categoryLabels: Record<BudgetCategory, string> = {
  logement: "Logement",
  alimentation: "Alimentation",
  eau_electricite: "Eau / Électricité (CIE / SODECI)",
  transport_carburant: "Transport / Carburant",
  scolarite: "Scolarité",
  sante: "Santé",
  assurances: "Assurances",
  soutien_familial: "Soutien familial",
  dimes_dons: "Dîmes / Offrandes / Dons",
  abonnements: "Abonnements",
  loisirs: "Loisirs",
  remboursements_credits: "Remboursements crédits",
  investissements: "Investissements",
  imprevus: "Imprévus",
};

const pocketLabels: Record<SavingsPocketCategory, string> = {
  urgence: "Fonds d'urgence",
  precaution: "Précaution",
  scolarite: "Scolarité",
  famille: "Famille",
  projets: "Projets",
  investissement: "Investissement",
  retraite: "Retraite",
};

function currentPeriod(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-01`;
}

export default function BudgetPage() {
  const { budgetLines, upsertBudgetLine, removeBudgetLine } = useFinancialStore();
  const period = currentPeriod();
  const linesThisMonth = budgetLines.filter((l) => l.period === period);
  const summary = useMemo(() => computeBudgetSummary(linesThisMonth), [linesThisMonth]);

  const existingCategories = new Set(linesThisMonth.map((l) => l.category));
  const availableCategories = (Object.keys(categoryLabels) as BudgetCategory[]).filter(
    (c) => !existingCategories.has(c)
  );

  const [newCategory, setNewCategory] = useState<BudgetCategory | "">("");
  const [newPlanned, setNewPlanned] = useState("");

  const addCategory = () => {
    if (!newCategory) return;
    const planned = Number(newPlanned) || 0;
    upsertBudgetLine({ period, category: newCategory, plannedAmount: Math.round(planned), actualAmount: 0 });
    setNewCategory("");
    setNewPlanned("");
  };

  return (
    <div className="flex flex-col gap-8">
      <header>
        <h1 className="text-2xl font-semibold text-brand-900">Budget, Flux &amp; Poches d&apos;épargne</h1>
        <p className="text-sm text-brand-500">Mois en cours : {period.slice(0, 7)}</p>
      </header>

      <section className="grid grid-cols-2 md:grid-cols-3 gap-4">
        <StatCard label="Prévisionnel total" value={formatFCFA(summary.totalPlanned)} />
        <StatCard label="Réalisé total" value={formatFCFA(summary.totalActual)} />
        <StatCard
          label="Reste à dépenser"
          value={formatFCFA(summary.totalEcart)}
          tone={summary.totalEcart < 0 ? "negative" : "positive"}
        />
      </section>

      <section className="card p-5">
        <h2 className="font-semibold text-brand-900 mb-3">Catégories de dépenses UEMOA</h2>
        <div className="flex flex-wrap gap-2 mb-4">
          <select className="input" value={newCategory} onChange={(e) => setNewCategory(e.target.value as BudgetCategory)}>
            <option value="">Ajouter une catégorie…</option>
            {availableCategories.map((c) => (
              <option key={c} value={c}>
                {categoryLabels[c]}
              </option>
            ))}
          </select>
          <input
            className="input w-40"
            placeholder="Budget prévisionnel"
            type="number"
            value={newPlanned}
            onChange={(e) => setNewPlanned(e.target.value)}
          />
          <button className="btn" onClick={addCategory}>
            Ajouter
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-brand-500 border-b border-brand-100">
                <th className="py-2 pr-4 font-medium">Catégorie</th>
                <th className="py-2 pr-4 font-medium">Prévisionnel</th>
                <th className="py-2 pr-4 font-medium">Réalisé</th>
                <th className="py-2 pr-4 font-medium">Écart</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {linesThisMonth.map((line) => (
                <tr key={line.id} className="border-b border-brand-50">
                  <td className="py-2 pr-4">{categoryLabels[line.category]}</td>
                  <td className="py-2 pr-4 money">
                    <input
                      className="input w-28"
                      type="number"
                      defaultValue={line.plannedAmount}
                      onBlur={(e) =>
                        upsertBudgetLine({ id: line.id, period, category: line.category, plannedAmount: Math.max(0, Math.round(Number(e.target.value) || 0)), actualAmount: line.actualAmount })
                      }
                    />
                  </td>
                  <td className="py-2 pr-4 money">
                    <input
                      className="input w-28"
                      type="number"
                      defaultValue={line.actualAmount}
                      onBlur={(e) =>
                        upsertBudgetLine({ id: line.id, period, category: line.category, plannedAmount: line.plannedAmount, actualAmount: Math.max(0, Math.round(Number(e.target.value) || 0)) })
                      }
                    />
                  </td>
                  <td className={`py-2 pr-4 money font-medium ${line.plannedAmount - line.actualAmount < 0 ? "text-risk-high" : "text-brand-600"}`}>
                    {formatFCFA(line.plannedAmount - line.actualAmount)}
                  </td>
                  <td className="py-2 text-right">
                    <button onClick={() => removeBudgetLine(line.id)} className="text-brand-400 hover:text-risk-high">
                      <Trash2 size={16} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <SavingsPocketsSection />
    </div>
  );
}

function SavingsPocketsSection() {
  const { savingsPockets, addSavingsPocket, updateSavingsPocket, removeSavingsPocket } = useFinancialStore();
  const [label, setLabel] = useState("");
  const [category, setCategory] = useState<SavingsPocketCategory>("urgence");
  const [target, setTarget] = useState("");
  const [current, setCurrent] = useState("");
  const [contribution, setContribution] = useState("");

  const submit = () => {
    const targetAmount = Number(target);
    if (!label || !Number.isFinite(targetAmount) || targetAmount < 0) return;
    addSavingsPocket({
      label,
      category,
      targetAmount: Math.round(targetAmount),
      currentAmount: Math.round(Number(current) || 0),
      monthlyContribution: Math.round(Number(contribution) || 0),
    });
    setLabel("");
    setTarget("");
    setCurrent("");
    setContribution("");
  };

  return (
    <section className="card p-5">
      <h2 className="font-semibold text-brand-900 mb-3">Poches d&apos;épargne</h2>
      <div className="flex flex-wrap gap-2 mb-4">
        <input className="input" placeholder="Libellé" value={label} onChange={(e) => setLabel(e.target.value)} />
        <select className="input" value={category} onChange={(e) => setCategory(e.target.value as SavingsPocketCategory)}>
          {Object.entries(pocketLabels).map(([value, l]) => (
            <option key={value} value={value}>
              {l}
            </option>
          ))}
        </select>
        <input className="input w-32" placeholder="Objectif" type="number" value={target} onChange={(e) => setTarget(e.target.value)} />
        <input className="input w-32" placeholder="Montant actuel" type="number" value={current} onChange={(e) => setCurrent(e.target.value)} />
        <input
          className="input w-32"
          placeholder="Effort mensuel"
          type="number"
          value={contribution}
          onChange={(e) => setContribution(e.target.value)}
        />
        <button className="btn" onClick={submit}>
          Ajouter
        </button>
      </div>

      <div className="grid md:grid-cols-2 gap-4">
        {savingsPockets.map((pocket) => {
          const projection = computeSavingsPocketProjection(pocket);
          const pct = Math.min(100, (pocket.currentAmount / Math.max(1, pocket.targetAmount)) * 100);
          return (
            <div key={pocket.id} className="border border-brand-100 rounded-lg p-4">
              <div className="flex justify-between items-start mb-2">
                <div>
                  <p className="font-medium text-brand-900">{pocket.label}</p>
                  <p className="text-xs text-brand-500">{pocketLabels[pocket.category]}</p>
                </div>
                <button onClick={() => removeSavingsPocket(pocket.id)} className="text-brand-400 hover:text-risk-high">
                  <Trash2 size={16} />
                </button>
              </div>
              <div className="h-2 rounded-full bg-brand-100 mb-2">
                <div className="h-2 rounded-full bg-brand-500" style={{ width: `${pct}%` }} />
              </div>
              <p className="text-sm money">
                {formatFCFA(pocket.currentAmount)} / {formatFCFA(pocket.targetAmount)}
              </p>
              <p className="text-xs text-brand-500 mt-1">
                Effort mensuel : {formatFCFA(pocket.monthlyContribution)}
                {projection.monthsToTarget !== null && projection.monthsToTarget > 0 && (
                  <> — objectif atteint en {projection.monthsToTarget} mois ({projection.estimatedDate})</>
                )}
                {projection.monthsToTarget === null && " — renseignez un effort mensuel pour estimer la date."}
              </p>
              <input
                type="range"
                min={0}
                max={pocket.targetAmount}
                value={pocket.currentAmount}
                onChange={(e) => updateSavingsPocket(pocket.id, { currentAmount: Number(e.target.value) })}
                className="w-full mt-2"
              />
            </div>
          );
        })}
      </div>
    </section>
  );
}
