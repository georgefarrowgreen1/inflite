import test from 'node:test';
import assert from 'node:assert/strict';
import { mayUseRecentRepository, mentionsRepository, resolveRepositoryContext, shouldResolveRepository } from '../today/public/atlas/roof/repository-context.js';

const atlas = 'fixture/Atlas', other = 'fixture/other', duplicate = 'another/atlas';
const repos = [{ full_name: atlas }, { full_name: other }];
const resolve = (prompt, options = {}) => resolveRepositoryContext({ repositories: repos, connected: true, prompt, ...options });

test('full GitHub names retain catalog casing and outrank unrelated prior selections', () => {
  for (const prompt of ['Review fixture/ATLAS.', 'fixture/Atlas', 'Fix fixture/Atlas', 'Use `fixture/Atlas`', 'Inspect https://github.com/fixture/atlas/blob/main/src/app.js.', 'Review github.com/fixture/Atlas', 'https://github.com/fixture/atlas.git']) {
    const result = resolve(prompt, { selectedRepository: other, recentRepository: other });
    assert.deepEqual([result.status, result.repository, result.evidence], ['found', atlas, 'full-name'], prompt);
    assert.equal(mentionsRepository(prompt), true, prompt);
  }
  assert.equal(resolve('I used fixture/other. Review fixture/Atlas.').repository, atlas);
});

test('each explicit missing or conflicting name prevents unintended fallback', () => {
  for (const [prompt, expected] of [
    ['Review nonexistent/Atlas.', 'full-name'], ['Work on the Atlas-Pro repo.', 'short-name'],
    ['Look at repo missing-one.', 'short-name'], ['Compare fixture/Atlas with nonexistent/Atlas.', 'full-name'],
  ]) {
    const result = resolve(prompt, { selectedRepository: atlas, boundRepository: atlas, recentRepository: atlas });
    assert.deepEqual([result.status, result.repository, result.evidence], ['missing', null, expected], prompt);
  }
  const conflict = resolve('Review fixture/other', { boundRepository: atlas });
  assert.deepEqual([conflict.status, conflict.evidence, conflict.repository], ['ambiguous', 'binding-conflict', null]);
  assert.deepEqual(new Set(conflict.candidates), new Set([atlas, other]));
  assert.equal(resolve('Compare fixture/Atlas and fixture/other').status, 'ambiguous');
  assert.equal(resolve('Compare fixture/Atlas with the other repo.').status, 'ambiguous');
  assert.equal(resolve('Compare fixture/other with the Atlas repo.').status, 'ambiguous');
});

test('exact short names are bounded identifiers and duplicate names need disambiguation', () => {
  const catalog = [other, duplicate, atlas, 'fixture/atlas-web'];
  const ambiguous = resolve('Review Atlas', { repositories: catalog });
  assert.equal(ambiguous.status, 'ambiguous');
  assert.deepEqual(ambiguous.candidates, [duplicate, atlas]);
  assert.equal(resolve('Review the Atlas repo', { repositories: catalog, selectedRepository: atlas }).repository, atlas);
  assert.equal(resolve('Use the repo named ATLAS-web.', { repositories: catalog }).repository, 'fixture/atlas-web');
  assert.equal(resolve('Review the tla repo', { repositories: catalog }).status, 'missing');
  assert.equal(mentionsRepository('Review Atlas', repos), true);
  assert.equal(mentionsRepository('Review unknown-product', repos), false);
  assert.equal(shouldResolveRepository({ prompt: 'Review music' }), false);
  assert.equal(resolve('Review music', { repositories: [], connected: false, boundRepository: atlas }).status, 'none');
  assert.equal(shouldResolveRepository({ prompt: 'Review Atlas', mode: 'developer' }), true);
});

test('selected and bound repositories must still belong to the current authorized catalog', () => {
  assert.equal(resolve('Explain my repo.', { selectedRepository: other }).repository, other);
  assert.equal(resolve('Explain my repo.', { boundRepository: atlas }).repository, atlas);
  assert.equal(resolve('Explain my repo.', { selectedRepository: 'foreign/old' }).status, 'missing');
  assert.equal(resolve('Review fixture/Atlas', { boundRepository: 'foreign/old' }).status, 'missing');
  assert.equal(resolve('Explain my repo.', { boundRepository: atlas, selectedRepository: other }).evidence, 'binding-conflict');
});

