// Hold the orb and talk. What’s said is turned into words on this iPhone and nowhere else, shown as it’s said, and given to the page once they
// let go. The sound itself is never kept, not even for a moment after it’s been heard.
import AVFoundation
import Observation
import Speech
import UIKit

@MainActor @Observable final class Hearing {
  static let shared = Hearing()
  enum State { case off, starting, on, ending }

  private(set) var state: State = .off
  /// All of it so far. It stays as it was once they’ve let go, so that it can travel up into the page, until the next time.
  private(set) var text = ""
  /// How many of its characters won’t change now.
  private(set) var settled = 0
  /// How loud it’s been, 0 to 1, newest last.
  private(set) var level = [Float](repeating: 0, count: HearSums.bars)
  /// Why it isn’t listening, in words for them. Whoever shows it lets it go.
  var why: String?

  /// Names it might hear: their people, routes and trips, as the page gave them for the iPhone’s own search. Never kept anywhere but here.
  @ObservationIgnored var names: [String] = []

  @ObservationIgnored private var heard = HearText()
  @ObservationIgnored private var on = "/"
  /// Which time this is, so that anything late from the time before is passed over.
  @ObservationIgnored private var nth = 0
  @ObservationIgnored private var hasLetGo = false
  @ObservationIgnored private let mic = HearMic()
  @ObservationIgnored private var pipe: HearPipe?
  @ObservationIgnored private var writer: HearWriter?
  @ObservationIgnored private var begun: Task<Void, Never>?
  /// There’s something writing down what’s said. Until then it’s waiting in the pipe.
  @ObservationIgnored private var hasBegun = false
  @ObservationIgnored private var limit: Task<Void, Never>?
  @ObservationIgnored private var watching: [NSObjectProtocol] = []
  /// Bars that have been heard and not shown yet: sound comes ten times a second, and the wave moves thirty.
  @ObservationIgnored private var bars: [Float] = []
  @ObservationIgnored private var showing: Task<Void, Never>?
  @ObservationIgnored private var gotReady = Date.distantPast

  /// The longest somebody can go on for, in seconds.
  private static let longest: UInt64 = 120

  private init() {}

  // MARK: - Whether it can

  /// It’s no until it’s known, and whatever shows it is drawn again once it is.
  private var isAble = false
  @ObservationIgnored private var looked = Date.distantPast
  @ObservationIgnored private var looking: Task<Void, Never>?
  /// Only where the phone does it by itself. iOS has been seen to take many seconds to say, so nothing that’s being drawn waits for it. (A phone can become able to, once it’s
  /// fetched their language, so a no is asked again.)
  static var can: Bool {
    let its = shared
    if !its.isAble, its.looking == nil, Date().timeIntervalSince(its.looked) > 60 { its.looks() }
    return its.isAble
  }
  /// The same, for whoever has a moment to wait, and no longer than that.
  static func known() async -> Bool {
    for _ in 0..<15 {
      if can || shared.looking == nil { break }
      try? await Task.sleep(nanoseconds: 100_000_000)
    }
    return can
  }
  /// They’ve said it can’t use the microphone, so there’s no use offering it.
  static var isRefused: Bool { AVAudioApplication.shared.recordPermission == .denied }
  private func looks() {
    looking = Task {
      let now = await Task.detached(priority: .userInitiated) { Self.canNow() }.value
      looked = Date()
      looking = nil
      if isAble != now { isAble = now }
    }
  }
  private nonisolated static func canNow() -> Bool {
    if #available(iOS 26.0, *), SpeechTranscriber.isAvailable { return true }
    return HearOlder.recognizer() != nil
  }

  /// Ask’s opened: their language is fetched now if it isn’t here, so that the first time they hold it there’s nothing to wait for.
  func ready() {
    guard #available(iOS 26.0, *), Date().timeIntervalSince(gotReady) > 600, AVAudioApplication.shared.recordPermission != .denied else { return }
    Task {
      guard await Self.known(), Date().timeIntervalSince(gotReady) > 600 else { return }
      gotReady = Date()
      await HearNow.fetch()
    }
  }

  // MARK: - Talking

