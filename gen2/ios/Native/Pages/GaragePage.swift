import SwiftUI

/// Astra’s garage: their own bike, as large as the page, turned about with a finger and painted as they choose. It’s the engine’s own screen that’s read, so
/// anything there that isn’t known here is still on the page, under these.
struct GaragePage: View {
  private let paper: Paper
  private let its: GarageLaid?

  init(_ paper: Paper) {
    self.paper = paper
    its = GarageLaid(paper.parts)
  }

  var body: some View {
    if let its {
      StudioDark(light: []) {
        StudioFoot { GarageFoot(its: its) }
      } inside: {
        GarageBike(its: its)
        ForEach(its.paints) { part in PartView(part) }
        if let bike = its.bike { StudioChips(part: bike.part, id: bike.id) }
        if let wheels = its.wheels { StudioChips(part: wheels.part, id: wheels.id) }
        if let builds = its.builds { StudioBuilds(title: builds.title, rows: builds.rows) }
        if let figures = its.figures { PartView(figures) }
        PartsLaid(parts: its.rest)
        if let areas = its.areas { PartView(areas).padding(.top, 8) }
        if paper.hasMore { NewerLine() }
      }
    } else { PaperPage(paper) }
  }
}

/// What’s in the garage, each where it goes. With no bike to draw it’s a page like any other.
private struct GarageLaid {
  struct Choice {
    let id: String
    let part: PickPart
  }
  var model: ModelPart
  var modelId: String
  var paints: [Part] = []
  var bike: Choice?
  var wheels: Choice?
  var builds: (title: String, rows: [PaperRow])?
  var figures: Part?
  /// What of it’s looked at, from full to only the bike.
  var focus: Part?
  /// The other screens of setting a ride up.
  var areas: Part?
  /// The bike and kit, or how they sit on it.
  var sides: (id: String, part: ChoosePart)?
  var foot: [Act] = []
  var rest: [Part] = []

  init?(_ parts: [Part]) {
    var found: (id: String, part: ModelPart)?
    for part in parts { if case .model(let p) = part.what { found = (part.id, p) } }
    guard let found else { return nil }
    model = found.part
    modelId = found.id
    var said: String?
    for part in parts {
      let title = said
      said = nil
      switch part.what {
      case .model: break
      case .studio(.paints(let p)) where p.label == "Frame colour": paints.insert(part, at: 0)
      case .studio(.paints(let p)) where p.label == "Jersey": paints.append(part)
      case .pick(let p) where p.label == "Bike": bike = Choice(id: part.id, part: p)
      case .pick(let p) where p.label == "Wheels": wheels = Choice(id: part.id, part: p)
      case .figures where figures == nil: figures = part
      case .choose(let p) where p.label == "Inspect model": focus = part
      case .choose(let p) where p.label == "Ride settings": areas = part
      case .choose(let p) where p.label == "Garage sections": sides = (part.id, p)
      case .acts(let p) where part.id == "foot": foot = p.acts
      case .head where areas != nil && bike == nil && rest.isEmpty: break
      case .say(let p) where p.strong == true:
        said = p.text
        rest.append(part)
      case .list(let p) where builds == nil && title != nil && p.rows.allSatisfy({ $0.press != nil }):
        builds = (title ?? "", p.rows)
        rest.removeLast()
      default: rest.append(part)
      }
    }
  }

  var name: String { bike.flatMap { one in one.part.items.first { $0.id == one.part.on }?.label } ?? "Your bike" }
  /// "Ember, with deep section wheels"
  var says: String {
    var frame: String?
    for part in paints { if case .studio(.paints(let p)) = part.what, p.label == "Frame colour" { frame = p.items.first { $0.id == p.on }?.label } }
    let rolls = wheels.flatMap { one in one.part.items.first { $0.id == one.part.on }?.label.lowercased() }.map { "\($0) wheels" }
    return [frame, rolls].compactMap { $0 }.joined(separator: ", ")
  }
}

/// The bike in the light, with its name over it.
private struct GarageBike: View {
  let its: GarageLaid
  @ScaledMetric(relativeTo: .largeTitle) private var large: CGFloat = 36
  @Environment(\.accessibilityReduceMotion) private var still

  var body: some View {
    VStack(spacing: 0) {
      VStack(spacing: 3) {
        Text(its.name).font(.system(size: large, weight: .bold)).tracking(-1).foregroundStyle(Color.white).accessibilityAddTraits(.isHeader)
        if !its.says.isEmpty { Text(its.says).font(.callout).foregroundStyle(Ink.soft) }
      }
      .multilineTextAlignment(.center)
      .contentTransition(.opacity)
      .animation(.easeInOut(duration: still ? 0.15 : 0.3), value: its.name + its.says)
      .padding(.top, 6)
      // The light spreads past the bike, and would dim its name.
      .zIndex(1)
      ModelPartView(part: its.model, id: its.modelId, isBare: true, tall: 400)
        .background { light }
        .padding(.horizontal, -Room.side)
      if let focus = its.focus { PartView(focus) }
    }
    .frame(maxWidth: .infinity)
  }

  private var light: some View {
    RadialGradient(stops: [.init(color: Glow.hex(0x7a3d10), location: 0), .init(color: Glow.hex(0x2a160b), location: 0.55), .init(color: StudioInk.night.opacity(0), location: 1)], center: UnitPoint(x: 0.5, y: 0.46), startRadius: 0, endRadius: 300)
      .frame(width: 640, height: 620)
      .allowsHitTesting(false)
  }
}

/// What sets off on it, and beside that, how they sit on it or their kit: whichever isn’t showing.
private struct GarageFoot: View {
  let its: GarageLaid
  @Environment(Native.self) private var native

  var body: some View {
    HStack(spacing: 10) {
      ForEach(its.foot) { act in StudioAct(act: named(act), isRound: false) }
      if let other {
        Button { native.press(other.id, value: other.item.id) } label: { StudioActFace(label: other.item.label, glyph: other.glyph, isGo: false, isRound: true) }
          .buttonStyle(Pressing())
          .accessibilityLabel(other.item.label)
      }
    }
  }

  private var other: (id: String, item: ChoosePart.Item, glyph: String)? {
    guard let sides = its.sides, let i = sides.part.items.firstIndex(where: { $0.id != sides.part.on }) else { return nil }
    return (sides.id, sides.part.items[i], i == 0 ? "bike" : "people")
  }
  private func named(_ act: Act) -> Act {
    var act = act
    if act.label == "Ride" { act.label = "Ride this one" }
    return act
  }
}
