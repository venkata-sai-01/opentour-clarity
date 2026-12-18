"""Support an offline installation with one subdirectory per checkpoint."""
import os
from pathlib import Path


def checkpoint(name):
    directory=os.getenv('CLARITY_MODELS')
    if not directory:
        return name
    folder=Path(directory)/name.split('/')[-1]
    if not (folder/'config.json').is_file():
        raise ValueError('Missing installed model '+name)
    return str(folder.resolve())
