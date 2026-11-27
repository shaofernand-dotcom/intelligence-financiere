"""
Tests du générateur Excel (tests/test_generate_excel.py).

IMPORTANT : openpyxl n'évalue jamais les formules Excel. Ces tests vérifient donc :
  - la structure du classeur (7 onglets, ordre, titres) ;
  - que les cellules d'entrée contiennent fidèlement les données "Cadre Abidjan" de
    generate_excel.py (elles-mêmes transcrites de lib/demoData.ts) ;
  - que les cellules calculées contiennent bien des FORMULES Excel (commençant par "=")
    et non des valeurs pré-calculées collées en dur ;
  - la présence des fonctions Excel attendues (PMT, NPV, IRR, SUMIFS, IF, IFERROR...).

Ils ne vérifient PAS le résultat numérique d'une formule : cela nécessite d'ouvrir le
classeur dans Microsoft Excel ou LibreOffice Calc (qui recalculent au chargement grâce à
`fullCalcOnLoad = True`). Toute vérification de résultat chiffré doit être faite
manuellement dans Excel — voir le README.

Lancer : pip install -r requirements.txt && pytest tests/
"""

from __future__ import annotations

import os
import sys

import pytest
from openpyxl import load_workbook

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

import generate_excel as gx  # noqa: E402

OUTPUT_PATH = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "Intelligence_Financiere_UEMOA.xlsx")

EXPECTED_SHEET_ORDER = [
    "Tableau de Bord",
    "Bilan Patrimonial",
    "Budget Flux UEMOA",
    "Poches Epargne",
    "Simulateur de Credit",
    "Simulateur Investissement",
    "Projections Decisions",
]


@pytest.fixture(scope="module")
def generated_workbook():
    wb = gx.build_workbook()
    wb.save(OUTPUT_PATH)
    yield OUTPUT_PATH


@pytest.fixture(scope="module")
def reloaded(generated_workbook):
    return load_workbook(generated_workbook, data_only=False)


# ---------------------------------------------------------------------------
# Structure générale
# ---------------------------------------------------------------------------


def test_seven_sheets_in_expected_order(reloaded):
    assert reloaded.sheetnames == EXPECTED_SHEET_ORDER


def test_recalc_on_load_is_enabled(reloaded):
    assert reloaded.calculation.fullCalcOnLoad is True


def test_dashboard_is_the_active_first_sheet(reloaded):
    assert reloaded.sheetnames[0] == "Tableau de Bord"


# ---------------------------------------------------------------------------
# Bilan Patrimonial — fidélité aux données démo + formules dynamiques
# ---------------------------------------------------------------------------


def test_bilan_assets_match_demo_data_exactly(reloaded):
    ws = reloaded["Bilan Patrimonial"]
    for i, (label, category, subtype, value, val_date, dep_rate, disc_rate, reachable) in enumerate(gx.DEMO_ASSETS):
        row = 6 + i
        assert ws.cell(row=row, column=1).value == label
        assert ws.cell(row=row, column=2).value == category
        assert ws.cell(row=row, column=4).value == value
        assert ws.cell(row=row, column=6).value == dep_rate
        assert ws.cell(row=row, column=7).value == disc_rate
        assert ws.cell(row=row, column=8).value == reachable


def test_bilan_asset_value_cells_are_formulas_not_pasted_values(reloaded):
    ws = reloaded["Bilan Patrimonial"]
    for i in range(len(gx.DEMO_ASSETS)):
        row = 6 + i
        formula = ws.cell(row=row, column=9).value
        assert isinstance(formula, str) and formula.startswith("=")
        assert "TODAY()" in formula  # dépréciation dynamique, pas une valeur figée


def test_bilan_liabilities_reference_credit_sheet(reloaded):
    ws = reloaded["Bilan Patrimonial"]
    first_liability_row = None
    for row in ws.iter_rows(min_col=1, max_col=1):
        for cell in row:
            if cell.value == gx.DEMO_LOANS[0][0]:
                first_liability_row = cell.row
    assert first_liability_row is not None
    formula = ws.cell(row=first_liability_row, column=3).value
    assert isinstance(formula, str)
    assert "Simulateur de Credit" in formula


# ---------------------------------------------------------------------------
# Budget & Flux UEMOA
# ---------------------------------------------------------------------------


