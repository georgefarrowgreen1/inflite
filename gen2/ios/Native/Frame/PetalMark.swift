import SwiftUI

/// InFlite’s own mark: four petals round a middle. All in one colour, whatever it’s given.
struct PetalMark: Shape {
  func path(in rect: CGRect) -> Path {
    let size = min(rect.width, rect.height), k = size / 624
    let mid = CGPoint(x: rect.midX, y: rect.midY)
    let petal = Path(roundedRect: CGRect(x: -82 * k, y: -372 * k, width: 164 * k, height: 312 * k), cornerRadius: 82 * k)
    var all = Path()
    for turn in [45.0, 135, 225, 315] {
      all.addPath(petal, transform: CGAffineTransform(translationX: mid.x, y: mid.y).rotated(by: turn * .pi / 180))
    }
    // (a little room between the petals and the middle)
    let gap = 126 * k, dot = 104 * k
    var its = all.subtracting(Path(ellipseIn: CGRect(x: mid.x - gap, y: mid.y - gap, width: gap * 2, height: gap * 2)))
    its.addEllipse(in: CGRect(x: mid.x - dot, y: mid.y - dot, width: dot * 2, height: dot * 2))
    return its
  }
}
