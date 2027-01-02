import SwiftUI

/// A ride indoors while it’s on: the part they’re in, their watts against what’s asked, and the session as blocks with what they’ve given over them. The phone’s on the bars in a dark room for an hour, so it’s
/// black whatever the hour. What’s announced, the sheet of sensors and the screen kept on are those of the page this is in (OutPage.swift).
struct InsidePage: View {
  let ride: OutPart
  let inside: OutPart.Inside
  let more: () -> Void
  @State private var room = CGSize(width: 393, height: 800)
  @Environment(Native.self) private var native
  @Environment(\.pageShows) private var shows
  @Environment(\.verticalSizeClass) private var tall

  private var isOn: Bool { ride.state == .on }
  private var isSideways: Bool { tall == .compact }
  /// A phone with no height to spare has less of each.
  private var isShort: Bool { room.height < 700 }
  private var wide: CGFloat { min(room.width, Room.widest) }
  private var band: CGFloat { isShort ? 44 : 64 }

  var body: some View {
    Group { if isSideways { halves } else { upright } }
      .overlay(alignment: .top) { top.padding(.top, 6) }
      .frame(maxWidth: .infinity, maxHeight: .infinity)
      // (all of the phone, with what iOS keeps for itself: what’s small is the phone and not what’s left of it)
      .onGeometryChange(for: CGSize.self) { CGSize(width: $0.size.width, height: $0.size.height + $0.safeAreaInsets.top + $0.safeAreaInsets.bottom) } action: { room = $0 }
      .background(Color.black.ignoresSafeArea())
      // (read in passing, it’s large as it is: larger still, and the half of it wouldn’t be on the page)
      .dynamicTypeSize(...DynamicTypeSize.accessibility1)
      .environment(\.colorScheme, .dark)
      .sensoryFeedback(.impact(weight: .light), trigger: inside.turns?.says) { was, now in was != nil && now != nil }
      .sensoryFeedback(.selection, trigger: inside.title) { _, _ in isOn }
      .onChange(of: shows, initial: true) { _, now in StatusWords.shared.use(white: now, by: "inside") }
      .onDisappear { StatusWords.shared.use(white: false, by: "inside") }
  }

  private var top: some View {
    HStack(spacing: 10) {
      OutCorner(glyph: "down", label: "Leave this page. It goes on recording") { native.press("leave") }
      Spacer(minLength: 0)
      // (once it’s paused there’s time to look at the sensors, and nothing to go on with in Astra)
      if isOn, let tv = ride.tv { InsideTV(act: tv) } else if ride.more != nil { OutCorner(glyph: "gear", label: "Sensors and settings", act: more) }
    }
    .padding(.horizontal, 14)
    .frame(maxWidth: isSideways ? .infinity : Room.widest)
  }

  /// The line gives way first, and then it scrolls.
  private var upright: some View {
    ViewThatFits(in: .vertical) {
      column(isWhole: true)
      column(isWhole: false)
      ScrollView { column(isWhole: false) }.scrollIndicators(.hidden)
    }
    .padding(.top, 62)
    .frame(maxWidth: Room.widest)
  }
  private func column(isWhole: Bool) -> some View {
    VStack(alignment: .leading, spacing: 0) {
      figures(min(isShort ? 110 : 140, wide * 0.355))
      session(isWhole: isWhole).padding(.top, isShort ? 14 : 24)
      Spacer(minLength: 12)
      note
      foot
    }
    .padding(.horizontal, 20)
  }

