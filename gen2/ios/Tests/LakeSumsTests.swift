import XCTest

final class LakeSumsTests: XCTestCase {
  private func state(_ view: Scene.View, cloud: Double = 0.4, wind: Double = 12) -> ValleyState {
    SceneSums.state(Scene(view: view, now: Sky(at: 13, cloud: cloud, rain: 0, snow: 0, see: 20, wind: wind, temp: 14), month: 6, up: 5, down: 20.5, moon: 0.5))
  }
  private func mirrored(_ s: ValleyState, part: Double = 1, down: Int = 2000) -> SceneSums.Uniforms {
    SceneSums.uniforms(s, SceneSums.light(s), frame: SceneSums.Frame(aspect: 0.46, part: part), across: 920, down: down, mirrored: true)
  }

  func testOnlyWhatTheWaterLooksAtIsMirrored() {
    for view in [Scene.View.shore, .wood, .reeds, .low, .ridge, .bank, .high] {
      for part in [1.0, 0.5] {
        let s = state(view), down = Int(2000 * part)
        let top = LakeSums.top(mirrored(s, part: part, down: down), down)
        XCTAssertTrue((0...down).contains(top))
        // The lake’s far end, in the world as it is, is lower down the picture, and one much further’s still no higher.
        let light = SceneSums.light(s)
        let up = SceneSums.uniforms(s, light, frame: SceneSums.Frame(aspect: 0.46, part: part), across: 920, down: down)
        let yaw = s.camera.yaw * Double.pi / 180
        for far in [5.0, 13, 200] {
          let at = SIMD3<Double>(s.camera.at.x + sin(yaw) * far, s.level, s.camera.at.z - cos(yaw) * far)
          guard let on = SceneSums.place(at, up) else { XCTFail("it’s ahead"); continue }
          XCTAssertGreaterThan(on.y * Double(down), Double(top) + 2, "\(view) \(far)")
        }
      }
    }
    // (from the shore, two thirds of it)
    let s = state(.shore)
    XCTAssertEqual(Double(LakeSums.top(mirrored(s), 2000)) / 2000, 0.663, accuracy: 0.01)
  }

  func testTheMirroredWorldIsKept() {
    var s = state(.shore)
    var kept = MirrorKept()
    XCTAssertEqual(kept.turn(mirrored(s), clock: s.clock, wind: s.wind), MirrorKept.Turn(), "the first is drawn as it is")
    var older = s.clock, newer = s.clock, drawn = 0
    for _ in 0..<300 {
      _ = SceneSums.step(&s, towards: s, by: 1.0 / 30)
      let turn = kept.turn(mirrored(s), clock: s.clock, wind: s.wind)
      if turn.draws {
        XCTAssertTrue(turn.swaps)
        drawn += 1
        (older, newer) = (newer, s.clock + turn.ahead)
      }
      XCTAssertTrue((0...1).contains(turn.older))
      // Between them they show just this moment, so nothing jumps as one takes over from the other.
      XCTAssertEqual(older * turn.older + newer * (1 - turn.older), s.clock, accuracy: 1e-9)
    }
    XCTAssertLessThan(drawn, 60, "ten seconds of it")
    XCTAssertGreaterThan(drawn, 38)
  }

  func testTheMirroredWorldIsDrawnAgain() {
    var s = state(.shore)
    var kept = MirrorKept()
    func next(_ by: Double = 1.0 / 30) -> MirrorKept.Turn {
      s.clock += by
      return kept.turn(mirrored(s), clock: s.clock, wind: s.wind)
    }
    _ = next()
    XCTAssertTrue(next().swaps)
    XCTAssertFalse(next().draws)
    s.camera.yaw += 0.01
    XCTAssertEqual(next(), MirrorKept.Turn(), "it’s seen from somewhere else")
    XCTAssertTrue(next().swaps)
    s.cloud += 0.001
    XCTAssertEqual(next(), MirrorKept.Turn(), "there’s more cloud")
    XCTAssertTrue(next().swaps)
    XCTAssertEqual(next(9), MirrorKept.Turn(), "it’s long ago")
    s.clock = 4
    XCTAssertEqual(next(), MirrorKept.Turn(), "the clock’s been put back")
    XCTAssertTrue(next().swaps)
    kept.forget()
    XCTAssertEqual(next(), MirrorKept.Turn())
  }

