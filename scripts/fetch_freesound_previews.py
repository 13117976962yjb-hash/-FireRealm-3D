#!/usr/bin/env python3
"""Fetch a small, allow-listed set of CC0 Freesound HQ OGG previews.

The API token is read only from FREESOUND_API_KEY. It is never written to disk
or printed. Files are placed in artifacts/freesound-previews for manual review;
this script never modifies production assets.
"""
from __future__ import annotations

import hashlib
import json
import os
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

API_ROOT = "https://freesound.org/apiv2"
ALLOWED_HOSTS = {"freesound.org", "cdn.freesound.org"}
MAX_BYTES = 30 * 1024 * 1024
OUTPUT = Path("artifacts/freesound-previews")
SOUNDS = (
    {
        "id": 409055,
        "name_contains": "firework display",
        "username": "mike_stranks",
        "filename": "409055-firework-display.ogg",
        "source": "https://freesound.org/people/mike_stranks/sounds/409055/",
    },
    {
        "id": 422079,
        "name_contains": "single firework",
        "username": "johnnyguitar01",
        "filename": "422079-single-firework.ogg",
        "source": "https://freesound.org/people/johnnyguitar01/sounds/422079/",
    },
    {
        "id": 840511,
        "name_contains": "rocket launch",
        "username": "qubodup",
        "filename": "840511-rocket-launch.ogg",
        "source": "https://freesound.org/people/qubodup/sounds/840511/",
    },
    {
        "id": 347163,
        "name_contains": "firework single rocket #1",
        "username": "Kinoton",
        "filename": "347163-firework-single-rocket-1.ogg",
        "source": "https://freesound.org/people/Kinoton/sounds/347163/",
    },
    {
        "id": 336008,
        "name_contains": "whistle and explosion single_firework",
        "username": "Rudmer_Rotteveel",
        "filename": "336008-whistle-and-explosion.ogg",
        "source": "https://freesound.org/people/Rudmer_Rotteveel/sounds/336008/",
    },
    {
        "id": 750682,
        "name_contains": "firework crackle",
        "username": "LukaCafuka",
        "filename": "750682-firework-crackle.ogg",
        "source": "https://freesound.org/people/LukaCafuka/sounds/750682/",
    },
)


class SafeRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        parsed = urllib.parse.urlparse(newurl)
        if parsed.scheme != "https" or parsed.hostname not in ALLOWED_HOSTS:
            raise RuntimeError("Blocked redirect to an untrusted audio host.")
        return super().redirect_request(req, fp, code, msg, headers, newurl)


OPENER = urllib.request.build_opener(SafeRedirect)


def checked_url(url: str) -> None:
    parsed = urllib.parse.urlparse(url)
    if parsed.scheme != "https" or parsed.hostname not in ALLOWED_HOSTS:
        raise RuntimeError("Freesound returned an unexpected preview host.")


def open_with_retry(req: urllib.request.Request, timeout: int, attempts: int = 4):
    """Retry only transient network/server failures; never retry auth/permission errors."""
    for attempt in range(attempts):
        try:
            return OPENER.open(req, timeout=timeout)
        except urllib.error.HTTPError as exc:
            if exc.code not in {429, 500, 502, 503, 504} or attempt == attempts - 1:
                raise
            retry_after = exc.headers.get("Retry-After", "")
            try:
                delay = min(30, max(1, int(retry_after)))
            except ValueError:
                delay = min(20, 2 ** attempt)
            time.sleep(delay)
        except (urllib.error.URLError, TimeoutError):
            if attempt == attempts - 1:
                raise
            time.sleep(min(20, 2 ** attempt))
    raise RuntimeError("Request retry loop ended unexpectedly.")


