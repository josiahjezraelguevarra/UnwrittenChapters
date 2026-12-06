#!/usr/bin/env python3
"""
Fetch live gallery metadata and cache real photos from
https://unwrittenchapters.website/api/galleries/h5z7z6ap into assets/photos/.
"""

import json
import os
import shutil
import struct
import sys
import urllib.error
import urllib.request
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent
ASSETS_DIR = BASE_DIR / "assets"
PHOTOS_DIR = ASSETS_DIR / "photos"
FALLBACK_DIR = BASE_DIR.parent / "public" / "photos"
MANIFEST_PATH = ASSETS_DIR / "gallery_manifest.json"

SLUG = "h5z7z6ap"
GALLERY_URL = f"https://unwrittenchapters.website/g/{SLUG}"
API_URL = f"https://unwrittenchapters.website/api/galleries/{SLUG}"
HEADERS = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36",
    "Accept": "application/json,image/*,*/*;q=0.8",
}


def fetch_bytes(url: str, timeout: int = 30) -> bytes:
    req = urllib.request.Request(url, headers=HEADERS)
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return resp.read()


def probe_image_size(path: Path) -> tuple[int, int]:
    """Read width and height from JPEG or PNG file headers without Pillow."""
    data = path.read_bytes()
    # PNG
    if data[:8] == b"\x89PNG\r\n\x1a\n" and len(data) >= 24:
        w, h = struct.unpack(">II", data[16:24])
        return int(w), int(h)
    # JPEG
    if data[:2] == b"\xff\xd8":
        idx = 2
        while idx + 4 < len(data):
            if data[idx] != 0xFF:
                idx += 1
                continue
            marker = data[idx + 1]
            if marker in (0xD8, 0xD9, 0x01) or (0xD0 <= marker <= 0xD7):
                idx += 2
                continue
            if idx + 4 > len(data):
                break
            seg_len = struct.unpack(">H", data[idx + 2 : idx + 4])[0]
            if marker in (0xC0, 0xC1, 0xC2, 0xC3, 0xC5, 0xC6, 0xC7, 0xC9, 0xCA, 0xCB, 0xCD, 0xCE, 0xCF):
                if idx + 9 <= len(data):
                    h, w = struct.unpack(">HH", data[idx + 5 : idx + 9])
                    return int(w), int(h)
            idx += 2 + seg_len
    return 960, 720


def select_diverse_items(items: list[dict], target_count: int = 14) -> list[dict]:
    """Keep opening photos visible in the live gallery plus evenly spaced highlights."""
    if len(items) <= target_count:
        return list(items)
    # Always include first 6 items (including pier, baby, lioness, red coast, misty forest, etc.)
    chosen_indices: list[int] = list(range(min(6, len(items))))
    remaining_slots = target_count - len(chosen_indices)
    pool_start = len(chosen_indices)
    pool_len = len(items) - pool_start
    if remaining_slots > 0 and pool_len > 0:
        step = pool_len / remaining_slots
        for i in range(remaining_slots):
            idx = min(len(items) - 1, int(pool_start + i * step))
            if idx not in chosen_indices:
                chosen_indices.append(idx)
    # Fill any gaps if rounding collided
    idx = 0
    while len(chosen_indices) < target_count and idx < len(items):
        if idx not in chosen_indices:
            chosen_indices.append(idx)
        idx += 1
    return [items[i] for i in chosen_indices]