  /// The clouds’ shadows go with the clouds, and how far those have blown is left out when two mirrored worlds are held side by side. So is what they do by
  /// themselves, going after the sun for a minute or two: were it not, the whole of it would be drawn for every picture of those.
  func testTheCloudsShadowsLeaveTheMirrorKept() {
    var s = state(.shore)
    let was = mirrored(s).cast, blown = s.drift
    XCTAssertGreaterThan(was.x, 0.5, "there are some")
    for _ in 0..<600 { _ = SceneSums.step(&s, towards: s, by: 1.0 / 30) }
    XCTAssertGreaterThan(s.drift, blown + 10, "they’ve gone on")
    XCTAssertEqual(mirrored(s).cast, was)

    var want = s, kept = MirrorKept(), drawn = 0
    want.t += 1.0 / 12
    for _ in 0..<150 { _ = SceneSums.step(&s, towards: want, by: 1.0 / 30) }
    let then = mirrored(s).cast
    _ = kept.turn(mirrored(s), clock: s.clock, wind: s.wind)
    for _ in 0..<300 {
      _ = SceneSums.step(&s, towards: want, by: 1.0 / 30)
      if kept.turn(mirrored(s), clock: s.clock, wind: s.wind).draws { drawn += 1 }
    }
    XCTAssertNotEqual(mirrored(s).cast, then, "they’re on their way")
    XCTAssertLessThan(drawn, 60, "ten seconds of it")
  }

  func testHowLongItsKept() {
    XCTAssertEqual(MirrorKept.lasts(0), 0.25, accuracy: 1e-9)
    XCTAssertEqual(MirrorKept.lasts(1), 0.1, accuracy: 1e-9)
    XCTAssertGreaterThan(MirrorKept.lasts(0.3), MirrorKept.lasts(0.5))
  }

  /// Five minutes of a lake that’s at rest under the camera, drawn a picture at a time as the app does. Says each time how well it’s drawn changed.
  private func pace(from step: Int, world: Double, mirror: Double, water: Bool = true, keeps: Bool = true) -> [Int] {
    let rates = [120.0, 120, 60, 60, 60, 30]
    var s = state(.shore, wind: 4), kept = MirrorKept(), its = LakePace(), all = LakePace.Cost(), out: [Int] = []
    its.steps = [step, 1]
    var now = 100.0
    while now < 400 {
      let was = its.steps[0], rate = rates[was]
      s.clock += 1 / rate
      now += 1 / rate
      let draws = water && (kept.turn(mirrored(s), clock: s.clock, wind: s.wind).draws || !keeps)
      all.most = max(all.most, world + (draws ? mirror : 0))
      all.hasMirror = all.hasMirror || draws
      its.drew(resting: false, now: now, room: 0.85 / rate, best: 1, last: rates.count - 1) {
        let had = all
        all = LakePace.Cost()
        return had
      }
      if its.steps[0] != was { out.append(its.steps[0]) }
    }
    return out
  }

  /// A kept mirror is in one picture of many. Those without it are cheap, and don’t make the lake go faster than those with it can.
  func testItKeepsToOnePace() {
    XCTAssertEqual(pace(from: 2, world: 0.0054, mirror: 0.002, keeps: false), [])
    XCTAssertEqual(pace(from: 2, world: 0.0054, mirror: 0.002), [], "it’d be too much at 120 a second")
    XCTAssertEqual(pace(from: 2, world: 0.003, mirror: 0.001), [1], "there’s time for all of it")
    XCTAssertEqual(pace(from: 2, world: 0.003, mirror: 0.001, water: false), [1], "there’s no mirror to wait for")
    XCTAssertEqual(pace(from: 1, world: 0.006, mirror: 0.002), [2], "it’s the mirror that’s too much")
  }

  func testWhatFallsGoes() {
    var fall = 1.0, turns = 0
    while fall > 0, turns < 100 {
      fall = LakeSums.fall(fall, goes: true, by: 1.0 / 60)
      turns += 1
    }
    XCTAssertEqual(Double(turns) / 60, 0.72, accuracy: 0.03)
    for _ in 0..<30 { fall = LakeSums.fall(fall, goes: false, by: 1.0 / 60) }
    XCTAssertEqual(fall, 1)
  }

