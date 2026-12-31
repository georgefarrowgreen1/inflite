import Foundation

#if canImport(FoundationModels)
  import FoundationModels
#endif

/// Apple’s own model, on iPhones that have it. It puts what Ask has already found into a sentence or two. The page checks
/// what it says before anyone sees it, and nothing in InFlite needs it.
@MainActor final class AppleModel {
  static let shared = AppleModel()
  private var running: (id: String, task: Task<String, Error>)?
  /// So that picking a page’s parts (Native/Ask/PagePicker.swift) and Ask’s mind (Mind.swift) never ask it at the same time.
  var isBusy: Bool { running != nil }
  private var late = false
  /// The longest anyone is kept waiting for an answer they can do without.
  private static let longest: UInt64 = 30

  private init() {}

  /// ready, getting (the iPhone is still fetching it), off (Apple Intelligence isn’t turned on) or cannot.
  var state: String {
    #if canImport(FoundationModels)
      if #available(iOS 26.0, *) {
        let now = SystemLanguageModel.default.availability
        if case .available = now { return "ready" }
        if case .unavailable(.modelNotReady) = now { return "getting" }
        if case .unavailable(.appleIntelligenceNotEnabled) = now { return "off" }
      }
    #endif
    return "cannot"
  }

  func run(id: String, instructions: String, text: String) async throws -> String {
    guard running == nil, !Mind.shared.isBusy else { throw BridgeCode.busy }
    guard state == "ready" else { throw BridgeCode.off }
    let task = Task { try await Self.answer(instructions, text) }
    running = (id, task)
    late = false
    let clock = Task {
      try await Task.sleep(nanoseconds: Self.longest * 1_000_000_000)
      self.late = true
      task.cancel()
    }
    defer {
      clock.cancel()
      running = nil
    }
    do {
      let said = try await task.value
      if !task.isCancelled { return said }
      throw CancellationError()
    } catch {
      throw task.isCancelled && !late ? BridgeCode.stopped : BridgeCode.failed
    }
  }

  /// Stops only what it names: the page may already have asked for something else.
  func stop(id: String) {
    if running?.id == id { running?.task.cancel() }
  }

  /// The page has gone, so nobody’s waiting for the answer.
  func stop() { running?.task.cancel() }

  private nonisolated static func answer(_ instructions: String, _ text: String) async throws -> String {
    #if canImport(FoundationModels)
      if #available(iOS 26.0, *) {
        let session = LanguageModelSession(instructions: instructions)
        return try await session.respond(to: text).content
      }
    #endif
    throw BridgeCode.off
  }
}
