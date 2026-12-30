import Foundation

extension Lake {
  /// Made up, for choosing a widget, while the first answer’s on its way, and to look at.
  static let example = made()

  static func made(isNight: Bool = false, isWet: Bool = false) -> Lake {
    let zone = TimeZone(identifier: "Europe/London") ?? .current
    var calendar = Calendar(identifier: .gregorian)
    calendar.timeZone = zone
    func at(_ hour: Int, _ minute: Int = 0) -> Date { calendar.date(from: DateComponents(year: 2026, month: 5, day: 12, hour: hour, minute: minute)) ?? Date() }
    func line(_ id: String, _ title: String, _ hour: Int, _ minute: Int = 0, type: String = "event") -> DayAnswer.Line {
      DayAnswer.Line(id: id, item: id, type: type, slot: "timed", at: at(hour, minute), until: type == "task" ? nil : at(hour + 2, minute), title: title)
    }
    func todo(_ id: String, _ title: String, due: String) -> DayAnswer.Line {
      DayAnswer.Line(id: id, item: id, type: "task", slot: "to-do", until: nil, title: title, due: due, actions: [DayAnswer.Act(kind: "done", body: .init(version: 1))])
    }
    var ride = line("ride", "Lakes loop", 9)
    ride.session = DayAnswer.Session(sport: "ride")
    var dinner = line("dinner", "Dinner with Tom", 19)
    dinner.leave = at(18, 50)
    dinner.where = "Keswick"
    var call = line("call", "Call Amir", 14, 30, type: "task")
    call.actions = [DayAnswer.Act(kind: "done", body: .init(version: 1))]
    if isNight { (ride.past, call.past, dinner.past) = (true, true, true) }
    let days = [
      DayAnswer.Day(date: "2026-05-12", zone: zone.identifier, moments: [todo("post", "Post the parcel", due: "2026-05-12"), todo("bread", "Buy bread", due: "2026-05-12"), ride, call, dinner]),
      DayAnswer.Day(date: "2026-05-13", zone: zone.identifier, moments: [line("dentist", "Dentist", 9, 10)]),
      DayAnswer.Day(date: "2026-05-15", zone: zone.identifier, moments: [todo("train", "Book the train", due: "2026-05-15")]),
    ]
    let now = isNight ? at(21, 20) : isWet ? at(17) : at(12, 10), first = calendar.component(.hour, from: now)
    let skies = isNight ? ["moon", "moon", "moon", "moon", "moon", "moon", "moon"] : isWet ? ["rain", "rain", "rain", "rain", "cloud", "cloud", "moon"] : ["part", "sun", "cloud", "cloud", "part", "rain", "rain"]
    let hours = skies.enumerated().map { i, sky in
      WeatherAnswer.Hour(at: at(first).addingTimeInterval(Double(i) * 3600), temp: Double((isNight ? 5 : 9) - i / 2), sky: sky, label: sky, mm: sky == "rain" ? [0.4, 2.2, 1.6, 0.8, 0, 0.6, 1][i] : 0)
    }
    let ahead = ["rain", "part", "sun", "cloud"].enumerated().map { i, sky in WeatherAnswer.Day(date: "2026-05-\(13 + i)", high: Double(14 - i), low: Double(6 - i), sky: sky) }
    let weather = WeatherAnswer(
      place: "Keswick", zone: zone.identifier, say: "", now: .init(temp: isNight ? 4 : 8, sky: skies[0], label: isNight ? "Clear" : "Bright spells"), hours: hours,
      days: [.init(date: "2026-05-12", high: 14, low: 4, sky: skies[0], sunrise: at(5, 12), sunset: at(21, 1))] + ahead, updated: now)
    let training = TrainingGiven(
      days: [("11", 1, 1, 40), ("12", 1, 1, 60), ("13", 0, 0, 0), ("14", 1, 1, 75), ("15", 0, 0, 0), ("16", 1, 0, 180), ("17", 1, 0, 45)].map { .init(date: "2026-05-\($0.0)", planned: $0.1, done: $0.2, minutes: $0.3) },
      next: [.init(id: "loop", date: "2026-05-12", title: "Lakes loop", detail: "68 km, 3 h", sport: "ride", start: "/fitness/record", page: "/fitness", shape: [0.1, 0.16, 0.34, 0.3, 0.32, 0.62, 0.96, 0.74, 0.48, 0.5, 0.7, 0.62, 0.3, 0.14])])
    return LakeHeld(
      account: "example", day: Kept(value: DayAnswer(days: days), at: now, account: "example"), weather: Kept(value: weather, at: now, account: "example"),
      training: Kept(value: training, at: now, account: "example"), ticks: isNight ? [] : [Ticked(item: "post", done: true, at: now, went: true)]
    ).at(now)
  }
}
