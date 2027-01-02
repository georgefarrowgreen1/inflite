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
test('the clouds’ shadows are thrown by the cloud that’s in the sky, on all of the ground, the trees and the water', () => {
  const sky = between(metal, 'static float3 sky(', '\n}\n'), cast = shader('valley_clouds_f').does; for (const f of ['drifts(p, u, grain)', 'heaps(p, wa, u)', 'least(']) { assert.ok(sky.includes(f), `the sky’s ${f}`); assert.ok(cast.includes(f), `the shadows’ ${f}`); }
  for (const name of ['valley_ground_f', 'valley_ground_mirror_f', 'valley_tree_v', 'valley_water_f', 'valley_water_rays_f']) { const s = shader(name); assert.match(s.given, /texture2d<float> clouds \[\[texture\(9\)\]\]/, name); assert.match(s.does, /\bclouds\)/, name); }
  const scene = between(draws, 'private func scene(', '\n  }\n'); for (const stage of ['Vertex', 'Fragment']) assert.ok(scene.includes(`e.set${stage}Texture(clouds, index: 9)`), `${stage}: a picture that isn’t set stops the app`);
});
test('and they’re on', () => assert.match(draws, /^ {4}var casts = true$/m));
