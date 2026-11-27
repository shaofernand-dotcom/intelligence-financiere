#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
generate_excel.py — Générateur du classeur "Intelligence_Financiere_UEMOA.xlsx"

Reproduit, sous forme de formules Excel dynamiques (PMT, NPV, IRR, SUM, IF, IFERROR,
ROUND, MAX, MIN...), les règles financières codées dans lib/financialEngine.ts et le
jeu de données de démonstration "Cadre Abidjan" de lib/demoData.ts. Aucune hypothèse
financière nouvelle n'est introduite : les valeurs saisies ici sont une transcription
fidèle de demoData.ts (voir le dict DEMO_DATA ci-dessous).

Usage :
    pip install -r requirements.txt
    python generate_excel.py

Produit : Intelligence_Financiere_UEMOA.xlsx (7 onglets, données fictives préchargées).

IMPORTANT — limite d'openpyxl : les formules écrites ici ne sont PAS évaluées par ce
script (openpyxl n'embarque pas de moteur de calcul). Les valeurs affichées dans les
cellules de formule ne seront visibles qu'après ouverture du fichier dans Microsoft
Excel (ou LibreOffice Calc), qui recalculera tout à l'ouverture grâce au réglage
`fullCalcOnLoad = True` appliqué ci-dessous. Les tests Python (tests/test_generate_excel.py)
vérifient donc la structure, les formules elles-mêmes et les données d'entrée — jamais
un résultat de calcul, qui nécessite une vérification manuelle dans Excel.
"""

from __future__ import annotations

import datetime as dt

from openpyxl import Workbook
from openpyxl.comments import Comment
from openpyxl.formatting.rule import CellIsRule, ColorScaleRule
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from openpyxl.utils import get_column_letter
from openpyxl.worksheet.datavalidation import DataValidation
from openpyxl.worksheet.worksheet import Worksheet

# ============================================================================
# Constantes de style — palette professionnelle sobre (cohérente avec l'app web)
# ============================================================================

COLOR_BRAND_DARK = "173F2E"
COLOR_BRAND = "2F7D5A"
COLOR_BRAND_LIGHT = "D9ECE1"
COLOR_HEADER_TEXT = "FFFFFF"
COLOR_INPUT_FILL = "FFF8E1"  # jaune pâle = cellule modifiable par l'utilisateur
COLOR_CALC_FILL = "F2F7F4"  # vert très pâle = cellule calculée (formule)
COLOR_RISK_HIGH = "B3261E"
COLOR_RISK_MEDIUM = "B8860B"
COLOR_RISK_LOW = "2F7D5A"

MONEY_FMT = '#,##0 "FCFA"'
PCT_FMT = "0.00%"
DATE_FMT = "dd/mm/yyyy"

FONT_TITLE = Font(name="Calibri", size=16, bold=True, color=COLOR_BRAND_DARK)
FONT_SECTION = Font(name="Calibri", size=12, bold=True, color=COLOR_BRAND_DARK)
FONT_HEADER = Font(name="Calibri", size=10, bold=True, color=COLOR_HEADER_TEXT)
FONT_NOTE = Font(name="Calibri", size=9, italic=True, color="666666")

FILL_HEADER = PatternFill("solid", fgColor=COLOR_BRAND)
FILL_INPUT = PatternFill("solid", fgColor=COLOR_INPUT_FILL)
FILL_CALC = PatternFill("solid", fgColor=COLOR_CALC_FILL)
FILL_SECTION = PatternFill("solid", fgColor=COLOR_BRAND_LIGHT)

THIN = Side(style="thin", color="D9E5DF")
BORDER_ALL = Border(left=THIN, right=THIN, top=THIN, bottom=THIN)

TODAY = dt.date(2026, 11, 27)  # date de référence de génération ("as of")


def months_ago(n: int) -> dt.date:
    year = TODAY.year
    month = TODAY.month - n
    while month <= 0:
        month += 12
        year -= 1
    day = min(TODAY.day, 28)
    return dt.date(year, month, day)


SIX_MONTHS_AGO = months_ago(6)
FOURTEEN_MONTHS_AGO = months_ago(14)
TWO_YEARS_AGO = dt.date(TODAY.year - 2, TODAY.month, min(TODAY.day, 28))

# ============================================================================
# Données "Cadre Abidjan" — transcription fidèle de lib/demoData.ts
# ============================================================================

DEMO_INCOMES = [
    # (libellé, catégorie, montant net mensuel FCFA, régulier)
    ("Salaire net — Cadre entreprise", "salaire", 950_000, True),
    ("Revenu locatif — Studio Cocody", "locatif", 120_000, True),
    ("Mission conseil ponctuelle", "independant", 150_000, False),
]

DEMO_ASSETS = [
    # (libellé, catégorie, sous-type, valorisation, date valorisation, dépréciation %/an,
    #  décote liquidité %, mobilisable <48h)
    ("Compte courant NSIA Banque", "liquide", "compte_courant", 850_000, SIX_MONTHS_AGO, 0.0, 0.0, True),
    ("Épargne disponible — Fonds d'urgence", "liquide", "epargne", 1_200_000, SIX_MONTHS_AGO, 0.0, 0.0, True),
    ("Tontine mensuelle (non perçue ce mois)", "creance_bloquee", "tontine", 300_000, SIX_MONTHS_AGO, 0.0, 0.0, False),
    ("Résidence principale — Villa Cocody", "immobilise_usage", "residence_principale", 45_000_000, FOURTEEN_MONTHS_AGO, 0.0, 0.15, False),
    ("Véhicule personnel — SUV", "immobilise_usage", "vehicule", 12_000_000, TWO_YEARS_AGO, 0.15, 0.20, False),
    ("Studio locatif — Cocody Angré", "productif", "immobilier_locatif", 18_000_000, SIX_MONTHS_AGO, 0.0, 0.10, False),
    ("Portefeuille actions BRVM", "productif", "placement", 2_500_000, SIX_MONTHS_AGO, 0.0, 0.05, False),
]

DEMO_LOANS = [
    # (libellé, montant initial, capital restant dû, taux nominal, TEG, durée initiale (mois),
    #  durée restante (mois), mensualité, assurance/mois, frais dossier, pénalité IRA %, date départ)
    ("Crédit immobilier — Villa Cocody", 35_000_000, 28_500_000, 0.072, 0.0785, 240, 192, 268_000, 14_500, 350_000, 0.03, TWO_YEARS_AGO),
    ("Crédit auto — SUV", 12_000_000, 6_800_000, 0.085, 0.092, 60, 36, 205_000, 5_000, 80_000, 0.03, TWO_YEARS_AGO),
]

DEMO_FIXED_COMMITMENTS = [
    # (libellé, catégorie, montant/mois)
    ("Soutien familial mensuel", "soutien_familial", 80_000),
    ("Scolarité des enfants (mensualisée)", "scolarite", 60_000),
]

UEMOA_BUDGET_CATEGORIES = [
    # (catégorie, libellé, prévisionnel, réalisé)
    ("logement", "Logement", 50_000, 48_000),
    ("alimentation", "Alimentation", 180_000, 205_000),
    ("eau_electricite", "Eau / Électricité (CIE / SODECI)", 45_000, 52_000),
    ("transport_carburant", "Transport / Carburant", 90_000, 85_000),
    ("scolarite", "Scolarité", 60_000, 60_000),
    ("sante", "Santé", 30_000, 15_000),
    ("assurances", "Assurances", 25_000, 25_000),
    ("soutien_familial", "Soutien familial", 80_000, 80_000),
    ("dimes_dons", "Dîmes / Offrandes / Dons", 40_000, 40_000),
    ("abonnements", "Abonnements", 20_000, 22_000),
    ("loisirs", "Loisirs", 50_000, 70_000),
    ("remboursements_credits", "Remboursements crédits", 473_000, 473_000),
    ("investissements", "Investissements", 150_000, 100_000),
    ("imprevus", "Imprévus", 30_000, 45_000),
]

DEMO_SAVINGS_POCKETS = [
    # (libellé, catégorie, objectif, montant actuel, effort mensuel, date cible optionnelle)
    ("Fonds d'urgence", "urgence", 3_000_000, 1_200_000, 100_000, None),
    ("Précaution santé", "precaution", 1_000_000, 400_000, 30_000, None),
    ("Rentrée scolaire", "scolarite", 900_000, 300_000, 50_000, dt.date(TODAY.year, 9, 1)),
    ("Projet immobilier locatif", "projets", 5_000_000, 1_500_000, 150_000, None),
    ("Retraite complémentaire", "retraite", 20_000_000, 2_500_000, 70_000, None),
]

DEMO_RENTAL_PROJECT = {
    "label": "Studio locatif additionnel — Angré",
    "purchasePrice": 22_000_000,
    "acquisitionFeesRate": 0.08,
    "monthlyRentGross": 180_000,
    "vacancyRate": 0.05,
    "managementFeesRate": 0.08,
    "majorWorksProvisionRate": 0.05,
    "nonRecoverableChargesMonthly": 8_000,
    "annualPropertyTax": 90_000,
    "cashDown": 4_000_000,
    "monthlyLoanPayment": 160_000,
}

DEMO_VTC_PROJECT = {
    "label": "Véhicule VTC",
    "vehiclePrice": 9_000_000,
    "downtimeDaysPerMonth": 3,
    "dailyRevenueGross": 22_000,
    "maintenanceCostMonthly": 55_000,
    "driverSalaryMonthly": 130_000,
    "insuranceMonthly": 18_000,
    "platformCommissionRate": 0.15,
    "contingencyProvisionRate": 0.05,
    "cashDown": 1_500_000,
    "monthlyLoanPayment": 180_000,
}

DEMO_DECISION = {
    "title": "Porter l'épargne mensuelle à 150 000 FCFA",
    "justification": "Reconstituer le fonds d'urgence à 3 mois de charges avant tout nouvel investissement.",
    "target_metric": "Épargne mensuelle",
    "target_value": 150_000,
    "decided_at": SIX_MONTHS_AGO,
    "reviews": [
        (SIX_MONTHS_AGO, 100_000, "Démarrage progressif."),
        (TODAY, 100_000, "Écart persistant — dépenses imprévues en hausse."),
    ],
}

# Configuration fiscale — transcription de lib/fiscalConfig.ts (Côte d'Ivoire)
FISCAL_CONFIG = [
    ("CI", "Salaire", "—", 0.00, "Estimation avant impôts — barème progressif ITS à confirmer avec un expert-comptable", "2024-01-01"),
    ("CI", "Locatif", "Immobilier", 0.10, "CGI Côte d'Ivoire — impôt sur le revenu foncier (estimation) — à confirmer", "2024-01-01"),
    ("CI", "Plus-value mobilière", "BRVM", 0.00, "BRVM — exonération des plus-values pour les résidents UEMOA (estimation) — à confirmer", "2024-01-01"),
    ("CI", "Dividendes", "BRVM", 0.10, "IRVM Côte d'Ivoire (estimation) — à confirmer", "2024-01-01"),
]

PROJECTION_HORIZONS = [1, 3, 5, 10, 20]


# ============================================================================
# Helpers de mise en forme
# ============================================================================


def new_workbook() -> Workbook:
    wb = Workbook()
    wb.remove(wb.active)
    # Force Excel/LibreOffice à tout recalculer à l'ouverture (les formules ne sont
    # jamais évaluées par openpyxl lui-même).
    wb.calculation.fullCalcOnLoad = True
    return wb


def add_sheet(wb: Workbook, title: str) -> Worksheet:
    ws = wb.create_sheet(title=title)
    ws.sheet_view.showGridLines = False
    return ws


def set_widths(ws: Worksheet, widths: dict[str, float]) -> None:
    for col, width in widths.items():
        ws.column_dimensions[col].width = width


def title_cell(ws: Worksheet, cell: str, text: str) -> None:
    ws[cell] = text
    ws[cell].font = FONT_TITLE


def section_cell(ws: Worksheet, cell: str, text: str) -> None:
    ws[cell] = text
    ws[cell].font = FONT_SECTION


def note_cell(ws: Worksheet, cell: str, text: str) -> None:
    ws[cell] = text
    ws[cell].font = FONT_NOTE
    ws[cell].alignment = Alignment(wrap_text=True, vertical="top")


def header_row(ws: Worksheet, row: int, start_col: int, headers: list[str]) -> None:
    for i, h in enumerate(headers):
        c = ws.cell(row=row, column=start_col + i, value=h)
        c.font = FONT_HEADER
        c.fill = FILL_HEADER
        c.alignment = Alignment(horizontal="center", vertical="center", wrap_text=True)
        c.border = BORDER_ALL


def input_cell(ws: Worksheet, row: int, col: int, value, number_format: str | None = None):
    c = ws.cell(row=row, column=col, value=value)
    c.fill = FILL_INPUT
    c.border = BORDER_ALL
    if number_format:
        c.number_format = number_format
    return c


def calc_cell(ws: Worksheet, row: int, col: int, formula: str, number_format: str | None = None):
    c = ws.cell(row=row, column=col, value=formula)
    c.fill = FILL_CALC
    c.border = BORDER_ALL
    if number_format:
        c.number_format = number_format
    return c


def add_comment(ws: Worksheet, cell: str, text: str) -> None:
    ws[cell].comment = Comment(text, "Intelligence Financière", height=100, width=260)


def add_category_dropdown(ws: Worksheet, cell_range: str, options: list[str]) -> None:
    formula = '"' + ",".join(options) + '"'
    dv = DataValidation(type="list", formula1=formula, allow_blank=False, showDropDown=False)
    ws.add_data_validation(dv)
    dv.add(cell_range)


def risk_conditional_format(ws: Worksheet, cell_range: str, low_is_good: bool = False) -> None:
    """Vert si favorable, rouge si risqué. `low_is_good=True` pour un indicateur où une
    valeur basse est bonne (ex: taux d'endettement)."""
    green = PatternFill("solid", fgColor="D9ECE1")
    red = PatternFill("solid", fgColor="F8D7D5")
    if low_is_good:
        ws.conditional_formatting.add(
            cell_range, CellIsRule(operator="greaterThan", formula=["0.33"], fill=red)
        )
        ws.conditional_formatting.add(
            cell_range, CellIsRule(operator="lessThanOrEqual", formula=["0.33"], fill=green)
        )
    else:
        ws.conditional_formatting.add(
            cell_range, CellIsRule(operator="lessThan", formula=["0"], fill=red)
        )
        ws.conditional_formatting.add(
            cell_range, CellIsRule(operator="greaterThanOrEqual", formula=["0"], fill=green)
        )


# ============================================================================
# Onglet 2 — BILAN PATRIMONIAL
# ============================================================================

SHEET_BILAN = "Bilan Patrimonial"


def build_bilan_sheet(wb: Workbook, credit_refs: dict) -> dict:
    ws = add_sheet(wb, SHEET_BILAN)
    set_widths(ws, {"A": 38, "B": 16, "C": 18, "D": 16, "E": 14, "F": 14, "G": 14, "H": 12, "I": 18, "J": 18})

    title_cell(ws, "A1", "BILAN PATRIMONIAL")
    note_cell(
        ws, "A2",
        "Patrimoine net = Total des actifs valorisés − Total des passifs réels. "
        "Une tontine non perçue est une créance bloquée, jamais une liquidité immédiate. "
        "Les charges futures (loyers, scolarité prévisionnelle) ne sont jamais inscrites au passif.",
    )

    # --- Actifs ---------------------------------------------------------------
    section_cell(ws, "A4", "ACTIFS")
    headers = [
        "Libellé", "Catégorie", "Sous-type", "Valeur d'acquisition (FCFA)", "Date de valorisation",
        "Dépréciation %/an", "Décote liquidité %", "Mobilisable < 48h",
        "Valeur actuelle estimée (FCFA)", "Valeur réalisable (FCFA)",
    ]
    header_row(ws, 5, 1, headers)
    add_category_dropdown(ws, "B6:B100", ["liquide", "immobilise_usage", "productif", "creance_bloquee"])

    first_asset_row = 6
    row = first_asset_row
    for label, category, subtype, value, val_date, dep_rate, disc_rate, reachable in DEMO_ASSETS:
        input_cell(ws, row, 1, label)
        input_cell(ws, row, 2, category)
        input_cell(ws, row, 3, subtype)
        input_cell(ws, row, 4, value, MONEY_FMT)
        input_cell(ws, row, 5, val_date, DATE_FMT)
        input_cell(ws, row, 6, dep_rate, PCT_FMT)
        input_cell(ws, row, 7, disc_rate, PCT_FMT)
        input_cell(ws, row, 8, reachable)
        # Valeur actuelle = valorisation * (1 - dépréciation)^(années écoulées depuis la valorisation)
        calc_cell(
            ws, row, 9,
            f"=D{row}*(1-F{row})^((TODAY()-E{row})/365.25)",
            MONEY_FMT,
        )
        # Valeur réalisable = valeur actuelle * (1 - décote de liquidité)
        calc_cell(ws, row, 10, f"=I{row}*(1-G{row})", MONEY_FMT)
        row += 1
    last_asset_row = row - 1

    # Alerte fraîcheur de valorisation (> 12 mois) en conditional formatting sur la colonne date
    stale_fill = PatternFill("solid", fgColor="F8D7D5")
    ws.conditional_formatting.add(
        f"E{first_asset_row}:E{last_asset_row}",
        CellIsRule(operator="lessThan", formula=[f"TODAY()-365"], fill=stale_fill),
    )

    totals_row = last_asset_row + 2
    section_cell(ws, f"A{totals_row}", "Totaux par catégorie d'actifs")
    cat_row = totals_row + 1
    categories = [
        ("liquide", "Actifs liquides"),
        ("immobilise_usage", "Actifs immobilisés (usage)"),
        ("productif", "Actifs productifs"),
        ("creance_bloquee", "Créances bloquées (ex: tontines non perçues)"),
    ]
    cat_cell_refs = {}
    for cat_key, cat_label in categories:
        ws.cell(row=cat_row, column=1, value=cat_label).font = Font(bold=True)
        formula = f'=SUMIF(B{first_asset_row}:B{last_asset_row},"{cat_key}",I{first_asset_row}:I{last_asset_row})'
        calc_cell(ws, cat_row, 9, formula, MONEY_FMT)
        cat_cell_refs[cat_key] = f"I{cat_row}"
        cat_row += 1

    total_bruts_row = cat_row
    ws.cell(row=total_bruts_row, column=1, value="Total actifs bruts (valeur actuelle)").font = Font(bold=True)
    calc_cell(ws, total_bruts_row, 9, f"=SUM(I{first_asset_row}:I{last_asset_row})", MONEY_FMT)

    total_realisable_row = total_bruts_row + 1
    ws.cell(row=total_realisable_row, column=1, value="Total actifs — valeur de réalisation rapide").font = Font(bold=True)
    calc_cell(ws, total_realisable_row, 10, f"=SUM(J{first_asset_row}:J{last_asset_row})", MONEY_FMT)

    liquidite_row = total_realisable_row + 1
    ws.cell(row=liquidite_row, column=1, value="Liquidité immédiate (mobilisable < 48h)").font = Font(bold=True)
    calc_cell(
        ws, liquidite_row, 9,
        f'=SUMIFS(I{first_asset_row}:I{last_asset_row},B{first_asset_row}:B{last_asset_row},"liquide",'
        f"H{first_asset_row}:H{last_asset_row},TRUE)",
        MONEY_FMT,
    )

    # --- Passifs réels ----------------------------------------------------------
    passifs_title_row = liquidite_row + 2
    section_cell(ws, f"A{passifs_title_row}", "PASSIFS RÉELS (capital restant dû uniquement)")
    note_cell(
        ws, f"A{passifs_title_row + 1}",
        "Jamais les loyers futurs ni la scolarité prévisionnelle : ce sont des charges récurrentes (Budget), pas des dettes.",
    )
    passifs_header_row = passifs_title_row + 2
    header_row(ws, passifs_header_row, 1, ["Libellé", "Catégorie", "Capital restant dû (FCFA)", "Source"])
    first_liability_row = passifs_header_row + 1
    liab_row = first_liability_row
    for label, *_rest in DEMO_LOANS:
        input_cell(ws, liab_row, 1, label)
        input_cell(ws, liab_row, 2, "credit")
        # Le capital restant dû est l'unique source de vérité du Simulateur de Crédit (onglet 5) :
        # jamais ressaisi ici, uniquement référencé, pour qu'une mise à jour s'y propage automatiquement.
        calc_cell(ws, liab_row, 3, f"={credit_refs['principal_remaining'][label]}", MONEY_FMT)
        input_cell(ws, liab_row, 4, "Lié au Simulateur de Crédit")
        liab_row += 1
    last_liability_row = liab_row - 1

    total_passifs_row = last_liability_row + 1
    ws.cell(row=total_passifs_row, column=1, value="Total passifs réels").font = Font(bold=True)
    calc_cell(ws, total_passifs_row, 3, f"=SUM(C{first_liability_row}:C{last_liability_row})", MONEY_FMT)

    patrimoine_row = total_passifs_row + 2
    ws.cell(row=patrimoine_row, column=1, value="PATRIMOINE NET").font = Font(bold=True, size=12)
    calc_cell(ws, patrimoine_row, 3, f"=I{total_bruts_row}-C{total_passifs_row}", MONEY_FMT)
    ws.cell(row=patrimoine_row, column=3).font = Font(bold=True, size=12)

    patrimoine_realisable_row = patrimoine_row + 1
    ws.cell(row=patrimoine_realisable_row, column=1, value="Patrimoine net réalisable (valeur de réalisation rapide)").font = Font(bold=True)
    calc_cell(ws, patrimoine_realisable_row, 3, f"=J{total_realisable_row}-C{total_passifs_row}", MONEY_FMT)

    ws.freeze_panes = "A6"

    return {
        "sheet": SHEET_BILAN,
        "first_asset_row": first_asset_row,
        "last_asset_row": last_asset_row,
        "total_actifs_bruts": f"'{SHEET_BILAN}'!I{total_bruts_row}",
        "total_actifs_realisable": f"'{SHEET_BILAN}'!J{total_realisable_row}",
        "total_passifs": f"'{SHEET_BILAN}'!C{total_passifs_row}",
        "patrimoine_net": f"'{SHEET_BILAN}'!C{patrimoine_row}",
        "patrimoine_net_realisable": f"'{SHEET_BILAN}'!C{patrimoine_realisable_row}",
        "liquidite_immediate": f"'{SHEET_BILAN}'!I{liquidite_row}",
        "total_productif": f"'{SHEET_BILAN}'!{cat_cell_refs['productif']}",
        "first_liability_row": first_liability_row,
        "last_liability_row": last_liability_row,
        "stale_count_formula": (
            f'=SUMPRODUCT((E{first_asset_row}:E{last_asset_row}<TODAY()-365)*1)'
        ),
    }


# ============================================================================
# Onglet 5 — SIMULATEUR DE CRÉDIT
# ============================================================================

SHEET_CREDIT = "Simulateur de Credit"


def build_credit_sheet(wb: Workbook) -> dict:
    ws = add_sheet(wb, SHEET_CREDIT)
    set_widths(ws, {"A": 32, "B": 20, "C": 20, "D": 18, "E": 16, "F": 16, "G": 16, "H": 16})

    title_cell(ws, "A1", "INGÉNIERIE & SIMULATION DE CRÉDIT")
    note_cell(
        ws, "A2",
        "La comparaison porte sur le coût total restant à payer à partir d'aujourd'hui "
        "(capital + intérêts + assurance), jamais sur la seule mensualité. Une mensualité plus "
        "basse qui augmente le coût total n'est jamais comptée comme une économie.",
    )

    principal_remaining_refs: dict[str, str] = {}
    monthly_cost_refs: list[str] = []  # mensualité + assurance, pour le Tableau de bord
    loan_amortization_refs: dict[str, dict] = {}

    row = 4
    for (label, initial_amount, principal, nominal_rate, teg_rate, initial_duration, remaining_duration,
         monthly_payment, insurance, fees, ira_rate, start_date) in DEMO_LOANS:

        section_cell(ws, f"A{row}", label)
        row += 1
        params_header_row = row
        header_row(ws, params_header_row, 1, [
            "Capital restant dû", "TEG annuel", "Durée restante (mois)", "Mensualité (hors assurance)",
            "Assurance/mois", "Frais de dossier", "Pénalité IRA %", "Date de départ",
        ])
        row += 1
        p_row = row
        input_cell(ws, p_row, 1, principal, MONEY_FMT)
        input_cell(ws, p_row, 2, teg_rate, PCT_FMT)
        input_cell(ws, p_row, 3, remaining_duration)
        input_cell(ws, p_row, 4, monthly_payment, MONEY_FMT)
        input_cell(ws, p_row, 5, insurance, MONEY_FMT)
        input_cell(ws, p_row, 6, fees, MONEY_FMT)
        input_cell(ws, p_row, 7, ira_rate, PCT_FMT)
        input_cell(ws, p_row, 8, start_date, DATE_FMT)
        principal_remaining_refs[label] = f"'{SHEET_CREDIT}'!A{p_row}"
        row += 2

        # --- Tableau d'amortissement dynamique (situation actuelle / conservation) -----
        section_cell(ws, f"A{row}", "Tableau d'amortissement (situation actuelle)")
        row += 1
        amort_header_row = row
        header_row(ws, amort_header_row, 1, [
            "Mois", "Capital début (FCFA)", "Intérêts (FCFA)", "Capital remboursé (FCFA)",
            "Assurance (FCFA)", "Mensualité totale (FCFA)", "Capital fin (FCFA)",
        ])
        row += 1
        first_amort_row = row
        for m in range(1, remaining_duration + 1):
            ws.cell(row=row, column=1, value=m)
            if m == 1:
                calc_cell(ws, row, 2, f"=A{p_row}", MONEY_FMT)
            else:
                calc_cell(ws, row, 2, f"=G{row - 1}", MONEY_FMT)
            calc_cell(ws, row, 3, f"=B{row}*$B${p_row}/12", MONEY_FMT)
            calc_cell(ws, row, 4, f"=MIN($D${p_row}-C{row},B{row})", MONEY_FMT)
            calc_cell(ws, row, 5, f"=$E${p_row}", MONEY_FMT)
            calc_cell(ws, row, 6, f"=D{row}+C{row}+E{row}", MONEY_FMT)
            calc_cell(ws, row, 7, f"=MAX(B{row}-D{row},0)", MONEY_FMT)
            row += 1
        last_amort_row = row - 1
        ws.row_dimensions.group(first_amort_row, last_amort_row, outline_level=1, hidden=True)

        total_cost_row = row
        ws.cell(row=total_cost_row, column=1, value="Coût total restant (conservation)").font = Font(bold=True)
        calc_cell(ws, total_cost_row, 6, f"=SUM(F{first_amort_row}:F{last_amort_row})", MONEY_FMT)
        row += 2

        # --- Comparateur de 5 scénarios ------------------------------------------
        section_cell(ws, f"A{row}", "Comparateur de scénarios (coût total restant)")
        row += 1
        scen_header_row = row
        header_row(ws, scen_header_row, 1, [
            "Scénario", "Paramètre modifiable", "Nouvelle mensualité (FCFA)",
            "Coût ponctuel — IRA/frais (FCFA)", "Coût total restant (FCFA)", "Économie vs conservation (FCFA)",
        ])
        row += 1

        conservation_row = row
        ws.cell(row=conservation_row, column=1, value="Conservation du crédit actuel")
        calc_cell(ws, conservation_row, 3, f"=D{p_row}", MONEY_FMT)
        calc_cell(ws, conservation_row, 4, "=0", MONEY_FMT)
        calc_cell(ws, conservation_row, 5, f"=F{total_cost_row}", MONEY_FMT)
        calc_cell(ws, conservation_row, 6, "=0", MONEY_FMT)
        row += 1

        partiel_row = row
        ws.cell(row=partiel_row, column=1, value="Remboursement anticipé partiel")
        input_cell(ws, partiel_row, 2, 2_000_000, MONEY_FMT)
        calc_cell(ws, partiel_row, 3, f"=-PMT($B${p_row}/12,$C${p_row},$A${p_row}-B{partiel_row})", MONEY_FMT)
        calc_cell(ws, partiel_row, 4, f"=B{partiel_row}*$G${p_row}", MONEY_FMT)
        calc_cell(
            ws, partiel_row, 5,
            f"=(C{partiel_row}+$E${p_row})*$C${p_row}+B{partiel_row}+D{partiel_row}",
            MONEY_FMT,
        )
        calc_cell(ws, partiel_row, 6, f"=E{conservation_row}-E{partiel_row}", MONEY_FMT)
        row += 1

        total_row = row
        ws.cell(row=total_row, column=1, value="Remboursement anticipé total")
        calc_cell(ws, total_row, 4, f"=$A${p_row}*$G${p_row}", MONEY_FMT)
        calc_cell(ws, total_row, 5, f"=$A${p_row}+D{total_row}", MONEY_FMT)
        calc_cell(ws, total_row, 6, f"=E{conservation_row}-E{total_row}", MONEY_FMT)
        row += 1

        reech_row = row
        ws.cell(row=reech_row, column=1, value="Rééchelonnement (nouvelle durée)")
        input_cell(ws, reech_row, 2, max(1, remaining_duration - 24))
        calc_cell(ws, reech_row, 3, f"=-PMT($B${p_row}/12,B{reech_row},$A${p_row})", MONEY_FMT)
        calc_cell(ws, reech_row, 4, "=0", MONEY_FMT)
        calc_cell(ws, reech_row, 5, f"=(C{reech_row}+$E${p_row})*B{reech_row}", MONEY_FMT)
        calc_cell(ws, reech_row, 6, f"=E{conservation_row}-E{reech_row}", MONEY_FMT)
        row += 1

        rachat_row = row
        ws.cell(row=rachat_row, column=1, value="Rachat de crédit (nouveau taux/durée)")
        ws.cell(row=rachat_row, column=2, value="(paramètres ci-dessous)").font = FONT_NOTE
        new_rate_cell_formula = max(nominal_rate - 0.01, 0.001)
        # 3 cellules dédiées pour les paramètres du rachat (plus lisible qu'un texte composite)
        rachat_rate_row = row + 1
        input_cell(ws, rachat_rate_row, 2, round(new_rate_cell_formula, 4), PCT_FMT)
        ws.cell(row=rachat_rate_row, column=1, value="— Nouveau taux annuel")
        rachat_duration_row = row + 2
        input_cell(ws, rachat_duration_row, 2, remaining_duration)
        ws.cell(row=rachat_duration_row, column=1, value="— Nouvelle durée (mois)")
        rachat_fees_row = row + 3
        input_cell(ws, rachat_fees_row, 2, 100_000, MONEY_FMT)
        ws.cell(row=rachat_fees_row, column=1, value="— Frais de rachat")

        calc_cell(ws, rachat_row, 3, f"=-PMT(B{rachat_rate_row}/12,B{rachat_duration_row},$A${p_row})", MONEY_FMT)
        calc_cell(ws, rachat_row, 4, f"=B{rachat_fees_row}", MONEY_FMT)
        calc_cell(
            ws, rachat_row, 5,
            f"=(C{rachat_row}+$E${p_row})*B{rachat_duration_row}+D{rachat_row}",
            MONEY_FMT,
        )
        calc_cell(ws, rachat_row, 6, f"=E{conservation_row}-E{rachat_row}", MONEY_FMT)
        row = rachat_fees_row + 2

        monthly_cost_refs.append(f"'{SHEET_CREDIT}'!D{p_row}+'{SHEET_CREDIT}'!E{p_row}")
        loan_amortization_refs[label] = {
            "principal_row": p_row,
            "first_amort_row": first_amort_row,
            "last_amort_row": last_amort_row,
            "remaining_duration_cell": f"'{SHEET_CREDIT}'!C{p_row}",
            "balance_col": "G",
        }
        row += 2

    ws.freeze_panes = "A4"

    return {
        "sheet": SHEET_CREDIT,
        "principal_remaining": principal_remaining_refs,
        "monthly_cost_refs": monthly_cost_refs,
        "loan_amortization": loan_amortization_refs,
    }


# ============================================================================
# Onglet 3 — BUDGET & FLUX UEMOA
# ============================================================================

SHEET_BUDGET = "Budget Flux UEMOA"


def build_budget_sheet(wb: Workbook) -> dict:
    ws = add_sheet(wb, SHEET_BUDGET)
    set_widths(ws, {"A": 34, "B": 16, "C": 16, "D": 14, "E": 16})

    title_cell(ws, "A1", "BUDGET & FLUX — CATÉGORIES UEMOA")
    note_cell(
        ws, "A2",
        "Les transferts vers l'épargne et les retenues déjà déduites du salaire net ne sont pas "
        "recomptés ici : seuls les revenus nets perçus et les dépenses réellement sorties sont suivis.",
    )

    # --- Revenus du mois ---------------------------------------------------
    section_cell(ws, "A4", "REVENUS DU MOIS")
    header_row(ws, 5, 1, ["Source", "Catégorie", "Montant net perçu (FCFA)", "Régulier"])
    row = 6
    income_rows_start = row
    for label, category, amount, is_regular in DEMO_INCOMES:
        input_cell(ws, row, 1, label)
        input_cell(ws, row, 2, category)
        input_cell(ws, row, 3, amount, MONEY_FMT)
        input_cell(ws, row, 4, is_regular)
        row += 1
    income_rows_end = row - 1

    tontine_row = row
    ws.cell(row=tontine_row, column=1, value="Tontine mensuelle (non perçue ce mois — voir Bilan)")
    input_cell(ws, tontine_row, 2, "tontine")
    input_cell(ws, tontine_row, 3, 0, MONEY_FMT)
    input_cell(ws, tontine_row, 4, False)
    row += 1

    total_revenus_row = row
    ws.cell(row=total_revenus_row, column=1, value="Total revenus nets du mois").font = Font(bold=True)
    calc_cell(ws, total_revenus_row, 3, f"=SUM(C{income_rows_start}:C{tontine_row})", MONEY_FMT)
    total_revenus_reguliers_row = total_revenus_row + 1
    ws.cell(row=total_revenus_reguliers_row, column=1, value="dont revenus réguliers (base du taux d'endettement)").font = FONT_NOTE
    calc_cell(
        ws, total_revenus_reguliers_row, 3,
        f"=SUMIF(D{income_rows_start}:D{tontine_row},TRUE,C{income_rows_start}:C{tontine_row})",
        MONEY_FMT,
    )

    # --- Dépenses du mois (catégories UEMOA) -------------------------------
    depenses_title_row = total_revenus_reguliers_row + 2
    section_cell(ws, f"A{depenses_title_row}", "DÉPENSES DU MOIS — CATÉGORIES UEMOA")
    header_row(ws, depenses_title_row + 1, 1, ["Catégorie", "Prévisionnel (FCFA)", "Réalisé (FCFA)", "Écart (FCFA)", "% du budget consommé"])
    first_cat_row = depenses_title_row + 2
    row = first_cat_row
    cat_cell_by_key: dict[str, int] = {}
    for cat_key, cat_label, planned, actual in UEMOA_BUDGET_CATEGORIES:
        ws.cell(row=row, column=1, value=cat_label)
        input_cell(ws, row, 2, planned, MONEY_FMT)
        input_cell(ws, row, 3, actual, MONEY_FMT)
        calc_cell(ws, row, 4, f"=B{row}-C{row}", MONEY_FMT)
        calc_cell(ws, row, 5, f'=IFERROR(C{row}/B{row},0)', PCT_FMT)
        cat_cell_by_key[cat_key] = row
        row += 1
    last_cat_row = row - 1

    risk_conditional_format(ws, f"D{first_cat_row}:D{last_cat_row}")

    total_depenses_row = row + 1
    ws.cell(row=total_depenses_row, column=1, value="Total dépenses du mois").font = Font(bold=True)
    calc_cell(ws, total_depenses_row, 2, f"=SUM(B{first_cat_row}:B{last_cat_row})", MONEY_FMT)
    calc_cell(ws, total_depenses_row, 3, f"=SUM(C{first_cat_row}:C{last_cat_row})", MONEY_FMT)
    calc_cell(ws, total_depenses_row, 4, f"=B{total_depenses_row}-C{total_depenses_row}", MONEY_FMT)

    reste_a_vivre_row = total_depenses_row + 1
    ws.cell(row=reste_a_vivre_row, column=1, value="RESTE À VIVRE (revenus − dépenses réalisées)").font = Font(bold=True, size=12)
    calc_cell(ws, reste_a_vivre_row, 3, f"=C{total_revenus_row}-C{total_depenses_row}", MONEY_FMT)

    ws.freeze_panes = f"A{first_cat_row}"

    investissements_row = cat_cell_by_key["investissements"]
    remboursements_row = cat_cell_by_key["remboursements_credits"]
    soutien_row = cat_cell_by_key["soutien_familial"]
    scolarite_row = cat_cell_by_key["scolarite"]

    return {
        "sheet": SHEET_BUDGET,
        "total_revenus": f"'{SHEET_BUDGET}'!C{total_revenus_row}",
        "total_revenus_reguliers": f"'{SHEET_BUDGET}'!C{total_revenus_reguliers_row}",
        "total_depenses_planned": f"'{SHEET_BUDGET}'!B{total_depenses_row}",
        "total_depenses_actual": f"'{SHEET_BUDGET}'!C{total_depenses_row}",
        "reste_a_vivre": f"'{SHEET_BUDGET}'!C{reste_a_vivre_row}",
        "epargne_realisee": f"'{SHEET_BUDGET}'!C{investissements_row}",
        "soutien_familial_realise": f"'{SHEET_BUDGET}'!C{soutien_row}",
        "scolarite_realise": f"'{SHEET_BUDGET}'!C{scolarite_row}",
        "first_cat_row": first_cat_row,
        "last_cat_row": last_cat_row,
        "income_range": f"'{SHEET_BUDGET}'!A{income_rows_start}:A{tontine_row}",
        "budget_cat_range": f"'{SHEET_BUDGET}'!A{first_cat_row}:A{last_cat_row}",
    }


# ============================================================================
# Onglet 4 — POCHES D'ÉPARGNE
# ============================================================================

SHEET_POCHES = "Poches Epargne"


def build_poches_sheet(wb: Workbook) -> dict:
    ws = add_sheet(wb, SHEET_POCHES)
    set_widths(ws, {"A": 28, "B": 16, "C": 18, "D": 16, "E": 16, "F": 14, "G": 16, "H": 16})

    title_cell(ws, "A1", "POCHES D'ÉPARGNE")
    note_cell(
        ws, "A2",
        "Les liquidités disponibles, les placements productifs et les tontines bloquées (voir Bilan "
        "Patrimonial) sont distincts : une tontine en cours n'alimente jamais l'effort d'épargne ici.",
    )

    header_row(ws, 4, 1, [
        "Poche", "Catégorie", "Objectif (FCFA)", "Capital actuel (FCFA)", "Effort mensuel (FCFA)",
        "Progression %", "Mois restants", "Date estimée d'atteinte",
    ])
    add_category_dropdown(ws, "B5:B50", ["urgence", "precaution", "scolarite", "famille", "projets", "investissement", "retraite"])

    first_row = 5
    row = first_row
    for label, category, target, current, contribution, target_date in DEMO_SAVINGS_POCKETS:
        input_cell(ws, row, 1, label)
        input_cell(ws, row, 2, category)
        input_cell(ws, row, 3, target, MONEY_FMT)
        input_cell(ws, row, 4, current, MONEY_FMT)
        input_cell(ws, row, 5, contribution, MONEY_FMT)
        calc_cell(ws, row, 6, f"=IFERROR(D{row}/C{row},0)", PCT_FMT)
        calc_cell(
            ws, row, 7,
            f'=IF(D{row}>=C{row},0,IF(E{row}<=0,"N/A",ROUNDUP((C{row}-D{row})/E{row},0)))',
        )
        calc_cell(
            ws, row, 8,
            f'=IF(ISNUMBER(G{row}),EDATE(TODAY(),G{row}),"—")',
            DATE_FMT,
        )
        row += 1
    last_row = row - 1

    risk_conditional_format(ws, f"F{first_row}:F{last_row}")

    total_row = last_row + 2
    ws.cell(row=total_row, column=1, value="Total épargne constituée (toutes poches)").font = Font(bold=True)
    calc_cell(ws, total_row, 4, f"=SUM(D{first_row}:D{last_row})", MONEY_FMT)
    effort_total_row = total_row + 1
    ws.cell(row=effort_total_row, column=1, value="Effort mensuel total requis").font = Font(bold=True)
    calc_cell(ws, effort_total_row, 5, f"=SUM(E{first_row}:E{last_row})", MONEY_FMT)

    ws.freeze_panes = f"A{first_row}"

    return {
        "sheet": SHEET_POCHES,
        "total_epargne_constituee": f"'{SHEET_POCHES}'!D{total_row}",
        "effort_mensuel_total": f"'{SHEET_POCHES}'!E{effort_total_row}",
        "first_row": first_row,
        "last_row": last_row,
    }


# ============================================================================
# Onglet 6 — SIMULATEUR D'INVESTISSEMENT (Immobilier locatif + Transport/VTC)
# ============================================================================

SHEET_INVEST = "Simulateur Investissement"

SCENARIO_COLUMNS = [("Pessimiste", 3), ("Central", 4), ("Optimiste", 5)]  # (libellé, colonne Excel)


def _scenario_mult_formulas(variation_cell: str) -> dict[str, dict[int, str]]:
    """Formules de multiplicateur revenu/coût par colonne de scénario (B=variation)."""
    return {
        "rev": {3: f"=1-{variation_cell}", 4: "=1", 5: f"=1+{variation_cell}"},
        "cost": {3: f"=1+{variation_cell}", 4: "=1", 5: f"=1-{variation_cell}"},
    }


def scenario_header_row(ws: Worksheet, row: int, indicator_label: str) -> None:
    """En-têtes "Indicateur | (B vide) | Pessimiste | Central | Optimiste" alignés sur SCENARIO_COLUMNS (C/D/E)."""
    c = ws.cell(row=row, column=1, value=indicator_label)
    c.font = FONT_HEADER
    c.fill = FILL_HEADER
    c.border = BORDER_ALL
    blank = ws.cell(row=row, column=2, value=None)
    blank.fill = FILL_HEADER
    blank.border = BORDER_ALL
    for label, col in SCENARIO_COLUMNS:
        hc = ws.cell(row=row, column=col, value=label)
        hc.font = FONT_HEADER
        hc.fill = FILL_HEADER
        hc.alignment = Alignment(horizontal="center", vertical="center")
        hc.border = BORDER_ALL


def build_investissement_sheet(wb: Workbook) -> dict:
    ws = add_sheet(wb, SHEET_INVEST)
    set_widths(ws, {"A": 34, "B": 16, "C": 16, "D": 16, "E": 16})

    title_cell(ws, "A1", "SIMULATEUR D'INVESTISSEMENT & LEVIER BANCAIRE")
    note_cell(
        ws, "A2",
        "Coûts cachés obligatoires inclus (vacance, entretien, gestion, immobilisation, commissions...). "
        "L'emprunt n'est jamais validé sur la seule base du plafond bancaire de 33% : voir l'arbitrage "
        "comptant vs crédit en bas de cet onglet.",
    )

    row = 4

    # =========================== MODÈLE A — IMMOBILIER LOCATIF ===========================
    p = DEMO_RENTAL_PROJECT
    section_cell(ws, f"A{row}", f"A. IMMOBILIER LOCATIF — {p['label']}")
    row += 1

    input_labels_rental = [
        ("purchasePrice", "Prix d'achat (FCFA)", p["purchasePrice"], MONEY_FMT),
        ("acquisitionFeesRate", "Frais d'acquisition (%)", p["acquisitionFeesRate"], PCT_FMT),
        ("monthlyRentGross", "Loyer brut mensuel (FCFA)", p["monthlyRentGross"], MONEY_FMT),
        ("vacancyRate", "Vacance locative (%/an)", p["vacancyRate"], PCT_FMT),
        ("managementFeesRate", "Frais de gestion (% loyers)", p["managementFeesRate"], PCT_FMT),
        ("majorWorksProvisionRate", "Provision gros travaux (% loyers)", p["majorWorksProvisionRate"], PCT_FMT),
        ("nonRecoverableChargesMonthly", "Charges non récupérables/mois (FCFA)", p["nonRecoverableChargesMonthly"], MONEY_FMT),
        ("annualPropertyTax", "Impôts fonciers annuels (FCFA)", p["annualPropertyTax"], MONEY_FMT),
        ("cashDown", "Apport cash (FCFA)", p["cashDown"], MONEY_FMT),
        ("monthlyLoanPayment", "Mensualité crédit liée (FCFA)", p["monthlyLoanPayment"], MONEY_FMT),
    ]
    rental_input_rows: dict[str, int] = {}
    for key, label, value, fmt in input_labels_rental:
        ws.cell(row=row, column=1, value=label)
        input_cell(ws, row, 2, value, fmt)
        rental_input_rows[key] = row
        row += 1

    variation_row = row
    ws.cell(row=variation_row, column=1, value="Variation de scénario (±%)")
    input_cell(ws, variation_row, 2, 0.15, PCT_FMT)
    add_comment(
        ws, f"B{variation_row}",
        "Hypothèse clé : amplitude symétrique appliquée au loyer (scénario pessimiste/optimiste) et "
        "aux coûts (vacance, gestion, travaux, charges, impôts fonciers). Modifiable librement.",
    )
    row += 2

    scen_header_row = row
    scenario_header_row(ws, scen_header_row, "Indicateur")
    row += 1

    mult = _scenario_mult_formulas(f"$B${variation_row}")
    mult_row = row
    ws.cell(row=mult_row, column=1, value="Multiplicateur revenu / coût")
    for _, col in SCENARIO_COLUMNS:
        ws.cell(row=mult_row, column=col, value=mult["rev"][col])
    mult_cost_row = mult_row + 1
    ws.cell(row=mult_cost_row, column=1, value="(coût)")
    ws.cell(row=mult_cost_row, column=1).font = FONT_NOTE
    for _, col in SCENARIO_COLUMNS:
        ws.cell(row=mult_cost_row, column=col, value=mult["cost"][col])
    row = mult_cost_row + 1

    def R(key: str) -> str:
        return f"$B${rental_input_rows[key]}"

    rows_def = {}
    for metric_key, metric_label in [
        ("gross_rent", "Loyer brut annuel"),
        ("vacancy_loss", "Perte vacance locative"),
        ("mgmt_fees", "Frais de gestion"),
        ("works_provision", "Provision gros travaux"),
        ("charges_annual", "Charges non récupérables (an)"),
        ("loan_annual", "Annuité crédit"),
        ("acquisition_cost", "Coût total d'acquisition"),
        ("net_revenue", "Revenu net annuel (avant crédit)"),
        ("net_cashflow_annual", "Cash-flow net annuel"),
        ("net_cashflow_monthly", "Cash-flow net mensuel"),
        ("gross_yield", "Rentabilité brute (%)"),
        ("net_yield", "Rentabilité nette (%)"),
        ("breakeven_monthly", "Seuil de rentabilité (charges/mois)"),
        ("roi", "ROI annuel sur apport (%)"),
    ]:
        ws.cell(row=row, column=1, value=metric_label)
        rows_def[metric_key] = row
        row += 1

    for _, col in SCENARIO_COLUMNS:
        cl = get_column_letter(col)
        ws.cell(row=rows_def["gross_rent"], column=col, value=f"={R('monthlyRentGross')}*12*{cl}{mult_row}")
        ws.cell(row=rows_def["vacancy_loss"], column=col, value=f"={cl}{rows_def['gross_rent']}*{R('vacancyRate')}*{cl}{mult_cost_row}")
        ws.cell(row=rows_def["mgmt_fees"], column=col, value=f"={cl}{rows_def['gross_rent']}*{R('managementFeesRate')}*{cl}{mult_cost_row}")
        ws.cell(row=rows_def["works_provision"], column=col, value=f"={cl}{rows_def['gross_rent']}*{R('majorWorksProvisionRate')}*{cl}{mult_cost_row}")
        ws.cell(row=rows_def["charges_annual"], column=col, value=f"={R('nonRecoverableChargesMonthly')}*12*{cl}{mult_cost_row}")
        ws.cell(row=rows_def["loan_annual"], column=col, value=f"={R('monthlyLoanPayment')}*12")
        ws.cell(row=rows_def["acquisition_cost"], column=col, value=f"={R('purchasePrice')}*(1+{R('acquisitionFeesRate')})")
        ws.cell(
            row=rows_def["net_revenue"], column=col,
            value=(
                f"={cl}{rows_def['gross_rent']}-{cl}{rows_def['vacancy_loss']}-{cl}{rows_def['mgmt_fees']}"
                f"-{cl}{rows_def['works_provision']}-{cl}{rows_def['charges_annual']}"
                f"-{R('annualPropertyTax')}*{cl}{mult_cost_row}"
            ),
        )
        ws.cell(row=rows_def["net_cashflow_annual"], column=col, value=f"={cl}{rows_def['net_revenue']}-{cl}{rows_def['loan_annual']}")
        ws.cell(row=rows_def["net_cashflow_monthly"], column=col, value=f"={cl}{rows_def['net_cashflow_annual']}/12")
        ws.cell(row=rows_def["gross_yield"], column=col, value=f"=IFERROR({cl}{rows_def['gross_rent']}/{cl}{rows_def['acquisition_cost']},0)")
        ws.cell(row=rows_def["net_yield"], column=col, value=f"=IFERROR({cl}{rows_def['net_revenue']}/{cl}{rows_def['acquisition_cost']},0)")
        ws.cell(
            row=rows_def["breakeven_monthly"], column=col,
            value=(
                f"=({cl}{rows_def['vacancy_loss']}+{cl}{rows_def['mgmt_fees']}+{cl}{rows_def['works_provision']}"
                f"+{cl}{rows_def['charges_annual']}+{R('annualPropertyTax')}*{cl}{mult_cost_row}+{cl}{rows_def['loan_annual']})/12"
            ),
        )
        ws.cell(row=rows_def["roi"], column=col, value=f"=IFERROR({cl}{rows_def['net_cashflow_annual']}/{R('cashDown')},0)")

        for key in ("gross_rent", "vacancy_loss", "mgmt_fees", "works_provision", "charges_annual", "loan_annual",
                    "acquisition_cost", "net_revenue", "net_cashflow_annual", "net_cashflow_monthly"):
            ws.cell(row=rows_def[key], column=col).number_format = MONEY_FMT
            ws.cell(row=rows_def[key], column=col).fill = FILL_CALC
        for key in ("gross_yield", "net_yield", "roi"):
            ws.cell(row=rows_def[key], column=col).number_format = PCT_FMT
            ws.cell(row=rows_def[key], column=col).fill = FILL_CALC
        ws.cell(row=rows_def["breakeven_monthly"], column=col).number_format = MONEY_FMT
        ws.cell(row=rows_def["breakeven_monthly"], column=col).fill = FILL_CALC

    row += 1

    # --- VAN / TRI / délai de récupération (scénario central, horizon 10 ans) -----
    section_cell(ws, f"A{row}", "VAN / TRI / Délai de récupération (scénario central, 10 ans)")
    row += 1
    discount_row = row
    ws.cell(row=discount_row, column=1, value="Taux d'actualisation annuel")
    input_cell(ws, discount_row, 2, 0.10, PCT_FMT)
    row += 1
    cf_header_row = row
    ws.cell(row=cf_header_row, column=1, value="Flux de trésorerie (Année 0 à 10)")
    cf_year0_col = 2
    for y in range(0, 11):
        c = ws.cell(row=cf_header_row, column=cf_year0_col + y, value=y)
        c.font = FONT_HEADER
        c.fill = FILL_HEADER
    row += 1
    cf_row = row
    ws.cell(row=cf_row, column=cf_year0_col, value=f"=-{R('cashDown')}")
    ws.cell(row=cf_row, column=cf_year0_col).number_format = MONEY_FMT
    central_col_letter = get_column_letter(4)
    for y in range(1, 11):
        c = ws.cell(row=cf_row, column=cf_year0_col + y, value=f"={central_col_letter}{rows_def['net_cashflow_annual']}")
        c.number_format = MONEY_FMT
    row += 2

    van_row = row
    ws.cell(row=van_row, column=1, value="VAN (NPV)").font = Font(bold=True)
    cf_range_future = f"{get_column_letter(cf_year0_col + 1)}{cf_row}:{get_column_letter(cf_year0_col + 10)}{cf_row}"
    calc_cell(ws, van_row, 2, f"=NPV(B{discount_row},{cf_range_future})+{get_column_letter(cf_year0_col)}{cf_row}", MONEY_FMT)
    tri_row = van_row + 1
    ws.cell(row=tri_row, column=1, value="TRI (IRR)").font = Font(bold=True)
    cf_range_all = f"{get_column_letter(cf_year0_col)}{cf_row}:{get_column_letter(cf_year0_col + 10)}{cf_row}"
    calc_cell(ws, tri_row, 2, f"=IFERROR(IRR({cf_range_all}),\"N/A\")", PCT_FMT)
    payback_row = tri_row + 1
    ws.cell(row=payback_row, column=1, value="Délai de récupération simple (années)").font = Font(bold=True)
    calc_cell(
        ws, payback_row, 2,
        f"=IFERROR({R('cashDown')}/{central_col_letter}{rows_def['net_cashflow_annual']},\"N/A\")",
    )
    note_cell(ws, f"A{payback_row + 1}", "Délai de récupération simple (non actualisé) ; la VAN/TRI ci-dessus utilisent l'actualisation.")

    rental_refs = {
        "monthly_loan_payment_cell": R("monthlyLoanPayment"),
        "cash_down_cell": R("cashDown"),
        "central_net_cashflow_monthly": f"{central_col_letter}{rows_def['net_cashflow_monthly']}",
    }

    row = payback_row + 3

    # =========================== MODÈLE B — TRANSPORT / VTC ===========================
    v = DEMO_VTC_PROJECT
    section_cell(ws, f"A{row}", f"B. TRANSPORT / VTC — {v['label']}")
    row += 1

    input_labels_vtc = [
        ("vehiclePrice", "Prix du véhicule (FCFA)", v["vehiclePrice"], MONEY_FMT),
        ("downtimeDaysPerMonth", "Jours d'immobilisation/mois", v["downtimeDaysPerMonth"], "0"),
        ("dailyRevenueGross", "Recette brute journalière (FCFA)", v["dailyRevenueGross"], MONEY_FMT),
        ("maintenanceCostMonthly", "Entretien mécanique/mois (FCFA)", v["maintenanceCostMonthly"], MONEY_FMT),
        ("driverSalaryMonthly", "Salaire chauffeur/mois (FCFA)", v["driverSalaryMonthly"], MONEY_FMT),
        ("insuranceMonthly", "Assurance/mois (FCFA)", v["insuranceMonthly"], MONEY_FMT),
        ("platformCommissionRate", "Commission plateforme (%)", v["platformCommissionRate"], PCT_FMT),
        ("contingencyProvisionRate", "Provision aléas (%)", v["contingencyProvisionRate"], PCT_FMT),
        ("cashDown", "Apport cash (FCFA)", v["cashDown"], MONEY_FMT),
        ("monthlyLoanPayment", "Mensualité crédit liée (FCFA)", v["monthlyLoanPayment"], MONEY_FMT),
    ]
    vtc_input_rows: dict[str, int] = {}
    for key, label, value, fmt in input_labels_vtc:
        ws.cell(row=row, column=1, value=label)
        input_cell(ws, row, 2, value, fmt)
        vtc_input_rows[key] = row
        row += 1

    vtc_variation_row = row
    ws.cell(row=vtc_variation_row, column=1, value="Variation de scénario (±%)")
    input_cell(ws, vtc_variation_row, 2, 0.15, PCT_FMT)
    row += 2

    vtc_scen_header_row = row
    scenario_header_row(ws, vtc_scen_header_row, "Indicateur")
    row += 1

    vtc_mult = _scenario_mult_formulas(f"$B${vtc_variation_row}")
    vtc_mult_row = row
    ws.cell(row=vtc_mult_row, column=1, value="Multiplicateur revenu")
    for _, col in SCENARIO_COLUMNS:
        ws.cell(row=vtc_mult_row, column=col, value=vtc_mult["rev"][col])
    vtc_mult_cost_row = vtc_mult_row + 1
    ws.cell(row=vtc_mult_cost_row, column=1, value="Multiplicateur coût")
    ws.cell(row=vtc_mult_cost_row, column=1).font = FONT_NOTE
    for _, col in SCENARIO_COLUMNS:
        ws.cell(row=vtc_mult_cost_row, column=col, value=vtc_mult["cost"][col])
    row = vtc_mult_cost_row + 1

    def V(key: str) -> str:
        return f"$B${vtc_input_rows[key]}"

    vtc_rows_def = {}
    for metric_key, metric_label in [
        ("active_days", "Jours actifs / mois"),
        ("gross_monthly_revenue", "Recette brute mensuelle"),
        ("platform_commission", "Commission plateforme"),
        ("contingency", "Provision aléas"),
        ("monthly_charges", "Charges mensuelles totales (dont crédit)"),
        ("net_cashflow_monthly", "Cash-flow net mensuel"),
        ("net_cashflow_annual", "Cash-flow net annuel"),
        ("gross_yield", "Rentabilité brute (%)"),
        ("net_yield", "Rentabilité nette (%)"),
        ("roi", "ROI annuel sur apport (%)"),
    ]:
        ws.cell(row=row, column=1, value=metric_label)
        vtc_rows_def[metric_key] = row
        row += 1

    for _, col in SCENARIO_COLUMNS:
        cl = get_column_letter(col)
        ws.cell(row=vtc_rows_def["active_days"], column=col, value=f"=MAX(0,30-{V('downtimeDaysPerMonth')})")
        ws.cell(
            row=vtc_rows_def["gross_monthly_revenue"], column=col,
            value=f"={V('dailyRevenueGross')}*{cl}{vtc_rows_def['active_days']}*{cl}{vtc_mult_row}",
        )
        ws.cell(row=vtc_rows_def["platform_commission"], column=col, value=f"={cl}{vtc_rows_def['gross_monthly_revenue']}*{V('platformCommissionRate')}")
        ws.cell(row=vtc_rows_def["contingency"], column=col, value=f"={cl}{vtc_rows_def['gross_monthly_revenue']}*{V('contingencyProvisionRate')}")
        ws.cell(
            row=vtc_rows_def["monthly_charges"], column=col,
            value=(
                f"=({cl}{vtc_rows_def['platform_commission']}+{cl}{vtc_rows_def['contingency']}"
                f"+{V('maintenanceCostMonthly')}+{V('driverSalaryMonthly')}+{V('insuranceMonthly')}"
                f"+{V('monthlyLoanPayment')})*{cl}{vtc_mult_cost_row}"
            ),
        )
        ws.cell(
            row=vtc_rows_def["net_cashflow_monthly"], column=col,
            value=f"={cl}{vtc_rows_def['gross_monthly_revenue']}-{cl}{vtc_rows_def['monthly_charges']}",
        )
        ws.cell(row=vtc_rows_def["net_cashflow_annual"], column=col, value=f"={cl}{vtc_rows_def['net_cashflow_monthly']}*12")
        ws.cell(row=vtc_rows_def["gross_yield"], column=col, value=f"=IFERROR({cl}{vtc_rows_def['gross_monthly_revenue']}*12/{V('vehiclePrice')},0)")
        ws.cell(row=vtc_rows_def["net_yield"], column=col, value=f"=IFERROR({cl}{vtc_rows_def['net_cashflow_annual']}/{V('vehiclePrice')},0)")
        ws.cell(row=vtc_rows_def["roi"], column=col, value=f"=IFERROR({cl}{vtc_rows_def['net_cashflow_annual']}/{V('cashDown')},0)")

        for key in ("gross_monthly_revenue", "platform_commission", "contingency", "monthly_charges",
                    "net_cashflow_monthly", "net_cashflow_annual"):
            ws.cell(row=vtc_rows_def[key], column=col).number_format = MONEY_FMT
            ws.cell(row=vtc_rows_def[key], column=col).fill = FILL_CALC
        for key in ("gross_yield", "net_yield", "roi"):
            ws.cell(row=vtc_rows_def[key], column=col).number_format = PCT_FMT
            ws.cell(row=vtc_rows_def[key], column=col).fill = FILL_CALC

    row += 2

    # --- Arbitrage comptant vs crédit (commun aux deux modèles) -----------------
    section_cell(ws, f"A{row}", "ARBITRAGE : FINANCEMENT COMPTANT vs CRÉDIT")
    note_cell(
        ws, f"A{row+1}",
        "« Est-il financièrement intelligent d'emprunter pour ce projet ? » — jamais validé sur la seule "
        "base du plafond bancaire de 33% : comparaison du coût total du crédit au coût d'opportunité du cash.",
    )
    row += 3
    arb_labels = [
        ("project_cost", "Coût du projet (FCFA)", 22_000_000, MONEY_FMT),
        ("available_cash", "Cash disponible (FCFA)", 22_000_000, MONEY_FMT),
        ("loan_rate", "Taux crédit annuel (%)", 0.08, PCT_FMT),
        ("loan_duration_years", "Durée du crédit (années)", 15, "0"),
        ("alt_return", "Rendement alternatif du cash (%/an)", 0.08, PCT_FMT),
    ]
    arb_rows: dict[str, int] = {}
    for key, label, value, fmt in arb_labels:
        ws.cell(row=row, column=1, value=label)
        input_cell(ws, row, 2, value, fmt)
        arb_rows[key] = row
        row += 1

    def A(key: str) -> str:
        return f"B{arb_rows[key]}"

    monthly_pmt_row = row
    ws.cell(row=monthly_pmt_row, column=1, value="Mensualité du crédit (PMT)")
    calc_cell(ws, monthly_pmt_row, 2, f"=-PMT({A('loan_rate')}/12,{A('loan_duration_years')}*12,{A('project_cost')})", MONEY_FMT)
    row += 1
    total_loan_cost_row = row
    ws.cell(row=total_loan_cost_row, column=1, value="Coût total du crédit").font = Font(bold=True)
    calc_cell(ws, total_loan_cost_row, 2, f"=B{monthly_pmt_row}*{A('loan_duration_years')}*12", MONEY_FMT)
    row += 1
    opportunity_row = row
    ws.cell(row=opportunity_row, column=1, value="Opportunité du cash conservé").font = Font(bold=True)
    calc_cell(ws, opportunity_row, 2, f"={A('available_cash')}*((1+{A('alt_return')})^{A('loan_duration_years')}-1)", MONEY_FMT)
    row += 1
    net_advantage_row = row
    ws.cell(row=net_advantage_row, column=1, value="Avantage net au crédit").font = Font(bold=True, size=12)
    calc_cell(
        ws, net_advantage_row, 2,
        f"=B{opportunity_row}-(B{total_loan_cost_row}-{A('project_cost')})",
        MONEY_FMT,
    )
    row += 1
    recommandation_row = row
    ws.cell(row=recommandation_row, column=1, value="Recommandation").font = Font(bold=True, size=12)
    calc_cell(
        ws, recommandation_row, 2,
        f'=IF(ABS(B{net_advantage_row})<{A("project_cost")}*0.01,"Indifférent",'
        f'IF(B{net_advantage_row}>0,"Emprunter","Financer cash"))',
    )
    risk_conditional_format(ws, f"B{net_advantage_row}")

    ws.freeze_panes = "A4"

    return {
        "sheet": SHEET_INVEST,
        "rental": rental_refs,
    }


# ============================================================================
# Onglet 7 — PROJECTIONS & DÉCISIONS
# ============================================================================

SHEET_PROJ = "Projections Decisions"


def build_projections_sheet(wb: Workbook, bilan_refs: dict, budget_refs: dict, credit_refs: dict) -> dict:
    ws = add_sheet(wb, SHEET_PROJ)
    set_widths(ws, {"A": 30, "B": 16, "C": 16, "D": 16, "E": 16, "F": 16, "G": 16, "H": 16, "I": 16})

    title_cell(ws, "A1", "PROJECTIONS LONG TERME & JOURNAL DES DÉCISIONS")
    note_cell(
        ws, "A2",
        "Intègre inflation, progression salariale, extinction progressive des crédits (tableaux "
        "d'amortissement de l'onglet Crédit), intérêts composés sur les actifs productifs et "
        "événements exceptionnels ponctuels.",
    )

    section_cell(ws, "A4", "Hypothèses configurables")
    hyp_labels = [
        ("inflation", "Inflation annuelle (%)", 0.02),
        ("salary_growth", "Progression salariale (%)", 0.03),
        ("asset_return", "Rendement actifs productifs (%)", 0.05),
        ("exceptional_event_amount", "Événement exceptionnel ponctuel (FCFA, +apport / -dépense)", 0),
        ("exceptional_event_year", "— survient à l'année n°", 5),
    ]
    hyp_rows: dict[str, int] = {}
    row = 5
    for key, label, value in hyp_labels:
        ws.cell(row=row, column=1, value=label)
        fmt = PCT_FMT if "%" in label else (MONEY_FMT if "FCFA" in label else "0")
        input_cell(ws, row, 2, value, fmt)
        hyp_rows[key] = row
        row += 1
    add_comment(
        ws, f"B{hyp_rows['inflation']}",
        "Hypothèse clé : indexe chaque année les charges fixes (hors remboursements de crédits, "
        "déjà projetés via l'amortissement réel de l'onglet Crédit).",
    )
    add_comment(
        ws, f"B{hyp_rows['salary_growth']}",
        "Hypothèse clé : indexe chaque année les revenus réguliers (base = Budget!Total revenus réguliers).",
    )
    add_comment(
        ws, f"B{hyp_rows['asset_return']}",
        "Hypothèse clé : taux de rendement composé appliqué chaque année aux seuls actifs productifs du Bilan.",
    )

    def H(key: str) -> str:
        return f"$B${hyp_rows[key]}"

    row += 1
    section_cell(ws, f"A{row}", "Projection annuelle détaillée (années 1 à 20)")
    row += 1
    table_header_row = row
    header_row(ws, table_header_row, 1, [
        "Année", "Revenus réguliers indexés (FCFA)", "Charges fixes indexées (FCFA)",
        "Remboursements crédits (FCFA)", "Cash-flow annuel (FCFA)", "Actifs liquides (FCFA)",
        "Actifs productifs (FCFA)", "Dette restante (FCFA)", "Patrimoine net (FCFA)",
    ])
    row += 1
    note_cell(
        ws, f"A{row}",
        "Simplifications assumées (à vérifier si vous personnalisez les données) : les « charges fixes "
        "indexées » reprennent le total des dépenses réalisées du Budget hors remboursements de crédits "
        "(déjà projetés via l'amortissement) ; les « actifs immobilisés/créances » supposent que tous les "
        "actifs liquides du Bilan sont mobilisables sous 48h, comme c'est le cas dans le profil démo.",
    )
    row += 1
    first_year_row = row

    loans = list(credit_refs["loan_amortization"].items())

    for y in range(1, 21):
        r = first_year_row + y - 1
        ws.cell(row=r, column=1, value=y)
        ws.cell(row=r, column=2, value=f"={budget_refs['total_revenus_reguliers']}*12*(1+{H('salary_growth')})^{y}").number_format = MONEY_FMT
        ws.cell(row=r, column=3, value=f"=({budget_refs['total_depenses_actual']}-'{SHEET_BUDGET}'!C{budget_refs['first_cat_row']+11})*12*(1+{H('inflation')})^{y}").number_format = MONEY_FMT
        # Remboursements crédits de l'année y = somme des mensualités (toutes assurances incluses) sur les mois (y-1)*12+1..y*12
        loan_terms = []
        for label, refs in loans:
            fa, la = refs["first_amort_row"], refs["last_amort_row"]
            loan_terms.append(
                f"SUMIFS('{SHEET_CREDIT}'!$F${fa}:$F${la},'{SHEET_CREDIT}'!$A${fa}:$A${la},\">=\"&(({y}-1)*12+1),"
                f"'{SHEET_CREDIT}'!$A${fa}:$A${la},\"<=\"&({y}*12))"
            )
        ws.cell(row=r, column=4, value="=" + "+".join(loan_terms)).number_format = MONEY_FMT
        ws.cell(row=r, column=5, value=f"=B{r}-C{r}-D{r}").number_format = MONEY_FMT
        # Événement exceptionnel ponctuel (+apport / -dépense), ajouté aux actifs liquides l'année choisie.
        exceptional_term = f"+IF({H('exceptional_event_year')}={y},{H('exceptional_event_amount')},0)"
        if y == 1:
            ws.cell(row=r, column=6, value=f"={bilan_refs['liquidite_immediate']}+MAX(E{r},0){exceptional_term}")
            ws.cell(row=r, column=7, value=f"={bilan_refs['total_productif']}*(1+{H('asset_return')})")
        else:
            ws.cell(row=r, column=6, value=f"=F{r-1}+MAX(E{r},0){exceptional_term}")
            ws.cell(row=r, column=7, value=f"=G{r-1}*(1+{H('asset_return')})")
        ws.cell(row=r, column=6).number_format = MONEY_FMT
        ws.cell(row=r, column=7).number_format = MONEY_FMT

        debt_terms = []
        for label, refs in loans:
            fa, la = refs["first_amort_row"], refs["last_amort_row"]
            debt_terms.append(f"IFERROR(INDEX('{SHEET_CREDIT}'!$G${fa}:$G${la},{y}*12),0)")
        ws.cell(row=r, column=8, value="=" + "+".join(debt_terms)).number_format = MONEY_FMT

        fixed_assets_term = f"({bilan_refs['total_actifs_bruts']}-{bilan_refs['liquidite_immediate']}-{bilan_refs['total_productif']})"
        ws.cell(row=r, column=9, value=f"=F{r}+G{r}+{fixed_assets_term}-H{r}").number_format = MONEY_FMT

        for col in range(1, 10):
            ws.cell(row=r, column=col).fill = FILL_CALC
            ws.cell(row=r, column=col).border = BORDER_ALL
    last_year_row = first_year_row + 19
    ws.row_dimensions.group(first_year_row, last_year_row, outline_level=1, hidden=False)

    row = last_year_row + 2
    section_cell(ws, f"A{row}", "Synthèse aux horizons clés (1, 3, 5, 10, 20 ans)")
    row += 1
    summary_header_row = row
    header_row(ws, summary_header_row, 1, ["Horizon", "Patrimoine net (FCFA)", "Dette restante (FCFA)", "Cash-flow annuel (FCFA)"])
    row += 1
    summary_first_row = row
    for horizon in PROJECTION_HORIZONS:
        r = row
        ws.cell(row=r, column=1, value=f"À {horizon} an(s)")
        year_row = first_year_row + horizon - 1
        calc_cell(ws, r, 2, f"=I{year_row}", MONEY_FMT)
        calc_cell(ws, r, 3, f"=H{year_row}", MONEY_FMT)
        calc_cell(ws, r, 4, f"=E{year_row}", MONEY_FMT)
        row += 1

    row += 2
    # --- Journal des décisions ------------------------------------------------
    section_cell(ws, f"A{row}", "JOURNAL DES DÉCISIONS — PRÉVISION vs EXÉCUTION")
    row += 1
    header_row(ws, row, 1, [
        "Décision", "Date décidée", "Métrique cible", "Objectif chiffré (FCFA)",
        "Montant réellement engagé (FCFA)", "Date d'observation", "Écart (FCFA)", "Note",
    ])
    row += 1
    d = DEMO_DECISION
    decision_row = row
    input_cell(ws, row, 1, d["title"])
    input_cell(ws, row, 2, d["decided_at"], DATE_FMT)
    input_cell(ws, row, 3, d["target_metric"])
    input_cell(ws, row, 4, d["target_value"], MONEY_FMT)
    last_review = d["reviews"][-1]
    input_cell(ws, row, 5, last_review[1], MONEY_FMT)
    input_cell(ws, row, 6, last_review[0], DATE_FMT)
    calc_cell(ws, row, 7, f"=E{row}-D{row}", MONEY_FMT)
    input_cell(ws, row, 8, last_review[2])
    row += 2
    section_cell(ws, f"A{row}", "Historique des observations")
    row += 1
    header_row(ws, row, 1, ["Date", "Valeur observée (FCFA)", "Note"])
    row += 1
    for review_date, observed, note in d["reviews"]:
        input_cell(ws, row, 1, review_date, DATE_FMT)
        input_cell(ws, row, 2, observed, MONEY_FMT)
        input_cell(ws, row, 3, note)
        row += 1

    ws.freeze_panes = f"A{table_header_row + 1}"

    return {
        "sheet": SHEET_PROJ,
        "first_year_row": first_year_row,
        "last_year_row": last_year_row,
        "summary_first_row": summary_first_row,
        "decision_row": decision_row,
    }


# ============================================================================
# Onglet 1 — TABLEAU DE BORD (construit en dernier : référence tous les autres onglets)
# ============================================================================

SHEET_DASHBOARD = "Tableau de Bord"


def build_dashboard_sheet(wb: Workbook, bilan_refs: dict, budget_refs: dict, credit_refs: dict) -> dict:
    ws = add_sheet(wb, SHEET_DASHBOARD)
    set_widths(ws, {"A": 38, "B": 20, "C": 60})

    title_cell(ws, "A1", "INTELLIGENCE FINANCIÈRE — TABLEAU DE BORD")
    note_cell(ws, "A2", f"Classeur généré le {TODAY.strftime('%d/%m/%Y')} — profil fictif « Cadre Abidjan ».")

    monthly_credit_cost_formula = "+".join(credit_refs["monthly_cost_refs"])

    section_cell(ws, "A4", "MON ARGENT")
    rows = [
        ("Revenus nets du mois", f"={budget_refs['total_revenus']}", MONEY_FMT),
        ("Dépenses mensuelles réalisées", f"={budget_refs['total_depenses_actual']}", MONEY_FMT),
        ("Reste à vivre", f"={budget_refs['reste_a_vivre']}", MONEY_FMT),
        ("Épargne mensuelle réalisée", f"={budget_refs['epargne_realisee']}", MONEY_FMT),
    ]
    r = 5
    cell_of: dict[str, int] = {}
    for label, formula, fmt in rows:
        ws.cell(row=r, column=1, value=label)
        calc_cell(ws, r, 2, formula, fmt)
        cell_of[label] = r
        r += 1

    debt_ratio_row = r
    ws.cell(row=debt_ratio_row, column=1, value="Taux d'endettement bancaire")
    calc_cell(
        ws, debt_ratio_row, 2,
        f"=IFERROR(({monthly_credit_cost_formula})/{budget_refs['total_revenus_reguliers']},0)",
        PCT_FMT,
    )
    r += 1
    poids_row = r
    ws.cell(row=poids_row, column=1, value="Poids réel des engagements")
    calc_cell(
        ws, poids_row, 2,
        f"=IFERROR(({monthly_credit_cost_formula}+{budget_refs['soutien_familial_realise']})/{budget_refs['total_revenus']},0)",
        PCT_FMT,
    )
    r += 2
    risk_conditional_format(ws, f"B{debt_ratio_row}", low_is_good=True)

    section_cell(ws, f"A{r}", "MA SITUATION")
    r += 1
    patrimoine_row = r
    ws.cell(row=patrimoine_row, column=1, value="Patrimoine net")
    calc_cell(ws, patrimoine_row, 2, f"={bilan_refs['patrimoine_net']}", MONEY_FMT)
    r += 1
    patrimoine_real_row = r
    ws.cell(row=patrimoine_real_row, column=1, value="Patrimoine net réalisable")
    calc_cell(ws, patrimoine_real_row, 2, f"={bilan_refs['patrimoine_net_realisable']}", MONEY_FMT)
    r += 1
    liquidite_row = r
    ws.cell(row=liquidite_row, column=1, value="Liquidité immédiate (< 48h)")
    calc_cell(ws, liquidite_row, 2, f"={bilan_refs['liquidite_immediate']}", MONEY_FMT)
    r += 2

    # --- Score de santé financière — même pondération que lib/financialEngine.ts ---
    section_cell(ws, f"A{r}", "SCORE DE SANTÉ FINANCIÈRE (/100)")
    note_cell(
        ws, f"A{r+1}",
        "Indicateur pédagogique, non une notation bancaire officielle. Le plafond bancaire de 33% "
        "est un seuil de solvabilité parmi d'autres critères — jamais une validation automatique d'emprunt.",
    )
    r += 2

    solva_row = r
    ws.cell(row=solva_row, column=1, value="Solvabilité (/30)")
    calc_cell(
        ws, solva_row, 2,
        f"=IF(B{debt_ratio_row}>0.33,MAX(0,30-MIN(30,ROUND((B{debt_ratio_row}-0.33)*100,0))),"
        f"IF(B{debt_ratio_row}>0.25,25,30))",
        "0",
    )
    ws.cell(row=solva_row, column=3, value="Perd des points au-delà de 33% d'endettement bancaire (-5 pts dès 25%).").font = FONT_NOTE
    r += 1

    outflow_row = r
    ws.cell(row=outflow_row, column=1, value="(calcul) Charges mensuelles fixes totales")
    ws.cell(row=outflow_row, column=1).font = FONT_NOTE
    calc_cell(
        ws, outflow_row, 2,
        f"=({monthly_credit_cost_formula})+{budget_refs['soutien_familial_realise']}+{budget_refs['scolarite_realise']}",
        MONEY_FMT,
    )
    r += 1
    months_coverage_row = r
    ws.cell(row=months_coverage_row, column=1, value="(calcul) Mois de couverture de liquidité")
    ws.cell(row=months_coverage_row, column=1).font = FONT_NOTE
    calc_cell(
        ws, months_coverage_row, 2,
        f"=IFERROR(B{liquidite_row}/B{outflow_row},IF(B{liquidite_row}=0,0,999))",
        "0.0",
    )
    r += 1
    liquidite_score_row = r
    ws.cell(row=liquidite_score_row, column=1, value="Liquidité d'urgence (/25)")
    calc_cell(
        ws, liquidite_score_row, 2,
        f"=IF(B{months_coverage_row}<6,25-ROUND(25*(1-MAX(0,B{months_coverage_row})/6),0),25)",
        "0",
    )
    ws.cell(row=liquidite_score_row, column=3, value="Objectif prudentiel : 6 mois de charges fixes couverts par la liquidité < 48h.").font = FONT_NOTE
    r += 1

    savings_rate_row = r
    ws.cell(row=savings_rate_row, column=1, value="(calcul) Taux d'épargne effectif")
    ws.cell(row=savings_rate_row, column=1).font = FONT_NOTE
    calc_cell(ws, savings_rate_row, 2, f"=IFERROR({budget_refs['epargne_realisee']}/{budget_refs['total_revenus']},0)", PCT_FMT)
    r += 1
    epargne_score_row = r
    ws.cell(row=epargne_score_row, column=1, value="Capacité d'épargne (/25)")
    calc_cell(
        ws, epargne_score_row, 2,
        f"=IF({budget_refs['total_revenus']}=0,0,IF(B{savings_rate_row}<0.2,"
        f"25-ROUND(25*(1-MAX(0,B{savings_rate_row})/0.2),0),25))",
        "0",
    )
    ws.cell(row=epargne_score_row, column=3, value="Objectif : 20% des revenus nets épargnés chaque mois.").font = FONT_NOTE
    r += 1

    productif_share_row = r
    ws.cell(row=productif_share_row, column=1, value="(calcul) Part des actifs productifs")
    ws.cell(row=productif_share_row, column=1).font = FONT_NOTE
    calc_cell(
        ws, productif_share_row, 2,
        f"=IFERROR({bilan_refs['total_productif']}/{bilan_refs['total_actifs_bruts']},0)",
        PCT_FMT,
    )
    r += 1
    stale_count_row = r
    ws.cell(row=stale_count_row, column=1, value="(calcul) Actifs avec valorisation > 12 mois")
    ws.cell(row=stale_count_row, column=1).font = FONT_NOTE
    calc_cell(ws, stale_count_row, 2, bilan_refs["stale_count_formula"], "0")
    r += 1
    resilience_score_row = r
    ws.cell(row=resilience_score_row, column=1, value="Résilience & diversification (/20)")
    calc_cell(
        ws, resilience_score_row, 2,
        f"=IF({bilan_refs['total_actifs_bruts']}=0,0,MAX(0,20-"
        f"IF(AND(B{productif_share_row}<0.1,{bilan_refs['total_productif']}=0),8,0)-"
        f"MIN(12,B{stale_count_row}*4)))",
        "0",
    )
    ws.cell(
        row=resilience_score_row, column=3,
        value="Ne pénalise jamais la détention saine d'un seul actif productif ; pénalise seulement l'absence totale d'actif productif et les valorisations obsolètes.",
    ).font = FONT_NOTE
    r += 2

    total_score_row = r
    ws.cell(row=total_score_row, column=1, value="SCORE TOTAL").font = Font(bold=True, size=13)
    calc_cell(
        ws, total_score_row, 2,
        f"=B{solva_row}+B{liquidite_score_row}+B{epargne_score_row}+B{resilience_score_row}",
        "0",
    )
    ws.cell(row=total_score_row, column=2).font = Font(bold=True, size=13)
    ws.conditional_formatting.add(
        f"B{total_score_row}",
        ColorScaleRule(
            start_type="min", start_color="F8D7D5",
            mid_type="percentile", mid_value=50, mid_color="FFF3C4",
            end_type="max", end_color="D9ECE1",
        ),
    )
    r += 1

    badge_row = r
    has_incomes_formula = f"COUNTA({budget_refs['income_range']})>0"
    has_assets_formula = f"COUNTA('{SHEET_BILAN}'!A6:A{bilan_refs['last_asset_row']})>0"
    has_budget_formula = f"COUNTA({budget_refs['budget_cat_range']})>0"
    ws.cell(row=badge_row, column=1, value="Fiabilité des données")
    calc_cell(
        ws, badge_row, 2,
        f'=IF(({has_incomes_formula})+({has_assets_formula})+({has_budget_formula})=3,"Complète",'
        f'IF(({has_incomes_formula})+({has_assets_formula})+({has_budget_formula})>=1,"Partielle","Insuffisante"))',
    )
    r += 2

    section_cell(ws, f"A{r}", "MES DÉCISIONS — 3 ACTIONS PRIORITAIRES DU MOIS")
    r += 1
    action1_row = r
    ws.cell(row=action1_row, column=1, value="1.")
    calc_cell(
        ws, action1_row, 2,
        f'=IF(B{debt_ratio_row}>0.33,"Taux d\'endettement au-dessus de 33% : éviter tout nouvel emprunt.","Endettement maîtrisé.")',
    )
    ws.merge_cells(f"B{action1_row}:C{action1_row}")
    r += 1
    action2_row = r
    ws.cell(row=action2_row, column=1, value="2.")
    calc_cell(
        ws, action2_row, 2,
        f'=IF(B{cell_of["Reste à vivre"]}<0,"Dépassement budgétaire ce mois : revoir les postes en écart (onglet Budget).","Budget du mois respecté.")',
    )
    ws.merge_cells(f"B{action2_row}:C{action2_row}")
    r += 1
    action3_row = r
    ws.cell(row=action3_row, column=1, value="3.")
    calc_cell(
        ws, action3_row, 2,
        f'=IF(B{months_coverage_row}<6,"Renforcer le fonds d\'urgence (< 6 mois de charges couvertes).","Fonds d\'urgence suffisant (≥ 6 mois).")',
    )
    ws.merge_cells(f"B{action3_row}:C{action3_row}")
    r += 2

    # --- Configuration fiscale (référence, paramétrable) -------------------------
    section_cell(ws, f"A{r}", "CONFIGURATION FISCALE (référence, paramétrable par pays/type de revenu)")
    r += 1
    header_row(ws, r, 1, ["Pays", "Type de revenu", "Type de placement", "Taux", "Source / validité"])
    r += 1
    for country, revenue_type, invest_type, rate, source, valid_from in FISCAL_CONFIG:
        input_cell(ws, r, 1, country)
        input_cell(ws, r, 2, revenue_type)
        input_cell(ws, r, 3, invest_type)
        input_cell(ws, r, 4, rate, PCT_FMT)
        ws.cell(row=r, column=5, value=f"{source} (valide depuis {valid_from})").font = FONT_NOTE
        r += 1

    ws.freeze_panes = "A5"
    return {"sheet": SHEET_DASHBOARD}


# ============================================================================
# Orchestration
# ============================================================================


def build_workbook() -> Workbook:
    wb = new_workbook()

    # Ordre de construction : Crédit avant Bilan (passifs référencent le crédit),
    # Budget/Poches/Investissement ensuite, Projections en dernier (référence tout),
    # puis Tableau de bord (référence tout), enfin réordonné en premier onglet.
    credit_refs = build_credit_sheet(wb)
    bilan_refs = build_bilan_sheet(wb, credit_refs)
    budget_refs = build_budget_sheet(wb)
    build_poches_sheet(wb)
    build_investissement_sheet(wb)
    build_projections_sheet(wb, bilan_refs, budget_refs, credit_refs)
    build_dashboard_sheet(wb, bilan_refs, budget_refs, credit_refs)

    # Réordonne les onglets dans l'ordre de lecture attendu, Tableau de bord en premier.
    order = [
        SHEET_DASHBOARD, SHEET_BILAN, SHEET_BUDGET, SHEET_POCHES,
        SHEET_CREDIT, SHEET_INVEST, SHEET_PROJ,
    ]
    wb._sheets.sort(key=lambda s: order.index(s.title))
    wb.active = 0

    return wb


def main() -> None:
    wb = build_workbook()
    output_path = "Intelligence_Financiere_UEMOA.xlsx"
    wb.save(output_path)
    print(f"Classeur généré : {output_path}")
    print(
        "Ouvrez-le dans Microsoft Excel ou LibreOffice Calc pour déclencher le recalcul complet "
        "des formules (PMT, NPV, IRR, SUMIFS, INDEX...) — openpyxl ne les évalue jamais lui-même."
    )


if __name__ == "__main__":
    main()

