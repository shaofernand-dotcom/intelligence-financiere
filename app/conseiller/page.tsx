"use client";

import { useMemo, useState } from "react";
import { useFinancialStore } from "@/lib/store";
import { computeBudgetSummary, computeDebtRatio, computeHealthScore, computeNetWorth, computePoidsEngagements } from "@/lib/financialEngine";
import type { AdvisorResponse, AdvisorSnapshot } from "@/lib/advisorTypes";
import { Send, Bot } from "lucide-react";

const suggestedQuestions = [
  "Dois-je rembourser mon crédit par anticipation ou investir ce surplus ?",
  "Comment gérer mon salaire du mois pour ne pas dépasser mon budget ?",
  "Quel est mon plafond de dépense raisonnable ce mois-ci ?",
  "Comment préparer financièrement la rentrée scolaire ?",
];

export default function ConseillerPage() {
  const store = useFinancialStore();
  const [question, setQuestion] = useState("");
  const [messages, setMessages] = useState<{ question: string; response: AdvisorResponse }[]>([]);
  const [loading, setLoading] = useState(false);

  const snapshot: AdvisorSnapshot = useMemo(() => {
    const netWorth = computeNetWorth(store);
    const healthScore = computeHealthScore(store, store.budgetLines);
    const debtRatio = computeDebtRatio(store.loans, store.incomes);
    const poidsEngagements = computePoidsEngagements(store.loans, store.fixedCommitments, store.incomes);
    const monthlyIncome = store.incomes.reduce((acc, i) => acc + i.netMonthlyAmount, 0);
    const budget = computeBudgetSummary(store.budgetLines);
    return {
      netWorth,
      healthScore,
      debtRatio,
      poidsEngagements,
      monthlyIncome,
      resteADepenser: budget.totalPlanned - budget.totalActual,
    };
  }, [store]);

  const ask = async (q: string) => {
    if (!q.trim()) return;
    setLoading(true);
    try {
      const res = await fetch("/api/advisor", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: q, snapshot }),
      });
      const data: AdvisorResponse = await res.json();
      setMessages((prev) => [...prev, { question: q, response: data }]);
      setQuestion("");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <header>
        <h1 className="text-2xl font-semibold text-brand-900">Conseiller Financier IA</h1>
        <p className="text-sm text-brand-500">
          Analyse côté serveur à partir des résultats déjà calculés par le moteur financier — jamais de calcul côté IA.
        </p>
      </header>

      <div className="flex flex-wrap gap-2">
        {suggestedQuestions.map((q) => (
          <button key={q} onClick={() => ask(q)} className="btn-secondary rounded-full px-3 py-1.5 text-xs">
            {q}
          </button>
        ))}
      </div>

      <div className="flex flex-col gap-4">
        {messages.map((m, idx) => (
          <div key={idx} className="flex flex-col gap-2">
            <div className="self-end bg-brand-500 text-white rounded-2xl px-4 py-2 max-w-xl text-sm">{m.question}</div>
            <div className="self-start bg-white border border-brand-100 rounded-2xl px-4 py-3 max-w-2xl text-sm whitespace-pre-wrap">
              <div className="flex items-center gap-2 text-xs text-brand-500 mb-2">
                <Bot size={14} /> {m.response.source === "anthropic" ? "Analyse Claude" : "Moteur de repli déterministe"}
              </div>
              {m.response.advice}
            </div>
          </div>
        ))}
        {messages.length === 0 && (
          <p className="text-sm text-brand-400">Posez une question ou choisissez une suggestion ci-dessus.</p>
        )}
      </div>

      <div className="flex gap-2 sticky bottom-0 bg-white/80 backdrop-blur py-2">
        <input
          className="input flex-1"
          placeholder="Posez votre question financière…"
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && ask(question)}
        />
        <button className="btn flex items-center gap-1" onClick={() => ask(question)} disabled={loading}>
          <Send size={16} /> {loading ? "…" : "Envoyer"}
        </button>
      </div>
    </div>
  );
}