  /// They’ve held the orb, on the page at `path`.
  func start(on path: String) async {
    guard state == .off else { return }
    nth += 1
    let mine = nth
    on = path
    hasLetGo = false
    clear()
    why = nil
    guard Self.can else {
      why = "This iPhone can’t turn what you say into words. You can type it."
      return
    }
    state = .starting
    Mind.shared.ready()

    // (asked only now, the first time it’s held, and iOS’s question takes the finger off the orb)
    let wasAsked = AVAudioApplication.shared.recordPermission != .undetermined
    guard await Self.mayListen() else { return end(mine, "InFlite can’t use the microphone. You can turn it on in Settings.") }
    guard mine == nth else { return }
    let writer: HearWriter
    if #available(iOS 26.0, *), let now = await HearNow.best(names: names) {
      writer = now
    } else {
      guard let older = HearOlder.recognizer() else { return end(mine, HearSums.getting) }
      guard await HearOlder.may() else { return end(mine, "InFlite can’t turn what you say into words. You can turn on Speech Recognition in Settings.") }
      writer = HearOlder(older, names: names)
    }
    guard mine == nth else { return }
    if hasLetGo { return end(mine, wasAsked ? nil : "Ready. Hold it and talk.") }

    let pipe = HearPipe { [weak self] new in
      Task { @MainActor in
        guard let self, self.nth == mine else { return }
        self.show(new)
      }
    }
    do { try await mic.start(pipe) } catch {
      guard mine == nth else { return }
      return end(mine, "Something else is using the microphone. Try again in a moment.")
    }
    guard mine == nth else { return mic.stop(pipe) }
    if hasLetGo {
      mic.stop(pipe)
      return end(mine, nil)
    }
    self.pipe = pipe
    self.writer = writer
    state = .on
    watch(mine)
    // (the microphone’s on already: what’s said while the words are being got ready is waiting for them)
    begun = Task { @MainActor in
      do {
        try await writer.begin(pipe) { [weak self] words, isFinal, isWhole in
          guard let self, self.nth == mine else { return }
          self.hear(words, isFinal: isFinal, isWhole: isWhole)
        }
        if self.nth == mine { self.hasBegun = true }
      } catch {
        if self.nth == mine { self.drop(error is HearGetting ? HearSums.getting : "That didn’t work. Try again in a moment.") }
      }
    }
    limit = Task { @MainActor in
      do { try await Task.sleep(nanoseconds: Self.longest * 1_000_000_000) } catch { return }
      if self.nth == mine { await self.finish() }
    }
  }

  /// They’ve let go: what’s left of it is worked out, and the page is told what they said.
  func finish() async {
    if state == .starting { hasLetGo = true }
    guard state == .on else { return }
    let mine = nth
    state = .ending
    // (people let go on the last word and not after it)
    try? await Task.sleep(nanoseconds: 220_000_000)
    guard mine == nth else { return }
    if let pipe {
      mic.stop(pipe)
      pipe.close()
    }
    let begun = begun, writer = writer
    await Self.within(4) {
      await begun?.value
      await writer?.finish()
    }
    guard mine == nth else { return }
    // (anything it says after this is too late, and it’s put down if it was slow)
    nth += 1
    writer?.cancel()
    let hadBegun = hasBegun
    let said = String(heard.text.trimmingCharacters(in: .whitespacesAndNewlines).prefix(2000))
    rest()
    state = .off
    if said.isEmpty { why = why ?? HearSums.nothing(hasBegun: hadBegun) } else if let held = MindHolds.shared.takes(on: on) {
      // (said of a figure they’re holding, as what’s typed then is)
      Native.shared.press(held, value: said)
    } else { Native.shared.asked(said, on: on) }
  }

  /// They thought better of it, or it’s been taken away: nothing’s said to the page.
  func cancel() {
    guard state != .off else { return }
    drop(nil)
  }

  /// Once nobody’s talking, and the microphone’s been given back: whoever else has something to say waits for this.
  func over() async {
    repeat {
      while state != .off { try? await Task.sleep(nanoseconds: 200_000_000) }
      await mic.rest()
    } while state != .off
  }

  /// Someone else is here, or nobody.
  func forget() {
    cancel()
    clear()
    names = []
    why = nil
  }

  // MARK: - As it goes

  private func hear(_ words: String, isFinal: Bool, isWhole: Bool) {
    if isWhole { heard.hear(whole: words, isFinal: isFinal) } else { heard.hear(words, isFinal: isFinal) }
    if text != heard.text { text = heard.text }
    if settled != heard.settled { settled = heard.settled }
  }

  private func show(_ new: [Float]) {
    bars.append(contentsOf: new)
    guard showing == nil else { return }
    showing = Task { @MainActor in
      while !Task.isCancelled, !self.bars.isEmpty {
        // (never more than a moment behind)
        let some = max(1, self.bars.count / 5)
        self.level = HearSums.pushed(self.level, Array(self.bars.prefix(some)))
        self.bars.removeFirst(some)
        try? await Task.sleep(nanoseconds: 33_000_000)
      }
      if !Task.isCancelled { self.showing = nil }
    }
  }

  /// A call, another app, the phone locked: it stops, and says so. What they’d said isn’t asked, as they hadn’t finished.
  private func watch(_ mine: Int) {
    let notes = NotificationCenter.default
    func on(_ name: Notification.Name, _ what: @escaping @MainActor (Hearing, Notification) -> Void) {
      let seen = notes.addObserver(forName: name, object: nil, queue: .main) { [weak self] note in
        MainActor.assumeIsolated {
          guard let self, self.nth == mine, self.state != .off else { return }
          what(self, note)
        }
      }
      watching.append(seen)
    }
    on(AVAudioSession.interruptionNotification) { me, note in
      guard note.userInfo?[AVAudioSessionInterruptionTypeKey] as? UInt == AVAudioSession.InterruptionType.began.rawValue else { return }
      me.drop("Something else needed the microphone. Hold it and say it again.")
    }
    on(AVAudioSession.mediaServicesWereResetNotification) { me, _ in me.drop("That didn’t work. Try again in a moment.") }
    on(UIApplication.didEnterBackgroundNotification) { me, _ in me.drop(nil) }
    // (headphones put in or taken out: the same words go on from another microphone)
    on(.AVAudioEngineConfigurationChange) { me, _ in
      guard me.state == .on, let pipe = me.pipe else { return }
      Task { @MainActor in
        do { try await me.mic.again(pipe) } catch { if me.nth == mine { me.drop("Something else needed the microphone. Hold it and say it again.") } }
      }
    }
  }

  // MARK: - Stopping

  private func clear() {
    heard = HearText()
    if !text.isEmpty { text = "" }
    if settled != 0 { settled = 0 }
    level = [Float](repeating: 0, count: HearSums.bars)
  }
  /// It never got as far as listening.
  private func end(_ mine: Int, _ why: String?) {
    guard mine == nth else { return }
    state = .off
    self.why = why
  }
  private func drop(_ why: String?) {
    nth += 1
    if let pipe { mic.stop(pipe) }
    writer?.cancel()
    rest()
    clear()
    state = .off
    self.why = why
  }
  private func rest() {
    pipe?.close()
    pipe = nil
    writer = nil
    begun = nil
    hasBegun = false
    limit?.cancel()
    limit = nil
    showing?.cancel()
    showing = nil
    bars = []
    for one in watching { NotificationCenter.default.removeObserver(one) }
    watching = []
  }

  private static func mayListen() async -> Bool {
    switch AVAudioApplication.shared.recordPermission {
    case .granted: return true
    case .denied: return false
    default: return await AVAudioApplication.requestRecordPermission()
    }
  }

  /// Something that’s given so many seconds and no more.
  fileprivate static func within(_ seconds: Double, _ what: @escaping @MainActor () async -> Void) async {
    let _: Void? = try? await withCheckedThrowingContinuation { (next: CheckedContinuation<Void, Error>) in
      let done = Once(next)
      let going = Task { @MainActor in
        await what()
        done.give(.success(()))
      }
      Task {
        try? await Task.sleep(nanoseconds: UInt64(seconds * 1_000_000_000))
        going.cancel()
        done.give(.success(()))
      }
    }
  }
}

