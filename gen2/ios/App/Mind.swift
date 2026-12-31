import CoreGraphics
import Foundation

#if canImport(FoundationModels)
  import FoundationModels
#endif

/// Ask’s mind: Apple’s own model, on the phone, with look-ups that are the page’s. It thinks and writes; what it wants to know it asks for, the
/// page finds it, and what it says is checked there before anyone sees it (app/src/screens/ask/mind). Nothing here knows what any of it’s about.
///
/// There’s one use of the model at a time, shared with AppleModel and PagePicker, which both give way. Something newly asked stops what was
/// asked before it. The one exception is a look-up that has something written for it, which has no look-ups of its own: that’s done inside, while
/// whoever asked for it waits.
@MainActor final class Mind {
  static let shared = Mind()

  /// The longest a look-up’s waited for, and the longest the whole of it may take, in seconds.
  private static let lookFor: Double = 25
  private static let inAll: Double = 90

  /// One use of it.
  fileprivate final class Going {
    let ask: MindRun
    /// Whoever’s waiting for this to be written.
    weak var inside: Going?
    var calls = MindCalls()
    var pace = MindPace()
    var waiting: [String: Once<String>] = [:]
    var answer: Once<MindAnswer>?
    var task: Task<Void, Never>?
    /// Why it was ended before it had finished.
    var why: BridgeCode?
    init(_ ask: MindRun) { self.ask = ask }
  }
  private var going: [Going] = []
  /// Set up and woken before it’s needed, with what was last asked for, since the next is likely to begin the same way.
  private var kept: (setUp: MindRun?, session: Any, line: MindLine)?
  private var last: MindRun?
  private var woken = Date.distantPast
  /// The conversation as it was left by the last answer. The next question’s put at the end of it, where the page says that’s right, and what’s in
  /// it already isn’t read again. One at a time, and never written down.
  private var talk: (ask: MindRun, session: Any, line: MindLine, at: Date)?

  private init() {}

  var isBusy: Bool { !going.isEmpty }

  // MARK: - What the page asks

  func run(_ ask: MindRun) async throws -> MindAnswer {
    guard AppleModel.shared.state == "ready" else { throw BridgeCode.off }
    guard !going.contains(where: { $0.ask.id == ask.id }) else { throw BridgeCode.busy }
    let one = Going(ask)
    if ask.looks.isEmpty { one.inside = going.last { !$0.waiting.isEmpty && $0.why == nil } }
    if one.inside == nil {
      for other in going { end(other, .stopped) }
      AppleModel.shared.stop()
      PagePicker.shared.stop()
    }
    going.append(one)
    do { try await turn(one) } catch {
      over(one)
      throw error
    }
    return try await withCheckedThrowingContinuation { next in
      let answer = Once(next)
      one.answer = answer
      if let why = one.why {
        over(one)
        return answer.give(.failure(why))
      }
      let clock = Task { @MainActor in
        try await Task.sleep(nanoseconds: UInt64(Self.inAll * 1_000_000_000))
        self.end(one, .failed)
      }
      one.task = Task { @MainActor in
        let said = await self.think(one)
        clock.cancel()
        self.over(one)
        answer.give(said)
      }
    }
  }

  /// What a look-up found. One nobody’s waiting for any more is nothing to do.
  func found(id: String, call: String, text: String) {
    guard let one = going.first(where: { $0.ask.id == id }) else { return }
    give(one, call, text)
  }

  func stop(id: String) {
    if let one = going.first(where: { $0.ask.id == id }) { end(one, .stopped) }
  }
  /// The page has gone, so nobody’s waiting for any of it, and there’s nobody to go on with what was said.
  func stop() {
    for one in going { end(one, .stopped) }
    talk = nil
  }
  /// Someone else is here, or nobody.
  func forget() {
    stop()
    kept = nil
    last = nil
    woken = .distantPast
  }

  // MARK: - Taking turns

