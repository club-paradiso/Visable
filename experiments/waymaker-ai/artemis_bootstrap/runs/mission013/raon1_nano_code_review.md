# Raon-1 nano: review of the vendor model code before any execution

Date: 2026-12-10. Repository `KRAFTON/Raon-1-nano`, revision `b2ad9e4ba2e3462e903b9b60cb2068c5ecd63bbb` (the revision pinned in
`configs/artemis_candidates.json`). The two Python files were fetched with plain HTTPS into an empty directory and read; they
were not imported or run on the review machine.

| File | Bytes | SHA-256 |
|---|---|---|
| `configuration_raon1_nano.py` | 6,060 | `632609da7c047a27bc77946b753f4fd91e4f7396f53e8c3fec0401e56d957db9` |
| `modeling_raon1_nano.py` | 44,361 | `2dbab4998c5b1ab928a21160da1fb9c51988be37c47f2e2a88865bd452b50af2` |

What the review looked at, and found:

- Imports are `torch`, `transformers` (configuration, generation, masking, modeling, utils), `safetensors.torch` (one place), and the
  standard library's `copy`, `math`, `pathlib.Path`, `typing`. There is no `os`, `sys`, `subprocess`, `socket`, `urllib`,
  `requests`, `pickle`, `ctypes`, `importlib` or `shutil`.
- A text search for `exec`, `eval`, `compile`, `__import__`, `open(`, `getenv`, `environ`, `urlopen`, `Popen`, `.system`, `pip `,
  `torch.load`, `setattr`, `marshal` and any `http(s)://` string found nothing. `from_pretrained` appears only in comments.
- The only file read is `Raon1NanoMTP.from_file` (line 965), which calls `safetensors.torch.load_file` on a path the caller
  gives. It is used for the optional multi-token-prediction head and is not called by `from_pretrained` or `generate`.
- Nothing writes a file, opens a connection or reads an environment variable. The classes are layers, a cache and a
  presence-penalty logits processor.
- `config.json` names `Raon1NanoForCausalLM` and `model_type: raon1_nano`; it needs no other remote file.

Limits of this review: it is a read of 50 kB of code by a model and a pattern search, not a security audit. It does not cover
the weights, the tokenizer files or what a later revision does. The conclusion applies to this revision only.

Conditions for running it, all met in the Colab notebook for 2026-12-10:

1. the revision is passed to every `from_pretrained` call, and the notebook asserts the two SHA-256 values above on the files
   the library loaded before any model code runs;
2. packages are pinned (`transformers==5.20.2`, the Mission 012 pins);
3. the runtime is a fresh free Colab VM with no Hugging Face token, no mounted Drive and no project credentials;
4. only this model runs in that session, and the VM is released afterwards.