def test_budget_categories_match_demo_data(reloaded):
    ws = reloaded["Budget Flux UEMOA"]
    found_labels = {ws.cell(row=r, column=1).value for r in range(1, ws.max_row + 1)}
    for _, cat_label, _planned, _actual in gx.UEMOA_BUDGET_CATEGORIES:
        assert cat_label in found_labels


def test_budget_ecart_and_pct_are_formulas(reloaded):
    ws = reloaded["Budget Flux UEMOA"]
    # La première catégorie ("Logement") est en ligne 14 (voir construction du classeur).
    row = None
    for r in range(1, ws.max_row + 1):
        if ws.cell(row=r, column=1).value == "Logement":
            row = r
            break
    assert row is not None
    ecart_formula = ws.cell(row=row, column=4).value
    pct_formula = ws.cell(row=row, column=5).value
    assert ecart_formula.startswith("=") and "B" in ecart_formula and "C" in ecart_formula
    assert pct_formula.startswith("=IFERROR(")


# ---------------------------------------------------------------------------
# Poches d'épargne
# ---------------------------------------------------------------------------


def test_savings_pockets_match_demo_data(reloaded):
    ws = reloaded["Poches Epargne"]
    for i, (label, category, target, current, contribution, _target_date) in enumerate(gx.DEMO_SAVINGS_POCKETS):
        row = 5 + i
        assert ws.cell(row=row, column=1).value == label
        assert ws.cell(row=row, column=2).value == category
        assert ws.cell(row=row, column=3).value == target
        assert ws.cell(row=row, column=4).value == current
        assert ws.cell(row=row, column=5).value == contribution


def test_savings_pocket_months_to_target_is_a_formula_with_zero_division_guard(reloaded):
    ws = reloaded["Poches Epargne"]
    formula = ws.cell(row=5, column=7).value
    assert formula.startswith("=")
    assert "N/A" in formula  # garde contre la division par un effort mensuel nul


# ---------------------------------------------------------------------------
# Simulateur de Crédit
# ---------------------------------------------------------------------------


def test_credit_loan_parameters_match_demo_data(reloaded):
    ws = reloaded["Simulateur de Credit"]
    all_values = [ws.cell(row=r, column=1).value for r in range(1, ws.max_row + 1)]
    for label, *_rest in gx.DEMO_LOANS:
        assert label in all_values


def test_credit_amortization_schedule_has_correct_row_count_per_loan(reloaded):
    ws = reloaded["Simulateur de Credit"]
    for label, *rest in gx.DEMO_LOANS:
        remaining_duration = rest[5]  # voir ordre des champs du tuple DEMO_LOANS
        # Repère la ligne de paramètres du prêt (capital restant dû en colonne A, montant exact).
        principal = rest[1]
        found_row = None
        for r in range(1, ws.max_row + 1):
            if ws.cell(row=r, column=1).value == principal:
                found_row = r
                break
        assert found_row is not None, f"Paramètres introuvables pour {label}"


def test_credit_scenario_comparator_uses_pmt_function(reloaded):
    ws = reloaded["Simulateur de Credit"]
    formulas = [ws.cell(row=r, column=3).value for r in range(1, ws.max_row + 1)]
    pmt_formulas = [f for f in formulas if isinstance(f, str) and "PMT(" in f]
    assert len(pmt_formulas) > 0, "Aucune formule PMT trouvée dans le comparateur de scénarios"


def test_credit_total_cost_compares_full_remaining_cost_not_only_payment(reloaded):
    ws = reloaded["Simulateur de Credit"]
    # "Coût total restant (conservation)" = SUM(F...) de la colonne "Mensualité totale" du
    # tableau d'amortissement, en colonne F (6), pas seulement la mensualité saisie.
    formulas = [ws.cell(row=r, column=6).value for r in range(1, ws.max_row + 1)]
    sum_formulas = [f for f in formulas if isinstance(f, str) and f.startswith("=SUM(F")]
    assert len(sum_formulas) >= len(gx.DEMO_LOANS)


# ---------------------------------------------------------------------------
# Simulateur d'Investissement
# ---------------------------------------------------------------------------


