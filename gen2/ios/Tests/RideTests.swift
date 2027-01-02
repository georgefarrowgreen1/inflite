import XCTest

/// A ride recorded without a phone: what’s kept, what it comes to, what’s said, and what’s left when the phone goes off.
final class RideTests: XCTestCase {
  private var folder = URL(fileURLWithPath: NSTemporaryDirectory())
  private var shelf: RideShelf { RideShelf(folder: folder) }
  private let id = "itm_ride-1782860400000-0a1b2c3d4e5f"
  private let t0 = 1_782_860_400_000.0

  override func setUp() { folder = URL(fileURLWithPath: NSTemporaryDirectory()).appendingPathComponent("rides-\(UUID().uuidString)", isDirectory: true) }
  override func tearDown() { try? FileManager.default.removeItem(at: folder) }

  private func fixture(_ name: String) throws -> [String: Any] {
    let at = try XCTUnwrap(Bundle(for: RideTests.self).url(forResource: name, withExtension: "json"))
    return try XCTUnwrap(try JSONSerialization.jsonObject(with: Data(contentsOf: at)) as? [String: Any])
  }
  private func ride(_ sport: String = "ride", id: String? = nil, account: String = "acc_ada", steps: [RideStep] = [], line: String? = nil, lap: Double? = nil, words: [String: String] = [:]) -> RideStart {
    RideStart(id: id ?? self.id, account: account, sport: sport, steps: steps, line: line, lap: lap, words: words)
  }
  /// Somewhere `metres` east of where it began, `secs` after.
  private func at(_ secs: Double, _ metres: Double, spd: Double? = 7, acc: Double = 5) -> RideReading {
    var r = RideReading(ms: t0 + secs * 1000)
    r.lat = 51.2
    r.lon = -0.4 + metres / (111_194.9 * cos(51.2 * Double.pi / 180))
    r.acc = acc
    r.spd = spd
    return r
  }
  private func alone(_ secs: Double, hr: Double? = nil) -> RideReading {
    var r = RideReading(ms: t0 + secs * 1000)
    r.hr = hr
    return r
  }
  /// Seven metres a second, each second from one to another, with a tick after each as the phone gives it.
  @discardableResult private func go(_ one: RideGoing, _ secs: ClosedRange<Int>, from: Double = 0) -> [String] {
    secs.flatMap { s in one.take(at(Double(s), Double(s) * 7 + from)) + one.tick(at: t0 + Double(s) * 1000 + 500, alone(0)) }
  }

  // MARK: Kept

  func testAReadingIsTheSameBytesAsThePages() throws {
    let row = try XCTUnwrap(try fixture("ride")["row"] as? [String: Any]), said = try XCTUnwrap(row["reading"] as? [String: Double])
    let bytes = try XCTUnwrap(Data(base64Encoded: try XCTUnwrap(row["base64"] as? String))), read = RideReading(bytes)
    XCTAssertEqual(bytes.count, RideReading.size)
    XCTAssertEqual(read.bytes, bytes)
    XCTAssertEqual([read.ms, read.lat, read.lon, read.acc, read.ele, read.eleAcc, read.spd, read.hr, read.pwr], ["ms", "lat", "lon", "acc", "ele", "eleAcc", "spd", "hr", "pwr"].map { said[$0] })
    XCTAssertNil(read.head)
    XCTAssertNil(read.cad)
    XCTAssertTrue(RideReading(ms: 1).isEmpty)
    XCTAssertFalse(read.isEmpty)
  }

  func testItsOnTheDiskAsItGoes() throws {
    let book = try RideBook(new: ride(), at: t0, shelf: shelf)
    XCTAssertEqual(shelf.read(id)?.state, .on)
    for s in 1...12 { book.add(at(Double(s), Double(s))) }
    XCTAssertEqual(try Data(contentsOf: shelf.rows(id)).count, 12 * RideReading.size, "each of them, whether or not it’s closed")
    XCTAssertEqual(RideBook(try XCTUnwrap(shelf.read(id)), shelf: shelf).readings(), (1...12).map { at(Double($0), Double($0)) })
  }

  func testThePhoneGoesOffWhileItsWriting() throws {
    let book = try RideBook(new: ride(), at: t0, shelf: shelf)
    for s in 1...3 { book.add(at(Double(s), Double(s))) }
    let file = try FileHandle(forWritingTo: shelf.rows(id))
    try file.seekToEnd()
    try file.write(contentsOf: at(4, 4).bytes.prefix(41))
    try file.close()
    let again = RideBook(try XCTUnwrap(shelf.read(id)), shelf: shelf)
    XCTAssertEqual(again.count, 3)
    again.add(at(5, 5))
    XCTAssertEqual(again.readings().map(\.ms), [1, 2, 3, 5].map { t0 + $0 * 1000 }, "half a one is written over")
  }

  func testWhatWontGoOnThePhoneIsHeld() throws {
    _ = try RideBook(new: ride(), at: t0, shelf: shelf)
    try FileManager.default.removeItem(at: shelf.rows(id))
    let one = RideGoing(try XCTUnwrap(shelf.read(id)), shelf: shelf)
    XCTAssertTrue(one.press(.resume, at: t0 + 500))
    go(one, 1...4)
    XCTAssertEqual(one.now(at: t0 + 4000, nil, battery: nil).unkept, 4)
    XCTAssertEqual(one.book.readings().count, 4, "and it isn’t lost to the page")
    XCTAssertEqual(try one.book.piece(from: 2)["next"] as? Int, 4)
    XCTAssertTrue(FileManager.default.createFile(atPath: shelf.rows(id).path, contents: nil))
    go(one, 5...5)
    XCTAssertNil(one.now(at: t0 + 5000, nil, battery: nil).unkept)
    XCTAssertEqual(RideBook(try XCTUnwrap(shelf.read(id)), shelf: shelf).readings().map(\.ms), (1...5).map { t0 + Double($0) * 1000 })
  }

