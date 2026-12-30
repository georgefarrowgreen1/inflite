import Foundation
import UIKit
import Metal
import QuartzCore

/// Draws the valley with Metal. One for the whole app, made off the main thread and used on it. A picture is: the ground’s shadows (only when
/// the light’s moved), the world the other way up for the lake to show, the world itself, larger than the screen, and that brought down to it.
///
/// Nothing’s made while it draws: what a frame needs is there already, three times over, so one can be written while two are being drawn.
final class ValleyRenderer {
  enum Wrong: Error { case none(String) }

  /// How to draw one picture.
  struct Shot {
    /// The screen’s own pixels.
    var across: Int
    var down: Int
    /// How much of the whole view’s height that is, from its top.
    var part = 1.0
    /// How many times larger it’s drawn, before it’s brought down.
    var scale = 1.5
    /// Whether to trace rays, where this iPhone can.
    var rays = true
  }

  let device: MTLDevice
  let ground: ValleyGround
  let climb: ValleyGround.Way
  /// Whether the ground can be traced: its structure’s built, and so are the shaders that use it.
  var canTrace: Bool { rays != nil }
  /// Whether this chip’s built for it.
  let mayTrace: Bool

  private let queue: MTLCommandQueue
  private let library: MTLLibrary
  private let gate = DispatchSemaphore(value: 3)

  // What’s drawn with
  private struct Pair {
    let world: MTLRenderPipelineState
    let mirror: MTLRenderPipelineState
  }
  private let landShader: Pair
  private let treeShader: Pair
  private let skyShader: Pair
  private let waterShader: MTLRenderPipelineState
  private let wayShader: MTLRenderPipelineState
  private let fallShader: MTLRenderPipelineState
  private let shadowShader: MTLRenderPipelineState
  private let showShader: MTLRenderPipelineState
  private let solid: MTLDepthStencilState
  private let over: MTLDepthStencilState
  private let always: MTLDepthStencilState
  private struct Rays {
    let rock: MTLAccelerationStructure
    let water: MTLRenderPipelineState
    let shadow: MTLRenderPipelineState
  }
  private var rays: Rays?

  // What’s drawn
  private struct Fine {
    let buffer: MTLBuffer
    let count: Int
  }
  private let fine: [Fine]
  private let trees: MTLBuffer
  private let way: MTLBuffer
  private let wayCount: Int
  private let facing: MTLTexture
  private let tint: MTLTexture
  private let heights: MTLTexture
  private let atlas: MTLTexture
  private let grain: MTLTexture
  private let shadow: MTLTexture
  private let traced: MTLTexture
  private static let shadowSide = 1024

  // What each frame says
  private static let slot = 512
  private static let slots = 3
  private let said: MTLBuffer
  private var turn = 0
  /// The squares, nearest first. Kept from one frame to the next, so it’s nearly in order already.
  private var order: [Int]

  // What it’s drawn on
  private struct Sheets {
    let across: Int
    let down: Int
    let colour: MTLTexture
    let depth: MTLTexture
    let flat: MTLTexture
  }
  private var world: Sheets?
  private var mirror: Sheets?
  private let worldPass = MTLRenderPassDescriptor()
  private let mirrorPass = MTLRenderPassDescriptor()
  private let shadowPass = MTLRenderPassDescriptor()
  private let tracedPass = MTLRenderPassDescriptor()
  private let showPass = MTLRenderPassDescriptor()

  // The shadows there are
  private var lit = SIMD4<Int32>(repeating: Int32.min)
  private var counted = 0
  private var tracedShown = 0.0
  private static let enough = 64

  // How the last ones went, from whichever thread Metal says it on
  private let lock = NSLock()
  private var took = 0.0
  private var full = false

  private static let colourFormat = MTLPixelFormat.bgra8Unorm
  private static let depthFormat = MTLPixelFormat.depth32Float
  private static let samples = 4

  // MARK: - Made once

  /// All of it, or an error: never on the main thread, as it reads the ground and builds the shaders.
  static func make(_ device: MTLDevice? = MTLCreateSystemDefaultDevice()) throws -> ValleyRenderer {
    guard let device else { throw Wrong.none("no Metal") }
    // (its own bundle: the app’s, or the tests’)
    let bundle = Bundle(for: ValleyRenderer.self)
    let ground = try ValleyGround.read { bundle.url(forResource: $0, withExtension: "bin") }
    return try ValleyRenderer(device, try device.makeDefaultLibrary(bundle: bundle), ground)
  }

