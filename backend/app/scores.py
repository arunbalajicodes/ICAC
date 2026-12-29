"""Memorial score sheet: the criteria, and the Word file laid out like the organisers' model (score_template.docx)."""
import copy
from io import BytesIO
from pathlib import Path
import docx

CRITERIA = [("Knowledge of Laws and Facts", 20), ("Proper and Articulate Analysis", 20), ("Extent of Use of Research", 20),
            ("Clarity and Organisation", 20), ("Citation of Sources", 10), ("Grammar and Style", 10)]
SIDES = (1, 2)   # memorial slot: 1 = Claimant (the sheet's "Appellants" table), 2 = Respondent

def number(x): return str(int(x)) if x == int(x) else str(x)

def fill(cell, text):
    runs = [r for p in cell.paragraphs for r in p.runs]
    if not runs: cell.text = text; return
    runs[0].text = text
    for r in runs[1:]: r.text = ""

def score_sheet(codes, scores):
    """codes in display order; scores = {"<slot>|<team code>": [six marks]}. Teams not yet marked show "-"."""
    doc = docx.Document(Path(__file__).with_name("score_template.docx"))
    for slot, table in zip(SIDES, doc.tables):
        blank = table.rows[1]._tr
        for code in codes:
            table._tbl.append(copy.deepcopy(blank))
            marks = scores.get(f"{slot}|{code}")
            values = [number(m) for m in marks] + [number(sum(marks))] if marks else ["-"] * (len(CRITERIA) + 1)
            for cell, text in zip(table.rows[-1].cells, [code, *values]): fill(cell, text)
        table._tbl.remove(blank)
    out = BytesIO(); doc.save(out)
    return out.getvalue()