/// Their language isn’t on the phone yet.
private struct HearGetting: Error {}

// MARK: - The microphone

/// It’s started and stopped on a line of its own, as either can take a while and the screen’s moving.
private final class HearMic: @unchecked Sendable {
  private let line = DispatchQueue(label: "inflite.hearing", qos: .userInteractive)
  private var engine: AVAudioEngine?
  /// Who it’s listening for. One that’s let go late mustn’t stop the one that came after.
  private var whose: HearPipe?

  func start(_ pipe: HearPipe) async throws { try await done { try self.begin(pipe) } }
  /// The same again, from whichever microphone it is now.
  func again(_ pipe: HearPipe) async throws {
    try await done {
      // (an engine stops itself when what it’s listening to changes: one that’s still going has nothing the matter with it)
      guard self.whose === pipe, let engine = self.engine, !engine.isRunning else { return }
      self.quiet()
      try self.listen(pipe)
    }
  }
  func stop(_ pipe: HearPipe) {
    line.async {
      guard self.whose === pipe else { return }
      self.whose = nil
      self.quiet()
      self.giveBack()
    }
  }

  /// Once it’s done all it’s been told to.
  func rest() async { await withCheckedContinuation { next in line.async { next.resume() } } }

  private func done(_ what: @escaping () throws -> Void) async throws {
    try await withCheckedThrowingContinuation { (next: CheckedContinuation<Void, Error>) in line.async { next.resume(with: Result(catching: what)) } }
  }

