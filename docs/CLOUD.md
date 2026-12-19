# Live passage comparison

[Open cloud comparison](https://opentour-clarity.vercel.app/cloud.html) · [Local review](https://opentour-clarity.vercel.app/quick.html)

Cloud comparison sends both English passages to the Vercel function when you click Send and compare or after a 1.5 second pause when Live comparison is on. Live mode starts off. Clear both cancels the browser request and removes the text. A request already received may finish on the server. The app does not store the passages, send them to Google or log them. Hosting providers can process request metadata. Use local review for sensitive work.

The CPU function uses [all-MiniLM-L6-v2](https://huggingface.co/sentence-transformers/all-MiniLM-L6-v2) with the [quantized ONNX conversion](https://huggingface.co/Xenova/all-MiniLM-L6-v2) under Apache 2.0. Deployment verifies both files. The server tokenizes each passage, averages token vectors and compares normalized embeddings. It rejects oversized inputs. Cosine is a semantic signal, not a plagiarism probability. No paid model API key is used. Function usage counts toward hosting quotas.

POST JSON to /api/infer with draft and source as strings. Each must fit 1,600 characters and 254 content tokens. A successful response contains model, dimensions, cosine and role. For tests run Node 24, npm ci --ignore-scripts, node tools/cloud.mjs and node tests/cloud.js. The tests use a temporary local signing key and synthetic identities.

## Google sign-in

1. Select the owning project in [Google Auth Platform](https://console.cloud.google.com/auth/clients). Configure branding and audience as needed. Create a Web application client dedicated to this site.
2. Add https://opentour-clarity.vercel.app as an authorized JavaScript origin. The popup button uses a JavaScript callback. No client secret is used.
3. Set GOOGLE_CLIENT_ID in the [Vercel project](https://vercel.com/venkatsai2228-7655/opentour-clarity/settings/environment-variables) and redeploy. Only this public client ID is exposed to the browser. Use a separate registered origin for local tests.
4. Open Cloud comparison, choose Google and verify your account. The ID token stays in tab memory. Each authenticated request verifies the signature, issuer, audience, expiry and browser nonce. Sign out clears the form and nonce. Reloading requires signing in again.
5. New users get a student label. Optional CLARITY_ROLES maps verified Google subject IDs to teacher or administrator labels. These labels grant no access to private classroom records. Set CLARITY_REQUIRE_LOGIN=1 only after testing sign-in to disable guest inference. The separate [private history service](V2.md) has its own enrollment and storage.

Google references cover [client setup](https://developers.google.com/identity/gsi/web/guides/get-google-api-clientid) and [server validation](https://developers.google.com/identity/gsi/web/guides/verify-google-id-token).
