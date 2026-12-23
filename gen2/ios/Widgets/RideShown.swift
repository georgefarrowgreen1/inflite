// What the lock screen shows of a ride, already in words: the app works it out, and the widget only draws it. Time counts by
// itself from `since`, so a phone in a pocket isn’t woken each second to say it.
import Foundation

struct RideShown: Codable, Hashable {
  /// `cut`: the phone stopped the app, so InFlite has to be opened before it can carry on.
  enum State: String, Codable { case on, paused, cut, finished }
  var state: State
  /// when it would have begun if it had never been paused
  var since: Date
  /// the time as it was when this was said, for when it isn’t counting
  var time: String
  var distance: String
  /// speed, pace or climb. Nil when there’s no signal to work it out from
  var third: String?
  /// the part of a workout that’s on, and when it ends
  var step: String?
  var stepEnds: Date?
}

/// The words round them, all of them the page’s, with something plain for any it leaves out.
struct RideSigns: Codable, Hashable {
  var name, time, distance, third, pause, resume, finish, paused, quiet, cut, ended: String

  init(_ words: [String: String], shows: RideFigures.Shows, sport: String) {
    func said(_ key: String, _ otherwise: String) -> String { words[key].flatMap { $0.isEmpty ? nil : $0 } ?? otherwise }
    name = said("name", sport == "run" ? "Run" : sport == "walk" ? "Walk" : "Ride")
    time = said("time", "Time")
    distance = said("distance", "Distance")
    third = said("third", shows == .pace ? "Pace" : shows == .climb ? "Climb" : "Speed")
    pause = said("pause", "Pause")
    resume = said("resume", "Carry on")
    finish = said("finish", "Finish")
    paused = said("paused", "Paused")
    quiet = said("quiet", "No signal")
    cut = said("cut", "Recording stopped. Open InFlite to carry on.")
    ended = said("ended", "Finished. Open InFlite to save it.")
  }
}

/// Figures as InFlite writes them.
struct RideFigures: Equatable {
  enum Shows: String { case speed, pace, climb }
  let miles, feet: Bool
  let shows: Shows

  init(_ words: [String: String], sport: String) {
    miles = words["unit"] == "mi"
    feet = words["height"] == "ft"
    shows = Shows(rawValue: words["shows"] ?? "") ?? (sport == "run" ? .pace : sport == "walk" ? .climb : .speed)
  }

  /// A whole kilometre or mile, in metres.
  var unit: Double { miles ? 1609.344 : 1000 }

  /// "4:05", "1:12:04"
  static func clock(_ ms: Double) -> String {
    let all = Int(max(0, ms) / 1000), h = all / 3600, m = all / 60 % 60, s = all % 60
    return h > 0 ? String(format: "%d:%02d:%02d", h, m, s) : String(format: "%d:%02d", m, s)
  }
  /// "31.4 km". (cut and not rounded, so that it never says a whole one before it’s been said aloud)
  func distance(_ metres: Double) -> String { String(format: "%.1f %@", (metres / unit * 10 + 1e-9).rounded(.down) / 10, miles ? "mi" : "km") }

  /// `spd`: metres a second.
  func third(spd: Double?, climb: Double) -> String? {
    switch shows {
    case .climb: return "\(Int((feet ? climb / 0.3048 : climb).rounded())) \(feet ? "ft" : "m")"
    case .speed: return spd.map { String(format: "%.1f %@", $0 * 3600 / unit, miles ? "mph" : "km/h") }
    case .pace:
      guard let spd else { return nil }
      // (slower than a stroll, it’s standing about)
      return spd < 0.5 ? "–" : "\(Self.clock(unit / spd * 1000)) /\(miles ? "mi" : "km")"
    }
  }

  /// How far away something is, said aloud: "120 metres", "1.4 kilometres".
  func away(_ metres: Double) -> String {
    let small = miles ? metres / 0.9144 : metres
    if small < (miles ? 440 : 1000) { return "\(max(10, Int((small / 10).rounded()) * 10)) \(miles ? "yards" : "metres")" }
    return String(format: "%.1f %@", metres / unit, miles ? "miles" : "kilometres")
  }
}
