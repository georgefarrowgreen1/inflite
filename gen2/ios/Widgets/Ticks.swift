// A tick on a widget, or on a notification: sent with the widgets’ own pass, which can already add things and change them, and kept
// until InFlite’s next answer has it. Nothing’s shown as done that InFlite didn’t take.
import Foundation

enum Ticks {
  private struct Done: Encodable {
    let done: Date?
    // (said as null when it’s taken back: leaving it out would leave it done)
    func encode(to encoder: Encoder) throws {
      var box = encoder.container(keyedBy: CodingKeys.self)
      try box.encode(done, forKey: .done)
    }
    private enum CodingKeys: String, CodingKey { case done }
  }

  private struct Change<Data: Encodable>: Encodable {
    let version: Int
    let data: Data
  }
  private struct Changed: Decodable { let version: Int }

  /// The newest version’s taken once it’s known, as what they mean is the thing itself and not how it was.
  private static func change<Data: Encodable>(_ item: String, _ version: Int, _ data: Data, key: String, _ api: Api) async throws {
    do { _ = try await api.patch("/v2/items/\(item)", Change(version: version, data: data), key: key, as: Changed.self) }
    catch ApiFault.moved(to: let now) { _ = try await api.patch("/v2/items/\(item)", Change(version: now, data: data), key: key + "-2", as: Changed.self) }
  }
  private static func isItem(_ s: String) -> Bool { s.range(of: "\\A[A-Za-z0-9_-]{1,80}\\z", options: .regularExpression) != nil }

  /// Whether InFlite took it. One that was changed elsewhere meanwhile is still the thing they mean, so it’s ticked as it now is.
  @discardableResult
  static func set(_ tick: Ticking, done: Bool, now: Date = Date(), api: Api = Api(), shelf: Shelf = Shelf(), vault: Vault = Keychain()) async -> Bool {
    guard isItem(tick.item), let account = vault.pass?.account else { return false }
    let went = (try? await change(tick.item, tick.version, Done(done: done ? now : nil), key: "tick-\(UUID().uuidString)", api)) != nil
    // (one for each thing: the last that was pressed)
    var kept = all(shelf: shelf, vault: vault).filter { $0.item != tick.item && now.timeIntervalSince($0.at) < 86_400 }
    kept.append(Ticked(item: tick.item, done: done, at: now, went: went))
    shelf.keep(kept, as: Ticked.name, account: account, vault: vault)
    return went
  }

  static func all(shelf: Shelf = Shelf(), vault: Vault = Keychain()) -> [Ticked] {
    guard let kept = shelf.read(Ticked.name, as: [Ticked].self), kept.account == vault.pass?.account else { return [] }
    return kept.value
  }

  // MARK: Tomorrow, from a notification

  struct Move: Encodable, Equatable {
    var due: String?
    let alert: Date
  }

  /// The same again a day on: when it’s said, and when it’s due if that’s come. One that repeats is only said again, or all of it would move.
  static func tomorrow(_ line: DayAnswer.Line?, said: Date, now: Date, zone: TimeZone) -> Move {
    var calendar = Calendar(identifier: .gregorian)
    calendar.timeZone = zone
    var alert = calendar.date(byAdding: .day, value: 1, to: said) ?? said.addingTimeInterval(86_400)
    // (pressed a day or more after it came)
    while alert <= now { alert = calendar.date(byAdding: .day, value: 1, to: alert) ?? alert.addingTimeInterval(86_400) }
    guard let line, line.id == line.item else { return Move(alert: alert) }
    if line.slot == "timed", let at = line.at {
      var due = at
      while due < WidgetAnswers.midnight(after: now, zone) { due = calendar.date(byAdding: .day, value: 1, to: due) ?? due.addingTimeInterval(86_400) }
      return Move(due: due.inflite, alert: alert)
    }
    let tomorrow = WidgetAnswers.date(WidgetAnswers.midnight(after: now, zone), zone)
    return Move(due: (line.due ?? "") < tomorrow ? tomorrow : nil, alert: alert)
  }

  static func putOff(_ item: String, said: Date, now: Date = Date(), api: Api = Api(), shelf: Shelf = Shelf(), vault: Vault = Keychain()) async -> Bool {
    guard isItem(item) else { return false }
    var day = WidgetAnswers.held(WidgetAnswers.dayName, as: DayAnswer.self, shelf: shelf, vault: vault, now: now)
    if day == nil, case .kept(let kept) = await WidgetAnswers.day(api: api, shelf: shelf, vault: vault) { day = kept }
    let line = day?.value.days.flatMap(\.moments).first { $0.item == item && $0.past != true }
    let move = tomorrow(line, said: said, now: now, zone: day.flatMap { WidgetAnswers.zone($0.value) } ?? .current)
    guard (try? await change(item, line.flatMap(WidgetAnswers.ticking)?.version ?? 1, move, key: "move-\(UUID().uuidString)", api)) != nil else { return false }
    shelf.stir()
    return true
  }
}
