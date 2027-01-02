import Observation
import SwiftUI
import UIKit

/// What the page showing asks of the valley behind it, and what the window needs to know of the page.
@MainActor @Observable final class Stage {
  static let shared = Stage()

  /// The valley as at this hour, from the scene’s own hours. Nil: as it is now.
  var hour: Double?
  /// Which of the scene’s days is widest.
  var day: Int?
  /// What’s wrong with all of it, whatever page they’re at (NativeScreen says so): a page that’s kept has a word of it over the menu, and one that isn’t says it itself.
  var trouble: LateTrouble?
  /// The phone has no connection just now.
  var isCut = false
  /// Goes up each time they ask for it again, and what’s being waited for is waited for afresh.
  private(set) var tries = 0
  func again() {
    tries += 1
    if Gallery.paper == nil { Web.shared.again() }
  }
  /// How far the page has been scrolled over the valley, 0 to 1: it’s dimmed as words come up over it.
  var veil: Double = 0
  /// The page has been scrolled so far that the clock’s over frost and not the lake.
  var sheetUp = false
  /// They’re reading down a page, so the menu draws in to one round button. It comes back as they scroll up.
  var tucked = false
  /// A picture, a map or a colour is behind the clock and the corner’s buttons, until it’s scrolled away. HeroScroll says so.
  var hero = false
  /// So is the picture of Astra’s world. WorldView says so, and says when it isn’t: by itself, so that as one page takes another’s place at the same address neither undoes what the other said.
  var world = false
  /// That picture’s a map, which is pale by day.
  var pale = false
  /// What’s behind the clock and Back is a picture of some sort.
  var isOverPicture: Bool { hero || world }
  /// One that what’s over it is white on. By day a map isn’t, and it’s dark words there as on any page.
  func isOverDark(_ scheme: ColorScheme) -> Bool { isOverPicture && (scheme == .dark || !pale) }
  /// Something of the page has gone up behind the corner’s buttons, on a page that keeps what’s at its top there. KeptScroll says so; on any other `veil` does.
  var over = false
  /// How tall what’s at a chat’s foot is: its box, and what’s over that. ChatPage says so, for what’s said in passing to be clear of it.
  var boxTall: CGFloat = 0
  /// The page whose own bar is where the corner’s buttons were, so they’re away: Library’s, once it’s read. Its page says so.
  var barred: String?
  /// What the page has over the menu: Library’s Search and +. PageMenu draws it, and the page says what’s in it (Frame/SidePages.swift).
  var tools: StageTools?
  /// The thing that was just pressed, for its page to open out of. Taken once.
  @ObservationIgnored var from: Touched?
  /// Where on the screen each thing that opens a page is, by where it goes, for that page to close into.
  @ObservationIgnored var spots: [String: Touched] = [:]
  /// The page can be pulled down: it’s at its top. Whatever scrolls says so.
  @ObservationIgnored var isAtTop = true
  /// The keyboard’s up.
  @ObservationIgnored var isTyping = false

  /// Goes up when the place they’re already at is pressed in the menu: back to its top.
  var toTop = 0

  /// They’ve scrolled this far, and last turned round there: the menu draws in on the way down and comes back on the way up. What’s given
  /// back is where to count from next. Where Search and + are over it they’re soon in the way of what’s read, so it draws in at the first of it.
  func reads(to now: Double, since: Double) -> Double {
    let its = ShelfSpots.reads(to: now, since: since, isTucked: tucked, hasTools: tools != nil)
    if tucked != its.isTucked { tucked = its.isTucked }
    return its.since
  }

  /// Another page: nothing the last one asked for stays.
  func clear() {
    if over { over = false }
    if boxTall != 0 { boxTall = 0 }
    if hour != nil { hour = nil }
    if day != nil { day = nil }
    if veil != 0 { veil = 0 }
    if sheetUp { sheetUp = false }
    if tucked { tucked = false }
    if hero { hero = false }
    if pale { pale = false }
    if world { world = false }
    isAtTop = true
  }
}

/// Library’s own two, over the menu’s right end: `at` is the page they’re for, `search` where looking is, and `add` a menu of what can be added, this page’s own first.
struct StageTools: Equatable {
  var at: String
  var search: Act
  var add: Act
}

