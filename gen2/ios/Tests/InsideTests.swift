import XCTest

/// A ride indoors: what the trainer’s to hold, when it’s let go of, what − and + come to, and the blocks on the lock screen.
final class InsideTests: XCTestCase {
  /// Turning already, as it’s been heard.
  private func riding(percent: Double = 100, isEasier: Bool = false) -> InsideBrain {
    var one = InsideBrain(percent: percent, isEasier: isEasier)
    for s in 0...2 { one.hear(at: Double(s) * 1000, watts: 150, cadence: 90) }
    return one
  }
  /// The same thing heard each second, from one to another.
  private func hears(_ one: inout InsideBrain, _ secs: ClosedRange<Int>, watts: Double?, cadence: Double?) {
    for s in secs { one.hear(at: Double(s) * 1000, watts: watts, cadence: cadence) }
  }

  // MARK: What to hold

  func testItHoldsTheMiddleOrFollowsTheSlope() throws {
    let one = riding()
    XCTAssertEqual(one.aim([255, 280], done: 0), 267.5)
    XCTAssertEqual(one.aim([255, 280], done: 0.9), 267.5, "the same all through")
    XCTAssertEqual(one.aim([125, 188], done: 0), 125)
    XCTAssertEqual(one.aim([125, 188], done: 0.25), 140.75)
    XCTAssertEqual(one.aim([125, 188], done: 1), 188)
    XCTAssertEqual(one.aim([150, 100], done: 0.5), 125, "and down again at the end")
    XCTAssertEqual(one.aim([200, 200], done: 0.5), 200)
    XCTAssertNil(one.aim(nil, done: 0), "a part with nothing to aim for")
    XCTAssertNil(one.aim([200], done: 0))
  }

  func testEasierAndHarder() throws {
    var one = riding()
    one.turn(.easier)
    XCTAssertEqual(one.percent, 97)
    XCTAssertEqual(try XCTUnwrap(one.aim([255, 280], done: 0)), 267.5 * 0.97, accuracy: 1e-9)
    for _ in 0..<20 { one.turn(.easier) }
    XCTAssertEqual(one.percent, 70)
    for _ in 0..<30 { one.turn(.harder) }
    XCTAssertEqual(one.percent, 110)
    one.turn(.take)
    XCTAssertEqual(one.percent, 110)
  }

  func testSomebodyIllIsNeverAskedForMoreThanTheSession() {
    var one = riding(isEasier: true)
    one.turn(.harder)
    XCTAssertEqual(one.percent, 100)
    one.turn(.easier)
    one.turn(.harder)
    one.turn(.harder)
    XCTAssertEqual(one.percent, 100, "what they took off can be put back, and no more")
    XCTAssertEqual(InsideBrain(percent: 109, isEasier: true).percent, 100)
    XCTAssertEqual(InsideBrain(percent: .nan, isEasier: false).percent, 100)
    XCTAssertEqual(InsideBrain(percent: 20, isEasier: false).percent, 70)
  }

  // MARK: Their legs

  func testNothingsHeldUntilTheyTurn() {
    var one = InsideBrain(isEasier: false)
    XCTAssertEqual(one.legs, .unknown)
    XCTAssertNil(one.aim([200, 200], done: 0))
    one.hear(at: 0, watts: 80, cadence: 60)
    one.hear(at: 1000, watts: 90, cadence: 70)
    XCTAssertNil(one.aim([200, 200], done: 0), "one turn of the pedals isn’t somebody riding")
    XCTAssertTrue(one.hear(at: 2000, watts: 90, cadence: 70))
    XCTAssertEqual(one.aim([200, 200], done: 0), 200)
    XCTAssertFalse(one.hear(at: 3000, watts: 90, cadence: 70))
  }

  func testTheyStopAndComeBack() {
    var one = riding()
    hears(&one, 3...7, watts: 0, cadence: 0)
    XCTAssertEqual(one.legs, .turning, "four seconds is a rest")
    hears(&one, 8...8, watts: 0, cadence: 0)
    XCTAssertEqual(one.legs, .stopped)
    XCTAssertNil(one.aim([200, 200], done: 0))
    hears(&one, 20...21, watts: 90, cadence: 70)
    XCTAssertEqual(one.legs, .stopped)
    hears(&one, 22...22, watts: 90, cadence: 70)
    XCTAssertEqual(one.legs, .turning)
    XCTAssertEqual(one.aim([200, 200], done: 0), 200)
  }

