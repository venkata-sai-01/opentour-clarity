"""Opt-in research runners. Only registry keys, never user-supplied repo IDs."""
import json
import os
from functools import lru_cache
from pathlib import Path

import numpy as np
from model_paths import checkpoint

ROOT = Path(__file__).resolve().parents[1]
MODELS = {str(r["id"]): r for r in json.loads((ROOT/"research-models.json").read_text("utf8"))}
ENCODERS = {k: v["repo"] for k,v in MODELS.items() if v["task"] in ("embed","laser")}


def spec(key):
    m = MODELS.get(key)
    if not m:
        raise ValueError("Unknown model number.")
    remote = bool(m.get("customCode"))
    if remote and key not in os.getenv("CLARITY_REVIEWED_CODE","").split(","):
        raise ValueError("This checkpoint needs custom Python code. Review its pinned code before enabling ID "+key+".")
    return checkpoint(m["repo"]), dict(revision=m["revision"], trust_remote_code=remote)


@lru_cache(maxsize=1)
def load(key):
    if key == "66":
        from laser_encoders import LaserEncoderPipeline
        lang = os.getenv("CLARITY_LASER_LANGUAGE")
        if not lang:
            raise ValueError("Set CLARITY_LASER_LANGUAGE to a LASER3 language first.")
        return None, LaserEncoderPipeline(lang=lang)
    repo,opts = spec(key)
    from transformers import AutoModel, AutoTokenizer, AutoModelForCausalLM, AutoModelForSeq2SeqLM
    if key in ("32","34","69","70","71"):
        from sentence_transformers import SentenceTransformer
        return None, SentenceTransformer(repo, **opts, model_kwargs={"weights_only":True})
    task = MODELS[key]["task"]
    tok = AutoTokenizer.from_pretrained(repo, **opts)
    if key == "229":
        from gector.modeling import GECToR
        return tok,GECToR.from_pretrained(repo, **opts, use_safetensors=True).eval()
    cls = {"edit":AutoModelForSeq2SeqLM, "translate":AutoModelForSeq2SeqLM,
           "summarize":AutoModelForSeq2SeqLM, "language":AutoModelForCausalLM}.get(task,AutoModel)
    model = cls.from_pretrained(repo, **opts, weights_only=True, dtype="auto").eval()
    return tok,model.to(os.getenv("CLARITY_DEVICE","cpu"))


def normalize(array):
    x = np.asarray(array,dtype=np.float32)
    norms = np.linalg.norm(x, axis=1, keepdims=True)
    if not np.isfinite(x).all() or (norms==0).any():
        raise ValueError("Invalid embeddings.")
    return x/norms


def embed(key,values,query):
    if key not in ENCODERS:
        raise ValueError("Choose an embedding model.")
    tok,model = load(key)
    instruction = "Instruct: Retrieve passages discussing the same claim.\nQuery: " if query else ""
    if key=="66":
        return normalize(model.encode_sentences(values))
    if key=="35":
        return normalize(model.encode(values,instruction=instruction,max_length=512).detach().cpu().float().numpy())
    if key=="30":
        return normalize(model.encode(values, task="retrieval.query" if query else "retrieval.passage"))
    if tok is None:
        options={}
        if key=="32":
            options["prompt_name"]="query" if query else "document"
        if key=="34" and query:
            options["prompt_name"]="s2p_query"
        return normalize(model.encode(values,batch_size=4,**options))
    import torch
    prefix=""
    last=key in {"20","21","22","23","24"}
    if last:
        prefix=instruction
        tok.padding_side="left"
        if tok.pad_token_id is None:
            tok.pad_token=tok.eos_token
    elif key in ("27","28"):
        prefix="search_query: " if query else "search_document: "
    elif key=="33" and query:
        prefix="Represent this sentence for searching relevant passages: "
    rows=[]
    with torch.inference_mode():
        for start in range(0,len(values),4):
            texts=[prefix+s for s in values[start:start+4]]
            inputs=tok(texts,padding=True,truncation=True,max_length=512,return_tensors="pt").to(model.device)
            encoder=model.get_encoder() if key=="67" else model
            out=encoder(**inputs)
            hidden=out.last_hidden_state.float()
            if last:
                vector=hidden[:,-1]
            elif key in ("31","33"):
                vector=hidden[:,0]
            elif key in ("50","51"):
                vector=out.pooler_output
            else:
                mask=inputs.attention_mask.unsqueeze(-1)
                vector=(hidden*mask).sum(1)/mask.sum(1)
                if key=="28":
                    vector=torch.nn.functional.layer_norm(vector,(vector.shape[-1],))
            rows.append(vector.cpu().numpy())
    return normalize(np.concatenate(rows))


