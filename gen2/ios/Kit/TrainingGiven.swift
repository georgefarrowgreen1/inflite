import Foundation

/// The week’s training, as the page gives it to the app for the widgets to draw. The widgets’ own pass can’t read training, and
/// doesn’t need to: this is only what’s drawn, in words that are ready to show. It goes with everything else on signing out.
struct TrainingGiven: Codable, Equatable {
  struct Day: Codable, Equatable {
    /// "2026-12-21"
    let date: String
    /// how many sessions are planned, and how many of those are done
    let planned: Int
    let done: Int
    /// how long, done or still to do
    let minutes: Int
  }
  struct Next: Codable, Equatable {
    let id: String
    let date: String
    let title: String
    /// "68 km, 3 h"
    let detail: String
    let sport: String
    /// where it’s begun, and where it’s read about
    let start: String
    let page: String
    /// how it goes, from nothing to one: the climbs of its route, or how hard each part is
    let shape: [Double]
  }
  /// This week and the next, from a Monday
  let days: [Day]
  /// what’s still to do, soonest first
  let next: [Next]

  static let name = "widget-training"

  /// Only what a widget can draw, and only InFlite’s own pages. Nil for anything else.
  static func read(_ given: Any) -> TrainingGiven? {
    guard JSONSerialization.isValidJSONObject(given), let data = try? JSONSerialization.data(withJSONObject: given),
      let it = try? JSONDecoder.inflite.decode(TrainingGiven.self, from: data), it.days.count <= 21, it.next.count <= 14,
      it.days.allSatisfy({ isDate($0.date) && (0...20).contains($0.planned) && (0...20).contains($0.done) && (0...2000).contains($0.minutes) }),
      it.next.allSatisfy({ n in
        isDate(n.date) && n.title.utf16.count <= 200 && n.detail.utf16.count <= 100 && n.shape.count <= 80 && n.shape.allSatisfy { (0...1).contains($0) }
          && AppLink.path(n.start) != nil && AppLink.path(n.page) != nil
      })
    else { return nil }
    return it
  }
  private static func isDate(_ s: String) -> Bool { s.range(of: "\\A[0-9]{4}-[0-9]{2}-[0-9]{2}\\z", options: .regularExpression) != nil }
}
