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
