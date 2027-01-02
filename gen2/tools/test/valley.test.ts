// The iPhone's lake is drawn by Metal (ios/Native/Valley), which only a Mac can build. What can go wrong between it and the Swift that feeds it is looked at here: the bytes each
// says it's given, and that every shader that's asked for is there. What it looks like is tools/valley/look.py's.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs'; import { join } from 'node:path';

const from = (name: string) => readFileSync(join(import.meta.dirname, '../../ios/Native', name), 'utf8'), metal = from('Valley/Valley.metal'), sums = from('Sums/SceneSums.swift'), draws = from('Valley/ValleyRenderer.swift');
const between = (text: string, a: string, b: string) => { const i = text.indexOf(a), j = text.indexOf(b, i); assert.ok(i >= 0 && j > i, a); return text.slice(i + a.length, j); };
/** Each of a shader's own parts: what it's given, and what it does with it. */
const shader = (name: string) => { const i = metal.search(new RegExp(`^(vertex|fragment) \\w+ ${name}\\(`, 'm')); assert.ok(i >= 0, `${name} isn’t in Valley.metal`); const all = metal.slice(i, metal.indexOf('\n}\n', i)), at = all.indexOf(') {\n'); return { kind: all.slice(0, all.indexOf(' ')), given: all.slice(0, at), does: all.slice(at) }; };

