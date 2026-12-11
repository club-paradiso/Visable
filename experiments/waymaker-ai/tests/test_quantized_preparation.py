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


def _tiny_lm(with_keep: bool):
    class LM(torch.nn.Module):
        def __init__(self):
            super().__init__()
            torch.manual_seed(0)
            self.emb = torch.nn.Embedding(11, 6)
            self.head = torch.nn.Linear(6, 11)
            self.kept = None

        def forward(self, input_ids, attention_mask=None, labels=None, **kw):
            hidden = self.emb(input_ids)
            if "logits_to_keep" in kw:
                if not with_keep:
                    raise TypeError("unexpected keyword argument 'logits_to_keep'")
                self.kept = kw["logits_to_keep"]
                hidden = hidden[:, -kw["logits_to_keep"]:]
            logits = self.head(hidden)
            out = type("Out", (), {})()
            out.logits = logits
            if labels is not None:
                out.loss = torch.nn.functional.cross_entropy(logits[:, :-1].reshape(-1, 11), labels[:, 1:].reshape(-1), ignore_index=-100)
            return out
    return LM()


def test_completion_loss_equals_the_library_loss_and_keeps_only_the_tail_logits():
    ids = torch.randint(0, 11, (1, 12))
    labels = torch.full((1, 12), -100)
    labels[0, 8:] = ids[0, 8:]
    mask = torch.ones_like(ids)
    model = _tiny_lm(True)
    reference = model(input_ids=ids, attention_mask=mask, labels=labels).loss
    assert torch.allclose(train_contract_lora.completion_loss(model, ids, mask, labels, torch), reference, atol=1e-6)
    assert model.kept == 5                      # positions 7..11: the one before the first label and the completion


def test_completion_loss_falls_back_when_the_model_has_no_logit_limit():
    ids = torch.randint(0, 11, (1, 12))
    labels = torch.full((1, 12), -100)
    labels[0, 8:] = ids[0, 8:]
    model = _tiny_lm(False)
    mask = torch.ones_like(ids)
    assert torch.allclose(train_contract_lora.completion_loss(model, ids, mask, labels, torch),
                          model(input_ids=ids, attention_mask=mask, labels=labels).loss)


def test_model_that_refuses_gradient_checkpointing_is_recorded_not_fatal():
    import torch
    import train_contract_lora as T

    class Refuses(torch.nn.Module):
        def __init__(self):
            super().__init__()
            self.w = torch.nn.Parameter(torch.zeros(4, dtype=torch.float16))

        def gradient_checkpointing_enable(self, **kwargs):
            raise ValueError("Refuses does not support gradient checkpointing.")

    model, info = T.prepare_quantized(Refuses(), True, torch)
    assert info["gradient_checkpointing"].startswith("unsupported_by_model")
    assert "does not support gradient checkpointing" in info["gradient_checkpointing"]
    assert model.w.dtype == torch.float32
