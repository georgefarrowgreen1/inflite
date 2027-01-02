import XCTest

/// What a trainer says, and what it’s told, in the bytes the standard has for them.
final class TrainerTests: XCTestCase {
  private func bike(_ bytes: [UInt8]) -> TrainerSums.Bike? { TrainerSums.Bike.read(Data(bytes)) }

  func testWhatItSays() {
    // speed 30.24 km/h, 88.5 turns a minute, 211 watts
    XCTAssertEqual(bike([0x44, 0x00, 0xD0, 0x0B, 0xB1, 0x00, 0xD3, 0x00]), TrainerSums.Bike(speed: 30.24, cadence: 88.5, watts: 211))
    // the first bit set: no speed in this one
    XCTAssertEqual(bike([0x41, 0x00, 0xFA, 0x00]), TrainerSums.Bike(watts: 250))
    XCTAssertEqual(bike([0x01, 0x00]), TrainerSums.Bike())
    // backwards is nothing, and too much is wrong
    XCTAssertEqual(bike([0x41, 0x00, 0xFB, 0xFF])?.watts, 0)
    XCTAssertEqual(bike([0x41, 0x00, 0x88, 0x13]), TrainerSums.Bike())
  }

  func testEverythingAtOnce() {
    let all: [UInt8] = [
      0xFE, 0x1F, 0xB8, 0x0B, 0xAC, 0x0D, 0xB4, 0x00, 0xAA, 0x00, 0x39, 0x30, 0x01, 0x0A, 0x00, 0xC8, 0x00, 0xBE, 0x00, 0x2C, 0x01, 0x84, 0x03, 0x0F, 0x94, 0x55, 0x10, 0x0E, 0x58, 0x02,
    ]
    let want = TrainerSums.Bike(
      speed: 30, averageSpeed: 35, cadence: 90, averageCadence: 85, distance: 77_881, level: 10, watts: 200, averageWatts: 190, energy: 300, energyAnHour: 900, energyAMinute: 15, heart: 148,
      effort: 8.5, elapsed: 3600, remaining: 600)
    XCTAssertEqual(bike(all), want)
    // cut short anywhere, it’s left out whole
    for n in 0..<all.count { XCTAssertNil(bike(Array(all.prefix(n))), "\(n)") }
    // “not known” isn’t a figure
    XCTAssertEqual(bike([0x01, 0x03, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0x00]), TrainerSums.Bike())
  }

  func testWhatItCanDo() {
    XCTAssertEqual(TrainerSums.Can.read(Data([0x02, 0x40, 0, 0, 0x08, 0x20, 0, 0])), TrainerSums.Can(power: true, slope: true))
    XCTAssertEqual(TrainerSums.Can.read(Data([0x02, 0x40, 0, 0, 0x04, 0x00, 0, 0])), TrainerSums.Can(power: false, slope: false))
    XCTAssertNil(TrainerSums.Can.read(Data([0x02, 0x40, 0, 0, 0x08, 0x20, 0])))
    XCTAssertEqual(TrainerSums.powers(Data([0x19, 0x00, 0xDC, 0x05, 0x01, 0x00])), 25...1500)
    XCTAssertNil(TrainerSums.powers(Data([0xDC, 0x05, 0x19, 0x00, 0x01, 0x00])))
    XCTAssertNil(TrainerSums.powers(Data([0, 0, 0, 0, 1, 0])))
    XCTAssertNil(TrainerSums.powers(Data([0x19, 0x00, 0xDC, 0x05])))
  }

  func testWhatItIsTold() {
    typealias Order = TrainerSums.Order
    XCTAssertEqual(Order.take.bytes, Data([0x00]))
    XCTAssertEqual(Order.start.bytes, Data([0x07]))
    XCTAssertEqual(Order.stop.bytes, Data([0x08, 0x01]))
    XCTAssertEqual(Order.pause.bytes, Data([0x08, 0x02]))
    XCTAssertEqual(Order.power(250).bytes, Data([0x05, 0xFA, 0x00]))
    XCTAssertEqual(Order.slope(4.5).bytes, Data([0x11, 0x00, 0x00, 0xC2, 0x01, 45, 34]))
    XCTAssertEqual(Order.slope(-3).bytes, Data([0x11, 0x00, 0x00, 0xD4, 0xFE, 45, 34]))
    XCTAssertEqual(TrainerSums.two(.nan), [0, 0])
    XCTAssertEqual(TrainerSums.two(1e9), [0xFF, 0x7F])
  }

