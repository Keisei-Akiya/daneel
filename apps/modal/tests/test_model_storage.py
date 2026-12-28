from pathlib import Path

import pytest

from app.domains.comfy import schemes
from app.domains.comfy.clients import storage


def test_comfy_model_manifest_has_fixed_sources_and_volume_paths() -> None:
    assert len(schemes.COMFY_MODELS) == 5
    assert {model.repository for model in schemes.COMFY_MODELS} == {
        "Comfy-Org/Qwen-Image-Edit",
        "Comfy-Org/Qwen-Image",
        "Comfy-Org/sam3.1",
        "lightx2v/Qwen-Image-Lightning",
    }
    assert [
        storage.model_volume_path(model).as_posix() for model in schemes.COMFY_MODELS
    ] == [
        "/models/hf/split_files/diffusion_models/qwen_image_edit_2509_fp8_e4m3fn.safetensors",
        "/models/hf/split_files/text_encoders/qwen_2.5_vl_7b_fp8_scaled.safetensors",
        "/models/hf/split_files/vae/qwen_image_vae.safetensors",
        "/models/hf/split_files/loras/Qwen-Image-Lightning-4steps-V1.0.safetensors",
        "/models/hf/split_files/checkpoints/sam3.1_multiplex_fp16.safetensors",
    ]


def test_retrieve_comfy_models_downloads_only_missing_files(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(storage, "VOLUME_MODELS_ROOT", tmp_path / "hf" / "split_files")
    models = schemes.COMFY_MODELS[:2]
    existing = storage.model_volume_path(models[0])
    existing.parent.mkdir(parents=True)
    existing.write_bytes(b"existing")
    downloaded: list[tuple[str, str, str]] = []

    def download(repository: str, path: str, revision: str) -> str:
        downloaded.append((repository, path, revision))
        file = tmp_path / f"download-{len(downloaded)}"
        file.write_bytes(b"downloaded")
        return str(file)

    storage.retrieve_comfy_models(download, models)

    assert downloaded == [(models[1].repository, models[1].path, models[1].revision)]
    assert existing.read_bytes() == b"existing"
    assert storage.model_volume_path(models[1]).read_bytes() == b"downloaded"


def test_interrupted_copy_does_not_leave_a_final_file(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(storage, "VOLUME_MODELS_ROOT", tmp_path / "volume")
    model = schemes.COMFY_MODELS[0]
    source = tmp_path / "source"
    source.write_bytes(b"complete model")
    destination = storage.model_volume_path(model)
    temporary = destination.with_name(f".{destination.name}.tmp")
    original_copyfile = storage.shutil.copyfile

    def interrupted_copy(_: str, target: Path) -> None:
        target.write_bytes(b"partial")
        raise OSError("interrupted")

    monkeypatch.setattr(storage.shutil, "copyfile", interrupted_copy)

    with pytest.raises(OSError, match="interrupted"):
        storage.retrieve_comfy_models(lambda *_: str(source), (model,))

    assert not destination.exists()
    assert temporary.read_bytes() == b"partial"

    monkeypatch.setattr(storage.shutil, "copyfile", original_copyfile)
    storage.retrieve_comfy_models(lambda *_: str(source), (model,))

    assert destination.read_bytes() == b"complete model"
    assert not temporary.exists()


def test_comfy_links_are_derived_from_manifest(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(storage, "VOLUME_MODELS_ROOT", tmp_path / "volume")
    monkeypatch.setattr(storage, "COMFY_ROOT", tmp_path / "comfy")
    for model in schemes.COMFY_MODELS:
        source = storage.model_volume_path(model)
        source.parent.mkdir(parents=True, exist_ok=True)
        source.write_bytes(b"model")

    storage.ensure_comfy_models()

    for model in schemes.COMFY_MODELS:
        source = storage.model_volume_path(model)
        link = storage.COMFY_ROOT / "models" / model.folder / source.name
        assert link.is_symlink()
        assert link.resolve() == source.resolve()