  func testEitherOfTheTwoIsPedalling() {
    var one = InsideBrain(isEasier: false)
    hears(&one, 0...30, watts: 200, cadence: 0)
    XCTAssertEqual(one.legs, .turning, "some trainers say nought turns for ever")
    XCTAssertEqual(one.aim([200, 200], done: 0), 200, "and it isn’t taken for slow legs")
    var other = InsideBrain(isEasier: false)
    hears(&other, 0...30, watts: nil, cadence: 80)
    XCTAssertEqual(other.legs, .turning)
  }

  func testItsNeverStoppedByItselfWithNothingToGoBy() {
    var strap = InsideBrain(isEasier: false)
    hears(&strap, 0...60, watts: nil, cadence: nil)
    XCTAssertEqual(strap.legs, .unknown, "a heart says nothing of legs")
    XCTAssertNil(strap.aim([200, 200], done: 0))
    var never = InsideBrain(isEasier: false)
    hears(&never, 0...60, watts: 0, cadence: 0)
    XCTAssertEqual(never.legs, .unknown, "they haven’t set off")
    XCTAssertNil(never.aim([200, 200], done: 0))
    var pressed = riding()
    hears(&pressed, 3...10, watts: 0, cadence: 0)
    pressed.carriedOn()
    hears(&pressed, 11...40, watts: 0, cadence: 0)
    XCTAssertEqual(pressed.legs, .unknown, "they pressed Carry on, and are still getting on")
    XCTAssertNil(pressed.aim([200, 200], done: 0))
    hears(&pressed, 41...43, watts: 90, cadence: 80)
    hears(&pressed, 44...49, watts: 0, cadence: 0)
    XCTAssertEqual(pressed.legs, .stopped)
    // (and what they were told by goes away)
    var gone = riding()
    hears(&gone, 3...30, watts: nil, cadence: nil)
    XCTAssertEqual(gone.legs, .unknown)
  }

  func testItLetsGoBeforeItsTooHeavyToTurn() {
    var one = riding()
    hears(&one, 3...5, watts: 180, cadence: 34)
    XCTAssertNotNil(one.aim([200, 200], done: 0))
    hears(&one, 6...6, watts: 180, cadence: 34)
    XCTAssertTrue(one.isSlow)
    XCTAssertNil(one.aim([200, 200], done: 0))
    hears(&one, 7...20, watts: 90, cadence: 45)
    XCTAssertNil(one.aim([200, 200], done: 0), "not yet")
    hears(&one, 21...22, watts: 90, cadence: 52)
    XCTAssertNil(one.aim([200, 200], done: 0))
    hears(&one, 23...23, watts: 90, cadence: 52)
    XCTAssertEqual(one.aim([200, 200], done: 0), 200)
    hears(&one, 24...60, watts: 90, cadence: 45)
    XCTAssertEqual(one.aim([200, 200], done: 0), 200, "a part ridden slowly on purpose is held all the same")
  }

  // MARK: The blocks

  private func part(_ seconds: Double, _ tone: String, _ high: Double) -> RideStep { RideStep(name: tone, seconds: seconds, watts: nil, cue: nil, tone: tone, high: high) }

  func testAFewBlocksAreAsTheyAre() {
    let all = InsideBit.few([part(600, "easy", 0.3), part(180, "hard", 1), part(120, "rest", 0.25), part(300, "easy", 0.3)])
    XCTAssertEqual(all.map(\.tone), ["easy", "hard", "rest", "easy"])
    XCTAssertEqual(all.map(\.wide), [0.5, 0.15, 0.1, 0.25])
    XCTAssertEqual(InsideBit.few([]), [])
    XCTAssertEqual(InsideBit.few([RideStep(name: "On", seconds: 60, watts: nil, cue: nil)]), [InsideBit(wide: 1, high: 0.5, tone: "mid")])
  }

  func testALongSessionIsFortyAtTheMost() {
    let all = InsideBit.few([part(601, "easy", 0.3)] + (0..<59).flatMap { [part(40, "hard", 0.9 + Double($0 % 2) / 10), part(20, "rest", 0.25)] } + [part(303, "easy", 0.31)])
    XCTAssertLessThanOrEqual(all.count, InsideBit.most)
    XCTAssertGreaterThan(all.count, 20)
    XCTAssertEqual(all.reduce(0) { $0 + $1.wide }, 1, accuracy: 1e-9)
    XCTAssertEqual(all.first?.tone, "easy")
    XCTAssertEqual(all.last?.tone, "easy")
    XCTAssertTrue(all.contains { $0.tone == "hard" })
    // (many of one kind together are one)
    XCTAssertEqual(InsideBit.few((0..<500).map { part(10, $0 < 250 ? "easy" : "hard", 0.5) }), [InsideBit(wide: 0.5, high: 0.5, tone: "easy"), InsideBit(wide: 0.5, high: 0.5, tone: "hard")])
  }
}
