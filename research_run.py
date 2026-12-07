"""Create traceable, immutable-by-default research run outputs."""
import hashlib
import json
import sys
from importlib.metadata import version
from pathlib import Path

ROOT = Path(__file__).resolve().parent


def start_run(destination, task, inputs):
    paths = [Path(path).resolve() for path in inputs]
    metadata = {
        'task': task,
        'split': {'fit': 1, 'selection_and_interval_calibration': 2, 'held_out': 3},
        'python': sys.version.split()[0],
        'packages': {name: version(name) for name in ('numpy', 'pandas', 'scipy', 'scikit-learn')},
        'inputs': {
            path.name: hashlib.sha256(path.read_bytes()).hexdigest() for path in paths
        },
        'filters': 'See train.py and README.md for distance, race difficulty, mileage and domain restrictions.',
    }
    output = Path(destination)
    output.mkdir(parents=True, exist_ok=False)
    (output / 'run.json').write_text(json.dumps(metadata, indent=2) + '\n')
    return output