  private init(_ device: MTLDevice, _ library: MTLLibrary, _ ground: ValleyGround) throws {
    guard let queue = device.makeCommandQueue() else { throw Wrong.none("queue") }
    self.device = device
    self.library = library
    self.ground = ground
    self.queue = queue
    queue.label = "Valley"
    let climb = ground.climb()
    self.climb = climb
    mayTrace = device.supportsRaytracing && device.supportsRaytracingFromRender && device.supportsFamily(.apple9)

    // Shaders
    func pair(_ vertex: String, _ fragment: String, leafy: Bool = false) throws -> Pair {
      Pair(
        world: try Self.shader(device, library, vertex, "valley_\(fragment)_f", leafy: leafy),
        mirror: try Self.shader(device, library, vertex, "valley_\(fragment)_mirror_f", leafy: leafy))
    }
    landShader = try pair("valley_ground_v", "ground")
    treeShader = try pair("valley_tree_v", "tree", leafy: true)
    skyShader = try pair("valley_whole_v", "sky")
    waterShader = try Self.shader(device, library, "valley_water_v", "valley_water_f", blend: .over)
    wayShader = try Self.shader(device, library, "valley_way_v", "valley_way_f", blend: .over)
    fallShader = try Self.shader(device, library, "valley_whole_v", "valley_fall_f", blend: .added)
    shadowShader = try Self.shader(device, library, "valley_whole_v", "valley_shadow_f", onto: .r16Float)
    showShader = try Self.shader(device, library, "valley_whole_v", "valley_show_f", onto: Self.colourFormat)
    func depth(_ compare: MTLCompareFunction, _ write: Bool) throws -> MTLDepthStencilState {
      let d = MTLDepthStencilDescriptor()
      d.depthCompareFunction = compare
      d.isDepthWriteEnabled = write
      guard let state = device.makeDepthStencilState(descriptor: d) else { throw Wrong.none("depth") }
      return state
    }
    // (near is 1 and far is 0)
    solid = try depth(.greaterEqual, true)
    over = try depth(.greaterEqual, false)
    always = try depth(.always, false)

    // The ground and what’s on it, put where only the GPU reads it
    guard let loading = queue.makeCommandBuffer(), let blit = loading.makeBlitCommandEncoder() else { throw Wrong.none("loading") }
    func kept<T>(_ a: [T]) throws -> MTLBuffer {
      let size = a.count * MemoryLayout<T>.stride
      let from: MTLBuffer? = a.withUnsafeBytes { bytes in bytes.baseAddress.flatMap { device.makeBuffer(bytes: $0, length: size, options: .storageModeShared) } }
      guard let from, let to = device.makeBuffer(length: size, options: .storageModePrivate) else { throw Wrong.none("buffer") }
      blit.copy(from: from, sourceOffset: 0, to: to, destinationOffset: 0, size: size)
      return to
    }
    func picture<T>(_ a: [T], _ across: Int, _ down: Int, _ format: MTLPixelFormat, every bytes: Int, small: Bool) throws -> MTLTexture {
      let size = a.count * MemoryLayout<T>.stride
      let d = MTLTextureDescriptor.texture2DDescriptor(pixelFormat: format, width: across, height: down, mipmapped: small)
      d.storageMode = .private
      d.usage = .shaderRead
      let from: MTLBuffer? = a.withUnsafeBytes { raw in raw.baseAddress.flatMap { device.makeBuffer(bytes: $0, length: size, options: .storageModeShared) } }
      guard size == across * down * bytes, let from, let to = device.makeTexture(descriptor: d) else { throw Wrong.none("texture") }
      blit.copy(
        from: from, sourceOffset: 0, sourceBytesPerRow: across * bytes, sourceBytesPerImage: size, sourceSize: MTLSize(width: across, height: down, depth: 1), to: to,
        destinationSlice: 0, destinationLevel: 0, destinationOrigin: MTLOrigin(x: 0, y: 0, z: 0))
      if small { blit.generateMipmaps(for: to) }
      return to
    }
    let n = ValleyGround.n
    fine = try [1, 2, 4, 8].map { (every: Int) -> Fine in
      let a = ValleyGround.triangles(every: every)
      return Fine(buffer: try kept(a), count: a.count)
    }
    trees = try kept(ground.trees)
    way = try kept(climb.ribbon)
    wayCount = climb.ribbon.count
    facing = try picture(ground.facing, n, n, .rgba8Unorm, every: 4, small: true)
    heights = try picture(ground.heights, n, n, .r16Unorm, every: 2, small: false)
    atlas = try picture(ground.atlas, ValleyGround.treesAcross, ValleyGround.treesDown, .rgba8Unorm, every: 4, small: true)
    grain = try picture(ValleyGround.noise(), 256, 256, .r8Unorm, every: 1, small: false)
    var four = [UInt8](repeating: 255, count: n * n * 4)
    for i in 0..<(n * n) {
      four[i * 4] = ground.tint[i * 3]
      four[i * 4 + 1] = ground.tint[i * 3 + 1]
      four[i * 4 + 2] = ground.tint[i * 3 + 2]
    }
    tint = try picture(four, n, n, .rgba8Unorm, every: 4, small: true)
    blit.endEncoding()
    loading.commit()

    func shade() throws -> MTLTexture {
      let d = MTLTextureDescriptor.texture2DDescriptor(pixelFormat: .r16Float, width: Self.shadowSide, height: Self.shadowSide, mipmapped: false)
      d.storageMode = .private
      d.usage = [.renderTarget, .shaderRead]
      guard let t = device.makeTexture(descriptor: d) else { throw Wrong.none("shadow") }
      return t
    }
    shadow = try shade()
    traced = try shade()
    guard let said = device.makeBuffer(length: Self.slot * Self.slots * 3, options: [.storageModeShared, .cpuCacheModeWriteCombined]) else { throw Wrong.none("said") }
    self.said = said
    order = Array(ground.squares.indices)
    shadowPass.colorAttachments[0].texture = shadow
    shadowPass.colorAttachments[0].loadAction = .dontCare
    shadowPass.colorAttachments[0].storeAction = .store
    tracedPass.colorAttachments[0].texture = traced
    tracedPass.colorAttachments[0].storeAction = .store
    showPass.colorAttachments[0].loadAction = .dontCare
    showPass.colorAttachments[0].storeAction = .store
  }

