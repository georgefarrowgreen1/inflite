import Foundation
import Metal
import QuartzCore

/// Draws Astra’s bike and rider with Metal, by the engine’s own shader and shapes. Made off the main thread and used on it. It only draws when
/// something’s changed: there’s nothing here that moves by itself.
final class ModelRenderer {
  enum Wrong: Error { case none(String) }

  private struct Mesh {
    let points: MTLBuffer
    let count: Int
    let corners: MTLBuffer?
    let corner: Int
  }
  private let device: MTLDevice
  private let queue: MTLCommandQueue
  /// The shadow, the bike and the rider.
  private let shaders: [MTLRenderPipelineState]
  private let meshes: [Mesh]
  private let solid: MTLDepthStencilState
  private let over: MTLDepthStencilState
  private let scene: [UInt8]
  private let plain: MTLTexture
  private let open: MTLTexture
  private let sampler: MTLSamplerState
  private let compare: MTLSamplerState

  private var colour: MTLTexture?
  private var depth: MTLTexture?

  static let format = MTLPixelFormat.bgra8Unorm
  private static let samples = 4

  /// All of it, or an error: never on the main thread, as it reads the shapes and builds the shaders.
  static func make(_ device: MTLDevice? = MTLCreateSystemDefaultDevice()) throws -> ModelRenderer {
    guard let device else { throw Wrong.none("no Metal") }
    let bundle = Bundle(for: ModelRenderer.self)
    guard let url = bundle.url(forResource: "astra-model", withExtension: "bin") else { throw Wrong.none("shapes") }
    let file = try ValleyGround.unpacked(try Data(contentsOf: url, options: .mappedIfSafe), ModelPlaces.file)
    return try ModelRenderer(device, try device.makeDefaultLibrary(bundle: bundle), file)
  }

  private init(_ device: MTLDevice, _ library: MTLLibrary, _ file: [UInt8]) throws {
    guard let queue = device.makeCommandQueue(), let its = ModelSums.shapes(file), its.scene.count == ModelPlaces.scene else { throw Wrong.none("shapes") }
    self.device = device
    self.queue = queue
    queue.label = "Model"
    scene = Array(file[its.scene])

    func buffer(_ range: Range<Int>) throws -> MTLBuffer {
      let made: MTLBuffer? = file.withUnsafeBytes { raw in raw.baseAddress.flatMap { device.makeBuffer(bytes: $0 + range.lowerBound, length: range.count, options: .storageModeShared) } }
      guard let made else { throw Wrong.none("buffer") }
      return made
    }
    meshes = try its.shapes.map { (s: ModelSums.Shape) -> Mesh in
      Mesh(
        points: try buffer(s.points), count: s.points.count / ModelSums.stride, corners: s.corners.isEmpty ? nil : try buffer(s.corners), corner: s.corners.count / 2)
    }

    let points = MTLVertexDescriptor()
    for i in 0..<4 {
      points.attributes[i].format = .float3
      points.attributes[i].offset = i * 12
      points.attributes[i].bufferIndex = 0
    }
    points.layouts[0].stride = ModelSums.stride
    shaders = try (0..<3).map { (i: Int) -> MTLRenderPipelineState in
      let which = MTLFunctionConstantValues()
      var actor = Int32(i)
      var many: Int32 = i == 0 ? 0 : 1
      which.setConstantValue(&actor, type: .int, index: 0)
      which.setConstantValue(&many, type: .int, index: 1)
      let d = MTLRenderPipelineDescriptor()
      d.vertexFunction = try library.makeFunction(name: "model_vertex_main", constantValues: which)
      d.fragmentFunction = try library.makeFunction(name: "model_fragment_main", constantValues: which)
      d.vertexDescriptor = points
      d.rasterSampleCount = Self.samples
      d.depthAttachmentPixelFormat = .depth32Float
      if let c = d.colorAttachments[0] {
        c.pixelFormat = Self.format
        if i == 0 {
          c.isBlendingEnabled = true
          c.sourceRGBBlendFactor = .sourceAlpha
          c.destinationRGBBlendFactor = .oneMinusSourceAlpha
          c.sourceAlphaBlendFactor = .one
          c.destinationAlphaBlendFactor = .oneMinusSourceAlpha
        }
      }
      return try device.makeRenderPipelineState(descriptor: d)
    }

    func state(_ write: Bool) throws -> MTLDepthStencilState {
      let d = MTLDepthStencilDescriptor()
      d.depthCompareFunction = .less
      d.isDepthWriteEnabled = write
      guard let s = device.makeDepthStencilState(descriptor: d) else { throw Wrong.none("depth") }
      return s
    }
    solid = try state(true)
    over = try state(false)

    // Out on the road there’s grain on the tar, a forest behind and shade under things. Here there’s none of it.
    func spot(_ format: MTLPixelFormat, _ bytes: [UInt8]) throws -> MTLTexture {
      let d = MTLTextureDescriptor.texture2DDescriptor(pixelFormat: format, width: 1, height: 1, mipmapped: false)
      d.usage = .shaderRead
      guard let t = device.makeTexture(descriptor: d) else { throw Wrong.none("texture") }
      t.replace(region: MTLRegionMake2D(0, 0, 1, 1), mipmapLevel: 0, withBytes: bytes, bytesPerRow: 4)
      return t
    }
    plain = try spot(.rgba8Unorm, [78, 128, 128, 128])
    // (a depth can’t be written from here: it’s cleared to as far as can be)
    let far = MTLTextureDescriptor.texture2DDescriptor(pixelFormat: .depth32Float, width: 1, height: 1, mipmapped: false)
    far.usage = [.shaderRead, .renderTarget]
    far.storageMode = .private
    guard let made = device.makeTexture(descriptor: far), let buffer = queue.makeCommandBuffer() else { throw Wrong.none("texture") }
    open = made
    let pass = MTLRenderPassDescriptor()
    pass.depthAttachment.texture = made
    pass.depthAttachment.loadAction = .clear
    pass.depthAttachment.storeAction = .store
    pass.depthAttachment.clearDepth = 1
    buffer.makeRenderCommandEncoder(descriptor: pass)?.endEncoding()
    buffer.commit()
    // (iOS refuses it if the app’s been left just then, and it’d all be in shade: it’s made again when it’s next wanted)
    buffer.waitUntilCompleted()
    guard buffer.status == .completed else { throw Wrong.none("texture") }

    let s = MTLSamplerDescriptor()
    s.minFilter = .linear
    s.magFilter = .linear
    guard let sampler = device.makeSamplerState(descriptor: s) else { throw Wrong.none("sampler") }
    s.compareFunction = .lessEqual
    guard let compare = device.makeSamplerState(descriptor: s) else { throw Wrong.none("sampler") }
    self.sampler = sampler
    self.compare = compare
  }

