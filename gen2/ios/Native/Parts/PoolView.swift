import SwiftUI
import UIKit

/// Whoever they’re closest to, afloat: as big as they’re close, with what’s waiting from each. Pushed about, they float back, and never over each other. Where each is, is
/// PoolSums’ to say; it’s asked at each frame only while anything’s moving.
struct PoolView: View {
  private let items: [FacesPart.One]
  @State private var water = Water()
  /// Something’s moving, so there’s something to draw.
  @State private var moves = false
  /// Which is under a finger.
  @State private var held: String?
  @Environment(Native.self) private var native
  @Environment(\.pageShows) private var shows
  @Environment(\.accessibilityReduceMotion) private var still
  @Environment(\.accessibilityVoiceOverEnabled) private var listens

  init(_ items: [FacesPart.One]) { self.items = items }

  /// What they’re laid out by. (What’s waiting changes nothing about where they are.)
  private struct Shape: Equatable {
    let ids: [String]
    let near: [Double]
    let wide: Double
  }
  private var isStill: Bool { still || listens }

  var body: some View {
    GeometryReader { room in
      let shape = Shape(ids: items.map(\.id), near: items.map { $0.near ?? 0 }, wide: Double(room.size.width))
      TimelineView(.animation(minimumInterval: nil, paused: !moves || !shows)) { now in
        faces(water.balls(at: now.date, moves: moves && shows))
          .onChange(of: water.pool?.isStill == true && held == nil) { _, rests in if rests { moves = false } }
      }
      .frame(width: room.size.width, height: room.size.height)
      .onChange(of: shape, initial: true) { _, now in fill(now) }
    }
    .frame(height: CGFloat(Pool.height))
    .onChange(of: shows) { _, on in
      water.last = nil
      if on, water.waits, !isStill { burst() }
    }
    .sensoryFeedback(.impact(weight: .light, intensity: 0.7), trigger: held) { _, now in now != nil }
    .accessibilityElement(children: .contain)
    .accessibilityLabel("Who you’re closest to")
  }

  private func faces(_ balls: [Pool.Ball]) -> some View {
    let at = Dictionary(balls.map { ($0.id, $0) }, uniquingKeysWith: { a, _ in a })
    return ZStack(alignment: .topLeading) {
      Color.clear
      ForEach(Array(items.enumerated()), id: \.element.id) { i, one in
        if let ball = at[one.id] {
          PoolFace(one: one, r: CGFloat(ball.r), isHeld: held == one.id, press: press)
            .equatable()
            .gesture(PoolPull(began: { water.from = CGPoint(x: water.ball(one.id)?.x ?? 0, y: water.ball(one.id)?.y ?? 0) }, moved: { far, speed in pull(one.id, far, speed) }, ended: { letGo(one.id) }))
            .offset(x: CGFloat(ball.x - ball.r), y: CGFloat(ball.y - ball.r))
            .zIndex(held == one.id ? 1 : 0)
            // (read out closest first, wherever they’ve floated to)
            .accessibilitySortPriority(Double(items.count - i))
        }
      }
    }
  }

  // MARK: What moves them

  private func fill(_ now: Shape) {
    guard now.wide > 1 else { return }
    let first = water.pool == nil
    water.pool = Pool(zip(now.ids, now.near).map { (id: $0, near: $1) }, wide: now.wide, was: water.pool)
    water.last = nil
    if isStill {
      water.pool?.settle()
      water.drawn += 1
      moves = false
    } else if first {
      if shows { burst() } else { water.waits = true }
    } else { moves = true }
  }
  /// The first time they’re seen they come out from the middle.
  private func burst() {
    water.waits = false
    water.pool?.burst()
    moves = true
  }
  private func pull(_ id: String, _ far: CGSize, _ speed: CGPoint) {
    if held != id { held = id }
    water.pool?.hold(id, x: Double(water.from.x + far.width), y: Double(water.from.y + far.height), vx: Double(speed.x), vy: Double(speed.y))
    if !moves {
      water.last = nil
      moves = true
    }
  }
  private func letGo(_ id: String) {
    water.pool?.letGo(id)
    water.pulled = Date()
    if still { water.pool?.settle() }
    held = nil
  }
  private func press(_ href: String) {
    // (a push that ends on the same face isn’t a press)
    guard held == nil, Date().timeIntervalSince(water.pulled) > 0.15 else { return }
    native.open(href)
  }
}