  private enum Blend { case none, over, added, kept }

  private static func shader(
    _ device: MTLDevice, _ library: MTLLibrary, _ vertex: String, _ fragment: String, blend: Blend = .none, leafy: Bool = false, onto: MTLPixelFormat? = nil
  ) throws -> MTLRenderPipelineState {
    let d = MTLRenderPipelineDescriptor()
    d.label = fragment
    d.vertexFunction = library.makeFunction(name: vertex)
    d.fragmentFunction = library.makeFunction(name: fragment)
    guard d.vertexFunction != nil, d.fragmentFunction != nil else { throw Wrong.none(fragment) }
    if onto == nil {
      d.rasterSampleCount = samples
      d.depthAttachmentPixelFormat = depthFormat
      d.isAlphaToCoverageEnabled = leafy
    }
    guard let to = d.colorAttachments[0] else { throw Wrong.none(fragment) }
    to.pixelFormat = onto ?? colourFormat
    switch blend {
    case .none: break
    case .over:
      to.isBlendingEnabled = true
      to.sourceRGBBlendFactor = .sourceAlpha
      to.destinationRGBBlendFactor = .oneMinusSourceAlpha
      to.sourceAlphaBlendFactor = .zero
      to.destinationAlphaBlendFactor = .one
    case .added:
      to.isBlendingEnabled = true
      to.sourceRGBBlendFactor = .one
      to.destinationRGBBlendFactor = .oneMinusSourceAlpha
      to.sourceAlphaBlendFactor = .zero
      to.destinationAlphaBlendFactor = .one
    case .kept:
      // (an average of all there’ve been so far: how much of it’s the newest is said with each)
      to.isBlendingEnabled = true
      to.sourceRGBBlendFactor = .blendAlpha
      to.destinationRGBBlendFactor = .oneMinusBlendAlpha
      to.sourceAlphaBlendFactor = .blendAlpha
      to.destinationAlphaBlendFactor = .oneMinusBlendAlpha
    }
    return try device.makeRenderPipelineState(descriptor: d)
  }

