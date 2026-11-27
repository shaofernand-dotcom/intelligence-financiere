"use client";

import { useMemo, useState, type ReactNode } from "react";
import { useFinancialStore } from "@/lib/store";
import { computeHealthScore, computeNetWorth, isValuationStale } from "@/lib/financialEngine";
import { formatFCFA, formatPercent } from "@/lib/format";
import { StatCard } from "@/components/StatCard";
import { Trash2, AlertTriangle } from "lucide-react";
import type { AssetCategory, FixedCommitmentCategory, IncomeCategory, LiabilityCategory } from "@/lib/types";

const incomeCategories: { value: IncomeCategory; label: string }[] = [
  { value: "salaire", label: "Salaire" },
  { value: "independant", label: "Indépendant" },
  { value: "locatif", label: "Locatif" },
  { value: "pension", label: "Pension" },
  { value: "autre", label: "Autre" },
];

const assetCategories: { value: AssetCategory; label: string }[] = [
  { value: "liquide", label: "Liquide" },
  { value: "immobilise_usage", label: "Immobilisé (usage)" },
  { value: "productif", label: "Productif" },
  { value: "creance_bloquee", label: "Créance bloquée" },
];

const liabilityCategories: { value: LiabilityCategory; label: string }[] = [
  { value: "credit", label: "Crédit" },
  { value: "dette_personnelle", label: "Dette personnelle" },
  { value: "engagement_ferme", label: "Engagement ferme" },
];

const commitmentCategories: { value: FixedCommitmentCategory; label: string }[] = [
  { value: "loyer", label: "Loyer" },
  { value: "soutien_familial", label: "Soutien familial" },
  { value: "scolarite", label: "Scolarité" },
  { value: "autre", label: "Autre" },
];

export default function ProfilPage() {
  const store = useFinancialStore();
  const netWorth = useMemo(() => computeNetWorth(store), [store]);
  const health = useMemo(() => computeHealthScore(store, store.budgetLines), [store]);

  return (
    <div className="flex flex-col gap-8">
      <header>
        <h1 className="text-2xl font-semibold text-brand-900">Profil, Bilan Patrimonial &amp; Score de Santé</h1>
        <p className="text-sm text-brand-500">CRUD complet de vos revenus, actifs, passifs et engagements fixes.</p>
      </header>

      <section className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <StatCard label="Actifs bruts" value={formatFCFA(netWorth.totalActifsBruts)} />
        <StatCard label="Passifs réels" value={formatFCFA(netWorth.totalPassifs)} tone="negative" />
        <StatCard label="Patrimoine net" value={formatFCFA(netWorth.patrimoineNet)} tone="positive" />
        <StatCard label="Valeur réalisable (décote)" value={formatFCFA(netWorth.totalActifsValeurRealisation)} />
      </section>

      <section className="card p-5">
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-semibold text-brand-900">Score de santé financière</h2>
          <span className="text-2xl font-bold text-brand-700 money">{health.total} / 100</span>
        </div>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-4">
          <ScoreBar label="Solvabilité" value={health.solvabilite} max={30} />
          <ScoreBar label="Liquidité d'urgence" value={health.liquidite} max={25} />
          <ScoreBar label="Capacité d'épargne" value={health.epargne} max={25} />
          <ScoreBar label="Résilience & diversification" value={health.resilience} max={20} />
        </div>
        <p className="text-xs inline-flex items-center gap-1 rounded-full bg-brand-50 px-2 py-1 text-brand-700 mb-3">
          Fiabilité des données : {health.reliability}
        </p>
        {health.details.length > 0 && (
          <ul className="text-sm text-brand-700 flex flex-col gap-1">
            {health.details.map((d, idx) => (
              <li key={idx} className="flex gap-2">
                <AlertTriangle size={14} className="mt-0.5 text-risk-medium shrink-0" />
                <span>
                  <strong>-{d.pointsLost} pts</strong> ({d.label}) — {d.reason}
                </span>
              </li>
            ))}
          </ul>
        )}
        <p className="text-xs text-brand-500 mt-3">
          Indicateur pédagogique destiné à l&apos;aide à la décision personnelle — ce n&apos;est pas une notation
          bancaire officielle.
        </p>
      </section>

      <IncomesSection />
      <AssetsSection />
      <LiabilitiesSection />
      <FixedCommitmentsSection />
    </div>
  );
}

