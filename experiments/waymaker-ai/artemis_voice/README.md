# Artemis Voice — SIP pilot (not a production release)

Inbound telephone pilot for Visable: Asterisk/PJSIP → AGI/8 kHz WAV → local faster-whisper → the pinned Artemis Gemma 4 E4B CUDA adapter + existing grounding guard/trust registry → eSpeak NG → Asterisk. No paid model API, no database and no outbound dialplan. A real inbound PSTN DID must be obtained from an authorized carrier and connected to the PBX separately; a SIP extension is not a public phone number.

## Current scope

- DTMF language choice: Korean, English, Vietnamese (languages already supported by the main v18 guard).
- Turn-based, not full-duplex or streaming. 15-second speech input, silence detection, bounded turn count and absolute call timeout. Star terminates input/playback; hash submits input.
- Default demo mode accepts calls but explicitly does not answer immigration questions. No unapproved research adapter is deployed.
- Reviewed pilot mode loads **only** the existing pinned foundation using the existing adapter. Every spoken substantive response must come from the guard's released answer, valid citations and admissible source IDs. Partial response notices are spoken in full; excessive length is withheld rather than truncated.
- No audio files in the inference server, no caller IDs or transcripts in application logs; transient AGI audio in private tmpfs, deleted at end of scope. Crashes may leave tmpfs files until reboot or operator cleanup. Disable PBX recording/CDR/CEL persistence as appropriate before inviting callers and document retention/consent. The simple number/email heuristic is not complete PII detection.
- The default pilot is stateless. The optional Core path can retain one pending topic for a single follow-up. No assessment of individual legal eligibility or official decisions. No SMS, transfer, outbound dialing or multilingual expansion yet.
- This is an independent, non-governmental pilot. Legal content review, independent evaluation, phone audio/ASR accuracy, security review, load testing and actual carrier test are release blockers.

## Local installation (Linux test host)

Install supported Asterisk with PJSIP/AGI modules, espeak-ng (ensure ko/en/vi voices), ffmpeg, Python 3.10+. Use a private host or LAN/VPN for testing; do not open SIP/RTP publicly for the sample extension. Install the existing Artemis CUDA runtime separately in a GPU-capable environment for reviewed pilot mode; use the repository's pinned model/runtime requirements. Install faster-whisper in that environment and provision a reviewed local multilingual model directory (no model download at runtime). The dial-in demo needs Python, Asterisk, eSpeak NG and FFmpeg. The local browser demo needs no PBX.

1. Generate an alphanumeric shared token (e.g. python -c 'import secrets; print(secrets.token_hex(32))'). Configure ARTEMIS_VOICE_TOKEN in both the voice service and Asterisk service environment, not in the repository or dialplan. Restrict the environment file to service admins.
2. Create private tmpfs /run/artemis-voice with owner asterisk, mode 0700; set up a systemd tmpfiles rule (d /run/artemis-voice 0700 asterisk asterisk -). Install agi.py as executable /var/lib/asterisk/agi-bin/artemis_voice.py (adjust agi-bin to PBX config). Use a separate isolated PBX. Include the sample dialplan and local endpoint after replacing password placeholder and verifying an appropriate existing PJSIP transport. Reload configuration; use a SIP softphone over LAN/VPN, authenticate as artemis-local-test and dial 7000.
3. Run python voice.py --mode demo. The server binds 127.0.0.1 only; do not expose port 8765 or forward it from the internet. Keep the voice server and AGI on the same host in this initial configuration. Verify menu, greetings, recording, demo response and hangup. Python voice service and Asterisk need supervised processes and explicit resource limits.
4. For a **reviewed** test with actual Artemis: obtain operator approval, independently reviewed real-world evidence and registry separate from evaluation material, local pinned ASR model and pinned E4B CUDA checkpoint. No benchmark fixture is acceptable. Prepare a JSON evidence bundle of the form {"evidence":[{"id":"...","title":"...","text":"..."}]}; the IDs and content hashes must match the separate real-world registry (kind real_world, records, as specified in waymaker_ai/evidence_registry.py). Approvals must come from the responsible reviewer, not the model. Set ARTEMIS_VOICE_REVIEWED_PILOT=yes only for authorized isolated tests; then run python voice.py --mode reviewed-pilot --evidence /secure/voice-evidence.json --registry /secure/voice-registry.json --asr-model /secure/asr-model. Do not set this flag to publish an unvalidated model. Start fails closed if the checkpoint or reviewed inputs are missing.
5. For the real public number: obtain a DID and SIP trunk from a provider accepting inbound calls in the target region, independently verify any cost/number eligibility and caller charges, and use the provider's authenticated trunk setup. Match only verified provider signaling addresses and restrict inbound RTP and firewall to required ranges; use TLS/SRTP where supported. Route only the assigned DID to the inbound context. No public number or paid resource is provisioned in this change. Test actual inbound PSTN with an authorized caller before public access.

