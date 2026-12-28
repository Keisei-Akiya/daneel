"""Link and retrieve the models declared for ComfyUI."""

import os
import shutil
from collections.abc import Callable
from pathlib import Path

from app.domains.comfy.schemes import COMFY_MODELS, ComfyModel

COMFY_ROOT = Path("/root/comfy")
VOLUME_MODELS_ROOT = Path("/models/hf/split_files")


def model_volume_path(model: ComfyModel) -> Path:
    return VOLUME_MODELS_ROOT / model.folder / Path(model.path).name


def _link(model: ComfyModel) -> None:
    source = model_volume_path(model)
    destination_directory = COMFY_ROOT / "models" / model.folder
    destination = destination_directory / source.name
    destination_directory.mkdir(parents=True, exist_ok=True)
    if not source.exists():
        raise RuntimeError(f"required model missing from Volume: {source.name}")
    if not os.path.lexists(destination):
        destination.symlink_to(source)


def ensure_comfy_models() -> None:
    tuple(map(_link, COMFY_MODELS))


def retrieve_comfy_models(
    download: Callable[[str, str, str], str],
    models: tuple[ComfyModel, ...] = COMFY_MODELS,
) -> None:
    for model in models:
        destination = model_volume_path(model)
        if destination.is_file():
            continue
        destination.parent.mkdir(parents=True, exist_ok=True)
        downloaded = download(model.repository, model.path, model.revision)
        temporary = destination.with_name(f".{destination.name}.tmp")
        shutil.copyfile(downloaded, temporary)
        os.replace(temporary, destination)
