# Source evidence and research models

[Open the site](https://opentour-clarity.vercel.app) · [Model registry](../research-models.json) · [Private setup](LOCAL.md)

See [browser additions, Windows setup and classifier results](PILOT.md) for the latest release. The directory includes 66 entries. Its numbers refer to model families or selected checkpoints. A directory entry does not imply a downloaded model, a trained detector or a license for commercial use. Check the linked model cards and dataset terms. The repository contains code and configuration. Keep documents, weights and training data outside Git.

## Try it in the browser

1. In **My paper**, run a sample or enter a draft and one or more comparison sources.
2. Open **Writing tools → Source evidence** and choose **Compare sources**. The first five sources are ranked by BM25 over this comparison set. Inspect matched wording in **Similarity** before deciding whether a citation is needed.
3. For semantic search choose **Writing tools → Paraphrase review**, select a model and click **Find passages**. Use **Stop** to free the worker. On a phone, start with MiniLM. Browser search can sample up to 24 draft passages and 80 source passages.
4. Choose **Revise → Whole-paper review** to select multiple changes, or use **Passage editor → Model-assisted revision** for one edit. Try a short English passage and review the suggestion. Editing models may repeat text, introduce new errors or change the meaning. The preview checks some numbers, links, formulas and citation markers. Verify the sources yourself. Edit quoted language only when it is no longer presented as a direct quotation.
5. Use **Use suggestion in editor**, then **Apply & recheck**. **Downloads** exports the current paper. The editor does not preserve arbitrary PDF or conference layouts.

The browser requests public model assets from Hugging Face on first use. These comparisons and suggestions run on the device. They do not send the draft to the model host. Public source searches are separate and transmit the chosen search terms. For a managed device, verify local storage and network permissions.

| ID | Browser option | Approximate quantized weights |
|---|---|---|
| 52 | MiniLM, also used for word vectors | 22 MiB |
| 18 / 19 | GTE base / large | 105 / 322 MiB |
| 29 | Jina v2 base English | 132 MiB |
| 70 / 71 | Multilingual paraphrase MiniLM / MPNet | 113 / 266 MiB |
| 54 / 230 | FLAN-T5 Small / T5 Grammar Correction | 92 / 240 MiB |
| 22 / 27 / 28 / 33 / 219 | Qwen3, Nomic v1 and v1.5, Arctic, CodeBERT | 585 / 132 / 131 / 32 / 119 MiB |
| 45 / 75 / 210 | ModernBERT, IndicBERT and ClinicalBERT word completion | 144 / 267 / 105 MiB |
| 53 / 232 | T5 summary and CoEdIT Large revision | 74 / 782 MiB |
| 48 / 55 / 67 / 69 | ERNIE, BART, mT5 encoder, DistilUSE | 115 / 443 / 156 / 133 MiB |
| 68 / 72 / 73 / 218 | mBART, NLLB, M2M100, FinBERT | 849 / 870 / 610 / 107 MiB |
| 92–95 | Experimental classifiers with frozen encoders | 233 / 105 / 144 / 268 MiB |

Sizes exclude tokenizers, runtime and extra working memory. Model 230 has noncommercial terms. A pinned browser conversion has its own repository and revision, separate from the Python model.

## What the seven evidence tools measure

| ID | Result |
|---|---|
| 249 | Winnowing counts distinct matching fingerprints of four-word phrases. Verify text because hashes can collide. |
| 250 | BM25 ranks by term frequency and rarity in the supplied sources, with k1 = 1.2 and b = 0.75. |
| 251 | Smith–Waterman gives the strongest local word alignment score. |
| 252 | Aho–Corasick counts overlapping occurrences of distinct draft phrases of 3–5 words in each source. |
| 253 | Needleman–Wunsch scores the full comparison window, including gaps. |
| 254 | Word Mover’s Distance computes minimum transport cost between normalized word counts using Euclidean distance on isolated MiniLM word embeddings. Lower is closer. It requires the browser model and at most 32 words per text. |
| 255 | Stylometry reports mean words per sentence, distinct word fraction and mean word length in Unicode code points. |

Both alignments use the first 500 words per side and score matches +2, mismatches and gaps −1. The other evidence tools use the supplied text within the displayed bounds. The scores have different units. They are not percentages, proof of copying or evidence of AI authorship.

## Run a private model

[Choose a device and run the notebook](COMPUTE.md). The notebook covers the original 44 Python entries. The public directory also offers eight of these as browser options. Browser tasks and outputs can differ from the Python baseline.

Use Python 3.11 or 3.12 in a virtual environment. Run commands at the repository root. For CUDA set CLARITY_DEVICE to cuda on a compatible PyTorch installation. The default for generic Transformers models is CPU. Large checkpoints such as FLAN-T5 XXL may require tens of GB. Choose one small model to start.

~~~sh
python -m pip install -r local/models.txt
python local/server.py
~~~

Open http://127.0.0.1:8765. Embedding models appear under **Paraphrase review** and editing models under **Revise**. Other tasks use the command line. Downloads occur only for the selected model. CLARITY_MODELS can point at an offline directory of audited snapshots using the final path component of each repository ID as the folder name. Keep access tokens in the normal local Hugging Face credential store.

~~~sh
python local/research_models.py 18 private/pair.txt
python local/research_models.py 231 private/passage.txt
python local/research_models.py 53 private/passage.txt
python local/research_models.py 72 private/telugu.txt --source tel_Telu
python local/research_models.py 208 private/passage.txt
~~~

For pair.txt separate two passages with a line containing only three hyphens. The CLI returns JSON. Model and task mapping is available in the searchable directory.

| IDs | Private runner |
|---|---|
| 18–35, 45–52, 66–67, 69–71, 75 | Compare embeddings. mT5 uses its encoder. Base encoders without a retrieval head are experimental baselines. |
| 206–207, 209–210, 214–220 | Domain encoders. Provide domain-appropriate text, chemical strings or code. Raw cosine similarity is uncalibrated. GraphCodeBERT uses token sequences only. |
| 53, 55 | Summarize short sections. Check any proposed summary against the original. |
| 68, 72–74 | Translate into English using mBART-50, NLLB, M2M100 or IndicTrans2. Provide the source code expected by that tokenizer, for example hi_IN, tel_Telu, hi or tel_Telu respectively. |
| 208, 211–213 | Report average next-token loss for short text. This is a language-model diagnostic only. |
| 54, 228–235 | Generate a revision for human review. Some checkpoints are specialized in grammar, fluency or paraphrasing. |
| 92–95 | Train a separate binary classifier using documented labels. |

**Additional requirements**

- Checkpoint-specific code is disabled by default. For IDs 27, 28, 34, 35 and 74, inspect the pinned repository and dependencies in an isolated environment first. CLARITY_REVIEWED_CODE accepts comma-separated reviewed IDs. Allowing a model to run custom Python gives that code access to the process. Some implementations require a separate compatible Transformers version.
- For 32, 74 and 212 obtain model access from the publisher. For 74 install IndicTransToolkit. For 66 use the [LASER toolkit](https://github.com/facebookresearch/LASER/tree/main/laser_encoders) in a compatible environment with laser_encoders and Fairseq. Set CLARITY_LASER_LANGUAGE to a language with a LASER3 encoder, such as igbo. The package selects a checkpoint based on the language and can otherwise fall back to LASER2.
- For 229 install the [GECToR implementation](https://github.com/gotutiyan/gector) on your private Python path and set CLARITY_VERBS to its data/verb-form-vocab.txt. Its model card specifies noncommercial use.
- The 66 entries have not all been tested end to end. Model cards, browser conversions, processing code and evaluation corpora have separate terms. Missing license metadata means review is required.

## Fine-tune the four authorship classifiers

Use a consented JSON array following [the local training format](LOCAL.md). Each example needs lang, group, split, label and text. Use 400–800 characters and at most 512 tokens. Label 0 means documented human writing, 1 documented generated writing. Split related authors, prompts, source papers and near duplicates by group. Include both labels in train and test. The 20-per-class minimum per split is a smoke-test threshold. Use an independent evaluation set for any serious comparison.

~~~sh
python local/train_research.py 92 en private/english.json
~~~

Choose 92 for DeBERTa, 93 for ELECTRA, 94 for ModernBERT or 95 for XLM-R. One epoch is a starting point. The trainer refuses to replace an existing language folder. Archive it before trying another model. A result over chance on the supplied split writes safe weights, tokenizer and validation metrics to ~/.opentour-clarity/classifiers/en. Restart the private service and select the locally fine-tuned option under AI writing. Scores can be wrong for any author. Never use them alone to make misconduct decisions.

## Prepare the five datasets

Use authorized JSONL or gzipped JSONL exports. The converters neither download datasets nor publish source text. Start with a small file. Each run creates a new output path. The default maximum is 1,000 records. Supply --limit to change it.

~~~sh
python local/research_data.py jfleg private/jfleg.jsonl private/fluency.json
python local/research_data.py scifact private/claims.jsonl private/claims.json
python local/research_data.py fever private/fever.jsonl private/facts.json
python local/research_data.py s2orc private/articles.jsonl.gz private/articles.json
python local/research_data.py arxiv private/arxiv.jsonl private/abstracts.json
python local/server.py private/abstracts.json
~~~

- [JFLEG](https://github.com/keisks/jfleg) preserves sentence and corrections as evaluation pairs.
- [SciFact](https://github.com/allenai/scifact) and [FEVER](https://fever.ai/dataset/fever.html) preserve claims, evidence references and supplied labels. Convert their separate corpus files for the library. Claims alone cannot verify facts. Do not import evaluation records as sources.
- [S2ORC](https://github.com/allenai/s2orc) accepts content.text, body_text paragraphs or abstracts. [arXiv](https://info.arxiv.org/help/bulk_data.html) metadata records use title, abstract and id. Split long sources into distinctly titled records below 250,000 characters. Verify language codes before import.

Run npm test, python tests/retrieval_test.py and python tests/http_test.py for offline regression checks. Model quality must be evaluated separately from code correctness.