## Checks

From this directory: python -m unittest -v test_voice.py test_turns.py. No GPU or paid API needed for those contract tests. They do not prove live call interoperability, model accuracy, speech recognition or provider availability. Real phone tests should include hangup, silence, noisy/low-quality codecs, language, ASR visa-code transcription, injected instructions, expired evidence, denied evidence, timeout, PII, and simultaneous calls; measure first response latency and exact answer fidelity.

Sources: https://docs.asterisk.org/Latest_API/API_Documentation/AGI_Commands/record_file/ ; https://docs.asterisk.org/Asterisk_23_Documentation/API_Documentation/AGI_Commands/get_data/ ; https://github.com/SYSTRAN/faster-whisper ; https://github.com/espeak-ng/espeak-ng/blob/master/docs/languages.md .

## Local operator console and controls

Use a disposable random ARTEMIS_VOICE_TOKEN in the environment. Start
`python voice.py --mode demo --console` and open http://127.0.0.1:8765/console
on that same host. Keep the token off the command line and out of links. The
console is opt-in and serves a static shell without secrets. It asks for the
token in memory. Health counts and all audio endpoints require it. This is a
trusted operator tool. Never give an operator token to public callers.

The console uses microphone permission only after pressing Talk. Its local
energy meter ends recording after about 1 s of silence following speech or
15 s total. Press Talk during playback to interrupt. The browser decodes to
mono PCM16 at 8 kHz. Pending audio is retained in memory until a code check
is completed, cancelled or the page is closed. The PBX uses its own 2 s
silence detector. During answer playback # skips, 9 replays up to twice and
* ends. This is manual interruption. No acoustic barge-in or streaming ASR/TTS
is claimed. Fixed prompts are cached, caller answers are not.

A recognized canonical status code requires readback. 1 resends the same WAV
with a short-lived HMAC bound to the recognized text, language, topic token
and audio. 2 or timeout discards the turn. The proof is valid for 90 seconds
and is not a caller credential or a single-use nonce. Changed text on the
second ASR pass is refused. The service vetoes an answer naming a code absent
from the transcript. Missed codes, ambiguous speech, natural-language amounts
and names still require independent evaluation. With --detect-language a
reviewed Whisper pilot also requires the detected language to match the menu
at confidence >= 0.80. This threshold has not been calibrated on real audio.

The authenticated /health endpoint returns in-memory request and topic
counts only. Counts include confirmation passes. No per-call timeline is
kept. The model worker is serialized and busy calls hear the fallback. Four
concurrent HTTP turns can enter synthesis. Late answers after 50 s are
withheld. AGI times out at 60 s. A stalled native call needs external process
supervision. On error AGI removes the recording and can take the next turn.
Use the private tmpfs and a supervised process as described above.

When both research branches are installed together, --use-core loads the
sibling artemis_service package in process. Both reviewed-pilot flags are
required, including ARTEMIS_CORE_REVIEWED_PILOT=yes. It uses the same offline
foundation and requires approved evidence. A missing dependency fails startup.
The standalone branch works in demo or its original reviewed mode without Core.

Only route a future registered 070 line, authorized trunk or forwarded DID
through the assigned inbound destination. A WebRTC softphone needs a separate
authenticated WSS/DTLS-SRTP endpoint restricted to this context. The browser
console does not register with SIP. There is no outbound leg or automatic
transfer. Fallback asks the caller to contact the responsible office.

