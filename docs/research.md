# Source coverage

The Council has 92 checked passages from 73 URLs. Its further reading index contains 1050 pages. They overlap, with 1051 distinct URLs in total.

A page can be a chapter, abstract, official overview, company publication, interview transcript, commentary or an entire collection. Page counts do not measure years of coverage, complete books read or hours of instruction. Some mentors have much more material than others. The list does not establish 30 years or 1,000 works per mentor.

| Mentor | Checked passages | Cited URLs | Indexed pages |
| --- | ---: | ---: | ---: |
| Marcus Aurelius | 4 | 4 | 14 |
| Naval Ravikant | 4 | 4 | 39 |
| James Clear | 4 | 4 | 155 |
| Warren Buffett | 4 | 3 | 25 |
| Andrew Huberman | 4 | 4 | 97 |
| Alex Hormozi | 4 | 4 | 60 |
| David Goggins | 4 | 2 | 5 |
| Cal Newport | 4 | 4 | 171 |
| Robert Greene | 4 | 4 | 18 |
| Jocko Willink | 4 | 3 | 73 |
| Jordan B. Peterson | 4 | 3 | 5 |
| Carl Gustav Jung | 4 | 3 | 10 |
| Nassim Nicholas Taleb | 4 | 4 | 27 |
| Chris Williamson | 4 | 4 | 12 |
| Charlie Munger | 4 | 2 | 15 |
| Ray Dalio | 4 | 2 | 6 |
| Viktor Frankl | 4 | 1 | 4 |
| Seneca | 4 | 2 | 5 |
| Richard Feynman | 4 | 3 | 116 |
| Peter Attia | 4 | 4 | 110 |
| Elon Musk | 4 | 3 | 8 |
| Bill Gates | 4 | 4 | 66 |
| Jensen Huang | 4 | 3 | 9 |

## How evidence reaches the screen

The source file records an anchor, title, locator, publication type, editorial summary, question and practice for each passage. Each application is an interpretation. Interviews may include other speakers. Translations and edited compilations reflect editorial choices. In particular, the Frankl cards use institute commentary. The Tesla technical plan is a corporate example. The Munger reading in the 2014 Berkshire letter points to his separately signed section.

At startup the server fits a small text classifier for each mentor. Each class is a checked passage. The classifier uses weighted topic labels, concept names, summaries, exercises and secondary keywords from matching URLs. A pinned passage bypasses ranking after an ownership check. Off-topic questions can produce an indirect reading with a reflection prompt. Related links are selected separately. No model weights are changed.

The broader index was assembled by extracting public HTML and PDF text and ranking terms by frequency within each page and rarity across pages, with extra weight for titles. It retains titles, publication categories, links and keywords. It includes material about mentors and their organizations. Search and related links use these terms. The app never treats an indexed page as a verified quotation or sends page text to a language model.

## Review and extend

1. For a new reading, review the original context and speaker, record a short searchable phrase and a precise locator in server/sources.json. Give it a stable ID under its mentor. Label third-party explanations and coauthors explicitly. Keep the first note aligned with that mentor’s introductory lesson.
2. Run the anchor checker described in the README. It detects missing phrases and inaccessible URLs. It cannot decide who was speaking, validate an interpretation or guarantee future availability.
3. Keep additional search metadata in server/catalog.json. Only add material you can lawfully access. Avoid raw book text and private data. Run node scripts/report.mjs to regenerate this table.
4. Check routing against new questions, inspect fallback frequency and compare outputs after changes. Run the build, browser tests and optional model tests documented in the README. Tests cannot certify how a real person would respond.
