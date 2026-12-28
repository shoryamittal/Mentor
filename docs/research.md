# Source coverage and training

The Mentor Council has 120 checked passages from 89 URLs. Its further reading index contains 19,639 links. Across the two sets there are 19,640 distinct URLs.

The training collection includes 2,623 selections from 2,622 URLs, totaling 7,743,087 words before filtering and splitting. Training used 1,204,503 examples. The validation sets used 49,354 and the held-out sets used 142,834. Each example predicts one vocabulary word from six previous content words. Windows within a block overlap.

A selection can be a single article, letter, lecture, abstract, interview segment, newsletter section or book. A source can occur in multiple columns. Some works span multiple pages and a single document can contain separately signed sections. Coverage falls short of 1,000 verified works and 30 years of material per person. The data is particularly limited for Frankl, whose two translated excerpts share one PBS page.

| Mentor | Checked passages | Cited URLs | Indexed links | Record matches | Training selections | Words | Training examples | Held-out examples | Baseline loss | Model loss |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Marcus Aurelius | 5 | 4 | 1174 | 1174 | 12 | 44,718 | 5,275 | 536 | 5.7257 | 5.7043 |
| Naval Ravikant | 5 | 5 | 389 | 389 | 14 | 90,637 | 10,592 | 945 | 6.3044 | 6.1327 |
| James Clear | 5 | 5 | 870 | 870 | 667 | 411,489 | 66,977 | 7,890 | 6.8476 | 6.4351 |
| Warren Buffett | 5 | 4 | 1018 | 1018 | 27 | 307,343 | 56,895 | 6,992 | 6.7604 | 5.9749 |
| Andrew Huberman | 5 | 5 | 649 | 649 | 252 | 2,748,414 | 390,013 | 47,921 | 6.8745 | 6.2167 |
| Alex Hormozi | 5 | 5 | 1348 | 1348 | 65 | 370,544 | 47,915 | 5,724 | 6.7561 | 6.3937 |
| David Goggins | 5 | 3 | 309 | 309 | 3 | 37,662 | 3,202 | 290 | 5.3454 | 5.1658 |
| Cal Newport | 5 | 5 | 1389 | 1388 | 845 | 498,989 | 84,538 | 9,563 | 6.8811 | 6.6714 |
| Robert Greene | 5 | 5 | 217 | 217 | 56 | 137,661 | 20,106 | 2,277 | 6.8726 | 6.7116 |
| Jocko Willink | 5 | 3 | 1149 | 1149 | 4 | 68,839 | 6,953 | 771 | 5.9174 | 5.7258 |
| Jordan B. Peterson | 5 | 3 | 1003 | 1002 | 11 | 121,036 | 14,716 | 1,637 | 6.6637 | 6.4781 |
| Carl Gustav Jung | 5 | 3 | 1386 | 1386 | 2 | 307,770 | 52,069 | 6,194 | 6.9525 | 6.6197 |
| Nassim Nicholas Taleb | 5 | 5 | 341 | 341 | 30 | 17,231 | 1,545 | 118 | 5.1448 | 4.8654 |
| Chris Williamson | 5 | 4 | 1162 | 1162 | 18 | 233,583 | 28,106 | 3,244 | 6.7942 | 6.6445 |
| Charlie Munger | 5 | 2 | 251 | 249 | 6 | 56,937 | 8,202 | 913 | 6.2742 | 6.0572 |
| Ray Dalio | 5 | 3 | 252 | 251 | 15 | 90,905 | 13,116 | 1,436 | 6.2347 | 5.6054 |
| Viktor Frankl | 5 | 2 | 922 | 921 | 1 | 2,306 | 284 | 21 | 4.2328 | 4.1051 |
| Seneca | 5 | 2 | 1102 | 1102 | 126 | 412,937 | 60,060 | 7,265 | 6.9284 | 6.7706 |
| Richard Feynman | 5 | 3 | 599 | 599 | 116 | 791,173 | 167,138 | 20,357 | 6.5207 | 5.5766 |
| Peter Attia | 5 | 5 | 1080 | 1071 | 202 | 319,672 | 54,451 | 6,112 | 6.9689 | 6.2984 |
| Elon Musk | 5 | 4 | 1398 | 1391 | 49 | 281,170 | 39,942 | 4,451 | 6.8190 | 6.3403 |
| Bill Gates | 5 | 5 | 1012 | 1011 | 65 | 176,988 | 36,149 | 4,289 | 6.7936 | 6.4486 |
| Jensen Huang | 5 | 4 | 365 | 365 | 36 | 183,256 | 32,526 | 3,562 | 6.6606 | 6.1322 |
| John D. Rockefeller | 5 | 1 | 254 | 247 | 1 | 31,827 | 3,733 | 326 | 5.7737 | 5.6292 |

## How to interpret index counts

The catalog records a separate check for each URL. Of 19,639 links, 2,622 matched the SHA-256 of saved training text, 5,080 matched a publisher feed entry, 11,073 matched bibliographic metadata and 834 matched a page heading or title. The remaining 30 are labeled unconfirmed. Each URL gets a single status. A record match alone establishes neither authorship nor the truth of the material.