  /// Builds what rays are traced through, where the chip’s made for it. Never on the main thread. It says what to do on it once there’s
  /// something; if anything’s missing there’s nothing to do, and all’s drawn as it was.
  func trace() -> (() -> Void)? {
    guard mayTrace else { return nil }
    let built: Rays? = autoreleasepool {
      let made = ground.traced()
      guard
        let spots = made.spots.withUnsafeBytes({ raw in raw.baseAddress.flatMap { device.makeBuffer(bytes: $0, length: raw.count, options: .storageModeShared) } }),
        let corners = made.triangles.withUnsafeBytes({ raw in raw.baseAddress.flatMap { device.makeBuffer(bytes: $0, length: raw.count, options: .storageModeShared) } })
      else { return nil }
      let land = MTLAccelerationStructureTriangleGeometryDescriptor()
      land.vertexBuffer = spots
      land.vertexStride = 12
      land.indexBuffer = corners
      land.indexType = .uint32
      land.triangleCount = made.triangles.count / 3
      let what = MTLPrimitiveAccelerationStructureDescriptor()
      what.geometryDescriptors = [land]
      let sizes = device.accelerationStructureSizes(descriptor: what)
      guard
        let first = device.makeAccelerationStructure(size: sizes.accelerationStructureSize),
        let scratch = device.makeBuffer(length: max(16, sizes.buildScratchBufferSize), options: .storageModePrivate),
        let packed = device.makeBuffer(length: 16, options: .storageModeShared), let building = queue.makeCommandBuffer(),
        let build = building.makeAccelerationStructureCommandEncoder()
      else { return nil }
      build.build(accelerationStructure: first, descriptor: what, scratchBuffer: scratch, scratchBufferOffset: 0)
      build.writeCompactedSize(accelerationStructure: first, buffer: packed, offset: 0)
      build.endEncoding()
      building.commit()
      building.waitUntilCompleted()
      let small = Int(packed.contents().load(as: UInt32.self))
      guard building.status == .completed, small > 0, let rock = device.makeAccelerationStructure(size: small), let packing = queue.makeCommandBuffer(),
        let pack = packing.makeAccelerationStructureCommandEncoder()
      else { return nil }
      pack.copyAndCompact(sourceAccelerationStructure: first, destinationAccelerationStructure: rock)
      pack.endEncoding()
      packing.commit()
      packing.waitUntilCompleted()
      guard packing.status == .completed, let water = try? Self.shader(device, library, "valley_water_v", "valley_water_rays_f", blend: .over),
        let shadow = try? Self.shader(device, library, "valley_whole_v", "valley_shadow_rays_f", blend: .kept, onto: .r16Float)
      else { return nil }
      return Rays(rock: rock, water: water, shadow: shadow)
    }
    guard let built else { return nil }
    return { [self] in rays = built }
  }

  // MARK: - What it’s drawn on

  private func sheets(_ was: Sheets?, _ across: Int, _ down: Int, _ pass: MTLRenderPassDescriptor) -> Sheets? {
    if let was, was.across >= across, was.down >= down { return was }
    let d = MTLTextureDescriptor.texture2DDescriptor(pixelFormat: Self.colourFormat, width: across, height: down, mipmapped: false)
    d.textureType = .type2DMultisample
    d.sampleCount = Self.samples
    d.usage = .renderTarget
    // Only ever in the GPU’s own tiles, which cost no memory. A scene too much for them says so once, and then it has some.
    #if targetEnvironment(simulator)
    d.storageMode = .private
    #else
    d.storageMode = isFull ? .private : .memoryless
    #endif
    let colour = device.makeTexture(descriptor: d)
    d.pixelFormat = Self.depthFormat
    let depth = device.makeTexture(descriptor: d)
    let f = MTLTextureDescriptor.texture2DDescriptor(pixelFormat: Self.colourFormat, width: across, height: down, mipmapped: false)
    f.usage = [.renderTarget, .shaderRead]
    f.storageMode = .private
    guard let colour, let depth, let flat = device.makeTexture(descriptor: f) else { return nil }
    let to = pass.colorAttachments[0]
    to?.texture = colour
    to?.resolveTexture = flat
    to?.loadAction = .clear
    to?.clearColor = MTLClearColor(red: 0, green: 0, blue: 0, alpha: 0)
    to?.storeAction = .multisampleResolve
    pass.depthAttachment.texture = depth
    pass.depthAttachment.loadAction = .clear
    pass.depthAttachment.clearDepth = 0
    pass.depthAttachment.storeAction = .dontCare
    return Sheets(across: across, down: down, colour: colour, depth: depth, flat: flat)
  }