  func testThePageTakesItInPieces() throws {
    let book = try RideBook(new: ride(), at: t0, shelf: shelf), n = RideBook.most + 10
    let all = (1...n).map { alone(Double($0), hr: 120) }
    all.forEach { book.add($0) }
    let first = try book.piece(from: 0)
    XCTAssertEqual(first["next"] as? Int, RideBook.most)
    XCTAssertEqual(first["whole"] as? Bool, false)
    XCTAssertNil(first["marks"])
    var last = try book.piece(from: RideBook.most)
    XCTAssertEqual(last["whole"] as? Bool, true)
    XCTAssertNil(last["sha256"], "not while there’s more to come")
    book.mark(.end, at: t0 + Double(n) * 1000)
    last = try book.piece(from: RideBook.most)
    let got = try [first, last].reduce(into: Data()) { $0.append(try XCTUnwrap(Data(base64Encoded: try XCTUnwrap($1["rows"] as? String)))) }
    XCTAssertEqual(RideReading.all(in: got), all)
    XCTAssertEqual((last["marks"] as? [[String: Any]])?.map { $0["is"] as? String }, ["start", "end"])
    XCTAssertEqual((last["sha256"] as? String)?.count, 64)
    XCTAssertEqual(try book.piece(from: n + 5)["next"] as? Int, n, "past the end there’s nothing, and it isn’t a fault")
    book.remove()
    XCTAssertEqual(shelf.all(), [])
    XCTAssertEqual(try FileManager.default.contentsOfDirectory(atPath: folder.path), [])
  }

  // MARK: What it comes to

  func testTheFiguresAreThePages() throws {
    let all = try XCTUnwrap(try fixture("ride")["cases"] as? [[String: Any]])
    XCTAssertGreaterThanOrEqual(all.count, 10)
    for one in all {
      let name = one["name"] as? String ?? "", makes = try XCTUnwrap(one["makes"] as? [String: Double])
      let marks = try XCTUnwrap(one["marks"] as? [[Any]]).map { RideMark(at: t0 + ($0[0] as! NSNumber).doubleValue * 1000, what: RideMark.What(rawValue: $0[1] as! String)!) }
      let readings = try XCTUnwrap(one["readings"] as? [[Any]]).map { row -> RideReading in
        func n(_ i: Int) -> Double? { i < row.count ? (row[i] as? NSNumber)?.doubleValue : nil }
        var r = RideReading(ms: t0 + n(0)! * 1000)
        (r.lat, r.lon, r.acc, r.spd, r.ele, r.eleAcc) = (n(1), n(2), n(3), n(4), n(5), n(6))
        return r
      }
      let sums = RideSums.of(RideRecord(ride: ride(one["sport"] as? String ?? ""), marks: marks), readings), now = sums.now(at: t0 + (one["at"] as! NSNumber).doubleValue * 1000)
      XCTAssertEqual(now.ms, makes["ms"]!, accuracy: 0.01, "\(name): ms")
      XCTAssertEqual(now.moving, makes["moving"]!, accuracy: 0.01, "\(name): moving")
      XCTAssertEqual(sums.metres, makes["metres"]!, accuracy: 0.01, "\(name): metres")
      XCTAssertEqual(sums.climb, makes["climb"]!, accuracy: 0.01, "\(name): climb")
    }
  }

  func testLiveIsTheSameAsReadBack() throws {
    let one = try RideGoing(new: ride(lap: 100), at: t0, shelf: shelf)
    go(one, 1...40)
    one.press(.pause, at: t0 + 41_000)
    one.press(.resume, at: t0 + 60_000)
    go(one, 61...80)
    for s in 81...100 { _ = one.tick(at: t0 + Double(s) * 1000, alone(0, hr: 130)) }
    go(one, 101...110)
    XCTAssertTrue(one.book.record.marks.contains { $0.what == .gap })
    XCTAssertGreaterThan(one.book.record.marks.filter { $0.what == .lap }.count, 2)
    let back = RideSums.of(one.book.record, one.book.readings())
    XCTAssertEqual(back.metres, one.sums.metres, accuracy: 1e-9)
    XCTAssertEqual(back.lapped, one.sums.lapped, accuracy: 1e-9)
    XCTAssertEqual(back.now(at: t0 + 111_000).ms, one.sums.now(at: t0 + 111_000).ms)
    XCTAssertEqual(back.now(at: t0 + 111_000).moving, one.sums.now(at: t0 + 111_000).moving)
  }

  // MARK: Following a route

  func testFollowingIsThePages() throws {
    let all = try XCTUnwrap(try fixture("follow")["cases"] as? [[String: Any]])
    XCTAssertGreaterThanOrEqual(all.count, 10)
    for one in all {
      let name = one["name"] as? String ?? ""
      var follow = try XCTUnwrap(RideFollow(try XCTUnwrap(one["line"] as? String)), name), want = "before"
      for fix in try XCTUnwrap(one["fixes"] as? [[Any]]) {
        let n = fix.prefix(4).map { ($0 as! NSNumber).doubleValue }
        follow.step(.init(at: t0 + n[0] * 1000, lat: n[1], lon: n[2], near: n[3]))
        if fix.count > 4 { want = fix[4] as! String }
        XCTAssertEqual(follow.on.rawValue, want, "\(name), at \(n[0])")
      }
    }
  }

