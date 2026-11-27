import { formatFCFA, formatPercent } from "./format";
import type { AdvisorSnapshot } from "./advisorTypes";

/**
 * Moteur d'analyse déterministe de repli, basé sur des règles expertes.
 * Utilisé si ANTHROPIC_API_KEY n'est pas configurée — garantit que l'interface
 * reste 100% fonctionnelle sans dépendance externe. Ne fait aucun calcul :
 * il interprète uniquement les résultats déjà produits par financialEngine.ts.
 */
export function generateFallbackAdvice(snapshot: AdvisorSnapshot, question: string): string {
  const { netWorth, healthScore, debtRatio, poidsEngagements, monthlyIncome, resteADepenser } = snapshot;

  const sections: string[] = [];

  sections.push(
    `1. Constat chiffré — Patrimoine net : ${formatFCFA(netWorth.patrimoineNet)}. Revenus nets mensuels : ${formatFCFA(
      monthlyIncome
    )}. Taux d'endettement bancaire : ${formatPercent(debtRatio)}. Poids réel des engagements : ${formatPercent(
      poidsEngagements
    )}. Score de santé : ${healthScore.total}/100.`
  );

  let opportunityRisk: string;
  if (debtRatio > 0.33) {
    opportunityRisk = "Risque : le taux d'endettement bancaire dépasse le seuil prudentiel de 33%, ce qui réduit fortement la marge de manœuvre en cas d'imprévu.";
  } else if (resteADepenser < 0) {
    opportunityRisk = "Risque : le budget du mois est dépassé, ce qui érode la capacité d'épargne prévue.";
  } else if (netWorth.liquiditeImmediate < monthlyIncome * 3) {
    opportunityRisk = "Risque : la liquidité immédiate (mobilisable sous 48h) couvre moins de 3 mois de revenus, ce qui expose à un choc de trésorerie.";
  } else {
    opportunityRisk = "Opportunité : la situation est globalement saine, une capacité d'épargne ou d'investissement additionnelle peut être envisagée.";
  }
  sections.push(`2. Opportunité/Risque — ${opportunityRisk}`);

  let strategy: string;
  if (debtRatio > 0.33) {
    strategy = "Prioriser la réduction de l'endettement avant tout nouveau projet : envisager un remboursement anticipé partiel ou un rééchelonnement (Module Crédit) plutôt qu'un nouvel emprunt.";
  } else if (netWorth.liquiditeImmediate < monthlyIncome * 3) {
    strategy = "Reconstituer en priorité le fonds d'urgence jusqu'à 3-6 mois de charges fixes avant d'arbitrer entre remboursement anticipé et investissement.";
  } else {
    strategy = "Arbitrer entre remboursement anticipé et investissement sur la base du coût total actualisé de chaque option (Modules Crédit et Investissement), en comparant le taux du crédit au rendement net attendu.";
  }
  sections.push(`3. Stratégie — ${strategy}`);

  sections.push(`4. Montant concerné — ${formatFCFA(Math.max(0, resteADepenser))} de marge budgétaire identifiée ce mois.`);

  sections.push(
    `5. Impact estimé — Une action cohérente avec la stratégie proposée peut améliorer le score de santé financière de plusieurs points sur les sous-scores Solvabilité et Liquidité (voir Module Profil & Bilan).`
  );

  const riskLevel = debtRatio > 0.33 || resteADepenser < 0 ? "Élevé" : healthScore.total < 60 ? "Modéré" : "Faible";
  sections.push(`6. Niveau de risque — ${riskLevel}.`);

  sections.push(
    "7. Étapes concrètes — (a) Mettre à jour le Profil & Bilan avec les dernières valorisations ; (b) Comparer les scénarios de crédit dans le Module Crédit si un prêt est en cours ; (c) Vérifier l'effort mensuel requis sur chaque poche d'épargne (Module Budget)."
  );

  sections.push(
    "8. Indicateurs à suivre — Taux d'endettement bancaire, poids réel des engagements, mois de couverture de liquidité immédiate, taux d'épargne effectif."
  );

  sections.push(
    `9. Données manquantes éventuelles — ${
      healthScore.reliability !== "complete"
        ? "Le profil est incomplet (revenus, actifs/passifs ou budget manquants) : complétez le Module Profil & Bilan pour affiner cette analyse."
        : "Aucune donnée critique manquante identifiée."
    }`
  );

  sections.push(`\nQuestion posée : « ${question} » — cette analyse de repli reste générale ; configurez ANTHROPIC_API_KEY pour une analyse conversationnelle plus fine.`);

  return sections.join("\n\n");
}
