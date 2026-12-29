"""Optional eSpeak NG shared-library frontend. Run in a child process per voice.

Isolate native global callback state. Only stdin carries text. PCM goes to stdout.
"""
import ctypes as ct
import sys


def render(lang, text, *, rate=155, pitch=None):
    import espeakng_loader

    if lang not in {"ko", "en", "vi"} or not 0 < len(text) <= 4096:
        raise ValueError("Unsupported synthesis input")
    lib = espeakng_loader.load_library()
    sample_rate = lib.espeak_Initialize(2, 0, espeakng_loader.get_data_path().encode(), 0)
    if sample_rate != 22050 or lib.espeak_SetVoiceByName(lang.encode()) != 0:
        raise RuntimeError("Voice or sample rate unavailable")
    data = bytearray()

    @ct.CFUNCTYPE(ct.c_int, ct.c_void_p, ct.c_int, ct.c_void_p)
    def receive(samples, count, _events):
        if samples and count:
            data.extend(ct.string_at(samples, count * 2))
        return int(len(data) > 22050 * 2 * 120)

    lib.espeak_SetSynthCallback(receive)
    if not 100 <= rate <= 220 or pitch is not None and not 20 <= pitch <= 80:
        raise ValueError("Unsupported synthesis parameters")
    lib.espeak_SetParameter(1, rate, 0)
    if pitch is not None:
        lib.espeak_SetParameter(3, pitch, 0)
    code = lib.espeak_Synth(text, ct.c_size_t(len(text) + 1), 0, 1, 0, 1, None, None)
    if code or not data or len(data) > 22050 * 2 * 120:
        raise RuntimeError("Synthesis failed")
    return data


if __name__ == "__main__":
    sys.stdout.buffer.write(render(sys.argv[1], sys.stdin.buffer.read(4097)))