def generate(key,text,source=None):
    import torch
    tok,model=load(key)
    options={}
    processor=None
    if key=="229":
        from gector.predict import predict,load_verb_dict
        enc,dec=load_verb_dict(os.environ["CLARITY_VERBS"])
        return next(iter(predict(model,tok,[text],enc,dec,keep_confidence=0.0,
                                 min_error_prob=0.0,n_iteration=5,batch_size=1)))
    if key in ("68","72","73"):
        tok.src_lang=source
        target={"68":"en_XX","72":"eng_Latn","73":"en"}[key]
        forced=tok.get_lang_id(target) if key=="73" else tok.convert_tokens_to_ids(target)
        if forced is None or forced==tok.unk_token_id:
            raise ValueError("English target token unavailable.")
        options["forced_bos_token_id"]=forced
    elif key=="74":
        from IndicTransToolkit import IndicProcessor
        processor=IndicProcessor(inference=True)
        text=processor.preprocess_batch([text],src_lang=source,tgt_lang="eng_Latn")[0]
    else:
        prefix={"53":"summarize: ","54":"Correct the grammar of this sentence: ",
                "228":"Improve the clarity of this academic sentence without changing its meaning: ",
                "230":"grammar: ","235":"paraphrase: "}.get(key,"")
        if key in ("232","233","234"):
            prefix="Make this text more fluent: "
        text=prefix+text
    inputs=tok(text,return_tensors="pt").to(model.device)
    if inputs.input_ids.shape[1]>480:
        raise ValueError("Split this passage into shorter sections.")
    with torch.inference_mode():
        ids=model.generate(**inputs,**options,max_new_tokens=512,do_sample=False)
    if ids.shape[1]>=513:
        raise ValueError("Output reached length limit.")
    result=tok.batch_decode(ids,skip_special_tokens=True)
    if processor:
        result=processor.postprocess_batch(result,lang="eng_Latn")
    return result[0].strip()


def revise(key,text):
    if MODELS.get(key,{}).get("task")!="edit" or not isinstance(text,str) or not 1<=len(text.strip())<=900:
        raise ValueError("Choose an editing model and use 1–900 characters.")
    return generate(key,text)


def run(key,text,source):
    task=MODELS[key]["task"]
    if task=="edit":
        return {"suggestion":revise(key,text)}
    if task=="classifier":
        raise ValueError("Train first with train_research.py, then use AI writing in the private service.")
    if task=="language":
        import torch
        tok,model=load(key)
        tokens=tok(text,return_tensors="pt").input_ids.to(model.device)
        if not 2<=tokens.shape[1]<=512:
            raise ValueError("Use 2–512 tokens.")
        with torch.inference_mode():
            return {"mean_token_loss":float(model(input_ids=tokens,labels=tokens).loss)}
    if task=="translate" and not source:
        raise ValueError("Provide the checkpoint's source language code via --source.")
    if task in ("summarize","translate"):
        return {task:generate(key,text,source)}
    a,b = text.split("\n---\n",1)
    return {"cosine":float(embed(key,[a],True)[0] @ embed(key,[b],False)[0])}


if __name__=="__main__":
    import argparse
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("model",choices=list(MODELS))
    parser.add_argument("file",type=Path)
    parser.add_argument("--source")
    args=parser.parse_args()
    print(json.dumps(run(args.model,args.file.read_text("utf8").strip(),args.source),ensure_ascii=False))
