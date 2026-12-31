import SwiftUI

/// After it, over the lake: the way they went across the evening sky, and how it felt.
struct OutDone: View {
  let ride: OutPart
  let title: String
  @Environment(Native.self) private var native
  @Environment(\.accessibilityReduceMotion) private var still
  @ScaledMetric(relativeTo: .largeTitle) private var scale: CGFloat = 1

  var body: some View {
    ViewThatFits(in: .vertical) {
      page(isFixed: true)
      ScrollView { page(isFixed: false) }.scrollIndicators(.hidden)
    }
    .foregroundStyle(Color.white)
    .environment(\.colorScheme, .dark)
    .accessibilityAction(.escape) { native.press("leave") }
  }

  private func page(isFixed: Bool) -> some View {
    VStack(alignment: .leading, spacing: 0) {
      HStack {
        OutCorner(glyph: "down", label: ride.state == .finished ? "Leave this page. It’s kept until you save it" : "Close") { native.press("leave") }
        Spacer()
        if let edit = ride.act("edit") { OutCorner(glyph: edit.glyph ?? "more", label: edit.label) { native.press(edit) } }
      }
      .padding(.bottom, 16)
      Text(title).font(.largeTitle.weight(.bold)).tracking(-0.7).fixedSize(horizontal: false, vertical: true).accessibilityAddTraits(.isHeader)
      if let says = ride.says { Text(says).font(.body).opacity(0.88).fixedSize(horizontal: false, vertical: true).padding(.top, 2) }
      if let note = ride.note { OutNote(note: note).padding(.top, 14) }
      if let drawn = ride.drawn, let line = OutLands.sums(drawn) {
        OutTrail(points: line.points).frame(minHeight: 150, maxHeight: isFixed ? .infinity : 260).padding(.horizontal, 26).padding(.vertical, 22)
      } else if isFixed { Spacer(minLength: 24) } else { Color.clear.frame(height: 24) }
      figures
      if let felt = ride.felt { OutFelt(felt: felt).padding(.top, 16) }
      VStack(spacing: 12) { ForEach(ride.acts.filter { $0.id != "edit" }) { OutWide(act: $0) } }.padding(.top, 20)
    }
    .shadow(color: .black.opacity(0.25), radius: 8)
    .padding(.horizontal, 22)
    .padding(.top, 6)
    .padding(.bottom, 10)
    .frame(maxWidth: Room.widest, alignment: .leading)
    .frame(maxWidth: .infinity)
  }

  @ViewBuilder private var figures: some View {
    VStack(alignment: .leading, spacing: 8) {
      if let main = ride.main {
        HStack(alignment: .lastTextBaseline, spacing: 8) {
          OutNumber(value: main.value, size: min(92, 78 * scale))
          Text(main.unit).font(.title3.weight(.medium))
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(main.said)
      }
      if let cells = ride.cells, !cells.isEmpty { OutCells(cells: cells) }
      if let detail = ride.detail { Text(detail).font(.body).opacity(0.88).fixedSize(horizontal: false, vertical: true) }
    }
  }
}

/// The way they went, drawn as they look at it.
private struct OutTrail: View {
  let points: [LineSums.Point]
  @State private var part: CGFloat = 0
  @Environment(\.accessibilityReduceMotion) private var still

