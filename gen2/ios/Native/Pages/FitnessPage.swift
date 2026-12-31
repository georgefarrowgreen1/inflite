import SwiftUI

/// Their training. It begins with the season as hills, up behind the clock; then what’s next, their week, how they are and what’s beside it.
struct FitnessPage: View {
  private let paper: Paper
  private let hills: HillsPart?
  private let pieces: [Piece]

  /// Parts that are one thing on this page go together.
  private enum Piece: Identifiable {
    case next(NextUp)
    case body(TilesPart)
    case part(Part)

    var id: String {
      switch self {
      case .next: return "next"
      case .body: return "body"
      case .part(let part): return part.id
      }
    }
  }

  init(_ paper: Paper) {
    self.paper = paper
    var hills: HillsPart?, pieces: [Piece] = [], blocks: BlocksPart?, acts: [Act] = []
    let isWhole = paper.look != .full
    if isWhole {
      for part in paper.parts {
        if part.id == "blocks", case .blocks(let p) = part.what { blocks = p }
        if part.id == "today", case .acts(let p) = part.what { acts = p.acts }
      }
    }
    var hasNext = false
    for part in paper.parts {
      if isWhole, hills == nil, case .hills(let p) = part.what { hills = p } else if isWhole, let next = Self.next(part) {
        hasNext = true
        pieces.append(.next(NextUp(title: next.0, row: next.1, blocks: blocks, acts: acts)))
      } else if isWhole, part.id == "body", case .tiles(let p) = part.what { pieces.append(.body(p)) } else { pieces.append(.part(part)) }
    }
    // (they’re on its card already)
    if hasNext { pieces.removeAll { $0.id == "blocks" || $0.id == "today" } }
    self.hills = hills
    self.pieces = pieces
  }

  /// What’s next, where this part is that: one thing, by itself.
  private static func next(_ part: Part) -> (String?, PaperRow)? {
    guard part.id == "what", case .list(let list) = part.what, list.rows.count == 1, let row = list.rows.first, row.acts == nil, row.tick == nil, row.turn == nil else { return nil }
    return (list.title, row)
  }

  private static func land(_ paper: Paper) -> FrontLand? {
    for part in paper.parts { if case .front(.land(let p)) = part.what { return p } }
    return nil
  }

  var body: some View {
    if !paper.fits.isEmpty { FitsPage(paper) } else if let land = Self.land(paper) { FrontPage(paper: paper, land: land) } else if let hills {
      HeroScroll(paper, tall: 440, titled: false) { HillsView(hills, tall: 440, top: 112) } inside: { inside }
        .environment(\.arrows, true)
    } else {
      PageScroll(paper) { inside }
        .environment(\.arrows, true)
    }
  }

  @ViewBuilder private var inside: some View {
    ForEach(pieces) { piece in one(piece) }
    PaperParts(paper: paper, parts: [])
  }

  @ViewBuilder private func one(_ piece: Piece) -> some View {
    switch piece {
    case .next(let next): NextView(next: next)
    case .body(let tiles): BodyTiles(part: tiles)
    case .part(let part):
      if paper.look == .full, let next = Self.next(part) { SessionGlass(row: next.1) } else { PartView(part) }
    }
  }
}

/// The one thing that’s next: what it is, what it’s made of, and what can be done with it.
struct NextUp {
  var title: String?
  var row: PaperRow
  var blocks: BlocksPart?
  var acts: [Act]
}

private struct NextView: View {
  let next: NextUp
  @Environment(Native.self) private var native

  var body: some View {
    VStack(alignment: .leading, spacing: 8) {
      if let title = next.title { PartTitle(title: title) }
      VStack(spacing: 14) {
        if let href = next.row.href {
          Button { native.open(href) } label: { NextLabel(next: next) }
            .buttonStyle(Pressing(small: 0.98))
            .grows(href, corner: 26)
        } else { NextLabel(next: next) }
        if !next.acts.isEmpty { ActsRow(acts: next.acts) }
      }
      .padding(Room.card)
      .environment(\.onCard, true)
      .card()
    }
  }
}

private struct NextLabel: View {
  let next: NextUp
  @Environment(\.dynamicTypeSize) private var type

  var body: some View {
    let row = next.row
    VStack(alignment: .leading, spacing: 14) {
      if let blocks = next.blocks, !blocks.items.isEmpty { BlocksBars(items: blocks.items).accessibilityLabel(blocks.says) }
      let across = type.isAccessibilitySize ? AnyLayout(VStackLayout(alignment: .leading, spacing: 6)) : AnyLayout(HStackLayout(spacing: 13))
      across {
        if next.blocks == nil, let glyph = row.glyph { GlyphTile(glyph, size: 40) }
        VStack(alignment: .leading, spacing: 2) {
          Text(row.title).font(.title3.weight(.semibold)).tracking(-0.2).foregroundStyle(Ink.main)
          if let detail = row.detail { Text(detail).font(.subheadline).foregroundStyle(Ink.soft) }
        }
        .multilineTextAlignment(.leading)
        .fixedSize(horizontal: false, vertical: true)
        .frame(maxWidth: .infinity, alignment: .leading)
        if let end = row.end { Text(end).font(.title3.weight(.semibold)).monospacedDigit().foregroundStyle(Ink.main) }
        if row.href != nil, !type.isAccessibilitySize { Glyph("next", size: 15).foregroundStyle(Ink.soft) }
      }
    }
    .contentShape(Rectangle())
    .accessibilityElement(children: .combine)
  }
}

/// How their body is, a few figures abreast. Their heart beats at its own rate.
private struct BodyTiles: View {
  let part: TilesPart
  @Environment(Native.self) private var native
  @Environment(\.dynamicTypeSize) private var type

  var body: some View {
    let across = type.isAccessibilitySize ? AnyLayout(VStackLayout(spacing: 10)) : AnyLayout(HStackLayout(alignment: .top, spacing: 10))
    VStack(alignment: .leading, spacing: 8) {
      PartTitle(title: "Your body")
      across {
        ForEach(part.items) { tile in
          Button { native.open(tile.href) } label: { BodyTile(tile: tile) }
            .buttonStyle(Pressing())
            .grows(corner: 22)
            .accessibilityLabel(tile.name)
            .accessibilityValue([tile.value, tile.detail].compactMap { $0 }.joined(separator: ", "))
        }
      }
      // (all as tall as the tallest of them)
      .fixedSize(horizontal: false, vertical: true)
    }
  }
}

private struct BodyTile: View {
  let tile: TilesPart.Tile
  @Environment(\.accessibilityReduceMotion) private var still

  var body: some View {
    VStack(alignment: .leading, spacing: 2) {
      if tile.glyph == "heart" { SmallHeart(rate: tile.value.flatMap { Double($0) }).frame(height: 24) } else {
        Glyph(tile.glyph, size: 19).foregroundStyle(Glow.pair(tile.glyph).0).frame(height: 24)
      }
      Text(tile.value ?? "–")
        .font(.title2.weight(.bold))
        .monospacedDigit()
        .lineLimit(1)
        .minimumScaleFactor(0.6)
        .foregroundStyle(Ink.main)
        .contentTransition(still ? .identity : .numericText())
        .animation(still ? nil : Animation.small, value: tile.value)
      Text(tile.name).font(.footnote).foregroundStyle(Ink.soft).multilineTextAlignment(.leading)
      Spacer(minLength: 0)
    }
    .padding(13)
    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
    .card(22)
    .contentShape(RoundedRectangle(cornerRadius: 22, style: .continuous))
  }
}
