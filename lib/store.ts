import { create } from "zustand";
import { persist } from "zustand/middleware";
import { v4 as uuid } from "uuid";
import type {
  Asset,
  BudgetLine,
  Decision,
  DecisionReview,
  FixedCommitment,
  Income,
  InvestmentProject,
  Liability,
  Loan,
  SavingsPocket,
} from "./types";
import {
  demoAssets,
  demoBudgetLines,
  demoDecisions,
  demoFixedCommitments,
  demoIncomes,
  demoInvestmentProjects,
  demoLiabilities,
  demoLoans,
  demoSavingsPockets,
} from "./demoData";

interface FinancialStoreState {
  incomes: Income[];
  assets: Asset[];
  liabilities: Liability[];
  loans: Loan[];
  fixedCommitments: FixedCommitment[];
  budgetLines: BudgetLine[];
  savingsPockets: SavingsPocket[];
  investmentProjects: InvestmentProject[];
  decisions: Decision[];

  addIncome: (income: Omit<Income, "id">) => void;
  updateIncome: (id: string, patch: Partial<Income>) => void;
  removeIncome: (id: string) => void;

  addAsset: (asset: Omit<Asset, "id">) => void;
  updateAsset: (id: string, patch: Partial<Asset>) => void;
  removeAsset: (id: string) => void;

  addLiability: (liability: Omit<Liability, "id">) => void;
  updateLiability: (id: string, patch: Partial<Liability>) => void;
  removeLiability: (id: string) => void;

  addLoan: (loan: Omit<Loan, "id">) => void;
  updateLoan: (id: string, patch: Partial<Loan>) => void;
  removeLoan: (id: string) => void;

  addFixedCommitment: (commitment: Omit<FixedCommitment, "id">) => void;
  updateFixedCommitment: (id: string, patch: Partial<FixedCommitment>) => void;
  removeFixedCommitment: (id: string) => void;

  upsertBudgetLine: (line: Omit<BudgetLine, "id"> & { id?: string }) => void;
  removeBudgetLine: (id: string) => void;

  addSavingsPocket: (pocket: Omit<SavingsPocket, "id">) => void;
  updateSavingsPocket: (id: string, patch: Partial<SavingsPocket>) => void;
  removeSavingsPocket: (id: string) => void;

  addInvestmentProject: (project: Omit<InvestmentProject, "id">) => void;
  updateInvestmentProject: (id: string, patch: Partial<InvestmentProject>) => void;
  removeInvestmentProject: (id: string) => void;

  addDecision: (decision: Omit<Decision, "id" | "reviewHistory">) => void;
  addDecisionReview: (decisionId: string, review: DecisionReview) => void;
  removeDecision: (id: string) => void;

  resetToDemoData: () => void;
  resetToEmpty: () => void;
}

const demoState = {
  incomes: demoIncomes,
  assets: demoAssets,
  liabilities: demoLiabilities,
  loans: demoLoans,
  fixedCommitments: demoFixedCommitments,
  budgetLines: demoBudgetLines,
  savingsPockets: demoSavingsPockets,
  investmentProjects: demoInvestmentProjects,
  decisions: demoDecisions,
};

const emptyState = {
  incomes: [],
  assets: [],
  liabilities: [],
  loans: [],
  fixedCommitments: [],
  budgetLines: [],
  savingsPockets: [],
  investmentProjects: [],
  decisions: [],
};

