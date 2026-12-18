# Reviewing a manuscript

[Open the application](https://opentour-clarity.vercel.app) · [Model directory](../research-models.json) · [Private model details](RESEARCH.md)

**My paper** accepts uploads or pasted text. To measure overlap, add comparison sources or search public indexes with terms you approve. Use **Check similarity**. Only the supplied sources and selected excerpts are compared.

**Revise → Whole-paper review** also works without sources. Choose instant English rules, FLAN-T5, T5 Grammar Correction or CoEdIT Large. The first model run downloads files to the browser. Use the instant method on low-memory devices. Each eligible sentence is processed separately. Running a large model on a long paper can be slow.

Read the original and suggested wording, select changes and apply. The tool skips detected references, quotation marks, formulas and some citations. It withholds changes that alter recognized numbers or negations or deviate too far in length. Review these heuristics carefully. Meaning, technical claims and attribution still require human verification. Applying changes reruns the comparison when sources are present. With no sources, the application opens Downloads. **Undo last revision** is under Revise.

**Downloads** saves a text-only Word document or text file, or opens Print for PDF. Images, page layout, tables and equation formatting from the original are not preserved. Keep your source manuscript. Reloading closes the editing session.

## Which models run where

The site provides 30 browser entries in the 66-entry directory. The same underlying ModernBERT checkpoint serves two tasks. Downloads happen on demand. Some model licenses limit use, including noncommercial restrictions on CoEdIT. Check the original and conversion cards before using any checkpoint.

| Tool | IDs | Purpose |
|---|---|---|
| Paraphrase review | 18, 19, 22, 27, 28, 29, 33, 52, 67, 69, 70, 71, 219 | Compare passages using embeddings. CodeBERT is a token-based baseline. |
| Whole-paper review | 54, 230, 232 | Suggest English revisions |
| AI writing | 92–95 | Compare English writing with a small historical training sample |
| Browse models → Text experiments | 45, 48, 75, 210 | Suggest missing tokens at [MASK] using ModernBERT, ERNIE, IndicBERT or ClinicalBERT |
| Browse models → Text experiments | 53, 55 | Summarize a short passage |
| Browse models → Text experiments | 68, 72, 73 | Translate short passages to English |
| Browse models → Text experiments | 218 | Estimate financial sentiment |

Clinical and multilingual masked language models provide word suggestions in the browser. The private Python version uses their hidden states for retrieval. Neither task is scientific fact verification. Similarity and writing models have separate results.

## Classifier training and evaluation

**Research use only.** Four small logistic classifiers were trained on frozen representations and 12 style features. No foundation model weights were fine-tuned. The default TMR model remains separate. The pilot scores describe similarity to the training distribution. They are uncalibrated and must never determine misconduct, marks or publication eligibility.

The data comes from Guo et al., [How Close is ChatGPT to Human Experts? Comparison Corpus, Evaluation, and Detection](https://arxiv.org/abs/2301.07597), [HC3 English wiki_csai](https://huggingface.co/datasets/Hello-SimpleAI/HC3/tree/4d0ff18143b5a7e1b1e79beb540c04549d1e59d3). The [data card](https://huggingface.co/datasets/Hello-SimpleAI/HC3) specifies CC BY-SA 4.0 and any stricter upstream terms. The new writing-heads.json parameters are released separately under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) with these credits. Model publishers retain their own rights. No raw answers or user papers are bundled.

For each question the first human and generated answer were trimmed and clipped to 400 characters. Short answers, duplicate questions and duplicate normalized windows were excluded. Eligible questions were sorted by SHA-256 of the trimmed lowercase question. The first 240 pairs trained the classifiers. The next 60 pairs were held out. This separates exact questions, without guaranteeing distinct authors or topics. A single historical computer science QA sample does not represent conference papers, current models, multilingual writing or edited prose.

| Encoder | Human correctly recognized | Human flagged | Generated missed | Generated flagged | Balanced accuracy |
|---|---:|---:|---:|---:|---:|
| DeBERTa v3 NLI | 43 | 17 | 17 | 43 | 71.7% |
| ELECTRA | 58 | 2 | 11 | 49 | 89.2% |
| ModernBERT | 52 | 8 | 7 | 53 | 87.5% |
| XLM-R | 55 | 5 | 17 | 43 | 81.7% |

These counts use a 0.5 threshold on one window per answer in Node's ONNX runtime. The browser samples up to 10 windows of 400 characters and averages overlapping scores. The document-level aggregate has no measured accuracy. A score of 0.8 does not mean 80% of the paper was AI-written.

ID 92 uses three NLI output logits. IDs 93 and 95 use mean hidden states. ID 94 uses mean token logits projected to 768 fixed vocabulary indices. All include the same basic style counts. The feature scaler is fitted on training examples only and folded into the published coefficients. The held-out numbers apply to these exact features and quantized checkpoints, not to private transformer fine-tuning.

### Reproduce the pilot

Use Node 24, Python 3.12 with scikit-learn and NumPy, and an empty private output directory. Obtain wiki_csai.jsonl from the specific HC3 revision linked above. The fit script verifies its SHA-256. Run from the repository root on a research branch. The fitter replaces writing-heads.json. Never commit the matrices.

~~~sh
npm ci --ignore-scripts
node tools/encode-writing.mjs private/wiki_csai.jsonl 92 private/x92.json
node tools/encode-writing.mjs private/wiki_csai.jsonl 93 private/x93.json
node tools/encode-writing.mjs private/wiki_csai.jsonl 94 private/x94.json
node tools/encode-writing.mjs private/wiki_csai.jsonl 95 private/x95.json
python tools/fit_writing.py private/x92.json private/x93.json private/x94.json private/x95.json
npm test
~~~

For offline encoding set ENCODER_DIR to the absolute cache directory ending in a slash. Each subdirectory must contain the publisher, repository name and exact snapshot files in writing-encoders.json. All tests of the new browser options used locally staged copies of these public model assets. Network access, available memory and browser caching vary by device.

## Windows and notebook setup

[Compute options and examples](COMPUTE.md) include 44 Python selections. Eight now have browser alternatives and 36 remain Python only.

Download the [repository ZIP](https://github.com/venkata-sai-01/opentour-clarity/archive/refs/heads/main.zip) and extract it. With Python 3.11 or 3.12, the Windows Python launcher and Node 22 or 24 installed, run Start-Clarity.cmd. It creates an environment, installs dependencies, builds the PDF reader and starts a loopback-only service. Open http://127.0.0.1:8765 and choose **Browse models → Open runner**. Install only selected weights. The launcher was reviewed in a Linux environment and has not been tested on Windows.

The 43 original private Hugging Face entries have approximately 229.5 GB of primary weights in total, based on pinned repository file metadata using safetensors in preference to .bin where both exist and the ONNX export for ID 30. This excludes auxiliary files, runtime dependencies, training memory, browser assets and LASER3, which selects a model by language. A directory listing confirms file metadata only. It cannot guarantee access or successful inference. See the [compute guide](COMPUTE.md#verification) for the current test scope.

The optional prefetch utility uses the standard Hugging Face cache and checks available disk space per snapshot. Run these commands in the local virtual environment. The first two estimate sizes. The third downloads only the two selected models.

~~~sh
python local/weights.py private
python local/weights.py 25 50
python local/weights.py 25 50 --download
~~~

IDs 32, 74 and 212 require publisher authorization. A user's application permissions cannot grant that access. Use the normal Hugging Face sign-in on your private machine. No secrets belong in the repository. Some custom checkpoints require additional code review or dependencies. See the [private requirements](RESEARCH.md#run-a-private-model). Vercel serves the browser application and public search endpoint. The Python service, uploads and model caches are not served as static files.