  private var isFull: Bool {
    lock.lock()
    defer { lock.unlock() }
    return full
  }
  /// How long the GPU took over the last picture, in seconds; 0 if there’s been none since this was asked.
  func cost() -> Double {
    lock.lock()
    defer {
      took = 0
      lock.unlock()
    }
    return took
  }
  /// Lets go of what pictures are drawn on, while nobody’s looking.
  func rest() {
    world = nil
    mirror = nil
    for pass in [worldPass, mirrorPass] {
      pass.colorAttachments[0].texture = nil
      pass.colorAttachments[0].resolveTexture = nil
      pass.depthAttachment.texture = nil
    }
  }

  // MARK: - A picture

  /// Draws on a layer. `together` shows it with whatever else changes on the screen just now, and waits for it if it must. `next` has the one after
  /// this got ready too. False if it’s still busy with others, has nothing to draw on yet, or can’t: it’s asked again at the next turn.
  @discardableResult
  func show(_ s: ValleyState, _ shot: Shot, on sheets: ValleySheets, together: Bool = false, next: Bool = false) -> Bool {
    guard gate.wait(timeout: .now()) == .success else { return false }
    guard let drawable = together ? sheets.now() : sheets.take() else {
      gate.signal()
      return false
    }
    guard let buffer = begin(s, shot) else {
      // (nothing that was asked for will be drawn, the shadows with it)
      lit = SIMD4<Int32>(repeating: Int32.min)
      gate.signal()
      return false
    }
    finish(buffer, shot, onto: drawable.texture)
    if together {
      buffer.commit()
      buffer.waitUntilScheduled()
      drawable.present()
    } else {
      buffer.present(drawable)
      buffer.commit()
      if next { sheets.ask() }
    }
    return true
  }

  /// Draws one small picture to keep, without waiting for it: `done` has it on whatever thread the GPU’s finished on. False if it can’t just now.
  func small(_ s: ValleyState, _ shot: Shot, done: @escaping @Sendable (UIImage?) -> Void) -> Bool {
    guard gate.wait(timeout: .now()) == .success else { return false }
    let d = MTLTextureDescriptor.texture2DDescriptor(pixelFormat: Self.colourFormat, width: shot.across, height: shot.down, mipmapped: false)
    d.usage = .renderTarget
    d.storageMode = .shared
    guard let to = device.makeTexture(descriptor: d), let buffer = begin(s, shot) else {
      gate.signal()
      return false
    }
    finish(buffer, shot, onto: to)
    buffer.addCompletedHandler { its in done(its.status == .completed ? Self.image(to) : nil) }
    buffer.commit()
    return true
  }
  private static func image(_ from: MTLTexture) -> UIImage? {
    let row = from.width * 4
    var bytes = Data(count: row * from.height)
    bytes.withUnsafeMutableBytes { raw in
      if let base = raw.baseAddress { from.getBytes(base, bytesPerRow: row, from: MTLRegionMake2D(0, 0, from.width, from.height), mipmapLevel: 0) }
    }
    guard let given = CGDataProvider(data: bytes as CFData), let space = CGColorSpace(name: CGColorSpace.sRGB) else { return nil }
    let kind = CGBitmapInfo(rawValue: CGImageAlphaInfo.noneSkipFirst.rawValue | CGBitmapInfo.byteOrder32Little.rawValue)
    return CGImage(width: from.width, height: from.height, bitsPerComponent: 8, bitsPerPixel: 32, bytesPerRow: row, space: space, bitmapInfo: kind, provider: given, decode: nil, shouldInterpolate: true, intent: .defaultIntent)
      .map { UIImage(cgImage: $0) }
  }