  var body: some View {
    GeometryReader { room in
      let spots = OutLine.fit(points, width: room.size.width, height: room.size.height).map { CGPoint(x: $0.x, y: $0.y) }
      let line = Path { p in
        guard let first = spots.first else { return }
        p.move(to: first)
        spots.dropFirst().forEach { p.addLine(to: $0) }
      }
      ZStack {
        line.trim(from: 0, to: part).stroke(Color.white.opacity(0.2), style: StrokeStyle(lineWidth: 15, lineCap: .round, lineJoin: .round))
        line.trim(from: 0, to: part).stroke(Color.white, style: StrokeStyle(lineWidth: 5.5, lineCap: .round, lineJoin: .round))
        if let first = spots.first { Circle().fill(Glow.accent).stroke(Color.white, lineWidth: 3).frame(width: 20, height: 20).position(first) }
      }
    }
    .onAppear { withAnimation(still ? nil : .easeInOut(duration: 1.8).delay(0.25)) { part = 1 } }
    .accessibilityElement()
    .accessibilityLabel("The way you went")
    .accessibilityAddTraits(.isImage)
  }
}

/// How it felt, one to ten, in words.
private struct OutFelt: View {
  let felt: OutPart.Felt
  @State private var mine: Int?
  /// While a finger’s on it. If the page scrolls instead, it goes back by itself.
  @GestureState private var sliding: Int?
  @Environment(Native.self) private var native

  private var on: Int? { sliding ?? mine ?? felt.on }
  private var most: Int { max(2, felt.words.count) }
  private var word: String? { on.flatMap { felt.words.indices.contains($0 - 1) ? felt.words[$0 - 1] : nil } }

  var body: some View {
    VStack(spacing: 10) {
      HStack {
        Text("How did it feel?")
        Spacer(minLength: 8)
        Text(word ?? "Slide to say").fontWeight(.semibold).opacity(word == nil ? 0.7 : 1)
      }
      .font(.body)
      GeometryReader { room in track(room.size.width) }
        .frame(height: Self.tall)
      .animation(.snappy(duration: 0.18), value: on)
    }
    .sensoryFeedback(.selection, trigger: on)
    .accessibilityElement(children: .ignore)
    .accessibilityLabel("How did it feel?")
    .accessibilityValue(on.map { "\($0) of \(most), \(word ?? "")" } ?? "Not said")
    .accessibilityAdjustableAction { way in
      let to = min(most, max(1, (on ?? most / 2) + (way == .increment ? 1 : -1)))
      mine = to
      say(to)
    }
  }
  private static let tall: CGFloat = 36
  private static let warmth = LinearGradient(colors: [Glow.hex(0xb9c0cc), Glow.hex(0xffbe7a), Glow.hex(0xff9c52)], startPoint: .leading, endPoint: .trailing)

  private func track(_ wide: CGFloat) -> some View {
    let far = max(1, wide - Self.tall), part = CGFloat((on ?? 1) - 1) / CGFloat(most - 1), x = far * part
    return ZStack(alignment: .leading) {
      Capsule().fill(Color.white.opacity(0.2))
      Capsule().fill(Self.warmth).frame(width: x + Self.tall).opacity(on == nil ? 0 : 1)
      Circle().fill(Color.white).shadow(color: .black.opacity(0.3), radius: 5, y: 2).padding(1).frame(width: Self.tall, height: Self.tall).offset(x: x)
    }
    .contentShape(Rectangle().inset(by: -8))
    .gesture(slide(far))
    .simultaneousGesture(SpatialTapGesture().onEnded { tap in settle(at(tap.location.x, far)) })
  }
  /// Only a finger that goes along it slides it: one that goes up or down is scrolling the page.
  private func slide(_ far: CGFloat) -> some Gesture {
    DragGesture(minimumDistance: 10)
      .updating($sliding) { drag, now, _ in if now != nil || Self.isAlong(drag) { now = at(drag.location.x, far) } }
      .onEnded { drag in if sliding != nil || Self.isAlong(drag) { settle(at(drag.location.x, far)) } }
  }
  private static func isAlong(_ drag: DragGesture.Value) -> Bool { abs(drag.translation.width) > abs(drag.translation.height) }
  private func at(_ x: CGFloat, _ far: CGFloat) -> Int {
    let along: CGFloat = min(1, max(0, (x - Self.tall / 2) / far))
    return 1 + Int((along * CGFloat(most - 1)).rounded())
  }
  private func settle(_ n: Int) {
    mine = n
    say(n)
  }
  private func say(_ n: Int) { native.press("felt", value: "\(n)") }
}
