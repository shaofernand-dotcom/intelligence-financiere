"use client";

import { useState } from "react";
import { useFinancialStore } from "@/lib/store";
import { computeDecisionExecutionReview } from "@/lib/financialEngine";
import { formatFCFA, formatDate } from "@/lib/format";
import { Trash2, Plus } from "lucide-react";
import type { DecisionTargetMetric } from "@/lib/types";

const metricLabels: Record<DecisionTargetMetric, string> = {
  epargne_mensuelle: "Épargne mensuelle",
  patrimoine_net: "Patrimoine net",
  remboursement_anticipe: "Remboursement anticipé",
  autre: "Autre",
};

export default function JournalPage() {
  const { decisions, addDecision, addDecisionReview, removeDecision } = useFinancialStore();

  const [title, setTitle] = useState("");
  const [justification, setJustification] = useState("");
  const [targetMetric, setTargetMetric] = useState<DecisionTargetMetric>("epargne_mensuelle");
  const [targetValue, setTargetValue] = useState("");
  const [decidedAt, setDecidedAt] = useState(new Date().toISOString().slice(0, 10));

  const submit = () => {
    const value = Number(targetValue);
    if (!title || !Number.isFinite(value)) return;
    addDecision({ title, justification, targetMetric, targetValue: Math.round(value), decidedAt });
    setTitle("");
    setJustification("");
    setTargetValue("");
  };

  return (
    <div className="flex flex-col gap-8">
      <header>
        <h1 className="text-2xl font-semibold text-brand-900">Historique &amp; Performance des Décisions</h1>
        <p className="text-sm text-brand-500">Journal patrimonial — prévision initiale vs exécution réelle.</p>
      </header>

      <section className="card p-5">
        <h2 className="font-semibold text-brand-900 mb-3">Enregistrer une décision</h2>
        <div className="flex flex-wrap gap-2">
          <input className="input flex-1 min-w-[200px]" placeholder="Titre (ex: Épargner +100 000 FCFA/mois)" value={title} onChange={(e) => setTitle(e.target.value)} />
          <input className="input" type="date" value={decidedAt} onChange={(e) => setDecidedAt(e.target.value)} />
          <select className="input" value={targetMetric} onChange={(e) => setTargetMetric(e.target.value as DecisionTargetMetric)}>
            {Object.entries(metricLabels).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
          <input className="input w-36" placeholder="Objectif chiffré" type="number" value={targetValue} onChange={(e) => setTargetValue(e.target.value)} />
          <input
            className="input flex-1 min-w-[200px]"
            placeholder="Justification initiale"
            value={justification}
            onChange={(e) => setJustification(e.target.value)}
          />
          <button className="btn" onClick={submit}>
            Enregistrer
          </button>
        </div>
      </section>

      <div className="flex flex-col gap-4">
        {decisions.map((decision) => {
          const review = computeDecisionExecutionReview(decision);
          return (
            <section key={decision.id} className="card p-5">
              <div className="flex justify-between items-start mb-2">
                <div>
                  <p className="font-semibold text-brand-900">{decision.title}</p>
                  <p className="text-xs text-brand-500">
                    Décidée le {formatDate(decision.decidedAt)} · {metricLabels[decision.targetMetric]} ·
                    Objectif : <span className="money">{formatFCFA(decision.targetValue)}</span>
                  </p>
                  {decision.justification && <p className="text-sm text-brand-700 mt-1">{decision.justification}</p>}
                </div>
                <button onClick={() => removeDecision(decision.id)} className="text-brand-400 hover:text-risk-high">
                  <Trash2 size={16} />
                </button>
              </div>

              {review.lastObservedValue !== null ? (
                <div
                  className={`rounded-lg p-3 text-sm mb-3 ${
                    (review.deviation ?? 0) < 0 ? "bg-amber-50 text-amber-800" : "bg-brand-50 text-brand-700"
                  }`}
                >
                  Dernière observation ({review.lastReviewDate && formatDate(review.lastReviewDate)}) :{" "}
                  <span className="money font-medium">{formatFCFA(review.lastObservedValue)}</span> — écart de{" "}
                  <span className="money font-medium">{formatFCFA(review.deviation ?? 0)}</span> vs objectif.
                </div>
              ) : (
                <p className="text-sm text-brand-400 mb-3">Aucune exécution observée encore.</p>
              )}

              <AddReviewForm onAdd={(review) => addDecisionReview(decision.id, review)} />

              {decision.reviewHistory.length > 0 && (
                <ul className="mt-3 text-xs text-brand-500 flex flex-col gap-1">
                  {decision.reviewHistory.map((r, idx) => (
                    <li key={idx}>
                      {formatDate(r.date)} — {formatFCFA(r.observedValue)} {r.note && `(${r.note})`}
                    </li>
                  ))}
                </ul>
              )}
            </section>
          );
        })}
      </div>
    </div>
  );
}

function AddReviewForm({ onAdd }: { onAdd: (review: { date: string; observedValue: number; note?: string }) => void }) {
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [value, setValue] = useState("");
  const [note, setNote] = useState("");

  const submit = () => {
    const observedValue = Number(value);
    if (!Number.isFinite(observedValue)) return;
    onAdd({ date, observedValue: Math.round(observedValue), note: note || undefined });
    setValue("");
    setNote("");
  };

  return (
    <div className="flex flex-wrap gap-2">
      <input className="input" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
      <input className="input w-36" placeholder="Valeur observée" type="number" value={value} onChange={(e) => setValue(e.target.value)} />
      <input className="input flex-1 min-w-[150px]" placeholder="Note (optionnel)" value={note} onChange={(e) => setNote(e.target.value)} />
      <button className="btn-secondary rounded-lg px-3 py-1.5 text-sm flex items-center gap-1" onClick={submit}>
        <Plus size={14} /> Ajouter une observation
      </button>
    </div>
  );
}
