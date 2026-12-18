from __future__ import annotations

from pathlib import Path

from backend.core.config import ConfigLoader


def test_config_loads_defaults() -> None:
    root = Path(__file__).resolve().parents[2]
    cfg = ConfigLoader(root).load()
    assert cfg.app_name == "JAE"
    assert cfg.inference.provider == "ollama"
    assert cfg.network.allow_internet_research is False
    assert cfg.network.allow_model_downloads is True
    assert cfg.paths.models_dir == "data/models"