  private func begin(_ pipe: HearPipe) throws {
    quiet()
    whose = pipe
    let session = AVAudioSession.sharedInstance()
    do {
      // (their music stops while they talk, and goes on after)
      try session.setCategory(.record, mode: .default)
      try? session.setAllowHapticsAndSystemSoundsDuringRecording(true)
      try session.setActive(true)
      try listen(pipe)
    } catch {
      whose = nil
      quiet()
      giveBack()
      throw error
    }
  }

  private func listen(_ pipe: HearPipe) throws {
    let engine = AVAudioEngine(), input = engine.inputNode, format = input.outputFormat(forBus: 0)
    // (in a call there’s a microphone with nothing in it, and listening to that would end the app)
    guard format.sampleRate > 0, format.channelCount > 0 else { throw BridgeCode.off }
    input.installTap(onBus: 0, bufferSize: 1024, format: format) { buffer, _ in pipe.take(buffer) }
    engine.prepare()
    do { try engine.start() } catch {
      input.removeTap(onBus: 0)
      throw error
    }
    self.engine = engine
  }

  private func quiet() {
    guard let engine else { return }
    engine.inputNode.removeTap(onBus: 0)
    engine.stop()
    self.engine = nil
  }
  private func giveBack() {
    let session = AVAudioSession.sharedInstance()
    try? session.setActive(false, options: .notifyOthersOnDeactivation)
    try? session.setCategory(.soloAmbient, mode: .default)
  }
}

/// Between the microphone and whatever writes it down. It holds what’s said until there’s something to write it, and says how loud it is.
private final class HearPipe: @unchecked Sendable {
  private let lock = NSLock()
  private var early: [AVAudioPCMBuffer] = []
  private var sink: ((AVAudioPCMBuffer) -> Void)?
  private var isClosed = false
  private let loud: @Sendable ([Float]) -> Void

  init(loud: @escaping @Sendable ([Float]) -> Void) { self.loud = loud }

  /// (on the microphone’s own thread)
  func take(_ buffer: AVAudioPCMBuffer) {
    lock.lock()
    let isOver = isClosed
    if !isOver {
      if let sink { sink(buffer) } else if early.count < 600, let copy = Self.copy(buffer) { early.append(copy) }
    }
    lock.unlock()
    if !isOver { loud(Self.levels(buffer)) }
  }
  func open(_ sink: @escaping (AVAudioPCMBuffer) -> Void) {
    lock.lock()
    for one in early { sink(one) }
    early = []
    self.sink = sink
    lock.unlock()
  }
  /// Nothing more comes, but what’s waiting is still there for whatever’s about to open it.
  func close() {
    lock.lock()
    isClosed = true
    lock.unlock()
  }

