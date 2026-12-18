"""NeuMF inference in NumPy, used by the web server.

Training still uses PyTorch (`src/models/neural_cf.py`). After training, the learned
weights are copied into this class, which computes exactly the same forward pass:

    GMF branch:  phi_gmf = p_u_gmf * q_i_gmf                     (element-wise product)
    MLP branch:  phi_mlp = MLP([p_u_mlp ; q_i_mlp])                (Linear -> ReLU per layer)
    output:      logit   = w^T [phi_gmf ; phi_mlp] + b,  score = sigmoid(logit)

Dropout is only active during training, so it does not appear here. Serving without
PyTorch saves several hundred MB of memory on the 512 MB server.
"""

from typing import Dict, List, Optional, Sequence

import numpy as np

from src.models.base_recommender import BaseRecommender


class NeuMFNumpy(BaseRecommender):
    def __init__(self, name: str = "Neural CF") -> None:
        super().__init__(name=name)
        self.user_to_idx: Dict[int, int] = {}
        self.item_to_idx: Dict[int, int] = {}
        self.weights: Dict[str, np.ndarray] = {}
        self.mlp_layers: List[tuple] = []  # [(W, b), ...] applied as relu(x @ W.T + b)

    @classmethod
    def from_torch(cls, model) -> "NeuMFNumpy":
        """Copy a fitted `NeuralCFRecommender` (PyTorch) into a NumPy model."""
        import torch.nn as nn

        out = cls(name=model.name)
        # carry over the bookkeeping kept by BaseRecommender and NeuralCF
        for key, value in vars(model).items():
            if key not in ("net", "optimizer", "name"):
                setattr(out, key, value)
        net = model.net.eval()
        w = {k: v.detach().cpu().numpy().astype(np.float32) for k, v in net.state_dict().items()}
        out.weights = {
            "user_gmf": w["user_embed_gmf.weight"], "item_gmf": w["item_embed_gmf.weight"],
            "user_mlp": w["user_embed_mlp.weight"], "item_mlp": w["item_embed_mlp.weight"],
            "out_w": w["affine_output.weight"], "out_b": w["affine_output.bias"],
        }
        out.mlp_layers = [
            (layer.weight.detach().cpu().numpy().astype(np.float32),
             layer.bias.detach().cpu().numpy().astype(np.float32))
            for layer in net.mlp if isinstance(layer, nn.Linear)
        ]
        return out

    def fit(self, train_df):  # pragma: no cover - training happens in neural_cf.py
        raise NotImplementedError("Train with NeuralCFRecommender, then convert with from_torch().")

    def _logits(self, u_idx: int, item_indices: np.ndarray) -> np.ndarray:
        w = self.weights
        phi_gmf = w["user_gmf"][u_idx] * w["item_gmf"][item_indices]
        x = np.concatenate([np.broadcast_to(w["user_mlp"][u_idx], (len(item_indices), w["user_mlp"].shape[1])),
                            w["item_mlp"][item_indices]], axis=1)
        for W, b in self.mlp_layers:
            x = np.maximum(x @ W.T + b, 0.0)
        fusion = np.concatenate([phi_gmf, x], axis=1)
        return (fusion @ w["out_w"].T + w["out_b"]).ravel()

    def predict(self, user_id: int, movie_id: int) -> float:
        u_idx = self.user_to_idx.get(user_id)
        i_idx = self.item_to_idx.get(movie_id)
        if u_idx is None or i_idx is None:
            return 0.5
        logit = float(self._logits(u_idx, np.array([i_idx]))[0])
        return float(1.0 / (1.0 + np.exp(-logit)))

    def recommend(self, user_id: int, top_n: int = 10,
                  candidate_items: Optional[Sequence[int]] = None) -> List[int]:
        if candidate_items is None:
            candidate_items = self._get_default_candidates(user_id)
        candidates = list(candidate_items)
        if not candidates:
            return []
        u_idx = self.user_to_idx.get(user_id)
        if u_idx is None:
            return [int(m) for m in candidates[:top_n]]
        known = [(c, self.item_to_idx[c]) for c in candidates if c in self.item_to_idx]
        scores = {c: -1e9 for c in candidates}
        if known:
            logits = self._logits(u_idx, np.array([i for _, i in known]))
            scores.update({c: float(s) for (c, _), s in zip(known, logits)})
        ranked = sorted(candidates, key=lambda m: (scores[m], -int(m)), reverse=True)
        return [int(m) for m in ranked[:top_n]]
