"use client";

import { useMemo, useState } from "react";
import { useFinancialStore } from "@/lib/store";
import { compareLoanScenarios, computeRemainingCost } from "@/lib/financialEngine";
import { formatFCFA, formatPercent } from "@/lib/format";
import { StatCard } from "@/components/StatCard";
import { Trash2 } from "lucide-react";
import type { Loan } from "@/lib/types";

const scenarioLabels: Record<string, string> = {
  conservation: "Conservation",
  remboursement_anticipe_partiel: "Remb. anticipé partiel",
  remboursement_anticipe_total: "Remb. anticipé total",
  reechelonnement: "Rééchelonnement",
  rachat_credit: "Rachat de crédit",
};

export default function CreditPage() {
  const { loans, addLoan, removeLoan } = useFinancialStore();
  const [selectedId, setSelectedId] = useState<string | null>(loans[0]?.id ?? null);
  const selectedLoan = loans.find((l) => l.id === selectedId) ?? loans[0] ?? null;

  return (
    <div className="flex flex-col gap-8">
      <header>
        <h1 className="text-2xl font-semibold text-brand-900">Ingénierie &amp; Simulation de Crédit</h1>
        <p className="text-sm text-brand-500">
          La comparaison porte sur le coût total restant à payer, jamais sur la seule mensualité.
        </p>
      </header>

      <LoanForm onAdd={addLoan} />

      <section className="card p-5">
        <h2 className="font-semibold text-brand-900 mb-3">Mes crédits</h2>
        <div className="flex flex-wrap gap-2 mb-4">
          {loans.map((loan) => (
            <button
              key={loan.id}
              onClick={() => setSelectedId(loan.id)}
              className={`px-3 py-1.5 rounded-full text-sm border ${
                selectedLoan?.id === loan.id ? "bg-brand-500 text-white border-brand-500" : "border-brand-200 text-brand-700"
              }`}
            >
              {loan.label}
            </button>
          ))}
        </div>
        {loans.length === 0 && <p className="text-sm text-brand-400">Aucun crédit enregistré.</p>}
      </section>

      {selectedLoan && <LoanDetail loan={selectedLoan} onRemove={() => removeLoan(selectedLoan.id)} />}
    </div>
  );
}

function LoanForm({ onAdd }: { onAdd: (loan: Omit<Loan, "id">) => void }) {
  const [form, setForm] = useState({
    label: "",
    initialAmount: "",
    principalRemaining: "",
    tegRate: "",
    remainingDurationMonths: "",
    monthlyPayment: "",
    borrowerInsuranceMonthly: "0",
    earlyRepaymentPenaltyRate: "3",
  });

  const submit = () => {
    const principal = Number(form.principalRemaining);
    const duration = Number(form.remainingDurationMonths);
    if (!form.label || !Number.isFinite(principal) || principal < 0 || !Number.isInteger(duration)) return;
    onAdd({
      label: form.label,
      initialAmount: Math.round(Number(form.initialAmount) || principal),
      principalRemaining: Math.round(principal),
      nominalRate: Number(form.tegRate) / 100,
      tegRate: Number(form.tegRate) / 100,
      rateType: "fixe",
      initialDurationMonths: duration,
      remainingDurationMonths: duration,
      monthlyPayment: Math.round(Number(form.monthlyPayment) || 0),
      borrowerInsuranceMonthly: Math.round(Number(form.borrowerInsuranceMonthly) || 0),
      originationFees: 0,
      earlyRepaymentPenaltyRate: Number(form.earlyRepaymentPenaltyRate) / 100,
      startDate: new Date().toISOString().slice(0, 10),
    });
    setForm({ ...form, label: "", principalRemaining: "", remainingDurationMonths: "", monthlyPayment: "" });
  };

  return (
    <section className="card p-5">
      <h2 className="font-semibold text-brand-900 mb-3">Ajouter un crédit</h2>
      <div className="flex flex-wrap gap-2">
        <input className="input" placeholder="Libellé" value={form.label} onChange={(e) => setForm({ ...form, label: e.target.value })} />
        <input
          className="input w-40"
          placeholder="Capital restant dû"
          type="number"
          value={form.principalRemaining}
          onChange={(e) => setForm({ ...form, principalRemaining: e.target.value })}
        />
        <input
          className="input w-28"
          placeholder="TEG % annuel"
          type="number"
          value={form.tegRate}
          onChange={(e) => setForm({ ...form, tegRate: e.target.value })}
        />
        <input
          className="input w-32"
          placeholder="Durée restante (mois)"
          type="number"
          value={form.remainingDurationMonths}
          onChange={(e) => setForm({ ...form, remainingDurationMonths: e.target.value })}
        />
        <input
          className="input w-32"
          placeholder="Mensualité (0 = auto)"
          type="number"
          value={form.monthlyPayment}
          onChange={(e) => setForm({ ...form, monthlyPayment: e.target.value })}
        />
        <input
          className="input w-28"
          placeholder="Assurance/mois"
          type="number"
          value={form.borrowerInsuranceMonthly}
          onChange={(e) => setForm({ ...form, borrowerInsuranceMonthly: e.target.value })}
        />
        <input
          className="input w-28"
          placeholder="IRA %"
          type="number"
          value={form.earlyRepaymentPenaltyRate}
          onChange={(e) => setForm({ ...form, earlyRepaymentPenaltyRate: e.target.value })}
        />
        <button className="btn" onClick={submit}>
          Ajouter
        </button>
      </div>
    </section>
  );
}