  /// One bar for each thirtieth of a second.
  private static func levels(_ buffer: AVAudioPCMBuffer) -> [Float] {
    guard let sound = buffer.floatChannelData?[0], buffer.frameLength > 0 else { return [] }
    let all = Int(buffer.frameLength), each = max(256, Int(buffer.format.sampleRate / 30))
    let many = max(1, all / each), size = all / many
    return (0..<many).map { n in
      var sum: Float = 0
      for i in (n * size)..<((n + 1) * size) { sum += sound[i * buffer.stride] * sound[i * buffer.stride] }
      return HearSums.level((sum / Float(size)).squareRoot())
    }
  }

  /// (the microphone uses the same few again and again)
  private static func copy(_ buffer: AVAudioPCMBuffer) -> AVAudioPCMBuffer? {
    guard let out = AVAudioPCMBuffer(pcmFormat: buffer.format, frameCapacity: buffer.frameLength) else { return nil }
    out.frameLength = buffer.frameLength
    let from = UnsafeMutableAudioBufferListPointer(buffer.mutableAudioBufferList), to = UnsafeMutableAudioBufferListPointer(out.mutableAudioBufferList)
    for (a, b) in zip(from, to) {
      guard let source = a.mData, let place = b.mData else { continue }
      memcpy(place, source, Int(min(a.mDataByteSize, b.mDataByteSize)))
    }
    return out
  }
}

// MARK: - Writing it down

/// What turns it into words: iOS 26’s way, or the one before.
@MainActor private protocol HearWriter: AnyObject {
  /// `heard` is told the words, whether they’re final, and whether they’re all of it since the last pause.
  func begin(_ pipe: HearPipe, heard: @escaping @MainActor (String, Bool, Bool) -> Void) async throws
  func finish() async
  func cancel()
}

@available(iOS 26.0, *)
@MainActor private final class HearNow: HearWriter {
  /// The general one, or the one the keyboard uses, which more phones and more languages have.
  private enum Ear {
    /// (and what its spelling’s checked in, for names)
    case speech(SpeechTranscriber, String?)
    case typing(DictationTranscriber)
    var module: any SpeechModule {
      switch self {
      case .speech(let one, _): return one
      case .typing(let one): return one
      }
    }
  }

  private let ears: [Ear]
  private let names: [String]
  private var analyzer: SpeechAnalyzer?
  private var feed: AsyncStream<AnalyzerInput>.Continuation?
  private var listening: Task<Void, Never>?
  private var isOver = false

  private init(_ ears: [Ear], names: [String]) {
    self.ears = ears
    self.names = names
  }

  static func best(names: [String]) async -> HearNow? {
    let ears = await ears()
    return ears.isEmpty ? nil : HearNow(ears, names: names)
  }

  /// For the first language of theirs there’s anything for, the better one first.
  private static func ears() async -> [Ear] {
    for wish in HearSums.wishes(Locale.preferredLanguages) {
      let theirs = Locale(identifier: wish)
      var out: [Ear] = []
      if SpeechTranscriber.isAvailable, let its = await SpeechTranscriber.supportedLocale(equivalentTo: theirs) {
        let one = SpeechTranscriber(locale: its, transcriptionOptions: [], reportingOptions: [.volatileResults, .fastResults, .alternativeTranscriptions], attributeOptions: [])
        out.append(.speech(one, HearSums.tongue(its.identifier, of: UITextChecker.availableLanguages)))
      }
      if let its = await DictationTranscriber.supportedLocale(equivalentTo: theirs) {
        out.append(
          .typing(
            DictationTranscriber(locale: its, contentHints: [.shortForm], transcriptionOptions: [.punctuation], reportingOptions: [.volatileResults, .frequentFinalization], attributeOptions: [])))
      }
      if !out.isEmpty { return out }
    }
    return []
  }

