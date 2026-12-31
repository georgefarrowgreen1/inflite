// What can be asked of Siri, made into a shortcut, or put on the Action button. The first three answer without opening InFlite, with the
// widgets’ own pass (which can’t read notes, mail or money), and only once the phone’s unlocked. Two more pause a ride and carry on with it,
// locked or not, as its buttons on the lock screen do. The other two open it.
import AppIntents
import CryptoKit
import WidgetKit

struct TodayAct: AppIntent {
  static let title: LocalizedStringResource = "What’s on today"
  static let description = IntentDescription("Hear what’s left of your day.")
  static let authenticationPolicy: IntentAuthenticationPolicy = .requiresAuthentication

  func perform() async throws -> some IntentResult & ReturnsValue<String> & ProvidesDialog {
    let says = await SiriDay.said { SiriWords.today($0, at: Date()) }
    return .result(value: says, dialog: "\(says)")
  }
}

struct NextRideAct: AppIntent {
  static let title: LocalizedStringResource = "Next ride"
  static let description = IntentDescription("Hear when your next ride is.")
  static let authenticationPolicy: IntentAuthenticationPolicy = .requiresAuthentication

  func perform() async throws -> some IntentResult & ReturnsValue<String> & ProvidesDialog {
    let says = await SiriDay.said { SiriWords.ride($0, at: Date()) }
    return .result(value: says, dialog: "\(says)")
  }
}

struct AddTodoAct: AppIntent {
  static let title: LocalizedStringResource = "Add a to-do"
  static let description = IntentDescription("Add something to your to-dos, without opening InFlite.")
  static let authenticationPolicy: IntentAuthenticationPolicy = .requiresAuthentication

  @Parameter(title: "To-do", requestValueDialog: "What needs doing?") var words: String

  static var parameterSummary: some ParameterSummary { Summary("Add \(\.$words) to your to-dos") }

  func perform() async throws -> some IntentResult & ProvidesDialog {
    let title = String(words.trimmingCharacters(in: .whitespacesAndNewlines).prefix(200))
    guard !title.isEmpty else { throw $words.needsValueError("What needs doing?") }
    let says = await SiriDay.add(title)
    return .result(dialog: "\(says)")
  }
}

struct StartRideAct: AppIntent {
  static let title: LocalizedStringResource = "Start a ride"
  static let description = IntentDescription("Open InFlite ready to record a ride.")
  static let openAppWhenRun = true

  @MainActor func perform() async throws -> some IntentResult {
    PlaceHands.open?("/fitness/record")
    return .result()
  }
}

// (there’s none to finish one: it can’t be taken back, and one word misheard would do it)
struct PauseRideAct: AppIntent {
  static let title: LocalizedStringResource = "Pause my ride"
  static let description = IntentDescription("Pause the ride InFlite’s recording, without opening it.")
  static let authenticationPolicy: IntentAuthenticationPolicy = .alwaysAllowed

  @MainActor func perform() async throws -> some IntentResult & ProvidesDialog {
    let says = await RideRecorder.shared.asked(.pause).rawValue
    return .result(dialog: "\(says)")
  }
}

struct CarryOnRideAct: AppIntent {
  static let title: LocalizedStringResource = "Carry on with my ride"
  static let description = IntentDescription("Carry on with a ride that’s paused, without opening InFlite.")
  static let authenticationPolicy: IntentAuthenticationPolicy = .alwaysAllowed

  @MainActor func perform() async throws -> some IntentResult & ProvidesDialog {
    let says = await RideRecorder.shared.asked(.resume).rawValue
    return .result(dialog: "\(says)")
  }
}

struct AskAct: AppIntent {
  static let title: LocalizedStringResource = "Ask InFlite"
  static let description = IntentDescription("Open Ask.")
  static let openAppWhenRun = true

  @MainActor func perform() async throws -> some IntentResult {
    PlaceHands.open?("/ask")
    return .result()
  }
}

