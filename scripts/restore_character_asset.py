"""Rebuilds the exact Claude character mesh from the pinned MPFB2 source assets.

MPFB2's bundled mesh, target morphs, rig and skin weights are CC0 assets.
The resulting arrays are checked against the uploaded character.npz reference.
"""
from __future__ import annotations

import hashlib
from pathlib import Path

import numpy as np

from character import build

HERE = Path(__file__).resolve().parent
ASSET = HERE / "character.npz"
MPFB_DATA = HERE.parent / "mpfb2" / "src" / "mpfb" / "data"

# Array-level hashes ignore ZIP container metadata while verifying every vertex,
# face, skin weight, joint and bone name from the reference model.
EXPECTED_ARRAYS = {
    "v": "05b90f897defbdcfb9f9bdc49729f5663de3361ac912edbf8b99d22a6d89f9b3",
    "f": "ccccadbc79cc02304c1e8a21e11ebfd0132a48c4492da760aa7d65ec107ffce3",
    "w": "235d781cf90aa4d306a2d9d8050796927df4f40717f9eeb4242448fabb565342",
    "head": "543a9474d7f20a7d70b094b47ba53012b968ccc9432105a1bf9c35535fb0f385",
    "names": "b7769581ce847a36c56449e4eb724bc9932bd805f349777c0713a3fd30ba5b0e",
    "parents": "572161891b8efb64b23451af2feb83c9ebfbe28cb944b6289358fcde30e4948e",
}


def sha256(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def main() -> None:
    required = [
        MPFB_DATA / "3dobjs" / "base.obj",
        MPFB_DATA / "rigs" / "standard" / "rig.game_engine.json",
        MPFB_DATA / "rigs" / "standard" / "weights.game_engine.json",
    ]
    missing = [str(path) for path in required if not path.is_file()]
    if missing:
        raise SystemExit("Pinned MPFB2 model assets are missing: " + ", ".join(missing))

    print("Building the original Claude model from pinned MPFB2 CC0 assets...")
    build(MPFB_DATA)

    with np.load(ASSET, allow_pickle=False) as model:
        if set(model.files) != set(EXPECTED_ARRAYS):
            raise SystemExit(f"Unexpected model arrays: {model.files}")
        for name, expected in EXPECTED_ARRAYS.items():
            actual = sha256(model[name].tobytes(order="C"))
            if actual != expected:
                raise SystemExit(
                    f"Character mismatch in {name}: expected {expected}, got {actual}. "
                    "Do not render with a different model."
                )

    print(f"Verified the unchanged Claude anatomical model: {ASSET}")
    print("Vertices, faces, skin weights, joints and bone hierarchy all match the ZIP.")


if __name__ == "__main__":
    main()
