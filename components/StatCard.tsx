import type { ReactNode } from "react";

export function StatCard({
  label,
  value,
  sub,
  tone = "default",
  icon,
}: {
  label: string;
  value: string;
  sub?: string;
  tone?: "default" | "positive" | "negative";
  icon?: ReactNode;
}) {
  const toneClass =
    tone === "positive" ? "text-brand-600" : tone === "negative" ? "text-risk-high" : "text-brand-900";

  return (
    <div className="card p-4">
      <div className="flex items-center justify-between mb-1">
        <p className="text-xs font-medium uppercase tracking-wide text-brand-500">{label}</p>
        {icon}
      </div>
      <p className={`money text-xl font-semibold ${toneClass}`}>{value}</p>
      {sub && <p className="text-xs text-brand-500 mt-1">{sub}</p>}
    </div>
  );
}
