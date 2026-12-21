"""Private CUDA encoder for registered clients behind a TLS reverse proxy."""
from fastapi import FastAPI, Header, HTTPException
from pydantic import BaseModel, Field
from functools import lru_cache
import os, secrets, threading

app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None)
slot = threading.Lock()

class Pair(BaseModel):
    draft: str = Field(min_length=1, max_length=1600)
    source: str = Field(min_length=1, max_length=1600)

@lru_cache(maxsize=1)
def encoder():
    import torch
    from sentence_transformers import SentenceTransformer
    if not torch.cuda.is_available():
        raise RuntimeError("CUDA unavailable")
    # Supply a local copy of BAAI/bge-m3 with safetensors.
    return SentenceTransformer(os.environ["BGE_PATH"], device="cuda", local_files_only=True,
        trust_remote_code=False, model_kwargs={"use_safetensors":True, "torch_dtype":torch.float16})

@app.post("/compare")
def compare(pair: Pair, authorization: str = Header(default="")):
    key=os.environ.get("GPU_TOKEN","")
    if len(key)<32 or not secrets.compare_digest(authorization.encode(),("Bearer "+key).encode()):
        raise HTTPException(401,"Private endpoint")
    if not slot.acquire(blocking=False):
        raise HTTPException(429,"Busy")
    try:
        a,b=encoder().encode([pair.draft,pair.source],normalize_embeddings=True,show_progress_bar=False)
        return dict(cosine=float(a@b),dimensions=len(a),model="BGE-M3",device="cuda")
    except Exception:
        raise HTTPException(503,"GPU model unavailable") from None
    finally:
        slot.release()
