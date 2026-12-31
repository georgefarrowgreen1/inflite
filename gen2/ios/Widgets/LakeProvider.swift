// One timeline for every widget: what’s kept, what’s been ticked, and a picture for each time something in it changes. InFlite’s asked
// for the day or the forecast at most once in half an hour, by whichever widget is first, however many there are; and for the day as soon as it changes, where InFlite can say so.
import SwiftUI
import WidgetKit

struct LakeEntry: TimelineEntry {
  let date: Date
  let lake: Lake
  /// for a Smart Stack to bring it up when it’s worth seeing
  var relevance: TimelineEntryRelevance?
}

/// What a widget has to ask for. The day comes with its own weather, and what’s for training came from the page.
enum LakeWants { case day, weather, nothing }

/// One ask at a time, so that widgets drawn together wait for the same answer.
private actor LakeAsks {
  static let shared = LakeAsks()
  private var day: Task<WidgetAnswer<DayAnswer>, Never>?
  private var weather: Task<WidgetAnswer<WeatherAnswer>, Never>?

  func theDay() async -> WidgetAnswer<DayAnswer> {
    if let day { return await day.value }
    let task = Task { await WidgetAnswers.day(api: Api(), shelf: Shelf(), vault: Keychain()) }
    day = task
    let answer = await task.value
    day = nil
    return answer
  }
  func theWeather() async -> WidgetAnswer<WeatherAnswer> {
    if let weather { return await weather.value }
    let task = Task { await WidgetAnswers.weather(api: Api(), shelf: Shelf(), vault: Keychain()) }
    weather = task
    let answer = await task.value
    weather = nil
    return answer
  }
}

struct LakeProvider: TimelineProvider {
  let wants: LakeWants
  let what: LakeFor

  func placeholder(in context: Context) -> LakeEntry { LakeEntry(date: Date(), lake: Lake.example) }

  func getSnapshot(in context: Context, completion: @escaping (LakeEntry) -> Void) {
    if context.isPreview { return completion(placeholder(in: context)) }
    // (wanted at once, so it’s from what’s kept)
    let now = Date()
    completion(LakeEntry(date: now, lake: Self.held(note: WidgetSays.setUp).at(now)))
  }

  func getTimeline(in context: Context, completion: @escaping (Timeline<LakeEntry>) -> Void) {
    Task {
      let shelf = Shelf(), vault = Keychain()
      var note = vault.pass == nil ? WidgetSays.setUp : WidgetSays.away, asked: Date?
      switch wants {
      case .day:
        if let kept = WidgetAnswers.held(WidgetAnswers.dayName, as: DayAnswer.self, shelf: shelf, vault: vault, within: GlanceGiven.stays(shelf: shelf, vault: vault)) { asked = kept.at }
        else if case .noPass = await LakeAsks.shared.theDay() { note = WidgetSays.setUp }
      case .weather:
        if let kept = WidgetAnswers.held(WidgetAnswers.weatherName, as: WeatherAnswer.self, shelf: shelf, vault: vault) { asked = kept.at }
        else {
          switch await LakeAsks.shared.theWeather() {
          case .noPass: note = WidgetSays.setUp
          case .refused: note = WidgetSays.noPlace
          case .kept, .nothing: break
          }
        }
      case .nothing: break
      }
      let now = Date()
      var held = Self.held(note: note)
      // (somebody without a place has no weather, whatever was kept before)
      if wants == .weather, note == WidgetSays.noPlace { held.weather = nil; held.day = nil }
      let entries = held.turns(after: now).map { at -> LakeEntry in
        let lake = held.at(at), weight = held.weight(of: what, lake, at: at)
        return LakeEntry(date: at, lake: lake, relevance: weight > 0 ? TimelineEntryRelevance(score: Float(weight)) : nil)
      }
      completion(Timeline(entries: entries, policy: .after(WidgetAnswers.next(asked, now: now))))
    }
  }

  private static func held(note: String) -> LakeHeld {
    let shelf = Shelf()
    return LakeHeld(
      account: Keychain().pass?.account, day: shelf.read(WidgetAnswers.dayName, as: DayAnswer.self), weather: shelf.read(WidgetAnswers.weatherName, as: WeatherAnswer.self),
      training: shelf.read(TrainingGiven.name, as: TrainingGiven.self), ticks: Ticks.all(), fahrenheit: fahrenheit, note: note)
  }

  /// As the phone is set, for temperatures: only for what was kept before InFlite said what they’ve chosen.
  private static var fahrenheit: Bool { UnitTemperature(forLocale: .current, usage: .weather) == .fahrenheit }
}

/// What a widget says when it has nothing to show.
enum WidgetSays {
  static let setUp = "Open InFlite to finish setting up"
  static let away = "No connection. Open InFlite to catch up"
  static let noPlace = "Choose a place in Weather"
  static let noTraining = "Open InFlite to see your training here"
}

/// What every widget has round it: its piece of the lake, how iOS is drawing it, and where a tap goes.
struct LakeWidget<Face: View>: View {
  let lake: Lake
  let part: LakeBack.Part
  var isCalm = false
  let opens: String
  @ViewBuilder let face: (WidgetFamily) -> Face
  @Environment(\.widgetFamily) private var family
  @Environment(\.widgetRenderingMode) private var mode

  private var ink: LakeInk { mode == .fullColor ? .full : mode == .accented ? .tinted : .lock }

  var body: some View {
    face(family)
      .environment(\.lakeInk, ink)
      .containerBackground(for: .widget) { LakeBack(sky: lake.sky, doing: lake.doing, part: part, isCalm: isCalm) }
      .widgetURL(AppLink.url(opens))
  }
}

/// Why there’s nothing else, in the room there is.
struct LakeNote: View {
  let words: String
  let family: WidgetFamily
  @Environment(\.lakeInk) private var ink

  var body: some View {
    switch family {
    case .accessoryInline: Text(words)
    case .accessoryCircular: Image(systemName: "arrow.up.forward.app").font(Look.text(5)).accessibilityLabel(words)
    case .accessoryRectangular: Text(words).font(Look.text(1)).frame(maxWidth: .infinity, alignment: .leading)
    default: Text(words).font(Look.text(3).bold()).overLake(ink).minimumScaleFactor(0.6).frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .bottomLeading).padding(Look.space4)
    }
  }
}