  func testNoPlaceAtAllIsNotAPlace() throws {
    var follow = try XCTUnwrap(RideFollow("__owH~bmA?krD"))
    follow.step(.init(at: t0, lat: 51.2, lon: -0.4, near: -1))
    XCTAssertEqual(follow.on, .before)
    follow.step(.init(at: t0 + 1000, lat: 51.2, lon: -0.4, near: 0))
    XCTAssertEqual(follow.on, .on)
  }

  func testALineThatCantBeRead() {
    for line in ["", "_", "__owH", "not a line", "__owH~bmA", String(repeating: "~", count: 40)] { XCTAssertNil(RideFollow(line), line) }
  }

  // MARK: Sensors

  func testWhatSensorsSay() {
    func read(_ service: RideService, _ bytes: [UInt8]) -> RideBeat? { RideBeat.read(service, Data(bytes)) }
    XCTAssertEqual(read(.heart, [0x00, 148])?.hr, 148)
    XCTAssertEqual(read(.heart, [0x06, 148])?.hr, 148, "it’s being worn")
    XCTAssertEqual(read(.heart, [0x04, 148]), RideBeat(), "it isn’t")
    XCTAssertEqual(read(.heart, [0x11, 0x94, 0x00, 0x10, 0x03])?.hr, 148, "in two bytes, with the time between beats after")
    XCTAssertEqual(read(.heart, [0x00, 0]), RideBeat())
    XCTAssertNil(read(.heart, [0x01, 148]))
    XCTAssertEqual(read(.power, [0, 0, 0xd4, 0])?.pwr, 212)
    XCTAssertEqual(read(.power, [0, 0, 0xfb, 0xff])?.pwr, 0, "a crank turned back a little")
    let turned = read(.power, [0x20, 0, 0xd4, 0, 10, 0, 0, 4])
    XCTAssertEqual(turned?.turns, 10)
    XCTAssertEqual(turned?.turned, 1024)
    XCTAssertNil(read(.power, [0x20, 0, 0xd4, 0, 10]), "cut short")
    XCTAssertEqual(read(.cadence, [2, 7, 0, 0, 4])?.turns, 7)
    XCTAssertEqual(read(.cadence, [3, 1, 0, 0, 0, 0, 0, 7, 0, 0, 4])?.turned, 1024, "after a wheel’s")
    XCTAssertNil(read(.cadence, [1, 1, 0, 0, 0, 0, 0])?.turns, "a wheel by itself")
    XCTAssertNil(read(.cadence, [2, 7]))
    XCTAssertNil(read(.heart, []))
  }

  func testCadence() {
    var crank = RideCrank()
    func beat(_ turns: UInt16, _ turned: UInt16) -> RideBeat { RideBeat(turns: turns, turned: turned) }
    XCTAssertNil(crank.take(beat(65535, 65024), at: 0))
    XCTAssertEqual(crank.take(beat(1, 0), at: 1000), 240, "both of them go round")
    XCTAssertEqual(crank.take(beat(2, 1024), at: 2000), 60)
    XCTAssertEqual(crank.take(beat(2, 1024), at: 3000), 60, "between one turn and the next")
    XCTAssertEqual(crank.take(beat(2, 1024), at: 5000), 0, "they’ve stopped")
    XCTAssertEqual(crank.take(beat(3, 11264), at: 12_000), 0, "a turn with the stop in it")
    XCTAssertEqual(crank.take(beat(4, 11776), at: 12_500), 120)
  }

  // MARK: The whole of a ride

  func testARideFromBeginningToEnd() throws {
    let one = try RideGoing(new: ride(words: ["far": "{n} km"]), at: t0, shelf: shelf)
    XCTAssertEqual(go(one, 1...144), ["1 km"], "at a thousand metres, and once")
    var now = one.now(at: t0 + 144_500, alone(0, hr: 141), battery: 0.8)
    XCTAssertEqual([now.id, now.account, now.sport, now.state], [id, "acc_ada", "ride", "on"])
    XCTAssertEqual([now.ms, now.moving], [144_500, 144_500])
    XCTAssertEqual(now.metres, 1001, accuracy: 0.5)
    XCTAssertEqual([now.spd, now.acc, now.hr, now.battery], [7, 5, 141, 0.8])
    XCTAssertEqual(now.rows, 144)
    XCTAssertTrue(one.press(.pause, at: t0 + 150_000))
    XCTAssertFalse(one.press(.pause, at: t0 + 151_000), "pressed twice")
    XCTAssertFalse(one.press(.lap, at: t0 + 151_000))
    XCTAssertEqual(one.take(at(152, 2000)), [], "nothing’s counted while it’s paused")
    XCTAssertEqual(one.tick(at: t0 + 200_000, alone(0, hr: 100)), [])
    XCTAssertEqual(one.book.count, 144)
    now = one.now(at: t0 + 200_000, nil, battery: nil)
    XCTAssertEqual(now.state, "paused")
    XCTAssertEqual(now.ms, 150_000)
    XCTAssertNil(now.spd)
    XCTAssertNil(now.cut)
    XCTAssertTrue(one.press(.resume, at: t0 + 300_000))
    XCTAssertFalse(one.press(.resume, at: t0 + 300_500))
    go(one, 301...310)
    XCTAssertTrue(one.press(.end, at: t0 + 311_000))
    XCTAssertFalse(one.press(.resume, at: t0 + 312_000), "it’s over")
    XCTAssertFalse(one.press(.end, at: t0 + 312_000))
    now = one.now(at: t0 + 999_000, nil, battery: nil)
    XCTAssertEqual(now.state, "finished")
    XCTAssertEqual(now.ms, 161_000)
    XCTAssertEqual(shelf.read(id)?.marks.map(\.what), [.start, .pause, .resume, .end])
  }

