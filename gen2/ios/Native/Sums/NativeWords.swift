import Foundation

/// What the page asks of the app’s own pages, beyond Paper. Pure, and tested with BridgeWords.

/// A question, and what a page answering it could be made of. The model sees what each is, and never what’s in it.
struct MakePick: Equatable {
  struct Offer: Equatable {
    let id: String
    let what: String
  }
  let id: String
  let question: String
  let parts: [Offer]
  let views: [Offer]
}

/// What an indoor trainer’s told to do: hold a power, feel like a slope in per cent, or be left alone.
enum TrainerAim: Equatable { case watts(Double), grade(Double), free }

/// The trainer, as the page gets it.
struct TrainerNow: Equatable {
  struct Found: Equatable {
    let id: UUID
    let name: String
    /// found, on or away
    let state: String
    /// It takes a slope, and isn’t only read.
    let steers: Bool
  }
  var found: [Found] = []
  var watts: Double?
  var cadence: Double?
  /// Km an hour, as it says itself.
  var speed: Double?
  /// Beats a minute, from a strap joined through RideSensors.
  var heart: Double?
  /// The watts it can hold, from and to. Nil if it can’t hold a power.
  var range: [Double]?
  /// What it was last told, if it took it.
  var aim: TrainerAim?

  var words: [String: Any] {
    var out: [String: Any] = ["found": found.map { ["id": $0.id.uuidString.lowercased(), "name": $0.name, "state": $0.state, "steers": $0.steers] as [String: Any] }]
    if let watts { out["watts"] = watts }
    if let cadence { out["cadence"] = cadence }
    if let speed { out["speed"] = speed }
    if let heart { out["heart"] = heart }
    if let range { out["range"] = range }
    switch aim {
    case .watts(let w)?: out["aim"] = ["watts": w]
    case .grade(let g)?: out["aim"] = ["grade": g]
    case .free?: out["aim"] = ["free": true]
    case nil: break
    }
    return out
  }
}
