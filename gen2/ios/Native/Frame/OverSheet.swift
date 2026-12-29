import SwiftUI

/// What’s open over a page: a sheet, a question or a menu, as the web page says it. Pulled down it’s shut, there as well.
struct OverSheet: View {
  let paper: Paper
  @State private var tall: CGFloat = 0
  @State private var head: CGFloat = 0
  @EnvironmentObject private var native: Native
  @Environment(\.dynamicTypeSize) private var type

  /// As tall as what’s in it, and never so tall that the page behind is gone.
  private var most: CGFloat { (Screen.window?.bounds.height ?? 800) * 0.88 }
  private var isWhole: Bool { tall + head > most }

  var body: some View {
    VStack(spacing: 0) {
      if !paper.title.isEmpty || paper.menu != true { top }
      ScrollView {
        VStack(alignment: .leading, spacing: 14) {
          PaperParts(paper: paper, parts: paper.parts)
        }
        .padding(.horizontal, Room.side)
        .padding(.top, paper.menu == true && paper.title.isEmpty ? 26 : 6)
        .padding(.bottom, 24)
        .onGeometryChange(for: CGFloat.self) { $0.size.height } action: { tall = $0 }
      }
      .scrollBounceBehavior(.basedOnSize)
      .scrollDismissesKeyboard(.interactively)
    }
    .foregroundStyle(Ink.main)
    .environment(\.paperLook, .plain)
    .environment(\.focusOn, paper.focus)
    .environment(\.isInSheet, true)
    .presentationDetents(tall == 0 ? [.medium] : isWhole || type.isAccessibilitySize ? [.large] : [.height(tall + head)])
    .presentationDragIndicator(.visible)
    .presentationCornerRadius(34)
    .modifier(SheetBack())
  }

  private var top: some View {
    HStack(alignment: .top, spacing: 12) {
      Text(paper.title).font(.title2.weight(.bold)).tracking(-0.4).multilineTextAlignment(.leading).fixedSize(horizontal: false, vertical: true)
        .frame(maxWidth: .infinity, minHeight: Look.tap, alignment: .leading)
        .accessibilityAddTraits(.isHeader)
      Button { native.shut() } label: {
        Glyph("close", size: 18).foregroundStyle(Ink.main).frame(width: Look.tap, height: Look.tap).background(Ink.fill, in: Circle()).contentShape(Circle())
      }
      .buttonStyle(Pressing())
      .accessibilityLabel("Close")
    }
    .padding(.leading, Room.side + 4)
    .padding(.trailing, Room.side)
    .padding(.top, 22)
    .padding(.bottom, 8)
    .onGeometryChange(for: CGFloat.self) { $0.size.height } action: { head = $0 }
  }
}

/// Apple’s own glass, where there is any, and frost where there isn’t.
private struct SheetBack: ViewModifier {
  func body(content: Content) -> some View {
    if #available(iOS 26, *) { content } else { content.presentationBackground(.regularMaterial) }
  }
}