  func testThePhoneStopsTheApp() throws {
    var one: RideGoing? = try RideGoing(new: ride(), at: t0, shelf: shelf)
    go(try XCTUnwrap(one), 1...60)
    one = nil
    let back = RideGoing(try XCTUnwrap(shelf.read(id)), shelf: shelf), now = back.now(at: t0 + 900_000, nil, battery: nil)
    XCTAssertEqual(now.state, "paused")
    XCTAssertEqual(now.cut, t0 + 60_000)
    XCTAssertEqual(now.ms, 60_000, "the time it wasn’t recording isn’t in it")
    XCTAssertEqual(back.shown(at: t0 + 900_000).state, .cut)
    let twice = RideGoing(try XCTUnwrap(shelf.read(id)), shelf: shelf)
    XCTAssertEqual(twice.now(at: t0 + 950_000, nil, battery: nil), now, "and it’s found the same again")
    XCTAssertTrue(twice.press(.resume, at: t0 + 1_000_000))
    go(twice, 1001...1010)
    XCTAssertNil(twice.now(at: t0 + 1_010_000, nil, battery: nil).cut)
    XCTAssertEqual(twice.now(at: t0 + 1_010_000, nil, battery: nil).ms, 70_000)
    XCTAssertEqual(twice.sums.metres, 59 * 7 + 9 * 7, accuracy: 0.5, "and nothing joins one to the other")
  }

  func testOneThatWasStoppedEndsWhenItWas() throws {
    var one: RideGoing? = try RideGoing(new: ride(), at: t0, shelf: shelf)
    go(try XCTUnwrap(one), 1...60)
    one = nil
    let back = RideGoing(try XCTUnwrap(shelf.read(id)), shelf: shelf)
    XCTAssertTrue(back.press(.end, at: t0 + 90_000_000))
    XCTAssertEqual(back.book.record.marks.last, RideMark(at: t0 + 60_000, what: .end))
  }

  func testItCarriesOnByItselfIfItWasntCutForLong() throws {
    var one: RideGoing? = try RideGoing(new: ride(), at: t0, shelf: shelf)
    go(try XCTUnwrap(one), 1...60)
    one = nil
    let back = RideGoing(try XCTUnwrap(shelf.read(id)), shelf: shelf), cut = t0 + 60_000
    // (iOS started the app again, with the phone in a pocket)
    func carries(_ secs: Double, opened: Bool) -> Bool { back.carriesOn(at: cut + secs * 1000, opened: opened) }
    XCTAssertTrue(carries(30, opened: false))
    XCTAssertTrue(carries(540, opened: false))
    XCTAssertFalse(carries(660, opened: false))
    // (they opened it: closing it may have been how they stopped)
    XCTAssertTrue(carries(30, opened: true))
    XCTAssertFalse(carries(61, opened: true))
    XCTAssertFalse(carries(540, opened: true))
    XCTAssertEqual(back.state, .paused, "asking changes nothing")
    XCTAssertNil(back.now(at: cut + 1000, nil, battery: nil).missed)
    XCTAssertTrue(back.carryOn(at: cut + 540_000))
    XCTAssertFalse(back.carriesOn(at: cut + 541_000, opened: false), "it’s on")
    XCTAssertFalse(back.carryOn(at: cut + 541_000))
    let first = back.now(at: cut + 541_000, nil, battery: nil)
    XCTAssertEqual(first.state, "on")
    XCTAssertEqual(first.missed, 540_000, "it says how long was missed")
    XCTAssertEqual(first.ms, 61_000, "and doesn’t count it")
    XCTAssertEqual(first.words["missed"] as? Double, 540_000)
    XCTAssertNil(first.cut)
    XCTAssertEqual(back.book.record.marks.map(\.what), [.start, .gap, .pause, .resume])
    XCTAssertEqual(back.shown(at: cut + 541_000).state, .on)
    // (places iOS had put by from before it carried on are too late to be counted)
    XCTAssertEqual(back.take(at(300, 9000)), [])
    go(back, 601...610)
    XCTAssertEqual(back.sums.metres, 59 * 7 + 9 * 7, accuracy: 0.5, "nothing joins one side to the other")
    // (they carried on themselves after the second: they were asked, so nothing’s said of it, then or after)
    let asked = RideGoing(try XCTUnwrap(shelf.read(id)), shelf: shelf)
    XCTAssertTrue(asked.press(.resume, at: t0 + 3_010_000))
    XCTAssertNil(asked.now(at: t0 + 3_011_000, nil, battery: nil).missed)
    go(asked, 3011...3020)
    // (and a third time in the same ride: only what’s been missed since)
    let again = RideGoing(try XCTUnwrap(shelf.read(id)), shelf: shelf), end = t0 + 3_020_000
    XCTAssertTrue(again.carriesOn(at: end + 30_000, opened: true))
    XCTAssertTrue(again.carryOn(at: end + 30_000))
    XCTAssertEqual(again.now(at: end + 31_000, nil, battery: nil).missed, 30_000)
    go(again, 3051...3060)
    XCTAssertEqual(again.sums.metres, 86 * 7, accuracy: 0.5)
    XCTAssertTrue(again.press(.end, at: t0 + 3_061_000))
    XCTAssertNil(again.now(at: t0 + 3_062_000, nil, battery: nil).missed, "it’s over")
  }

  func testItNeverCarriesOnByItselfAfterAPause() throws {
    var one: RideGoing? = try RideGoing(new: ride(), at: t0, shelf: shelf)
    go(try XCTUnwrap(one), 1...60)
    XCTAssertTrue(try XCTUnwrap(one).press(.pause, at: t0 + 61_000))
    one = nil
    let back = RideGoing(try XCTUnwrap(shelf.read(id)), shelf: shelf)
    XCTAssertFalse(back.carriesOn(at: t0 + 62_000, opened: true))
    XCTAssertFalse(back.carriesOn(at: t0 + 62_000, opened: false))
    XCTAssertFalse(back.carryOn(at: t0 + 62_000))
    XCTAssertEqual(back.state, .paused)
    // (one they carried on with themselves needs nothing said of it)
    XCTAssertTrue(back.press(.resume, at: t0 + 70_000))
    XCTAssertNil(back.now(at: t0 + 71_000, nil, battery: nil).missed)
  }