  /// Until whatever came before has let go of the model. What’s been stopped answers at once, but the model takes a moment to put it down.
  private func turn(_ one: Going) async throws {
    let from = ContinuousClock.now, most: Duration = one.inside == nil ? .seconds(4) : .seconds(60)
    while true {
      if let why = one.why { throw why }
      let before = going.prefix { $0 !== one }.contains { !isHolding($0, for: one) }
      if !before, !AppleModel.shared.isBusy, !PagePicker.shared.isBusy { return }
      if ContinuousClock.now - from > most { throw BridgeCode.busy }
      try? await Task.sleep(nanoseconds: 20_000_000)
    }
  }
  /// It’s waiting for this very thing, so it isn’t in the way.
  private func isHolding(_ other: Going, for one: Going) -> Bool {
    var at = one.inside
    while let its = at {
      if its === other { return true }
      at = its.inside
    }
    return false
  }

  private func over(_ one: Going) { going.removeAll { $0 === one } }

  private func end(_ one: Going, _ why: BridgeCode) {
    guard one.why == nil else { return }
    one.why = why
    // (what’s being written for one of its look-ups goes with it)
    for inner in going where inner.inside === one { end(inner, why) }
    one.answer?.give(.failure(why))
    one.task?.cancel()
    for next in one.waiting.values { next.give(.failure(CancellationError())) }
    one.waiting = [:]
    // (the model’s slow to put some things down, and nothing else could be asked until it had)
    Task { @MainActor in
      try? await Task.sleep(nanoseconds: 3_000_000_000)
      self.over(one)
    }
  }

  // MARK: - Looking things up

  /// The model wants something looked up: the page is asked, and this waits for it. What the model hears is always words, never a fault.
  fileprivate func look(_ line: MindLine, _ name: String, _ args: String) async throws -> String {
    guard let one = line.one, one.why == nil else { throw CancellationError() }
    switch one.calls.next(name, args) {
    case .say(let words): return words
    case .ask(let call):
      return try await withCheckedThrowingContinuation { next in
        one.waiting[call] = Once(next)
        Web.shared.tell(.look(id: one.ask.id, call: call, name: name, args: args))
        Task { @MainActor in await self.time(one, call) }
      }
    }
  }

  /// (while something’s being written for it, it isn’t the look-up that’s slow)
  private func time(_ one: Going, _ call: String) async {
    var left = Self.lookFor
    while left > 0, one.waiting[call] != nil {
      try? await Task.sleep(nanoseconds: 500_000_000)
      if !going.contains(where: { $0.inside === one }) { left -= 0.5 }
    }
    guard one.waiting[call] != nil else { return }
    one.calls.missed(call)
    give(one, call, nil)
  }
  private func give(_ one: Going, _ call: String, _ text: String?) {
    let told = MindCalls.told(text)
    if text != nil { one.calls.came(call, told) }
    one.waiting.removeValue(forKey: call)?.give(.success(told))
  }

  // MARK: - Thinking

