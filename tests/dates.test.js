// The day a question is about, and when a reply opens with a day report.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { findDate, findTime } from '../js/dates.js';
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
  assert.match(ask('How will tomorrow be?').system, /asked how Wednesday, 30 Dec 2026 will go/);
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

test('the full panchang without a birth time has no Lagna column', () => {
  const full = ask('Show details for tomorrow', { ...details, time: '', timeUnknown: true }).answer;
  assert.match(full, /\| Planet \| Sign \| From Moon \|/);
  assert.doesNotMatch(full, /From Lagna/);
  assert.match(ask('Show details for tomorrow').answer, /From Lagna/);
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

test('a day question gets a short plain summary and a small prompt', () => {
  const reply = ask('How will tomorrow be?');
  assert.match(reply.report, /^#### Wednesday, 30 Dec 2026 · New Delhi, India\n\n\*\*A (good|mixed|quiet) day\. /);
  assert.match(reply.report, /- \*\*Best times:\*\* \d\d:\d\d-\d\d:\d\d/);
  assert.match(reply.report, /- \*\*Less favorable times:\*\* \d\d:\d\d-\d\d:\d\d/);
  assert.doesNotMatch(reply.report, /Dasha|Tithi|Nakshatra|Planet|Rahu Kaal|next day/);
  assert.doesNotMatch(reply.system, /\d\d:\d\d|BIRTH CHART|PLANETS/);
  assert.match(reply.system, /Do not give clock times/);
});

test('show details after a day question gives its full panchang without the model', () => {
  const first = ask('How will tomorrow be?');
  const chat = [
    { role: 'user', content: 'How will tomorrow be?' },
    { role: 'assistant', content: `${first.report}A calm day.` },
    { role: 'user', content: 'show details' },
  ];
  const reply = turn(details, chat, NOW, ZONE);
  assert.match(reply.answer, /^#### Wednesday, 30 Dec 2026 · New Delhi, India\n\nSunrise .*\n[\s\S]*\| Ketu \|/);
});

test('a summary from earlier in the chat is not sent back to the model', () => {
  const first = ask('How will tomorrow be?');
  const chat = [
    { role: 'user', content: 'How will tomorrow be?' },
    { role: 'assistant', content: `${first.report}A calm day.` },
    { role: 'user', content: 'Why do you say that?' },
  ];
  const { history } = turn(details, chat, NOW, ZONE);
  assert.equal(history[1].content, 'A calm day.');
});

test('other answers are asked to be short and plain', () => {
  assert.match(ask('How is my career?').system, /STYLE: Answer in 2 to 4 short sentences/);
});

test('clock times in a question', () => {
  const cases = { '11 AM': '11:00', 'at 9.30 pm': '21:30', '14:00': '14:00', 'noon': '12:00', 'shaam 6 baje': '18:00', '11 baje subah': '11:00', 'raat 12 baje': '00:00' };
  for (const [text, time] of Object.entries(cases)) assert.equal(findTime(text), time, text);
  for (const text of ['at 11', '1 Jan 2027', '24/7', '13 pm']) assert.equal(findTime(text), null, text);
});

const laHere = { ...details, place: la, here: la };
const laAsk = (chat, when) => turn(laHere, chat, when, 'America/Los_Angeles');

test('a question about a time of day is answered in code, without the model', () => {
  const when = new Date('2027-01-01T18:00:00Z');
  const reply = laAsk([{ role: 'user', content: 'Is 11 AM a good time for my interview on 1 Jan 2027?' }], when);
  assert.equal(reply.system, '');
  assert.match(reply.answer, /\*\*11:00 falls in a less favorable time \(\d\d:\d\d-\d\d:\d\d\)\.\*\* Better: \d\d:\d\d-\d\d:\d\d/);
  assert.match(laAsk([{ role: 'user', content: 'Is 11 AM good for my meeting?' }], when).answer, /^#### Friday, 1 Jan 2027/);
});

// The windows a summary shows, in minutes of its day.
function shown(summary, label) {
  const line = summary.split('\n').find((l) => l.startsWith(`- **${label}:**`));
  return [...line.matchAll(/(\d\d):(\d\d)-(\d\d):(\d\d)( next day)?/g)].map(([, a, b, c, d, next]) => [+a * 60 + +b, +c * 60 + +d + (next ? 1440 : 0)]);
}

test('every time of the day gets an answer that agrees with the windows shown', () => {
  const when = new Date('2027-01-01T18:00:00Z');
  const times = [...Array(24).keys()].map((h) => `${String(h).padStart(2, '0')}:00`);
  const first = laAsk([{ role: 'user', content: 'How is 1 Jan 2027?' }], when).report;
  // Each window's first and last minute too, where a rounding slip would show.
  for (const [a, b] of [...shown(first, 'Best times'), ...shown(first, 'Less favorable times')]) {
    for (const m of [a, b - 1, b]) if (m < 1440) times.push(`${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`);
  }
  const kinds = new Set();
  for (const time of times) {
    const { answer, system } = laAsk([{ role: 'user', content: `Is ${time} good for my meeting on 1 Jan 2027?` }], when);
    assert.equal(system, '', time);
    const minutes = +time.slice(0, 2) * 60 + +time.slice(3);
    const inside = (label) => shown(answer, label).some(([a, b]) => minutes >= a && minutes < b);
    const expected = inside('Less favorable times') ? 'falls in a less favorable time' : inside('Best times') ? "is one of the day's best times" : 'is neither one of the best times nor one to avoid';
    assert.ok(answer.includes(`**${time} ${expected}`), `${time}: ${answer.split('\n')[2]}`);
    kinds.add(expected);
  }
  assert.equal(kinds.size, 3);
});

test('Hinglish times with minutes, and midnight', () => {
  assert.equal(findTime('shaam 6:30 baje'), '18:30');
  assert.equal(findTime('raat 12:30 baje'), '00:30');
  assert.equal(findTime('subah 9:15 baje'), '09:15');
});

test('panchang on its own is today\'s full report', () => {
  assert.match(ask('Panchang').answer, /^#### Tuesday, 29 Dec 2026 · New Delhi, India\n\nSunrise/);
  assert.match(ask('show details').answer, /^#### Tuesday, 29 Dec 2026/);
});

test('a short question on another topic right after a summary is not a day report', () => {
  const when = new Date('2027-01-01T20:00:00Z');
  const first = laAsk([{ role: 'user', content: 'How will tomorrow be?' }], when);
  const reply = laAsk([
    { role: 'user', content: 'How will tomorrow be?' },
    { role: 'assistant', content: `${first.report}Fine.` },
    { role: 'user', content: 'My career in detail' },
  ], when);
  assert.equal(reply.answer, undefined);
  assert.match(reply.system, /FOCUS for this question \(career and work\)/);
});

test('show details keeps the date the summary was for', () => {
  const first = laAsk([{ role: 'user', content: 'How will tomorrow be?' }], new Date('2027-01-01T20:00:00Z'));
  const next = laAsk([
    { role: 'user', content: 'How will tomorrow be?' },
    { role: 'assistant', content: `${first.report}Fine.` },
    { role: 'user', content: 'Show details' },
  ], new Date('2027-01-02T20:00:00Z'));
  assert.match(first.report, /^#### Saturday, 2 Jan 2027/);
  assert.match(next.answer, /^#### Saturday, 2 Jan 2027/);
});

test('asking for detail on another topic is not a day report', () => {
  const when = new Date('2027-01-01T20:00:00Z');
  const first = laAsk([{ role: 'user', content: 'How will tomorrow be?' }], when);
  const reply = laAsk([
    { role: 'user', content: 'How will tomorrow be?' },
    { role: 'assistant', content: `${first.report}Fine.` },
    { role: 'user', content: 'Tell me about my career.' },
    { role: 'assistant', content: 'A career answer.' },
    { role: 'user', content: 'Tell me about my career in detail.' },
  ], when);
  assert.equal(reply.answer, undefined);
  assert.equal(reply.report, '');
  assert.match(reply.system, /FOCUS for this question \(career and work\)/);
});

test('a time beside a date is answered in code however the question is worded', () => {
  const when = new Date('2027-01-01T18:00:00Z');
  for (const q of ['Is 11 AM okay on 1 Jan 2027?', 'Should I start at 11 AM on 1 Jan 2027?', '11 AM on 1 Jan 2027?', 'Can I book it for 11 AM?', 'Is 11 AM fine for the call?']) {
    const reply = laAsk([{ role: 'user', content: q }], when);
    assert.equal(reply.system, '', q);
    assert.match(reply.answer, /\*\*11:00 falls in a less favorable time/, q);
  }
  // A time mentioned in passing, with no date and no question about it, is left to the model.
  assert.equal(laAsk([{ role: 'user', content: 'I wake up at 6 AM, what does my chart say about my health?' }], when).answer, undefined);
});

test('a time the clocks skip is explained', () => {
  const reply = laAsk([{ role: 'user', content: 'Is 2:30 AM good on 14 March 2027?' }], new Date('2027-03-10T18:00:00Z'));
  assert.equal(reply.system, '');
  assert.match(reply.answer, /^#### Sunday, 14 Mar 2027[\s\S]*\*\*02:30 does not happen on this day, because the clocks move forward then\.\*\*/);
});

test('best times end by 22:00 and the AI is asked for advice that keeps to the verdict', () => {
  const reply = laAsk([{ role: 'user', content: 'How would be my 2nd Jan?' }], new Date('2027-01-01T22:00:00Z'));
  const best = shown(reply.report, 'Best times');
  assert.ok(best.every(([, end]) => end <= 22 * 60), reply.report);
  assert.match(reply.report, /- \*\*Best times:\*\* .* · /);
  const verdict = reply.report.match(/\*\*A (good|mixed|quiet) day\./)[1];
  assert.match(reply.system, new RegExp(`do not call it better or worse than a ${verdict} day`));
  assert.match(reply.system, /give practical advice/);
  assert.doesNotMatch(reply.system, /Moon|star|nakshatra|\d\d:\d\d/);
});
