"""Link the model files held on the Modal Volume into the ComfyUI tree."""

import os

COMFY_ROOT = "/root/comfy"
MODELS = (
    ("qwen_image_edit_2509_fp8_e4m3fn.safetensors", "diffusion_models"),
    ("qwen_2.5_vl_7b_fp8_scaled.safetensors", "text_encoders"),
    ("qwen_image_vae.safetensors", "vae"),
    ("Qwen-Image-Lightning-4steps-V1.0.safetensors", "loras"),
)


def _link(model: str, folder: str) -> None:
    src = f"/models/hf/split_files/{folder}/{model}"
    dst_dir = f"{COMFY_ROOT}/models/{folder}"
    os.makedirs(dst_dir, exist_ok=True)
    if not os.path.exists(src):
        raise RuntimeError(f"required model missing from Volume: {model}")
    dst = f"{dst_dir}/{model}"
    if not os.path.lexists(dst):
        os.symlink(src, dst)


def ensure_comfy_models() -> None:
    tuple(map(_link, *zip(*MODELS, strict=True)))