def request_bytes(url: str, headers: dict[str, str] | None = None) -> bytes:
    checked_url(url)
    req = urllib.request.Request(url, headers=headers or {}, method="GET")
    with open_with_retry(req, timeout=60) as response:
        checked_url(response.geturl())
        declared = response.headers.get("Content-Length")
        if declared and int(declared) > MAX_BYTES:
            raise RuntimeError("Preview exceeds the 30 MiB safety limit.")
        data = response.read(MAX_BYTES + 1)
    if len(data) > MAX_BYTES:
        raise RuntimeError("Preview exceeds the 30 MiB safety limit.")
    return data


def main() -> int:
    token = os.environ.get("FREESOUND_API_KEY", "").strip()
    if not token:
        print("Missing GitHub Actions secret: FREESOUND_API_KEY", file=sys.stderr)
        return 2

    OUTPUT.mkdir(parents=True, exist_ok=True)
    manifest = {
        "retrieved_at_utc": datetime.now(timezone.utc).isoformat(),
        "purpose": "non-commercial development review of CC0 sound previews",
        "assets": [],
    }

    for sound in SOUNDS:
        fields = "id,name,username,license,duration,samplerate,channels,previews"
        query = urllib.parse.urlencode({"fields": fields})
        metadata_url = f"{API_ROOT}/sounds/{sound['id']}/?{query}"
        req = urllib.request.Request(
            metadata_url,
            headers={"Authorization": f"Token {token}", "User-Agent": "FireRealm3D-AudioAssetFetcher/1.0"},
        )
        try:
            with open_with_retry(req, timeout=45) as response:
                metadata = json.loads(response.read(512 * 1024).decode("utf-8"))
        except urllib.error.HTTPError as exc:
            # Do not print request headers or token-bearing URLs.
            raise RuntimeError(f"Freesound metadata request failed (HTTP {exc.code}).") from None

        if metadata.get("id") != sound["id"]:
            raise RuntimeError(f"Unexpected metadata ID for sound {sound['id']}.")
        if metadata.get("username") != sound["username"]:
            raise RuntimeError(f"Uploader mismatch for sound {sound['id']}.")
        if sound["name_contains"] not in str(metadata.get("name", "")).lower():
            raise RuntimeError(f"Sound title mismatch for sound {sound['id']}.")
        license_url = str(metadata.get("license", "")).lower().rstrip("/")
        if not (license_url.endswith("/publicdomain/zero/1.0") or license_url.endswith("/licenses/zero/1.0")):
            raise RuntimeError(f"Sound {sound['id']} is not verified as CC0; refusing download.")

        previews = metadata.get("previews") or {}
        preview_url = previews.get("preview-hq-ogg")
        if not preview_url:
            raise RuntimeError(f"No HQ OGG preview supplied for sound {sound['id']}.")
        audio = request_bytes(str(preview_url))
        if not audio.startswith(b"OggS"):
            raise RuntimeError(f"Downloaded preview for sound {sound['id']} is not an OGG stream.")

        target = OUTPUT / sound["filename"]
        target.write_bytes(audio)
        manifest["assets"].append({
            "id": sound["id"],
            "name": metadata["name"],
            "username": metadata["username"],
            "source": sound["source"],
            "license": metadata["license"],
            "duration_seconds": metadata.get("duration"),
            "sample_rate_hz": metadata.get("samplerate"),
            "channels": metadata.get("channels"),
            "preview": "preview-hq-ogg",
            "filename": sound["filename"],
            "bytes": len(audio),
            "sha256": hashlib.sha256(audio).hexdigest(),
        })
        print(f"Fetched and validated CC0 preview: {sound['id']} ({len(audio)} bytes)")
        time.sleep(0.5)

    (OUTPUT / "manifest.json").write_text(
        json.dumps(manifest, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    print("All previews passed metadata, license, host, size, and OGG-signature checks.")
    print("Review the artifact before selecting clips; no production audio was changed.")
    return 0


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except Exception as exc:
        # Error messages are deliberately credential-free.
        print(f"Audio preview fetch failed: {exc}", file=sys.stderr)
        raise SystemExit(1)