  func testWhatItAnswers() {
    let done = TrainerSums.answer(Data([0x80, 0x05, 0x01]))
    XCTAssertEqual(done?.to, 0x05)
    XCTAssertEqual(done?.is, .done)
    XCTAssertEqual(TrainerSums.answer(Data([0x80, 0x11, 0x02]))?.is, .cannot)
    XCTAssertEqual(TrainerSums.answer(Data([0x80, 0x05, 0x03]))?.is, .wrong)
    XCTAssertEqual(TrainerSums.answer(Data([0x80, 0x05, 0x04]))?.is, .failed)
    XCTAssertEqual(TrainerSums.answer(Data([0x80, 0x05, 0x05]))?.is, .notOurs)
    XCTAssertNil(TrainerSums.answer(Data([0x80, 0x05])))
    XCTAssertNil(TrainerSums.answer(Data([0x05, 0xFA, 0x00])))
    XCTAssertEqual(TrainerSums.turned(Data([0xFF])), .lost)
    XCTAssertEqual(TrainerSums.turned(Data([0x01])), .reset)
    XCTAssertEqual(TrainerSums.turned(Data([0x02, 0x01])), .stopped)
    XCTAssertEqual(TrainerSums.turned(Data([0x03])), .stopped)
    // (it says what it was told, too)
    XCTAssertNil(TrainerSums.turned(Data([0x08, 0xFA, 0x00])))
    XCTAssertNil(TrainerSums.turned(Data()))
  }

  func testItStaysWithinWhatItCanDo() {
    XCTAssertEqual(TrainerSums.within(.watts(2000), 25...1200), .watts(1200))
    XCTAssertEqual(TrainerSums.within(.watts(5), 25...1200), .watts(25))
    XCTAssertEqual(TrainerSums.within(.watts(2000), nil), .watts(1500))
    XCTAssertEqual(TrainerSums.within(.watts(.nan), 25...1200), .watts(25))
    XCTAssertEqual(TrainerSums.within(.grade(30), nil), .grade(25))
    XCTAssertEqual(TrainerSums.within(.grade(-30), nil), .grade(-25))
    XCTAssertEqual(TrainerSums.within(.grade(.infinity), nil), .grade(0))
    XCTAssertEqual(TrainerSums.within(.free, 25...1200), .free)
  }

  func testAPowerComesOnGentlyAndGoesAtOnce() {
    // from what they’re doing now
    XCTAssertEqual(TrainerSums.ease(from: nil, to: .watts(300), watts: 120, seconds: 0.5), .watts(150))
    XCTAssertEqual(TrainerSums.ease(from: .grade(4), to: .watts(300), watts: nil, seconds: 0.5), .watts(30))
    XCTAssertEqual(TrainerSums.ease(from: .watts(150), to: .watts(300), watts: 120, seconds: 0.5), .watts(180))
    XCTAssertEqual(TrainerSums.ease(from: .watts(290), to: .watts(300), watts: 120, seconds: 0.5), .watts(300))
    XCTAssertEqual(TrainerSums.ease(from: .watts(300), to: .watts(120), watts: 300, seconds: 0.5), .watts(120))
    // however long it was since the last, it’s never all at once
    XCTAssertEqual(TrainerSums.ease(from: .watts(100), to: .watts(900), watts: 100, seconds: 60), .watts(160))
    XCTAssertEqual(TrainerSums.ease(from: .grade(0), to: .grade(12), watts: nil, seconds: 1), .grade(6))
    XCTAssertEqual(TrainerSums.ease(from: .grade(12), to: .grade(-5), watts: nil, seconds: 1), .grade(-5))
    XCTAssertEqual(TrainerSums.ease(from: .watts(300), to: .free, watts: 300, seconds: 1), .free)
    var at: TrainerAim? = nil, steps = 0
    while !TrainerSums.same(at, .watts(400)), steps < 100 {
      at = TrainerSums.ease(from: at, to: .watts(400), watts: 100, seconds: 0.25)
      steps += 1
    }
    XCTAssertEqual(steps, 20)
  }

