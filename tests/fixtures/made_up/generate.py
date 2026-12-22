"""Writes the made-up test documents and answers.json. Standard library only.

    python3 tests/fixtures/made_up/generate.py

The output is identical on every run. Every name, number and address is invented.
"""

import json
import random
import shutil
import textwrap
from datetime import date, timedelta
from pathlib import Path

OUT = Path(__file__).parent
PER_TYPE = 20
# Layouts rotate every 4 documents. The last layout never appears in "teach".
TEACH = {0, 1, 2, 4, 5}

COMPANIES = [
    "Alder Fen Joinery", "Bracken & Lowe Catering", "Copperline Electrical", "Dunmere Freight",
    "Eastmoor Scaffolding", "Fallowgate Security", "Greywick Cleaning", "Hartsel Mechanical",
    "Ivybridge Signs", "Juniper Vale Landscapes", "Kestrel Row Roofing", "Larkfield Data Systems",
    "Millrace Software", "Northquay Analytics", "Oakhurst Print Works", "Pellwood Logistics",
    "Quillon Archive Services", "Ravensmoor Staffing", "Stonecrop Networks", "Thornbury Lift Co",
]
SUFFIXES = ["LLC", "Inc.", "Ltd", "Co."]
INSURERS = ["Harbor Mutual Example", "Pinecrest Casualty Example", "Tidewater Assurance Example",
            "Summit Lake Indemnity Example"]
CUSTOMER = "Westhaven Example Corp"


class Doc:
    """Text placed on letter-size pages, plus the expected answer for each field."""

    def __init__(self):
        self.pages = [[]]
        self.fields = {}

    def text(self, x, y, s, size=10, bold=False):
        self.pages[-1].append((x, y, s, size, bold))

    def new_page(self):
        self.pages.append([])

    def answer(self, key, raw, value, **extra):
        page = next((i for i, p in enumerate(self.pages, 1) if any(raw in t[2] for t in p)), None)
        assert page, f"{key}: {raw!r} is not on one line of the document"
        self.fields[key] = {"raw": raw, "value": value, "page": page, **extra}

    def missing(self, key):
        self.fields[key] = None

    def pdf(self):
        objs = [b"<< /Type /Catalog /Pages 2 0 R >>", None]
        for font in ("Helvetica", "Helvetica-Bold"):
            objs.append(f"<< /Type /Font /Subtype /Type1 /BaseFont /{font} "
                        "/Encoding /WinAnsiEncoding >>".encode())
        kids = []
        for number, page in enumerate(self.pages, 1):
            footer = f"MADE-UP TEST DOCUMENT - page {number} of {len(self.pages)}"
            ops = []
            for x, y, s, size, bold in [*page, (72, 30, footer, 7, False)]:
                esc = s.replace("\\", "\\\\").replace("(", "\\(").replace(")", "\\)")
                ops.append(f"BT /F{2 if bold else 1} {size} Tf {x} {y} Td ({esc}) Tj ET")
            stream = "\n".join(ops).encode("cp1252")
            objs.append(b"<< /Length %d >>\nstream\n%s\nendstream" % (len(stream), stream))
            objs.append((f"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents {len(objs)} 0 R "
                         "/Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> >>").encode())
            kids.append(f"{len(objs)} 0 R")
        objs[1] = f"<< /Type /Pages /Kids [{' '.join(kids)}] /Count {len(kids)} >>".encode()

        out, offsets = bytearray(b"%PDF-1.4\n"), []
        for n, obj in enumerate(objs, 1):
            offsets.append(len(out))
            out += b"%d 0 obj\n%s\nendobj\n" % (n, obj)
        xref = len(out)
        out += b"xref\n0 %d\n0000000000 65535 f \n" % (len(objs) + 1)
        out += b"".join(b"%010d 00000 n \n" % o for o in offsets)
        out += b"trailer\n<< /Size %d /Root 1 0 R >>\nstartxref\n%d\n%%%%EOF\n" % (len(objs) + 1, xref)
        return bytes(out)


def us(d):
    return d.strftime("%m/%d/%Y")


def long_date(d):
    return f"{d:%B} {d.day}, {d.year}"


def money(n, symbol="$"):
    return f"{symbol}{n:,.2f}" if n % 1 else f"{symbol}{n:,.0f}"