  func testNoSignal() throws {
    let one = try RideGoing(new: ride(words: ["lost": "No signal."]), at: t0, shelf: shelf)
    XCTAssertEqual((1...30).flatMap { one.tick(at: t0 + Double($0) * 1000, alone(0)) }, [], "there was none to lose")
    XCTAssertEqual(one.now(at: t0 + 30_000, nil, battery: nil).ms, 30_000, "the time goes on all the same")
    go(one, 31...40)
    XCTAssertEqual((41...80).flatMap { one.tick(at: t0 + Double($0) * 1000 + 500, alone(0, hr: 150)) }, ["No signal."], "said once")
    XCTAssertEqual(one.book.record.marks.filter { $0.what == .gap }.count, 1)
    XCTAssertGreaterThan(one.book.readings().filter { $0.hr == 150 && $0.lat == nil }.count, 30, "the heart goes on being heard")
    XCTAssertNil(one.now(at: t0 + 81_000, nil, battery: nil).spd)
    XCTAssertNil(one.shown(at: t0 + 81_000).third)
    let was = one.sums.metres
    go(one, 82...82)
    XCTAssertEqual(one.sums.metres, was, "no straight line through a tunnel")
    XCTAssertFalse(one.quiet)
  }

  func testAWorkout() throws {
    let steps = [RideStep(name: "Warm up", seconds: 10, watts: [100, 140], cue: "Easy"), RideStep(name: "Hard", seconds: 5, watts: [250, 250], cue: nil), RideStep(name: "Rest", seconds: 5, watts: nil, cue: nil)]
    let one = try RideGoing(new: ride(steps: steps, words: ["step": "{name}, {target}"]), at: t0, shelf: shelf)
    XCTAssertEqual(one.tick(at: t0 + 1, alone(0)), ["Warm up, 100 to 140 watts"], "the first, as it begins")
    XCTAssertEqual(one.now(at: t0 + 1000, nil, battery: nil).step, 0)
    one.press(.pause, at: t0 + 5000)
    one.press(.resume, at: t0 + 65_000)
    XCTAssertEqual(one.tick(at: t0 + 69_000, alone(0)), [], "a pause holds it")
    XCTAssertEqual(one.tick(at: t0 + 70_100, alone(0)), ["Hard, 250 watts"])
    let shown = one.shown(at: t0 + 71_000)
    XCTAssertEqual(shown.step, "Hard, 250 watts")
    XCTAssertEqual(try XCTUnwrap(shown.stepEnds).timeIntervalSince1970, (t0 + 75_000) / 1000, accuracy: 0.01)
    XCTAssertEqual(one.tick(at: t0 + 75_100, alone(0)), ["Rest"])
    XCTAssertEqual(one.tick(at: t0 + 80_100, alone(0)), [])
    XCTAssertNil(one.now(at: t0 + 81_000, nil, battery: nil).step, "it’s over, and the ride isn’t")
  }

  // MARK: Indoors

  private func inside(_ steps: [RideStep] = [], easier: Bool = false, words: [String: String] = [:]) -> RideStart {
    RideStart(id: id, account: "acc_ada", sport: "ride", steps: steps, line: nil, lap: nil, words: words, inside: InsideStart(easier: easier))
  }

  func testARideIndoorsFromBeginningToEnd() throws {
    let steps = [RideStep(name: "Warm up", seconds: 10, watts: [125, 188], cue: nil, tone: "easy", high: 0.3), RideStep(name: "Hard, 1 of 5", seconds: 60, watts: [255, 280], cue: nil, tone: "hard", high: 1)]
    let one = try RideGoing(new: inside(steps, words: ["step": "{name}, {target}", "lost": "No signal."]), at: t0, shelf: shelf)
    XCTAssertEqual(one.tick(at: t0 + 1, alone(0)), ["Warm up, 125 to 188 watts"])
    XCTAssertEqual(try XCTUnwrap(one.part(at: t0 + 2500)).done, 0.25, accuracy: 1e-9)
    XCTAssertEqual((1...9).flatMap { one.tick(at: t0 + Double($0) * 1000, alone(0, hr: 120)) }, [])
    XCTAssertEqual(one.book.count, 9, "a row each second, with no wait for a place")
    one.book.turn(97)
    XCTAssertEqual(one.tick(at: t0 + 10_100, alone(0, hr: 130)), ["Hard, 1 of 5, 247 to 272 watts"], "as they’ve made it")
    // (they stop for a while, which holds the part)
    XCTAssertTrue(one.press(.pause, at: t0 + 20_000))
    XCTAssertTrue(one.press(.resume, at: t0 + 620_000))
    XCTAssertEqual(try XCTUnwrap(one.part(at: t0 + 650_000)).done, 40 / 60, accuracy: 1e-6)
    XCTAssertEqual((621...660).flatMap { one.tick(at: t0 + Double($0) * 1000, alone(0, hr: 150)) }, [], "and there’s no signal to lose")
    XCTAssertFalse(one.quiet)
    XCTAssertFalse(one.book.record.marks.contains { $0.what == .gap })
    var now = one.now(at: t0 + 661_000, alone(0, hr: 150), battery: nil)
    XCTAssertEqual([now.ms, now.moving, now.metres], [61_000, 61_000, 0])
    XCTAssertEqual([now.spd, now.acc], [nil, nil])
    XCTAssertEqual(now.inside, InsideNow(percent: 97))
    XCTAssertEqual((now.words["inside"] as? [String: Any])?["trainer"] as? String, "none")
    XCTAssertNil(one.part(at: t0 + 700_000), "the session’s over, and the ride isn’t")
    XCTAssertEqual(shelf.read(id)?.percent, 97, "it’s on the disk")
    XCTAssertTrue(one.press(.end, at: t0 + 701_000))
    now = RideGoing(try XCTUnwrap(shelf.read(id)), shelf: shelf).now(at: t0 + 800_000, nil, battery: nil)
    XCTAssertEqual(now.state, "finished")
    XCTAssertEqual(now.inside?.percent, 97, "and it’s said of a finished one too")
  }

