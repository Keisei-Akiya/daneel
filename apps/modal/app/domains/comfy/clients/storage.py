"""Link and retrieve the models declared for ComfyUI."""

import json
import os
import shutil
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


def _record_identity(model: ModelDeclaration, destination: Path) -> None:
    manifest = destination.with_name(f".{destination.name}.json")
    identity = _model_identity(model)
    if manifest.exists():
        if json.loads(manifest.read_text()) != identity:
            raise ValueError(
                f"model destination conflicts with another declaration: {destination.name}"
            )
        return
    temporary = manifest.with_name(f".{manifest.name}.tmp")
    temporary.write_text(json.dumps(identity, sort_keys=True))
    os.replace(temporary, manifest)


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
    models: tuple[ModelDeclaration, ...],
) -> None:
    for model in models:
        destination = model_volume_path(model)
        if destination.is_file():
            _record_identity(model, destination)
            continue
        destination.parent.mkdir(parents=True, exist_ok=True)
        downloaded = download(model.repository, model.path, model.revision)
        temporary = destination.with_name(f".{destination.name}.tmp")
        shutil.copyfile(downloaded, temporary)
        os.replace(temporary, destination)
        _record_identity(model, destination)