  func testASessionComesOnMoreSlowlyThanAHill() {
    // from what they’re giving, at ten watts a second
    var at: TrainerAim? = nil, steps = 0, was = 90.0
    while !TrainerSums.same(at, .watts(268)), steps < 1000 {
      at = TrainerSums.ease(from: at, to: .watts(268), watts: 90, seconds: 0.25, rise: TrainerSums.gently)
      guard case .watts(let now)? = at else { return XCTFail("not a power") }
      XCTAssertGreaterThanOrEqual(now, was)
      XCTAssertLessThanOrEqual(now - was, 2.5 + 1e-9, "never all at once")
      (was, steps) = (now, steps + 1)
    }
    XCTAssertEqual(Double(steps) * 0.25, 17.8, accuracy: 0.25)
    XCTAssertEqual(TrainerSums.ease(from: .watts(268), to: .watts(120), watts: 268, seconds: 0.25, rise: TrainerSums.gently), .watts(120), "and goes at once")
    XCTAssertEqual(TrainerSums.ease(from: .watts(100), to: .watts(268), watts: 100, seconds: 1, rise: TrainerSums.steadily), .watts(130))
    // (one that begins at fifty refuses less, so that’s where it sets off from: and never past what’s wanted)
    XCTAssertEqual(TrainerSums.ease(from: .free, to: .watts(150), watts: 25, seconds: 0.25, rise: TrainerSums.gently, within: 50...1500), .watts(50))
    XCTAssertEqual(TrainerSums.ease(from: .watts(50), to: .watts(150), watts: 25, seconds: 0.25, rise: TrainerSums.gently, within: 50...1500), .watts(52.5))
    XCTAssertEqual(TrainerSums.ease(from: nil, to: .watts(50), watts: 25, seconds: 0.25, within: 50...1500), .watts(50))
  }

  func testWhatAnAnswerMeansForARide() {
    func after(_ answer: TrainerSums.Answer?, _ misses: Int) -> TrainerSums.Stands? { TrainerSums.stands(after: answer, misses: misses) }
    XCTAssertNil(after(.done, 0))
    XCTAssertEqual(after(.notOurs, 1), .taken, "something else has it, and it isn’t fought over")
    XCTAssertEqual(after(.cannot, 1), .cannot)
    XCTAssertEqual(after(.wrong, 1), .cannot)
    XCTAssertEqual([after(.failed, 1), after(.failed, 2), after(.failed, 3)], [nil, nil, .away])
    XCTAssertEqual([after(nil, 1), after(nil, 2), after(nil, 3)], [nil, nil, .away])
  }

  func testStoppedMeansNothingWithNothingHeld() {
    XCTAssertNil(TrainerSums.stands(turned: .stopped, isHolding: false), "the wheel’s only run down")
    XCTAssertEqual(TrainerSums.stands(turned: .stopped, isHolding: true), .taken)
    for held in [false, true] {
      XCTAssertEqual(TrainerSums.stands(turned: .lost, isHolding: held), .taken)
      XCTAssertEqual(TrainerSums.stands(turned: .reset, isHolding: held), .taken)
    }
    XCTAssertNil(TrainerSums.turns(0, watts: 200), "it doesn’t count turns")
    XCTAssertEqual(TrainerSums.turns(0, watts: 0), 0)
    XCTAssertEqual(TrainerSums.turns(88, watts: 200), 88)
    XCTAssertNil(TrainerSums.turns(nil, watts: 200))
  }

  func testTheSameIsNotToldTwice() {
    XCTAssertTrue(TrainerSums.same(.watts(200), .watts(200.3)))
    XCTAssertFalse(TrainerSums.same(.watts(200), .watts(201)))
    XCTAssertFalse(TrainerSums.same(.watts(2), .grade(2)))
    XCTAssertFalse(TrainerSums.same(nil, .free))
    XCTAssertTrue(TrainerSums.same(nil, nil))
  }

  func testThePageIsToldFourTimesASecondAtMost() {
    var pace = TrainerPace(every: 0.25), told = 0
    XCTAssertTrue(pace.new(at: 0))
    XCTAssertFalse(pace.new(at: 0.1))
    XCTAssertFalse(pace.due(at: 0.2))
    XCTAssertTrue(pace.due(at: 0.25))
    XCTAssertFalse(pace.due(at: 1), "there’s nothing new")
    for n in 0..<100 where pace.new(at: 2 + Double(n) / 100) { told += 1 }
    XCTAssertEqual(told, 4)
  }

  func testAstrasPapers() throws {
    for name in ["astra", "astra-ride"] {
      let at = try XCTUnwrap(Bundle(for: TrainerTests.self).url(forResource: "paper-\(name)", withExtension: "json"), name)
      let one = try Paper.read(try JSONSerialization.jsonObject(with: Data(contentsOf: at)))
      XCTAssertFalse(one.hasMore, name)
      XCTAssertEqual(one.look, .full)
      XCTAssertNil(one.scene, "Astra has its own worlds")
    }
  }
}
