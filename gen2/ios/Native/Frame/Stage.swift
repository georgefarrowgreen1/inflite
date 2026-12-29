import SwiftUI

/// What the page showing asks of the valley behind it, and what the window needs to know of the page.
@MainActor final class Stage: ObservableObject {
  static let shared = Stage()

  /// The valley as at this hour, from the scene’s own hours. Nil: as it is now.
  @Published var hour: Double?
  /// Which of the scene’s days is widest.
  @Published var day: Int?
  /// They asked for all of this page, or it was too long coming: the web page shows until they go somewhere else.
  @Published var whole: String?
  /// How far the page has been scrolled over the valley, 0 to 1: it’s dimmed as words come up over it.
  @Published var veil: Double = 0
  /// A sheet has reached the top of the screen, so the clock’s over that and not the valley.
  @Published var sheetUp = false
  /// Goes up when the place they’re already at is pressed in the menu: back to its top.
  @Published var toTop = 0

  /// Another page: nothing the last one asked for stays.
  func clear() {
    if hour != nil { hour = nil }
    if day != nil { day = nil }
    if veil != 0 { veil = 0 }
    if sheetUp { sheetUp = false }
  }
}

extension EnvironmentValues {
  /// Which of the three this is drawn on.
  @Entry var paperLook: Paper.Look = .plain
  /// The valley’s covered, so nothing need be drawn.
  @Entry var valleyRests: Bool = false
  /// Pages they’ve been to stay ready behind the one that shows.
  @Entry var pageShows: Bool = true
  /// What the title leaves at its end for the corner’s acts, where there’s no back button and it’s beside them.
  @Entry var headRoom: CGFloat = 0
  /// It’s on a card already: glass never goes on glass.
  @Entry var onCard: Bool = false
  /// The hour the sun’s been dragged to, for what’s near it to stand out.
  @Entry var nearHour: Double? = nil
}

/// The colour of words and lines, right on the valley, on a sheet and on the plain ground.
enum Ink: ShapeStyle {
  case main, soft, line, fill

  func resolve(in environment: EnvironmentValues) -> Color {
    let over = environment.paperLook == .full
    let strong = environment.colorSchemeContrast == .increased
    switch self {
    case .main: return over ? Color.white : Look.ink
    case .soft: return over ? Color.white.opacity(strong ? 1 : 0.88) : Look.mut
    case .line: return over ? Color.white.opacity(strong ? 0.8 : 0.2) : Look.line
    case .fill: return over ? Color.white.opacity(0.2) : Look.sunk
    }
  }
}

enum Room {
  static let side: CGFloat = 16
  static let card: CGFloat = 16
  static let between: CGFloat = 10
  /// The menu’s own height.
  static let menu: CGFloat = 62
  /// Nothing’s laid out wider than this, however wide the phone is held.
  static let widest: CGFloat = 640
}

extension Animation {
  /// How a page comes and goes.
  static let page: Animation = .spring(response: 0.42, dampingFraction: 0.92)
  static let small: Animation = .spring(response: 0.32, dampingFraction: 0.78)
}
