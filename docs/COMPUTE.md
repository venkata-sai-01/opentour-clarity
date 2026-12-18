# Run a model on your device or in a notebook

[Open the model directory](https://opentour-clarity.vercel.app/#models) · [Open the notebook in Colab](https://colab.research.google.com/github/venkata-sai-01/opentour-clarity/blob/main/Clarity.ipynb) · [Notebook source](../Clarity.ipynb)

Choose **This browser** to try one of 30 on-device options. The first use downloads files to your device. Choose **Python only** to see the 36 entries without a browser implementation. The notebook supports selecting all 44 models from the original private set, including eight that now have browser alternatives. Some need additional access, packages or hardware.

## Try an example

1. On a phone, choose **Browse models** and search for **48**. Tap **Use** and enter 今天的天气很[MASK]。 in **Text experiments**. Run the model to get possible Chinese tokens. The first download is about 121 MB. Choose **Stop model** to release the worker.
2. To translate a passage, select **73**. Leave the Spanish language code as **es** and try **La casa es grande y tiene un jardín.** This needs about 640 MB of downloads plus working memory. A desktop may be more practical.
3. To compare two passages with Contriever, open the notebook and keep **25 Contriever** and **cpu**. Run the numbered cells in order. First use downloads about 438 MB of weights. The sample returns cosine similarity. A high score alone cannot establish plagiarism.

The browser and Python versions use different formats and sometimes perform different tasks. Browser ID 48 predicts a missing token and ID 218 estimates the tone of a financial sentence. Their Python counterparts compare hidden states. ID 67 uses the mT5 encoder. The browser DistilUSE option pools the exported encoder output. These scores are experimental and can differ from the original models.

## Notebook

Use a fresh Python environment. The setup cell installs packages there. The notebook bundles the registry and Python runner, and writes them to a temporary folder. Each run starts a separate process, checks available memory and disk, downloads missing files for one model, and exits. Model weights may remain in the Hugging Face cache. Changing models can fill your disk.

In Colab, select a runtime you have access to. Availability, quotas and costs depend on your account. You can also download the notebook and use local Jupyter. When you change the model, rerun both the device check and inference cells. **Use example** starts with invented text. Turn it off to use your own inputs. For retrieval, fill both text fields. For translation, enter the source code expected by the selected model.

Cloud notebooks receive your input and may save form fields and outputs. Use synthetic examples there. Keep private manuscripts on a trusted local machine. Never put access tokens in notebook cells, issue reports, screenshots or Git.

## Windows or a trusted Linux machine

For Windows, extract the [source ZIP](https://github.com/venkata-sai-01/opentour-clarity/archive/refs/heads/main.zip) and use Start-Clarity.cmd with Python 3.11 or 3.12 and Node 22 or 24. In the local app open **Browse models → Open runner**. Select a CPU or GPU and use **Check resources**. The check estimates available memory and storage without loading model weights. It does not prove that the checkpoint will load. Use **Run selected model** to start inference.

To run a CPU sample from the repository root in a Python virtual environment, use these commands.

~~~sh
python -m pip install -r local/models.txt
python local/compute.py 25 --check
python local/compute.py 25
python local/compute.py 231 --stdin < private/passage.txt
~~~

For embeddings, separate the two passages with a line containing only three hyphens. The input limit is 5,000 characters, or 900 for editing. Tokenizers impose additional limits.

## GPU options

Use a compatible CUDA installation and CUDA-enabled PyTorch. Confirm that the runtime actually detects the device before starting. Use a private terminal or SSH connection to a machine you control. Keep the local service bound to loopback. To use it remotely, forward port 8765 over your own SSH connection and open http://127.0.0.1:8765 locally.

~~~sh
python -m pip install -r local/gpu.txt
python -c "import torch; print(torch.cuda.is_available())"
python local/compute.py 20 --mode cuda --check
python local/compute.py 20 --mode cuda
~~~

**4bit** is an optional GPU mode for IDs 20, 21, 23, 24, 211, 212, 228, 233 and 234. It uses bitsandbytes NF4. It can reduce working memory and change outputs. Original downloads can still exceed 40 GB for one checkpoint. Check the selected device before running. CPU and GPU estimates are rough and depend on dtype, architecture and input size. A GPU allocation is separate from the Vercel website.

## Additional setup

| IDs | What is required |
|---|---|
| 32, 74, 212 | Obtain publisher access and use your own authenticated Hugging Face environment. |
| 30 | Choose CPU. The runner uses the publisher’s ONNX graph with the query and passage adapters. No custom Python is required. |
| 34, 35, 74 | Review the pinned Python code in isolation before allowing individual IDs in CLARITY_REVIEWED_CODE. The notebook does not enable this automatically. |
| 66 | Install the LASER toolkit and select a supported language with CLARITY_LASER_LANGUAGE. The toolkit determines the checkpoint. |
| 74 | Install IndicTransToolkit and use the source language expected by IndicTrans2. |
| 229 | Install GECToR and point CLARITY_VERBS to its vocabulary. |

See [the private requirements](RESEARCH.md#run-a-private-model) and the individual model cards for licenses and special dependencies. The standard notebook environment cannot guarantee compatibility with these separate toolkits.

## Verification

Of the original 44 private entries, 29 produced an inference result with real weights on a synthetic example. Three IDs were checked through both routes. These are execution checks only. A result does not imply measured accuracy or a continuously running service.

| Route | Verified model IDs |
|---|---|
| Local Python on CPU (24) | 25, 26, 30, 31, 46, 47, 48, 49, 50, 51, 67, 206, 207, 208, 209, 213, 214, 215, 216, 217, 218, 220, 231, 235 |
| Browser (8) | 48, 55, 67, 68, 69, 72, 73, 218 |

The remaining 15 selections need independent testing. IDs 20, 21, 23, 24, 211, 228, 233 and 234 exceeded available resources. IDs 32, 74 and 212 need authorization. IDs 34 and 35 need implementation review. IDs 66 and 229 require separate toolkits.

For example, Contriever returned a cosine similarity of 0.780 for the two sample sentences about trees. NLLB translated the Spanish example to “The house is big and has a garden.” These examples are not plagiarism percentages. The MPNet, MatSciBERT and GraphCodeBERT base model loaders warned about uninitialized pooler parameters. Their comparisons use mean hidden states and ignore the pooler.

Eight new browser entries were exercised in Chromium with locally staged, hash-verified quantized model files. Each produced output on synthetic inputs. The 44 Python selections have automated routing tests with simulated inference. The notebook runner also produced a real CPU result for ID 25. CUDA, 4-bit loading, hosted Colab execution and access-controlled checkpoints were not verified on this test machine. These checks measure execution only. They do not measure accuracy.

To regenerate the portable notebook after changes to its Python sources or registry, run `python tools/notebook.py`. The tests check the generated file against those sources.
