import Combine
import Foundation
import UIKit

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
      let names = ["day", "week", "month", "plan", "weather", "fitness", "fitness-front", "fitness-done", "fitness-rest", "fits", "heart", "season", "routes", "route", "activity", "people", "person", "chat", "group", "library", "library-front", "library-quiet", "shelf-quiet", "note", "trip", "ask", "mail", "letter", "money", "settings", "astra", "astra-ride", "read-notices",
        "fit-plan", "workouts", "workout", "outings", "progress", "deep-training", "numbers", "races", "race", "gear", "friends", "planner",
        "mail-new", "held", "company", "search", "file", "space", "bin", "rain", "chat-about", "welcome", "garage", "events", "event", "times", "second", "jobs", "job", "likes", "checked", "connections", "signing", "storage", "look", "lock"]
      return names.map { read($0) }
    }()

    /// What’s over a ride in Astra (`ride-glass…`): the same file says it, as `glass`, and a made-up road’s drawn under it in place of the engine’s own.
    @MainActor static let over: RideOver? = {
      guard let name = UserDefaults.standard.string(forKey: "IFGallery"), name.hasPrefix("ride-glass"), let all = try? JSONSerialization.jsonObject(with: file(name)) as? [String: Any], let glass = all["glass"] else { return nil }
      guard let over = RideOverSums.read(glass) else { fatalError("paper-\(name).json has no `glass` that can be read") }
      return over
    }()

    private static func file(_ name: String) -> Data {
      guard let file = Bundle.main.url(forResource: "paper-\(name)", withExtension: "json"), let data = try? Data(contentsOf: file) else { fatalError("There’s no paper-\(name).json") }
      return data
    }
    private static func read(_ name: String) -> Paper {
      let data = file(name)
      do {
        return try JSONDecoder().decode(Paper.self, from: data)
      } catch { fatalError("paper-\(name).json isn’t a Paper: \(error)") }
    }

    /// The pictures the made-up files are of (`made:lake`, `made:above`), which the web page would have sent: a lake and its hills in the evening, and by day. Drawn, so nobody’s own are in here.
    @MainActor static func pictures(_ paper: Paper) -> [(key: String, data: Data)] {
      // (what goes with a message in a chat has a name of its own for its picture)
      var going: [String] = []
      for part in paper.parts { if case .deep(.tray(let tray)) = part.what { going += tray.items.compactMap { $0.pic } } }
      if !going.isEmpty, let data = view([0x5a6fa8, 0xf2b58a, 0xf6d9a8], 0x4a4f78, 0x2f3558) { return going.map { ($0, data) } }
      if isOfWorld(paper), let data = view([0x6d86b8, 0xe9b48c, 0xf3e3d6], 0x5c6884, 0x3a4560) { return [(key: "astra:world", data: data)] }
      guard paper.shelfIds.contains(.files) || paper.parts.contains(where: { if case .talk(let talk) = $0.what { talk.items.contains { $0.pic?.hasPrefix("made:") == true } } else { false } }) else { return [] }
      let all: [(String, [UInt32], UInt32, UInt32)] = [("made:lake", [0x5a6fa8, 0xf2b58a, 0xf6d9a8], 0x4a4f78, 0x2f3558), ("made:above", [0x7fb4dc, 0xcfe6f2, 0xeef4ee], 0x6f9a7c, 0x3f6b52)]
      return all.compactMap { key, sky, far, near in view(sky, far, near).map { (key, $0) } }
    }
    /// A made-up page of Astra’s with its world’s picture there has `-world` at the end of its name. Any other is as it is with none, which is so until it comes and where it can’t.
    private static func isOfWorld(_ paper: Paper) -> Bool {
      guard let name = UserDefaults.standard.string(forKey: "IFGallery") else { return false }
      return name.hasSuffix("-world") && paper.hasWorld
    }
    /// What’s too big for a paper, for the ones over the whole screen and the letters (`whole-…`): the same two pictures, and three letters nobody sent.
    @MainActor static func bigs(_ paper: Paper) {
      guard paper.parts.contains(where: { if case .whole = $0.what { true } else { false } }) else { return }
      let pair: [(String, [UInt32], UInt32, UInt32)] = [("big:made:lake", [0x5a6fa8, 0xf2b58a, 0xf6d9a8], 0x4a4f78, 0x2f3558), ("big:made:above", [0x7fb4dc, 0xcfe6f2, 0xeef4ee], 0x6f9a7c, 0x3f6b52)]
      for (key, sky, far, near) in pair { if let data = view(sky, far, near) { Wholes.shared.take(key, .pic, at: 0, whole: data.count, data) } }
      let firm = "<div id=\"m\" class=\"ifl-f\"><table class=\"ifl-w\" width=\"600\" cellpadding=\"12\"><tr><td bgcolor=\"#28406b\" style=\"color:#fff;font-size:22px\"><b>Hollin Plumbing</b></td></tr><tr><td><p>Hello Ben,</p><p>Your boiler’s booked for <b>Saturday at 9</b>. It should take two hours.</p><p>The price is £84, and you can pay on the day.</p><p><a href=\"https://example.test/change\">Change the time</a></p></td></tr></table></div>"
      let stay = "<div id=\"m\"><h2 style=\"color:light-dark(#26588f,#abc8e9);margin:0 0 12px\">You’re booked</h2><p style=\"margin:0 0 8px\">Friday 8 to Sunday 10 January, 2 nights</p><p style=\"margin:0 0 8px\">Two people</p><p style=\"margin:0 0 8px\">Arrive from 15:00</p><p style=\"margin:0 0 20px\"><b>£184, paid</b></p><hr style=\"border:0;border-top:1px solid light-dark(#b9bac4,#4c4d5a)\"></div>"
      let own = "<div id=\"m\"><p>Hi Ben,</p><p>Saturday’s on. Meet at the bridge at 8:30, and bring something warm: it’s cold at the top of Fell Hundred.</p><p>Jo</p><details><summary class=\"ifl-q\">Show what it answers</summary><blockquote><p>Are we still on for Saturday?</p></blockquote></details></div>"
      for (key, text) in [("big:made:letter", firm), ("big:made:stay", stay), ("big:made:own", own)] {
        let data = Data(text.utf8)
        Wholes.shared.take(key, .letter, at: 0, whole: data.count, data)
      }
    }
    private static func view(_ sky: [UInt32], _ far: UInt32, _ near: UInt32) -> Data? {
      func ink(_ h: UInt32) -> UIColor { UIColor(red: CGFloat((h >> 16) & 0xff) / 255, green: CGFloat((h >> 8) & 0xff) / 255, blue: CGFloat(h & 0xff) / 255, alpha: 1) }
      let size = CGSize(width: 390, height: 520), format = UIGraphicsImageRendererFormat()
      format.scale = 2
      let image = UIGraphicsImageRenderer(size: size, format: format).image { its in
        let paint = its.cgContext
        if let gradient = CGGradient(colorsSpace: CGColorSpaceCreateDeviceRGB(), colors: sky.map { ink($0).cgColor } as CFArray, locations: [0, 0.6, 1]) {
          paint.drawLinearGradient(gradient, start: .zero, end: CGPoint(x: 0, y: 300), options: [.drawsAfterEndLocation])
        }
        for (hue, top, x) in [(far, CGFloat(170), CGFloat(110)), (near, CGFloat(215), CGFloat(300))] {
          let hill = UIBezierPath()
          hill.move(to: CGPoint(x: -60, y: 300))
          hill.addCurve(to: CGPoint(x: x, y: top), controlPoint1: CGPoint(x: x * 0.4, y: 290), controlPoint2: CGPoint(x: x * 0.7, y: top))
          hill.addCurve(to: CGPoint(x: 460, y: 300), controlPoint1: CGPoint(x: x + 60, y: top), controlPoint2: CGPoint(x: x + 90, y: 290))
          hill.close()
          ink(hue).setFill()
          hill.fill()
        }
        ink(sky[0]).withAlphaComponent(0.55).setFill()
        paint.fill(CGRect(x: 0, y: 300, width: size.width, height: 220))
      }
      return image.jpegData(compressionQuality: 0.8)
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