  /// Draws a picture to keep: blue, green, red and nothing for each pixel, from the top. For the tests; it waits. `times` lets traced shadows settle.
  func picture(_ s: ValleyState, _ shot: Shot, times: Int = 1) -> [UInt8]? {
    let d = MTLTextureDescriptor.texture2DDescriptor(pixelFormat: Self.colourFormat, width: shot.across, height: shot.down, mipmapped: false)
    d.usage = .renderTarget
    d.storageMode = .shared
    guard let to = device.makeTexture(descriptor: d) else { return nil }
    for _ in 0..<max(1, times) {
      gate.wait()
      guard let buffer = begin(s, shot) else {
        gate.signal()
        return nil
      }
      finish(buffer, shot, onto: to)
      buffer.commit()
      buffer.waitUntilCompleted()
      guard buffer.status == .completed else { return nil }
    }
    var out = [UInt8](repeating: 0, count: shot.across * shot.down * 4)
    out.withUnsafeMutableBytes { raw in
      if let base = raw.baseAddress { to.getBytes(base, bytesPerRow: shot.across * 4, from: MTLRegionMake2D(0, 0, shot.across, shot.down), mipmapLevel: 0) }
    }
    return out
  }

  /// All of a picture but bringing it down to the screen. Holds one of the three until the GPU’s done with it.
  private func begin(_ s: ValleyState, _ shot: Shot) -> MTLCommandBuffer? {
    let wide = max(8, Int((Double(shot.across) * shot.scale).rounded()))
    let tall = max(8, Int((Double(shot.down) * shot.scale).rounded()))
    let w = sheets(world, wide, tall, worldPass)
    let m = sheets(mirror, max(8, shot.across), max(8, shot.down), mirrorPass)
    world = w
    mirror = m
    guard w != nil, let m, let buffer = queue.makeCommandBuffer() else { return nil }

    let tracing = shot.rays ? rays : nil
    let light = SceneSums.light(s)
    let frame = SceneSums.Frame(aspect: Double(shot.across) / max(1, Double(shot.down) / shot.part), part: shot.part)
    let place: SIMD4<Double> = SIMD4<Double>(light.towards, s.level) * 1000
    let key = SIMD4<Int32>(Int32(place.x.rounded()), Int32(place.y.rounded()), Int32(place.z.rounded()), Int32(place.w.rounded()))
    let moved = key != lit
    lit = key
    // (while the light moves, or without rays, the shadows walked over the heights are the ones that show)
    let settled = tracing != nil && !moved && counted >= Self.enough
    tracedShown = min(1, max(0, tracedShown + (settled ? 0.06 : -0.2)))
    if moved { counted = 0 }

    var one = SceneSums.uniforms(s, light, frame: frame, across: wide, down: tall)
    var two = SceneSums.uniforms(s, light, frame: frame, across: max(8, shot.across), down: max(8, shot.down), mirrored: true)
    let fit = SIMD4<Float>(Float(max(8, shot.across)) / Float(m.across), Float(max(8, shot.down)) / Float(m.down), Float(tracedShown), 0)
    one.fit = fit
    two.fit = fit
    var three = one
    three.size.x = Float(Self.shadowSide)
    three.size.y = Float(Self.shadowSide)
    turn = (turn + 1) % 3
    let base = turn * Self.slots * Self.slot
    said.contents().storeBytes(of: one, toByteOffset: base, as: SceneSums.Uniforms.self)
    said.contents().storeBytes(of: two, toByteOffset: base + Self.slot, as: SceneSums.Uniforms.self)
    said.contents().storeBytes(of: three, toByteOffset: base + 2 * Self.slot, as: SceneSums.Uniforms.self)

    if moved, let e = buffer.makeRenderCommandEncoder(descriptor: shadowPass) {
      e.label = "Shadows"
      e.setRenderPipelineState(shadowShader)
      e.setFragmentBuffer(said, offset: base + 2 * Self.slot, index: 0)
      e.setFragmentTexture(heights, index: 3)
      e.drawPrimitives(type: .triangle, vertexStart: 0, vertexCount: 3)
      e.endEncoding()
    }
    if let tracing, !moved, counted < Self.enough, tracedShown <= 0 {
      tracedPass.colorAttachments[0].loadAction = counted == 0 ? .clear : .load
      if let e = buffer.makeRenderCommandEncoder(descriptor: tracedPass) {
        e.label = "Traced shadows"
        e.setRenderPipelineState(tracing.shadow)
        e.setFragmentBuffer(said, offset: base + 2 * Self.slot, index: 0)
        e.setFragmentTexture(heights, index: 3)
        e.setFragmentAccelerationStructure(tracing.rock, bufferIndex: 2)
        for _ in 0..<2 {
          var which = SIMD4<Float>(Float(counted), 0, 0, 0)
          e.setFragmentBytes(&which, length: MemoryLayout<SIMD4<Float>>.stride, index: 1)
          e.setBlendColor(red: 0, green: 0, blue: 0, alpha: 1 / Float(counted + 1))
          e.drawPrimitives(type: .triangle, vertexStart: 0, vertexCount: 3)
          counted += 1
        }
        e.endEncoding()
      }
    }

    if let e = buffer.makeRenderCommandEncoder(descriptor: mirrorPass) {
      e.label = "Mirrored"
      see(e, max(8, shot.across), max(8, shot.down))
      scene(e, two, base + Self.slot, eye: SIMD3<Float>(two.eye.x, two.eye.y, two.eye.z), mirrored: true)
      e.endEncoding()
    }
    if let e = buffer.makeRenderCommandEncoder(descriptor: worldPass) {
      e.label = "The valley"
      see(e, wide, tall)
      scene(e, one, base, eye: SIMD3<Float>(one.eye.x, one.eye.y, one.eye.z), mirrored: false)

      e.setDepthStencilState(over)
      e.setFragmentTexture(m.flat, index: 5)
      if let tracing {
        e.setRenderPipelineState(tracing.water)
        e.setFragmentAccelerationStructure(tracing.rock, bufferIndex: 2)
      } else {
        e.setRenderPipelineState(waterShader)
      }
      e.drawPrimitives(type: .triangleStrip, vertexStart: 0, vertexCount: 4)
      if s.reach > 0.001 {
        e.setRenderPipelineState(wayShader)
        e.setVertexBuffer(way, offset: 0, index: 1)
        e.drawPrimitives(type: .triangleStrip, vertexStart: 0, vertexCount: wayCount)
      }
      if Self.falls(s) {
        e.setDepthStencilState(always)
        e.setRenderPipelineState(fallShader)
        e.drawPrimitives(type: .triangle, vertexStart: 0, vertexCount: 3)
      }
      e.endEncoding()
    }
    return buffer
  }

