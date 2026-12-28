"""Link and retrieve the models declared for ComfyUI."""

import hashlib
import json
import os
import re
import shutil
import tempfile
from collections.abc import Callable
from pathlib import Path

from app.domains.comfy.schemes import ModelDeclaration

COMFY_ROOT = Path("/root/comfy")
VOLUME_MODELS_ROOT = Path("/models/hf/split_files")


def model_volume_path(model: ModelDeclaration) -> Path:
    return VOLUME_MODELS_ROOT / model.folder / Path(model.path).name


def _model_identity(model: ModelDeclaration) -> dict[str, str]:
    return {
        "repository": model.repository,
        "revision": model.revision,
        "path": model.path,
    }


def _temporary_path(destination: Path) -> Path:
    descriptor, name = tempfile.mkstemp(
        prefix=f".{destination.name}.", suffix=".tmp", dir=destination.parent
    )
    os.close(descriptor)
    return Path(name)


def _record_identity(model: ModelDeclaration, destination: Path) -> None:
    manifest = destination.with_name(f".{destination.name}.json")
    identity = _model_identity(model)
    if manifest.exists():
        if json.loads(manifest.read_text()) != identity:
            raise ValueError(
                f"model destination conflicts with another declaration: {destination.name}"
            )
        return
    temporary = _temporary_path(manifest)
    temporary.write_text(json.dumps(identity, sort_keys=True))
    os.replace(temporary, manifest)


def _verify_existing_file(
    model: ModelDeclaration,
    destination: Path,
    file_metadata: Callable[[str, str, str], tuple[str, int]],
) -> None:
    expected_sha256, expected_size = file_metadata(
        model.repository, model.path, model.revision
    )
    if (
        re.fullmatch(r"[0-9a-fA-F]{64}", expected_sha256) is None
        or expected_size < 0
    ):
        raise ValueError("Hugging Face metadata must include an LFS sha256 and size")
    actual_size = destination.stat().st_size
    with destination.open("rb") as file:
        actual_sha256 = hashlib.file_digest(file, "sha256").hexdigest()
    if actual_size != expected_size or actual_sha256 != expected_sha256:
        raise ValueError(
            f"existing model does not match its Hugging Face revision: {destination.name}"
        )


def _link(model: ModelDeclaration) -> None:
    source = model_volume_path(model)
    destination_directory = COMFY_ROOT / "models" / model.folder
    destination = destination_directory / source.name
    destination_directory.mkdir(parents=True, exist_ok=True)
    if not source.exists():
        raise RuntimeError(f"required model missing from Volume: {source.name}")
    if not os.path.lexists(destination):
        destination.symlink_to(source)


def ensure_comfy_models(models: tuple[ModelDeclaration, ...]) -> None:
    tuple(map(_link, models))


def retrieve_comfy_models(
    download: Callable[[str, str, str], str],
    file_metadata: Callable[[str, str, str], tuple[str, int]],
    models: tuple[ModelDeclaration, ...],
    verify_existing: bool = False,
) -> None:
    for model in models:
        destination = model_volume_path(model)
        if destination.is_file():
            manifest = destination.with_name(f".{destination.name}.json")
            if verify_existing or not manifest.exists():
                _verify_existing_file(model, destination, file_metadata)
            _record_identity(model, destination)
            continue
        destination.parent.mkdir(parents=True, exist_ok=True)
        downloaded = download(model.repository, model.path, model.revision)
        temporary = _temporary_path(destination)
        try:
            shutil.copyfile(downloaded, temporary)
            os.replace(temporary, destination)
        except OSError:
            temporary.unlink(missing_ok=True)
            raise
        _record_identity(model, destination)
