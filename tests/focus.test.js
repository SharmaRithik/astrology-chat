// The facts picked for a question's topic.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { turn } from '../js/turn.js';

const ZONE = 'Asia/Kolkata';
const NOW = new Date('2026-12-29T06:00:00Z');
const delhi = { label: 'New Delhi, India', latitude: 28.6139, longitude: 77.209, timezone: ZONE };
const details = { name: '', date: '1990-06-15', time: '08:30', place: delhi, here: delhi };

const system = (...questions) => turn(details, questions.flatMap((q, i) => [
  ...(i ? [{ role: 'assistant', content: 'An answer.' }] : []),
  { role: 'user', content: q },
]), NOW, ZONE).system;

test('a marriage question gets the 7th house, Venus and the D9', () => {
  for (const q of ['When will I get married?', 'meri shaadi kab hogi?', 'मेरी शादी कब होगी?']) {
    const s = system(q);
    assert.match(s, /FOCUS for this question \(marriage and partner\)/, q);
    assert.match(s, /^7th house \(marriage/m, q);
    assert.match(s, /^Venus: /m, q);
    assert.match(s, /^D9: Lagna/m, q);
  }
});

test('a career question gets the 10th house and the D10', () => {
  const s = system('How is my career looking?');
  assert.match(s, /^10th house \(career/m);
  assert.match(s, /^D10: Lagna/m);
  assert.match(s, /^Dasha now: /m);
});

test('a question about the person gets the Lagna, Moon and Atmakaraka', () => {
  assert.match(system('Tell me more about myself'), /^Moon sign \w+, nakshatra [\w ]+\. Atmakaraka \w+$/m);
});

test('at most two topics', () => {
  const s = system('Will my job and my marriage and my health be good?');
  assert.equal((s.match(/^FOCUS/gm) ?? []).length, 1);
  assert.match(s, /\(marriage and partner and career and work\)/);
});

test('a follow-up keeps the topic of the question before it', () => {
  assert.match(system('When will I get married?', 'Tell me more'), /marriage and partner/);
});

test('a new topic replaces the one before it', () => {
  const s = system('When will I get married?', 'How is my career?');
  assert.match(s, /\(career and work\)/);
  assert.doesNotMatch(s, /marriage and partner/);
});

test('a question with no topic adds nothing', () => {
  assert.doesNotMatch(system('What is my moon sign?'), /FOCUS/);
});

test('a house of the chart is not the home', () => {
  assert.doesNotMatch(system('Which house is Venus in?'), /parents and home/);
  assert.match(system('What does my 10th house say about my career?'), /FOCUS for this question \(career and work\)/);
  assert.match(system('Will I buy a house?'), /parents and home/);
});