  /// Whether there’s rain or snow in the air, anywhere on it.
  static func falls(_ s: ValleyState) -> Bool {
    if s.rain > 0.01 || s.snow > 0.01 { return true }
    for d in s.week where d.z > 0.01 || d.w > 0.01 { return true }
    return false
  }

  private func see(_ e: MTLRenderCommandEncoder, _ across: Int, _ down: Int) {
    e.setViewport(MTLViewport(originX: 0, originY: 0, width: Double(across), height: Double(down), znear: 0, zfar: 1))
    e.setScissorRect(MTLScissorRect(x: 0, y: 0, width: across, height: down))
  }

  /// The ground, its trees, then the sky behind them.
  private func scene(_ e: MTLRenderCommandEncoder, _ u: SceneSums.Uniforms, _ offset: Int, eye: SIMD3<Float>, mirrored: Bool) {
    e.setVertexBuffer(said, offset: offset, index: 0)
    e.setFragmentBuffer(said, offset: offset, index: 0)
    e.setVertexTexture(heights, index: 3)
    e.setVertexTexture(shadow, index: 1)
    e.setVertexTexture(traced, index: 7)
    e.setFragmentTexture(facing, index: 0)
    e.setFragmentTexture(shadow, index: 1)
    e.setFragmentTexture(tint, index: 2)
    e.setFragmentTexture(heights, index: 3)
    e.setFragmentTexture(atlas, index: 4)
    e.setFragmentTexture(grain, index: 6)
    e.setFragmentTexture(traced, index: 7)
    e.setDepthStencilState(solid)

    // The four sides of what’s seen, as how far inside each a place is.
    let x = SIMD4<Float>(u.vp0.x, u.vp1.x, u.vp2.x, u.vp3.x)
    let y = SIMD4<Float>(u.vp0.y, u.vp1.y, u.vp2.y, u.vp3.y)
    let z = SIMD4<Float>(u.vp0.w, u.vp1.w, u.vp2.w, u.vp3.w)
    let left = Self.side(z + x)
    let right = Self.side(z - x)
    let bottom = Self.side(z + y)
    let top = Self.side(z - y)
    let squares = ground.squares
    func seen(_ q: ValleyGround.Square) -> Bool {
      let p = SIMD4<Float>(q.middle, 1)
      let r = -q.reach
      return Self.dot(left, p) > r && Self.dot(right, p) > r && Self.dot(bottom, p) > r && Self.dot(top, p) > r && Self.dot(z, p) > r
    }
    func off(_ q: ValleyGround.Square) -> Float {
      let d = q.middle - eye
      return (d.x * d.x + d.y * d.y + d.z * d.z).squareRoot() - q.reach
    }

    e.setRenderPipelineState(mirrored ? landShader.mirror : landShader.world)
    for q in squares where seen(q) {
      let part = fine[min(3, (off(q) < 6 ? 0 : 1) + (mirrored ? 1 : 0))]
      var which = SIMD2<Int32>(q.x, q.y)
      e.setVertexBytes(&which, length: MemoryLayout<SIMD2<Int32>>.stride, index: 1)
      e.drawIndexedPrimitives(type: .triangle, indexCount: part.count, indexType: .uint16, indexBuffer: part.buffer, indexBufferOffset: 0)
    }

    // The nearest trees first, so those behind them needn’t be worked out.
    if !mirrored {
      for i in 1..<order.count {
        let it = order[i]
        let far = off(squares[it])
        var j = i
        while j > 0, off(squares[order[j - 1]]) > far {
          order[j] = order[j - 1]
          j -= 1
        }
        order[j] = it
      }
    }
    e.setRenderPipelineState(mirrored ? treeShader.mirror : treeShader.world)
    e.setVertexBuffer(trees, offset: 0, index: 1)
    for i in order {
      let q = squares[i]
      if q.count == 0 || !seen(q) { continue }
      e.drawPrimitives(type: .triangle, vertexStart: 0, vertexCount: 6, instanceCount: q.count, baseInstance: q.first)
    }

    e.setDepthStencilState(over)
    e.setRenderPipelineState(mirrored ? skyShader.mirror : skyShader.world)
    e.drawPrimitives(type: .triangle, vertexStart: 0, vertexCount: 3)
  }

