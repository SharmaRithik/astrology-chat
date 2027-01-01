// The day a question is about, and when a reply opens with a day report.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { findDate } from '../js/dates.js';
import { goodTimes } from '../js/context.js';
import { session } from '../js/session.js';
import { turn } from '../js/turn.js';

const ZONE = 'Asia/Kolkata';
const NOW = new Date('2026-12-29T06:00:00Z');
const delhi = { label: 'New Delhi, India', latitude: 28.6139, longitude: 77.209, timezone: ZONE };
const tromso = { label: 'Tromsø, Norway', latitude: 69.6492, longitude: 18.9553, timezone: 'Europe/Oslo' };
const details = { name: '', date: '1990-06-15', time: '08:30', place: delhi, here: delhi };

const dateOf = (text) => findDate(text, NOW, ZONE)?.date ?? null;
const ask = (text, who = details, zone = ZONE) => turn(who, [{ role: 'user', content: text }], NOW, zone);

test('relative days in English, Hindi and Hinglish', () => {
  assert.equal(dateOf('How is today?'), '2026-12-29');
  assert.equal(dateOf('How will tomorrow be?'), '2026-12-30');
  assert.equal(dateOf('kal ka din kaisa rahega?'), '2026-12-30');
  assert.equal(dateOf('कल का दिन कैसा रहेगा?'), '2026-12-30');
  assert.equal(dateOf('आज का दिन'), '2026-12-29');
  assert.equal(dateOf('परसों कैसा रहेगा'), '2026-12-31');
  assert.equal(dateOf('in 3 days'), '2027-01-01');
});

test('weekdays', () => {
  assert.equal(dateOf('How will Friday be?'), '2027-01-01');
  assert.equal(dateOf('शुक्रवार कैसा रहेगा'), '2027-01-01');
  assert.equal(dateOf('shukravar ko meeting'), '2027-01-01');
  assert.equal(dateOf('next monday'), '2027-01-04');
});

test('written dates', () => {
  assert.equal(dateOf('a good time on 15 Nov?'), '2027-11-15');
  assert.equal(dateOf('what about 5/1/2027'), '2027-01-05');
  assert.equal(dateOf('how is 3/1?'), '2027-01-03');
  assert.equal(dateOf('How is 15/10?'), '2027-10-15');
  assert.equal(findDate('how is 3/1?', NOW, 'America/New_York').date, '2027-03-01');
});

test('text that only looks like a date', () => {
  for (const text of ['How do I work 24/7?', 'is it a 7/10 or good?', '10/10 chart?', 'आजकल मेरा करियर कैसा है?', 'कलम कहाँ है', 'How is my career?']) {
    assert.equal(dateOf(text), null, text);
  }
});