  /// On its side: what they’re doing on the left, and the session with what’s pressed on the right.
  private var halves: some View {
    HStack(alignment: .bottom, spacing: 28) {
      ViewThatFits(in: .vertical) {
        figures(min(100, room.width * 0.15))
        ScrollView { figures(min(80, room.width * 0.12)) }.scrollIndicators(.hidden)
      }
      .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .bottom)
      VStack(alignment: .leading, spacing: 0) {
        Spacer(minLength: 0)
        ViewThatFits(in: .vertical) {
          session(isWhole: true)
          session(isWhole: false)
          Color.clear.frame(height: 1)
        }
        .padding(.bottom, 10)
        note
        foot
      }
      .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .bottom)
    }
    .padding(.top, 56)
    .padding(.horizontal, 20)
  }

  private func figures(_ size: CGFloat) -> some View {
    VStack(alignment: .leading, spacing: 0) {
      HStack(alignment: .firstTextBaseline, spacing: 12) {
        Text(inside.title).foregroundStyle(ride.state == .paused ? AnyShapeStyle(Ink.main) : AnyShapeStyle(InsideTone(inside.tone).ink)).minimumScaleFactor(0.8)
        Spacer(minLength: 0)
        if let left = inside.left { Text(left).foregroundStyle(Ink.soft).monospacedDigit().layoutPriority(1) }
      }
      .font(.body.weight(.semibold))
      .lineLimit(1)
      .accessibilityElement(children: .ignore)
      .accessibilityLabel(([inside.title] + [inside.left.map { InsideSaid.left($0) }].compactMap { $0 }).joined(separator: ". "))
      VStack(alignment: .leading, spacing: 0) {
        HStack(alignment: .lastTextBaseline, spacing: 8) {
          OutNumber(value: inside.main.value, size: size).foregroundStyle(Color.white)
          Text(inside.main.unit).font(.title3.weight(.semibold)).foregroundStyle(Ink.soft).lineLimit(1)
        }
        // (a number this size has more above and below it than it needs)
        .padding(.vertical, -size * 0.06)
        if let bar = inside.bar { InsideBar(bar: bar, tone: InsideTone(inside.tone)).padding(.top, isShort || isSideways ? 4 : 10) }
        if let aim = inside.aim {
          Text(aim).font(.subheadline).foregroundStyle(Ink.soft).monospacedDigit().lineLimit(2).multilineTextAlignment(.center).frame(maxWidth: .infinity, alignment: inside.bar == nil ? .leading : .center).padding(.top, 8)
        }
      }
      .padding(.top, 6)
      .accessibilityElement(children: .ignore)
      .accessibilityLabel(watts)
      if !inside.figures.isEmpty { OutCells(cells: inside.figures, size: 42, isPlain: false).padding(.top, isShort || isSideways ? 12 : 22) }
    }
  }
  /// "268 watts, a little under. Aim for 255 to 280"
  private var watts: String {
    let first = [inside.main.said, InsideSaid.side(inside.bar)].compactMap { $0 }.joined(separator: ", ")
    return [first, inside.aim].compactMap { $0 }.joined(separator: ". ")
  }

  @ViewBuilder private func session(isWhole: Bool) -> some View {
    let bits = inside.bits.map { InsideBit(wide: $0.wide, high: $0.high, tone: $0.tone) }, line = isWhole ? inside.line : nil
    if line != nil || !bits.isEmpty {
      VStack(spacing: isShort ? 10 : 18) {
        if let line { InsideLine(line: line, wides: bits.map(\.wide), at: inside.at).frame(height: band) }
        if !bits.isEmpty { InsideBlocks(bits: bits, at: inside.at, tall: band) }
      }
      .accessibilityElement(children: .ignore)
      .accessibilityLabel(inside.says ?? "The session")
    }
  }

  @ViewBuilder private var note: some View {
    if let note = ride.note { OutNote(note: note).padding(.bottom, 12).transition(.opacity) }
  }

  @ViewBuilder private var foot: some View {
    if isOn { InsideFoot(ride: ride, turns: inside.turns, isSmall: isShort || wide < 350) } else {
      HStack(spacing: 12) { ForEach(ride.acts) { OutWide(act: $0) } }.padding(.bottom, 10)
    }
  }
}

/// The same ride on a screen that’s further away.
struct InsideTV: View {
  let act: Act
  @Environment(Native.self) private var native

  var body: some View {
    Button { native.press(act) } label: {
      HStack(spacing: 8) {
        Glyph(act.glyph ?? "tv", size: 19)
        Text(act.label).font(.subheadline.weight(.semibold)).lineLimit(1)
      }
      .foregroundStyle(Ink.main)
      .padding(.horizontal, 16)
      .frame(minHeight: 46)
      .glass(23, live: true)
      .contentShape(Capsule())
    }
    .buttonStyle(Pressing())
    .disabled(act.off == true)
  }
}

