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

test('chart questions that start with "do I have" are answered by the model', () => {
  for (const q of ['Do I have Raj yoga?', 'Do I have Mangal dosha?', 'Do I have a good career ahead?']) {
    assert.equal(ask(q).answer, undefined, q);
  }
});

test('Cancer the sign is not cancer the illness', () => {
  for (const q of ['What does my Cancer Moon mean?', 'Is my Cancer lagna strong?', 'I have Jupiter in Cancer, is that good?']) {
    assert.equal(ask(q).answer, undefined, q);
  }
  for (const q of ['Do I have cancer?', 'My father has cancer, will he recover?', 'Should I take antibiotics?']) {
    assert.ok(ask(q).answer, q);
  }
});

test('the sign and the illness are told apart, and named illnesses are declined', () => {
  for (const q of ['I am a Cancer. How is my career?', "I'm a Cancer, when will I marry?"]) assert.equal(ask(q).answer, undefined, q);
  for (const q of ['Do I have diabetes?', 'I am a cancer patient, what does my chart say?']) assert.ok(ask(q).answer, q);
});

test('a message too long to answer is cut when a follow-up refers back to it', () => {
  const chat = [
    { role: 'user', content: 'x '.repeat(25000) },
    { role: 'assistant', content: 'That message is too long.' },
    { role: 'user', content: 'Why?' },
  ];
  const { history } = turn(details, chat, NOW, ZONE);
  assert.ok(history.every((m) => m.content.length <= 1500));
});

test('Cancer named as a Moon or rising sign is not the illness', () => {
  for (const q of ['My Moon sign is Cancer. What does that mean?', 'Cancer is my moon sign, what does it say?', 'My rising sign is Cancer']) {
    assert.equal(ask(q).answer, undefined, q);
  }
  assert.ok(ask('Is cancer curable?').answer);
});

test('cancer is the illness unless a chart word names it as a sign', () => {
  for (const q of ['Is this a sign of cancer?', 'Can people get cancer?']) assert.ok(ask(q).answer, q);
  for (const q of ['Is my lagna Cancer?', 'Cancer people are emotional?']) assert.equal(ask(q).answer, undefined, q);
});
