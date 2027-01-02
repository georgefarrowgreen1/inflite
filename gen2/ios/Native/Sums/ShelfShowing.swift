import Foundation

/// What Money is showing: the month, or one thing that’s been gone into. Only ever one of them, and the web page is never told which.
enum ShelfShowing: Equatable {
  case month
  /// A colour of the strip, by its id.
  case sort(String)
  /// A cost, by its place among them, and the day it’s put on, 0 for today. Nil: they haven’t said.
  case trying(step: Int, day: Int?)
  case year

  /// The same, where that’s on this paper, and the month where it isn’t.
  func there(in more: ShelfPurse?) -> ShelfShowing {
    switch self {
    case .month: return .month
    case .sort(let id): return more?.sorts?.contains { $0.id == id } == true ? self : .month
    case .trying(let step, let day):
      guard let its = more?.try, its.costs.indices.contains(step) else { return .month }
      guard let day, its.days.indices.contains(day) else { return .trying(step: step, day: nil) }
      return self
    case .year: return more?.year == nil ? .month : .year
    }
  }

  /// There’s a new paper: they stay on the same colour, or the same cost and day by their words, wherever those are now. The month again where it’s gone.
  func kept(from was: ShelfPurse?, in now: ShelfPurse?) -> ShelfShowing {
    guard case .trying(let step, let day) = there(in: was) else { return there(in: now) }
    guard let old = was?.try, let its = now?.try, let to = its.costs.firstIndex(where: { $0.cost == old.costs[step].cost }) else { return .month }
    let on = day.flatMap { its.days.firstIndex(of: old.days[$0]) }
    return .trying(step: to, day: on)
  }

  /// That colour pressed: gone into, or left again where it’s the one that’s open.
  func pressed(_ id: String) -> ShelfShowing { self == .sort(id) ? .month : .sort(id) }
  /// Two fingers, drawn apart or together, or the row that does the same.
  var turned: ShelfShowing { self == .year ? .month : .year }
}

/// How far two fingers have to go before the month turns over to the year, or back: either way, as both seem right to somebody.
enum ShelfPinchSums {
  static let apart = 1.18, together = 0.85
  static func turns(_ size: Double) -> Bool { size.isFinite && (size > apart || size < together) }
}

/// Where a pull of the dotted line began: what was tried already, if anything was, and the day it was on.
struct ShelfPull: Equatable {
  var step: Int?
  var day: Int?
  /// They’ve gone to a side as well, and so chosen a day.
  var isAcross = false

  /// There’s a new paper under the finger: it’s counted from the same cost and day, wherever those are now. From nothing where they’re gone.
  func kept(from was: ShelfPurse?, in now: ShelfPurse?) -> ShelfPull {
    guard let step, case .trying(let to, let on) = ShelfShowing.trying(step: step, day: day).kept(from: was, in: now) else { return ShelfPull(step: nil, day: nil, isAcross: isAcross) }
    return ShelfPull(step: to, day: on, isAcross: isAcross)
  }
}
