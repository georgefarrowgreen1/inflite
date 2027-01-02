import Foundation

/// A question that’s asked over a page, as the iPhone asks one (Frame/AskAlert.swift): whether it’s an alert, and what’s there once it’s been answered.
///
/// An alert goes as it’s answered, and what’s asked may take the web a moment, or not work. So what’s still open by then, or says something else, is the small sheet every other one is.
struct AskedSums: Equatable {
  enum Way: Equatable { case none, alert, sheet, waits }
  private(set) var way: Way = .none

  /// What’s open over the page is this now.
  mutating func comes(_ now: Paper?) {
    guard let now else { return way = .none }
    switch way {
    case .none: way = Self.isShort(now) ? .alert : .sheet
    case .alert: if !Self.isShort(now) { way = .sheet }
    // (being done: its buttons are off, and there’s nothing to press)
    case .waits: if !Self.isBusy(now) { way = .sheet }
    case .sheet: break
    }
  }
  mutating func answered() { if way == .alert { way = .waits } }
  /// It’s been long enough, and it’s open still.
  mutating func waited() { if way == .waits { way = .sheet } }
  /// How long that is.
  static let patience: Double = 8
  /// How long an alert takes to go: nothing else can come until it has.
  static let goes: Double = 0.45

  static func isBusy(_ paper: Paper) -> Bool { acts(paper).contains { $0.off == true } }
  static func acts(_ paper: Paper) -> [Act] { paper.parts.flatMap { part in if case .acts(let its) = part.what { its.acts } else { [Act]() } } }
  static func words(_ paper: Paper) -> String { paper.parts.compactMap { part in if case .say(let its) = part.what { its.text } else { nil } }.joined(separator: "\n\n") }

  /// A title, a sentence or two and up to three things to press. Anything else has more in it than an alert should.
  static func isShort(_ paper: Paper) -> Bool {
    guard paper.shape == .ask, paper.hasMore == false, !paper.title.isEmpty else { return false }
    let plain = paper.parts.allSatisfy { part in
      switch part.what {
      case .say(let its): (its.runs ?? []).allSatisfy { $0.press == nil && $0.href == nil }
      case .acts: true
      default: false
      }
    }
    let all = acts(paper)
    guard plain, (1...3).contains(all.count), words(paper).count <= 260 else { return false }
    return all.allSatisfy { $0.sure == nil && $0.off != true && ($0.acts ?? []).isEmpty }
  }
  /// What leaves it as it was, which is where a finger finds it in every alert. Nil: there’s none of them, and Cancel’s put there.
  static func leaves(_ acts: [Act]) -> String? {
    let plain = acts.filter { $0.kind == nil || $0.kind == .plain }
    return plain.count == 1 ? plain[0].id : plain.isEmpty ? nil : plain.last?.id
  }
}
