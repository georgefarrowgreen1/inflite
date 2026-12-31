import Foundation

#if canImport(FoundationModels)
  import FoundationModels
#endif

/// Asks Apple’s own model which parts a page that answers a question is made of, and in what order. It can only say ids it was offered:
/// it writes nothing that’s shown. Without it, or when it’s slow, the page chooses by itself.
@MainActor final class PagePicker {
  static let shared = PagePicker()
  private var running: Task<PageChoice, Error>?
  /// So that Ask’s mind, which stops this first, waits until it’s let go of the model.
  var isBusy: Bool { running != nil }
  private var late = false

  private init() {}

  /// One at a time. The page only asks once Ask has its answer, so it never comes while the same question’s being put into words.
  func pick(_ pick: MakePick) async throws -> PageChoice {
    guard running == nil, !AppleModel.shared.isBusy, !Mind.shared.isBusy else { throw BridgeCode.busy }
    guard AppleModel.shared.state == "ready" else { throw BridgeCode.off }
    let task: Task<PageChoice, Error> = Task { try await Self.choose(pick) }
    running = task
    late = false
    let clock = Task {
      try await Task.sleep(nanoseconds: UInt64(PickSums.longest * 1_000_000_000))
      self.late = true
      task.cancel()
    }
    defer {
      clock.cancel()
      running = nil
    }
    do {
      let made = try await task.value
      if !task.isCancelled { return made }
      throw CancellationError()
    } catch {
      throw task.isCancelled && !late ? BridgeCode.stopped : BridgeCode.failed
    }
  }

  /// The page has gone, so nobody’s waiting for it.
  func stop() { running?.cancel() }

  private nonisolated static func choose(_ pick: MakePick) async throws -> PageChoice {
    #if canImport(FoundationModels)
      if #available(iOS 26.0, *) {
        let ids: [String] = pick.parts.map { $0.id }
        let places: [String] = pick.views.map { $0.id }
        let part = DynamicGenerationSchema(name: "Part", description: "One of the parts", anyOf: ids)
        let view = DynamicGenerationSchema(name: "View", description: "One of the views", anyOf: places)
        let some = DynamicGenerationSchema(arrayOf: DynamicGenerationSchema(referenceTo: "Part"), minimumElements: 1, maximumElements: min(PickSums.most, ids.count))
        let page = DynamicGenerationSchema(
          name: "Page",
          properties: [
            DynamicGenerationSchema.Property(name: "parts", schema: some),
            DynamicGenerationSchema.Property(name: "view", schema: DynamicGenerationSchema(referenceTo: "View")),
          ])
        let schema = try GenerationSchema(root: page, dependencies: [part, view])
        let session = LanguageModelSession(instructions: PickSums.instructions)
        // (the same question comes to the same page)
        let options = AppleOptions.made()
        let made: GeneratedContent = try await session.respond(to: PickSums.prompt(pick), schema: schema, options: options).content
        let parts: [String] = try made.value([String].self, forProperty: "parts")
        let place: String = try made.value(String.self, forProperty: "view")
        guard let choice = PickSums.choice(parts: parts, view: place, of: pick) else { throw BridgeCode.failed }
        return choice
      }
    #endif
    throw BridgeCode.off
  }
}