  func testWithOnlyTheClockThePhoneMaySleep() throws {
    let one = try RideGoing(new: inside(), at: t0, shelf: shelf)
    for s in 1...20 { _ = one.tick(at: t0 + Double(s) * 1000, alone(0)) }
    XCTAssertEqual(one.book.count, 4, "only the time, each five seconds")
    _ = one.tick(at: t0 + 1_220_000, alone(0))
    XCTAssertEqual(one.now(at: t0 + 1_220_000, nil, battery: nil).ms, 1_220_000, "twenty minutes asleep are ridden all the same")
    XCTAssertEqual(RideSums.of(one.book.record, one.book.readings()).now(at: t0 + 1_220_000).ms, 1_220_000)
    XCTAssertFalse(one.book.record.marks.contains { $0.what == .gap })
  }

  func testWhatTheLockScreenShowsIndoors() throws {
    let steps = [RideStep(name: "Warm up", seconds: 60, watts: [125, 188], cue: nil, tone: "easy", high: 0.3), RideStep(name: "Hard, 1 of 5", seconds: 180, watts: [255, 280], cue: nil, tone: "hard", high: 1)]
    let one = try RideGoing(new: inside(steps, words: ["togo": "to go", "pedal": "Pedal to carry on", "name": String(repeating: "a", count: 200)]), at: t0, shelf: shelf)
    var now = alone(0, hr: 164.4)
    now.pwr = 267.6
    let shown = one.shown(at: t0 + 120_000, sensors: now)
    XCTAssertEqual([shown.part, shown.tone, shown.step], ["Hard, 1 of 5", "hard", nil])
    XCTAssertEqual([shown.watts, shown.hr], [268, 164])
    XCTAssertEqual(shown.at, 0.5)
    XCTAssertEqual(try XCTUnwrap(shown.stepEnds).timeIntervalSince1970, t0 / 1000 + 240, accuracy: 0.01)
    XCTAssertEqual([one.signs.togo, one.signs.watts, one.signs.indoors, one.signs.pedal], ["to go", "watts", "Indoors", "Pedal to carry on"])
    XCTAssertEqual(one.signs.name.count, 40)
    let bare = one.shown(at: t0 + 120_000, isBare: true)
    XCTAssertEqual([bare.part, bare.tone], [nil, nil], "nobody will be awake to change it")
    XCTAssertEqual([bare.isBare, bare.waits], [true, nil])
    XCTAssertNil(bare.stepEnds)
    one.press(.pause, at: t0 + 121_000)
    XCTAssertEqual(one.shown(at: t0 + 122_000, waits: true).waits, true)
    // (and one outdoors says none of it)
    let out = RideSigns([:], shows: .speed, sport: "ride")
    XCTAssertEqual([out.togo, out.watts, out.indoors, out.pedal], [nil, nil, nil, nil])
  }

  func testARideFromBeforeStillReads() throws {
    let old = #"{"version":1,"ride":{"id":"\#(id)","account":"acc_ada","sport":"ride","steps":[{"name":"Hard","seconds":60,"watts":[250,270]}],"words":{"name":"Ride"}},"marks":[{"at":\#(Int(t0)),"is":"start"}]}"#
    let record = try JSONDecoder().decode(RideRecord.self, from: Data(old.utf8))
    XCTAssertNil(record.ride.inside)
    XCTAssertNil(record.percent)
    XCTAssertEqual(record.ride.steps, [RideStep(name: "Hard", seconds: 60, watts: [250, 270], cue: nil)])
    let shown = #"{"state":"on","since":7,"time":"1:00","distance":"0.5 km","step":"Hard"}"#
    XCTAssertNil(try JSONDecoder().decode(RideShown.self, from: Data(shown.utf8)).watts)
    let signs = #"{"name":"Ride","time":"Time","distance":"Distance","third":"Speed","pause":"Pause","resume":"Carry on","finish":"Finish","paused":"Paused","quiet":"No signal","cut":"Stopped","ended":"Finished"}"#
    XCTAssertNil(try JSONDecoder().decode(RideSigns.self, from: Data(signs.utf8)).togo)
  }

  func testLeavingTheRoute() throws {
    let words = ["off": "You’re off the route. It’s {far} away.", "on": "You’re back on the route."]
    let one = try RideGoing(new: ride(line: "__owH~bmA?krD", words: words), at: t0, shelf: shelf)
    XCTAssertEqual(go(one, 1...60), [])
    let away = (61...90).flatMap { s -> [String] in
      var r = at(Double(s), 420)
      r.lat = 51.2 + Double(s - 60) * 7 / 111_194.9
      return one.take(r)
    }
    XCTAssertEqual(away.count, 1)
    XCTAssertTrue(try XCTUnwrap(away.first).hasPrefix("You’re off the route. It’s "))
    XCTAssertTrue(try XCTUnwrap(away.first).hasSuffix("0 metres away."))
    let back = (91...130).flatMap { s -> [String] in
      var r = at(Double(s), 420)
      r.lat = 51.2 + max(0, 210 - Double(s - 90) * 7) / 111_194.9
      return one.take(r)
    }
    XCTAssertEqual(back, ["You’re back on the route."])
  }

