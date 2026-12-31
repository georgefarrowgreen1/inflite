import Combine
import Foundation

/// `-IFGallery <name>`: one made-up page, drawn as it would be, with no web page and nobody signed in. `all` has one of each, to go
/// about in, starting at Today: what’s pressed is only written down, for Touches/ to read. A Debug build only.
enum Gallery {
  #if DEBUG
    @MainActor static let paper: Paper? = {
      // (iOS puts what an app’s started with among its settings)
      guard let name = UserDefaults.standard.string(forKey: "IFGallery"), !name.isEmpty else { return nil }
      return read(name == "all" ? "today" : name)
    }()
    /// The rest, where there’s more than one.
    @MainActor static let others: [Paper] = {
      guard UserDefaults.standard.string(forKey: "IFGallery") == "all" else { return [] }
      let names = ["day", "week", "month", "plan", "weather", "fitness", "fitness-front", "fitness-done", "fitness-rest", "fits", "heart", "season", "routes", "route", "activity", "people", "person", "chat", "group", "library", "library-front", "library-quiet", "note", "trip", "ask", "mail", "letter", "money", "settings", "astra", "astra-ride", "read-notices",
        "fit-plan", "workouts", "workout", "outings", "progress", "numbers", "races", "race", "gear", "friends", "planner",
        "mail-new", "held", "company", "search", "file", "space", "bin", "rain", "chat-about", "welcome", "garage", "events", "event", "times", "second", "jobs", "job", "likes", "checked", "connections", "signing", "storage", "look"]
      return names.map { read($0) }
    }()

    private static func read(_ name: String) -> Paper {
      guard let file = Bundle.main.url(forResource: "paper-\(name)", withExtension: "json"), let data = try? Data(contentsOf: file) else {
        fatalError("There’s no paper-\(name).json")
      }
      do {
        return try JSONDecoder().decode(Paper.self, from: data)
      } catch { fatalError("paper-\(name).json isn’t a Paper: \(error)") }
    }

    /// What the web page would have been told.
    @MainActor static func hears(_ what: FromApp) {
      guard paper != nil else { return }
      switch what {
      case .go(let url):
        let to = String(url.prefix { $0 != "?" && $0 != "#" })
        if Native.shared.papers[to] != nil {
          if been.last != to { been.append(to) }
          Native.shared.at(to)
        }
        heard.last = "go \(url)"
      case .press(_, let id, let value): heard.last = "press \(id)" + (value.map { " \($0)" } ?? "")
      case .back:
        // (the web page goes back too, and says so: the app’s own waits a moment for that, and is where it was if it never comes)
        if been.count > 1 { been.removeLast() }
        if let to = been.last { Native.shared.at(to) }
        heard.last = "back"
      default: break
      }
    }
    /// Where they’ve been, as the web page would keep it.
    @MainActor private static var been: [String] = paper.map { [$0.at] } ?? []
    @MainActor static let heard = Heard()
    @MainActor final class Heard: ObservableObject { @Published var last = "nothing" }
  #else
    @MainActor static let paper: Paper? = nil
    @MainActor static let others: [Paper] = []
  #endif
}