  private static func dot(_ a: SIMD4<Float>, _ b: SIMD4<Float>) -> Float { (a * b).sum() }
  private static func side(_ p: SIMD4<Float>) -> SIMD4<Float> { p / max(1e-6, (p.x * p.x + p.y * p.y + p.z * p.z).squareRoot()) }

  /// Brings it down to the size it’s shown at.
  private func finish(_ buffer: MTLCommandBuffer, _ shot: Shot, onto to: MTLTexture) {
    showPass.colorAttachments[0].texture = to
    if let world, let e = buffer.makeRenderCommandEncoder(descriptor: showPass) {
      e.label = "To the screen"
      let wide = Float(max(8, Int((Double(shot.across) * shot.scale).rounded())))
      let tall = Float(max(8, Int((Double(shot.down) * shot.scale).rounded())))
      let off = Float(max(0, shot.scale - 1) * 0.75)
      var what = SIMD4<Float>(wide / Float(world.across), tall / Float(world.down), off / Float(world.across), off / Float(world.down))
      e.setRenderPipelineState(showShader)
      e.setFragmentBytes(&what, length: MemoryLayout<SIMD4<Float>>.stride, index: 0)
      e.setFragmentTexture(world.flat, index: 0)
      e.drawPrimitives(type: .triangle, vertexStart: 0, vertexCount: 3)
      e.endEncoding()
    }
    showPass.colorAttachments[0].texture = nil
    let gate = self.gate
    buffer.addCompletedHandler { [weak self] done in
      gate.signal()
      guard let self else { return }
      let spent = done.gpuEndTime - done.gpuStartTime
      let code = (done.error as? MTLCommandBufferError)?.code
      self.lock.lock()
      if done.error == nil { self.took = max(self.took, spent) }
      let first = code == .memoryless && !self.full
      if first { self.full = true }
      self.lock.unlock()
      // (what it’s drawn on is made again, with memory of its own)
      if first { DispatchQueue.main.async { self.rest() } }
    }
  }
}
