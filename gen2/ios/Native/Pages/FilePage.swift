import SwiftUI
import UIKit

/// One file: a sheet of paper on grey, and under it, in a panel of its own, what it goes with and where it’s kept. Where the page is read off the web’s own, it’s
/// laid out as any other is.
struct FilePage: View {
  private let paper: Paper
  private let leaf: Part?
  /// What has to be known first: a notice, or that it’s from before.
  private let first: [Part]
  private let rest: [Part]

  init(_ paper: Paper) {
    self.paper = paper
    let at = paper.parts.firstIndex { if case .kept(.leaf) = $0.what { return true } else { return false } }
    leaf = at.map { paper.parts[$0] }
    first = at.map { Array(paper.parts.prefix($0)) } ?? []
    rest = at.map { Array(paper.parts.dropFirst($0 + 1)) } ?? []
  }

  private static let ground = Color(uiColor: UIColor { $0.userInterfaceStyle == .dark ? UIColor(red: 0.16, green: 0.16, blue: 0.19, alpha: 1) : UIColor(red: 0.863, green: 0.863, blue: 0.894, alpha: 1) })

  var body: some View {
    if let leaf {
      KeptScroll(ground: Self.ground, corner: paper.acts?.count ?? 0) { name } inside: {
        VStack(spacing: 16) {
          PartsLaid(parts: first)
          PartView(leaf)
        }
        .padding(.horizontal, Room.side)
        .padding(.top, 10)
        .padding(.bottom, 14)
        .frame(maxWidth: Room.widest)
        panel
      }
      .environment(\.paperLook, paper.look)
    } else {
      PaperPage(paper)
    }
  }

  private var name: some View {
    Text(paper.title)
      .font(.body.weight(.semibold))
      .foregroundStyle(Ink.main)
      .multilineTextAlignment(.center)
      .lineLimit(2)
      .minimumScaleFactor(0.8)
      .padding(.horizontal, 6)
      .accessibilityAddTraits(.isHeader)
      // (it’s in the bar, which has only so much room, so it shows itself large when it’s held)
      .accessibilityShowsLargeContentViewer { Text(paper.title) }
  }

  private var panel: some View {
    VStack(spacing: Room.between) {
      Capsule().fill(Ink.fill).frame(width: 38, height: 5).padding(.top, 9).padding(.bottom, 6).accessibilityHidden(true)
      PaperParts(paper: paper, parts: rest)
    }
    .padding(.horizontal, Room.side)
    .padding(.bottom, 12)
    .frame(maxWidth: Room.widest)
    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .top)
    // (it goes on down past the foot, however far they pull)
    .background(alignment: .top) {
      UnevenRoundedRectangle(topLeadingRadius: 34, topTrailingRadius: 34, style: .continuous).fill(Room.ground).frame(height: 6000)
    }
  }
}
