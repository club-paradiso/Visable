// iOS 16.4+, Swift 5 language mode. Standalone lab, no microphone or network client.
import SwiftUI
import AVFoundation
import Speech
import Darwin

private let samples = [
    ("ko-KR", "디 투 비자를 연장하고 싶습니다"),
    ("en-US", "I want to extend my D two visa"),
    ("vi-VN", "Tôi muốn gia hạn thị thực D hai")
]
private func clockMS() -> Double { ProcessInfo.processInfo.systemUptime * 1000 }
private func peakBytes() -> Int {
    var usage = rusage()
    return getrusage(RUSAGE_SELF, &usage) == 0 ? Int(usage.ru_maxrss) : -1
}
private func number(_ x: Double) -> String { String(format: "%.2f", x) }

// Copy callback-owned PCM before returning to the speech synthesizer.
private func copyPCM(_ source: AVAudioPCMBuffer) -> AVAudioPCMBuffer? {
    guard let target = AVAudioPCMBuffer(pcmFormat: source.format, frameCapacity: source.frameLength) else { return nil }
    target.frameLength = source.frameLength
    let from = UnsafeMutableAudioBufferListPointer(source.mutableAudioBufferList)
    let to = UnsafeMutableAudioBufferListPointer(target.mutableAudioBufferList)
    guard from.count == to.count else { return nil }
    for i in from.indices {
        guard let dst = to[i].mData, let src = from[i].mData,
              from[i].mDataByteSize <= to[i].mDataByteSize else { return nil }
        memcpy(dst, src, Int(from[i].mDataByteSize))
    }
    return target
}

