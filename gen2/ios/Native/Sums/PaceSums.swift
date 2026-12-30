import Foundation

/// How fast the app is on this iPhone, a day at a time: how long it took to open, and how late the screen was while something moved, by which sort
/// of page it was. Never which one: a page’s own id and its name aren’t kept.
struct PaceDay: Codable, Equatable {
  struct Page: Codable, Equatable {
    /// How long it was watched, and how much of that the screen was behind, in thousandths of a second.
    var ms = 0.0
    var late = 0.0
    var longest = 0.0
    /// Longer than a quarter of a second.
    var stops = 0
  }
  /// 2026-03-04
  var day: String
  /// From being pressed to InFlite being there, and to the page under it being ready.
  var opens: [Double] = []
  var readies: [Double] = []
  var pages: [String: Page] = [:]
  /// What Apple says of a day: seconds on the screen, and of work for the processor and for the graphics.
  var front: Double?
  var work: Double?
  var draws: Double?
}

enum PaceSums {
  /// The parts of a path that are always the same. Anything else is somebody’s own.
  private static let words: Set<String> = [
    "day", "week", "month", "weather", "fitness", "season", "routes", "heart", "activities", "people", "chat", "group", "library", "ask", "mail", "money", "settings", "astra", "ride", "item", "trip", "note",
    "list", "session", "plan", "signin",
  ]
  static func shape(_ path: String) -> String {
    "/" + path.split(separator: "/").prefix(3).map { words.contains(String($0)) ? String($0) : ":id" }.joined(separator: "/")
  }
  static func name(_ shape: String) -> String {
    switch shape {
    case "/", "/day/:id": return "Today"
    case "/people/chat/:id", "/people/group/:id": return "chats"
    case "/mail/:id": return "emails"
    case "/item/:id": return "plans"
    case "/note/:id", "/list/:id": return "notes"
    case "/astra/ride": return "Astra"
    default:
      let first = shape.split(separator: "/").first.map(String.init) ?? ""
      return words.contains(first) ? first.prefix(1).uppercased() + first.dropFirst() : "other pages"
    }
  }

  static func middle(_ all: [Double]) -> Double? {
    let sorted = all.sorted()
    return sorted.isEmpty ? nil : sorted[sorted.count / 2]
  }
  /// How many thousandths of each second the screen’s behind. Apple calls less than five good, and more than ten poor.
  static func behind(_ page: PaceDay.Page) -> Double { page.ms > 0 ? page.late / page.ms * 1000 : 0 }

  static func together(_ days: [PaceDay]) -> [String: PaceDay.Page] {
    var all: [String: PaceDay.Page] = [:]
    for (shape, its) in days.flatMap({ $0.pages.map { ($0.key, $0.value) } }) {
      var sum = all[shape] ?? PaceDay.Page()
      sum.ms += its.ms
      sum.late += its.late
      sum.longest = max(sum.longest, its.longest)
      sum.stops += its.stops
      all[shape] = sum
    }
    return all
  }

  /// One line of it, for Settings.
  static func says(_ days: [PaceDay]) -> String {
    let pages = together(days), whole = pages.values.reduce(into: PaceDay.Page()) { sum, its in
      sum.ms += its.ms
      sum.late += its.late
    }
    var said: [String] = []
    if let open = middle(days.flatMap(\.opens)) { said.append("Opens in \(seconds(open)).") }
    if whole.ms >= 20_000 {
      // (one that’s hardly been used says little)
      let worst = pages.filter { $0.value.ms >= 5000 }.max { behind($0.value) < behind($1.value) }
      if let worst, behind(worst.value) >= 5 { said.append("Stutters most on \(name(worst.key)).") } else { said.append("Moves smoothly.") }
    }
    return said.isEmpty ? "Use InFlite for a minute or two first." : said.joined(separator: " ")
  }
  private static func seconds(_ ms: Double) -> String {
    let tenths = max(1, Int((ms / 100).rounded()))
    return tenths == 10 ? "1 second" : tenths % 10 == 0 ? "\(tenths / 10) seconds" : "\(tenths / 10).\(tenths % 10) seconds"
  }

  /// All of it, to be copied and sent to whoever’s putting it right.
  static func report(_ days: [PaceDay], on phone: String) -> String {
    func ms(_ all: [Double]) -> String { all.isEmpty ? "none" : "\(Int(middle(all)!)) ms, slowest \(Int(all.max()!)) ms, of \(all.count)" }
    var lines = ["InFlite, \(phone)", "Opens: " + ms(days.flatMap(\.opens)), "Page ready: " + ms(days.flatMap(\.readies))]
    for (shape, its) in together(days).sorted(by: { behind($0.value) > behind($1.value) }) {
      lines.append("\(shape): \(String(format: "%.1f", behind(its))) ms behind a second, longest \(Int(its.longest)) ms, stopped \(its.stops), over \(Int(its.ms / 1000)) s")
    }
    for day in days { if let front = day.front, front > 0 { lines.append("\(day.day): \(Int(front / 60)) min on screen, processor \(Int(day.work ?? 0)) s, graphics \(Int(day.draws ?? 0)) s") } }
    return lines.joined(separator: "\n")
  }
}
