// One reply: the prompt for the model, and a day report shown before its answer when the question is about a day.

import { findDate } from './dates.js';
import { focus } from './focus.js';
import { dayReport } from './report.js';
import { session } from './session.js';

// Questions that ask how a day goes or when to do something, in English, Hindi or Hinglish.
const ABOUT_A_DAY = /\b(?:day|din|report|how|what about|look|go|good|best|bad|shubh|muhurat|muhurta|rahu|choghadiya|meeting|travel|interview|plan|auspicious|kya|kaisa|kaisi|kaise|rahega|rahegi|hoga|hogi)\b|दिन|कैसा|कैसी|कैसे|शुभ|मुहूर्त|रहेगा|रहेगी/i;

// A date in a question about the birth is the birth date, not a day to report on.
const ABOUT_BIRTH = /\bborn\b|\bbirth|\bjanam|जन्म/i;

// Small models copy their earlier answers word for word, so the model sees only the earlier questions,
// unless the person asks about the last answer itself.
const REFERS_BACK = /\bwhy\b|\bexplain\b|\byou (?:said|say|mean)\b|\bkyon\b|\bkyun\b|\bmatlab\b|क्यों|मतलब/i;
const EARLIER = 3;

// A report always ends with the Ketu row of its planet table.
const REPORT = /^#### [^\n]*\n[\s\S]*?\n\| Ketu \|[^\n]*\n*/;

const text = (content) => (typeof content === 'string'
  ? content
  : (content ?? []).filter((p) => p.type === 'text').map((p) => p.text).join('\n'));

// messages: the chat so far, as the UI sends it. Returns { system, history, report }, where report is '' or markdown.
export function turn(details, messages, now = new Date(), timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone) {
  const chat = messages
    .filter((m) => m.role === 'user' || m.role === 'assistant')
    .map((m) => ({ role: m.role, content: m.role === 'assistant' ? text(m.content).replace(REPORT, '') : text(m.content) }));
  const last = chat.at(-1);
  const found = last?.role === 'user' && !ABOUT_BIRTH.test(last.content) ? findDate(last.content, now, timeZone) : null;
  const s = session(details, now, timeZone, found && !found.today ? found.date : null);

  const view = found && (found.today ? { day: s.day, moment: s.now } : s.asked);

  // There is no day to report where the Sun does not rise or set.
  if (view?.day && ABOUT_A_DAY.test(last.content)) {
    // The question names its day, so it stands alone.
    const report = dayReport(view, s.here.label, timeZone);
    const day = report.split('\n')[0].slice(5).split(' · ')[0];
    const note = `DAY QUESTION: the person asked about ${day} and already sees a table for it above your reply, with its good `
      + `times, times to avoid and planets. In 4 to 6 sentences, explain from the ${found.today ? 'TODAY' : 'DAY ASKED ABOUT'} `
      + 'section how the day looks for them: the Moon and nakshatra for them, the dasha, and which part of the day suits '
      + 'action. Do not repeat the table. Reply in the language of the question.';
    return { system: `${s.system}\n\n${note}`, history: [last], report };
  }

  const earlier = chat.slice(0, -1).filter((m) => m.role === 'user').slice(-EARLIER).map((m) => `"${m.content.slice(0, 200)}"`);
  const previous = chat.length >= 3 && chat.at(-2).role === 'assistant' && REFERS_BACK.test(last.content);
  const history = previous ? chat.slice(-3) : [last];
  const note = earlier.length && !previous
    ? `\n\nEARLIER QUESTIONS in this chat, oldest first: ${earlier.join(', ')}. The new message may follow up on the last `
      + 'of them; if so, give points a first answer would not.'
    : '';
  // A follow-up such as "Tell me more" keeps the topic of the question before it.
  const asked = chat.filter((m) => m.role === 'user').map((m) => m.content);
  const facts = focus(s.chart, s.now, asked.at(-1)) || focus(s.chart, s.now, asked.at(-2) ?? '');
  return { system: s.system + note + (facts ? `\n\n${facts}` : ''), history, report: '' };
}
