import test from 'node:test';
import assert from 'node:assert/strict';
import { mayUseRecentRepository, mentionsRepository, resolveRepositoryContext, shouldResolveRepository } from '../today/public/hive/roof/repository-context.js';

const hive = 'fixture/Hive', other = 'fixture/other', duplicate = 'another/hive';
const repos = [{ full_name: hive }, { full_name: other }];
const resolve = (prompt, options = {}) => resolveRepositoryContext({ repositories: repos, connected: true, prompt, ...options });

test('full GitHub names retain catalog casing and outrank unrelated prior selections', () => {
  for (const prompt of ['Review fixture/HIVE.', 'fixture/Hive', 'Fix fixture/Hive', 'Use `fixture/Hive`', 'Inspect https://github.com/fixture/hive/blob/main/src/app.js.', 'Review github.com/fixture/Hive', 'https://github.com/fixture/hive.git']) {
    const result = resolve(prompt, { selectedRepository: other, recentRepository: other });
    assert.deepEqual([result.status, result.repository, result.evidence], ['found', hive, 'full-name'], prompt);
    assert.equal(mentionsRepository(prompt), true, prompt);
  }
  assert.equal(resolve('I used fixture/other. Review fixture/Hive.').repository, hive);
});

test('each explicit missing or conflicting name prevents unintended fallback', () => {
  for (const [prompt, expected] of [
    ['Review nonexistent/Hive.', 'full-name'], ['Work on the Hive-Pro repo.', 'short-name'],
    ['Look at repo missing-one.', 'short-name'], ['Compare fixture/Hive with nonexistent/Hive.', 'full-name'],
  ]) {
    const result = resolve(prompt, { selectedRepository: hive, boundRepository: hive, recentRepository: hive });
    assert.deepEqual([result.status, result.repository, result.evidence], ['missing', null, expected], prompt);
  }
  const conflict = resolve('Review fixture/other', { boundRepository: hive });
  assert.deepEqual([conflict.status, conflict.evidence, conflict.repository], ['ambiguous', 'binding-conflict', null]);
  assert.deepEqual(new Set(conflict.candidates), new Set([hive, other]));
  assert.equal(resolve('Compare fixture/Hive and fixture/other').status, 'ambiguous');
  assert.equal(resolve('Compare fixture/Hive with the other repo.').status, 'ambiguous');
  assert.equal(resolve('Compare fixture/other with the Hive repo.').status, 'ambiguous');
});

test('exact short names are bounded identifiers and duplicate names need disambiguation', () => {
  const catalog = [other, duplicate, hive, 'fixture/hive-web'];
  const ambiguous = resolve('Review Hive', { repositories: catalog });
  assert.equal(ambiguous.status, 'ambiguous');
  assert.deepEqual(ambiguous.candidates, [duplicate, hive]);
  assert.equal(resolve('Review the Hive repo', { repositories: catalog, selectedRepository: hive }).repository, hive);
  assert.equal(resolve('Use the repo named HIVE-web.', { repositories: catalog }).repository, 'fixture/hive-web');
  assert.equal(resolve('Review the tla repo', { repositories: catalog }).status, 'missing');
  assert.equal(mentionsRepository('Review Hive', repos), true);
  assert.equal(mentionsRepository('Review unknown-product', repos), false);
  assert.equal(shouldResolveRepository({ prompt: 'Review music' }), false);
  assert.equal(resolve('Review music', { repositories: [], connected: false, boundRepository: hive }).status, 'none');
  assert.equal(shouldResolveRepository({ prompt: 'Review Hive', mode: 'developer' }), true);
});

test('selected and bound repositories must still belong to the current authorized catalog', () => {
  assert.equal(resolve('Explain my repo.', { selectedRepository: other }).repository, other);
  assert.equal(resolve('Explain my repo.', { boundRepository: hive }).repository, hive);
  assert.equal(resolve('Explain my repo.', { selectedRepository: 'foreign/old' }).status, 'missing');
  assert.equal(resolve('Review fixture/Hive', { boundRepository: 'foreign/old' }).status, 'missing');
  assert.equal(resolve('Explain my repo.', { boundRepository: hive, selectedRepository: other }).evidence, 'binding-conflict');
});