The update adds 36 PubMed records found through Europe PMC title searches. These are secondary sources. The snapshot comparison in `scripts/match_records.py` uses local research exports, including URL and title pairs, and normalized training files. The original research cache is excluded from Git. The separate checks in `scripts/verify_sources.py` and `scripts/check_memoir.py` fetch the cited passages directly.

12 mentors have at least 1,000 indexed links each. The goal of 1,000 independently verified works per mentor remains open. A link can lead to a translation, a different edition of the same book, a news story, a library record, a publisher page or a podcast with multiple speakers.

16,132 additional discovery records are marked with `discovery` in the catalog. They are excluded from the training manifest, answer evidence and automatic topic recommendations. The archive collects title and URL metadata, with filters for name, subject and duplicates. A shared name or a misleading catalog description can still produce false matches. Metadata was retrieved from the indexes below. Audio was not downloaded and full texts were not verified for this set.

| Discovery source | Links |
| --- | ---: |
| Publisher feed | 4,955 |
| Apple Podcasts | 3,517 |
| Open Library | 3,186 |
| The Guardian | 1,824 |
| Crossref | 1,789 |
| Semantic Scholar | 377 |
| Internet Archive | 188 |
| PubMed | 165 |
| Related article | 78 |
| CORE | 32 |
| Author or publisher page | 21 |

Publisher feeds include Naval, Huberman Lab, The Game, The Cal Newport Show, Jocko Podcast, Warrior Kid, The Jordan B. Peterson Podcast, Modern Wisdom and The Peter Attia Drive. Feed links point to the publisher’s episode page, Apple Podcasts or an audio URL supplied by the publisher. Some open a third-party audio player or use a measurement redirect.

The 38 Rockefeller study pairings use 38 separate extracts from the 1909 memoir. They are verified against chapter text with `python scripts/check_memoir.py`. They are not counted as 38 additional works or used as evidence of authorship of the collection attributed to Rockefeller.

## What the models learn

Each mentor has an independent continuous bag-of-words network trained from scratch with Adam. A 32-dimensional embedding layer averages the last six recognized content words. A linear layer predicts the next word relative to its training frequency. The 150 to 1,536 word vocabularies are learned on the training split. Parameters ship as signed 8-bit arrays with a scale per array.

Text is filtered and split into blocks of up to 96 content words. The trainer drops blocks with duplicate opening sequences. A deterministic shuffle reserves approximately 10% of blocks for testing and another 10% for validation. Training selects the epoch and weight scale on up to 3,072 validation examples per person. Documents can contribute different blocks to different splits. These scores cannot establish generalization to entirely new works.

Loss is mean cross-entropy in nats on held-out windows. Lower is better within a row. Both scores use the same training frequency prior. Model loss uses the decoded 8-bit embedding and prediction matrices. 24 of 24 models improved on this baseline. This test measures word prediction. It cannot verify accuracy, personality, intent or what a person would say today.

## How evidence reaches an answer

1. A classifier scores the selected mentor’s checked readings from topic labels, concepts, summaries, exercises and keywords. The trained network helps rank close matches. A pinned reading must belong to the selected mentor.
2. The app attaches the chosen title, locator, short search phrase and link. It limits the network’s vocabulary suggestions to words already present in that reading’s editorial notes. Local generation can boost single-token words from this list. OpenAI receives the list as context. Neither generator has its base weights modified.
3. Checks reject common impersonation, mismatched topics, unsupported figures and some contradictions. A weak match or failed check can produce an exercise instead of generated prose. These rules can miss errors. Compare the interpretation to the original, especially when making high-stakes decisions.

## Provenance and limits

The [training manifest](../training/manifest.json) records the mentor, URL, extraction method, source type, selected word count and SHA-256 digest. Training uses selected bylines, translations, coauthored lectures and research, speeches, letters, course transcripts and attributed interview turns. The 2014 Berkshire letter contains separate Buffett and Munger sections. Newsletter selections use Clear’s own ideas. Extraction rules cannot guarantee perfect speaker identification. Quoted material, editorial additions, transcription errors or boilerplate may remain.

The broader [index](../server/catalog.json) stores titles, categories, URLs and search terms. Some entries are institutional commentary or third-party profiles, including Forbes. Those profiles are for exploration only. The [checked readings](../server/sources.json) separately identify primary and secondary sources. For example, several Frankl cards use institute commentary and Tesla’s technical plan is a corporate example. Finding a phrase on a page verifies its presence, not the associated interpretation.

## Review and extend

Review speaker attribution and context before adding a source. Use material you have permission to process. Record a stable reading ID, locator and searchable phrase. Preserve the first reading as the introductory lesson. For a training selection, review the extracted text and pin its digest before retraining the affected model. Keep full texts and private user data outside Git. See the [README](../README.md) for verification and training commands. Regenerate this report with `node scripts/report.mjs`.