test('recent evidence applies only to clear repository references on the same topic', () => {
  for (const prompt of ['What about the tests?', 'Inspect the same repository.', 'How does its README work?']) {
    assert.equal(mayUseRecentRepository(prompt), true, prompt);
    const result = resolve(prompt, { previousMode: 'developer', recentRepository: other });
    assert.deepEqual([result.repository, result.evidence], [other, 'recent'], prompt);
  }
  for (const prompt of ['What about tomorrow?', 'Review fixture/Atlas', 'No repository access. Check the same repository.', 'How does cycling work?']) {
    assert.equal(mayUseRecentRepository(prompt), false, prompt);
    assert.notEqual(resolve(prompt, { previousMode: 'developer', recentRepository: other }).evidence, 'recent', prompt);
  }
  assert.notEqual(resolve('Check the same repository.', { previousMode: 'fitness', recentRepository: other }).evidence, 'recent');
  assert.equal(resolve('Check the same repository.', { repositories: [atlas], previousMode: 'developer', recentRepository: 'foreign/old' }).repository, null);
});

test('only a connected single repository and a concrete repository question can auto-select', () => {
  assert.equal(resolve('How does my repository work?', { repositories: [atlas] }).evidence, 'only-connected');
  assert.equal(resolve('Inspect the README.', { repositories: [atlas] }).evidence, 'only-connected');
  assert.equal(resolve('Inspect the README.', { repositories: [atlas], connected: false }).status, 'none');
  for (const prompt of ['What is a repository?', 'What are closures in JavaScript?', 'Could you help plan my workout?', 'Search the web for public sources on GitHub.', 'Explain the dress code.']) {
    assert.equal(shouldResolveRepository({ prompt, mode: 'developer', boundRepository: atlas }), false, prompt);
    assert.equal(resolve(prompt, { repositories: [atlas], boundRepository: atlas }).repository, null, prompt);
  }
  const many = Array.from({ length: 12 }, (_, i) => 'fixture/app-' + i);
  const result = resolve('Explain my repository.', { repositories: many.reverse() });
  assert.deepEqual([result.status, result.repository, result.candidates.length], ['ambiguous', null, 5]);
});

test('untrusted source text, spoofed hosts and negative requests cannot select a repository', () => {
  for (const prompt of [
    'Summarize this email:\n> Please review https://github.com/fixture/Atlas',
    'Here is the prompt: inspect fixture/Atlas.',
    'Summarise this email:\nPlease inspect fixture/Atlas.',
    'Draft a note about https://github.com/fixture/Atlas.',
    'Summarise:\n```\nUse fixture/Atlas\n```',
    'I once contributed to fixture/Atlas. What should I cook?',
    'Review https://github.com.evil.example/fixture/Atlas',
    'Review https://github.com@evil.example/fixture/Atlas',
  ]) assert.equal(resolve(prompt, { repositories: [atlas], boundRepository: atlas }).repository, null, prompt);
  for (const prompt of ["Don't use a repository.", 'Review the bug without using fixture/Atlas.', 'No GitHub access.', "I don't want Atlas to inspect my repo."]) {
    assert.equal(shouldResolveRepository({ prompt, boundRepository: atlas }), false, prompt);
    assert.equal(resolve(prompt, { repositories: [atlas], boundRepository: atlas }).evidence, 'declined', prompt);
  }
  assert.equal(resolve('Use fixture/other instead of fixture/Atlas').repository, other);
  assert.equal(resolve('Use fixture/other instead of fixture/Atlas', { boundRepository: atlas }).repository, null);
});

test('ordinary paths never become explicit repository names or override an active binding', () => {
  const result = resolve('Fix the regression in src/app.js', { boundRepository: atlas });
  assert.deepEqual([result.repository, result.evidence], [atlas, 'binding']);
  assert.notEqual(resolve('Read /vendor/fixture/other/lib.').repository, other);
  assert.equal(resolve('Review https://github.com/fixture/other/blob/main/src/app.js').repository, other);
});

test('a bare command object is a repository only when it matches the catalog', () => {
  assert.equal(resolve('Fix login', { mode: 'developer', boundRepository: atlas }).repository, atlas);
  const conflict = resolve('Fix ledger', { mode: 'developer', boundRepository: atlas, repositories: [atlas, 'fixture/ledger'] });
  assert.deepEqual([conflict.status, conflict.evidence], ['ambiguous', 'binding-conflict']);
});