  /// What’s to be fetched before it can be used. Nil when it’s all here.
  private static func missing(_ ear: Ear) async throws -> AssetInstallationRequest? {
    do { return try await AssetInventory.assetInstallationRequest(supporting: [ear.module]) } catch {
      // (an app may hold only so many languages: those from before make way)
      for old in await AssetInventory.reservedLocales { _ = await AssetInventory.release(reservedLocale: old) }
      return try await AssetInventory.assetInstallationRequest(supporting: [ear.module])
    }
  }
  static func fetch() async {
    guard let best = await ears().first, let wanted = try? await missing(best) else { return }
    try? await wanted.downloadAndInstall()
  }

  func begin(_ pipe: HearPipe, heard: @escaping @MainActor (String, Bool, Bool) -> Void) async throws {
    guard let ear = await usable() else {
      Task { await Self.fetch() }
      throw HearGetting()
    }
    // (it was given up on while their language was being fetched)
    guard !isOver else { throw CancellationError() }
    let analyzer = SpeechAnalyzer(modules: [ear.module], options: SpeechAnalyzer.Options(priority: .userInitiated, modelRetention: .lingering))
    self.analyzer = analyzer
    if !names.isEmpty {
      let context = AnalysisContext()
      context.contextualStrings = [.general: Array(names.prefix(100))]
      try? await analyzer.setContext(context)
    }
    guard let format = await SpeechAnalyzer.bestAvailableAudioFormat(compatibleWith: [ear.module]) else { throw HearGetting() }
    try await analyzer.prepareToAnalyze(in: format)
    let (sound, feed) = AsyncStream<AnalyzerInput>.makeStream()
    self.feed = feed
    listening = Task { @MainActor in
      do {
        switch ear {
        case .speech(let one, let tongue):
          for try await part in one.results {
            let first = String(part.text.characters)
            // (only once it won’t change, or a word would go to and fro as they talk)
            heard(part.isFinal ? named(first, part.alternatives.map { String($0.characters) }, tongue) : first, part.isFinal, false)
          }
        case .typing(let one): for try await part in one.results { heard(String(part.text.characters), part.isFinal, false) }
        }
      } catch {}
    }
    try await analyzer.start(inputSequence: sound)
    let turner = HearTurner(format)
    pipe.open { buffer in if let turned = turner.turned(buffer) { feed.yield(AnalyzerInput(buffer: turned)) } }
  }

  /// The general one isn’t told any names, so theirs are looked for in what it heard.
  private func named(_ words: String, _ others: [String], _ tongue: String?) -> String {
    guard let tongue, !names.isEmpty else { return words }
    let speller = UITextChecker()
    let isRight = { (word: String) -> Bool in
      let all = NSRange(location: 0, length: word.utf16.count)
      return speller.rangeOfMisspelledWord(in: word, range: all, startingAt: 0, wrap: false, language: tongue).location == NSNotFound
    }
    return HearSums.mended(HearSums.chosen(words, others, names: names, isRight: isRight), names: names, isRight: isRight)
  }

  /// The best one that’s here. With none, a few seconds are given to fetching it, as it’s often small and close by.
  private func usable() async -> Ear? {
    var first: AssetInstallationRequest?
    for ear in ears {
      guard let wanted = try? await Self.need(ear) else { continue }
      switch wanted {
      case .nothing: return ear
      case .fetching(let request): first = first ?? request
      }
    }
    guard let first, let ear = ears.first else { return nil }
    await Hearing.within(6) { try? await first.downloadAndInstall() }
    if case .nothing? = try? await Self.need(ear) { return ear }
    return nil
  }
  private enum Need {
    case nothing
    case fetching(AssetInstallationRequest)
  }
  private static func need(_ ear: Ear) async throws -> Need {
    if let request = try await missing(ear) { return .fetching(request) }
    return .nothing
  }

  func finish() async {
    feed?.finish()
    try? await analyzer?.finalizeAndFinishThroughEndOfInput()
    await listening?.value
  }
  func cancel() {
    isOver = true
    feed?.finish()
    listening?.cancel()
    let analyzer = analyzer
    Task { await analyzer?.cancelAndFinishNow() }
  }
}

/// The microphone’s sound as the analyzer will have it. It’s used on one thread at a time, inside the pipe’s lock.
private final class HearTurner: @unchecked Sendable {
  private let to: AVAudioFormat
  private var converter: AVAudioConverter?
  init(_ to: AVAudioFormat) { self.to = to }