@MainActor
final class EdgeLab: ObservableObject {
    @Published var log = ""
    @Published var busy = false
    @Published var index = 0
    @Published var repeatCount = 1
    @Published var offlineTest = false
    @Published private(set) var handoff: URL?
    private var hybridText: String?
    private func loadExample() -> String? {
        guard let url = Bundle.main.url(forResource: "profile", withExtension: "json"),
              let data = try? Data(contentsOf: url),
              let profile = try? JSONDecoder().decode([String:[String:String]].self, from: data) else { return nil }
        return profile[String(sample.0.prefix(2))]?["extension"]
    }
    private func allowHandoff(_ text: String) {
        // The fragment contains an enumerated sample selector only. No inference or
        // submission occurs until the operator checks the text and enters a lab key.
        guard let expected = hybridText, kind == "hybrid", !offlineTest,
              let origin = Bundle.main.object(forInfoDictionaryKey: "EdgeLabOrigin") as? String,
              let url = URLComponents(string: origin), url.scheme == "https", url.port == 8443,
              let host = url.host, host.range(of: "^[a-zA-Z0-9-]+[.]local$", options: .regularExpression) != nil,
              url.user == nil, url.password == nil, url.path.isEmpty, url.query == nil, url.fragment == nil
        else { return }
        func normalize(_ s: String) -> String {
            s.precomposedStringWithCanonicalMapping.lowercased()
                .trimmingCharacters(in: CharacterSet(charactersIn: " .?!"))
        }
        guard normalize(text) == normalize(expected) else { return }
        handoff = URL(string: "https://\(host):8443/#extension-\(sample.0.prefix(2))")
    }
    private var tts = AVSpeechSynthesizer()
    private var recognition: SFSpeechRecognitionTask?
    private var recognizer: SFSpeechRecognizer?
    private var player: AVAudioPlayer?
    private var deadline: Task<Void, Never>?
    private var buffers: [AVAudioPCMBuffer] = []
    private var phase = UUID()
    private var remaining = 0
    private var start = 0.0
    private var initialBattery: Float = -1
    private var failed = 0
    private var kind = ""
    private var sample: (String,String) { samples[index] }
    private var thermal: Int { ProcessInfo.processInfo.thermalState.rawValue }
    private var hot: Bool { thermal >= ProcessInfo.ThermalState.serious.rawValue }
    private var voice: AVSpeechSynthesisVoice? {
        AVSpeechSynthesisVoice.speechVoices().first { $0.language == sample.0 }
    }
    private func phrase(_ voice: AVSpeechSynthesisVoice, _ text: String) -> AVSpeechUtterance {
        let u = AVSpeechUtterance(string: text)
        u.voice = voice
        return u
    }
    func listen(_ apple: Bool) {
        player?.stop()
        tts.stopSpeaking(at: .immediate)
        if apple, let v = voice { tts.speak(phrase(v, sample.1)) }
        else if !apple, let url = Bundle.main.url(forResource: sample.0, withExtension: "wav"),
                let audio = try? AVAudioPlayer(contentsOf: url) {
            player = audio
            audio.play()
        } else { log += "playback unavailable\n" }
    }
    func begin(_ mode: String) {
        guard !busy, !hot else { log += "busy/thermal stop\n"; return }
        player?.stop()
        tts.stopSpeaking(at: .immediate)
        tts = AVSpeechSynthesizer()
        handoff = nil
        hybridText = mode == "hybrid" ? loadExample() : nil
        if mode == "hybrid" && hybridText == nil { log = "profile.json missing"; return }
        kind = mode
        busy = true
        failed = 0
        remaining = repeatCount
        UIDevice.current.isBatteryMonitoringEnabled = true
        initialBattery = UIDevice.current.batteryLevel
        start = clockMS()
        #if targetEnvironment(simulator)
        let host = "simulator"
        #else
        let host = "physical-device"
        #endif
        log = "\(host) iOS=\(UIDevice.current.systemVersion) mode=\(kind) locale=\(sample.0) offlineDeclared=\(offlineTest) runs=\(remaining) battery0=\(initialBattery) power0=\(UIDevice.current.batteryState.rawValue) thermal0=\(thermal)\n"
        if mode == "gguf" { run(); return }
        SFSpeechRecognizer.requestAuthorization { [weak self] _ in
            DispatchQueue.main.async { self?.run() }
        }
    }
    private func run() {
        if hot || UIApplication.shared.applicationState != .active {
            log += "stopped before next run\n"
            finish()
            return
        }
        let id = UUID()
        phase = id
        let t = clockMS()
        if kind == "gguf" {
            #if EDGE_LLAMA
            guard let path = Bundle.main.path(forResource: "edge", ofType: "gguf") else {
                log += "missing GGUF\n"; finish(); return
            }
            let text = sample.1
            DispatchQueue.global(qos: .userInitiated).async {
                let result = measure_gguf(path, text)
                DispatchQueue.main.async {
                    guard self.phase == id else { return }
                    if result.tokens < 1 { self.complete(false, "no tokens"); return }
                    let speed = result.tokens > 1 ? number(result.tokens_per_second) : "NA"
                    self.complete(true, "loadMs=\(number(result.load_ms)) firstMs=\(number(result.first_ms)) tokens=\(result.tokens) decodeTPS=\(speed)")
                }
            }
            #else
            log += "GGUF not linked\n"
            finish()
            #endif
            return
        }
        deadline = Task { [weak self] in
            do { try await Task.sleep(nanoseconds: 30_000_000_000) } catch { return }
            guard let self = self, self.phase == id else { return }
            self.tts.stopSpeaking(at: .immediate)
            self.complete(false, "timeout")
        }
        if kind != "apple" && kind != "hybrid" {
            let name = sample.0 + (kind == "espeak" ? "" : "-" + kind)
            guard let url = Bundle.main.url(forResource: name, withExtension: "wav") else {
                complete(false, "missing synthetic WAV"); return
            }
            recognize(SFSpeechURLRecognitionRequest(url: url), id)
            return
        }
        guard let v = voice else { complete(false, "voice unavailable"); return }
        log += "voice=\(v.identifier) "
        tts.write(phrase(v, hybridText ?? sample.1)) { [weak self] buffer in
            let pcm = buffer as? AVAudioPCMBuffer
            let end = pcm?.frameLength == 0
            let chunk = end ? nil : pcm.flatMap(copyPCM)
            let elapsed = clockMS() - t
            DispatchQueue.main.async {
                guard let self = self, self.phase == id else { return }
                if end {
                    self.log += "ttsMs=\(number(elapsed)) "
                    guard !self.buffers.isEmpty else { self.complete(false, "empty audio"); return }
                    self.recognize(SFSpeechAudioBufferRecognitionRequest(), id)
                } else if let chunk = chunk {
                    if self.buffers.isEmpty { self.log += "firstBufferMs=\(number(elapsed)) " }
                    self.buffers.append(chunk)
                } else { self.complete(false, "PCM unavailable") }
            }
        }
    }
    private func recognize(_ request: SFSpeechRecognitionRequest, _ id: UUID) {
        guard SFSpeechRecognizer.authorizationStatus() == .authorized,
              let stt = SFSpeechRecognizer(locale: Locale(identifier: sample.0)),
              stt.supportsOnDeviceRecognition, stt.isAvailable else {
            complete(false, "local STT unavailable"); return
        }
        recognizer = stt
        request.requiresOnDeviceRecognition = true
        request.shouldReportPartialResults = false
        let t = clockMS()
        recognition = stt.recognitionTask(with: request) { [weak self] result, error in
            guard result?.isFinal == true || error != nil else { return }
            let text = result?.bestTranscription.formattedString
            DispatchQueue.main.async {
                guard let self = self, self.phase == id else { return }
                guard error == nil, let text = text else { self.complete(false,"local STT error"); return }
                let fold: (String) -> String = { $0.lowercased().filter { $0.isLetter || $0.isNumber } }
                let exact = fold(text) == fold(self.hybridText ?? self.sample.1)
                if self.remaining == 1 { self.allowHandoff(text) }
                let pattern = "(?<![A-Z0-9-])D-2(?![A-Z0-9-])"
                let code = text.uppercased().range(of: pattern, options: .regularExpression) != nil
                self.complete(true,"sttMs=\(number(clockMS()-t)) phraseMatch=\(exact) canonicalD2Present=\(code)")
            }
        }
        if let audio = request as? SFSpeechAudioBufferRecognitionRequest {
            for pcm in buffers { audio.append(pcm) }
            audio.endAudio()
        }
    }
    private func complete(_ success: Bool, _ summary: String) {
        phase = UUID()
        deadline?.cancel()
        recognition?.cancel()
        recognition = nil
        recognizer = nil
        buffers.removeAll()
        if !success { failed += 1 }
        remaining -= 1
        log += "\(summary) peakRSSBytes=\(peakBytes()) thermal=\(thermal)\n"
        if remaining > 0 && success && !hot {
            Task { try? await Task.sleep(nanoseconds: 400_000_000); run() }
        } else { finish() }
    }
    private func finish() {
        let device = UIDevice.current
        let battery = device.batteryLevel
        let delta = battery < 0 || initialBattery < 0 ? "NA" : number(Double(initialBattery - battery)*100)
        log += "elapsedMs=\(number(clockMS()-start)) failed=\(failed) unrun=\(remaining) batteryEnd=\(battery) powerEnd=\(device.batteryState.rawValue) deltaPoints=\(delta) thermalEnd=\(thermal)\n"
        device.isBatteryMonitoringEnabled = false
        busy = false
    }
}

