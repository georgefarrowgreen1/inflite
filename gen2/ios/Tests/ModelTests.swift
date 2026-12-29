import Metal
import UIKit
import XCTest

/// Astra’s bike and rider, as the app draws them. Pictures of them go in the folder VALLEY_OUT names, where there is one.
final class ModelTests: XCTestCase {
  func testWhereTheyAreSeenFrom() {
    let whole = ModelSums.eye(ModelSums.View("all"), angle: 0, shape: 1)
    XCTAssertEqual(whole.eye.x, 0, accuracy: 1e-9)
    XCTAssertEqual(whole.eye.z, 3.27, accuracy: 1e-9)
    XCTAssertEqual(whole.right.x, 1, accuracy: 1e-9)
    XCTAssertEqual(whole.lens.x, 2.91, accuracy: 1e-9)
    // (a narrow space sees as much from side to side as it can)
    XCTAssertEqual(ModelSums.eye(ModelSums.View("bike"), angle: 0, shape: 0.5).lens.y, 1.55, accuracy: 1e-9)
    XCTAssertEqual(ModelSums.View("all").towards(ModelSums.View("rider"), 1), ModelSums.View("rider"))
  }

  func testTheShortWayRound() {
    XCTAssertEqual(ModelSums.turn(350, 10), 20)
    XCTAssertEqual(ModelSums.turn(10, 350), -20)
    XCTAssertEqual(ModelSums.whole(-30), 330)
    XCTAssertEqual(ModelSums.whole(359.7), 0)
  }

  func testTheyAreDrawn() throws {
    guard let device = MTLCreateSystemDefaultDevice() else { throw XCTSkip("There’s no Metal here.") }
    let renderer = try ModelRenderer.make(device)
    let paper = try JSONDecoder().decode(Paper.self, from: Data(contentsOf: XCTUnwrap(Bundle(for: ModelTests.self).url(forResource: "paper-read-garage", withExtension: "json"))))
    let found: [ModelPart] = paper.parts.compactMap { (p: Part) -> ModelPart? in if case .model(let m) = p.what { return m } else { return nil } }
    let part = try XCTUnwrap(found.first)
    XCTAssertEqual(part.record.count, ModelPlaces.record)
    var seen: [String: Double] = [:]
    for (focus, angle) in [("all", 52.0), ("bike", 90), ("rider", 20), ("fit", 90), ("all", 230)] {
      let d = MTLTextureDescriptor.texture2DDescriptor(pixelFormat: ModelRenderer.format, width: 880, height: 800, mipmapped: false)
      d.usage = [.renderTarget, .shaderRead]
      d.storageMode = .shared
      let picture = try XCTUnwrap(device.makeTexture(descriptor: d))
      renderer.draw(part.record, ModelSums.eye(ModelSums.View(focus), angle: angle, shape: 1.1), rider: focus != "bike", on: picture, waits: true)
      var bytes = [UInt8](repeating: 0, count: 880 * 800 * 4)
      picture.getBytes(&bytes, bytesPerRow: 880 * 4, from: MTLRegionMake2D(0, 0, 880, 800), mipmapLevel: 0)
      let there = stride(from: 3, to: bytes.count, by: 4).filter { bytes[$0] > 200 }.count
      let much = Double(there) / Double(880 * 800)
      seen["\(focus)-\(Int(angle))"] = much
      XCTAssertGreaterThan(much, 0.03, focus)
      XCTAssertLessThan(much, 0.8, focus)
      // (the right way up: its shadow’s under it, not over it)
      var shadow = (sum: 0, many: 0)
      var solid = (sum: 0, many: 0)
      for (i, at) in stride(from: 3, to: bytes.count, by: 4).enumerated() {
        if bytes[at] > 200 { solid = (solid.sum + i / 880, solid.many + 1) } else if bytes[at] > 20 { shadow = (shadow.sum + i / 880, shadow.many + 1) }
      }
      if focus != "rider" { XCTAssertGreaterThan(shadow.sum / max(1, shadow.many), solid.sum / max(1, solid.many) + 40, focus) }
      try keep(bytes, "model-\(focus)-\(Int(angle))")
    }
    // (without the rider there’s less of it)
    XCTAssertNotEqual(seen["all-52"], seen["all-230"])
  }

  private func keep(_ bytes: [UInt8], _ name: String) throws {
    guard let folder = ProcessInfo.processInfo.environment["VALLEY_OUT"] else { return }
    // (over the garage’s own dark, which isn’t the renderer’s to draw)
    var over = bytes
    for i in stride(from: 0, to: over.count, by: 4) {
      let rest = 255 - Int(over[i + 3])
      for (k, dark) in [92, 78, 36].enumerated() { over[i + k] = UInt8(min(255, Int(over[i + k]) + dark * rest / 255)) }
      over[i + 3] = 255
    }
    let space = CGColorSpaceCreateDeviceRGB()
    let info = CGImageAlphaInfo.premultipliedFirst.rawValue | CGBitmapInfo.byteOrder32Little.rawValue
    guard let data = CFDataCreate(nil, over, over.count), let from = CGDataProvider(data: data),
      let image = CGImage(
        width: 880, height: 800, bitsPerComponent: 8, bitsPerPixel: 32, bytesPerRow: 880 * 4, space: space, bitmapInfo: CGBitmapInfo(rawValue: info), provider: from, decode: nil,
        shouldInterpolate: false, intent: .defaultIntent)
    else { return XCTFail(name) }
    try UIImage(cgImage: image).pngData()?.write(to: URL(fileURLWithPath: folder).appendingPathComponent("\(name).png"))
  }
}