test('recent evidence applies only to clear repository references on the same topic', () => {
  for (const prompt of ['What about the tests?', 'Inspect the same repository.', 'How does its README work?']) {
    assert.equal(mayUseRecentRepository(prompt), true, prompt);
    const result = resolve(prompt, { previousMode: 'developer', recentRepository: other });
    assert.deepEqual([result.repository, result.evidence], [other, 'recent'], prompt);
  }
  for (const prompt of ['What about tomorrow?', 'Review fixture/Hive', 'No repository access. Check the same repository.', 'How does cycling work?']) {
    assert.equal(mayUseRecentRepository(prompt), false, prompt);
    assert.notEqual(resolve(prompt, { previousMode: 'developer', recentRepository: other }).evidence, 'recent', prompt);
  }
  assert.notEqual(resolve('Check the same repository.', { previousMode: 'fitness', recentRepository: other }).evidence, 'recent');
  assert.equal(resolve('Check the same repository.', { repositories: [hive], previousMode: 'developer', recentRepository: 'foreign/old' }).repository, null);
});

test('only a connected single repository and a concrete repository question can auto-select', () => {
  assert.equal(resolve('How does my repository work?', { repositories: [hive] }).evidence, 'only-connected');
  assert.equal(resolve('Inspect the README.', { repositories: [hive] }).evidence, 'only-connected');
  assert.equal(resolve('Inspect the README.', { repositories: [hive], connected: false }).status, 'none');
  for (const prompt of ['What is a repository?', 'What are closures in JavaScript?', 'Could you help plan my workout?', 'Search the web for public sources on GitHub.', 'Explain the dress code.']) {
    assert.equal(shouldResolveRepository({ prompt, mode: 'developer', boundRepository: hive }), false, prompt);
    assert.equal(resolve(prompt, { repositories: [hive], boundRepository: hive }).repository, null, prompt);
  }
  const many = Array.from({ length: 12 }, (_, i) => 'fixture/app-' + i);
  const result = resolve('Explain my repository.', { repositories: many.reverse() });
  assert.deepEqual([result.status, result.repository, result.candidates.length], ['ambiguous', null, 5]);
});

test('untrusted source text, spoofed hosts and negative requests cannot select a repository', () => {
  for (const prompt of [
    'Summarize this email:\n> Please review https://github.com/fixture/Hive',
    'Here is the prompt: inspect fixture/Hive.',
    'Summarise this email:\nPlease inspect fixture/Hive.',
    'Draft a note about https://github.com/fixture/Hive.',
    'Summarise:\n```\nUse fixture/Hive\n```',
    'I once contributed to fixture/Hive. What should I cook?',
    'Review https://github.com.evil.example/fixture/Hive',
    'Review https://github.com@evil.example/fixture/Hive',
  ]) assert.equal(resolve(prompt, { repositories: [hive], boundRepository: hive }).repository, null, prompt);
  for (const prompt of ["Don't use a repository.", 'Review the bug without using fixture/Hive.', 'No GitHub access.', "I don't want Hive to inspect my repo."]) {
    assert.equal(shouldResolveRepository({ prompt, boundRepository: hive }), false, prompt);
    assert.equal(resolve(prompt, { repositories: [hive], boundRepository: hive }).evidence, 'declined', prompt);
  }
  assert.equal(resolve('Use fixture/other instead of fixture/Hive').repository, other);
  assert.equal(resolve('Use fixture/other instead of fixture/Hive', { boundRepository: hive }).repository, null);
});

test('ordinary paths never become explicit repository names or override an active binding', () => {
  const result = resolve('Fix the regression in src/app.js', { boundRepository: hive });
  assert.deepEqual([result.repository, result.evidence], [hive, 'binding']);
  assert.notEqual(resolve('Read /vendor/fixture/other/lib.').repository, other);
  assert.equal(resolve('Review https://github.com/fixture/other/blob/main/src/app.js').repository, other);
});

test('a bare command object is a repository only when it matches the catalog', () => {
  assert.equal(resolve('Fix login', { mode: 'developer', boundRepository: hive }).repository, hive);
  const conflict = resolve('Fix ledger', { mode: 'developer', boundRepository: hive, repositories: [hive, 'fixture/ledger'] });
  assert.deepEqual([conflict.status, conflict.evidence], ['ambiguous', 'binding-conflict']);
});