  /// One picture, on nothing: what’s behind it shows. `show` is what to do with it as it’s sent. False if there was nothing to send.
  @discardableResult func draw(_ record: Data, _ eye: ModelSums.Eye, rider: Bool, on target: MTLTexture, waits: Bool = false, show: ((MTLCommandBuffer) -> Void)? = nil) -> Bool {
    guard record.count == ModelPlaces.record, let sheets = sheets(target.width, target.height), let buffer = queue.makeCommandBuffer() else { return false }
    let pass = MTLRenderPassDescriptor()
    pass.colorAttachments[0].texture = sheets.colour
    pass.colorAttachments[0].resolveTexture = target
    pass.colorAttachments[0].loadAction = .clear
    pass.colorAttachments[0].storeAction = .multisampleResolve
    pass.colorAttachments[0].clearColor = MTLClearColor(red: 0, green: 0, blue: 0, alpha: 0)
    pass.depthAttachment.texture = sheets.depth
    pass.depthAttachment.loadAction = .clear
    pass.depthAttachment.storeAction = .dontCare
    pass.depthAttachment.clearDepth = 1
    guard let draw = buffer.makeRenderCommandEncoder(descriptor: pass) else { return false }
    var said = scene
    func put(_ at: Int, _ v: ModelSums.V3) { put(at, [Float(v.x), Float(v.y), Float(v.z)]) }
    func put(_ at: Int, _ v: [Float]) { v.withUnsafeBytes { raw in said.replaceSubrange(at..<(at + raw.count), with: raw) } }
    put(ModelPlaces.eye, eye.eye)
    put(ModelPlaces.forward, eye.forward)
    put(ModelPlaces.right, eye.right)
    put(ModelPlaces.up, eye.up)
    put(ModelPlaces.light, eye.light)
    put(ModelPlaces.lens, [Float(eye.lens.x), Float(eye.lens.y)])
    // (a rider’s record and the light are read by both halves, as is how long the record is)
    var size = UInt32(record.count)
    draw.setVertexBytes(said, length: said.count, index: 3)
    draw.setFragmentBytes(said, length: said.count, index: 3)
    record.withUnsafeBytes { raw in
      guard let bytes = raw.baseAddress else { return }
      draw.setVertexBytes(bytes, length: raw.count, index: 2)
      draw.setFragmentBytes(bytes, length: raw.count, index: 2)
    }
    draw.setVertexBytes(&size, length: 4, index: 4)
    draw.setFragmentBytes(&size, length: 4, index: 4)
    draw.setFragmentTextures([plain, plain, plain, open], range: 0..<4)
    draw.setFragmentSamplerStates([sampler, sampler, sampler, compare], range: 0..<4)
    for i in 0..<(rider ? 3 : 2) {
      var its = Draw(actor: Int32(i), opacity: 1, record: 0, many: i == 0 ? 0 : 1)
      draw.setRenderPipelineState(shaders[i])
      draw.setDepthStencilState(i == 0 ? over : solid)
      draw.setVertexBytes(&its, length: 16, index: 1)
      draw.setFragmentBytes(&its, length: 16, index: 1)
      draw.setVertexBuffer(meshes[i].points, offset: 0, index: 0)
      if let corners = meshes[i].corners {
        draw.drawIndexedPrimitives(type: .triangle, indexCount: meshes[i].corner, indexType: .uint16, indexBuffer: corners, indexBufferOffset: 0)
      } else {
        draw.drawPrimitives(type: .triangle, vertexStart: 0, vertexCount: meshes[i].count)
      }
    }
    draw.endEncoding()
    show?(buffer)
    buffer.commit()
    if waits { buffer.waitUntilCompleted() }
    return true
  }

  private struct Draw {
    var actor: Int32
    var opacity: Float
    var record: UInt32
    var many: UInt32
  }

  private func sheets(_ across: Int, _ down: Int) -> (colour: MTLTexture, depth: MTLTexture)? {
    if let colour, let depth, colour.width == across, colour.height == down { return (colour, depth) }
    func sheet(_ format: MTLPixelFormat) -> MTLTexture? {
      let d = MTLTextureDescriptor.texture2DDescriptor(pixelFormat: format, width: across, height: down, mipmapped: false)
      d.textureType = .type2DMultisample
      d.sampleCount = Self.samples
      d.usage = .renderTarget
      // (kept only while it’s drawn, on the chip itself, where it can be)
      #if targetEnvironment(simulator)
      d.storageMode = .private
      #else
      d.storageMode = .memoryless
      #endif
      return device.makeTexture(descriptor: d)
    }
    colour = sheet(Self.format)
    depth = sheet(.depth32Float)
    guard let colour, let depth else { return nil }
    return (colour, depth)
  }
}
