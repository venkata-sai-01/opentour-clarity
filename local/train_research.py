"""Fine-tune one authorship classifier on a documented, consented train/test split."""
import argparse
import json
import os
import random
from pathlib import Path
from research_models import MODELS, spec
from server import DATA, model_name


def validate(rows,lang):
    groups,seen,parts={},set(),{"train":[],"test":[]}
    for row in rows:
        split,group,label=row["split"],row["group"],row["label"]
        canonical=" ".join(row["text"].casefold().split())
        if (not group or row["lang"]!=lang or label not in (0,1) or split not in parts
                or len(canonical)<400 or len(row["text"])>800):
            raise ValueError("Use labeled, grouped 400–800 character examples in the selected language.")
        if canonical in seen or groups.setdefault(group,split)!=split:
            raise ValueError("Duplicate or group leakage across splits.")
        parts[split].append(row)
        seen.add(canonical)
    for part in parts.values():
        if min(sum(r["label"]==label for r in part) for label in (0,1))<20:
            raise ValueError("At least 20 examples per label in each split required for a smoke test.")
    return parts["train"],parts["test"]


def train(key,lang,rows):
    import torch
    from transformers import AutoModelForSequenceClassification, AutoTokenizer, set_seed
    from sklearn.metrics import balanced_accuracy_score, confusion_matrix
    if MODELS[key]["task"]!="classifier":
        raise ValueError("Expected a classifier base.")
    folder=DATA/"classifiers"/model_name(lang,False).removesuffix(".json")
    if folder.exists():
        raise FileExistsError("Archive the existing classifier before replacing it.")
    train_rows,test_rows=validate(rows,lang)
    set_seed(42)
    name,options=spec(key)
    tok=AutoTokenizer.from_pretrained(name,**options)
    model=AutoModelForSequenceClassification.from_pretrained(
        name,**options,weights_only=True,num_labels=2,id2label={0:"HUMAN",1:"AI"},
        label2id={"HUMAN":0,"AI":1})
    model.to(os.getenv("CLARITY_DEVICE","cpu"))
    optimizer=torch.optim.AdamW(model.parameters(),lr=2e-5)
    def batch(rows):
        inputs=tok([r["text"] for r in rows],padding=True,return_tensors="pt")
        if inputs.input_ids.shape[1]>512:
            raise ValueError("Text exceeds 512 tokens.")
        return inputs.to(model.device)
    model.train()
    random.shuffle(train_rows)
    for start in range(0,len(train_rows),4):
        examples=train_rows[start:start+4]
        optimizer.zero_grad()
        labels=torch.tensor([r["label"] for r in examples],device=model.device)
        loss=model(**batch(examples),labels=labels).loss
        loss.backward()
        torch.nn.utils.clip_grad_norm_(model.parameters(),1.0)
        optimizer.step()
    model.eval()
    predicted=[]
    with torch.inference_mode():
        for start in range(0,len(test_rows),4):
            predicted.extend(model(**batch(test_rows[start:start+4])).logits.argmax(1).tolist())
    labels=[r["label"] for r in test_rows]
    score=balanced_accuracy_score(labels,predicted)
    report=dict(base=key,balanced_accuracy=float(score),confusion_matrix=confusion_matrix(labels,predicted).tolist())
    print(report)
    if not score>.5:
        raise ValueError("No improvement over chance. Classifier not saved.")
    folder.mkdir(parents=True,mode=0o700)
    model.save_pretrained(folder,safe_serialization=True)
    tok.save_pretrained(folder)
    (folder/"validation.json").write_text(json.dumps(report),"utf8")


if __name__=="__main__":
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("model",choices=["92","93","94","95"])
    parser.add_argument("language")
    parser.add_argument("file",type=Path)
    args=parser.parse_args()
    train(args.model,args.language,json.loads(args.file.read_text("utf8")))
