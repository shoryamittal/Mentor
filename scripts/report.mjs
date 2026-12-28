import mentors from "../server/canon.json" with { type: "json" };
import notes from "../server/sources.json" with { type: "json" };
import catalog from "../server/catalog.json" with { type: "json" };
import models from "../training/weights.json" with { type: "json" };
import records from "../training/manifest.json" with { type: "json" };
import { writeFileSync } from "node:fs";

const distinct = (pages) => new Set(pages.map((p) => p.url)).size;
const format = (n) => n.toLocaleString("en-US");
const sum = (field) => format(models.reduce((n, m) => n + m[field], 0));
const lines = [
  "# Source coverage and training",
  "",
  "The Mentor Council has " +
    notes.length +
    " checked passages from " +
    distinct(notes) +
    " URLs. Its further reading index contains " +
    format(catalog.length) +
    " links. Across the two sets there are " +
    format(distinct([...notes, ...catalog])) +
    " distinct URLs.",
  "",
  "The training collection includes " +
    format(records.length) +
    " selections from " +
    format(distinct(records)) +
    " URLs, totaling " +
    sum("words") +
    " words before filtering and splitting. Training used " +
    sum("examples") +
    " examples. The validation sets used " +
    sum("validation") +
    " and the held-out sets used " +
    sum("heldOut") +
    ". Each example predicts one vocabulary word from six previous content words. Windows within a block overlap.",
  "",
  "A selection can be a single article, letter, lecture, abstract, interview segment, newsletter section or book. A source can occur in multiple columns. Some works span multiple pages and a single document can contain separately signed sections. Coverage falls short of 1,000 verified works and 30 years of material per person. The data is particularly limited for Frankl, whose two translated excerpts share one PBS page.",
  "",
  "| Mentor | Checked passages | Cited URLs | Indexed links | Training selections | Words | Training examples | Held-out examples | Baseline loss | Model loss |",
  "| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |",
  ...mentors.map((m) => {
    const owned = (s) => s.slug === m.slug;
    const model = models.find(owned);
    return (
      "| " +
      [
        m.name,
        notes.filter(owned).length,
        distinct(notes.filter(owned)),
        catalog.filter(owned).length,
        model.documents,
        format(model.words),
        format(model.examples),
        format(model.heldOut),
        model.baseline.toFixed(4),
        model.loss.toFixed(4),
      ].join(" | ") +
      " |"
    );
  }),
  "",
  "## How to interpret index counts",
  "",
  format(
    mentors.filter(
      (m) => catalog.filter((p) => p.slug === m.slug).length >= 1000,
    ).length,
  ) +
    " mentors have at least 1,000 indexed links each. The goal of 1,000 independently verified works per mentor remains open. A link can lead to a translation, a different edition of the same book, a news story, a library record, a publisher page or a podcast with multiple speakers.",
  "",
  format(catalog.filter((p) => p.discovery).length) +
    " additional discovery records are marked with `discovery` in the catalog. They are excluded from the training manifest, answer evidence and automatic topic recommendations. The archive collects title and URL metadata, with filters for name, subject and duplicates. A shared name or a misleading catalog description can still produce false matches. Metadata was retrieved from the indexes below. Audio was not downloaded and full texts were not verified for this set.",
  "",
  "| Discovery source | Links |",
  "| --- | ---: |",
  ...Object.entries(
    catalog
      .filter((p) => p.discovery)
      .reduce((n, p) => {
        const key = p.kind.split(" · ")[0];
        n[key] = (n[key] || 0) + 1;
        return n;
      }, {}),
  )
    .sort((a, b) => b[1] - a[1])
    .map(([name, n]) => "| " + name + " | " + format(n) + " |"),
  "",
  "Publisher feeds include Naval, Huberman Lab, The Game, The Cal Newport Show, Jocko Podcast, Warrior Kid, The Jordan B. Peterson Podcast, Modern Wisdom and The Peter Attia Drive. Feed links point to the publisher’s episode page, Apple Podcasts or an audio URL supplied by the publisher. Some open a third-party audio player or use a measurement redirect.",
  "",
  "The 38 Rockefeller study pairings use 38 separate extracts from the 1909 memoir. They are verified against chapter text with `python scripts/check_memoir.py`. They are not counted as 38 additional works or used as evidence of authorship of the collection attributed to Rockefeller.",
  "",
  "## What the models learn",
  "",
  "Each mentor has an independent continuous bag-of-words network trained from scratch with Adam. A 32-dimensional embedding layer averages the last six recognized content words. A linear layer predicts the next word relative to its training frequency. The 150 to 1,536 word vocabularies are learned on the training split. Parameters ship as signed 8-bit arrays with a scale per array.",
  "",
  "Text is filtered and split into blocks of up to 96 content words. The trainer drops blocks with duplicate opening sequences. A deterministic shuffle reserves approximately 10% of blocks for testing and another 10% for validation. Training selects the epoch and weight scale on up to 3,072 validation examples per person. Documents can contribute different blocks to different splits. These scores cannot establish generalization to entirely new works.",
  "",
  "Loss is mean cross-entropy in nats on held-out windows. Lower is better within a row. Both scores use the same training frequency prior. Model loss uses the decoded 8-bit embedding and prediction matrices. " +
    models.filter((m) => m.loss < m.baseline).length +
    " of " +
    models.length +
    " models improved on this baseline. This test measures word prediction. It cannot verify accuracy, personality, intent or what a person would say today.",
  "",
  "## How evidence reaches an answer",
  "",
  "1. A classifier scores the selected mentor’s checked readings from topic labels, concepts, summaries, exercises and keywords. The trained network helps rank close matches. A pinned reading must belong to the selected mentor.",
  "2. The app attaches the chosen title, locator, short search phrase and link. It limits the network’s vocabulary suggestions to words already present in that reading’s editorial notes. Local generation can boost single-token words from this list. OpenAI receives the list as context. Neither generator has its base weights modified.",
  "3. Checks reject common impersonation, mismatched topics, unsupported figures and some contradictions. A weak match or failed check can produce an exercise instead of generated prose. These rules can miss errors. Compare the interpretation to the original, especially when making high-stakes decisions.",
  "",
  "## Provenance and limits",
  "",
  "The [training manifest](../training/manifest.json) records the mentor, URL, extraction method, source type, selected word count and SHA-256 digest. Training uses selected bylines, translations, coauthored lectures and research, speeches, letters, course transcripts and attributed interview turns. The 2014 Berkshire letter contains separate Buffett and Munger sections. Newsletter selections use Clear’s own ideas. Extraction rules cannot guarantee perfect speaker identification. Quoted material, editorial additions, transcription errors or boilerplate may remain.",
  "",
  "The broader [index](../server/catalog.json) stores titles, categories, URLs and search terms. Some entries are institutional commentary or third-party profiles, including Forbes. Those profiles are for exploration only. The [checked readings](../server/sources.json) separately identify primary and secondary sources. For example, several Frankl cards use institute commentary and Tesla’s technical plan is a corporate example. Finding a phrase on a page verifies its presence, not the associated interpretation.",
  "",
  "## Review and extend",
  "",
  "Review speaker attribution and context before adding a source. Use material you have permission to process. Record a stable reading ID, locator and searchable phrase. Preserve the first reading as the introductory lesson. For a training selection, review the extracted text and pin its digest before retraining the affected model. Keep full texts and private user data outside Git. See the [README](../README.md) for verification and training commands. Regenerate this report with `node scripts/report.mjs`.",
  "",
];
writeFileSync(
  new URL("../docs/research.md", import.meta.url),
  lines.join("\n"),
);
