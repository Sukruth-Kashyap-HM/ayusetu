"""Shared ResNet-18 classifier & real Grad-CAM extractor for CT, Brain MRI, Skin, and Ultrasound."""

from __future__ import annotations

import numpy as np
import torch
import torch.nn as nn
import torchvision.models as tv_models


class MedicalResNet18(nn.Module):
    """Lightweight CNN backbone with interpretable layer4 Grad-CAM hook."""

    def __init__(self, num_classes: int, pretrained: bool = False) -> None:
        super().__init__()
        weights = tv_models.ResNet18_Weights.DEFAULT if pretrained else None
        self.backbone = tv_models.resnet18(weights=weights)
        in_features = self.backbone.fc.in_features
        self.backbone.fc = nn.Linear(in_features, num_classes)

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        return self.backbone(x)


def compute_resnet_gradcam(model: MedicalResNet18, x: torch.Tensor, class_idx: int) -> np.ndarray:
    """Compute real Grad-CAM attention map from ResNet-18 layer4 activations."""
    activations: list[torch.Tensor] = []
    gradients: list[torch.Tensor] = []

    target_layer = model.backbone.layer4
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
