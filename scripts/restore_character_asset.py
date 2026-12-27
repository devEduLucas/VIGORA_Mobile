"""Rebuilds the original Claude character.npz asset from repository-safe base64 parts.

The decoded bytes are verified against the SHA-256 of the uploaded original asset.
No mesh, weights, rig data or numeric values are modified.
"""
from __future__ import annotations

import base64
import hashlib
from pathlib import Path

HERE = Path(__file__).resolve().parent
ASSET = HERE / "character.npz"
PARTS = HERE / "character.npz.parts"
EXPECTED_SHA256 = "7458d088d4d2bc47863d09f9ec1a186f7829ded0c3a9962df1c2f298aa788a8b"


def main() -> None:
    if ASSET.exists():
        current = hashlib.sha256(ASSET.read_bytes()).hexdigest()
        if current == EXPECTED_SHA256:
            print(f"Character asset already restored and verified: {ASSET}")
            return

    part_files = sorted(PARTS.glob("*.b64"))
    if not part_files:
        raise SystemExit(f"No Base64 asset parts found in {PARTS}")

    encoded = b"".join(path.read_bytes().strip() for path in part_files)
    try:
        binary = base64.b64decode(encoded, validate=True)
    except Exception as exc:
        raise SystemExit(f"Could not decode the character asset: {exc}") from exc

    actual = hashlib.sha256(binary).hexdigest()
    if actual != EXPECTED_SHA256:
        raise SystemExit(
            "Character asset integrity check failed: "
            f"expected {EXPECTED_SHA256}, got {actual}"
        )

    ASSET.write_bytes(binary)
    print(f"Restored the unchanged Claude character model: {ASSET} ({len(binary):,} bytes)")


if __name__ == "__main__":
    main()