  func testItsSlowerAtRestAsThePhoneWarms() {
    func rate(_ heat: Int, falls: Bool = false, still: Double = 3, scale: Double = 1.5, look: Int = 30) -> Int {
      LakeSums.rate(look: look, scale: scale, falls: falls, still: still, heat: heat)
    }
    XCTAssertEqual(rate(0), 30)
    XCTAssertEqual(rate(0, still: 30), 30)
    XCTAssertEqual(rate(0, still: 31), 20)
    for heat in 1...3 { XCTAssertEqual(rate(heat), 20, "as soon as it’s at rest") }
    // (rain keeps its own pace however warm it is, as slower it’s a row of dashes)
    for heat in 0...3 {
      XCTAssertEqual(rate(heat, falls: true, still: 60), 60)
      XCTAssertEqual(rate(heat, falls: true, still: 60, scale: 1.25), 30)
    }
  }

  func testGoingSlowerIsntRoomForADearerPicture() {
    // (one that takes 13 ms: too long for a step up at thirty a second, and it would be short enough at twenty)
    func step(_ rate: Int, falls: Bool = false) -> Int {
      var pace = LakePace()
      pace.steps = [0, 2]
      let room = LakeSums.room(look: 30, rate: rate, screen: 120)
      for i in 1...400 { pace.drew(resting: true, now: 100 + Double(i) / Double(rate), room: room, best: 1, last: 3) { LakePace.Cost(most: 0.013, hasMirror: true) } }
      return pace.steps[1]
    }
    XCTAssertEqual(step(30), 2)
    XCTAssertEqual(step(LakeSums.rate(look: 30, scale: 1.25, falls: false, still: 3, heat: 1)), 2)
    XCTAssertEqual(LakeSums.room(look: 30, rate: 20, screen: 60), 0.85 / 30)
    XCTAssertEqual(LakeSums.room(look: 30, rate: 60, screen: 60), 0.85 / 60, "rain’s drawn faster than its look has it")
    XCTAssertEqual(LakeSums.room(look: 120, rate: 120, screen: 60), 0.85 / 60)
  }

  func testWhatHeatTakes() {
    var its = LakeHeat()
    for now in 100..<400 { its.felt(1, now: Double(now), most: 4) }
    XCTAssertEqual(its.less, 0, "only fair takes nothing from how it looks")
    its.felt(2, now: 400, most: 4)
    XCTAssertEqual(its.less, 1)
    its.felt(2, now: 415, most: 4)
    XCTAssertEqual(its.less, 1)
    its.felt(2, now: 415.1, most: 4)
    XCTAssertEqual(its.less, 2)
    its.felt(3, now: 420.2, most: 4)
    XCTAssertEqual(its.less, 3, "sooner when it’s critical")
    for now in 421..<500 { its.felt(3, now: Double(now), most: 4) }
    XCTAssertEqual(its.less, 4, "there are no more to go without")
    // (and back one at a time)
    var back = its
    back.felt(1, now: 520, most: 4)
    XCTAssertEqual(back.less, 4)
    back.felt(1, now: 540, most: 4)
    back.felt(0, now: 541, most: 4)
    XCTAssertEqual(back.less, 3)
    for now in 541..<900 { back.felt(0, now: Double(now), most: 4) }
    XCTAssertEqual(back.less, 0)
  }

  func testWhatAPartTook() {
    // (the phone’s billionths went by four for each of the chip’s)
    let its = LakeSums.spent([1000, 1250, 1100, 2100], chip: (900, 2900), phone: (50_000, 58_000), whole: 0.00001)
    XCTAssertEqual(its?.shapes ?? 0, 1e-6, accuracy: 1e-12)
    XCTAssertEqual(its?.colours ?? 0, 4e-6, accuracy: 1e-12)
    func said(_ at: [UInt64], chip: (UInt64, UInt64) = (900, 2900), whole: Double = 0.01) -> Bool { LakeSums.spent(at, chip: chip, phone: (50_000, 58_000), whole: whole) != nil }
    XCTAssertTrue(said([1000, 1250, 1100, 2100]))
    XCTAssertFalse(said([1000, 1250, 1100, .max]), "the chip’s own word for not knowing")
    XCTAssertFalse(said([0, 1250, 1100, 2100]))
    XCTAssertFalse(said([.max, .max, 1100, 2100]), "and not as no time at all")
    XCTAssertFalse(said([1000, 1250, 0, 0]))
    XCTAssertFalse(said([1250, 1000, 1100, 2100]))
    XCTAssertFalse(said([1000, 1250, 2100, 1100]))
    XCTAssertFalse(said([1000, 1250]))
    XCTAssertFalse(said([1000, 1250, 1100, 2100], chip: (2900, 2900)))
    XCTAssertFalse(said([1000, 1250, 1100, 900_000_000], whole: 0.008), "longer than the picture it’s a part of")
  }