def main() -> int:
    ASSETS_DIR.mkdir(parents=True, exist_ok=True)
    PHOTOS_DIR.mkdir(parents=True, exist_ok=True)

    print(f"Fetching live gallery metadata from {API_URL} ...")
    try:
        raw = fetch_bytes(API_URL, timeout=30)
        payload = json.loads(raw.decode("utf-8"))
    except (urllib.error.URLError, urllib.error.HTTPError, json.JSONDecodeError, TimeoutError) as exc:
        print(f"ERROR: Could not fetch gallery API ({exc})", file=sys.stderr)
        return 1

    gallery = payload.get("gallery") or {}
    items = [it for it in (payload.get("items") or []) if it.get("kind", "image") == "image"]
    if not gallery or not items:
        print("ERROR: Gallery payload missing gallery metadata or image items.", file=sys.stderr)
        return 1

    cover_id = gallery.get("coverFileId") or items[0]["id"]
    cover_item = next((it for it in items if it.get("id") == cover_id), items[0])

    # Download cover at w=1600
    cover_path = PHOTOS_DIR / "cover.jpg"
    cover_url = f"https://unwrittenchapters.website/api/media/{SLUG}/{cover_id}?variant=thumb&w=1600"
    if not cover_path.exists() or cover_path.stat().st_size < 5000:
        try:
            print(f"Downloading cover ({cover_item.get('name', cover_id)}) ...")
            cover_bytes = fetch_bytes(cover_url, timeout=35)
            if len(cover_bytes) < 5000:
                raise ValueError("Cover image too small")
            cover_path.write_bytes(cover_bytes)
        except Exception as exc:
            print(f"Warning: cover download failed ({exc}), checking fallback...")
            fallbacks = sorted(FALLBACK_DIR.glob("*-960.jpg"))
            if fallbacks:
                shutil.copy2(fallbacks[0], cover_path)
            else:
                print("ERROR: No cover fallback available.", file=sys.stderr)
                return 1

    cw, ch = probe_image_size(cover_path)

    selected = select_diverse_items(items, target_count=14)
    fallback_files = sorted(FALLBACK_DIR.glob("*-960.jpg"))
    manifest_photos: list[dict] = []

    for idx, item in enumerate(selected, start=1):
        file_id = item["id"]
        out_name = f"photo_{idx:02d}.jpg"
        out_path = PHOTOS_DIR / out_name
        media_url = f"https://unwrittenchapters.website/api/media/{SLUG}/{file_id}?variant=thumb&w=960"
        if not out_path.exists() or out_path.stat().st_size < 3000:
            try:
                print(f"  [{idx:02d}/{len(selected):02d}] Downloading {item.get('name', file_id)} ...")
                img_bytes = fetch_bytes(media_url, timeout=30)
                if len(img_bytes) < 3000:
                    raise ValueError("Downloaded image unexpectedly small")
                out_path.write_bytes(img_bytes)
            except Exception as exc:
                print(f"  Warning: failed {file_id} ({exc}), using fallback")
                if fallback_files:
                    shutil.copy2(fallback_files[(idx - 1) % len(fallback_files)], out_path)
                else:
                    shutil.copy2(cover_path, out_path)

        w, h = probe_image_size(out_path)
        if item.get("width") and item.get("height"):
            # Preserve exact aspect ratio if metadata provides it
            iw, ih = int(item["width"]), int(item["height"])
            if iw > 0 and ih > 0:
                w, h = iw, ih
        aspect = round(w / max(1, h), 4)
        manifest_photos.append(
            {
                "id": file_id,
                "file": f"assets/photos/{out_name}",
                "name": item.get("name") or f"photo_{idx:02d}.jpg",
                "width": w,
                "height": h,
                "aspect": aspect,
            }
        )

    manifest = {
        "slug": SLUG,
        "url": GALLERY_URL,
        "title": gallery.get("title") or "Unwritten Chapters",
        "description": gallery.get("description") or "",
        "itemCount": int(gallery.get("itemCount") or len(items)),
        "viewCount": int(gallery.get("viewCount") or 3),
        "cover": {
            "id": cover_id,
            "file": "assets/photos/cover.jpg",
            "name": cover_item.get("name") or "cover.jpg",
            "width": cw,
            "height": ch,
        },
        "photos": manifest_photos,
    }
    MANIFEST_PATH.write_text(json.dumps(manifest, indent=2), encoding="utf-8")
    print(f"Saved manifest -> {MANIFEST_PATH} ({len(manifest_photos)} photos, cover {cw}x{ch})")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
