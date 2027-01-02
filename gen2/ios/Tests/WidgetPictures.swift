import SwiftUI
import WidgetKit
import XCTest

/// Every widget at its real sizes, made up, by day and by night, tinted, and with the largest words, to look at: in the folder
/// VALLEY_OUT names, as widget-<name>-<light|dark>.png. Without one they’re only drawn, which finds any that can’t be.
@MainActor final class WidgetPictures: XCTestCase {
  private struct Shot {
    let name: String
    let family: WidgetFamily
    let part: LakeBack.Part
    var isCalm = false
    var isWet = false
    let face: (Lake) -> AnyView
  }

  // (an iPhone 402 points wide, as the Pro is)
  private func size(_ family: WidgetFamily) -> CGSize {
    switch family {
    case .systemMedium: return CGSize(width: 364, height: 170)
    case .systemLarge: return CGSize(width: 364, height: 382)
    case .accessoryCircular: return CGSize(width: 76, height: 76)
    case .accessoryRectangular: return CGSize(width: 172, height: 76)
    case .accessoryInline: return CGSize(width: 257, height: 26)
    default: return CGSize(width: 170, height: 170)
    }
  }

  private var shots: [Shot] {
    var all: [Shot] = []
    let home: [(String, WidgetFamily)] = [("small", .systemSmall), ("medium", .systemMedium), ("large", .systemLarge)]
    for (name, family) in home {
      all.append(Shot(name: "today-\(name)", family: family, part: .peaks) { AnyView(DayFaceView(lake: $0, family: family)) })
      all.append(Shot(name: "weather-\(name)", family: family, part: .sky) { AnyView(WeatherFaceView(lake: $0, family: family)) })
    }
    for (name, family) in home.prefix(2) {
      all.append(Shot(name: "todos-\(name)", family: family, part: .water, isCalm: true) { AnyView(TodoFaceView(lake: $0, family: family)) })
      all.append(Shot(name: "training-\(name)", family: family, part: .peaks, isCalm: true) { AnyView(TrainFaceView(lake: $0, family: family)) })
      all.append(Shot(name: "ask-\(name)", family: family, part: .sky, isCalm: true) { _ in AnyView(AskFaceView(family: family)) })
    }
    all.append(Shot(name: "rain-medium", family: .systemMedium, part: .sky, isWet: true) { AnyView(WeatherFaceView(lake: $0, family: .systemMedium)) })
    return all
  }

  private var locked: [Shot] {
    [
      Shot(name: "lock-today", family: .accessoryRectangular, part: .sky) { AnyView(DayFaceView(lake: $0, family: .accessoryRectangular)) },
      Shot(name: "lock-today-inline", family: .accessoryInline, part: .sky) { AnyView(DayFaceView(lake: $0, family: .accessoryInline)) },
      Shot(name: "lock-weather", family: .accessoryRectangular, part: .sky) { AnyView(WeatherFaceView(lake: $0, family: .accessoryRectangular)) },
      Shot(name: "lock-weather-round", family: .accessoryCircular, part: .sky) { AnyView(WeatherFaceView(lake: $0, family: .accessoryCircular)) },
      Shot(name: "lock-todos-round", family: .accessoryCircular, part: .sky) { AnyView(TodoFaceView(lake: $0, family: .accessoryCircular)) },
      Shot(name: "lock-training-round", family: .accessoryCircular, part: .sky) { AnyView(TrainFaceView(lake: $0, family: .accessoryCircular)) },
    ]
  }

  func testEveryWidgetIsDrawn() throws {
    for isNight in [false, true] {
      let theme = isNight ? "dark" : "light", lake = Lake.made(isNight: isNight), wet = Lake.made(isNight: isNight, isWet: !isNight)
      for shot in shots where !(shot.isWet && isNight) {
        let its = shot.isWet ? wet : lake
        try draw(shot, its, "\(shot.name)-\(theme)") { LakeBack(sky: its.sky, doing: its.doing, part: shot.part, isCalm: shot.isCalm) }
        // (iOS takes the lake away on a tinted or clear Home Screen, and on its side while it charges)
        if isNight { try draw(shot, its, "\(shot.name)-tinted-\(theme)", ink: .tinted) { Color(red: 0.16, green: 0.14, blue: 0.24) } }
        else { try draw(shot, its, "\(shot.name)-words-\(theme)", type: .accessibility3) { LakeBack(sky: its.sky, doing: its.doing, part: shot.part, isCalm: shot.isCalm) } }
      }
      for shot in locked { try draw(shot, lake, "\(shot.name)-\(theme)", ink: .lock) { Color(red: 0.2, green: 0.17, blue: 0.3) } }
    }
  }

