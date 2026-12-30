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

struct PlannerBit: Codable, Equatable {
  var says: String
}
