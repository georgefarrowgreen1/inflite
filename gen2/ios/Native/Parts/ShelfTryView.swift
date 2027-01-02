import SwiftUI

/// A cost that’s being tried, and the day it’s on.
struct ShelfTried: Equatable {
  let its: ShelfTry
  let step: Int
  let day: Int?

  var cost: ShelfTry.Cost { its.costs[step] }
  /// “Saturday”, or that they haven’t said.
  var when: String {
    guard let day, its.days.indices.contains(day) else { return "No day yet" }
    return its.days[day]
  }
}

/// The month’s line as it’s drawn in for a cost, and its dotted line bent down to what that would leave: to a dot on its day, and on to the end. `by`: 0 is the month to the letter, and 1 is all the way in.
struct ShelfMonthBent: View, Animatable {
  let sums: PurseSums
  let bills: [RoomPurse.Bill]
  let tall: Double
  /// Under what’s usual, or more than there is.
  let isShort: Bool
  var by: Double
  var end: Double
  /// Where its day is.
  var x: Double
  @Environment(\.fitsDrawn) private var isDrawn

  var animatableData: AnimatablePair<Double, AnimatablePair<Double, Double>> {
    get { AnimatablePair(by, AnimatablePair(end, x)) }
    set {
      by = newValue.first
      end = newValue.second.first
      x = newValue.second.second
    }
  }

  var body: some View {
    let its = ShelfTrySums.drawn(sums, tall: tall, by: by), up = CGFloat(its.lift), high = CGFloat(its.line.height)
    ZStack(alignment: .topLeading) {
      Color.clear
      ShelfMonthShade(sums: its.line).frame(height: max(CGFloat(tall), high - CGFloat(PurseSums.top))).offset(y: -up)
      ShelfMonthLine(sums: its.line, bills: bills, isSmall: false, ahead: 1 - RoomsSums.within(by)).offset(y: -up)
      if by > 0.01 { bend(its).opacity(isDrawn ? RoomsSums.within(by) : 0) }
    }
    // (drawn in, what’s above the picture is out of it: it’d go through the words. It goes by fading, as a straight edge looked like the month had been level. As the month it has its dots’ own room)
    .mask(alignment: .top) { ShelfWindow(in: CGFloat(RoomsSums.within(by))) }
    .allowsHitTesting(false)
  }

  private func bend(_ its: ShelfTrySums.Drawn) -> some View {
    let all = ShelfTrySums.bent(its, end: end, x: x), was = ShelfTrySums.bent(its, end: sums.last ?? 0, x: x)
    let today = spot(all.today), cost = spot(all.cost), last = spot(all.end), dots = StrokeStyle(lineWidth: 3, lineCap: .round, dash: [0.1, 8])
    let ink = isShort ? RoomInk.ring : RoomInk.money
    return ZStack(alignment: .topLeading) {
      Rectangle().fill(Ink.line).frame(height: 1).offset(y: CGFloat(its.nothing))
      line(today, spot(was.end)).stroke(Ink.soft.opacity(0.5), style: dots)
      line(today, cost).stroke(RoomInk.money, style: dots)
      line(cost, last).stroke(ink, style: dots)
      Circle().fill(ink).frame(width: 15, height: 15).position(cost)
    }
  }
  private func spot(_ at: FitsSums.Spot) -> CGPoint { CGPoint(x: CGFloat(at.x), y: CGFloat(at.y)) }
  private func line(_ from: CGPoint, _ to: CGPoint) -> Path {
    var path = Path()
    path.move(to: from)
    path.addLine(to: to)
    return path
  }
}

/// All there is beside it and under it; over its top, 20 with the month as it is (0), and nothing with it drawn in (1), which fades out to there.
private struct ShelfWindow: View {
  let drawn: CGFloat
  init(in drawn: CGFloat) { self.drawn = drawn }

  var body: some View {
    VStack(spacing: 0) {
      LinearGradient(colors: [Color.black.opacity(1 - Double(drawn)), Color.black], startPoint: .top, endPoint: .bottom).frame(height: 44)
      Color.black
    }
    .padding(.horizontal, -40)
    .padding(.top, -20 * (1 - drawn))
    .padding(.bottom, -20)
  }
}

/// Less and more, either side of what it costs and the day it’s on. In the largest words they’re under it.
struct ShelfStepper: View {
  let tried: ShelfTried
  /// There’s a line to put it on a day of. On the first day after payday there isn’t, so no day’s asked for.
  let hasDays: Bool
  /// True: the next one up.
  let steps: (Bool) -> Void
  @Environment(\.dynamicTypeSize) private var type

  var body: some View {
    Group {
      if type.isAccessibilitySize {
        VStack(alignment: .leading, spacing: 10) {
          words(.leading)
          HStack(spacing: 12) {
            less
            more
          }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
      } else {
        HStack(spacing: 12) {
          less
          words(.center).frame(maxWidth: .infinity)
          more
        }
      }
    }
    .padding(.horizontal, FitsRoom.side)
  }

  private func words(_ to: HorizontalAlignment) -> some View {
    VStack(alignment: to, spacing: 1) {
      Text(tried.cost.cost).font(.title3.weight(.bold)).tracking(-0.4).monospacedDigit().foregroundStyle(Ink.main)
      if hasDays { Text(tried.when).minimumScaleFactor(0.8).font(.subheadline).foregroundStyle(Ink.soft) }
    }
    .lineLimit(1)
    .accessibilityElement(children: .ignore)
    .accessibilityLabel("The cost")
    .accessibilityValue(tried.its.spoken(tried.step))
    .accessibilityAdjustableAction { way in
      switch way {
      case .increment: steps(true)
      case .decrement: steps(false)
      @unknown default: break
      }
    }
  }

  private var less: some View { button("minus", "Less", isOn: tried.step > 0) { steps(false) } }
  private var more: some View { button("plus", "More", isOn: tried.step < tried.its.costs.count - 1) { steps(true) } }
  private func button(_ name: String, _ label: String, isOn: Bool, does: @escaping () -> Void) -> some View {
    Button(action: does) {
      Image(systemName: name)
        .font(.system(size: 17, weight: .bold))
        .foregroundStyle(Ink.main)
        .frame(width: Look.tap, height: Look.tap)
        .background(Ink.fill, in: Circle())
        .contentShape(Circle())
    }
    .buttonStyle(Pressing(small: 0.92))
    // (held, it goes on)
    .buttonRepeatBehavior(.enabled)
    .disabled(!isOn)
    .opacity(isOn ? 1 : 0.4)
    .accessibilityLabel(label)
  }
}

/// What a cost would leave, in words, and what can be done about it: to be told on payday, or never mind.
struct ShelfTrySays: View {
  let its: ShelfTry
  let step: Int
  let back: () -> Void
  @Environment(Native.self) private var native

  var body: some View {
    VStack(alignment: .leading, spacing: 18) {
      VStack(alignment: .leading, spacing: 10) {
        ShelfSays(title: its.costs[step].title, text: its.then(step))
        if let note = its.note, !note.isEmpty { Text(note).font(.subheadline).foregroundStyle(Ink.soft).fixedSize(horizontal: false, vertical: true).padding(.horizontal, FitsRoom.side) }
      }
      ShelfActs(acts: its.acts(step)).environment(\.actDoes, { act in does(act) })
    }
    .padding(.bottom, 18)
  }

  /// “Never mind” is the app’s own, and nobody’s told of it. The other’s told what it cost, and there’s no more to try.
  private func does(_ act: Act) -> Bool {
    if act.id == its.acts.first?.id { native.press(act, value: its.costs[step].cost) }
    back()
    return true
  }
}
