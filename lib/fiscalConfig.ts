import type { TaxRate } from "./types";

/**
 * Configuration fiscale par défaut — Côte d'Ivoire.
 * Aucun taux n'est codé en dur dans le moteur : cette table est éditable et chaque
 * taux affiche sa source et sa date de validité (ou une mention explicite d'estimation).
 */
export const defaultTaxConfigCI: TaxRate[] = [
  {
    country: "CI",
    revenueType: "salaire",
    rate: 0,
    source: "Estimation avant impôts — barème progressif ITS à confirmer avec un expert-comptable",
    validFrom: "2024-01-01",
  },
  {
    country: "CI",
    revenueType: "locatif",
    investmentType: "immobilier",
    rate: 0.1,
    source: "CGI Côte d'Ivoire — impôt sur le revenu foncier (estimation) — à confirmer",
    validFrom: "2024-01-01",
  },
  {
    country: "CI",
    revenueType: "plus_value_mobiliere",
    investmentType: "brvm",
    rate: 0,
    source: "BRVM — exonération des plus-values pour les résidents UEMOA (estimation) — à confirmer",
    validFrom: "2024-01-01",
  },
  {
    country: "CI",
    revenueType: "dividendes",
    investmentType: "brvm",
    rate: 0.1,
    source: "IRVM Côte d'Ivoire (estimation) — à confirmer",
    validFrom: "2024-01-01",
  },
];
