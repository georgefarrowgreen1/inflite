// Astra's bike and rider as the iPhone app draws them, made from the engine's own (packages/astra/engine): npm run model
//   ios/Native/Model/Model.metal             its shader, put into Apple's language. That part needs naga (cargo install naga-cli), in NAGA or on the path.
//   ios/Native/Model/ModelPlaces.swift       where each of the scene's values goes
//   ios/Native/Model/Shape/astra-model.bin   the shapes: the shadow, the bike and the rider, and the scene as the garage lights it, packed with raw DEFLATE
// It's kept with the rest, and a test fails when it isn't what this would write (the shader by its source, as naga's not there to ask).
import { spawnSync } from 'node:child_process'; import { createHash } from 'node:crypto'; import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { join } from 'node:path'; import { deflateRawSync } from 'node:zlib';
import { root } from './source.mjs';
import { scene as shader } from '../packages/astra/engine/alpine-wgsl.js';
import { Mesh } from '../packages/astra/engine/alpine-mesh.js';
import { ACTOR_BYTES, bikeGeometry, riderGeometry } from '../packages/astra/engine/alpine-rider.js';

const at = join(root, 'ios/Native/Model');
/** Where each of the shader's Scene is, in bytes. */
export function places() {
  const SIZES = { f32: [4, 4], i32: [4, 4], u32: [4, 4], vec2f: [8, 8], vec3f: [12, 16], vec4f: [16, 16], mat3x3f: [48, 16] }, body = /struct Scene\{([^}]*)\}/.exec(shader.vertex)?.[1]; if (!body) throw new Error('The shader has no Scene'); let on = 0; const out = {};
  for (const [, name, type] of body.replace(/\s/g, '').matchAll(/(\w+):((?:array<[^>]*>)|\w+),/g)) { const many = /^array<(\w+),(\d+)>$/.exec(type), [size, align] = SIZES[many ? many[1] : type] ?? []; if (!size) throw new Error(`${name} is a ${type}`); on = Math.ceil(on / align) * align; out[name] = on; on += many ? Math.ceil(size / align) * align * Number(many[2]) : size; }
  return { at: out, size: Math.ceil(on / 16) * 16 };
}
const bytesOf = (a) => Buffer.from(a.buffer, a.byteOffset, a.byteLength);
/** The shapes, and the scene's values that never change there: garageView's own (alpine-scene.js). */
export function shapes() {
  const floor = new Mesh(); floor.shadow([0, .04, -.076], [.5, 0, 0], [0, 0, 1.08], .51); for (const z of [.428, -.582]) floor.shadow([0, .04, z], [.132, 0, 0], [0, 0, .24], .85);
  const { at: p, size } = places(), light = new Float32Array(size / 4), put = (name, ...v) => light.set(v, p[name] / 4); put('sky', .16, .39, .58); put('horizon', .6, .68, .75); put('fill', .68, .75, .84); put('beam', .73, .68, .62); put('glow', 1, .88, .71);
  const parts = [], head = new Uint32Array(8); head[0] = size; [floor, bikeGeometry(false, false), riderGeometry(false, false)].forEach((m, i) => { const d = Float32Array.from(m.data), n = Uint16Array.from(m.index ?? []); head[1 + i * 2] = d.length / 12; head[2 + i * 2] = n.length; parts.push(bytesOf(d), bytesOf(n)); });
  return Buffer.concat([bytesOf(head), bytesOf(light), ...parts]);
}
export const sourceOf = () => createHash('sha256').update(shader.vertex).update(shader.fragment).digest('hex').slice(0, 16);
export const placesSwift = () => { const { at: p, size } = places(), named = ['eye', 'forward', 'right', 'up', 'light', 'lens']; return `// Made by tools/model.mjs from Astra's own shader: don't change it here. Run \`npm run model\`.\n\n/// Where the scene’s values are among its bytes, and how long one rider’s record is.\nenum ModelPlaces {\n  /// The file, once it’s opened out.\n  static let file = ${shapes().length}\n  static let scene = ${size}\n  static let record = ${ACTOR_BYTES}\n${named.map((n) => `  static let ${n} = ${p[n]}\n`).join('')}}\n`; };
/** naga's own names things for what it was made for: here each gets its number, and the two halves can be in one file. Which of the three is being drawn is known before it's built, so nothing that's for the others is. */
function metal() {
  const naga = process.env.NAGA || 'naga', dir = mkdtempSync(join(tmpdir(), 'model-')), NUMBERS = { draw: 'buffer(1)', actors: 'buffer(2)', global: 'buffer(3)', _buffer_sizes: 'buffer(4)', grain_t: 'texture(0)', forest_t: 'texture(1)', ridge_t: 'texture(2)', occlusion_t: 'texture(3)', grain_s: 'sampler(0)', forest_s: 'sampler(1)', ridge_s: 'sampler(2)', occlusion_s: 'sampler(3)' };
  try {
    const half = (name) => {
      const from = join(dir, `${name}.wgsl`), to = join(dir, `${name}.metal`); writeFileSync(from, shader[name]); const r = spawnSync(naga, ['--metal-version', '3.0', '--entry-point', 'main', '--compact', from, to], { encoding: 'utf8' }); if (r.status !== 0) throw new Error(r.error ? `There's no naga: ${r.error.message}` : r.stderr);
      let text = readFileSync(to, 'utf8').replace(/([&\s])(\w+) \[\[user\(fake0\)\]\]/g, (_, lead, n) => { if (!NUMBERS[n]) throw new Error(`Nothing's said of ${n}`); return `${lead}${n} [[${NUMBERS[n]}]]`; }).replace(/\bdraw\.actor\b/g, 'int(modelActor)').replace(/\bdraw\.instanced\b/g, 'uint(modelInstanced)');
      // (the engine draws upside down, and turns it over as it puts it on the screen. Here it's drawn once, the right way up)
      if (name === 'vertex') { const over = /^ *gl_Position\.y = -\(_e\d+_(?:\d+)?\.y\);\n/gm; if (text.match(over)?.length !== 1) throw new Error("It isn't turned over as it was"); text = text.replace(over, ''); }
      const start = text.search(/^struct _mslBufferSizes/m), entry = text.search(new RegExp(`^${name === 'vertex' ? 'vertex' : 'fragment'} main_Output main_\\(`, 'm')), ins = text.lastIndexOf('struct main_Input', entry); if (start < 0 || entry < 0 || ins < 0) throw new Error(`${name} isn't as it was`);
      return `namespace model_${name} {\n${text.slice(start, entry).trimEnd()}\n}\n${text.slice(entry).replace(/^(vertex|fragment) main_Output main_\(/, `$1 model_${name}::main_Output model_${name}_main(`).replace(/\{\n/, '{\n    using namespace model_' + name + ';\n').replace(/^(, |\s*)(main_Input|constant Draw&|constant Scene&|constant _mslBufferSizes&|device type_\d+ const&)/gm, (_, a, b) => `${a}${b.replace(/(main_Input|Draw|Scene|_mslBufferSizes|type_\d+)/, `model_${name}::$1`)}`)}`;
    };
    return `// Made by tools/model.mjs from Astra's own shader: don't change it here. Run \`npm run model\`.\n// source: ${sourceOf()}\n#include <metal_stdlib>\n#include <simd/simd.h>\n\nusing metal::uint;\n\n// Which of the three it draws: 0 the shadow, 1 the bike, 2 the rider.\nconstant int modelActor [[function_constant(0)]];\nconstant int modelInstanced [[function_constant(1)]];\n\n${half('vertex')}\n${half('fragment')}`;
  } finally { rmSync(dir, { recursive: true, force: true }); }
}
if (import.meta.main) {
  const bin = deflateRawSync(shapes(), { level: 9 }); writeFileSync(join(at, 'Shape/astra-model.bin'), bin); writeFileSync(join(at, 'ModelPlaces.swift'), placesSwift()); const m = metal(); writeFileSync(join(at, 'Model.metal'), m);
  console.log(`ios/Native/Model: the shapes are ${Math.round(bin.length / 1024)} KB, the shader ${Math.round(m.length / 1024)} KB.`);
}