  func testLapsAndTheBattery() throws {
    let one = try RideGoing(new: ride(lap: 100, words: ["low": "Your battery’s low."]), at: t0, shelf: shelf)
    go(one, 1...32)
    XCTAssertEqual(one.book.record.marks.filter { $0.what == .lap }.count, 2)
    XCTAssertTrue(one.press(.lap, at: t0 + 32_600))
    go(one, 33...44)
    XCTAssertEqual(one.book.record.marks.filter { $0.what == .lap }.count, 3, "the next is a hundred from the one they pressed")
    XCTAssertEqual((45...50).flatMap { one.tick(at: t0 + Double($0) * 1000, alone(0), battery: 0.2) }, ["Your battery’s low."])
    XCTAssertEqual(one.book.record.marks.filter { $0.what == .low }.count, 1)
  }

  func testNothingGoesBackwards() throws {
    let one = try RideGoing(new: ride(), at: t0, shelf: shelf)
    go(one, 1...10)
    XCTAssertEqual(one.take(at(4, 9000)), [], "one that was late")
    XCTAssertEqual(one.take(at(10, 9000)), [])
    XCTAssertEqual(one.book.count, 10)
    one.press(.pause, at: t0 - 50_000)
    XCTAssertGreaterThan(try XCTUnwrap(one.book.record.marks.last).at, t0 + 10_000)
    XCTAssertNil(one.book.record.cut)
  }

  func testOneMileIsAMile() throws {
    let one = try RideGoing(new: ride(words: ["far": "{n} miles", "unit": "mi"]), at: t0, shelf: shelf)
    XCTAssertEqual(go(one, 1...470), ["1 mile", "2 miles"])
  }

  func testPausedForMoreThanADayItCanOnlyBeFinished() throws {
    let one = try RideGoing(new: ride(), at: t0, shelf: shelf)
    go(one, 1...100)
    XCTAssertTrue(one.press(.pause, at: t0 + 101_000))
    XCTAssertFalse(one.press(.resume, at: t0 + 101_001 + 86_400_000))
    XCTAssertEqual(one.state, .paused)
    XCTAssertTrue(one.press(.resume, at: t0 + 101_000 + 80_000_000), "a night’s sleep is all right")
    XCTAssertTrue(one.press(.end, at: t0 + 102_000 + 80_000_000))
    XCTAssertEqual(one.now(at: t0 + 90_000_000, nil, battery: nil).ms, 102_000)
  }

  func testOnePausedForHoursIsLetBe() throws {
    let one = try RideGoing(new: ride(), at: t0, shelf: shelf)
    go(one, 1...100)
    XCTAssertFalse(one.isLeft(at: t0 + 100_000 + RideGoing.waited), "only one that’s paused")
    XCTAssertTrue(one.press(.pause, at: t0 + 101_000))
    XCTAssertFalse(one.isLeft(at: t0 + 100_000 + RideGoing.waited))
    let late = t0 + 101_000 + RideGoing.waited, marks = one.book.record.marks, rows = one.book.count
    XCTAssertEqual(one.tick(at: late, alone(0, hr: 60), battery: 0.1), [])
    XCTAssertTrue(one.isLeft(at: late))
    // (it’s as it was, and says that nothing’s listened for)
    XCTAssertNil(one.now(at: late, nil, battery: nil).rests)
    let now = one.now(at: late, nil, battery: nil, heard: false)
    XCTAssertEqual([now.state, "\(now.rests ?? false)", "\(now.ms)"], ["paused", "true", "101000.0"])
    XCTAssertEqual(now.words["rests"] as? Bool, true)
    XCTAssertNil(now.cut)
    XCTAssertEqual(one.book.record.marks, marks)
    XCTAssertEqual(one.book.count, rows)
    XCTAssertEqual(one.shown(at: late, reachable: false).state, .cut)
    // (found again after the app was closed it’s the same, and it’s carried on with nothing added for the time between)
    let back = RideGoing(try XCTUnwrap(shelf.read(id)), shelf: shelf)
    XCTAssertEqual(back.now(at: late, nil, battery: nil, heard: false).rests, true)
    XCTAssertTrue(one.press(.resume, at: late + 1000))
    XCTAssertFalse(one.isLeft(at: late + 1000 + RideGoing.waited))
    XCTAssertEqual(one.now(at: late + 11_000, nil, battery: nil).ms, 111_000)
    XCTAssertNil(one.now(at: late + 11_000, nil, battery: nil, heard: false).rests)
  }

  // MARK: The lock screen, and saying it

  func testWhatTheLockScreenShows() throws {
    let one = try RideGoing(new: ride(words: ["name": "Morning ride", "pause": ""]), at: t0, shelf: shelf)
    go(one, 1...75)
    let shown = one.shown(at: t0 + 75_500)
    XCTAssertEqual(shown.state, .on)
    XCTAssertEqual(shown.since.timeIntervalSince1970, t0 / 1000, accuracy: 0.001)
    XCTAssertEqual(shown.time, "1:15")
    XCTAssertEqual(shown.distance, "0.5 km")
    XCTAssertEqual(shown.third, "25.2 km/h")
    XCTAssertEqual(try JSONDecoder().decode(RideShown.self, from: JSONEncoder().encode(shown)), shown)
    XCTAssertEqual([one.signs.name, one.signs.pause, one.signs.third], ["Morning ride", "Pause", "Speed"])
    one.press(.pause, at: t0 + 80_000)
    XCTAssertEqual(one.shown(at: t0 + 200_000).state, .paused)
    XCTAssertEqual(one.shown(at: t0 + 200_000).time, "1:20")
    XCTAssertEqual(one.shown(at: t0 + 200_000, reachable: false).state, .cut, "it can’t be carried on from there")
    one.press(.end, at: t0 + 201_000)
    XCTAssertEqual(one.shown(at: t0 + 300_000, reachable: false).state, .finished)
  }

