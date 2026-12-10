"""Mission 013-B: the quantized-model preparation must not upcast large half-precision tables (the T4 out-of-memory finding)."""
import sys
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "training"))
sys.path.insert(0, str(ROOT / "artemis_bootstrap"))
torch = pytest.importorskip("torch")
import train_contract_lora


class Tiny(torch.nn.Module):
    def __init__(self):
        super().__init__()
        self.norm = torch.nn.LayerNorm(8).half()
        self.table = torch.nn.Embedding(100, 8).half()          # 800 elements: "large" for the limit used below
        self.calls = []

    def gradient_checkpointing_enable(self, gradient_checkpointing_kwargs=None):
        self.calls.append(gradient_checkpointing_kwargs)


def test_small_parameters_are_upcast_and_large_tables_stay_half_precision():
    model, info = train_contract_lora.prepare_quantized(Tiny(), True, torch, small_params=100)
    assert model.norm.weight.dtype == torch.float32 and model.norm.bias.dtype == torch.float32
    assert model.table.weight.dtype == torch.float16
    assert info["kept_in_half_precision_parameters"] == 800 and info["upcast_to_fp32_parameters"] == 16
    assert not any(p.requires_grad for p in model.parameters())
    assert model.calls == [{"use_reentrant": False}]


def test_gradient_checkpointing_is_optional():
    model, _ = train_contract_lora.prepare_quantized(Tiny(), False, torch, small_params=100)
    assert model.calls == []


def test_lora_targets_are_full_names_of_plain_linear_layers_outside_the_vision_and_audio_towers():
    class Wrapper(torch.nn.Module):              # like the wrapper that peft rejects: not an nn.Linear itself
        def __init__(self):
            super().__init__()
            self.linear = torch.nn.Linear(4, 4)

    class Net(torch.nn.Module):
        def __init__(self):
            super().__init__()
            self.language = torch.nn.ModuleDict({"q_proj": torch.nn.Linear(4, 4), "mlp": torch.nn.Linear(4, 4)})
            self.vision_tower = torch.nn.ModuleDict({"q_proj": torch.nn.Linear(4, 4)})
            self.audio_tower = torch.nn.ModuleDict({"q_proj": Wrapper()})

    assert train_contract_lora.lora_target_names(Net(), ["q_proj", "k_proj"], torch) == ["language.q_proj"]
    with pytest.raises(train_contract_lora.Refused):
        train_contract_lora.lora_target_names(Net(), ["k_proj"], torch)