  func testFewAreTimed() {
    XCTAssertFalse(LakeSums.isTimed(39, whole: true))
    XCTAssertTrue(LakeSums.isTimed(40, whole: true))
    XCTAssertFalse(LakeSums.isTimed(79, whole: false))
    XCTAssertTrue(LakeSums.isTimed(80, whole: false))
  }

  func testWhatSpeedSaysOfTheParts() {
    var its = LakeTally()
    its.add(0.005)
    XCTAssertEqual(its.says.count, 4)
    its.timed(.world, LakeSums.Spent(shapes: 0.001, colours: 0.004))
    its.timed(.world, LakeSums.Spent(shapes: 0.002, colours: 0.002))
    its.timed(.shadows, LakeSums.Spent(shapes: 0, colours: 0.0005))
    its.timed(.clouds, LakeSums.Spent(shapes: 0, colours: 0.0001))
    XCTAssertEqual(its.says.count, 5)
    XCTAssertEqual(its.says[4], "Lake parts, ms for shapes + colours: shadows 0.00 + 0.50 (1), clouds 0.00 + 0.10 (1), world 1.50 + 3.00 (2)")

    its.first = LakeFirst(all: 0.9, ground: 0.2, facing: 0.1, planting: 0.15, upload: 0.05, shaders: 0.6, waited: 0.1, picture: 0.0301)
    XCTAssertEqual(its.says.count, 6)
    XCTAssertEqual(its.says[5], "Lake first: 900 ms, ground 200, facing 100, planting 150, upload 50, shaders 600 and 100 of it waited for, picture 30")
    its.first.all = 0
    XCTAssertTrue(its.says[5].hasPrefix("Lake first: ms, ground 200"), its.says[5])

    for heat in [0, 1, 1, 1, 1, 3, 3, 3, 9] { its.turned(since: 0.25, each: 1.0 / 60, isDrawn: true, isSeen: true, heat: heat) }
    XCTAssertEqual(its.heats, [0.25, 1, 0, 1])
    XCTAssertTrue(its.says[3].hasSuffix("phone fair 1 s, serious 0 s, critical 1 s"), its.says[3])
  }

  func testHowItsGone() {
    var its = LakeTally()
    XCTAssertEqual(its.says, [])
    for _ in 0..<95 { its.add(0.0052) }
    for _ in 0..<5 { its.add(0.012) }
    its.add(.nan)
    its.add(-1)
    XCTAssertEqual(its.pictures, 100)
    XCTAssertEqual(its.within(0.5), 5.5, accuracy: 1e-9)
    XCTAssertEqual(its.within(0.99), 12, accuracy: 1e-9)
    its.add(0.4)
    XCTAssertEqual(its.within(1), 400, accuracy: 1e-6)

    its.turned(since: 0, each: 1.0 / 60, isDrawn: true, isSeen: true)
    for _ in 0..<60 { its.turned(since: 1.0 / 60, each: 1.0 / 60, isDrawn: true, isSeen: true) }
    XCTAssertEqual(its.missed, 0)
    its.turned(since: 3.0 / 60, each: 1.0 / 60, isDrawn: true, isSeen: false)
    XCTAssertEqual(its.missed, 2)
    its.turned(since: 1.0 / 60, each: 1.0 / 60, isDrawn: false, isSeen: true)
    XCTAssertEqual(its.missed, 3)
    its.turned(since: 600, each: 1.0 / 60, isDrawn: true, isSeen: false)
    XCTAssertEqual(its.missed, 3, "it was stopped, and not late")
    XCTAssertEqual(its.drew, 1.3, accuracy: 1e-6)
    XCTAssertEqual(its.unseen, 0.3, accuracy: 1e-6)
    its.steps = [1, 0]
    its.mirrors = 7
    XCTAssertEqual(its.says.count, 4)
    XCTAssertTrue(its.says[1].contains("step 1 moving, step 0 at rest"), its.says[1])
    XCTAssertTrue(its.says[2].contains("3 turns, 0 lost"), its.says[2])
  }
}