export const useFinancialStore = create<FinancialStoreState>()(
  persist(
    (set) => ({
      ...demoState,

      addIncome: (income) => set((s) => ({ incomes: [...s.incomes, { ...income, id: uuid() }] })),
      updateIncome: (id, patch) =>
        set((s) => ({ incomes: s.incomes.map((i) => (i.id === id ? { ...i, ...patch } : i)) })),
      removeIncome: (id) => set((s) => ({ incomes: s.incomes.filter((i) => i.id !== id) })),

      addAsset: (asset) => set((s) => ({ assets: [...s.assets, { ...asset, id: uuid() }] })),
      updateAsset: (id, patch) =>
        set((s) => ({ assets: s.assets.map((a) => (a.id === id ? { ...a, ...patch } : a)) })),
      removeAsset: (id) => set((s) => ({ assets: s.assets.filter((a) => a.id !== id) })),

      addLiability: (liability) => set((s) => ({ liabilities: [...s.liabilities, { ...liability, id: uuid() }] })),
      updateLiability: (id, patch) =>
        set((s) => ({ liabilities: s.liabilities.map((l) => (l.id === id ? { ...l, ...patch } : l)) })),
      removeLiability: (id) => set((s) => ({ liabilities: s.liabilities.filter((l) => l.id !== id) })),

      addLoan: (loan) => set((s) => ({ loans: [...s.loans, { ...loan, id: uuid() }] })),
      updateLoan: (id, patch) => set((s) => ({ loans: s.loans.map((l) => (l.id === id ? { ...l, ...patch } : l)) })),
      removeLoan: (id) => set((s) => ({ loans: s.loans.filter((l) => l.id !== id) })),

      addFixedCommitment: (commitment) =>
        set((s) => ({ fixedCommitments: [...s.fixedCommitments, { ...commitment, id: uuid() }] })),
      updateFixedCommitment: (id, patch) =>
        set((s) => ({
          fixedCommitments: s.fixedCommitments.map((c) => (c.id === id ? { ...c, ...patch } : c)),
        })),
      removeFixedCommitment: (id) =>
        set((s) => ({ fixedCommitments: s.fixedCommitments.filter((c) => c.id !== id) })),

      upsertBudgetLine: (line) =>
        set((s) => {
          if (line.id) {
            return {
              budgetLines: s.budgetLines.map((b) => (b.id === line.id ? { ...b, ...line, id: line.id } : b)),
            };
          }
          const existing = s.budgetLines.find((b) => b.period === line.period && b.category === line.category);
          if (existing) {
            return {
              budgetLines: s.budgetLines.map((b) => (b.id === existing.id ? { ...b, ...line, id: existing.id } : b)),
            };
          }
          return { budgetLines: [...s.budgetLines, { ...line, id: uuid() }] };
        }),
      removeBudgetLine: (id) => set((s) => ({ budgetLines: s.budgetLines.filter((b) => b.id !== id) })),

      addSavingsPocket: (pocket) => set((s) => ({ savingsPockets: [...s.savingsPockets, { ...pocket, id: uuid() }] })),
      updateSavingsPocket: (id, patch) =>
        set((s) => ({
          savingsPockets: s.savingsPockets.map((p) => (p.id === id ? { ...p, ...patch } : p)),
        })),
      removeSavingsPocket: (id) => set((s) => ({ savingsPockets: s.savingsPockets.filter((p) => p.id !== id) })),

      addInvestmentProject: (project) =>
        set((s) => ({ investmentProjects: [...s.investmentProjects, { ...project, id: uuid() }] })),
      updateInvestmentProject: (id, patch) =>
        set((s) => ({
          investmentProjects: s.investmentProjects.map((p) => (p.id === id ? { ...p, ...patch } : p)),
        })),
      removeInvestmentProject: (id) =>
        set((s) => ({ investmentProjects: s.investmentProjects.filter((p) => p.id !== id) })),

      addDecision: (decision) =>
        set((s) => ({ decisions: [...s.decisions, { ...decision, id: uuid(), reviewHistory: [] }] })),
      addDecisionReview: (decisionId, review) =>
        set((s) => ({
          decisions: s.decisions.map((d) =>
            d.id === decisionId ? { ...d, reviewHistory: [...d.reviewHistory, review] } : d
          ),
        })),
      removeDecision: (id) => set((s) => ({ decisions: s.decisions.filter((d) => d.id !== id) })),

      resetToDemoData: () => set(demoState),
      resetToEmpty: () => set(emptyState),
    }),
    { name: "intelligence-financiere-store" }
  )
);
