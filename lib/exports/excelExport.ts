import * as XLSX from "xlsx";
import type { YearProjectionPoint } from "../financialEngine";
import type { BudgetSummaryLine } from "../financialEngine";
import type { NetWorthResult } from "../types";

export function exportProjectionToExcel(points: YearProjectionPoint[], netWorth: NetWorthResult, fileName = "projection_patrimoniale.xlsx") {
  const wb = XLSX.utils.book_new();

  const bilanSheet = XLSX.utils.json_to_sheet([
    { Indicateur: "Actifs bruts", Montant_FCFA: netWorth.totalActifsBruts },
    { Indicateur: "Actifs liquides", Montant_FCFA: netWorth.totalActifsLiquides },
    { Indicateur: "Actifs immobilisés", Montant_FCFA: netWorth.totalActifsImmobilises },
    { Indicateur: "Actifs productifs", Montant_FCFA: netWorth.totalActifsProductifs },
    { Indicateur: "Créances bloquées", Montant_FCFA: netWorth.totalCreancesBloquees },
    { Indicateur: "Passifs réels", Montant_FCFA: netWorth.totalPassifs },
    { Indicateur: "Patrimoine net", Montant_FCFA: netWorth.patrimoineNet },
    { Indicateur: "Patrimoine net réalisable", Montant_FCFA: netWorth.patrimoineNetRealisable },
    { Indicateur: "Liquidité immédiate (48h)", Montant_FCFA: netWorth.liquiditeImmediate },
  ]);
  XLSX.utils.book_append_sheet(wb, bilanSheet, "Bilan patrimonial");

  const projectionSheet = XLSX.utils.json_to_sheet(
    points.map((p) => ({
      Année: p.year,
      Patrimoine_net_FCFA: p.netWorth,
      Actifs_liquides_FCFA: p.liquidAssets,
      Actifs_productifs_FCFA: p.productiveAssets,
      Dette_restante_FCFA: p.remainingDebt,
      Cashflow_annuel_FCFA: p.annualCashflow,
    }))
  );
  XLSX.utils.book_append_sheet(wb, projectionSheet, "Projection long terme");

  XLSX.writeFile(wb, fileName);
}

export function exportBudgetToExcel(lines: BudgetSummaryLine[], fileName = "budget_mensuel.xlsx") {
  const wb = XLSX.utils.book_new();
  const sheet = XLSX.utils.json_to_sheet(
    lines.map((l) => ({
      Catégorie: l.category,
      Prévisionnel_FCFA: l.planned,
      Réalisé_FCFA: l.actual,
      Écart_FCFA: l.ecart,
    }))
  );
  XLSX.utils.book_append_sheet(wb, sheet, "Budget");
  XLSX.writeFile(wb, fileName);
}
