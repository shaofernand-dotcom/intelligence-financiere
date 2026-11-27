import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import type { YearProjectionPoint } from "../financialEngine";
import type { NetWorthResult, HealthScoreResult } from "../types";
import { formatFCFA } from "../format";

export function exportProjectionToPdf(
  points: YearProjectionPoint[],
  netWorth: NetWorthResult,
  healthScore: HealthScoreResult,
  fileName = "rapport_patrimonial.pdf"
) {
  const doc = new jsPDF();

  doc.setFontSize(16);
  doc.text("Intelligence Financière — Rapport Patrimonial", 14, 18);
  doc.setFontSize(10);
  doc.text(`Généré le ${new Date().toLocaleDateString("fr-FR")}`, 14, 24);

  doc.setFontSize(12);
  doc.text("Bilan patrimonial", 14, 34);
  autoTable(doc, {
    startY: 38,
    head: [["Indicateur", "Montant (FCFA)"]],
    body: [
      ["Actifs bruts", formatFCFA(netWorth.totalActifsBruts)],
      ["Passifs réels", formatFCFA(netWorth.totalPassifs)],
      ["Patrimoine net", formatFCFA(netWorth.patrimoineNet)],
      ["Patrimoine net réalisable", formatFCFA(netWorth.patrimoineNetRealisable)],
      ["Liquidité immédiate (48h)", formatFCFA(netWorth.liquiditeImmediate)],
      ["Score de santé financière", `${healthScore.total} / 100 (${healthScore.reliability})`],
    ],
  });

  const afterBilanY = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 10;
  doc.setFontSize(12);
  doc.text("Projection long terme", 14, afterBilanY);
  autoTable(doc, {
    startY: afterBilanY + 4,
    head: [["Année", "Patrimoine net", "Dette restante", "Cash-flow annuel"]],
    body: points.map((p) => [String(p.year), formatFCFA(p.netWorth), formatFCFA(p.remainingDebt), formatFCFA(p.annualCashflow)]),
  });

  doc.setFontSize(8);
  doc.text(
    "Indicateur pédagogique — ne constitue pas un conseil financier réglementé ni une notation bancaire officielle.",
    14,
    doc.internal.pageSize.getHeight() - 10
  );

  doc.save(fileName);
}