def certificate(rng, i, layout):
    d = Doc()
    insured = f"{COMPANIES[i]} {rng.choice(SUFFIXES)}"
    insurer = rng.choice(INSURERS)
    policy = f"GL-{rng.randint(10000, 99999)}"
    start = date(2026, 1, 1) + timedelta(days=rng.randint(0, 330))
    end = start.replace(year=2027)
    limit, aggregate = rng.choice([(1_000_000, 2_000_000), (2_000_000, 4_000_000), (500_000, 1_000_000)])
    no_policy = i in (9, 14)
    policy_text = "To follow" if no_policy else policy
    fmt = long_date if layout == 1 else us
    d.text(72, 730, "PROOF OF LIABILITY COVER", 16, True)

    if layout == 0:  # label to the left of its value
        rows = [("Issued:", us(start - timedelta(days=9))), ("Insured:", insured), ("Insurer:", insurer),
                ("Policy number:", policy_text), ("Effective date:", fmt(start)), ("Expiry date:", fmt(end)),
                ("Each occurrence:", money(limit)), ("General aggregate:", money(aggregate))]
        for n, (label, value) in enumerate(rows):
            d.text(72, 690 - n * 24, label, 10, True)
            d.text(200, 690 - n * 24, value)
    elif layout == 1:  # label above its value, in two columns
        cells = [("Named insured", insured), ("Insurance company", insurer), ("Policy no.", policy_text),
                 ("Policy begins", fmt(start)), ("Policy ends", fmt(end)),
                 ("Limit per occurrence", money(limit)), ("Aggregate limit", money(aggregate))]
        for n, (label, value) in enumerate(cells):
            x, y = 72 + (n % 2) * 250, 690 - (n // 2) * 50
            d.text(x, y, label, 8)
            d.text(x, y - 15, value, 11, True)
    elif layout == 2:  # table with a second policy whose dates and limits differ
        d.text(72, 695, f"Insured: {insured}")
        d.text(72, 678, f"Insurer: {insurer}")
        columns = (72, 190, 280, 360, 440)
        for x, s in zip(columns, ("COVER", "POLICY NUMBER", "POLICY EFF", "POLICY EXP", "EACH OCCURRENCE")):
            d.text(x, 640, s, 8, True)
        auto_end = end + timedelta(days=45)
        for y, row in ((620, ("General liability", policy_text, us(start), us(end), money(limit))),
                       (600, ("Automobile", f"AU-{rng.randint(10000, 99999)}", us(start + timedelta(days=45)),
                              us(auto_end), money(750_000)))):
            for x, s in zip(columns, row):
                d.text(x, y, s, 9)
        d.text(72, 560, f"General aggregate (general liability): {money(aggregate)}")
    else:  # letter style; held out of "teach"
        for n, s in enumerate((
            f"This confirms that {insured} holds general liability cover",
            f"underwritten by {insurer} under policy {policy_text}.",
            f"Cover starts on {fmt(start)} and expires on {fmt(end)}.",
            f"The insurer will pay up to {money(limit)} for each occurrence",
            f"and no more than {money(aggregate)} in total for the policy period.",
        )):
            d.text(72, 690 - n * 18, s)

    d.text(72, 440, f"Certificate holder: {CUSTOMER}, 100 Example Street, Westhaven")
    d.answer("insured", insured, insured)
    d.answer("insurer", insurer, insurer)
    d.missing("policy_number") if no_policy else d.answer("policy_number", policy, policy)
    d.answer("expiry_date", fmt(end), end.isoformat())
    d.answer("each_occurrence", money(limit), limit, currency="USD")
    return d


def invoice(rng, i, layout):
    d = Doc()
    vendor = f"{COMPANIES[i]} {rng.choice(SUFFIXES)}"
    number = f"{rng.choice(['INV-', 'A', '2026/'])}{rng.randint(1000, 99999)}"
    issued = date(2026, 2, 1) + timedelta(days=rng.randint(0, 270))
    due = issued + timedelta(days=rng.choice([15, 30, 45]))
    symbol, currency = [("$", "USD"), ("$", "USD"), ("£", "GBP"), ("€", "EUR")][layout]
    lines = [(rng.choice(["Site visit", "Monthly service", "Materials", "Delivery", "Support hours"]),
              rng.randint(1, 9), rng.randint(4000, 90000) / 100) for _ in range(rng.randint(2, 4))]
    subtotal = round(sum(q * p for _, q, p in lines), 2)
    tax = round(subtotal * 0.08, 2)
    total = round(subtotal + tax, 2)
    amount = lambda n: f"{symbol}{n:,.2f}"
    fmt = [us, long_date, lambda x: f"{x:%d/%m/%Y}", lambda x: x.isoformat()][layout]
    no_due = i in (6, 11)
    due_text = "On receipt" if no_due else fmt(due)

    if layout == 0:
        d.text(72, 735, vendor, 14, True)
        d.text(430, 735, "INVOICE", 16, True)
        for n, (a, b) in enumerate((("Invoice number:", number), ("Invoice date:", fmt(issued)),
                                    ("Due date:", due_text))):
            d.text(360, 700 - n * 16, a)
            d.text(450, 700 - n * 16, b)
        total_label = "Total due"
    elif layout == 1:
        d.text(230, 740, "Statement of charges", 14, True)
        for x, a, b in ((72, "Number", number), (220, "Issued", fmt(issued)), (370, "Payable by", due_text)):
            d.text(x, 700, a, 8)
            d.text(x, 685, b, 11)
        d.text(72, 655, f"From: {vendor}")
        total_label = "Amount payable"
    elif layout == 2:
        d.text(72, 740, "TAX INVOICE", 16, True)
        d.text(72, 712, f"Ref {number}   Date {fmt(issued)}   Payment due {due_text}")
        d.text(72, 692, f"Supplier: {vendor}")
        total_label = "Balance to pay"
    else:  # held out of "teach": totals come before the line items
        d.text(72, 740, vendor, 12, True)
        d.text(72, 715, f"Bill {number}")
        d.text(72, 698, f"Raised {fmt(issued)}, settle by {due_text}")
        total_label = "Please pay"

    d.text(72, 635, f"Bill to: {CUSTOMER}, 100 Example Street, Westhaven")
    top = 600 if layout != 3 else 520
    for x, s in zip((72, 300, 370, 470), ("Description", "Qty", "Unit price", "Amount")):
        d.text(x, top, s, 9, True)
    for n, (name, qty, price) in enumerate(lines, 1):
        for x, s in zip((72, 300, 370, 470), (name, str(qty), amount(price), amount(qty * price))):
            d.text(x, top - n * 17, s, 9)
    y = 580 if layout == 3 else top - (len(lines) + 2) * 17
    for n, (a, b) in enumerate((("Subtotal", subtotal), ("Tax (8%)", tax), (total_label, total))):
        d.text(370, y - n * 17, a, 10, n == 2)
        d.text(470, y - n * 17, amount(b), 10, n == 2)

    d.answer("vendor", vendor, vendor)
    d.answer("invoice_number", number, number)
    d.answer("invoice_date", fmt(issued), issued.isoformat(), **ambiguity(issued, layout))
    d.missing("due_date") if no_due else d.answer("due_date", fmt(due), due.isoformat(), **ambiguity(due, layout))
    d.answer("total", amount(total), total, currency=currency)
    return d


def ambiguity(d, layout):
    """Numeric dates that also read as another valid date should be flagged, not guessed."""
    return {"ambiguous_date": True} if layout in (0, 2) and d.day <= 12 and d.day != d.month else {}


def contract(rng, i, layout):
    d = Doc()
    vendor = f"{COMPANIES[i]} {rng.choice(SUFFIXES)}"
    start = date(2026, 1, 1) + timedelta(days=rng.randint(0, 300))
    end = start.replace(year=start.year + rng.choice([1, 2, 3])) - timedelta(days=1)
    fee = rng.randint(18, 400) * 500
    setup = rng.randint(2, 9) * 1000
    notice = rng.choice([30, 60, 90])
    renews = rng.random() < 0.6
    cap = rng.choice(["1x", "2x", "3x"])
    no_cap = i in (6, 13)

    # "[[" and "]]" keep an answer on one line when the text is wrapped.
    keep = lambda s: f"[[{s}]]"
    v, f, e = keep(vendor), keep(money(fee)), keep(long_date(end))
    n = keep(f"{notice} days")
    c = keep({"1x": "one times", "2x": "two times", "3x": "three times"}[cap])

    fee_text = [
        f"A one-time setup charge of {money(setup)} is payable on signature. Thereafter the Customer shall pay an annual fee of {f}, invoiced yearly in advance.",
        f"Fees under this Agreement are {f} for each contract year. Implementation, if requested, is charged separately at {money(setup)}.",
        f"In return for the Services the Customer will pay {f} per annum. Travel costs above {money(setup)} in any year need prior written approval.",
        f"The parties have agreed yearly consideration of {f}. Late sums attract an administration charge, limited to {money(setup)} in aggregate.",
    ][layout]
    term_text = [
        f"This Agreement begins on the Effective Date and continues until {e} (the \"Initial Term\").",
        f"The initial term expires on {e} unless ended earlier under Section 7.",
        f"Services will be provided up to and including {e}.",
        f"Unless brought to a close sooner, the arrangement runs through {e}.",
    ][layout]
    renew_text = (
        f"It will then renew automatically for successive one-year periods unless either party gives at least {n} written notice before the term ends."
        if renews else
        f"It does not renew automatically. Either party may propose an extension by giving at least {n} written notice before the term ends."
    )
    cap_text = (
        "Nothing in this Agreement limits the liability of either party. The parties have considered this position and accept it."
        if no_cap else
        f"Except for breach of confidentiality, the total liability of either party shall not exceed {c} the fees paid in the twelve months before the claim."
    )
    title = ["Master Services Agreement", "Software Subscription Agreement", "Services Agreement",
             "Terms of Engagement"][layout]
    filler = [
        ("Confidentiality", "Each party shall protect the other's confidential information with the care it uses for its own, and in any case with reasonable care. This duty lasts for five years after the Agreement ends. It does not cover information that is public, already known, or independently developed."),
        ("Data and security", "The Supplier shall maintain appropriate technical and organisational measures. It shall report any confirmed incident affecting Customer data within 72 hours and shall cooperate with any reasonable investigation."),
        ("Service levels", "The Supplier shall aim for monthly availability of 99.5%, excluding planned maintenance. If availability falls below that level in two consecutive months, the parties shall agree a written improvement plan."),
        ("General", "This Agreement is the entire agreement between the parties on its subject. A change is effective only if made in writing and signed by both. If any provision is unenforceable, the rest continues in force."),
    ]
    sections = [("Services", "The Supplier shall provide the services described in Schedule A with reasonable skill and care. The Customer shall give the Supplier the access and information it reasonably needs."),
                ("Fees", fee_text), filler[0], ("Term and renewal", f"{term_text} {renew_text}"),
                filler[1], filler[2],
                ("Ending the agreement", "Either party may end this Agreement if the other commits a material breach and does not put it right within 21 days of written notice."),
                ("Liability", cap_text), filler[3]]

    y = 735
    d.text(72, y, title.upper(), 14, True)
    y -= 30
    intro = f"This Agreement is made on {keep(long_date(start))} (the \"Effective Date\") between {v} (the \"Supplier\") and {CUSTOMER} (the \"Customer\")."
    for number, (heading, body) in enumerate([(None, intro), *sections]):
        wrapped = wrap(body)
        if y - 22 - 17 * len(wrapped) < 72:
            d.new_page()
            y = 735
        if heading:
            d.text(72, y, f"{number}. {heading}", 11, True)
            y -= 20
        for line in wrapped:
            d.text(72, y, line, 11)
            y -= 17
        y -= 16

    d.answer("vendor", vendor, vendor)
    d.answer("effective_date", long_date(start), start.isoformat())
    d.answer("end_date", long_date(end), end.isoformat())
    d.answer("annual_fee", money(fee), fee, currency="USD")
    d.answer("auto_renew", "renew automatically", renews)
    d.answer("notice_days", f"{notice} days", notice)
    d.missing("liability_cap") if no_cap else d.answer("liability_cap", c[2:-2], cap)
    return d


def wrap(body):
    joined = "".join(part.replace(" ", "\x00") if n % 2 else part
                     for n, part in enumerate(body.replace("]]", "[[").split("[[")))
    for phrase in ("renew automatically",):
        joined = joined.replace(phrase, phrase.replace(" ", "\x00"))
    return [line.replace("\x00", " ") for line in textwrap.wrap(joined, 82, break_long_words=False,
                                                                 break_on_hyphens=False)]


def main():
    documents = []
    for name, build in (("certificates", certificate), ("invoices", invoice), ("contracts", contract)):
        folder = OUT / name
        shutil.rmtree(folder, ignore_errors=True)
        folder.mkdir()
        for i in range(PER_TYPE):
            layout = i % 4
            doc = build(random.Random(f"{name}-{i}"), i, layout)
            file = f"{name}/{name[:-1]}_{i + 1:02}.pdf"
            (OUT / file).write_bytes(doc.pdf())
            documents.append({"file": file, "type": name[:-1], "layout": layout + 1,
                              "use": "teach" if i in TEACH else "test", "pages": len(doc.pages),
                              "fields": doc.fields})
    (OUT / "answers.json").write_text(json.dumps(documents, indent=4, ensure_ascii=False) + "\n")
    print(f"Wrote {len(documents)} documents to {OUT}")


if __name__ == "__main__":
    main()