function LoanDetail({ loan, onRemove }: { loan: Loan; onRemove: () => void }) {
  const remaining = useMemo(() => computeRemainingCost(loan), [loan]);
  const [earlyRepayment, setEarlyRepayment] = useState("");
  const [rescheduleDuration, setRescheduleDuration] = useState("");
  const [refinanceRate, setRefinanceRate] = useState("");
  const [refinanceDuration, setRefinanceDuration] = useState("");
  const [refinanceFees, setRefinanceFees] = useState("");

  const scenarios = useMemo(
    () =>
      compareLoanScenarios(loan, {
        earlyRepaymentAmount: earlyRepayment ? Math.round(Number(earlyRepayment)) : undefined,
        rescheduleNewDurationMonths: rescheduleDuration ? Math.round(Number(rescheduleDuration)) : undefined,
        refinanceNewRate: refinanceRate ? Number(refinanceRate) / 100 : undefined,
        refinanceNewDurationMonths: refinanceDuration ? Math.round(Number(refinanceDuration)) : undefined,
        refinanceFees: refinanceFees ? Math.round(Number(refinanceFees)) : undefined,
      }),
    [loan, earlyRepayment, rescheduleDuration, refinanceRate, refinanceDuration, refinanceFees]
  );

  return (
    <section className="card p-5">
      <div className="flex justify-between items-start mb-4">
        <h2 className="font-semibold text-brand-900">{loan.label}</h2>
        <button onClick={onRemove} className="text-brand-400 hover:text-risk-high">
          <Trash2 size={16} />
        </button>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
        <StatCard label="Capital restant dû" value={formatFCFA(loan.principalRemaining)} />
        <StatCard label="TEG" value={formatPercent(loan.tegRate)} />
        <StatCard label="Durée restante" value={`${loan.remainingDurationMonths} mois`} />
        <StatCard label="Coût total restant" value={formatFCFA(remaining.totalRemainingPayments)} />
      </div>

      <h3 className="font-medium text-brand-800 mb-2">Comparateur de scénarios</h3>
      <div className="flex flex-wrap gap-2 mb-4">
        <input
          className="input w-44"
          placeholder="Remb. anticipé partiel (FCFA)"
          type="number"
          value={earlyRepayment}
          onChange={(e) => setEarlyRepayment(e.target.value)}
        />
        <input
          className="input w-44"
          placeholder="Rééchelonnement — nouvelle durée (mois)"
          type="number"
          value={rescheduleDuration}
          onChange={(e) => setRescheduleDuration(e.target.value)}
        />
        <input
          className="input w-32"
          placeholder="Rachat — nouveau taux %"
          type="number"
          value={refinanceRate}
          onChange={(e) => setRefinanceRate(e.target.value)}
        />
        <input
          className="input w-36"
          placeholder="Rachat — durée (mois)"
          type="number"
          value={refinanceDuration}
          onChange={(e) => setRefinanceDuration(e.target.value)}
        />
        <input
          className="input w-32"
          placeholder="Frais de rachat"
          type="number"
          value={refinanceFees}
          onChange={(e) => setRefinanceFees(e.target.value)}
        />
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-brand-500 border-b border-brand-100">
              <th className="py-2 pr-4">Scénario</th>
              <th className="py-2 pr-4">Coût total restant</th>
              <th className="py-2 pr-4">Économie vs conservation</th>
              <th className="py-2 pr-4">Nouvelle mensualité</th>
              <th className="py-2 pr-4">Coût ponctuel (IRA/frais)</th>
            </tr>
          </thead>
          <tbody>
            {scenarios.map((s) => (
              <tr key={s.scenario} className="border-b border-brand-50">
                <td className="py-2 pr-4 font-medium">{scenarioLabels[s.scenario]}</td>
                <td className="py-2 pr-4 money">{formatFCFA(s.totalCostRemaining)}</td>
                <td className={`py-2 pr-4 money ${s.interestSavingsVsConservation > 0 ? "text-brand-600" : "text-risk-high"}`}>
                  {formatFCFA(s.interestSavingsVsConservation)}
                </td>
                <td className="py-2 pr-4 money">{formatFCFA(s.newMonthlyPayment)}</td>
                <td className="py-2 pr-4 money">{formatFCFA(s.oneTimeCost)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
