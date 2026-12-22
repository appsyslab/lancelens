# Test documents

## Made-up set

`made_up/` holds 60 invented PDFs: 20 insurance certificates, 20 invoices and 20 contracts. These are the only documents cleared to send to Landbase.

- `answers.json` lists the correct values. `raw` is the text as printed, `value` is the normalised value, and `null` means the document does not contain that field.
- `use` is `teach` (5 of each type) or `test` (15 of each type). Layout 4 never appears in `teach`, so it shows how extraction copes with an unfamiliar layout.
- `ambiguous_date` marks dates such as 10/12/2026 that should be flagged, not guessed.
- Some documents are deliberately awkward: a second policy with its own dates, setup charges printed before the annual fee, three currencies, and "does not renew automatically".

To rebuild them: `python3 tests/fixtures/made_up/generate.py`

All of them are clean, digital English PDFs. They do not cover scans, handwriting or messy real layouts, so good results here do not predict accuracy on real documents.

## Real sources

Checked on 2026-12-21. Keep downloads outside the repository. Do not send them to Landbase without a separate decision.

| Type | Source | What it offers | Terms |
| --- | --- | --- | --- |
| Invoice-style | [VRDU ad-buy forms](https://github.com/google-research-datasets/vrdu) | About 640 real PDFs from FCC public files, with human-marked answers and ready-made splits for unseen layouts | Public filings, but the repository states no licence. Confirm before any use beyond internal testing |
| Form | [VRDU registration forms](https://github.com/google-research-datasets/vrdu) | About 1,900 real PDFs from US Department of Justice filings, with human-marked answers | Same as above |
| Contract | [CUAD](https://zenodo.org/records/4595826) | 510 real commercial contracts with expert labels across 41 clause types | CC BY 4.0. Credit The Atticus Project |
| Insurance certificate | City and state samples: [Bloomington](https://bloomington.in.gov/sites/default/files/2026-08/SAMPLE%20of%20a%20Certificate%20of%20Insurance.pdf), [Pittsburgh](https://www.pittsburghpa.gov/files/assets/city/v/2/parks/documents/sample_coi.pdf), [California Film Commission](https://film.ca.gov/wp-content/uploads/2025/05/COI-Sample.pdf) | The real ACORD form with sample or partly redacted values. No answer key | The form is copyright ACORD. View only, do not redistribute |

Considered and not recommended:

- [FUNSD](https://guillaumejaume.github.io/FUNSD/work/): its terms allow non-commercial research only.
- [FATURA](https://zenodo.org/records/8261508): CC BY 4.0, but the invoices are generated JPG images, which LanceLens does not accept.
- [DocILE](https://github.com/rossumai/docile): needs an access request, and its dataset terms were not confirmed.
