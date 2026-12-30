import SwiftUI

/// Their bikes, swiped between: each rolls off as the next rolls in, its wheels turning as far as it’s gone.
struct GarageStage: View {
  let bikes: [GarageBit.Bike]
  @Binding var on: String
  @State private var pull: CGFloat = 0
  @State private var wide: CGFloat = 362
  /// How far off it still is, coming in for the first time: 1, and then 0.
  @State private var away: CGFloat = 1
  @Environment(\.pageShows) private var shows
  @Environment(\.accessibilityReduceMotion) private var still

  private var at: Int { bikes.firstIndex { $0.id == on } ?? 0 }

  var body: some View {
    VStack(spacing: 14) {
      ZStack {
        ForEach(Array(bikes.enumerated()), id: \.element.id) { n, bike in
          // (only it and those beside it: the rest are never seen)
          if abs(n - at) <= 1 { one(bike, n) }
        }
      }
      .frame(maxWidth: .infinity)
      .aspectRatio(BikeView.box.width / BikeView.box.height, contentMode: .fit)
      .onGeometryChange(for: CGFloat.self) { $0.size.width } action: { wide = max(1, $0) }
      .contentShape(Rectangle())
      .gesture(SidePull(right: bikes.count > 1, left: bikes.count > 1) { x in
        pull = CGFloat(GarageSums.held(Double(x), at: at, of: bikes.count))
      } ended: { x in
        let to = GarageSums.next(at, of: bikes.count, pulled: Double(x), wide: Double(wide))
        withAnimation(still ? .easeOut(duration: 0.2) : .spring(response: 0.5, dampingFraction: 0.86)) {
          pull = 0
          if bikes.indices.contains(to) { on = bikes[to].id }
        }
      })
      if bikes.count > 1 { GarageDots(many: bikes.count, at: at) }
    }
    .padding(.vertical, 8)
    .onChange(of: shows, initial: true) { _, now in
      if now, away != 0 { withAnimation(still ? .easeOut(duration: 0.25) : .spring(response: 0.95, dampingFraction: 0.9)) { away = 0 } }
    }
    .sensoryFeedback(.selection, trigger: on)
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(bikes.count > 1 ? "Your bikes" : "Your bike")
    .accessibilityValue(bikes.indices.contains(at) ? "\(bikes[at].name), \(bikes[at].says)" : "")
    .accessibilityAdjustableAction { way in
      let to = way == .increment ? at + 1 : at - 1
      if bikes.indices.contains(to) { on = bikes[to].id }
    }
  }

  private func one(_ bike: GarageBit.Bike, _ n: Int) -> some View {
    let gone: CGFloat = CGFloat(n - at) * (wide + 40) + pull - away * (wide + 40)
    return BikeView(ink: bike.ink, turned: still ? 0 : Double(gone) / (BikeView.wheel * Double(wide / BikeView.box.width)))
      .offset(x: still ? 0 : gone)
      .opacity(still ? (n == at ? Double(1 - away) : 0) : 1)
      .transition(.identity)
  }
}

private struct GarageDots: View {
  let many: Int
  let at: Int

  var body: some View {
    HStack(spacing: 7) {
      ForEach(0..<many, id: \.self) { n in
        Capsule().fill(n == at ? AnyShapeStyle(Ink.main) : AnyShapeStyle(Ink.main.opacity(0.22))).frame(width: n == at ? 20 : 7, height: 7)
      }
    }
    .animation(Animation.small, value: at)
    .frame(height: 10)
  }
}

/// Which bike shows, kept here so that it answers at once, and told to the web page, which has the same one then.
struct GarageHeld<Inside: View>: View {
  let part: GarageBit
  @ViewBuilder let inside: (GarageBit.Bike, Binding<String>) -> Inside
  @State private var on: String
  /// When the web page was last told of one. What it says just after may still be about one before.
  @State private var told: (id: String, at: Date)?
  @Environment(Native.self) private var native

  init(_ part: GarageBit, @ViewBuilder inside: @escaping (GarageBit.Bike, Binding<String>) -> Inside) {
    self.part = part
    self.inside = inside
    _on = State(initialValue: part.on)
  }

  private var held: Binding<String> {
    Binding { on } set: { now in
      guard now != on else { return }
      on = now
      told = (now, Date())
      native.press("bike", value: now)
    }
  }

  var body: some View {
    Group {
      if let bike = part.bikes.first(where: { $0.id == on }) ?? part.bikes.first { inside(bike, held) }
    }
    .onChange(of: part.on) { _, now in
      if let told, told.id != now, Date().timeIntervalSince(told.at) < 2 { return }
      told = nil
      on = now
    }
  }
}

/// The same in a page that’s laid out as any other is: its name under it.
struct GarageCard: View {
  let part: GarageBit

  var body: some View {
    GarageHeld(part) { bike, on in
      GarageStage(bikes: part.bikes, on: on)
      if part.bikes.count > 1 {
        Text(bike.name).font(.title2.weight(.bold)).foregroundStyle(Ink.main)
        Text(bike.says).font(.body).foregroundStyle(Ink.soft)
      }
      PartsLaid(parts: bike.parts)
    }
  }
}
