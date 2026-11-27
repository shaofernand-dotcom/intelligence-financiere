"use client";

import { useMemo, useState } from "react";
import { useFinancialStore } from "@/lib/store";
import { computeHealthScore, computeLongTermProjection, computeNetWorth } from "@/lib/financialEngine";
import { formatFCFA } from "@/lib/format";
import { StatCard } from "@/components/StatCard";
import { exportProjectionToExcel } from "@/lib/exports/excelExport";
import { exportProjectionToPdf } from "@/lib/exports/pdfExport";
import { FileSpreadsheet, FileText } from "lucide-react";
import { Area, AreaChart, CartesianGrid, Legend, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

const HORIZONS = [1, 3, 5, 10, 20];

export default function ProjectionsPage() {
  const store = useFinancialStore();
  const [inflationRate, setInflationRate] = useState(2);
  const [salaryGrowthRate, setSalaryGrowthRate] = useState(3);
  const [assetReturnRate, setAssetReturnRate] = useState(5);

  const netWorth = useMemo(() => computeNetWorth(store), [store]);
  const healthScore = useMemo(() => computeHealthScore(store, store.budgetLines), [store]);

  const points = useMemo(
    () =>
      computeLongTermProjection(store, {
        inflationRate: inflationRate / 100,
        salaryGrowthRate: salaryGrowthRate / 100,
        productiveAssetReturnRate: assetReturnRate / 100,
        horizonYears: HORIZONS,
      }),
    [store, inflationRate, salaryGrowthRate, assetReturnRate]
  );

  return (
    <div className="flex flex-col gap-8">
      <header className="flex justify-between items-start flex-wrap gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-brand-900">Projections Long Terme &amp; Exports</h1>
          <p className="text-sm text-brand-500">Évolution du patrimoine net et du cash-flow à 1, 3, 5, 10 et 20 ans.</p>
        </div>
        <div className="flex gap-2">
          <button
            className="btn-secondary rounded-lg px-3 py-2 text-sm flex items-center gap-2"
            onClick={() => exportProjectionToExcel(points, netWorth)}
          >
            <FileSpreadsheet size={16} /> Export Excel
          </button>
          <button
            className="btn-secondary rounded-lg px-3 py-2 text-sm flex items-center gap-2"
            onClick={() => exportProjectionToPdf(points, netWorth, healthScore)}
          >
            <FileText size={16} /> Export PDF
          </button>
        </div>
      </header>

      <section className="card p-5">
        <h2 className="font-semibold text-brand-900 mb-4">Hypothèses</h2>
        <div className="grid grid-cols-3 gap-4">
          <SliderInput label="Inflation annuelle" value={inflationRate} onChange={setInflationRate} />
          <SliderInput label="Progression salariale" value={salaryGrowthRate} onChange={setSalaryGrowthRate} />
          <SliderInput label="Rendement actifs productifs" value={assetReturnRate} onChange={setAssetReturnRate} />
        </div>
      </section>

      <section className="card p-5">
        <h2 className="font-semibold text-brand-900 mb-4">Évolution du patrimoine net</h2>
        <div className="h-72">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={points}>
              <defs>
                <linearGradient id="netWorthGradient" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#2f7d5a" stopOpacity={0.4} />
                  <stop offset="95%" stopColor="#2f7d5a" stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#e3e9e5" />
              <XAxis dataKey="year" tickFormatter={(y) => `${y} an${y > 1 ? "s" : ""}`} />
              <YAxis tickFormatter={(v) => `${(v / 1_000_000).toFixed(0)}M`} />
              <Tooltip formatter={(value: number) => formatFCFA(value)} labelFormatter={(y) => `Année ${y}`} />
              <Legend />
              <Area type="monotone" dataKey="netWorth" name="Patrimoine net" stroke="#2f7d5a" fill="url(#netWorthGradient)" />
              <Line type="monotone" dataKey="remainingDebt" name="Dette restante" stroke="#b3261e" strokeDasharray="4 4" dot={false} />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </section>

      <section className="grid md:grid-cols-5 gap-4">
        {points.map((p) => (
          <StatCard key={p.year} label={`À ${p.year} an${p.year > 1 ? "s" : ""}`} value={formatFCFA(p.netWorth)} sub={`Cash-flow : ${formatFCFA(p.annualCashflow)}`} />
        ))}
      </section>
    </div>
  );
}

function SliderInput({ label, value, onChange }: { label: string; value: number; onChange: (v: number) => void }) {
  return (
    <div>
      <div className="flex justify-between text-xs text-brand-600 mb-1">
        <span>{label}</span>
        <span className="money">{value}%</span>
      </div>
      <input type="range" min={-5} max={20} step={0.5} value={value} onChange={(e) => onChange(Number(e.target.value))} className="w-full" />
    </div>
  );
}
