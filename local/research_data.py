"""Convert authorized local JSONL records. Never fetch a corpus or treat claims as verified facts."""
import argparse
import gzip
import json
from pathlib import Path

KINDS=("jfleg","scifact","fever","s2orc","arxiv")


def convert(kind,row):
    if kind=="jfleg":
        corrections=row["corrections"]
        if not isinstance(corrections,list) or not corrections or not all(isinstance(c,str) and c.strip() for c in corrections):
            raise ValueError("Expected a list of fluency references.")
        return {"input":row["sentence"],"references":corrections}
    if kind in ("scifact","fever") and "claim" in row:
        return {"dataset":kind,"id":row.get("id"),"claim":row["claim"],"label":row.get("label"),
                "evidence":row.get("evidence"),"cited_doc_ids":row.get("cited_doc_ids",[])}
    if kind=="fever":
        title,body=row["id"],row["text"]
    else:
        meta=row.get("metadata") or {}
        title=row.get("title") or meta.get("title")
        abstract=row.get("abstract") or meta.get("abstract")
        if isinstance(abstract,list):
            abstract=" ".join(s if isinstance(s,str) else s["text"] for s in abstract)
        content=row.get("content") or {}
        body=(content.get("text") if isinstance(content,dict) else None) or abstract
        if kind=="s2orc" and row.get("body_text"):
            body="\n".join(part["text"] for part in row["body_text"])
        if not title and row.get("corpusid"):
            title="S2ORC "+str(row["corpusid"])
    if not title or not isinstance(body,str) or not body.strip() or len(body)>250000:
        raise ValueError("Missing title or body, or source exceeds 250,000 characters. Split long records.")
    url="https://arxiv.org/abs/"+str(row["id"]) if kind=="arxiv" else ""
    return dict(lang=row.get("lang","en"),title=str(title),body=body,kind="web" if kind=="fever" else "paper",url=url)


def transform(kind,source,target,limit):
    if limit<=0:
        raise ValueError("Choose a positive row limit.")
    opener=gzip.open if source.suffix==".gz" else open
    with opener(source,"rt",encoding="utf8") as f, target.open("x",encoding="utf8") as out:
        out.write("[")
        category=None
        for i,line in enumerate(f):
            if i>=limit:
                break
            result=convert(kind,json.loads(line))
            library="body" in result
            if category is not None and library!=category:
                raise ValueError("Separate claim records from library documents.")
            category=library
            if i:
                out.write(",\n")
            json.dump(result,out,ensure_ascii=False)
        out.write("]")
    print("Library documents" if category else "Evaluation records only")


if __name__=="__main__":
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("kind",choices=KINDS)
    parser.add_argument("source",type=Path)
    parser.add_argument("target",type=Path)
    parser.add_argument("--limit",type=int,default=1000)
    args=parser.parse_args()
    transform(args.kind,args.source,args.target,args.limit)
