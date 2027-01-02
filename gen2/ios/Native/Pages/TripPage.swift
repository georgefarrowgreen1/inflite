import SwiftUI

/// A trip: its own colour with its name, its dates and who’s coming on the foot of it; then its days, one after another on a line down the page; then what goes
/// with it. One read off the web’s own page has the same colour, and is as it comes under that.
struct TripPage: View {
  private let paper: Paper
  @Environment(\.dynamicTypeSize) private var type

  init(_ paper: Paper) { self.paper = paper }

  private var isDay: (Part) -> Bool { { $0.id.hasPrefix("day:") || $0.id.hasPrefix("sky:") } }
  private var days: [TripDay] {
    var out: [TripDay] = []
    for part in paper.parts {
      if part.id.hasPrefix("day:"), case .list(let list) = part.what { out.append(TripDay(id: part.id, list: list)) }
      if part.id.hasPrefix("sky:"), case .say(let says) = part.what, !out.isEmpty { out[out.count - 1].sky = says.text }
    }
    return out
  }

  var body: some View {
    let days = days, at = paper.parts.firstIndex(where: isDay) ?? 0, rest = paper.parts.filter { !isDay($0) }
    // (in the largest letters its name is on the page, where there’s room for all of it)
    HeroScroll(paper, tall: type.isAccessibilitySize ? 240 : 360, titled: type.isAccessibilitySize) {
      TripHero(paper: paper, isSaid: !type.isAccessibilitySize)
    } inside: {
      PartsLaid(parts: Array(paper.parts.prefix(at)))
      if !days.isEmpty { TripDays(days: days).padding(.top, 6) }
      PartsLaid(parts: Array(rest.dropFirst(at)))
      if paper.hasMore { NewerLine() }
    }
  }
}

private struct TripDay: Identifiable {
  let id: String
  let list: ListPart
  var sky: String?
}

private struct TripHero: View {
  let paper: Paper
  let isSaid: Bool
  @State private var isIn = false
  @Environment(\.accessibilityReduceMotion) private var still

  /// (whoever’s coming is over its name here, so it’s only its colour and its glyph, or its picture, that’s asked for)
  private var ground: Hero {
    var it = Hero(sort: .trip, glyph: paper.hero?.glyph ?? "trip")
    it.pic = paper.hero?.pic
    return it
  }
  private var faces: [Face] { Array((paper.hero?.faces ?? []).prefix(5)) }

  var body: some View {
    ZStack(alignment: .bottomLeading) {
      HeroView(ground).accessibilityHidden(true)
      LinearGradient(colors: [Color.clear, Color.black.opacity(0.42)], startPoint: .center, endPoint: .bottom)
      VStack(alignment: .leading, spacing: 5) {
        if !faces.isEmpty { people.padding(.bottom, 6).accessibilityHidden(true) }
        if isSaid {
          Text(paper.title).font(.largeTitle.weight(.bold)).tracking(-0.7).lineLimit(3).minimumScaleFactor(0.7).accessibilityAddTraits(.isHeader)
          if let says = paper.says { Text(says).font(.body.weight(.medium)).lineLimit(3) }
        }
      }
      .foregroundStyle(Color.white)
      .shadow(color: .black.opacity(0.35), radius: 8, y: 1)
      .multilineTextAlignment(.leading)
      .padding(.horizontal, 20)
      .padding(.bottom, 20)
    }
    .onAppear { withAnimation(still ? nil : .spring(response: 0.6, dampingFraction: 0.7).delay(0.1)) { isIn = true } }
  }

  private var people: some View {
    HStack(spacing: -12) {
      ForEach(Array(faces.enumerated()), id: \.element.id) { n, face in
        FaceView(face, size: 52)
          .overlay { Circle().strokeBorder(Color.white.opacity(0.85), lineWidth: 2.5) }
          .offset(x: isIn || still ? 0 : -16 * CGFloat(n))
          .zIndex(Double(5 - n))
      }
    }
  }
}

/// Each day a stop on one line, which draws itself down the page the first time it’s seen.
private struct TripDays: View {
  let days: [TripDay]
  @State private var isIn = false
  @Environment(\.accessibilityReduceMotion) private var still

  private static let rail: CGFloat = 26
  /// How far down its heading the middle of a day’s dot is.
  @ScaledMetric(relativeTo: .title3) private var dot: CGFloat = 13

  var body: some View {
    VStack(alignment: .leading, spacing: 22) {
      ForEach(days) { day in
        VStack(alignment: .leading, spacing: 10) {
          heading(day)
          VStack(spacing: 0) { ListRows(part: ListPart(rows: day.list.rows, end: day.list.end)) }
            .clipShape(RoundedRectangle(cornerRadius: 24, style: .continuous))
            .card(24)
        }
        .padding(.leading, Self.rail)
        .overlay(alignment: .topLeading) {
          Circle().fill(Glow.of(.trip).0).frame(width: 13, height: 13).overlay { Circle().strokeBorder(Room.ground, lineWidth: 2.5).padding(-2.5) }.offset(x: 2, y: dot - 6.5).accessibilityHidden(true)
        }
      }
    }
    .background(alignment: .topLeading) {
      Capsule().fill(LinearGradient(colors: [Glow.of(.trip).0, Glow.of(.trip).0.opacity(0.25)], startPoint: .top, endPoint: .bottom))
        .frame(width: 3)
        .padding(.top, dot)
        .offset(x: 7)
        .scaleEffect(y: isIn || still ? 1 : 0, anchor: .top)
        .accessibilityHidden(true)
    }
    .onAppear { withAnimation(still ? nil : .easeOut(duration: 0.45).delay(0.1)) { isIn = true } }
  }

  private func heading(_ day: TripDay) -> some View {
    VStack(alignment: .leading, spacing: 1) {
      Text(day.list.title ?? "").font(.title3.weight(.bold)).tracking(-0.3).foregroundStyle(Ink.main).accessibilityAddTraits(.isHeader)
      if let sky = day.sky { Text(sky).font(.subheadline).foregroundStyle(Ink.soft) }
    }
    .fixedSize(horizontal: false, vertical: true)
    .padding(.leading, 4)
  }
}