test('what Swift gives the drawing is what the drawing takes, member by member', () => {
  const size: Record<string, number> = { float4x4: 64, float4: 16 }, takes: [string, number][] = []; let at = 0;
  for (const [, type, name, count, said] of between(metal, 'struct ValleyIn {\n', '};').matchAll(/^ {2}(\w+) (\w+)(?:\[(\d)\])?; +\/\/ (\d+)/gm)) { assert.equal(at, Number(said), `${name} is at ${at}`); takes.push([name!, at]); at += size[type!]! * Number(count ?? 1); }
  const gives = [...between(sums, 'struct Uniforms {\n', '\n  }\n').matchAll(/^ {4}var (.+)$/gm)].flatMap(([, line]) => [...line!.matchAll(/(\w+) = F4\(/g)].map((m) => m[1]!));
  assert.equal(gives.length * 16, at); assert.equal(takes.length, 18);
  // (a grid, a week and its edges are several of Swift's; `across` is its `right`)
  const swift: Record<string, string> = { vp: 'vp0', across: 'right', wk: 'wk0', ed: 'ed0' }; for (const [name, where] of takes) assert.equal(gives[where / 16], swift[name] ?? name, `${name}, at ${where}`);
  for (const [text, name] of [[metal, 'Valley.metal'], [sums, 'SceneSums.swift']] as const) assert.ok(text.includes(name === 'Valley.metal' ? `byte for byte (${at})` : `pads it: ${at} bytes`), `${name} says another size`);
  assert.ok(at <= Number(/static let slot = (\d+)/.exec(draws)![1]), 'there’s room for it');
});
test('every shader that’s asked for is there, and taken by its own number', () => {
  const plans = [...between(draws, 'static let plans: [Plan] = [', '\n  ]').matchAll(/Plan\(vertex: "(\w+)", fragment: "(\w+)"/g)]; assert.ok(plans.length > 11);
  for (const [, v, f] of [...plans, ...between(draws, 'static let rayPlans: [Plan] = [', '\n  ]').matchAll(/Plan\(vertex: "(\w+)", fragment: "(\w+)"/g)]) { assert.equal(shader(v!).kind, 'vertex'); assert.equal(shader(f!).kind, 'fragment'); }
  const taken = [...draws.matchAll(/built\[(\d+)\]/g)].map((m) => Number(m[1])); assert.deepEqual(taken, plans.map((_, i) => i)); const last = { shadowShader: 'valley_shadow_f', showShader: 'valley_show_f', cloudShader: 'valley_clouds_f' };
  for (const [name, f] of Object.entries(last)) assert.equal(plans[Number(new RegExp(`${name} = built\\[(\\d+)\\]`).exec(draws)![1])]![2], f);
});
test('the clouds’ shadows are of the cloud that’s in the sky, and everything that’s lit asks for them', () => {
  const does = (name: string) => between(metal, `static inline float ${name}(`, '\n}\n').split(') {\n')[1]!;
  const sky = between(metal, 'static float3 sky(', '\n}\n'), cast = shader('valley_clouds_f').does; for (const f of ['drifts(p, u, grain)', 'heaps(p, wa, u)', 'least(']) { assert.ok(sky.includes(f), `the sky’s ${f}`); assert.ok(cast.includes(f), `the shadows’ ${f}`); }
  // The light on a place is what both the mountains and the clouds let past. The ground and each tree have it so; the water keeps its glint and its depths from the clouds' part alone.
  assert.match(does('past'), /clouds\.sample\(flat_s, guv\(p\)/); assert.match(does('shade'), /^ *return rocks\(p, u, shadow, traced\) \* past\(p, u, clouds\);$/);
  assert.match(between(metal, 'static float3 ground(', '\n}\n'), /float sh = shade\(xz, u, shadow, traced, clouds\);/); assert.match(shader('valley_tree_v').does, /o\.sha = shade\(.+, clouds\);/);
  for (const name of ['valley_ground_f', 'valley_ground_mirror_f', 'valley_water_rays_f']) assert.match(shader(name).does, /\bground\(.+, clouds\);/, name);
  for (const name of ['valley_water_f', 'valley_water_rays_f']) { const { does } = shader(name); assert.match(does, /float sun = past\(.+, u, clouds\);/, name); assert.match(does, /shining\(.+\) \* sun\b/, name); assert.match(does, /\blake\(.*\bsun\b.*\)/, name); }
});
test('their picture’s drawn before what’s lit by it, by its own shader, with all that it reads', () => {
  const begin = between(draws, 'private func begin(', '\n  }\n'), pass = between(begin, '    if one.cast.x >= 0.002 {\n', '\n    }\n'), reads = [...shader('valley_clouds_f').given.matchAll(/texture2d<float> (\w+) \[\[texture\((\d+)\)\]\]/g)];
  // (where Swift draws none, the shader has to read none: what's there is some other moment's)
  assert.ok(metal.includes('return u.cast.x < 0.002f ? 1.0f : clouds.sample(')); assert.equal(reads.length, 2);
  const last = pass.indexOf('e.drawPrimitives('), set = (line: string) => { const i = pass.indexOf(line); assert.ok(i >= 0 && i < last, line); };
  for (const [, name, at] of reads) set(`e.setFragmentTexture(${name}, index: ${at})`);
  for (const line of ['cloudPass.colorAttachments[0].texture = clouds', 'buffer.makeRenderCommandEncoder(descriptor: cloudPass)', 'e.setRenderPipelineState(cloudShader)', 'e.setFragmentBuffer(said, offset: base, index: 0)']) set(line);
  assert.ok(pass.includes('e.endEncoding()')); const at = begin.indexOf(pass); for (const world of ['scene(e, two, base + Self.slot, shadows, clouds,', 'scene(e, one, base, shadows, clouds,']) assert.ok(begin.indexOf(world) > at, world);
  for (const name of ['valley_ground_f', 'valley_ground_mirror_f', 'valley_tree_v', 'valley_water_f', 'valley_water_rays_f']) assert.match(shader(name).given, /texture2d<float> clouds \[\[texture\(9\)\]\]/, name);
  const scene = between(draws, 'private func scene(', '\n  }\n'); for (const stage of ['Vertex', 'Fragment']) assert.ok(scene.includes(`e.set${stage}Texture(clouds, index: 9)`), `${stage}: a picture that isn’t set stops the app`);
});
test('and they’re on', () => assert.match(draws, /^ {4}var casts = true$/m));
