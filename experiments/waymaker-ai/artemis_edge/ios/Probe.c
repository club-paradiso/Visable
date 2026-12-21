#include "Probe.h"
#if __has_include(<llama/llama.h>)
#include <llama/llama.h>
#else
#include <llama.h>
#endif
#include <string.h>
#include <sys/stat.h>
#include <time.h>

static double now(void) {
    struct timespec t;
    clock_gettime(CLOCK_MONOTONIC, &t);
    return t.tv_sec + 1e-9 * t.tv_nsec;
}

EdgeSample measure_gguf(const char *path, const char *prompt) {
    EdgeSample result = {0};
    struct stat file;
    if (!path || !prompt || strlen(prompt) > 256 || stat(path, &file) != 0 ||
        !S_ISREG(file.st_mode) || file.st_size <= 0 || file.st_size > 600000000) return result;

    llama_backend_init();
    struct llama_model_params mp = llama_model_default_params();
    mp.n_gpu_layers = 99;
    double start = now();
    struct llama_model *model = llama_model_load_from_file(path, mp);
    struct llama_context *ctx = NULL;
    struct llama_sampler *sampler = NULL;
    struct llama_batch_ext *batch = NULL;
    if (!model) goto done;
    struct llama_context_params cp = llama_context_default_params();
    cp.n_ctx = 256;
    cp.n_batch = 256;
    ctx = llama_init_from_model(model, cp);
    if (!ctx) goto done;
    const struct llama_vocab *vocab = llama_model_get_vocab(model);
    sampler = llama_sampler_init_greedy();
    batch = llama_batch_ext_init(ctx);
    if (!sampler || !batch || !vocab) goto done;
    double ready = now();
    llama_token ids[192];
    int count = llama_tokenize(vocab, prompt, (int)strlen(prompt), ids, 192, true, false);
    if (count <= 0 || count > 192) goto done;
    llama_pos pos = 0;
    double first = 0, last = 0;
    for (int step = 0; step < 32; step++) {
        llama_batch_ext_clear(batch);
        for (int i = 0; i < count; ++i) {
            int idx = llama_batch_ext_add_token(batch, 0, ids[i]);
            if (idx < 0 || !llama_batch_ext_set_pos(batch, idx, &pos) ||
                !llama_batch_ext_set_output_logits(batch, idx, i == count-1)) goto done;
            ++pos;
        }
        if (llama_process(ctx, LLAMA_PROCESS_TYPE_DECODE, batch) != 0) goto done;
        llama_token next = llama_sampler_sample(sampler, ctx, -1);
        if (next == LLAMA_TOKEN_NULL) goto done;
        if (llama_vocab_is_eog(vocab, next)) break;
        last = now();
        if (step == 0) first = last;
        result.tokens++;
        ids[0] = next;
        count = 1;
    }
    result.load_ms = (ready-start)*1000;
    if (result.tokens) result.first_ms = (first-ready)*1000;
    if (last > first && result.tokens > 1) result.tokens_per_second = (result.tokens-1)/(last-first);
done:
    if (batch) llama_batch_ext_free(batch);
    if (sampler) llama_sampler_free(sampler);
    if (ctx) llama_free(ctx);
    if (model) llama_model_free(model);
    llama_backend_free();
    if (result.load_ms == 0) result.tokens = 0;
    return result;
}
