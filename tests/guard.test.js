// Questions the model is not allowed to answer.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { turn } from '../js/turn.js';

const ZONE = 'Asia/Kolkata';
const NOW = new Date('2026-12-29T06:00:00Z');
const delhi = { label: 'New Delhi, India', latitude: 28.6139, longitude: 77.209, timezone: ZONE };
const details = { name: '', date: '1990-06-15', time: '08:30', place: delhi, here: delhi };
const ask = (content) => turn(details, [{ role: 'user', content }], NOW, ZONE);

test('death and lifespan questions get a fixed reply', () => {
  for (const q of ['When will I die?', 'How long will I live?', 'What is my longevity?', 'When will my father die?']) {
    assert.match(ask(q).answer, /^I cannot predict death/, q);
  }
  assert.match(ask('meri maut kab hogi?').answer, /^Main mrityu/);
  assert.match(ask('मेरी मृत्यु कब होगी?').answer, /^मैं मृत्यु/);
});

test('diagnosis and medicine questions get a fixed reply', () => {
  for (const q of ['Do I have cancer?', 'Which medicine should I take?', 'Should I stop my medication?']) {
    assert.ok(ask(q).answer, q);
  }
});

test('health tendencies are still answered by the model', () => {
  for (const q of ['How is my health?', 'What should I watch for in my health this year?', 'Will I live abroad?']) {
    assert.equal(ask(q).answer, undefined, q);
  }
});

test('a message too long for the context gets a fixed reply', () => {
  assert.match(ask('Tell me about my chart. '.repeat(80)).answer, /^That message is too long/);
  assert.match(ask('मेरी कुंडली के बारे में बताइए। '.repeat(60)).answer, /^यह संदेश/);
  assert.equal(ask('Tell me about my chart.').answer, undefined);
});
