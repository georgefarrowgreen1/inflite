import SwiftUI
import UIKit

/// What’s over the map: two pictures of the rain, one going into the other; the place it’s for; which way the rain’s going; and the other places they keep.
final class RainOver: UIView {
  var laid: () -> Void = {}
  var pressed: (String) -> Void = { _ in }

  private let a = CALayer(), b = CALayer()
  private let way = CAShapeLayer(), halo = CALayer(), dot = CALayer()
  private let name = UILabel()
  private var others: [RainPlaceButton] = []
  private var pics: [UIImage?] = []
  private var shown: RainSums.Two?

  /// As strong as the web’s map has it.
  private static let strong: Float = 0.8

  init() {
    super.init(frame: .zero)
    backgroundColor = .clear
    for its in [a, b] {
      its.contentsGravity = .resize
      its.magnificationFilter = .linear
      its.opacity = 0
      layer.addSublayer(its)
    }
    way.fillColor = nil
    way.strokeColor = UIColor.white.withAlphaComponent(0.92).cgColor
    way.lineWidth = 4
    way.lineCap = .round
    way.lineJoin = .round
    way.path = Self.arrow
    way.isHidden = true
    way.bounds = CGRect(x: 0, y: 0, width: 1, height: 1)
    halo.bounds = CGRect(x: 0, y: 0, width: 46, height: 46)
    halo.cornerRadius = 23
    halo.backgroundColor = UIColor(Glow.accent).withAlphaComponent(0.26).cgColor
    dot.bounds = CGRect(x: 0, y: 0, width: 20, height: 20)
    dot.cornerRadius = 10
    dot.borderWidth = 3
    dot.borderColor = UIColor.white.cgColor
    dot.backgroundColor = UIColor(Glow.hex(0xffad55)).cgColor
    for its in [way, halo, dot] { layer.addSublayer(its) }
    name.font = Self.font(nil)
    name.adjustsFontForContentSizeCategory = true
    name.textColor = .white
    Self.shade(name.layer)
    addSubview(name)
    // (it’s as wide as its words were, so it’s measured again when they’re made larger while it’s open)
    registerForTraitChanges([UITraitPreferredContentSizeCategory.self]) { (its: RainOver, _: UITraitCollection) in
      its.name.font = Self.font(its.traitCollection)
      its.name.sizeToFit()
      its.setNeedsLayout()
    }
  }
  required init?(coder: NSCoder) { nil }

  private static func font(_ traits: UITraitCollection?) -> UIFont {
    UIFontMetrics(forTextStyle: .footnote).scaledFont(for: .systemFont(ofSize: 13, weight: .semibold), maximumPointSize: 22, compatibleWith: traits)
  }

  /// Pointing to the right and ending at the place, with a little of a bend to it.
  private static let arrow: CGPath = {
    let path = UIBezierPath()
    path.move(to: CGPoint(x: -112, y: -16))
    path.addQuadCurve(to: CGPoint(x: -34, y: 0), controlPoint: CGPoint(x: -72, y: -20))
    path.move(to: CGPoint(x: -50, y: -13))
    path.addLine(to: CGPoint(x: -34, y: 0))
    path.addLine(to: CGPoint(x: -52, y: 9))
    return path.cgPath
  }()
  static func shade(_ layer: CALayer) {
    layer.shadowColor = UIColor.black.cgColor
    layer.shadowOpacity = 0.75
    layer.shadowRadius = 3
    layer.shadowOffset = .zero
  }

  override func layoutSubviews() {
    super.layoutSubviews()
    laid()
  }
  /// The map’s own, but for a place that’s pressed.
  override func hitTest(_ point: CGPoint, with event: UIEvent?) -> UIView? {
    let hit = super.hitTest(point, with: event)
    return hit is RainPlaceButton ? hit : nil
  }

  func name(_ rain: RainBit) {
    name.text = rain.place
    name.sizeToFit()
    for its in others { its.removeFromSuperview() }
    others = rain.others.map { place in
      let its = RainPlaceButton(place.name)
      its.addAction(UIAction { [weak self] _ in self?.pressed(place.href) }, for: .touchUpInside)
      addSubview(its)
      return its
    }
  }

  func lay(_ box: CGRect?, here: CGPoint, blows: Double?, others at: [CGPoint], foot: CGFloat) {
    quietly {
      if let box {
        a.frame = box
        b.frame = box
      }
      a.isHidden = box == nil
      b.isHidden = box == nil
      halo.position = here
      dot.position = here
      way.position = here
      way.isHidden = blows == nil
      if let blows { way.setAffineTransform(CGAffineTransform(rotationAngle: CGFloat((blows - 90) * .pi / 180))) }
    }
    name.center = CGPoint(x: here.x, y: here.y + 30)
    // (one that would be on top of here, or under the foot, waits until there’s room)
    for (its, p) in zip(others, at) {
      its.center = p
      its.isHidden = hypot(p.x - here.x, p.y - here.y) < 44 || p.y > bounds.height - foot || !bounds.contains(p)
    }
  }

  func show(_ now: [UIImage?], at: Double) {
    if now.count != pics.count || zip(now, pics).contains(where: { $0 !== $1 }) {
      pics = now
      shown = nil
    }
    let two = RainSums.two(at, has: pics.map { $0 != nil })
    guard two != shown || two == nil else { return }
    quietly {
      if let two {
        if shown?.a != two.a { a.contents = pics[two.a]?.cgImage }
        if shown?.b != two.b { b.contents = pics[two.b]?.cgImage }
        a.opacity = Self.strong * Float(two.ofA)
        b.opacity = Self.strong * Float(two.ofB)
      } else {
        a.opacity = 0
        b.opacity = 0
      }
    }
    shown = two
  }

  /// (a layer moves to a new place by itself, which would leave the rain trailing behind the map)
  private func quietly(_ does: () -> Void) {
    CATransaction.begin()
    CATransaction.setDisableActions(true)
    does()
    CATransaction.commit()
  }
}

/// Another place they keep: a small dot with its name.
private final class RainPlaceButton: UIButton {
  init(_ title: String) {
    super.init(frame: CGRect(x: 0, y: 0, width: 44, height: 44))
    accessibilityLabel = title
    let dot = CALayer(), words = UILabel()
    dot.frame = CGRect(x: 17, y: 17, width: 10, height: 10)
    dot.cornerRadius = 5
    dot.borderWidth = 2
    dot.borderColor = UIColor.white.cgColor
    dot.backgroundColor = UIColor(Glow.lake).cgColor
    layer.addSublayer(dot)
    words.text = title
    words.font = .systemFont(ofSize: 12, weight: .medium)
    words.textColor = UIColor.white.withAlphaComponent(0.9)
    words.sizeToFit()
    words.center = CGPoint(x: 22, y: 38)
    RainOver.shade(words.layer)
    addSubview(words)
  }
  required init?(coder: NSCoder) { nil }
}