extension EnvironmentValues {
  /// Which of the three this is drawn on.
  @Entry var paperLook: Paper.Look = .plain
  /// The lake of the page something’s on, for what shows a piece of it.
  @Entry var pageScene: Scene? = nil
  /// The valley’s covered, so nothing need be drawn.
  @Entry var valleyRests: Bool = false
  /// It rests under a sheet, and can still be seen above it.
  @Entry var valleyIsUnder: Bool = false
  /// Pages they’ve been to stay ready behind the one that shows.
  @Entry var pageShows: Bool = true
  /// What the title leaves at its end for the corner’s acts, where there’s no back button and it’s beside them.
  @Entry var headRoom: CGFloat = 0
  /// It’s on a card already: glass never goes on a card, nor on glass.
  @Entry var onCard: Bool = false
  /// How much of the screen’s left to the picture, between a page’s title and what’s under it.
  @Entry var skyRoom: CGFloat = 0.26
  /// It’s the weather, a day at a time: what’s behind words is the colour of the sky, and never grey.
  @Entry var overSky: Bool = false
  /// White words stand straight on the lake, with no card under them: the smaller ones are whiter there, and Backdrop has the lake as dark as they need.
  @Entry var onLake: Bool = false
  /// Rows that open something end in a small arrow, where there’s nothing else at their end.
  @Entry var arrows: Bool = false
  /// The one that stands out is its colour and nothing else, with no rim and no glow: on Fitness’s seven, where nothing shines but glass.
  @Entry var actsAreFlat: Bool = false
  /// What’s pressed is on glass, 52 tall, and never grey: on a page that’s about one picture (Pages/DeepPage.swift).
  @Entry var actsAreGlass: Bool = false
  /// Whether the picture this is in has drawn itself in. Anywhere but on the page Fitness or Library has just opened on it has (`.fitsDraws`).
  @Entry var fitsDrawn: Bool = true
  /// What’s pressed here is answered here first: true, and nothing else is told of it. (Never mind, on Money’s cost, is the app’s own)
  @Entry var actDoes: ((Act) -> Bool)? = nil
}

/// The colour of words and lines, by whether what’s behind them is light or dark. (`colorScheme` is the page’s own: over the
/// lake it goes by the light there, and on a list by the phone.)
enum Ink: ShapeStyle {
  case main, soft, line, fill

  func resolve(in environment: EnvironmentValues) -> Color {
    let dark = environment.colorScheme == .dark
    let strong = environment.colorSchemeContrast == .increased
    let night = Color(red: 0.063, green: 0.075, blue: 0.11)
    switch self {
    case .main: return dark ? Color.white : night
    case .soft: return dark ? Color(red: 0.92, green: 0.93, blue: 1).opacity(strong ? 1 : environment.onLake ? SceneSums.quiet : 0.76) : Color(red: 0.086, green: 0.102, blue: 0.165).opacity(strong ? 1 : 0.76)
    case .line: return dark ? Color.white.opacity(strong ? 0.8 : 0.12) : night.opacity(strong ? 0.8 : 0.12)
    case .fill: return dark ? Color.white.opacity(0.16) : night.opacity(0.08)
    }
  }
}

enum Room {
  /// What a page is on, and what a card on it is: Apple’s own two, so light and dark and more contrast are right.
  static let ground = Color(uiColor: UIColor { $0.userInterfaceStyle == .dark ? UIColor.black : UIColor(red: 0.953, green: 0.953, blue: 0.969, alpha: 1) })
  static let paper = Color(uiColor: UIColor { $0.userInterfaceStyle == .dark ? UIColor(red: 0.106, green: 0.106, blue: 0.125, alpha: 1) : UIColor.white })
  static let side: CGFloat = 16
  static let card: CGFloat = 16
  static let between: CGFloat = 10
  /// The menu’s own height.
  static let menu: CGFloat = 62
  /// What’s next, in a strip over the menu.
  static let strip: CGFloat = 48
  /// What’s at the start of a row: a face, a tick, an icon. The same for all, so that titles line up.
  static let lead: CGFloat = 40
  /// Nothing’s laid out wider than this, however wide the phone is held.
  static let widest: CGFloat = 640
}

extension Animation {
  /// How a page comes and goes.
  static let page: Animation = .spring(response: 0.44, dampingFraction: 0.86)
  static let small: Animation = .spring(response: 0.32, dampingFraction: 0.78)
  /// The menu drawing in and out, and what floats finding its place.
  static let menu: Animation = .spring(response: 0.46, dampingFraction: 0.74)
}
