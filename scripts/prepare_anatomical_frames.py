"""Safe anatomical frame ZIP extractor and WebP sequence builder.

Validates paths against traversal, enforces per-entry and total uncompressed
size bounds (decompression-bomb guard), keeps original ZIP archives untouched,
and emits WebP frames + poster + manifest.json into apps/web/public/frames/.
"""

from __future__ import annotations

import json
import os
import zipfile
from pathlib import Path

from PIL import Image

ROOT = Path(r"e:\GAT HACKATHON")
OUT_BASE = ROOT / "apps" / "web" / "public" / "frames"

ARCHIVES = {
    "5c1a7e6d": {
        "zip": "gemini_generated_video_5c1a7e6d_frames.zip",
        "slug": "living-heart",
        "title": "Hyper-Realistic Living Heart & Exploded Anatomy",
        "step": 2,
        "max_width": 1280,
        "emit_hero": True,
    },
    "7a21b095": {
        "zip": "gemini_generated_video_7a21b095_frames.zip",
        "slug": "lungs-airflow",
        "title": "Lungs & Oxygen Airflow",
        "step": 2,
        "max_width": 1280,
        "emit_hero": False,
    },
    "9aa1c556": {
        "zip": "gemini_generated_video_9aa1c556_frames.zip",
        "slug": "anatomical-tree",
        "title": "Anatomical Vascular & Neural Tree",
        "step": 2,
        "max_width": 1280,
        "emit_hero": False,
    },
    "caf98067": {
        "zip": "gemini_generated_video_caf98067_frames.zip",
        "slug": "heart-blood",
        "title": "Heart & Blood Cell Flow",
        "step": 2,
        "max_width": 1280,
        "emit_hero": False,
    },
}

MAX_ENTRY_BYTES = 15 * 1024 * 1024
MAX_TOTAL_BYTES = 250 * 1024 * 1024


def validate_zip(zf: zipfile.ZipFile) -> list[zipfile.ZipInfo]:
    total = 0
    safe_entries: list[zipfile.ZipInfo] = []
    for info in zf.infolist():
        name = info.filename
        if name.startswith("/") or name.startswith("\\") or ":" in name or ".." in Path(name).parts:
            raise ValueError(f"Unsafe archive path detected: {name}")
        if info.file_size > MAX_ENTRY_BYTES:
            raise ValueError(f"Archive entry too large ({info.file_size} bytes): {name}")
        total += info.file_size
        if total > MAX_TOTAL_BYTES:
            raise ValueError(f"Archive uncompressed size exceeds limit: {total}")
        if not info.is_dir() and name.lower().endswith((".png", ".jpg", ".jpeg", ".webp")):
            safe_entries.append(info)
    safe_entries.sort(key=lambda x: x.filename)
    return safe_entries


def process_archive(cfg: dict) -> dict:
    zp = ROOT / cfg["zip"]
    out_dir = OUT_BASE / cfg["slug"]
    out_dir.mkdir(parents=True, exist_ok=True)

    with zipfile.ZipFile(zp, "r") as zf:
        entries = validate_zip(zf)
        selected = entries[:: cfg["step"]]
        if entries[-1] not in selected:
            selected.append(entries[-1])

        frames: list[str] = []
        width = 0
        height = 0
        for idx, info in enumerate(selected):
            with zf.open(info, "r") as fp:
                im = Image.open(fp).convert("RGB")
                w, h = im.size
                if w > cfg["max_width"]:
                    nh = int(h * cfg["max_width"] / w)
                    im = im.resize((cfg["max_width"], nh), Image.Resampling.LANCZOS)
                width, height = im.size
                fname = f"frame_{idx:03d}.webp"
                im.save(out_dir / fname, "WEBP", quality=82, method=4)
                frames.append(f"/frames/{cfg['slug']}/{fname}")

                if idx == 0:
                    im.save(out_dir / "poster.webp", "WEBP", quality=84, method=4)
                if cfg.get("emit_hero") and idx == 0:
                    im.save(out_dir / "hero.webp", "WEBP", quality=88, method=5)

    manifest = {
        "slug": cfg["slug"],
        "title": cfg["title"],
        "sourceArchive": cfg["zip"],
        "sourceFrameCount": len(entries),
        "frameCount": len(frames),
        "width": width,
        "height": height,
        "poster": f"/frames/{cfg['slug']}/poster.webp",
        "frames": frames,
    }
    (out_dir / "manifest.json").write_text(json.dumps(manifest, indent=2), encoding="utf-8")
    total_kb = sum((out_dir / f"frame_{i:03d}.webp").stat().st_size for i in range(len(frames))) // 1024
    print(f"{cfg['slug']}: {len(frames)} WebP frames ({width}x{height}), {total_kb} KB total")
    return manifest


def main() -> None:
    OUT_BASE.mkdir(parents=True, exist_ok=True)
    summary = {}
    for key, cfg in ARCHIVES.items():
        summary[cfg["slug"]] = process_archive(cfg)
    (OUT_BASE / "index.json").write_text(json.dumps(summary, indent=2), encoding="utf-8")


if __name__ == "__main__":
    main()
