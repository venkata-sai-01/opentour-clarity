"""Run one catalog checkpoint on a trusted workstation or notebook runtime."""
import importlib.util
import os
import shutil
from pathlib import Path

import research_models as rm

# Loading just one checkpoint still needs room for activations and the runtime.
# These estimates are not hardware guarantees. Use decimal GB throughout.
# Approximate parameter counts in billions. File sizes also depend on storage precision.
LARGE = {'20':1.5,'21':7.6,'23':4,'24':8,'211':2.7,'212':7,'228':11,'233':3,'234':11}
SOURCES = {'68':'es_XX','72':'spa_Latn','73':'es','74':'hin_Deva'}


def sample(key):
    task = rm.MODELS[key]['task']
    if key == '216':
        return 'CCO\n---\nCCCO'
    if task in ('embed','laser'):
        return 'Trees provide shade in public spaces.\n---\nTrees give shade beside urban roads.'
    if task == 'edit':
        return 'This are a test.'
    if task == 'translate':
        return 'आज मौसम अच्छा है।' if key=='74' else 'La casa es grande y tiene un jardín.'
    return ('The study examined how trees affect street temperatures. '
            'The team measured temperatures at noon. Shaded streets were cooler.')


def estimate(key, mode):
    model = rm.MODELS[key]
    if mode not in ('cpu','cuda','4bit'):
        raise ValueError('Choose cpu, cuda or 4bit.')
    if mode == '4bit' and key not in LARGE:
        raise ValueError('4bit is unavailable for this model. Use cpu or cuda.')
    mb = model.get('weightMB')
    if not mb:
        return None
    # Quantization takes place after download. Reserve extra memory for non-linear layers.
    if mode=='4bit':
        return round(LARGE[key] * 0.95 + 3, 2)
    return round(mb/1000 * 1.25 + 1.5, 2)


def check(key, mode):
    try:
        import psutil
        import torch
    except ImportError as exc:
        raise ValueError('Install local/models.txt before checking device resources.') from exc
    if key not in rm.MODELS or rm.MODELS[key]['task']=='classifier':
        raise ValueError('Select a listed research model.')
    m = rm.MODELS[key]
    need = estimate(key, mode)
    if mode!='cpu' and key in ('30','66','229'):
        raise ValueError('Choose CPU here. The external toolkit manages its device.')
    if mode!='cpu' and not torch.cuda.is_available():
        raise ValueError('No CUDA device detected. Choose CPU or connect a GPU runtime.')
    if mode=='4bit' and any(importlib.util.find_spec(p) is None for p in ['accelerate','bitsandbytes']):
        raise ValueError('Install the optional GPU dependencies in local/gpu.txt.')
    if key=='30' and not importlib.util.find_spec('onnxruntime'):
        raise ValueError('Install the ONNX runtime from local/models.txt.')
    if key=='66':
        if not os.getenv('CLARITY_LASER_LANGUAGE') or not importlib.util.find_spec('laser_encoders'):
            raise ValueError('Install LASER and set CLARITY_LASER_LANGUAGE. See the private setup guide.')
        return 'LASER selects weights by language. Check the toolkit settings and disk space.'
    if key=='229' and (not importlib.util.find_spec('gector') or not Path(os.getenv('CLARITY_VERBS','')).is_file()):
        raise ValueError('Install GECToR and set CLARITY_VERBS to its verb vocabulary file.')
    if key=='74' and not importlib.util.find_spec('IndicTransToolkit'):
        raise ValueError('Install IndicTransToolkit and review the pinned model code.')
    rm.spec(key)
    available = (psutil.virtual_memory().available if mode=='cpu' else torch.cuda.mem_get_info()[0])/1e9
    if available < need:
        raise ValueError(f'Estimated memory needed {need} GB. Only {available:.1f} GB free. Choose a smaller model or a larger runtime.')
    offline = os.getenv('CLARITY_MODELS')
    storage='local files'
    if not offline:
        from huggingface_hub import constants, try_to_load_from_cache, get_token
        cache = Path(constants.HF_HUB_CACHE)
        cache.mkdir(parents=True,exist_ok=True)
        free = shutil.disk_usage(cache).free/1e9
        storage=f'{free:.1f} GB free on disk'
        cached = any(isinstance(try_to_load_from_cache(m['repo'],name,revision=m['revision']),str)
                     for name in (('onnx/model_fp16.onnx',) if key=='30' else ('model.safetensors','pytorch_model.bin')))
        if not cached and m.get('gated') and not get_token():
            raise ValueError('Publisher authorization and a local Hugging Face login are required.')
        if not cached and free < m['weightMB']/1000+1:
            raise ValueError('Insufficient cache space for the original weights and 1 GB reserve. Choose a smaller model.')
    return f'{mode} · {available:.1f} GB available · ~{need} GB estimated working memory · {storage}'


def execute(key, text, source=None, mode='cpu'):
    if key not in rm.MODELS or not isinstance(text,str) or not 1<=len(text.strip())<=5000:
        raise ValueError('Select a model and enter 1–5,000 characters.')
    text = text.strip()
    task = rm.MODELS[key]['task']
    if task in ('embed','laser'):
        pair=text.split('\n---\n')
        if len(pair)!=2 or not all(v.strip() for v in pair):
            raise ValueError('Separate two nonempty passages with --- on its own line.')
    if task=='translate' and (not isinstance(source,str) or not source.strip()):
        raise ValueError('Enter a source language code.')
    if task=='edit' and len(text)>900:
        raise ValueError('Use at most 900 characters for revision.')
    rm.unload()
    check(key,mode)
    before={n:os.getenv(n) for n in ('CLARITY_DEVICE','CLARITY_4BIT')}
    try:
        os.environ['CLARITY_DEVICE']='cpu' if mode=='cpu' else 'cuda'
        os.environ['CLARITY_4BIT']='1' if mode=='4bit' else '0'
        return rm.run(key,text,source)
    finally:
        rm.unload()
        for n,value in before.items():
            if value is None:
                os.environ.pop(n,None)
            else:
                os.environ[n]=value


if __name__ == '__main__':
    import argparse
    import json
    import sys
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('model',choices=list(rm.MODELS))
    parser.add_argument('--mode',choices=['cpu','cuda','4bit'],default='cpu')
    parser.add_argument('--source')
    parser.add_argument('--check',action='store_true',help='Check resources without loading weights')
    parser.add_argument('--stdin',action='store_true',help='Use standard input instead of a synthetic example')
    args=parser.parse_args()
    if args.check:
        print(check(args.model,args.mode))
    else:
        text=sys.stdin.read(5001) if args.stdin else sample(args.model)
        print(json.dumps(execute(args.model,text,args.source or SOURCES.get(args.model),args.mode),
                         ensure_ascii=False,allow_nan=False))