enum SiriDay {
  static func said(_ words: (Kept<DayAnswer>) -> String) async -> String {
    let shelf = Shelf(), vault = Keychain()
    // (with what’s been ticked on this iPhone since InFlite was asked, as the widgets have it)
    func says(_ kept: Kept<DayAnswer>) -> String { words(WidgetWords.ticked(kept, Ticks.all(shelf: shelf, vault: vault))) }
    if let kept = WidgetAnswers.held(WidgetAnswers.dayName, as: DayAnswer.self, shelf: shelf, vault: vault) { return says(kept) }
    switch await WidgetAnswers.day(api: Api(), shelf: shelf, vault: vault) {
    case .noPass: return SiriWords.signIn
    case .kept(let kept): return says(kept)
    case .refused, .nothing: return SiriWords.nothing
    }
  }

  private struct New: Encodable {
    struct Nothing: Encodable {}
    let type = "task"
    let title: String
    let data = Nothing()
  }
  private struct Made: Decodable {}

  private static func mark(_ words: String) -> String { SHA256.hash(data: Data(words.utf8)).map { String(format: "%02x", $0) }.joined() }

  /// Says it’s added only when InFlite has it, and that it isn’t only when InFlite said no.
  static func add(_ title: String) async -> String {
    let shelf = Shelf(), vault = Keychain(), account = vault.pass?.account ?? "", now = Date()
    let key = SiriTry.key(title, for: account, after: SiriTry.last(on: shelf, now: now), now: now, mark: mark)
    do {
      _ = try await Api().post("/v2/items", New(title: title), key: key, as: Made.self)
      SiriTry.drop(from: shelf)
      shelf.stir()
      WidgetCenter.shared.reloadAllTimelines()
      return SiriWords.added(title)
    } catch ApiFault.noPass {
      return SiriWords.signIn
    } catch ApiFault.signedOut {
      SiriTry.drop(from: shelf)
      return SiriWords.signIn
    } catch ApiFault.refused(status: let status, code: _, message: let message) where status != 200 {
      SiriTry.drop(from: shelf)
      return SiriWords.notAdded(message)
    } catch {
      SiriTry(account: account, key: key, mark: mark(key + title), at: now).keep(on: shelf, vault: vault)
      return SiriWords.maybeAdded
    }
  }
}

/// Each needs the app’s name in it, or Siri doesn’t know whose it is.
struct SiriPhrases: AppShortcutsProvider {
  static var appShortcuts: [AppShortcut] {
    AppShortcut(
      intent: TodayAct(),
      phrases: ["What’s on today in \(.applicationName)", "What’s on in \(.applicationName)", "What’s left today in \(.applicationName)", "My day in \(.applicationName)"],
      shortTitle: "What’s on today", systemImageName: "sun.max")
    AppShortcut(
      intent: AddTodoAct(),
      phrases: ["Add a to-do in \(.applicationName)", "Add to my to-dos in \(.applicationName)", "New to-do in \(.applicationName)", "Remind me in \(.applicationName)"],
      shortTitle: "Add a to-do", systemImageName: "checkmark")
    AppShortcut(
      intent: NextRideAct(),
      phrases: ["When’s my next ride in \(.applicationName)", "My next ride in \(.applicationName)", "Next ride in \(.applicationName)"],
      shortTitle: "Next ride", systemImageName: "calendar")
    AppShortcut(
      intent: StartRideAct(),
      phrases: ["Start a ride in \(.applicationName)", "Start a ride with \(.applicationName)", "Record a ride in \(.applicationName)"],
      shortTitle: "Start a ride", systemImageName: "bicycle")
    AppShortcut(
      intent: PauseRideAct(),
      phrases: ["Pause my ride in \(.applicationName)", "Pause my run in \(.applicationName)"],
      shortTitle: "Pause my ride", systemImageName: "pause.fill")
    AppShortcut(
      intent: CarryOnRideAct(),
      phrases: ["Carry on with my ride in \(.applicationName)", "Carry on my ride in \(.applicationName)", "Carry on with my run in \(.applicationName)", "Resume my ride in \(.applicationName)"],
      shortTitle: "Carry on", systemImageName: "play.fill")
    AppShortcut(
      intent: AskAct(),
      phrases: ["Ask \(.applicationName)", "Ask \(.applicationName) something", "Open Ask in \(.applicationName)"],
      shortTitle: "Ask InFlite", systemImageName: "circle.hexagongrid.fill")
  }
}
