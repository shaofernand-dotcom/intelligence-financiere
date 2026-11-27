import type { HealthScoreResult, NetWorthResult } from "./types";

/** Objet JSON structuré, déjà calculé par financialEngine.ts, transmis au Conseiller IA. Il n'effectue aucun calcul. */
export interface AdvisorSnapshot {
  netWorth: NetWorthResult;
  healthScore: HealthScoreResult;
  debtRatio: number;
  poidsEngagements: number;
  monthlyIncome: number;
  resteADepenser: number;
}

export interface AdvisorRequest {
  question: string;
  snapshot: AdvisorSnapshot;
}

export interface AdvisorResponse {
  advice: string;
  source: "anthropic" | "fallback";
}
