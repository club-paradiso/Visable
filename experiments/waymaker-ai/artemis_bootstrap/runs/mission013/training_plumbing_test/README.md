# Training plumbing test (not a training result)

A laptop-CPU run of `training/train_contract_lora.py` on 2026-12-10, kept as evidence that the loop, the checkpoints and
`--resume` work. The model was a randomly initialised stand-in (31.8M parameters, 14,336 trainable) behind the real
tokenizer and chat template of the named register entry. No published weights were loaded.

- 12 steps, cut at step 6 with `--stop-after 6`, continued with `--resume` (`resumed_from: step-6`).
- The loss values (12.44 before, 12.43 after) carry no meaning: the stand-in is random.
- `kind` is `plumbing_test` and `is_checkpoint_candidate` is `false`. The adapter was not kept.
- One edit after the run: the stand-in's local directory path in `run_record.json` was replaced by a placeholder.
  Nothing else in the three files was changed.
