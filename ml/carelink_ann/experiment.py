"""CareLink Throughput & Chunk-Size ANN vs Ridge vs Deterministic Baseline.

Uses non-identifying transfer telemetry (recent throughput, RTT, retries,
drop rate, payload MB) with a strict temporal split to evaluate whether a
lightweight PyTorch MLP improves throughput estimation over Ridge regression
and deterministic rules. Integrity verification remains strictly deterministic.
"""

from __future__ import annotations

import json
from pathlib import Path

import numpy as np
import torch
import torch.nn as nn
from sklearn.linear_model import Ridge
from sklearn.metrics import mean_absolute_error, root_mean_squared_error
from sklearn.preprocessing import StandardScaler


class ThroughputMLP(nn.Module):
    def __init__(self, in_dim: int = 5) -> None:
        super().__init__()
        self.net = nn.Sequential(
            nn.Linear(in_dim, 24),
            nn.ReLU(),
            nn.Linear(24, 12),
            nn.ReLU(),
            nn.Linear(12, 1),
        )

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        return self.net(x)


def recommend_chunk_kb(predicted_mbps: float) -> int:
    """Deterministic fallback policy mapping estimated Mbps -> chunk size KB."""
    if predicted_mbps < 1.0:
        return 128
    if predicted_mbps < 4.0:
        return 512
    return 1024


def generate_telemetry_series(n: int = 600, seed: int = 2026) -> tuple[np.ndarray, np.ndarray]:
    rng = np.random.default_rng(seed)
    prev_mbps = rng.uniform(0.3, 12.0, size=n)
    rtt_ms = rng.uniform(25.0, 420.0, size=n)
    retry_rate = rng.uniform(0.0, 0.35, size=n)
    drop_count = rng.integers(0, 6, size=n).astype(float)
    hour_norm = np.sin(np.linspace(0, 8 * np.pi, n))

    # Non-linear physical link throughput relation + observation noise
    next_mbps = np.clip(
        0.78 * prev_mbps
        - 0.008 * rtt_ms
        - 3.4 * (retry_rate**1.3)
        - 0.28 * drop_count
        + 0.45 * hour_norm
        + 1.6
        + rng.normal(0, 0.25, size=n),
        0.15,
        15.0,
    )
    X = np.column_stack([prev_mbps, rtt_ms, retry_rate, drop_count, hour_norm]).astype(np.float32)
    y = next_mbps.astype(np.float32)
    return X, y


def run_experiment() -> dict:
    torch.manual_seed(2026)
    X, y = generate_telemetry_series(600)

    # Strict temporal holdout (first 75% train, last 25% test)
    split = int(len(X) * 0.75)
    X_train, X_test = X[:split], X[split:]
    y_train, y_test = y[:split], y[split:]

    # 1. Deterministic baseline (last observed throughput)
    det_pred = X_test[:, 0]
    det_mae = float(mean_absolute_error(y_test, det_pred))
    det_rmse = float(root_mean_squared_error(y_test, det_pred))

    # 2. Traditional ML baseline (Ridge regression)
    scaler = StandardScaler()
    X_tr_s = scaler.fit_transform(X_train)
    X_te_s = scaler.transform(X_test)
    ridge = Ridge(alpha=1.0).fit(X_tr_s, y_train)
    ridge_pred = ridge.predict(X_te_s)
    ridge_mae = float(mean_absolute_error(y_test, ridge_pred))
    ridge_rmse = float(root_mean_squared_error(y_test, ridge_pred))

    # 3. PyTorch MLP
    mlp = ThroughputMLP(in_dim=X_train.shape[1])
    opt = torch.optim.Adam(mlp.parameters(), lr=0.01)
    loss_fn = nn.MSELoss()
    xt = torch.from_numpy(X_tr_s.astype(np.float32))
    yt = torch.from_numpy(y_train[:, None])

    mlp.train()
    for _ in range(180):
        opt.zero_grad()
        loss = loss_fn(mlp(xt), yt)
        loss.backward()
        opt.step()

    mlp.eval()
    with torch.no_grad():
        mlp_pred = mlp(torch.from_numpy(X_te_s.astype(np.float32))).squeeze(1).numpy()
    mlp_mae = float(mean_absolute_error(y_test, mlp_pred))
    mlp_rmse = float(root_mean_squared_error(y_test, mlp_pred))

    results = {
        "samples_train": len(X_train),
        "samples_test": len(X_test),
        "deterministic_baseline": {"mae_mbps": round(det_mae, 4), "rmse_mbps": round(det_rmse, 4)},
        "ridge_baseline": {"mae_mbps": round(ridge_mae, 4), "rmse_mbps": round(ridge_rmse, 4)},
        "pytorch_mlp": {"mae_mbps": round(mlp_mae, 4), "rmse_mbps": round(mlp_rmse, 4)},
    }
    out_path = Path(__file__).resolve().parent / "benchmark_results.json"
    out_path.write_text(json.dumps(results, indent=2), encoding="utf-8")
    print(json.dumps(results, indent=2))
    return results


if __name__ == "__main__":
    run_experiment()
