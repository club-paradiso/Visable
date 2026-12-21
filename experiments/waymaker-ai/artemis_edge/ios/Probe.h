#pragma once
typedef struct {
    int tokens;
    double load_ms;
    double first_ms;
    double tokens_per_second;
} EdgeSample;

// One foreground worker only. No generated text crosses this boundary.
EdgeSample measure_gguf(const char *path, const char *prompt);
