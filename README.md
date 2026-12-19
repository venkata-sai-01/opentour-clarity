# OpenTour Clarity 3.0

[Paper Studio guide and benchmark](docs/V3.md) · Upload PDF or DOCX → compare sources → Rewrite entire paper → approve edits → apply and recheck → download revised PDF or Word.

**[Try the free similarity checker](https://opentour-clarity.vercel.app/quick.html?sample=trees)** · [Encrypted report backups](https://opentour-clarity.vercel.app/vault.html) · [Supabase setup](docs/VAULT.md)

Compare English, Telugu or Hindi passages on your phone. Follow each highlight back to its source, exclude quotations or reference lists, and save the result as a PDF. The sample link always opens built-in text. Reports measure overlap with selected sources and need human review.

[Live cloud comparison](https://opentour-clarity.vercel.app/cloud.html) · [Server and Google sign-in setup](docs/CLOUD.md)

[Try Quick review 2.0](https://opentour-clarity.vercel.app/quick.html) · [API, evaluation and deployment](docs/V2.md) · [Download the Chrome side panel](https://opentour-clarity.vercel.app/coach.zip)

**Which words in your paper match a source?** Try a short sample, follow each highlight back to its source and decide what needs a citation. Free and open source. No account or file upload needed for the demo.

**[Open the three-source demo](https://opentour-clarity.vercel.app/?demo=campus)** · [తెలుగు](https://opentour-clarity.vercel.app/?demo=te) · [हिन्दी](https://opentour-clarity.vercel.app/?demo=hi) · [Español](https://opentour-clarity.vercel.app/?demo=es) · [Português](https://opentour-clarity.vercel.app/?demo=pt)

[Explore 52 workflows and their limits](https://opentour-clarity.vercel.app/features.html) · [Download the comparison (CSV)](https://opentour-clarity.vercel.app/features.csv)

In the sample report, choose **Compare with source** to inspect matching words in context. Use **Match groups** to find passages that appear in multiple sources. Filters leave the score alone. Exclude a source or highlight to recalculate, then restore individual items to check their effect.

[![OpenTour Clarity sample report](clarity.jpg)](https://opentour-clarity.vercel.app/?demo=campus)

[Share the demo with your study group](docs/LAUNCH.md) · [Help test another language](https://github.com/venkata-sai-01/opentour-clarity/issues)

**[Browse 30 on-device options](https://opentour-clarity.vercel.app/#models)** · [Open the 44-model notebook](https://colab.research.google.com/github/venkata-sai-01/opentour-clarity/blob/main/Clarity.ipynb) · [CPU and GPU setup](docs/COMPUTE.md)

**[Whole-paper revision and writing classifiers](docs/PILOT.md)** · Select sentence edits, recheck your sources and download a clean copy. Includes a Windows launcher for larger models.

**[Source evidence and research models](docs/RESEARCH.md)** · Seven comparison methods, browser revision suggestions, local runners, classifier training and dataset conversion.

[![Tests](https://github.com/venkata-sai-01/opentour-clarity/actions/workflows/test.yml/badge.svg)](https://github.com/venkata-sai-01/opentour-clarity/actions/workflows/test.yml)
[![License MIT](https://img.shields.io/badge/License-MIT-6244d8)](LICENSE)
[![Good first issues](https://img.shields.io/github/issues/venkata-sai-01/opentour-clarity/good%20first%20issue?color=087b6a)](https://github.com/venkata-sai-01/opentour-clarity/issues?q=is%3Aopen+label%3A%22good+first+issue%22)

**[Hosted demo](https://opentour-clarity.vercel.app)** · [Classroom setup](docs/CLASSROOM.md) · [Coach extension](docs/COACH.md) · [Local tools](docs/LOCAL.md) · [Contribute](CONTRIBUTING.md) · [Roadmap](ROADMAP.md) · [తెలుగు](docs/README.te.md) · [हिन्दी](docs/README.hi.md)

**[Research search, OCR and private indexing](docs/CORPUS.md)** · Search public sources, inspect phrase fingerprints, save bibliographic titles and try the 1,000-word demo.

**[New workflow guide](docs/WORKFLOWS.md)** · [Review a manuscript](docs/WORKFLOWS.md#review-a-manuscript) · [Blind grading and reports](docs/WORKFLOWS.md#run-a-classroom) · [Current limits](docs/WORKFLOWS.md#limits-and-validation)

### Review a passage and save a revised paper

1. In **My paper**, enter your writing and references, or choose **3 sources · EN** and run the demo. XLSX imports read cell text and saved values, potentially including hidden worksheets. PPTX reads slide text in file order. Check extracted content before sharing.
2. Open **Similarity** to inspect sources and match groups. Citation and quotation labels are approximate. Identical wording can be properly cited.
3. Open **Revise** to compare a passage with its source, write a new version, add an accurate citation and recheck. The English clarity button uses a short set of editing rules. It cannot determine authorship or guarantee any detector score. A fresh check resets manual exclusions.
4. Under **Downloads**, export text, a new text-only Word document, a printable paper, a report or match evidence. Print to PDF using the browser. Keep exports private.
5. **Classroom** on the public site is an in-tab practice area. Download work before leaving. Its view tabs are not authenticated roles. For actual rosters, LMS launches and multi-user workflows follow the [classroom setup](docs/CLASSROOM.md).

**Try the free browser demo** in English, తెలుగు or हिन्दी. Choose a sample, run the comparison and select **Find passages** to explore related wording. No account or payment is needed.

[Search models and setup](docs/SEARCH.md) · [Download the source ZIP](https://github.com/venkata-sai-01/opentour-clarity/archive/refs/heads/main.zip) · [Help improve language support](https://github.com/venkata-sai-01/opentour-clarity/issues)

The hosted editor processes uploaded documents on your device. Optional browser models download on first use. Classroom records and the private source database stay on a separate Python service.

Compare a draft with texts you have permission to use. Start with **Try demo**, inspect the shared words and check whether the passage needs attribution. The editor also records manual snapshots and lets you replay revisions.

| Tool | What runs today | Scope |
| --- | --- | --- |
| Similarity | Highlighted phrases, vocabulary and adjacent word pairs | 184 selectable language codes, 13 native-language example tests |
| English comparison | Browser Translator when available, or optional local M2M100 | 68 configured local input languages. Confirm the suggested language or select manually |
| Source library | SQLite full-text lookup by language, title and words | Import authorized web extracts, books, journal passages and papers |
| Related passages | Browser word search plus optional MiniLM, MPNet, E5 or BGE-M3 embeddings and BGE reranking | Optional downloads in the hosted app or the private Python service |
| AI writing review | Live TMR RoBERTa inference on English drafts, with passage scores and coverage | Downloaded on demand and run in the browser. Authorship cannot be inferred reliably. Custom classifiers require the private service. |
| Draft coach | English grammar cues, four citation styles and configurable local coaching | Browser and Chrome side panel |
| Feedback | Paragraph comments, four-part rubric, recorded feedback and review exports | Microphone requires a secure context |
| Integrity review | PDF/DOCX flags, visible metadata, OCR import and style changes | Compare two samples privately, no cheating verdict |
| Classroom pilot | Receipts, extensions, anonymous multi-grader release, class matching, CSV and ZIP exports | Python service, separate from the static demo |

### Review overlapping matches

Choose **3 sources · EN** and **Try demo**. The Campus walk sample has 34 matched words out of 89 (38.2%). Eight words match two sources. Exclude Campus field notes to see the other source retain those eight words. Select any highlight and use **Exclude selected highlight** to ignore that exact part across all its sources. Use **Restore all** to start over. At least one source stays active.

The phrase threshold applies before highlighting. A phrase can split into shorter highlights when the set of matching sources changes. Review exclusions update the matched count while keeping the eligible word count fixed. Vocabulary and pair metrics still compare complete eligible texts. A fresh check clears review exclusions. JSON exports include the draft, active source flags, removed highlight offsets and the original score.

[Standalone sample report](https://opentour-clarity.vercel.app/sample_report.html) · [Offline Python tool](tools/similarity_lab.py)

Run `python tools/similarity_lab.py` for a local example. Install `pypdf` and `python-docx` for file imports. The standalone version uses English-oriented tokenization and a fixed all-word denominator. The web studio uses language-aware segmentation and omits filtered words from its denominator.

### Pick a starting point

- **Student** — open index.html or [build the side panel](docs/COACH.md) for use beside Google Docs or Word Online.
- **Instructor** — [start a local classroom](docs/CLASSROOM.md) and try three synthetic papers in separate browser profiles.
- **Researcher** — [set up the private library](docs/LOCAL.md) and evaluate your own labeled classifiers.

### Read a report

1. Open the hosted studio and upload your paper. Add PDF, DOCX, ODT, TXT, Markdown, CSV or TeX sources, or paste a draft and reference. Separate pasted references with a line containing three hyphens.
2. Choose a phrase length from 3 to 20 words. Exclude the bibliography from its heading to the end or exclude paired double quotes, guillemets or Japanese corner quotes. In translation mode, supply English references.
3. Check similarity. Each eligible draft word covered by one or more matching phrases counts once. For example, five shared words out of eight give 62.5%. The per-source vocabulary and pair scores use Jaccard overlap. They do not add to the main percentage.
4. Follow numbered highlights to the corresponding source and inspect the excerpt. External links appear when supplied. Review context. Translation scores and highlights describe the English rendering. Exported JSON includes text and feedback. Save drafts before leaving the page.

### What the numbers mean

The test suite exercises every locale with a shared Latin fixture and separately checks short examples in 13 languages. Browser language data can fall back to default segmentation. Neither set establishes accuracy across all languages. See [test cases](tests/languages.js).

OpenTour is independent of Turnitin. It has no access to private paper archives, no automatic web crawl and no claim of equivalent coverage. Common phrases, quotations and translation choices can affect matches. Never use similarity or classifier outputs alone for academic decisions.

### Build and test

The hosted app requires no install. A local copy needs Node 24 and the build below for PDF support. Serve dist/public over HTTP for local checks. The private Python service reads the generated PDF assets in vendor. For file limits, scoring, browser downloads and grade scheduling see [Everyday use](docs/EVERYDAY.md).

```sh
npm ci --ignore-scripts
npm run build
node tools/build.mjs
node test.js
node tests/languages.js
node tests/studio.js
node tests/features.js
python tools/extension.py
python -m pip install -r local/requirements.txt -r classroom/requirements.txt
python tests/local_test.py
python tests/http_test.py
python tests/workflows_test.py
python tests/privacy_test.py
python tests/retrieval_test.py
```

The optional browser test needs Playwright, Chromium and a free local port 8787.

```sh
python -m pip install playwright
python -m playwright install --only-shell chromium
python tests/browser_test.py
```

[Browse issues](https://github.com/venkata-sai-01/opentour-clarity/issues) · [Meet contributors](https://github.com/venkata-sai-01/opentour-clarity/graphs/contributors) · [Code of conduct](CODE_OF_CONDUCT.md)

MIT for this project's source. Third-party models and imported data retain their own terms.
