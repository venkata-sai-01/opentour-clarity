"""Inspect or prefetch only the requested model snapshots in the local HF cache."""
import argparse
import json
import shutil
import sys
from pathlib import Path

REGISTRY = {str(m["id"]):m for m in json.loads(
    (Path(__file__).resolve().parents[1]/"research-models.json").read_text("utf8"))}


def files_for(entries):
    # Avoid duplicate PyTorch, ONNX, GGUF, TensorFlow and Flax releases.
    paths = {e.rfilename:e.size for e in entries}
    groups = {p.rpartition('/')[0] for p in paths if p.endswith('.safetensors')}
    chosen = []
    for f,size in paths.items():
        folder,_,name=f.rpartition('/')
        if folder.split('/')[0].lower() in {'onnx','openvino','gguf','coreml','tflite','tf'}:
            continue
        if name.endswith('.bin') and (folder in groups or not name.startswith('pytorch_model')):
            continue
        if not name.endswith(('.safetensors','.bin','.py','.json','.txt','.vocab','.model','.tiktoken','.bpe')):
            continue
        if size is None:
            raise ValueError('Missing file size for '+name)
        chosen.append((f,size))
    if not any('/' not in f and f.endswith(('.bin','.safetensors')) for f,_ in chosen):
        raise ValueError('No supported root checkpoint. Check publisher instructions.')
    return chosen


def fetch(key,apply):
    from huggingface_hub import HfApi,constants,snapshot_download,try_to_load_from_cache
    model=REGISTRY[key]
    if key=='66':
        print('66 uses the LASER language-specific downloader. See docs/RESEARCH.md.')
        return
    repo,rev=model['repo'],model['revision']
    info=HfApi().model_info(repo,revision=rev,files_metadata=True)
    if info.sha!=rev:
        raise ValueError('Unexpected model revision.')
    if key=='30':
        required={'config.json','tokenizer.json','onnx/model_fp16.onnx'}
        files=[(e.rfilename,e.size) for e in info.siblings if e.rfilename in required]
        if len(files)!=len(required):
            raise ValueError('Missing ONNX assets.')
    else:
        files=files_for(info.siblings)
    cache=Path(constants.HF_HUB_CACHE)
    needed=sum(size for name,size in files if not isinstance(
        try_to_load_from_cache(repo,name,revision=rev),str))
    print(key,repo,model['license'],round(needed/1e9,3),'GB to download',
          '· publisher access required' if info.gated else '',flush=True)
    if not apply or not needed:
        return
    cache.mkdir(parents=True,exist_ok=True)
    if shutil.disk_usage(cache).free < needed+1024**3:
        raise ValueError('Insufficient free cache space. Leave at least 1 GiB for the system.')
    snapshot_download(repo_id=repo,revision=rev,allow_patterns=[name for name,_ in files],max_workers=2)
    for name,size in files:
        file=try_to_load_from_cache(repo,name,revision=rev)
        if not isinstance(file,str) or Path(file).stat().st_size!=size:
            raise ValueError('Incomplete cache entry for '+name)
    print(key,'verified file sizes')


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('ids',nargs='+',choices=[*REGISTRY,'private'])
    parser.add_argument('--download',action='store_true',help='Cache exact revisions without running custom code')
    args=parser.parse_args()
    ids=[k for k,v in REGISTRY.items() if v.get('weightMB') or k=='66'] if 'private' in args.ids else args.ids
    failures=0
    for key in dict.fromkeys(ids):
        try:
            fetch(key,args.download)
        except Exception as e:
            failures+=1
            print(key,type(e).__name__,str(e).splitlines()[0][:140],file=sys.stderr)
    sys.exit(bool(failures))