  private func think(_ one: Going) async -> Result<MindAnswer, Error> {
    do {
      #if canImport(FoundationModels)
        if #available(iOS 26.0, *) {
          let said = try await answer(one)
          if let why = one.why { throw why }
          return .success(said)
        }
      #endif
      throw BridgeCode.off
    } catch {
      return .failure(one.why ?? Self.code(error))
    }
  }

  #if canImport(FoundationModels)
    @available(iOS 26.0, *)
    private func answer(_ one: Going) async throws -> MindAnswer {
      let plan = one.ask.shape.map { MindPlan($0, name: "Answer") }
      let schema = try plan.map(MindMade.schema)
      if last == nil || !one.ask.looks.isEmpty { last = one.ask }
      // (whatever’s asked now is what the next goes on from, or nothing is. What’s written for a look-up is no part of it)
      let was = one.inside == nil ? talk : nil
      if one.inside == nil {
        talk = nil
        woken = .distantPast
      }
      if let was, let more = one.ask.on?.more, one.ask.goesOn(from: was.ask, after: Date().timeIntervalSince(was.at)), let session = was.session as? LanguageModelSession {
        was.line.one = one
        do {
          let said = try await say(one, plan, schema, Prompt(more), session)
          return await held(one, session, was.line, wentOn: true, said)
        } catch {
          // (there wasn’t room for it after all, or something in it is in the way: it’s begun afresh, and told what was said)
          was.line.one = nil
          guard one.why == nil, MindCalls.mayGoWithout(Self.code(error)) else { throw error }
          anew(one)
        }
      }
      // (a picture, where the model can see one. The page has put in the words that were read off it either way)
      if let image = one.ask.pic.flatMap({ Eye.shared.image($0) }), let prompt = MindMade.prompt(one.ask.text, image) {
        do { return try await say(one, plan, schema, prompt, try self.session(for: one).session) } catch {
          // (it couldn’t see after all, or it’s too long with the picture, or it won’t look at what’s in it)
          guard one.why == nil, MindMade.isBlind(error) || MindCalls.mayGoWithout(Self.code(error)) else { throw error }
          anew(one)
        }
      }
      let its = try self.session(for: one), said = try await say(one, plan, schema, Prompt(one.ask.text), its.session)
      return await held(one, its.session, its.line, wentOn: false, said)
    }
    /// It’s asked from the start again.
    private func anew(_ one: Going) {
      for next in one.waiting.values { next.give(.failure(CancellationError())) }
      one.waiting = [:]
      one.calls.again()
    }

    /// Kept to be gone on from, where the page wants it, and what’s in it counted.
    @available(iOS 26.0, *)
    private func held(_ one: Going, _ session: LanguageModelSession, _ line: MindLine, wentOn: Bool, _ said: MindAnswer) async -> MindAnswer {
      guard one.ask.on != nil, one.ask.pic == nil, one.inside == nil else { return said }
      let used = await MindMade.count(session.transcript)
      guard one.why == nil else { return said }
      let now = Date()
      talk = (one.ask, session, line, now)
      Task { @MainActor in
        try? await Task.sleep(nanoseconds: UInt64(MindRun.lasts * 1_000_000_000))
        if self.talk?.at == now { self.talk = nil }
      }
      return MindAnswer(text: said.text, json: said.json, held: true, wentOn: wentOn, used: used)
    }

    @available(iOS 26.0, *)
    private func say(_ one: Going, _ plan: MindPlan?, _ schema: GenerationSchema?, _ prompt: Prompt, _ session: LanguageModelSession) async throws -> MindAnswer {
      let ask = one.ask
      let options = AppleOptions.made(loose: ask.loose, most: ask.most)
      guard let plan, let schema else {
        var text = ""
        if ask.live {
          for try await part in session.streamResponse(to: prompt, options: options) {
            text = part.content
            wrote(one, text)
          }
        } else {
          text = try await session.respond(to: prompt, options: options).content
        }
        try Task.checkCancellation()
        text = text.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !text.isEmpty else { throw BridgeCode.failed }
        return MindAnswer(text: text, json: nil)
      }
      var made: GeneratedContent?
      if ask.live {
        for try await part in session.streamResponse(to: prompt, schema: schema, options: options) {
          made = part.rawContent
          if let json = MindSaid.json(MindMade.value(part.rawContent), plan, .sofar), json != "{}" { wrote(one, json) }
        }
      } else {
        made = try await session.respond(to: prompt, schema: schema, options: options).content
      }
      try Task.checkCancellation()
      guard let made, let json = MindSaid.json(MindMade.value(made), plan, .whole) else { throw BridgeCode.failed }
      return MindAnswer(text: json, json: json)
    }

    @available(iOS 26.0, *)
    private func wrote(_ one: Going, _ text: String) {
      guard one.why == nil, !text.isEmpty, one.pace.isDue(text, at: Date().timeIntervalSinceReferenceDate) else { return }
      Web.shared.tell(.wrote(id: one.ask.id, text: text))
    }

    /// The one that’s been woken if it’s set up the same, and each is only ever begun once: a question that doesn’t go on from the last is told
    /// what was said by the page.
    @available(iOS 26.0, *)
    private func session(for one: Going) throws -> (session: LanguageModelSession, line: MindLine) {
      if let kept, let setUp = kept.setUp, setUp.isSetUp(as: one.ask), let session = kept.session as? LanguageModelSession {
        self.kept = nil
        kept.line.one = one
        return (session, kept.line)
      }
      let line = MindLine()
      line.one = one
      return (try MindMade.session(one.ask, line), line)
    }
  #endif

  // MARK: - Being ready

  /// Ask’s opened, or the orb’s been touched: they’re about to ask something, so the model’s fetched now and not then. Said again it’s nothing to do.
  func ready() {
    guard !isBusy, Date().timeIntervalSince(woken) > 45, AppleModel.shared.state == "ready", !ProcessInfo.processInfo.isLowPowerModeEnabled else { return }
    #if canImport(FoundationModels)
      if #available(iOS 26.0, *) {
        woken = Date()
        // (what they say next most likely goes on from what they’ve just read)
        if let talk, Date().timeIntervalSince(talk.at) < MindRun.lasts, let session = talk.session as? LanguageModelSession { return session.prewarm() }
        let line = MindLine()
        if let last, let session = try? MindMade.session(last, line) {
          kept = (last, session, line)
          session.prewarm()
        } else {
          let session = LanguageModelSession(instructions: PickSums.instructions)
          kept = (nil, session, line)
          session.prewarm()
        }
      }
    #endif
  }

  /// The page has said what most questions will be told and given, so that the first there is needn’t wait for it to be read.
  func readied(_ usual: MindRun) {
    guard last == nil else { return }
    last = usual
    // (it was woken a moment ago, when this wasn’t known)
    if kept != nil, Date().timeIntervalSince(woken) < 45 {
      woken = .distantPast
      ready()
    }
  }

  /// Which it is and how much room it has, for `hello`. Nil until it’s ready.
  static var size: MindSize? {
    guard AppleModel.shared.state == "ready" else { return nil }
    #if canImport(FoundationModels) && compiler(>=6.4)
      if #available(iOS 27.0, *) {
        let model = SystemLanguageModel.default, name = model.variant.displayName
        // (a larger one than there is yet will still be called advanced)
        let isLarge = model.variant == .coreAdvanced3 || name.localizedCaseInsensitiveContains("advanced")
        return MindSize(size: isLarge ? "large" : "small", room: max(model.contextSize, 4096), name: name)
      }
      if #available(iOS 26.0, *) { return MindSize(size: "small", room: max(SystemLanguageModel.default.contextSize, 4096), name: "Apple Intelligence") }
    #endif
    return MindSize(size: "small", room: 4096, name: "Apple Intelligence")
  }

  // MARK: - What went wrong

  /// `wrong` is too long for the room it has: the page tries again with less.
  static func code(_ error: Error) -> BridgeCode {
    if let code = error as? BridgeCode { return code }
    if error is CancellationError { return .stopped }
    #if canImport(FoundationModels)
      if #available(iOS 26.0, *) {
        if let fault = error as? LanguageModelSession.ToolCallError { return code(fault.underlyingError) }
        #if compiler(>=6.4)
          if #available(iOS 27.0, *), let code = MindMade.code27(error) { return code }
        #endif
        if let fault = error as? LanguageModelSession.GenerationError {
          switch fault {
          case .exceededContextWindowSize: return .wrong
          case .rateLimited, .concurrentRequests: return .busy
          case .assetsUnavailable: return .off
          default: return .failed
          }
        }
      }
    #endif
    return .failed
  }
}

