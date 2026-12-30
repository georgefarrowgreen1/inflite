import SwiftUI

/// Days to come, each with its date large before it.
struct KitDates: View {
  let part: DatesBit

  var body: some View {
    VStack(alignment: .leading, spacing: 10) {
      if let title = part.title { PartTitle(title: title) }
      VStack(spacing: 0) {
        ForEach(Array(part.rows.enumerated()), id: \.element.id) { n, row in
          if n > 0 { RowLine(lead: DateRow.lead) }
          DateRow(row: row)
        }
      }
      .clipShape(RoundedRectangle(cornerRadius: 26, style: .continuous))
      .card()
    }
  }
}

private struct DateRow: View {
  let row: DatesBit.One
  static let lead: CGFloat = 46
  @Environment(Native.self) private var native

  var body: some View {
    Button { native.open(row.href) } label: {
      HStack(spacing: RowView.gap) {
        VStack(spacing: -2) {
          Text(row.day).font(.title2.weight(.bold)).monospacedDigit().foregroundStyle(Ink.main)
          Text(row.month).font(.caption.weight(.medium)).foregroundStyle(Ink.soft)
        }
        .lineLimit(1)
        .frame(minWidth: Self.lead)
        VStack(alignment: .leading, spacing: 1) {
          Text(row.title).font(.body.weight(.semibold)).tracking(-0.2).foregroundStyle(Ink.main)
          if let detail = row.detail { Text(detail).font(.subheadline).foregroundStyle(Ink.soft) }
        }
        .multilineTextAlignment(.leading)
        .fixedSize(horizontal: false, vertical: true)
        .frame(maxWidth: .infinity, alignment: .leading)
        Glyph("next", size: 15).foregroundStyle(Ink.soft).opacity(0.7)
      }
      .padding(.horizontal, Room.card)
      .padding(.vertical, 11)
      .frame(minHeight: 64)
      .contentShape(Rectangle())
    }
    .buttonStyle(Pressing(small: 0.985))
    .grows(row.href)
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(row.says)
    .accessibilityValue(row.detail ?? "")
    .accessibilityAddTraits(.isButton)
    .accessibilityAction { native.open(row.href) }
  }
}

/// A few figures straight on the page, large, with a word under each: beside each other where they fit.
struct KitFigures: View {
  let items: [FiguresPart.Item]

  var body: some View {
    ViewThatFits(in: .horizontal) {
      HStack(alignment: .top, spacing: 34) { each }
      HStack(alignment: .top, spacing: 18) { each }
      VStack(alignment: .leading, spacing: 12) { each }
    }
    .frame(maxWidth: .infinity, alignment: .leading)
    .padding(.horizontal, 4)
    .padding(.top, 8)
    .padding(.bottom, 6)
  }

  private var each: some View {
    ForEach(Array(items.enumerated()), id: \.offset) { _, item in
      VStack(alignment: .leading, spacing: 0) {
        Text(item.value).font(.title.weight(.bold)).tracking(-0.6).monospacedDigit().foregroundStyle(Ink.main)
        Text(item.label).font(.subheadline).foregroundStyle(Ink.soft)
      }
      .lineLimit(1)
      .accessibilityElement(children: .ignore)
      .accessibilityLabel(item.label)
      .accessibilityValue(item.value)
    }
  }
}

/// What’s under a race: its own figures straight on the page, and the rest as it is anywhere.
struct RaceUnder: View {
  let paper: Paper
  private let figures: [FiguresPart.Item]
  private let first: [Part]
  private let rest: [Part]

  init(_ paper: Paper) {
    self.paper = paper
    var figures: [FiguresPart.Item] = [], first: [Part] = [], rest: [Part] = [], isPast = false
    for part in paper.parts {
      if case .kit(.race) = part.what { continue }
      if case .figures(let p) = part.what, part.id == "figures" {
        figures = p.items
        isPast = true
      } else if isPast { rest.append(part) } else { first.append(part) }
    }
    self.figures = figures
    self.first = first
    self.rest = rest
  }

  var body: some View {
    PartsLaid(parts: first)
    if !figures.isEmpty { KitFigures(items: figures) }
    PaperParts(paper: paper, parts: rest)
  }
}

extension Paper {
  /// The race it’s about, where it’s about one.
  var race: RaceBit? {
    for part in parts { if case .kit(.race(let p)) = part.what { return p } }
    return nil
  }
}