  func turned(_ buffer: AVAudioPCMBuffer) -> AVAudioPCMBuffer? {
    if converter == nil || converter?.inputFormat != buffer.format {
      converter = AVAudioConverter(from: buffer.format, to: to)
      // (it would rather begin a little rough than have everything after be late)
      converter?.primeMethod = .none
    }
    guard let converter, buffer.frameLength > 0 else { return nil }
    let room = AVAudioFrameCount((Double(buffer.frameLength) * to.sampleRate / buffer.format.sampleRate).rounded(.up)) + 16
    guard let out = AVAudioPCMBuffer(pcmFormat: to, frameCapacity: room) else { return nil }
    var isGiven = false
    var fault: NSError?
    let how = converter.convert(to: out, error: &fault) { _, says in
      if isGiven {
        says.pointee = .noDataNow
        return nil
      }
      isGiven = true
      says.pointee = .haveData
      return buffer
    }
    return how == .error || out.frameLength == 0 ? nil : out
  }
}

/// Before iOS 26, and for a language it hasn’t got: only where the phone does it all itself, and otherwise not at all.
@MainActor private final class HearOlder: HearWriter {
  private let recognizer: SFSpeechRecognizer
  private let names: [String]
  private let request = SFSpeechAudioBufferRecognitionRequest()
  private var task: SFSpeechRecognitionTask?
  private var over: Once<Void>?
  private var isOver = false

  init(_ recognizer: SFSpeechRecognizer, names: [String]) {
    self.recognizer = recognizer
    self.names = names
  }

  nonisolated static func recognizer() -> SFSpeechRecognizer? {
    for wish in HearSums.wishes(Locale.preferredLanguages) {
      if let one = SFSpeechRecognizer(locale: Locale(identifier: wish)), one.supportsOnDeviceRecognition { return one }
    }
    return nil
  }
  static func may() async -> Bool {
    switch SFSpeechRecognizer.authorizationStatus() {
    case .authorized: return true
    case .notDetermined: return await asked() == .authorized
    default: return false
    }
  }
  private nonisolated static func asked() async -> SFSpeechRecognizerAuthorizationStatus {
    await withCheckedContinuation { next in SFSpeechRecognizer.requestAuthorization { next.resume(returning: $0) } }
  }

  func begin(_ pipe: HearPipe, heard: @escaping @MainActor (String, Bool, Bool) -> Void) async throws {
    guard recognizer.isAvailable else { throw BridgeCode.off }
    request.shouldReportPartialResults = true
    request.requiresOnDeviceRecognition = true
    request.addsPunctuation = true
    request.taskHint = .dictation
    request.contextualStrings = Array(names.prefix(100))
    // (it answers on the main thread, which is where the recognizer’s asked to)
    task = Self.task(recognizer, request) { [weak self] words, isPause, isEnd in
      if let words { heard(words, isPause || isEnd, true) }
      if isEnd { self?.end() }
    }
    let request = request
    pipe.open { request.append($0) }
  }
  private nonisolated static func task(
    _ recognizer: SFSpeechRecognizer, _ request: SFSpeechRecognitionRequest, _ heard: @escaping @MainActor (String?, Bool, Bool) -> Void
  ) -> SFSpeechRecognitionTask {
    recognizer.recognitionTask(with: request) { result, error in
      let words = result?.bestTranscription.formattedString
      // (what’s known of how it was said comes only as a stretch of it ends)
      let isPause = result?.speechRecognitionMetadata != nil, isEnd = error != nil || result?.isFinal == true
      Task { @MainActor in heard(words, isPause, isEnd) }
    }
  }

  private func end() {
    isOver = true
    over?.give(.success(()))
  }
  func finish() async {
    request.endAudio()
    guard !isOver, task != nil else { return }
    let _: Void? = try? await withCheckedThrowingContinuation { (next: CheckedContinuation<Void, Error>) in over = Once(next) }
  }
  func cancel() {
    request.endAudio()
    task?.cancel()
    end()
  }
}
