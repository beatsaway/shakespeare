# Shakespeare Reading Room

A self-contained Key Stage 3 English reading resource for eight Shakespeare plays:

- *A Midsummer Night’s Dream*
- *Henry IV, Part 1*
- *King Richard II*
- *Macbeth*
- *Much Ado About Nothing*
- *The Merchant of Venice*
- *The Taming of the Shrew*
- *The Tempest*

Each play page contains a plain-English retelling across all five acts, two multiple-choice questions and one written-response question per act, immediate feedback with evidence from the text, model answers, and four writer’s craft extension tabs.

## UK KS3 review

All 40 acts and 184 questions (120 comprehension and 64 extension questions) were reviewed for the 2027 revision:

- The Henry IV, Richard II, Merchant of Venice and Taming of the Shrew pages were fully rewritten and expanded. The Tempest was expanded, and the original three plays were revised for accuracy, accessibility and consistency.
- Every act passage is at least 150 words and every act has two substantial paragraphs.
- Every act multiple-choice answer is supported by one or more exact evidence quotations from that act. The validation script checks all 94 quotations against the passages.
- Explanations teach why the correct answer is right and why the distractors are wrong.
- Written-response questions include model answers that refer back to the text.
- Vocabulary support is now a plain-English glossary rather than Hong Kong Traditional Chinese tooltips. There are 79 glossary terms across the site.
- User-facing copy uses British English spelling and an `en-GB` language tag.
- Sensitive material in *The Taming of the Shrew* is framed critically: Petruchio’s treatment of Katherina is explicitly described as coercion and control, and pupils are invited to question it.
- All eight plays are linked from the index; *The Merchant of Venice* and *The Taming of the Shrew* were previously missing.

## Viewing the site

No build step or external CDN is required. Open `index.html` directly, or serve the folder locally:

```powershell
python -m http.server 8000
```

Then visit `http://localhost:8000/`.

## Validation

```powershell
node scripts/validate-content.mjs
```

The script checks:

- the index links to all eight play pages and shows the correct count;
- each play has five acts, two paragraphs per act and the expected question types;
- every act multiple-choice question has four unique options, a valid answer, an explanation and at least one evidence quotation that appears verbatim in its act passage;
- each play has four complete extension tabs;
- glossary markup and definitions are complete and contain no Chinese characters or legacy Hong Kong tooltip text;
- shared assets and page shells are present, with no external CDN dependencies.

## Files

- `index.html` — play browser with title search
- `*.html` — the eight play pages
- `assets/play.css` — shared responsive styling
- `assets/play.js` — shared tabs, questions, feedback, model answers and glossary tooltips
- `favicon.svg` — site icon
- `scripts/validate-content.mjs` — content and integrity checks
