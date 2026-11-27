/** Formatage monétaire strict FCFA : "1 250 000 FCFA" (espace fine comme séparateur de milliers). */
export function formatFCFA(amount: number): string {
  const rounded = Math.round(amount);
  const formatted = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 0 }).format(Math.abs(rounded));
  const sign = rounded < 0 ? "-" : "";
  return `${sign}${formatted} FCFA`;
}

export function formatPercent(rate: number, decimals = 1): string {
  return `${(rate * 100).toFixed(decimals)} %`;
}

export function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString("fr-FR", { year: "numeric", month: "long", day: "numeric" });
}