  func testFigures() {
    let km = RideFigures([:], sport: "ride"), miles = RideFigures(["unit": "mi", "height": "ft"], sport: "ride"), run = RideFigures([:], sport: "run"), walk = RideFigures(["height": "ft"], sport: "walk")
    XCTAssertEqual([0, 59_999, 60_000, 3_599_000, 3_600_000, 36_061_000].map(RideFigures.clock), ["0:00", "0:59", "1:00", "59:59", "1:00:00", "10:01:01"])
    XCTAssertEqual([0, 999, 1000, 31_449].map(km.distance), ["0.0 km", "0.9 km", "1.0 km", "31.4 km"])
    XCTAssertEqual(miles.distance(1609.344), "1.0 mi")
    XCTAssertEqual(km.third(spd: 10, climb: 0), "36.0 km/h")
    XCTAssertEqual(miles.third(spd: 10, climb: 0), "22.4 mph")
    XCTAssertEqual(run.third(spd: 1000 / 300, climb: 0), "5:00 /km")
    XCTAssertEqual(run.third(spd: 0.2, climb: 0), "–")
    XCTAssertNil(run.third(spd: nil, climb: 0))
    XCTAssertEqual(walk.third(spd: nil, climb: 100), "328 ft")
    XCTAssertEqual([3, 123, 996, 1000, 1449].map(km.away), ["10 metres", "120 metres", "1000 metres", "1.0 kilometres", "1.4 kilometres"])
    XCTAssertEqual([100, 1609.344].map(miles.away), ["110 yards", "1.0 miles"])
  }

  // MARK: What the page asks

  func testWhatARideMayBe() throws {
    var m: [String: Any] = ["v": 1, "do": "ride.start", "id": id, "account": "acc_ada", "sport": "ride", "line": "__owH~bmA?krD", "lap": 5000, "words": ["name": "Ride"], "steps": [["name": "Hard", "seconds": 60, "watts": [250, 270], "cue": "Go"]]]
    let want = ride(steps: [RideStep(name: "Hard", seconds: 60, watts: [250, 270], cue: "Go")], line: "__owH~bmA?krD", lap: 5000, words: ["name": "Ride"])
    XCTAssertEqual(try PageAsk.read(m), .rideStart(want))
    XCTAssertEqual(try PageAsk.read(["v": 1, "do": "ride.mark", "id": id, "is": "end"] as [String: Any]), .rideMark(id: id, .end))
    XCTAssertEqual(try PageAsk.read(["v": 1, "do": "ride.rows", "id": id, "from": 8000] as [String: Any]), .rideRows(id: id, from: 8000))
    var quiet = m
    quiet["steps"] = [["name": "Hard", "seconds": 60, "cue": ""]]
    guard case .rideStart(let said) = try PageAsk.read(quiet) else { return XCTFail("not a ride") }
    XCTAssertEqual(said.steps, [RideStep(name: "Hard", seconds: 60, watts: nil, cue: nil)], "nothing to say of it is as good as none")
    // (a long route is bigger than anything else may be)
    m["line"] = "__owH~bmA" + String(repeating: "_ibE_ibE~hbE~hbE", count: 7000)
    XCTAssertNoThrow(try PageAsk.read(m))
    m["line"] = "__owH~bmA" + String(repeating: "_ibE_ibE~hbE~hbE", count: 13_000)
    XCTAssertThrowsError(try PageAsk.read(m))
    m["do"] = "ride.look"
    m["line"] = String(repeating: "a", count: PageAsk.most)
    XCTAssertThrowsError(try PageAsk.read(m), "and only for a ride that’s beginning")
  }

  func testWhatARideIndoorsMayBe() throws {
    let m: [String: Any] = [
      "v": 1, "do": "ride.start", "id": id, "account": "acc_ada", "sport": "ride", "inside": ["easier": true], "words": ["name": "Ride"],
      "steps": [["name": "Hard", "seconds": 60, "watts": [250, 270], "tone": "hard", "high": 1]],
    ]
    let step = RideStep(name: "Hard", seconds: 60, watts: [250, 270], cue: nil, tone: "hard", high: 1)
    XCTAssertEqual(try PageAsk.read(m), .rideStart(RideStart(id: id, account: "acc_ada", sport: "ride", steps: [step], line: nil, lap: nil, words: ["name": "Ride"], inside: InsideStart(easier: true))))
    XCTAssertEqual(try PageAsk.read(["v": 1, "do": "ride.turn", "id": id, "to": "take"] as [String: Any]), .rideTurn(id: id, .take))
    XCTAssertEqual(try PageAsk.read(["v": 1, "do": "trainer", "how": "near"] as [String: Any]), .trainerNear)
  }

  // MARK: Saying it

  func testWhatsSaidAloudWaitsWhileTheyTalkToAsk() {
    var held = RideHeld()
    XCTAssertEqual(held.now(["1 kilometre"], isTalking: false), ["1 kilometre"])
    XCTAssertEqual(held.now(["2 kilometres"], isTalking: true), [])
    XCTAssertEqual(held.now(["Low battery"], isTalking: true), [])
    XCTAssertTrue(held.any)
    XCTAssertEqual(held.now([], isTalking: false), ["2 kilometres", "Low battery"], "in the order it happened, and none of it lost")
    XCTAssertFalse(held.any)
    XCTAssertEqual(held.now([], isTalking: false), [])
  }
}
