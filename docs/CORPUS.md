# Research search and private indexing

## Hosted workspace

On [My paper](https://opentour-clarity.vercel.app/#workspace), use **Suggest from paper**, edit any sensitive keywords out, then choose **Search & compare**. Suggestions are local. The search sends up to 12 approved keywords in a GET request to the Vercel function and providers. Treat queries as public, since URLs may be logged. Each provider shows an individual result count or failure. The endpoint accepts keywords only and never follows supplied links. Clicking a result opens that publisher’s site.

- OpenAlex provides open-access work titles and abstracts when the primary location indicates CC BY or CC0. Europe PMC requests open-access results and checks abstract licenses. Crossref returns title metadata filtered for CC BY 4.0. arXiv and PubMed return titles. Wikipedia returns introductions with attribution under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). Text can be shortened or stripped of markup. Inspect the original source and its terms before reuse.
- General web search uses [Mwmbl](https://developer.mwmbl.org/) without a key by default. Anonymous access has shared IP quotas. Only HTTPS results are included. Set BRAVE_SEARCH_API_KEY on the server to select Brave instead. OPENALEX_API_KEY is optional. Confirm permissions and set usage limits before enabling paid credentials. During Europe PMC search outages, up to three PubMed IDs are used to retrieve Europe PMC reference lists. The result shows the direct error and labels reference titles separately. If reference lookup also fails, PubMed remains a distinct source.
- The attached results replace previously attached public search results on a successful search. Local references remain. The workspace compares up to 50 sources, dropping titles below the phrase minimum. IndexedDB stores only saved public bibliographic titles and links on this browser, excluding Brave results. Use **Delete library** on a shared device. Private user files never become part of public search.
- **Live checks while you write** opts into on-device model inference. MiniLM compares passages after typing pauses. Use Writing tools for BGE-M3, E5 or MPNet. Large inputs sample at most 24 paper and 80 reference passages. The separate [TMR RoBERTa](https://huggingface.co/Oxidane/tmr-ai-text-detector) writing check needs 400 characters of English. It checks up to 29 windows, reports actual coverage and reuses unchanged scores in worker memory. Its uncalibrated output can flag human text. Do not base disciplinary decisions on it.
- Scanned PDF recognition runs locally through Tesseract.js when enabled before upload. Only the first 15 pages without selectable text per file are OCR candidates. Check image quality, missing text and reading order. English only.
- The four-word diagnostic uses a winnowing window of four hashes, 64 MinHash values and 16 LSH bands of four. These approximate signals inspect raw text and can have collisions. Exact similarity is the number of distinct covered word positions divided by eligible word count times 100. Filters and report exclusions change this calculation. Run the synthetic 1,000-word demo to see 120 + 80 + 50 unique positions produce 25%. Open **Downloads** for HTML or print to PDF.

## Optional private service

This separate single-institution stack needs a trusted Docker host. The public website never contacts it. It starts empty. The compose file is a development configuration with persistent volumes and a loopback API. Its internal services use an isolated Compose network without TLS or search authentication. Do not expose them publicly or put real student records on this development configuration. Use separate deployments per institution. Before production provide network isolation, encryption, per-user authorization, consent and deletion policies, backups, rate limits, monitoring, sufficient RAM, replication and load testing. Review model and dependency licenses including PyMuPDF before redistribution.

From the repository root in a shell with Docker Compose, Python 3.12 and OpenSSL, keep these values secret and reuse the same database password on restart.

~~~sh
export CORPUS_TOKEN="$(openssl rand -hex 32)"
export PG_SECRET="$(openssl rand -hex 24)"
export EMBEDDER=mini
docker compose -f corpus/compose.yaml up -d --build --scale worker=2
curl -H "Authorization: Bearer $CORPUS_TOKEN" http://127.0.0.1:8090/status
~~~

The first request may download the model. Use mini, e5 or bge. Keep the model fixed per installation. Changing models requires reindexing into a clean deployment. For OpenSearch startup failures check host memory and vm.max_map_count. Add academic title metadata only where permitted. The first command uses paginated OpenAlex metadata. The second uses one hosted provider search. Never pass private text as a topic.

~~~sh
python -m corpus.import_titles "education" --pages 2 --confirm-rights
python -m corpus.import_titles "language learning" --all-providers --confirm-rights
curl -H "Authorization: Bearer $CORPUS_TOKEN" -H 'Content-Type: application/json' \
  -d '{"q":"language learning","limit":5}' http://127.0.0.1:8090/search
~~~

Use the same bearer token for every route.

| Route | Input and behavior |
| --- | --- |
| POST /documents | JSON with documents array of 1–50 records. Each has title, body, url, rights and permission_confirmed set to true. Rights values are metadata (title only), CC0, CC BY, CC BY-SA or student-consent. Include credit and license details in source metadata. The operator must verify permission independently. Store the returned IDs. |
| GET /status | PostgreSQL counts for queued, ready, deleting and failed records. Resubmit failed or stranded batches to retry. IDs are deterministic. |
| DELETE /documents/{id} | Removes from retrieval immediately, then queues deletion from the indexes and database. Retry if deleting persists. Backups require separate handling. |
| POST /search | JSON with q and optional limit. Reciprocal rank fusion combines OpenSearch lexical ranking and Qdrant passage similarity. Returns source text to the trusted operator only. |
| POST /extract?ocr=true | Multipart file. PyMuPDF, Tesseract and python-docx handle PDF and Word. Also accepts UTF-8 text. Returns text and unread page numbers without indexing. |
| POST /report?fmt=pdf | Send q, text and optional minimum (default 4) and limit. Also supports json and html. The Python report uses normalized Unicode word characters. Browser segmentation and filters can produce different counts. |

Redis queues document IDs. Celery workers write both indexes before marking a record ready. PostgreSQL remains authoritative. More workers can increase ingestion throughput, but this example uses single database and search nodes. It has no global student repository or internet-wide coverage.

## Verification

Run npm ci and npm run build first. npm test includes offline provider and scoring fixtures. With Chromium, Playwright, Pillow and DejaVu Sans available, run python tests/research_browser.py. Run python tests/corpus_test.py with the API dependencies, HTTPX, Pillow, PyYAML, DejaVu Sans and Tesseract. The API test substitutes synthetic retrieval results. It does not benchmark a cluster.


### Real browser model check

Vercel builds download and SHA-256 verify the quantized model, tokenizer and configuration pinned in tools/model.mjs. Model assets are built from their source without committing a large binary. On a local machine run the following after npm ci and installing Python Playwright with Chromium. With an offline copy of the four pinned files, set TMR_FILES to the folder containing config.json and the onnx directory instead.

~~~sh
BUNDLE_TMR=1 npm run build
python tests/live_writing.py
~~~

The test uses actual ONNX inference on two draft versions, verifies that the model request stays on the app origin and checks that shortening the draft removes stale scores. It verifies execution and does not measure classification accuracy. Set CLARITY_URL to run against a hosted deployment.
