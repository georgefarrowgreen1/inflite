import Foundation

/// What the pages for planning a route are made of. The same in app/src/native/parts-planner.ts.
enum PlannerMore: Equatable {
  case planner(PlannerBit)

  static func read(_ kind: String, from decoder: Decoder) throws -> PlannerMore? {
    switch kind {
    case "planner": return .planner(try PlannerBit(from: decoder))
    default: return nil
    }
  }
}

/// The planner, whole: the map that’s the page, the field at its top, and the panel at its foot.
struct PlannerBit: Decodable, Equatable {
  struct Ground: Decodable, Equatable {
    var label: String
    var lines: [ChartPart.Line]
    var points: [ChartPart.Point]
    var view: ChartPart.Look
    var me: ChartPart.Me?
    var taps: Bool?
    var picks: Bool?
  }
  struct Find: Decodable, Equatable {
    var hint: String
    var value: String
    var says: String?
    var items: [PaperRow]
    /// A new one puts the keyboard up.
    var wants: Int?
  }
  struct Spot: Decodable, Equatable {
    var far: String
    var high: String
    var on: String?
  }
  struct Goes: Decodable, Equatable {
    var to: Double
    var n: Int
  }
  struct Hills: Decodable, Equatable {
    var line: String
    var heights: [Double]
    var says: String
    var spots: [Spot]
    var at: Goes?
  }
  struct Lead: Decodable, Equatable {
    var title: String
    var text: String?
  }
  struct Far: Decodable, Equatable {
    var label: String
    var value: Double
    var from: Double
    var to: Double
    var unit: String
    /// With # where the number goes.
    var says: String
    var hint: String?
  }
  struct Through: Decodable, Equatable {
    var title: String
    var detail: String?
  }
  struct Card: Decodable, Equatable {
    var title: String
    var detail: String?
    var bad: Bool?
    var acts: [Act]
  }
  struct Note: Decodable, Equatable {
    var text: String
    var bad: Bool?
    var acts: [Act]?
  }
  struct Busy: Decodable, Equatable {
    var text: String
    var stop: Act?
  }
  var map: Ground
  var find: Find
  var hills: Hills?
  var figs: [OutPart.Fig]
  /// They’re of the route that was there before.
  var stale: Bool?
  var lead: Lead?
  var far: Far?
  var through: Through?
  var acts: [Act]
  var card: Card?
  var note: Note?
  var busy: Busy?
  var tools: [Act]?
  var more: String
}

extension Paper {
  /// The planner on it, and its part’s own name, where the page is the app’s own and isn’t read.
  var planner: (id: String, plan: PlannerBit)? {
    for part in parts { if case .planner(.planner(let plan)) = part.what { return (part.id, plan) } }
    return nil
  }
  var isPlanner: Bool { planner != nil }
}
