"""Fit logistic heads on frozen ONNX features. Inputs are never deployed."""
from pathlib import Path
import sys
import json
import numpy as np
from sklearn.linear_model import LogisticRegression
from sklearn.preprocessing import StandardScaler
from sklearn.metrics import confusion_matrix, balanced_accuracy_score

PIN = "4f78105c72e7edd3b619b3b44abac1e6f8bdb42211f22e43191d4dae889e1968"


def fit(data):
    x = np.array(data["matrix"])
    if data["source"] != PIN or x.shape[0] != 600 or not np.isfinite(x).all():
        raise ValueError("Expected 300 matched pairs from pinned HC3 wiki_csai")
    y = np.tile([0, 1], 300)
    n = 480
    scale = StandardScaler().fit(x[:n])
    model = LogisticRegression(C=.08, max_iter=1000).fit(scale.transform(x[:n]), y[:n])
    weights = model.coef_[0]/scale.scale_
    bias = model.intercept_[0]-weights@scale.mean_
    w = np.round(weights, 9)
    predicted = ((x[n:]@w+bias) >= 0).astype(int)
    tn, fp, fn, tp = confusion_matrix(y[n:], predicted).ravel().tolist()
    return dict(repo=data["repo"], revision=data["revision"], weights=w.tolist(), bias=float(bias),
                validation=dict(tn=tn, fp=fp, fn=fn, tp=tp, balancedAccuracy=round(float(
                    balanced_accuracy_score(y[n:], predicted)), 4)))


if __name__ == "__main__":
    heads = {}
    for path in sys.argv[1:]:
        data = json.loads(Path(path).read_text())
        heads[data["key"]] = head = fit(data)
        print(data["key"], head["validation"])
    if set(heads) != {"92","93","94","95"}:
        raise ValueError("Provide all four feature matrices")
    Path("writing-heads.json").write_text(json.dumps(heads, separators=(",", ":"))+"\n")