/// What’s asked is a stretch in the middle, and they’re the white mark. Past either end it stops there.
private struct InsideBar: View {
  let bar: OutPart.Inside.Bar
  let tone: InsideTone
  @Environment(\.accessibilityReduceMotion) private var still

  var body: some View {
    GeometryReader { room in
      let wide = room.size.width, from = CGFloat(bar.from) * wide, to = CGFloat(bar.to) * wide
      ZStack(alignment: .leading) {
        Capsule().fill(Glow.hex(0x1f1f1f)).frame(height: 12)
        Rectangle().fill(tone.done.opacity(0.5)).frame(width: max(0, to - from), height: 12).offset(x: from)
        if let now = bar.now {
          Capsule().fill(Color.white).frame(width: 6, height: 24).offset(x: min(wide - 6, max(0, CGFloat(now) * wide - 3))).animation(still ? nil : .easeOut(duration: 0.6), value: now)
        }
      }
      .frame(maxHeight: .infinity)
    }
    .frame(height: 24)
  }
}

/// What they’ve given, each effort over its own block.
private struct InsideLine: View {
  let line: [Double?]
  let wides: [Double]
  let at: Double

  var body: some View {
    Canvas { context, size in
      // (room for the thickness of it, and for the mark at its end)
      let edge: CGFloat = 5, tall = Double(max(1, size.height - edge * 2)), drawn = InsideLay(wides, room: Double(size.width)).trace(line, at: at, tall: tall)
      var path = Path()
      for piece in drawn.pieces {
        let spots = piece.map { CGPoint(x: CGFloat($0.x), y: CGFloat($0.y) + edge) }
        // (one alone is a dot)
        path.move(to: spots[0])
        for spot in spots.count > 1 ? spots.dropFirst() : spots[...] { path.addLine(to: spot) }
      }
      context.stroke(path, with: .color(OutInk.power), style: StrokeStyle(lineWidth: 2.5, lineCap: .round, lineJoin: .round))
      if let now = drawn.now {
        let x = min(size.width - edge, max(edge, CGFloat(now.x))), y = CGFloat(now.y) + edge
        context.fill(Path(ellipseIn: CGRect(x: x - edge, y: y - edge, width: edge * 2, height: edge * 2)), with: .color(.white))
      }
    }
  }
}

/// −, pause and +. With nothing to turn there’s only the one in the middle, and it stays where it is with no + to offer.
private struct InsideFoot: View {
  let ride: OutPart
  let turns: OutPart.Inside.Turns?
  let isSmall: Bool
  @Environment(Native.self) private var native

  var body: some View {
    let small: CGFloat = isSmall ? 56 : 61, large: CGFloat = isSmall ? 78 : 86
    HStack(spacing: 23) {
      turn(turns?.less, "minus", small)
      if let pause = ride.act("pause") {
        Button { native.press(pause) } label: {
          Image(systemName: Glyph.symbol(pause.glyph ?? "pause"))
            .font(.system(size: large * 0.37, weight: .bold))
            .foregroundStyle(Glow.onAccent)
            .frame(width: large, height: large)
            .background(Glow.go, in: Circle())
            .contentShape(Circle())
        }
        .buttonStyle(Pressing())
        .accessibilityLabel(pause.label)
      }
      turn(turns?.more, "plus", small)
    }
    .frame(maxWidth: .infinity)
    .padding(.bottom, 10)
  }

  @ViewBuilder private func turn(_ act: Act?, _ glyph: String, _ size: CGFloat) -> some View {
    if let act, let turns {
      Button { native.press(act) } label: {
        Image(systemName: Glyph.symbol(glyph)).font(.system(size: 22, weight: .semibold)).foregroundStyle(Color.white).frame(width: size, height: size).background(Glow.hex(0x1f1f1f), in: Circle()).contentShape(Circle())
      }
      .buttonStyle(Pressing())
      .disabled(act.off == true)
      .opacity(act.off == true ? 0.4 : 1)
      .accessibilityLabel(act.label)
      .accessibilityValue(turns.says)
    } else { Color.clear.frame(width: size, height: size).accessibilityHidden(true) }
  }
}
