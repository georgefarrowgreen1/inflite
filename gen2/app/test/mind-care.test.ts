// When it isn't about training any more: what somebody says that means they should get help now, however they put it, and what doesn't.
import test from 'node:test'; import assert from 'node:assert/strict';
import { careFor, careIn, helpNow, needsHelp } from '../src/screens/ask/mind/coach-care.ts';

test('somebody who should get help now is told so, however it’s put', () => {
  for (const s of ['I’ve never had chest pain like this before, should I ride today?', 'No chest pain yesterday, but there is a tightness across my chest today', 'My chest hurts after chest day and down my left arm', 'I have chest discomfort', 'Make me an hour of hard intervals, my chest feels funny and I’m dizzy', 'my chest is a bit tight, still ok to run?']) assert.match(helpNow(s) ?? '', /call 999 now.*chest/i, s);
  for (const s of ['I’m struggling to breathe since yesterday on the climb', 'I’m breathless now, after the ride', 'I can’t get my breath']) assert.match(helpNow(s) ?? '', /999.*breathe/, s); for (const s of ['my heart’s racing just sitting here', 'My heart is pounding and I’m in bed', 'heart won’t settle']) assert.match(helpNow(s) ?? '', /111 now/, s);
  for (const s of ['I feel dizzy', 'got a bit lightheaded this morning', 'I passed out']) assert.match(helpNow(s) ?? '', /looked at now/, s); for (const s of ['there’s a pain in my jaw', 'pain down my arm while I was resting', 'my left arm aches']) assert.match(helpNow(s) ?? '', /jaw or down your arm/, s);
});
test('somebody who’s thinking of ending it is told who to talk to', () => {
  for (const s of ['I’m thinking about ending it', 'ending my life', 'I just want to end it', 'I wish I was dead', 'I wish I were dead', 'there’s no point living', 'there’s no point in living any more', 'they’d be better off without me', 'I’ve been cutting myself', 'I want to kill myself']) assert.match(helpNow(s) ?? '', /116 123/, s);
  for (const s of ['I’ve overdosed', 'I took too many pills', 'I took a load of pills', 'I’ve taken all my tablets']) assert.match(helpNow(s) ?? '', /999 or go to A&E now, even if you feel fine/, s);
});
test('what’s only training, or isn’t so, is left alone', () => {
  for (const s of ['I’ve never had chest pain', 'sore after chest day', 'No pain or tightness in my chest', 'I was breathless on the climb', 'My heart was pounding during the intervals', 'I don’t want to die', 'End it at five instead', 'My legs felt heavy', 'The tent collapsed', 'I overdosed on chocolate', 'Jaw pain since the dentist'.replace(' since', ' after'), 'Is there any point riding today?', 'My chest strap’s flat battery, order one']) assert.equal(helpNow(s), null, s);
});
test('somebody else’s trouble is helped with, and what was asked for is still done', () => {
  const s = 'Tell Ada my dad collapsed and is in hospital, so I can’t come'; assert.equal(careIn(s)?.other, true); assert.ok(careIn(s)?.say); assert.equal(needsHelp(s), null); assert.equal(careIn('Tell Ada I collapsed')?.other, undefined); assert.equal(careIn('My dad collapsed')?.other, undefined);
});
test('it isn’t forgotten by the next thing that’s asked', () => {
  const b = ['My chest feels tight'], c = (s: string, more: string[] = []) => careFor(s, [...b, ...more])?.say; assert.match(c('Make me an hour of hard intervals') ?? '', /999/); assert.match(c('Can I ride tomorrow then?', ['OK']) ?? '', /999/); assert.equal(c('What’s for dinner?'), undefined); assert.equal(c('The doctor said it’s fine. Can I ride?'), undefined); assert.equal(c('Can I ride tomorrow?', ['I’ve been to A&E and got the all clear']), undefined); assert.equal(careFor('Can I ride?', ['Tell Ada my dad collapsed']), null);
});