function ScoreBar({ label, value, max }: { label: string; value: number; max: number }) {
  const pct = Math.max(0, Math.min(100, (value / max) * 100));
  return (
    <div>
      <div className="flex justify-between text-xs text-brand-600 mb-1">
        <span>{label}</span>
        <span className="money">
          {value}/{max}
        </span>
      </div>
      <div className="h-2 rounded-full bg-brand-100">
        <div className="h-2 rounded-full bg-brand-500" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

function IncomesSection() {
  const { incomes, addIncome, removeIncome } = useFinancialStore();
  const [label, setLabel] = useState("");
  const [category, setCategory] = useState<IncomeCategory>("salaire");
  const [amount, setAmount] = useState("");
  const [isRegular, setIsRegular] = useState(true);

  const submit = () => {
    const value = Number(amount);
    if (!label || !Number.isFinite(value) || value < 0) return;
    addIncome({ label, category, netMonthlyAmount: Math.round(value), isRegular });
    setLabel("");
    setAmount("");
  };

  return (
    <section className="card p-5">
      <h2 className="font-semibold text-brand-900 mb-3">Revenus</h2>
      <div className="flex flex-wrap gap-2 mb-4">
        <input className="input" placeholder="Libellé" value={label} onChange={(e) => setLabel(e.target.value)} />
        <select className="input" value={category} onChange={(e) => setCategory(e.target.value as IncomeCategory)}>
          {incomeCategories.map((c) => (
            <option key={c.value} value={c.value}>
              {c.label}
            </option>
          ))}
        </select>
        <input
          className="input w-40"
          placeholder="Montant net/mois"
          type="number"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
        />
        <label className="flex items-center gap-1 text-xs text-brand-600">
          <input type="checkbox" checked={isRegular} onChange={(e) => setIsRegular(e.target.checked)} /> Régulier
        </label>
        <button className="btn" onClick={submit}>
          Ajouter
        </button>
      </div>
      <Table
        rows={incomes}
        onRemove={removeIncome}
        columns={[
          { header: "Libellé", render: (i) => i.label },
          { header: "Catégorie", render: (i) => i.category },
          { header: "Montant net/mois", render: (i) => formatFCFA(i.netMonthlyAmount), money: true },
          { header: "Régulier", render: (i) => (i.isRegular ? "Oui" : "Non") },
        ]}
      />
    </section>
  );
}

function AssetsSection() {
  const { assets, addAsset, removeAsset } = useFinancialStore();
  const [label, setLabel] = useState("");
  const [category, setCategory] = useState<AssetCategory>("liquide");
  const [amount, setAmount] = useState("");
  const [valuationDate, setValuationDate] = useState(new Date().toISOString().slice(0, 10));
  const [depreciation, setDepreciation] = useState("0");
  const [discount, setDiscount] = useState("0");
  const [reachable, setReachable] = useState(false);

  const submit = () => {
    const value = Number(amount);
    if (!label || !Number.isFinite(value) || value < 0) return;
    addAsset({
      label,
      category,
      valuationAmount: Math.round(value),
      valuationDate,
      annualDepreciationRate: Number(depreciation) / 100,
      liquidityDiscountRate: Number(discount) / 100,
      isEmergencyReachable48h: reachable,
    });
    setLabel("");
    setAmount("");
  };

  return (
    <section className="card p-5">
      <h2 className="font-semibold text-brand-900 mb-3">Actifs</h2>
      <div className="flex flex-wrap gap-2 mb-4">
        <input className="input" placeholder="Libellé" value={label} onChange={(e) => setLabel(e.target.value)} />
        <select className="input" value={category} onChange={(e) => setCategory(e.target.value as AssetCategory)}>
          {assetCategories.map((c) => (
            <option key={c.value} value={c.value}>
              {c.label}
            </option>
          ))}
        </select>
        <input className="input w-40" placeholder="Valeur" type="number" value={amount} onChange={(e) => setAmount(e.target.value)} />
        <input className="input" type="date" value={valuationDate} onChange={(e) => setValuationDate(e.target.value)} />
        <input
          className="input w-28"
          placeholder="Dépréciation %/an"
          type="number"
          value={depreciation}
          onChange={(e) => setDepreciation(e.target.value)}
        />
        <input
          className="input w-28"
          placeholder="Décote liquidité %"
          type="number"
          value={discount}
          onChange={(e) => setDiscount(e.target.value)}
        />
        <label className="flex items-center gap-1 text-xs text-brand-600">
          <input type="checkbox" checked={reachable} onChange={(e) => setReachable(e.target.checked)} /> Mobilisable &lt;48h
        </label>
        <button className="btn" onClick={submit}>
          Ajouter
        </button>
      </div>
      <Table
        rows={assets}
        onRemove={removeAsset}
        columns={[
          { header: "Libellé", render: (a) => a.label },
          { header: "Catégorie", render: (a) => a.category },
          { header: "Valorisation", render: (a) => formatFCFA(a.valuationAmount), money: true },
          {
            header: "Date valorisation",
            render: (a) => (
              <span className={isValuationStale(a) ? "text-risk-high font-medium" : ""}>
                {a.valuationDate}
                {isValuationStale(a) ? " ⚠" : ""}
              </span>
            ),
          },
          { header: "Décote liquidité", render: (a) => formatPercent(a.liquidityDiscountRate) },
        ]}
      />
    </section>
  );
}

function LiabilitiesSection() {
  const { liabilities, addLiability, removeLiability } = useFinancialStore();
  const [label, setLabel] = useState("");
  const [category, setCategory] = useState<LiabilityCategory>("credit");
  const [amount, setAmount] = useState("");

  const submit = () => {
    const value = Number(amount);
    if (!label || !Number.isFinite(value) || value < 0) return;
    addLiability({ label, category, principalRemaining: Math.round(value), asOfDate: new Date().toISOString().slice(0, 10) });
    setLabel("");
    setAmount("");
  };

  return (
    <section className="card p-5">
      <h2 className="font-semibold text-brand-900 mb-3">Passifs réels</h2>
      <p className="text-xs text-brand-500 mb-3">
        Uniquement le capital restant dû des crédits, les dettes personnelles exigibles et les engagements fermes.
        Jamais les loyers futurs ni la scolarité prévisionnelle (charges récurrentes, pas des dettes).
      </p>
      <div className="flex flex-wrap gap-2 mb-4">
        <input className="input" placeholder="Libellé" value={label} onChange={(e) => setLabel(e.target.value)} />
        <select className="input" value={category} onChange={(e) => setCategory(e.target.value as LiabilityCategory)}>
          {liabilityCategories.map((c) => (
            <option key={c.value} value={c.value}>
              {c.label}
            </option>
          ))}
        </select>
        <input
          className="input w-40"
          placeholder="Capital restant dû"
          type="number"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
        />
        <button className="btn" onClick={submit}>
          Ajouter
        </button>
      </div>
      <Table
        rows={liabilities}
        onRemove={removeLiability}
        columns={[
          { header: "Libellé", render: (l) => l.label },
          { header: "Catégorie", render: (l) => l.category },
          { header: "Capital restant dû", render: (l) => formatFCFA(l.principalRemaining), money: true },
        ]}
      />
    </section>
  );
}

function FixedCommitmentsSection() {
  const { fixedCommitments, addFixedCommitment, removeFixedCommitment } = useFinancialStore();
  const [label, setLabel] = useState("");
  const [category, setCategory] = useState<FixedCommitmentCategory>("loyer");
  const [amount, setAmount] = useState("");

  const submit = () => {
    const value = Number(amount);
    if (!label || !Number.isFinite(value) || value < 0) return;
    addFixedCommitment({ label, category, monthlyAmount: Math.round(value) });
    setLabel("");
    setAmount("");
  };

  return (
    <section className="card p-5">
      <h2 className="font-semibold text-brand-900 mb-3">Engagements fixes récurrents</h2>
      <div className="flex flex-wrap gap-2 mb-4">
        <input className="input" placeholder="Libellé" value={label} onChange={(e) => setLabel(e.target.value)} />
        <select className="input" value={category} onChange={(e) => setCategory(e.target.value as FixedCommitmentCategory)}>
          {commitmentCategories.map((c) => (
            <option key={c.value} value={c.value}>
              {c.label}
            </option>
          ))}
        </select>
        <input className="input w-40" placeholder="Montant/mois" type="number" value={amount} onChange={(e) => setAmount(e.target.value)} />
        <button className="btn" onClick={submit}>
          Ajouter
        </button>
      </div>
      <Table
        rows={fixedCommitments}
        onRemove={removeFixedCommitment}
        columns={[
          { header: "Libellé", render: (c) => c.label },
          { header: "Catégorie", render: (c) => c.category },
          { header: "Montant/mois", render: (c) => formatFCFA(c.monthlyAmount), money: true },
        ]}
      />
    </section>
  );
}

function Table<T extends { id: string }>({
  rows,
  columns,
  onRemove,
}: {
  rows: T[];
  columns: { header: string; render: (row: T) => ReactNode; money?: boolean }[];
  onRemove: (id: string) => void;
}) {
  if (rows.length === 0) return <p className="text-sm text-brand-400">Aucune ligne pour le moment.</p>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="text-left text-brand-500 border-b border-brand-100">
            {columns.map((c) => (
              <th key={c.header} className="py-2 pr-4 font-medium">
                {c.header}
              </th>
            ))}
            <th />
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.id} className="border-b border-brand-50">
              {columns.map((c) => (
                <td key={c.header} className={`py-2 pr-4 ${c.money ? "money" : ""}`}>
                  {c.render(row)}
                </td>
              ))}
              <td className="py-2 text-right">
                <button onClick={() => onRemove(row.id)} className="text-brand-400 hover:text-risk-high">
                  <Trash2 size={16} />
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
