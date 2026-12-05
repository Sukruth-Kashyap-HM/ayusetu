"""Chest X-ray DenseNet-121 classifier and real Grad-CAM activation extractor.

Safety note: Outputs are research findings only. Grad-CAM visualizes model
activations and does not prove clinical correctness.
"""

from __future__ import annotations

import numpy as np
import torch
import torch.nn as nn
import torchvision.models as tv_models


class ChestXrayDenseNet(nn.Module):
    def __init__(self, num_classes: int = 2, pretrained: bool = False) -> None:
        super().__init__()
        weights = tv_models.DenseNet121_Weights.DEFAULT if pretrained else None
        self.backbone = tv_models.densenet121(weights=weights)
        in_features = self.backbone.classifier.in_features
        self.backbone.classifier = nn.Linear(in_features, num_classes)

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        return self.backbone(x)


def compute_gradcam(model: ChestXrayDenseNet, x: torch.Tensor, class_idx: int) -> np.ndarray:
    """Compute real Grad-CAM heatmap from features.denseblock4 activations."""
    activations: list[torch.Tensor] = []
    gradients: list[torch.Tensor] = []

    target_layer = model.backbone.features.denseblock4
    h1 = target_layer.register_forward_hook(lambda _m, _i, out: activations.append(out))
    h2 = target_layer.register_full_backward_hook(lambda _m, _gi, go: gradients.append(go[0]))

    try:
        model.zero_grad()
        logits = model(x)
        score = logits[:, class_idx].sum()
        score.backward()

        act = activations[0][0]
        grad = gradients[0][0]
        weights = grad.mean(dim=(1, 2), keepdim=True)
        cam = torch.relu((weights * act).sum(dim=0))
        cam_np = cam.detach().cpu().numpy()
        if cam_np.max() > 0:
            cam_np = cam_np / cam_np.max()
        return cam_np.astype(np.float32)
    finally:
        h1.remove()
        h2.remove()
