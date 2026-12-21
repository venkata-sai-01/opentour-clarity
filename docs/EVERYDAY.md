# Everyday similarity checks

1. Open [OpenTour Clarity](https://opentour-clarity.vercel.app/). Choose **Run demo** for an example in English, Telugu or Hindi. To check a paper, choose a file or paste text and confirm the language.
2. **Add sources** by uploading reference documents, pasting excerpts or searching by topic. Review your keywords before using **Search & compare**. Only search terms are sent to the providers via the site. Use **Search one collection** to select individual titles and excerpts. The site labels Europe PMC reference results when its direct search is unavailable. General web search uses Mwmbl by default.
3. Leave the minimum at five words for a first pass. Optionally remove quoted text, abstracts, reference lists or an exact template. The 1% option ignores a contiguous run of covered words from one source if it covers less than 1% of eligible draft words. Counts are combined only after filtering.
4. Tap **Check similarity**. Use the arrows to move between highlights. Tap a highlight to identify its sources. Expand the source text or follow the supplied URL. Review context before deciding whether to cite, quote or revise.
5. Use **Print / PDF** to keep a copy. An exported JSON report contains your text and feedback. Keep it private.

## Check with the keyboard

1. Tab to **Submission text** and **Reference text**, and enter a draft and a source long enough for your minimum phrase length.
2. Tab to **Check similarity** and press Enter. Focus moves to the **Similarity report** heading. Tab again to reach **Filters**, the first report control.
3. If a draft or reference is missing or too short, focus stays in the editor and returns to the field you need to complete.

## Limits and privacy

Each upload can be up to 50 MiB, with up to 500 PDF pages and one million extracted characters. Use up to 20 attached sources totaling two million characters. The overall check is bounded to 180,000 draft words, 50 combined sources, 3.5 million characters and 4,000 displayed spans. Large comparisons run in a browser worker on the hosted site. Device limits vary. Split very long papers by chapter if the browser runs out of memory.

Use PDFs with selectable text, DOCX, ODT, TXT, Markdown, CSV or TeX. Convert old binary DOC files to DOCX. The office reader processes the main document XML, capped at 24 MiB, including text in ordinary tables. It skips embedded files. Complex layouts, headers, equations, footnotes, handwritten pages or images can lose content. Use OCR first for scans. Check extracted text before scoring. Advanced metadata analysis and image OCR have separate [private service limits](WORKFLOWS.md). Classroom submissions also have separate limits.

The optional public search does not crawl the web, access closed journal collections or include any private student archive. The standalone editor does not submit your paper. Only classroom submission sends the selected text and summary to the configured classroom. Public search terms, model downloads and external links make network requests. The model providers can see requests for model assets.

## Score colors

| Exact share before display rounding | Band |
| --- | --- |
| Zero | Blue |
| Above zero and below 25% | Green |
| 25% to below 50% | Yellow |
| 50% to below 75% | Orange |
| 75% to 100% | Red |

The score is the number of eligible words covered by one or more matching phrases divided by all eligible words. Review shared passages and check citations. Color does not indicate misconduct.

## Live analysis

**Paraphrase review** starts with lightweight shared-word comparison. Select MiniLM, MPNet, multilingual E5 or BGE-M3 for semantic ranking. Reranking uses the BGE reranker v2 M3. All results are leads for source review. No score here identifies who rewrote a passage. On-device models handle up to 24 draft passages and 80 reference passages, split at punctuation or 400 characters. Very short fragments are skipped. Large models may exceed mobile browser memory. Try MiniLM first. A live check waits for a pause in typing. Changing models switches off automatic rechecks.

**AI writing** on the public site runs an English TMR RoBERTa classifier. Enter 400 or more characters of English prose. Open **Live checks while you write** and turn on **Live AI writing signals**, or choose **Analyze writing** in Writing tools. After a 1.5-second pause, the browser scores up to 29 passages of 800 characters and shows analyzed coverage. Unchanged windows are reused during edits. For overlapping passages the model averages scores per character before computing the overall mean. Long drafts can be sampled. The output is a pattern signal, not a percentage of AI-generated text. Both false positives and false negatives are possible.

The production site serves the classifier and WebAssembly runtime directly. The first use downloads around 150 MB including the tokenizer and runtime. Optional semantic models come from Hugging Face. Caching depends on your browser. Stop the worker to release loaded models. The private Python server has its own model configuration.

| Browser model | Approximate weight download |
| --- | --- |
| [MiniLM](https://huggingface.co/Xenova/all-MiniLM-L6-v2) | 23 MB |
| [MPNet](https://huggingface.co/Xenova/all-mpnet-base-v2) | 110 MB |
| [E5](https://huggingface.co/Xenova/multilingual-e5-large) | 562 MB |
| [BGE-M3](https://huggingface.co/Xenova/bge-m3) | 570 MB |
| [BGE reranker](https://huggingface.co/perlets/bge-reranker-v2-m3) | 571 MB |
| [TMR RoBERTa](https://huggingface.co/onnx-community/tmr-ai-text-detector-ONNX) | 126 MB |

## Instructor scheduling

A school administrator needs an [LTI registration](CLASSROOM.md) and a linked score column for the classroom. On the persistent server, run the following with the actual room ID to repeat the dry run every 15 minutes.

~~~sh
python -m classroom.sync --room ROOM_ID --every-minutes 15
~~~

Add --apply only when authorized to transmit released grades to the registered platform. The schedule runs while the process is alive. Stop with Ctrl+C. A single worker per registration is recommended. No live schedule is enabled by the static website.