## Reproduce the development checks

Use Python 3.11 or 3.12 on Linux. The optional shared library path uses
espeakng-loader 0.2.4 with ARTEMIS_ESPEAK_LIBRARY=1 instead of the eSpeak
CLI. FFmpeg remains required. Run `python phone_bench.py` for audio only. Add `--matrix` for the wider synthetic sentence matrix (extension/change/documents plus no-code and multi-code controls in each language); the original 36-clip denominator is unchanged. With a recognizer, the bench also aggregates transcript categories (exact/wrong/multiple code, spoken-number only, no code, empty) and first-turn gate counters (confirmations, withholds, repeats, identifier vetoes and similar). Counts only: no transcript or audio is stored or printed, and no candidate code is generated from a spoken number.
Use `--asr-model /absolute/local/directory` to measure a provisioned
multilingual faster-whisper model. No automatic download or fallback.
`python browser_check.py` uses Playwright and a Chromium fake microphone
(optional ARTEMIS_TEST_CHROMIUM executable path). No PBX traffic is generated.

On 2026-12-21 the shared library and FFmpeg produced 18 valid clips from 3
synthetic phrases per language under two channel conditions. A separate
`python phone_bench.py --english-control` run with PocketSphinx 5.0.4
failed exact code recognition in all six English clips. Character edit
counts after removing punctuation and whitespace were 60/79 for µ-law
and 66/79 for A-law with nominal 15 dB noise. These conditions change
codec and noise together. The reference uses spoken numbers while identifier
scoring requires the exact canonical hyphenated code. This small control
does not measure the selected multilingual recognizer and must not replace it.

Chromium fake microphone demo playback was verified in all three languages.
The scripted AGI test uses actual local HTTP with a synthetic ASR stub.
No live extension, PSTN call, production model, real microphone, latency SLA,
or independent safety review was tested. A 1–2 second first substantive
audio target remains unmeasured. Test endpoint-to-first-verified-audio
separately from wait prompts and menu playback.

### Isolated SIP and RTP check

On a disposable Linux host with private tmpfs at /dev/shm, run
`python sip_loopback.py` from this directory. The optional local check used
Python 3.12, pjsua2-python 2.15.1.post1, NumPy 2.3.5, FFmpeg and the eSpeak NG
library option above. These dependencies are isolated from the running pilot.
CI compiles the script. Running it requires a local PJSIP environment.

It calls sip:7000 on an ephemeral loopback UDP socket, using two call legs of
one local endpoint with no registrar, hardware microphone or external route.
A synthetic prompt goes over RTP to the receiver. The receiver uses the
digit received over the call and the AGI HTTP client to submit the received
WAV to a temporary demo server. The returned audio must match the selected
demo message before going back over RTP. The check requires a normalized
waveform correlation of at least 0.70 in each direction. This is a transport
sanity check only. Audio stays in a temporary directory in memory and is
cleaned on exit. Run only on a trusted local test host.

This does not execute Asterisk's dialplan, the full AGI command loop, a
carrier, ASR or the model. The separate scripted AGI test and this test
cannot establish live PBX interoperability, intelligibility or real
consultation latency.

On 2026-12-21 all six loopback calls passed. In Korean, English and Vietnamese
order, PCMU input correlations were 0.942, 0.928 and 0.930. PCMA values
were 0.942, 0.925 and 0.930. Response correlations rounded to 1.000 at
three decimal places. All six DTMF language selections matched.

### Manual references and matched phone conditions

When the sibling Core exports resolve_codes, it can distinguish an exact
reviewed manual title from the caller's own subcategory. Voice permits
only one confirmed child already in the transcript and its own parent.
Other multi-code questions stay blocked. The original utterance and the
selected identifier are bound to the readback. A second pass with a changed
identifier cannot confirm the first pass. The opt-in console shows counts
of ambiguous or garbled identifiers and manual references. These include
recognition passes. The older Core and standalone pilot retain their
multi-code veto. Earlier in-flight confirmations must be repeated after
an upgrade.

