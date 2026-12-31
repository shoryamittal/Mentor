# Cognitive brains and decision dossiers

Each mentor has seven layers under `training/brains/<slug>/`. The editorial
inputs live in `training/brain-seeds.json` and `server/sources.json`.
Run `node scripts/compile-brains.mjs` after editing them. The generated
runtime bundle is `src/data/brains.generated.ts`.

The framework rubrics and disagreements are editorial interpretations.
The case entries link to source passages and distinguish interpretations from
documented historical events. The risk scores are illustrative rules based on
the user's supplied options. They are not predictions or professional advice.

In Council Chat, select Roundtable and enable Decision Brief & Chair Intake.
Supply the decision, options, observations, constraints, success deadline and
current lean. Choose a seating mode and export the resulting dossier as
Markdown or use the print dialog to save it as a PDF.

## Source verification and training

Install `scripts/requirements.txt` in a Python environment. Use
`python scripts/train.py --fetch` to retrieve missing pinned snapshots and
train the existing word models. Changed source digests stop the run.
Run `python scripts/evaluate.py` to reproduce the held out measurements.
These word models do not fine tune the generative language models.

Run `python scripts/check_quotes.py --require-all` to audit the reading
excerpts against available pinned snapshots. Some reading URLs do not have a
matching training snapshot. Resolve those provenance gaps before treating
the quote bank as fully verified. After reviewing the audit, use
`python scripts/check_quotes.py --write` and recompile the brains.
Snapshots belong in the ignored `training/cache/` directory.

To fetch just the snapshots referenced by the reading audit, run
`python scripts/cache_quote_sources.py`. It accepts only matching pinned
digests and reports unavailable pages. The checked-in audit currently contains
69 matching excerpts out of 120. The remaining 51 must not be treated as
verified quotes. A matching snapshot establishes text provenance, not authorship.