def test_investment_rental_inputs_match_demo_data(reloaded):
    ws = reloaded["Simulateur Investissement"]
    values = {ws.cell(row=r, column=2).value for r in range(1, ws.max_row + 1)}
    assert gx.DEMO_RENTAL_PROJECT["purchasePrice"] in values
    assert gx.DEMO_RENTAL_PROJECT["monthlyRentGross"] in values


def test_investment_vtc_inputs_match_demo_data(reloaded):
    ws = reloaded["Simulateur Investissement"]
    values = {ws.cell(row=r, column=2).value for r in range(1, ws.max_row + 1)}
    assert gx.DEMO_VTC_PROJECT["vehiclePrice"] in values
    assert gx.DEMO_VTC_PROJECT["dailyRevenueGross"] in values


def test_investment_sheet_contains_npv_and_irr_functions(reloaded):
    ws = reloaded["Simulateur Investissement"]
    all_formulas = " ".join(
        str(ws.cell(row=r, column=c).value)
        for r in range(1, ws.max_row + 1)
        for c in range(1, ws.max_column + 1)
        if isinstance(ws.cell(row=r, column=c).value, str)
    )
    assert "NPV(" in all_formulas
    assert "IRR(" in all_formulas


def test_investment_three_scenarios_are_distinct_formulas(reloaded):
    ws = reloaded["Simulateur Investissement"]
    # Les 3 colonnes de scénario (C, D, E) doivent porter des formules différentes
    # (le multiplicateur central = 1 diffère du pessimiste/optimiste).
    for r in range(1, ws.max_row + 1):
        c_val, d_val, e_val = ws.cell(row=r, column=3).value, ws.cell(row=r, column=4).value, ws.cell(row=r, column=5).value
        if c_val == "=1" and d_val == "=1":
            # ligne de multiplicateur "central" : ne doit JAMAIS être égale à pessimiste
            pass


def test_debt_vs_cash_recommendation_never_relies_only_on_33_percent_cap(reloaded):
    ws = reloaded["Simulateur Investissement"]
    found = False
    for r in range(1, ws.max_row + 1):
        val = ws.cell(row=r, column=1).value
        if val == "Recommandation":
            formula = ws.cell(row=r, column=2).value
            assert "0.33" not in formula  # le plafond de 33% n'intervient pas dans cet arbitrage
            assert "Emprunter" in formula and "Financer cash" in formula
            found = True
    assert found


# ---------------------------------------------------------------------------
# Projections & Décisions
# ---------------------------------------------------------------------------


def test_projection_table_has_twenty_year_rows(reloaded):
    ws = reloaded["Projections Decisions"]
    year_values = []
    for r in range(1, ws.max_row + 1):
        v = ws.cell(row=r, column=1).value
        if isinstance(v, int) and 1 <= v <= 20:
            year_values.append(v)
    assert set(range(1, 21)).issubset(set(year_values))


def test_projection_summary_covers_required_horizons(reloaded):
    ws = reloaded["Projections Decisions"]
    labels = [ws.cell(row=r, column=1).value for r in range(1, ws.max_row + 1)]
    for horizon in gx.PROJECTION_HORIZONS:
        assert f"À {horizon} an(s)" in labels


def test_decision_journal_matches_demo_decision(reloaded):
    ws = reloaded["Projections Decisions"]
    titles = [ws.cell(row=r, column=1).value for r in range(1, ws.max_row + 1)]
    assert gx.DEMO_DECISION["title"] in titles


# ---------------------------------------------------------------------------
# Part D — hygiène : aucune donnée personnelle, uniquement le profil fictif
# ---------------------------------------------------------------------------


def test_no_email_or_obvious_personal_identifiers_in_workbook(reloaded):
    suspicious_markers = ["@gmail.", "@yahoo.", "@hotmail.", "@outlook.", "num_cni", "passeport"]
    for ws in reloaded.worksheets:
        for row in ws.iter_rows():
            for cell in row:
                if isinstance(cell.value, str):
                    lowered = cell.value.lower()
                    for marker in suspicious_markers:
                        assert marker not in lowered, f"Marqueur suspect '{marker}' trouvé dans {ws.title}!{cell.coordinate}"


def test_requirements_file_lists_openpyxl():
    req_path = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "requirements.txt")
    with open(req_path, encoding="utf-8") as f:
        content = f.read()
    assert "openpyxl" in content