/// Where they are, kept without drawing anything by itself.
@MainActor private final class Water {
  var pool: Pool?
  var last: Date?
  var pulled = Date.distantPast
  /// Where the one that’s pulled was.
  var from = CGPoint.zero
  /// They haven’t been seen yet.
  var waits = false
  var drawn = 0

  func ball(_ id: String) -> Pool.Ball? { pool?.balls.first { $0.id == id } }
  /// As they are at a moment, a step on from the last that was drawn.
  func balls(at now: Date, moves: Bool) -> [Pool.Ball] {
    if moves {
      if let last, now > last { pool?.step(now.timeIntervalSince(last)) }
      last = now
    }
    return pool?.balls ?? []
  }
}

/// One of them: their picture, or their name on their own colour, round enough to be picked up.
private struct PoolFace: View, Equatable {
  let one: FacesPart.One
  let r: CGFloat
  let isHeld: Bool
  let press: (String) -> Void
  @Environment(Native.self) private var native
  @Environment(\.accessibilityReduceMotion) private var still

  nonisolated static func == (a: PoolFace, b: PoolFace) -> Bool { a.one == b.one && a.r == b.r && a.isHeld == b.isHeld }

  private var hasPic: Bool { one.face.pic.map { native.picture($0) != nil } ?? false }
  private var isNew: Bool { (one.count ?? 0) > 0 }

  var body: some View {
    Button { press(one.href) } label: { ball }
      .buttonStyle(Pressing(small: 0.94))
      .grows(one.href, corner: r)
      .scaleEffect(isHeld && !still ? 1.05 : 1)
      .animation(still ? nil : Animation.small, value: isHeld)
      .accessibilityLabel(one.face.name)
      .accessibilityValue([one.says, one.on == true ? "Here now" : nil].compactMap { $0 }.joined(separator: ". "))
  }

  private var ball: some View {
    ZStack {
      if hasPic { FaceView(one.face, size: r * 2) } else { Circle().fill(Glow.face(one.face.id)) }
      light
      if r > 40 { name } else if !hasPic { FaceWords(name: one.face.name, size: r * 0.62) }
    }
    .frame(width: r * 2, height: r * 2)
    .clipShape(Circle())
    .background {
      // (made into one picture, once: a blur that moves is worked out again each time)
      Circle().fill(Glow.face(one.face.id)).padding(5).blur(radius: 11).opacity(0.42).padding(26).drawingGroup().padding(-26).offset(y: 9)
    }
    .overlay { if isNew { Circle().strokeBorder(Glow.accent, lineWidth: 2.5).padding(-4.5) } }
    .overlay(alignment: .topTrailing) { if let n = one.count, n > 1 { count(n) } }
    .overlay(alignment: .bottomTrailing) { if one.on == true { dot } }
    .contentShape(Circle())
  }

  /// Lit from above, and round underneath.
  private var light: some View {
    ZStack {
      if !hasPic { RadialGradient(colors: [Color.white.opacity(0.36), Color.clear], center: UnitPoint(x: 0.34, y: 0.24), startRadius: 0, endRadius: r * 1.1) }
      LinearGradient(colors: [Color.clear, Color.clear, Color.black.opacity(hasPic && r > 40 ? 0.55 : 0.2)], startPoint: .top, endPoint: .bottom)
      Circle().strokeBorder(LinearGradient(colors: [Color.white.opacity(0.5), Color.clear, Color.clear], startPoint: .top, endPoint: .bottom), lineWidth: 1)
    }
    .accessibilityHidden(true)
  }

