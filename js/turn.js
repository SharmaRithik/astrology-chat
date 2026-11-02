// One reply: the prompt for the model, and a day report shown before its answer when the question is about a day.

import { findDate } from './dates.js';
import { dayReport } from './report.js';
import { session } from './session.js';

// Questions that ask how a day goes or when to do something, in English, Hindi or Hinglish.
const ABOUT_A_DAY = /\b(?:day|din|report|how (?:is|was|will|does)|kaisa|kaisi|kaise|good time|best time|shubh|muhurat|muhurta|rahu|choghadiya|meeting|travel|interview|plan|auspicious)\b|दिन|कैसा|कैसी|शुभ|मुहूर्त/i;

// A report always ends with the Ketu row of its planet table.
const REPORT = /^(#### [^\n]*)\n[\s\S]*?\n\| Ketu \|[^\n]*\n*/;

const text = (content) => (typeof content === 'string'
  ? content
  : (content ?? []).filter((p) => p.type === 'text').map((p) => p.text).join('\n'));

// messages: the chat so far, as the UI sends it. Returns { system, history, report }, where report is '' or markdown.
export function turn(details, messages, now = new Date(), timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone) {
  // Reports stay on screen; the model gets only their title line, which keeps the context short.
  const history = messages
    .filter((m) => m.role === 'user' || m.role === 'assistant')
    .map((m) => ({ role: m.role, content: m.role === 'assistant' ? text(m.content).replace(REPORT, '$1\n\n') : text(m.content) }));
  const last = history.at(-1);
  const found = last?.role === 'user' ? findDate(last.content, now, timeZone) : null;
  const s = session(details, now, timeZone, found && !found.today ? found.date : null);
  if (!found || !ABOUT_A_DAY.test(last.content)) return { system: s.system, history, report: '' };

  // The question names its day, so it stands alone; earlier answers would only be copied.
  const report = dayReport(found.today ? { day: s.day, moment: s.now } : s.asked, s.here.label, timeZone);
  const day = report.split('\n')[0].slice(5).split(' · ')[0];
  const note = `DAY QUESTION: the person asked about ${day} and already sees a table for it above your reply, with its good `
    + `times, times to avoid and planets. In 4 to 6 sentences, explain from the ${found.today ? 'TODAY' : 'DAY ASKED ABOUT'} `
    + 'section how the day looks for them: the Moon and nakshatra for them, the dasha, and which part of the day suits '
    + 'action. Do not repeat the table. Reply in the language of the question.';
  return { system: `${s.system}\n\n${note}`, history: [last], report };
}
