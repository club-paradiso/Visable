"""CPU continuity test on a random tiny Llama and synthetic questions. No Gemma weights."""
import argparse
import json
from pathlib import Path
import tempfile

from .pilot import RUN, MODEL, trainer, clean_pilot, read


def exercise(template):
    import torch
    from tokenizers import Tokenizer, models, pre_tokenizers, trainers
    from transformers import LlamaConfig, LlamaForCausalLM, PreTrainedTokenizerFast
    from safetensors.torch import load_file
    if torch.cuda.is_available() or clean_pilot.check():
        raise ValueError("CPU and verified clean pilot required")
    torch.set_num_threads(1)
    torch.manual_seed(42)
    trainer.model_adapters.FoundationAdapter(MODEL).check_template(template)
    # No test/validation data enters the vocabulary.
    tokenizer = Tokenizer(models.WordLevel(unk_token="<unk>"))
    tokenizer.pre_tokenizer = pre_tokenizers.Whitespace()
    tokenizer.train_from_iterator((msg["content"] for r in clean_pilot.load("train")
                                   for msg in trainer.contract_sft.to_messages(r)),
                                  trainers.WordLevelTrainer(special_tokens=["<unk>", "<pad>", "<bos>", "<eos>"]))
    tok = PreTrainedTokenizerFast(tokenizer_object=tokenizer, pad_token="<pad>", unk_token="<unk>",
                                 bos_token="<bos>", eos_token="<eos>", chat_template=template)
    with tempfile.TemporaryDirectory() as tmp:
        base = Path(tmp) / "random"
        tok.save_pretrained(base)
        small = LlamaConfig(vocab_size=len(tok), hidden_size=32, intermediate_size=64, num_hidden_layers=1,
                            num_attention_heads=4, num_key_value_heads=2, use_cache=False)
        LlamaForCausalLM(small).save_pretrained(base)
        def once(label, *opts):
            folder = Path(tmp) / label
            name = RUN + "-cpu-" + label
            result = trainer.main(["--model", MODEL, "--run-id", name, "--local-model", str(base),
                                   "--device", "cpu", "--runs-dir", str(folder), "--dataset", "clean",
                                   "--seed", "42", "--max-steps", "20", "--save-every", "5", *opts])
            if result:
                raise ValueError("stand-in refused")
            return folder / MODEL / name
        continuous = once("continuous")
        once("resume", "--stop-after", "10")
        resumed = once("resume", "--resume")
        def weights(path):
            return load_file(path / "adapter/adapter_model.safetensors")
        a, b = weights(continuous), weights(resumed)
        left, right = (read(folder / "run_record.json") for folder in (continuous, resumed))
        if (not a or a.keys() != b.keys() or not all(torch.equal(a[k], b[k]) for k in a)
                or left["loss"] != right["loss"] or not right["resume_check"]["ok"]):
            raise ValueError("interrupted training diverged")
        return dict(scope="random_llama_cpu_plumbing", gemma=False, identical_tensors=len(a),
                    resume_step=10, loss=left["loss"], adapter_bytes=left["adapter_bytes"])


if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("template", type=Path)
    print(json.dumps(exercise(p.parse_args().template.read_text()), indent=2))