  private var name: some View {
    Text(one.name)
      .font(.system(size: min(23, hasPic ? r * 0.3 : r * 0.42), weight: .bold))
      .tracking(-0.4)
      .multilineTextAlignment(.center)
      .lineLimit(hasPic ? 1 : 2)
      .minimumScaleFactor(0.55)
      .foregroundStyle(Color.white)
      .shadow(color: .black.opacity(0.35), radius: 3, y: 1)
      .padding(.horizontal, hasPic ? 14 : 9)
      .padding(.bottom, hasPic ? 9 : 0)
      .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: hasPic ? .bottom : .center)
  }

  private func count(_ n: Int) -> some View {
    Text(n > 99 ? "99" : "\(n)")
      .font(.system(size: 13, weight: .bold))
      .monospacedDigit()
      .foregroundStyle(Glow.onAccent)
      .padding(.horizontal, 6)
      .frame(minWidth: 22, minHeight: 22)
      .background(Glow.accent, in: Capsule())
      .offset(x: 3 - r * 0.12, y: r * 0.12 - 3)
  }
  private var dot: some View {
    Circle()
      .fill(Glow.on)
      .frame(width: 12, height: 12)
      .overlay { Circle().stroke(Color.white, lineWidth: 2) }
      .offset(x: -r * 0.16, y: -r * 0.16)
  }
}

/// The first letters of a name.
private struct FaceWords: View {
  let name: String
  let size: CGFloat

  private var letters: String {
    let words = name.split(whereSeparator: { $0 == " " || $0 == "-" })
    return [words.first, words.count > 1 ? words.last : nil].compactMap { $0?.first.map { String($0) } }.joined().uppercased()
  }

  var body: some View {
    Text(letters)
      .font(.system(size: size, weight: .bold))
      .foregroundStyle(Color.white)
      .shadow(color: .black.opacity(0.35), radius: 3, y: 1)
  }
}

/// One of them pushed about. The page waits to see whether it’s that; a quick flick straight up or down is still the page’s.
private struct PoolPull: UIGestureRecognizerRepresentable {
  let began: () -> Void
  let moved: (CGSize, CGPoint) -> Void
  let ended: () -> Void

  final class Coordinator: NSObject, UIGestureRecognizerDelegate {
    func gestureRecognizerShouldBegin(_ gesture: UIGestureRecognizer) -> Bool {
      guard let pan = gesture as? UIPanGestureRecognizer else { return false }
      let v = pan.velocity(in: nil)
      return abs(v.y) < 420 || abs(v.y) < abs(v.x) * 2
    }
    func gestureRecognizer(_ gesture: UIGestureRecognizer, shouldBeRequiredToFailBy other: UIGestureRecognizer) -> Bool {
      other is UIPanGestureRecognizer && other.view is UIScrollView
    }
  }

  func makeCoordinator(converter: CoordinateSpaceConverter) -> Coordinator { Coordinator() }

  func makeUIGestureRecognizer(context: Context) -> UIPanGestureRecognizer {
    let pan = UIPanGestureRecognizer()
    pan.maximumNumberOfTouches = 1
    pan.delegate = context.coordinator
    return pan
  }

  func updateUIGestureRecognizer(_ recognizer: UIPanGestureRecognizer, context: Context) {}

  func handleUIGestureRecognizerAction(_ recognizer: UIPanGestureRecognizer, context: Context) {
    let far = recognizer.translation(in: nil), speed = recognizer.velocity(in: nil)
    switch recognizer.state {
    case .began:
      began()
      moved(CGSize(width: far.x, height: far.y), speed)
    case .changed: moved(CGSize(width: far.x, height: far.y), speed)
    case .ended, .cancelled, .failed: ended()
    default: break
    }
  }
}
