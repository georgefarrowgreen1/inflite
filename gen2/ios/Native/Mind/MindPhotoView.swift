import SwiftUI
import UIKit

/// What they showed it, whole, with four corners that close in on it.
struct MindPhotoView: View {
  let photo: MindPhoto
  let most: CGFloat
  @State private var isHeld = false
  @Environment(Native.self) private var native
  @Environment(\.accessibilityReduceMotion) private var still

  var body: some View {
    inside
      .frame(maxWidth: .infinity)
      .padding(.horizontal, 44)
      .padding(.vertical, 18)
      .onAppear { withAnimation(still ? .easeOut(duration: 0.3) : .spring(response: 0.7, dampingFraction: 0.72).delay(0.2)) { isHeld = true } }
      .accessibilityElement(children: .ignore)
      .accessibilityLabel(photo.says)
      .accessibilityAddTraits(.isImage)
  }

  private var inside: some View {
    ZStack {
      if let image = native.picture(photo.pic) {
        Image(uiImage: image).resizable().aspectRatio(contentMode: .fit)
      } else { blank }
    }
    .clipShape(RoundedRectangle(cornerRadius: 10, style: .continuous))
    .shadow(color: .black.opacity(0.4), radius: 22, y: 10)
    .frame(maxHeight: most)
    .overlay {
      MindCorners()
        .stroke(MindInks.sun, style: StrokeStyle(lineWidth: 3.5, lineCap: .round, lineJoin: .round))
        .padding(isHeld || still ? -13 : -34)
        .opacity(isHeld ? 1 : 0)
    }
  }

  @ViewBuilder private var blank: some View {
    #if DEBUG
      if Gallery.paper != nil { MindPoster() } else { Color.white.opacity(0.08).aspectRatio(0.75, contentMode: .fit) }
    #else
      Color.white.opacity(0.08).aspectRatio(0.75, contentMode: .fit)
    #endif
  }
}

private struct MindCorners: Shape {
  func path(in rect: CGRect) -> Path {
    let long = min(30, min(rect.width, rect.height) / 3), round = min(14, long / 2)
    return Path { path in
      for (x, y, dx, dy) in [(rect.minX, rect.minY, 1.0, 1.0), (rect.maxX, rect.minY, -1.0, 1.0), (rect.maxX, rect.maxY, -1.0, -1.0), (rect.minX, rect.maxY, 1.0, -1.0)] {
        let across = CGFloat(dx), down = CGFloat(dy)
        path.move(to: CGPoint(x: x, y: y + long * down))
        path.addLine(to: CGPoint(x: x, y: y + round * down))
        path.addQuadCurve(to: CGPoint(x: x + round * across, y: y), control: CGPoint(x: x, y: y))
        path.addLine(to: CGPoint(x: x + long * across, y: y))
      }
    }
  }
}

#if DEBUG
  /// A made-up poster for the pictures of these pages, where nothing’s been photographed.
  private struct MindPoster: View {
    var body: some View {
      ZStack(alignment: .topLeading) {
        LinearGradient(colors: [Glow.hex(0xf6e3c0), Glow.hex(0xf0b98a)], startPoint: .top, endPoint: .bottom)
        MindHills(heights: [0.3, 0.5, 0.86, 0.6, 0.72, 0.94, 0.5, 0.36]).fill(Glow.hex(0x35566b)).frame(height: 150).frame(maxHeight: .infinity, alignment: .bottom)
        MindHills(heights: [0.7, 0.42, 0.3, 0.52, 0.4, 0.3, 0.6, 0.8]).fill(Glow.hex(0x1d3444)).frame(height: 92).frame(maxHeight: .infinity, alignment: .bottom)
        VStack(alignment: .leading, spacing: 4) {
          Text(verbatim: "FELL\nHUNDRED").font(.system(size: 40, weight: .black)).tracking(-1)
          Text(verbatim: "Sunday 16 May, 8 am, Keswick").font(.system(size: 13, weight: .semibold))
          Text(verbatim: "161 km, 2,400 m").font(.system(size: 13, weight: .semibold))
        }
        .foregroundStyle(Glow.hex(0x1d3444))
        .padding(20)
      }
      .aspectRatio(0.75, contentMode: .fit)
    }
  }
#endif