The current phone_bench.py pairs PCMU and PCMA at both clean and nominal
15 dB noise using the same source and noise seed. This supersedes the earlier
two-condition run above. The local synthetic check produced 36 valid WAVs.
The separate English PocketSphinx control recognized 0 of 12 codes exactly.
In this run the two clean conditions each had 60 character edits out of 79.
With noise, PCMU had 64 and PCMA 65. The three texts repeat across conditions.
This control cannot establish a codec advantage or production ASR accuracy.

### Offline multilingual recognition and missing codes

A local diagnostic on 2026-12-21 used Python 3.12, faster-whisper 1.2.1,
CTranslate2 4.9.4, PyAV 16.1.0 and ONNX Runtime 1.32.0. PyAV 19.1.0
rejected the decoder's metadata_errors argument. Pin PyAV 16.1.0 for this
test combination. Provision the four local files (model.bin, config.json,
tokenizer.json and vocabulary.txt) in advance. Check the files against
the selected model revision. The models used in this diagnostic were
[Systran Tiny](https://huggingface.co/Systran/faster-whisper-tiny/tree/d90ca5fe260221311c53c58e660288d3deb8d356)
and [Systran Base](https://huggingface.co/Systran/faster-whisper-base/tree/ebe41f70d5b6dfa9166e2c581c45c9c0cfc57b66).
No weights are included. Neither model is approved for service.

Run the benchmark in an isolated CPU environment with outbound traffic
disabled. A telemetry request was blocked during setup. The successful
measurements ran with socket creation denied before native library imports
and ONNX Runtime telemetry disabled. For the local Voice server, allow
loopback for its clients. The offline model flag alone cannot enforce
network isolation for native dependencies.

```bash
HF_HUB_OFFLINE=1 HF_HUB_DISABLE_TELEMETRY=1 ARTEMIS_ESPEAK_LIBRARY=1 \
  python phone_bench.py --asr-model /path/to/local/model
```

The [aggregated results](phone_asr_results.json) include both runs.
The first run used three eSpeak NG sentences in each language, each with
both G.711 codecs, once without added noise and once at nominal 15 dB.
Each language contributes 12 clips from just three phrases. These clips
are correlated. Normalized CER counts character edits, including insertions,
after case folding and removal of spacing and punctuation. Spoken number
words and transcribed digits can disagree. Exact code scoring separately
requires one canonical hyphenated identifier.

| CPU int8 | KO edits / chars | EN | VI | Total CER | Exact codes | Mean ASR per clip |
|---|---:|---:|---:|---:|---:|---:|
| Tiny | 177/160 | 135/316 | 182/248 | 68.23% | 0/36 | 1,754 ms |
| Base | 153/160 | 151/316 | 210/248 | 70.99% | 0/36 | 2,581 ms |

A repeat with identical test settings and a first-turn probe measured
486/724 and 461/724 edits respectively. The ranking changed between runs.
Both models again scored 0/36 on exact codes. Do not infer real caller
accuracy or select a model from these data. First-turn probing also adds
some local processing to benchmark timing. Neither run measures end-to-end
phone latency.

Using the same recognized segments on each side of a paired comparison,
7 Tiny and 5 Base clips reached a dummy downstream guard without confirming
a code on d16fe210. The updated pilot sent 0 of 72 there. No substantive
answer was delivered in either condition. With no recognized code, the
only allowed Core path is an exact generic topic that requests clarification.
Other missing-code turns are withheld. This restricts code-free questions.
The benchmark now counts these paths using an inert guard and never sends
the simulated speech to an answer generator. No transcript is saved.

### Starting a separate inquiry with the telephone keypad

Only the separately approved Core integration can offer this menu. A
reviewed registry must yield 1–8 distinct exact status codes for extensions.
No menu is advertised in demo mode or when the whole list cannot be shown.
After the beep, press 0 to discard the recording and any pending question.
Choose the number announced for the exact status, then 1 for extension
fee or 2 for documents. After hearing the code and topic, press 1 to confirm
or 2 to cancel. Star ends the call. If no code fits, end the call and
contact the responsible office. A question already on the line is never
rewritten with a guessed identifier. The keypad does not replace
provisioning the approved local model, ASR or registry.

The authenticated loopback endpoints GET and POST /keypad/{lang} use a
90-second opaque menu ticket bound to language, code order and a random
nonce. The POST body holds two ASCII digits with application/octet-stream.
X-Menu identifies the menu. The second POST repeats the selection and
includes X-Confirm from the first. Only the confirmed fixed question is
passed to Core. Used nonces are retained in a bounded in-memory set
and expire logically with the ticket. No customer text, code, answer or
recording is stored in this set. The console shows aggregate counts.
An admitted source conflict plays a fixed message without amounts or dates.

The paired integration test lives in Core under artemis_service.sip_replay.
Run it with --voice-dir pointing here and --keypad fee or --keypad documents.
It uses actual loopback DTMF, SIP, RTP, local HTTP and speech synthesis
with fictional records and scripted generation. The SIP harness streams silence during gaps to keep the media clock
active. PJSIP events continue during HTTP and synthesis. These settings are confined
to the harness. They do not establish acceptable performance on a PBX.

### Disposable Asterisk 7000 integration test

[asterisk_check.py](asterisk_check.py) runs a real local Asterisk process
and an authenticated PJSIP softphone. It uses the inbound dialplan sample,
the test endpoint with a temporary password, a local HTTP pilot and the AGI
command loop. The test supplies a private recording directory on /dev/shm.
The ordinary AGI default is still /run/artemis-voice. A synthetic Core fixture
returns a fixed fictional answer through the regular evidence and fee checks.
No ASR or generative model runs. There is no outgoing route or carrier.

Use an unprivileged disposable Debian amd64 environment with only loopback
networking, an executable /tmp and private /dev/shm. Install or stage trusted
Asterisk binaries, modules and their shared libraries separately. The prefix
must contain sbin/asterisk, share/asterisk/documentation and
lib/x86_64-linux-gnu/asterisk/modules. The development test used Debian
Asterisk 24.0.0, PJSUA2 2.15.1.post1, NumPy and the eSpeak NG library option.
No package installation, account creation or DNS lookup is required by the
script. Use trusted source checkouts. Run one disposable PBX at a time.

```bash
export ARTEMIS_ESPEAK_LIBRARY=1
for lang in ko en vi
do
  for codec in PCMU PCMA
  do
    python asterisk_check.py --prefix /path/to/staged/usr \
      --core-dir /path/to/core/experiments/waymaker-ai \
      --lang "$lang" --codec "$codec" || exit 1
  done
done
```

The caller selects the language, enters 0 after the beep, chooses the
single synthetic status and the extension fee, waits for readback, confirms
and ends with star. The check requires exactly one scripted generation,
one released answer, no processing errors, normalized received-waveform
correlation of at least 0.70, hangup and cleanup. confirm_to_agi_play_ms
starts after sending the confirmation digit and ends when AGI starts the
answer playback command. It includes the wait prompt and excludes listening
time, real inference and the final transport delay. It cannot demonstrate
the target latency of live consultation. Local WAV files are for synthetic
traffic only and are removed on normal exit.

On 2026-12-21 the initial local test driver completed six authenticated
Asterisk calls. It used the same AGI logic with a test wrapper to redirect
the scratch directory. The version here passes that directory as an
argument and verifies cleanup. A separate English PCMA check with this
version also passed (0.929 correlation and 1,140 ms to the playback command).

| Initial run | PCMU correlation | PCMA correlation | PCMU confirmation to AGI play | PCMA confirmation to AGI play |
|---|---:|---:|---:|---:|
| Korean | 0.970 | 0.970 | 2,029 ms | 1,997 ms |
| English | 0.957 | 0.959 | 1,179 ms | 1,157 ms |
| Vietnamese | 0.974 | 0.974 | 1,475 ms | 1,535 ms |

One call per condition cannot establish reliability. The PBX logged an
unset indication-tone country. The test supplied its own beep. No carrier,
real microphone, spontaneous caller speech, trained weights or external
number was involved. The separate one-endpoint SIP replay also showed
intermittent correlation failures. Run both checks before any promotion.
