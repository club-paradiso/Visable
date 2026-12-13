# Home suggestion comparison

## Decision criteria recorded before comparing candidates

The pre-change Node probe of search-suggest on 29 multilingual code, procedure and tool strings, 30 sweeps, found 0.88 ms/suggestion including 0.40 ms in matchTools alone. The tool lookup normalizes and checks over 800 static terms on each input and constructs hundreds of regexes. Compare unchangedJS, indexed JS and a bounded C++/WASM UTF-16 matcher on this boundary. The WASM candidate must match the optimized JS results exactly, improve median **total** warm suggestion-to-list time by ≥20% and ≥0.3ms, add ≤5ms cold median time to first useful list, and avoid a new >50ms main-thread task. If both meet a 10ms warm p95 synchronous work budget, prefer JS absent those gains. Keep CPU work in a worker only if synchronous UI work threatens the budget. No production WASM downloads until those gates pass.

## Result and scope

Use the JS matcher in `assets/js/search-suggest.js`. It takes a native substring fast path and verifies Latin word boundaries only on hits. The index owns a per-interpreter WeakMap of validated, generated code and task labels. Typed free text is not a cache key here. The production entry page still loads the small suggestion index separately and remains usable when the index fails. It does not load this experiment, a Worker, or WASM.

Local Chromium 158.0.8127.0 on Linux x64, AMD EPYC 9V74, Node 24.24.0, viewport 390 × 844. Six fresh contexts per implementation in rotated order, HTTP loopback, no-store, no network or CPU throttling. Each context fetches and parses the real guidance JS, router, suggestion engine and published index. First result is D-2. Then each of the 24 fixed synthetic probes runs once, one per animation frame. Measurements below use nearest-rank percentiles in milliseconds. The small cold sample is descriptive only.

| Candidate | First list layout p50 | Two-frame proxy p50 | Warm rank p50 | Warm list layout p50 / p95 | Response bytes | Long tasks across runs |
|---|---:|---:|---:|---:|---:|---:|
| 2d3a10c | 38.2 | 39.6 | 1.3 | 2.4 / 14.1 | 404705 | 4 |
| JS | 35.8 | 36.7 | 0.6 | 1.4 / 6.0 | 415009 | 1 |
| JS + C++/WASM | 34.4 | 39.9 | 0.6 | 1.4 / 7.6 | 415547 | 0 |

The isolated list renders actual result labels through layout, without the rest of the home screen. No field Web Vitals, real phone, slow-network, battery or sustained tail claim. The shared host produced a 182 ms long task on one JS run. The heap deltas in the raw file are noisy session deltas rather than peak resident memory or proof of leak freedom. `init` includes compilation, `layout` includes ranking, `first` includes download to first list layout. Warm tuples are [ranking, layout] from the same start. WASM copies the dictionary once and the query per call. The candidate has fixed 192 KiB linear memory, no imports and explicit input/output bounds. Its 538-byte module added median 0.4 ms compilation and 0.6 ms dictionary setup. All 144 warm outputs matched JS exactly. Median warm list time did not improve. It fails the adoption gate. Clang was available as extracted Debian clang-19, libclang-cpp19 and lld-19 19.1.7-3+b1. Rust was not installed. Both would still require the same dictionary encoding, memory ownership and bootstrap boundary.

## Reproduce

From the repository root after installing dev dependencies, with baseline commit available locally and clang++-19 / wasm-ld-19 on PATH:

```sh
sh experiments/search-kernel/build.sh
node experiments/search-kernel/bench.mjs
node scripts/check_search_context.mjs
npm run test:search-waymaker
npm run test:unified-search
npm run test:e2e -- tests/e2e/search-context.spec.mjs --project=mobile-390 --project=desktop-1280
```

Set CHROMIUM for an external executable in the benchmark and PARADISO_PW_EXECUTABLE for Playwright tests. The harness reads the immutable baseline with git show. It patches only the benchmark's in-memory copy of the matcher and rewrites measurements.json. No private queries or documents are used. The root status data is untouched. The 623-query invariant suite and 15-language matrix cover label round trips and routing. The separate context test distinguishes code pairs and form IDs from synthetic ambiguity and typo probes. None of these measure legal accuracy. The actual home tests exercise suggestions, pair selection, ambiguity recovery and Back/Forward/reload. A conventional code or fixed procedure can be bookmarked. Free text is restored by an opaque history key with up to ten tab-scoped session entries, a 30-minute lookup window on reload and an in-memory fallback when storage is blocked. The legacy session guidance choices remain separate.

References: [LLVM wasm-ld](https://lld.llvm.org/WebAssembly.html), [WebAssembly.instantiate](https://developer.mozilla.org/en-US/docs/WebAssembly/Reference/JavaScript_interface/instantiateStatic), [PerformanceLongTaskTiming](https://developer.mozilla.org/en-US/docs/Web/API/PerformanceLongTaskTiming).