struct ContentView: View {
    @StateObject private var lab = EdgeLab()
    var body: some View {
        Form {
            Section("Artemis Edge · 합성 예문 전용") {
                Picker("언어", selection: $lab.index) {
                    ForEach(samples.indices, id: \.self) { i in Text(samples[i].0).tag(i) }
                }
                Stepper("반복 \(lab.repeatCount)회", value: $lab.repeatCount, in: 1...20)
                Toggle("비행기 모드 및 Wi-Fi 꺼짐 직접 확인", isOn: $lab.offlineTest)
                Text(samples[lab.index].1)
                Button("Apple 듣기") { lab.listen(true) }
                Button("eSpeak NG 8 kHz 듣기") { lab.listen(false) }
                Button("Hybrid · D-2 합성 예문 인식") { lab.begin("hybrid") }
                if !lab.offlineTest, let target = lab.handoff,
                   target.fragment == "extension-" + String(samples[lab.index].0.prefix(2)) {
                    Link("일치한 예문을 브라우저에서 확인", destination: target)
                }
                Button("Apple 합성 → 기기 내 인식") { lab.begin("apple") }
                ForEach(["espeak","mulaw","alaw"], id: \.self) { kind in
                    Button("\(kind) → 기기 내 인식") { lab.begin(kind) }
                }
                #if EDGE_LLAMA
                Button("경량 GGUF 측정") { lab.begin("gguf") }
                #endif
            }.disabled(lab.busy)
            Section("측정 기록") {
                if lab.busy { ProgressView() }
                Text(lab.log).font(.system(.caption, design: .monospaced)).textSelection(.enabled)
                if !lab.busy && !lab.log.isEmpty { ShareLink(item: lab.log) }
            }
        }
    }
}