/// What it said. `json` when it was given a shape.
struct MindAnswer {
  let text: String
  let json: String?
  /// It’s been kept, to be gone on from.
  var held = false
  /// It went on from the one before.
  var wentOn = false
  /// How many tokens there are in the conversation now, where the phone can say.
  var used: Int?

  var words: [String: Any] {
    var out: [String: Any] = ["text": text]
    if let json { out["json"] = json }
    if held { out["held"] = true }
    if wentOn { out["on"] = true }
    if let used { out["used"] = used }
    return out
  }
}

/// Which use of the model a session’s look-ups are for: a session can be made before there’s been a question.
private final class MindLine: @unchecked Sendable {
  @MainActor weak var one: Mind.Going?
  nonisolated init() {}
}

#if canImport(FoundationModels)
  @available(iOS 26.0, *)
  private struct MindTool: Tool {
    let name: String
    let description: String
    let parameters: GenerationSchema
    let plan: MindPlan
    let line: MindLine

    func call(arguments: GeneratedContent) async throws -> String {
      let args = MindSaid.json(MindMade.value(arguments), plan, .asked) ?? "{}"
      return try await Mind.shared.look(line, name, args)
    }
  }

  /// Between what’s pure and what’s Apple’s.
  @available(iOS 26.0, *)
  private enum MindMade {
    static func session(_ ask: MindRun, _ line: MindLine) throws -> LanguageModelSession {
      let tools: [any Tool] = try ask.looks.map { look in
        let plan = MindPlan(look.takes, name: look.name.split(separator: "_").map { $0.prefix(1).uppercased() + String($0.dropFirst()) }.joined())
        return MindTool(name: look.name, description: look.about, parameters: try schema(plan), plan: plan, line: line)
      }
      return LanguageModelSession(model: SystemLanguageModel.default, tools: tools, instructions: ask.instructions)
    }

    static func count(_ transcript: Transcript) async -> Int? {
      #if compiler(>=6.4)
        if #available(iOS 26.4, *) { return try? await SystemLanguageModel.default.tokenCount(for: transcript) }
      #endif
      return nil
    }

    static func schema(_ plan: MindPlan) throws -> GenerationSchema { try GenerationSchema(root: dynamic(plan), dependencies: []) }

    private static func dynamic(_ plan: MindPlan) -> DynamicGenerationSchema {
      switch plan {
      case .text: return DynamicGenerationSchema(type: String.self)
      case .number: return DynamicGenerationSchema(type: Double.self)
      case .yes: return DynamicGenerationSchema(type: Bool.self)
      case .choice(let name, let of): return DynamicGenerationSchema(name: name, anyOf: of)
      case .list(let inside, let most): return DynamicGenerationSchema(arrayOf: dynamic(inside), maximumElements: most)
      case .thing(let name, let slots):
        let properties: [DynamicGenerationSchema.Property] = slots.map { slot in
          DynamicGenerationSchema.Property(name: slot.name, description: slot.about, schema: dynamic(slot.plan), isOptional: slot.may)
        }
        return DynamicGenerationSchema(name: name, properties: properties)
      }
    }

    static func value(_ content: GeneratedContent) -> MindValue {
      switch content.kind {
      case .null: return .none
      case .bool(let yes): return .yes(yes)
      case .number(let n): return .number(n)
      case .string(let text): return .text(text)
      case .array(let all): return .list(all.map(value))
      case .structure(let properties, let orderedKeys):
        return .thing(orderedKeys.compactMap { key in properties[key].map { MindValue.Pair(name: key, value: value($0)) } })
      @unknown default: return .none
      }
    }

    /// What they said with the picture they took. Nil where the model can’t see one.
    static func prompt(_ text: String, _ image: CGImage) -> Prompt? {
      #if compiler(>=6.4)
        if #available(iOS 27.0, *), SystemLanguageModel.default.capabilities.contains(.vision) {
          return Prompt {
            text
            Attachment(image)
          }
        }
      #endif
      return nil
    }

    /// It said it could see, and couldn’t.
    static func isBlind(_ error: Error) -> Bool {
      #if compiler(>=6.4)
        if #available(iOS 27.0, *), let fault = error as? LanguageModelError {
          switch fault {
          case .unsupportedCapability, .unsupportedTranscriptContent: return true
          default: return false
          }
        }
      #endif
      return false
    }

    #if compiler(>=6.4)
      @available(iOS 27.0, *)
      static func code27(_ error: Error) -> BridgeCode? {
        if let fault = error as? LanguageModelError {
          switch fault {
          case .contextSizeExceeded: return .wrong
          case .rateLimited: return .busy
          default: return .failed
          }
        }
        if let fault = error as? LanguageModelSession.Error, case .concurrentRequests = fault { return .busy }
        if error is SystemLanguageModel.Error { return .off }
        return nil
      }
    #endif
  }

  /// How it’s to choose its words.
  @available(iOS 26.0, *)
  enum AppleOptions {
    /// The likeliest word each time, so that the same question comes to the same answer. `loose`: more freely, for writing something new.
    static func made(loose: Bool = false, most: Int? = nil) -> GenerationOptions {
      let how: GenerationOptions.SamplingMode? = loose ? nil : .greedy
      let warm: Double? = loose ? 0.9 : nil
      // (Apple changed the name of it with iOS 27’s SDK)
      #if compiler(>=6.4)
        return GenerationOptions(samplingMode: how, temperature: warm, maximumResponseTokens: most)
      #else
        return GenerationOptions(sampling: how, temperature: warm, maximumResponseTokens: most)
      #endif
    }
  }
#endif