test('a day question opens with a report for that day', () => {
  assert.match(ask('How will tomorrow be?').report, /^#### Wednesday, 30 Dec 2026 · New Delhi, India\n/);
  assert.match(ask('How is today?').report, /^#### Tuesday, 29 Dec 2026/);
  assert.match(ask('How will tomorrow be?').system, /DAY QUESTION/);
});

test('other questions get no report', () => {
  assert.equal(ask('How is my career?').report, '');
  assert.equal(ask('How do I work 24/7?').report, '');
  assert.equal(ask('I was born on 15 June, how is it?').report, '');
});

test('no report where the Sun does not rise', () => {
  const reply = ask('How will tomorrow be?', { ...details, here: tromso }, 'Europe/Oslo');
  assert.equal(reply.report, '');
  assert.match(reply.system, /Saturn that day/);
});

test('Kal Sarp is a yoga, not tomorrow', () => {
  assert.equal(dateOf('Is kal sarp dosh bad for me?'), null);
  assert.equal(dateOf('Do I have kal-sarp yoga?'), null);
  assert.equal(ask('Is kal sarp dosh bad for me?').report, '');
  assert.equal(dateOf('kal kaisa rahega?'), '2026-12-30');
});

test('a two-digit year is the one nearest today', () => {
  assert.equal(dateOf('How was 15/08/98?'), '1998-08-15');
  assert.equal(dateOf('How is 1/2/27 for me?'), '2027-02-01');
});

const la = { label: 'Los Angeles, United States', latitude: 34.05, longitude: -118.24, timezone: 'America/Los_Angeles' };

test('a day asked about is that date in the current city', () => {
  assert.match(ask('How is 4 Jan for me?', { ...details, here: la }).report, /^#### Monday, 4 Jan 2027 · Los Angeles/);
});

test('no good time falls inside a time to avoid', () => {
  for (let day = 0; day < 14; day++) {
    const when = new Date(NOW.getTime() + day * 86400000);
    const today = session(details, when, ZONE).day;
    for (const w of goodTimes(today)) {
      for (const bad of today.avoid) assert.ok(w.end <= +bad.start || w.start >= +bad.end, `${when.toISOString()} ${w.names}`);
    }
  }
});

test('a report without a birth time has no Lagna column', () => {
  const report = ask('How is tomorrow?', { ...details, time: '', timeUnknown: true }).report;
  assert.match(report, /\| Planet \| Sign \| From Moon \|/);
  assert.doesNotMatch(report, /From Lagna/);
  assert.match(ask('How is tomorrow?').report, /From Lagna/);
});

test('today and tomorrow are different days when the device is far from the city', () => {
  const when = new Date('2027-01-05T00:00:00Z');
  const head = (q) => turn(details, [{ role: 'user', content: q }], when, 'America/Los_Angeles').report.split('\n')[0];
  assert.match(head('How is today?'), /Monday, 4 Jan 2027/);
  assert.match(head('How is 4 Jan for me?'), /Monday, 4 Jan 2027/);
  assert.match(head('How is tomorrow?'), /Tuesday, 5 Jan 2027/);
});

test('a birthday is a day to report on, a birth date is not', () => {
  assert.match(ask('How will my birthday tomorrow go?').report, /^#### Wednesday, 30 Dec 2026/);
  assert.match(ask('kal mera janamdin hai, kaisa rahega?').report, /^#### Wednesday, 30 Dec 2026/);
  assert.equal(ask('I was born on 15 Aug, how does that look?').report, '');
});

test('a recent date with no year is in the past, even across New Year', () => {
  const jan4 = new Date('2027-01-04T06:00:00Z');
  assert.equal(findDate('How was December 31?', jan4, ZONE).date, '2026-12-31');
  assert.equal(findDate('How is 15 Jan?', jan4, ZONE).date, '2027-01-15');
  assert.equal(findDate('How is 1 Nov?', jan4, ZONE).date, '2027-11-01');
  assert.equal(findDate('29 Feb', jan4, ZONE).date, '2028-02-29');
});

test('a report says which time zone its times are in when it is not the city\'s', () => {
  const when = new Date('2027-01-05T00:00:00Z');
  const report = (zone) => turn(details, [{ role: 'user', content: 'How is today?' }], when, zone).report;
  assert.match(report('America/Los_Angeles'), /Times are in your device's time zone, America\/Los_Angeles, not Asia\/Kolkata/);
  assert.doesNotMatch(report(ZONE), /Times are in/);
});

test('a date that does not exist is reported, not moved to another year', () => {
  assert.deepEqual(dateOf('How is 29 Feb 2027?'), null);
  assert.deepEqual(findDate('How is 29 Feb 2027?', NOW, ZONE), { invalid: '29 Feb 2027' });
  assert.match(ask('How is 29 Feb 2027?').answer, /^There is no 29 Feb 2027 in the calendar/);
  assert.match(ask('How is 2027-02-30?').answer, /^There is no 2027-02-30/);
  assert.match(ask('31 feb kaisa rahega?').answer, /calendar mein nahi hai/);
  assert.equal(ask('I scored 12/15, is that good?').answer, undefined);
  assert.equal(dateOf('How is 29 Feb 2028?'), '2028-02-29');
});
