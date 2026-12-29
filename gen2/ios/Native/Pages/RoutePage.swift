import SwiftUI

/// One route: how it climbs, over the mountain itself, then its figures and the way to begin. What’s on the way and its map are under those.
struct RoutePage: View {
  private let paper: Paper
  private let map: MapPart?
  private let figures: [FiguresPart.Item]
  private let along: [FiguresPart.Item]
  private let first: [Part]
  private let rest: [Part]
  @Environment(\.dynamicTypeSize) private var type
  @Environment(\.verticalSizeClass) private var tall

  init(_ paper: Paper) {
    self.paper = paper
    var map: MapPart?, figures: [FiguresPart.Item] = [], along: [FiguresPart.Item] = [], first: [Part] = [], rest: [Part] = []
    for part in paper.parts {
      switch part.what {
      case .figures(let p) where part.id == "along": along = p.items
      case .figures(let p) where figures.isEmpty && p.items.count <= 3: figures = p.items
      case .map(let p) where map == nil:
        map = p
        rest.append(part)
      // (what’s said before anything else, and what it’s begun with, are on the first screen)
      case .say where figures.isEmpty: first.append(part)
      case .acts where part.id == "go": first.append(part)
      default: rest.append(part)
      }
    }
    self.map = map
    self.figures = figures
    self.along = along
    self.first = first
    self.rest = rest
  }

  /// (nothing’s drawn of hills that nobody knows)
  private var heights: [Double]? {
    guard let heights = map?.heights, heights.count > 1 else { return nil }
    return heights
  }

  var body: some View {
    if paper.look == .full { drawn } else { PaperPage(paper) }
  }

  private var drawn: some View {
    TopScroll(paper: paper) {
      VStack(spacing: 0) {
        PaperHead(title: paper.title, says: paper.says).padding(.top, 14)
        if let heights {
          ClimbView(heights: heights, along: along, says: map?.says ?? paper.title)
            .padding(.top, type.isAccessibilitySize || tall == .compact ? 8 : 40)
        } else if !type.isAccessibilitySize, tall != .compact {
          Color.clear.frame(height: 190)
        }
      }
    } foot: {
      if !figures.isEmpty { FigureStrip(items: figures) }
      ForEach(first) { part in PartView(part) }
      ForEach(rest) { part in
        if case .map(let p) = part.what { MapPartView(p, isQuiet: heights != nil).padding(.top, 10) } else { PartView(part) }
      }
    } rest: {
      PaperParts(paper: paper, parts: [])
    }
  }
}