  /// A ride indoors on the lock screen, as it is in each state. iOS gives it 160 points at the most.
  func testARideIndoorsIsDrawn() throws {
    let signs = RideSigns([:], shows: .speed, sport: "ride", isInside: true), now = Date(timeIntervalSinceNow: -1518)
    let bits = InsideBit.few([RideStep(name: "", seconds: 600, watts: nil, cue: nil, tone: "easy", high: 0.5)] + (0..<5).flatMap { _ in [RideStep(name: "", seconds: 180, watts: nil, cue: nil, tone: "hard", high: 1), RideStep(name: "", seconds: 240, watts: nil, cue: nil, tone: "rest", high: 0.3)] })
    func shown(_ state: RideShown.State, _ change: (inout RideShown) -> Void = { _ in }) -> RideShown {
      var all = RideShown(state: state, since: now, time: "25:18", distance: "0.0 km", third: nil, step: nil, stepEnds: state == .on ? Date(timeIntervalSinceNow: 102) : nil)
      (all.watts, all.hr, all.at, all.part, all.tone) = (268, 164, 0.538, "Hard, 3 of 5", "hard")
      change(&all)
      return all
    }
    let states: [(String, RideShown, [InsideBit])] = [
      ("on", shown(.on), bits), ("paused", shown(.paused), bits), ("waits", shown(.paused) { $0.waits = true }, bits), ("nowatts", shown(.on) { $0.watts = nil }, bits),
      ("free", shown(.on) { ($0.part, $0.tone, $0.at, $0.stepEnds) = (nil, nil, nil, nil) }, []), ("cut", shown(.cut), bits),
    ]
    // (two buttons and a heart rate don’t fit beside the watts: it came out as “1…” and “Fi…”)
    XCTAssertEqual(InsideWords.beats(shown(.on)), 164)
    XCTAssertNil(InsideWords.beats(shown(.paused)))
    for (name, its, bits) in states {
      for type in [DynamicTypeSize.large, .xLarge] {
        let card = InsideOnLock(now: its, signs: signs, bits: bits) { _, key in key }.padding(.horizontal, Look.space4).padding(.vertical, Look.space3).frame(width: 364).background(Color(red: 0.055, green: 0.086, blue: 0.22))
        let drawing = ImageRenderer(content: card.environment(\.dynamicTypeSize, type).environment(\.colorScheme, .dark))
        drawing.scale = 3
        let picture = try XCTUnwrap(drawing.uiImage, name)
        XCTAssertLessThanOrEqual(picture.size.height, 160, name)
        guard type == .large, let folder = ProcessInfo.processInfo.environment["VALLEY_OUT"] else { continue }
        let place = URL(fileURLWithPath: folder, isDirectory: true)
        try FileManager.default.createDirectory(at: place, withIntermediateDirectories: true)
        try picture.pngData()?.write(to: place.appendingPathComponent("widget-inside-\(name).png"))
      }
    }
    // (one that an iPhone hasn’t got would draw nothing)
    for name in [InsideMark.bike, "pause.fill", "play.fill", "heart", "tv", "minus", "plus"] { XCTAssertNotNil(UIImage(systemName: name), name) }
  }

  /// Every kind of weather there is, as it’d be about noon.
  func testEveryWeatherIsDrawn() throws {
    let noon = try XCTUnwrap(Calendar(identifier: .gregorian).date(from: DateComponents(timeZone: TimeZone(identifier: "Europe/London"), year: 2026, month: 12, day: 30, hour: 11)))
    for (kind, much, says) in [("rain", 0.2, "Rain until eleven"), ("rain", 1, "Rain until six"), ("storm", 0.9, "Storms until five"), ("snow", 0.6, "Snow until two"), ("fog", 0, "Mist until ten"), ("cloud", 0, "Dry all day"), ("part", 0, "Dry all day"), ("sun", 0, "Dry all day")] as [(String, Double, String)] {
      var lake = Lake.example
      lake.sky = HourSky.at(noon, weather: kind, zone: TimeZone(identifier: "Europe/London") ?? .current)
      lake.doing = SkyDoing(kind: kind, much: much)
      lake.outlook = says
      for (name, family) in [("small", WidgetFamily.systemSmall), ("medium", .systemMedium)] {
        let shot = Shot(name: "sky", family: family, part: .sky) { AnyView(WeatherFaceView(lake: $0, family: family)) }
        try draw(shot, lake, "sky-\(kind)\(much == 1 ? "-hard" : "")-\(name)-light") { LakeBack(sky: lake.sky, doing: lake.doing, part: .sky) }
      }
    }
  }

  private func draw<Back: View>(_ shot: Shot, _ lake: Lake, _ name: String, ink: LakeInk = .full, type: DynamicTypeSize = .large, @ViewBuilder back: () -> Back) throws {
    let size = size(shot.family)
    let whole = ZStack {
      back()
      shot.face(lake).environment(\.lakeInk, ink)
    }
    .frame(width: size.width, height: size.height)
    .clipShape(RoundedRectangle(cornerRadius: min(26, size.height / 2), style: .continuous))
    .foregroundStyle(Color.white)
    .environment(\.dynamicTypeSize, type)
    .environment(\.colorScheme, name.hasSuffix("dark") ? .dark : .light)
    let drawing = ImageRenderer(content: whole)
    drawing.scale = 3
    let picture = try XCTUnwrap(drawing.uiImage?.pngData(), name)
    guard let folder = ProcessInfo.processInfo.environment["VALLEY_OUT"] else { return }
    let place = URL(fileURLWithPath: folder, isDirectory: true)
    try FileManager.default.createDirectory(at: place, withIntermediateDirectories: true)
    try picture.write(to: place.appendingPathComponent("widget-\(name).png"))
  }
}
