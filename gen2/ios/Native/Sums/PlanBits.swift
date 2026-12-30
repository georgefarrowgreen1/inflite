import Foundation

/// What the pages for their plan, the workouts and one of those are made of. The same in app/src/native/parts-plan.ts.
enum PlanMore: Equatable {
  case skyline(SkylineBit)

  static func read(_ kind: String, from decoder: Decoder) throws -> PlanMore? {
    switch kind {
    case "skyline": return .skyline(try SkylineBit(from: decoder))
    default: return nil
    }
  }
}

struct SkylineBit: Codable, Equatable {
  var says: String
}
