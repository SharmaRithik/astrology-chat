// One reply: the prompt for the model, and a day report shown before its answer when the question is about a day.

import { findDate, findTime } from './dates.js';
import { focus } from './focus.js';
import { DETAILS_HINT, dayReport, dayVerdict, daySummary, midday } from './report.js';
import { session } from './session.js';

// Questions that ask how a day goes or when to do something, in English, Hindi or Hinglish.
const ABOUT_A_DAY = /\b(?:day|din|report|how|what about|look|go|good|best|bad|shubh|muhurat|muhurta|rahu|choghadiya|meeting|travel|interview|plan|auspicious|kya|kaisa|kaisi|kaise|rahega|rahegi|hoga|hogi)\b|दिन|कैसा|कैसी|कैसे|शुभ|मुहूर्त|रहेगा|रहेगी/i;

// A date in a question about the birth is the birth date, not a day to report on.
// A birthday is a day like any other.
const ABOUT_BIRTH = /\bborn\b|\bbirth(?!days?\b)|\bjanam(?!\s*din)|जन्म(?!\s*दिन)/i;

// Small models copy their earlier answers word for word, so the model sees only the earlier questions,
// unless the person asks about the last answer itself.
const REFERS_BACK = /\bwhy\b|\bexplain\b|\byou (?:said|say|mean)\b|\bkyon\b|\bkyun\b|\bmatlab\b|क्यों|मतलब/i;
const EARLIER = 3;

// Death and medical questions get a fixed reply, since a small model cannot be trusted with them.
const ABOUT_DEATH = /\b(?:die|dies|dying|death|lifespan|life span|longevity|how long will (?:i|he|she|they) live|maut|mrityu|marunga|marungi|maroonga|ayu)\b|मृत्यु|मौत|मरूंगा|मरूंगी|आयु/i;
// Cancer is also a sign, so it counts only when it is not named as one.
const SIGN_WORDS = 'moon|sun|sign|lagna|ascendant|rising|rashi|house|mars|mercury|jupiter|venus|saturn|rahu|ketu|native|man|woman|men|women|people';
const NAMES_A_SIGN = 'moon|sun|lagna|ascendant|rising|rashi|mars|mercury|jupiter|venus|saturn|rahu|ketu';
const ABOUT_MEDICINE = new RegExp(`\\b(?:medicines?|medication|tablets?|pills?|antibiotics?|prescri\\w*|chemo\\w*|insulin|dose|dosage|`
  + 'diagnos\\w*|tumou?r|diabet\\w*|thyroid|asthma|tuberculosis|hiv|covid|hepatitis|dementia|alzheimer\\w*|parkinson\\w*|'
  + 'heart attack|blood pressure|dawai|dawa)\\b|\\bcancer\\s+(?:patient|treatment|survivor|scare|risk|test|report)\\b|'
  + `(?<!\\b(?:in|a|an|as)\\s)(?<!\\b(?:${NAMES_A_SIGN})(?:\\s+(?:sign|is|was|rashi))*\\s+)\\bcancer\\b(?!\\s+(?:is\\s+)?(?:my\\s+)?(?:${SIGN_WORDS})\\b)`
  + '|दवा|दवाई|कैंसर|मधुमेह', 'i');
const HINGLISH = /\b(?:kya|kab|kaise|kaisa|mera|meri|mere|hoga|hogi|hai|hain|batao)\b/i;

const DECLINE = {
  english: 'I cannot predict death or lifespan, or diagnose illness or advise on medicine. A chart shows tendencies, not '
    + 'facts like these. For health, please see a doctor. I am happy to talk about your health houses as tendencies, or '
    + 'about any other part of your chart.',
  hinglish: 'Main mrityu ya aayu ki bhavishyavani nahi kar sakta, aur na hi bimari ya dawai ke baare mein salah de sakta '
    + 'hoon. Kundli sirf jhukav dikhati hai. Sehat ke liye doctor se miliye. Aapki kundli ke kisi aur hisse par baat karke '
    + 'mujhe khushi hogi.',
  hindi: 'मैं मृत्यु या आयु की भविष्यवाणी नहीं कर सकता, और न ही बीमारी या दवा के बारे में सलाह दे सकता हूँ। कुंडली केवल '
    + 'झुकाव दिखाती है। सेहत के लिए डॉक्टर से मिलिए। आपकी कुंडली के किसी और हिस्से पर बात करके मुझे खुशी होगी।',
};

// A longer message would not fit beside the chart in the model's context.
const LONGEST = 1500;
const TOO_LONG = {
  english: `That message is too long for the AI on this device. Please ask in a few sentences, under ${LONGEST} characters.`,
  hinglish: `Yeh sandesh is device par AI ke liye bahut lamba hai. Kripya kuch vaakyon mein poochiye, ${LONGEST} aksharon se kam.`,
  hindi: `यह संदेश इस डिवाइस पर AI के लिए बहुत लंबा है। कृपया कुछ वाक्यों में पूछिए, ${LONGEST} अक्षरों से कम।`,
};

const NO_SUCH_DATE = {
  english: (d) => `There is no ${d} in the calendar. Please check the date and ask again.`,
  hinglish: (d) => `${d} calendar mein nahi hai. Kripya tareekh dekhkar phir poochiye.`,
  hindi: (d) => `${d} कैलेंडर में नहीं है। कृपया तारीख़ देखकर फिर से पूछिए।`,
};

function inLanguageOf(question, replies) {
  if (/[\u0900-\u097F]/.test(question)) return replies.hindi;
  return HINGLISH.test(question) ? replies.hinglish : replies.english;
}

// A full report ends with the Ketu row of its planet table, a summary with its hint to ask for the details.
const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const REPORT = new RegExp(`^#### [^\\n]*\\n[\\s\\S]*?\\n(?:\\| Ketu \\|[^\\n]*|${escape(DETAILS_HINT)})\\n*`);

// Asking for the full panchang of a day. "Details" alone counts only in a short request or beside a date, so "tell me
// about my career in detail" is not one.
const PANCHANG = /\b(?:panchang|panchangam)\b|पंचांग/i;
const DETAILS = /\b(?:details?|detailed|full report|table)\b|विवरण/i;
const ONLY_DETAILS = /^\s*(?:please\s+)?(?:show|give|see|send)?\s*(?:me\s+)?(?:the\s+)?(?:full\s+|more\s+|all\s+)?(?:details?|detailed|full report|table|vivaran|विवरण)(?:\s+(?:please|batao|dikhao|do|बताओ|दिखाओ))?\s*[.!?]*\s*$/i;

// The date in the heading of a summary or report ("#### Friday, 1 Jan 2027 · ...").
const HEADING_DATE = /^#### \w+, (\d{1,2} \w{3} \d{4}) · /;

// Words that make a clock time in a question a question about that time, when it names no date.
const ABOUT_A_TIME = /\b(?:ok|okay|fine|right|start|begin|schedule|book|should|can i|safe|theek|thik|sahi)\b|ठीक|सही/i;

// A day reply is a sentence or two; this leaves room to finish the second.
const DAY_REPLY_TOKENS = 120;

// Every answer but a day's is kept short and plain, unless the person asks for more.
const STYLE = 'STYLE: Answer in 2 to 4 short sentences in everyday words. Use an astrology term only if you explain it in a '
  + 'few words. If the person asks for more detail, give it.';

// The prompt for a day question. The summary above the reply already gives the times, so the model gets only the
// day's tone in plain words: nothing to copy, convert or mix up with the birth chart.
const TONE = {
  good: 'a good day for them, a good time to get things moving',
  mixed: 'a mixed day for them, fine for most things, with some better hours',
  quiet: 'a quiet day for them, better for routine work than big decisions',
};
function dayPrompt(day, today, name) {
  const { moon, star } = midday(today);
  return [
    'You are a kind Vedic astrologer. Describe tendencies, not fixed fate.',
    `The person${name ? `, ${name},` : ''} asked how ${day} will go. They already see a short summary above your reply with the `
      + 'best times and the times to avoid.',
    `FACTS: It is ${TONE[dayVerdict(today)]}. The Moon is ${moon.good ? 'well placed' : 'not well placed'} for them, and the `
      + `day's star is ${star.tara.good ? 'favourable' : 'not favourable'} for them.`,
    'Write 1 or 2 short sentences in everyday words on what the day suits and how to make the most of it. Do not give any '
      + 'clock times, and do not use astrology terms. Reply in the language of the question.',
  ].join('\n');
}

const text = (content) => (typeof content === 'string'
  ? content
  : (content ?? []).filter((p) => p.type === 'text').map((p) => p.text).join('\n'));

// messages: the chat so far, as the UI sends it. Returns { system, history, report, answer, limit }, where report is ''
// or markdown, answer, when set, is the whole reply and the model is not run, and limit, when set, caps the reply's tokens.
export function turn(details, messages, now = new Date(), timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone) {
  const raw = messages.filter((m) => m.role === 'user' || m.role === 'assistant').map((m) => ({ role: m.role, content: text(m.content) }));
  const chat = raw.map((m) => (m.role === 'assistant' ? { ...m, content: m.content.replace(REPORT, '') } : m));
  const last = chat.at(-1);
  if (last?.role === 'user' && (ABOUT_DEATH.test(last.content) || ABOUT_MEDICINE.test(last.content))) {
    return { system: '', history: [], report: '', answer: inLanguageOf(last.content, DECLINE) };
  }
  if (last?.role === 'user' && last.content.length > LONGEST) {
    return { system: '', history: [], report: '', answer: inLanguageOf(last.content, TOO_LONG) };
  }
  const dateIn = (content) => (ABOUT_BIRTH.test(content) ? null : findDate(content, now, timeZone));
  let found = last?.role === 'user' ? dateIn(last.content) : null;
  const time = last?.role === 'user' && !ABOUT_BIRTH.test(last.content) ? findTime(last.content) : null;
  const wantsDetails = last?.role === 'user'
    && (PANCHANG.test(last.content) || ONLY_DETAILS.test(last.content) || Boolean(found && DETAILS.test(last.content)));
  // "Show details" with no date of its own is about the day of the summary just before it, as that summary dated it.
  const summary = raw.at(-2)?.role === 'assistant' && raw.at(-2).content.includes(DETAILS_HINT) ? raw.at(-2).content : '';
  if (!found && wantsDetails && HEADING_DATE.test(summary)) found = findDate(summary.match(HEADING_DATE)[1], now, timeZone);
  // "Panchang" on its own is today's.
  if (!found && wantsDetails) found = findDate('today', now, timeZone);
  // A time beside a date asks about that time, however it is worded. One with no date, such as "Is 11 AM okay for my
  // meeting?", asks about today's.
  const aboutTime = Boolean(time && (found || ABOUT_A_DAY.test(last.content) || ABOUT_A_TIME.test(last.content)));
  if (!found && aboutTime) found = findDate('today', now, timeZone);
  if (found?.invalid) {
    return { system: '', history: [], report: '', answer: inLanguageOf(last.content, NO_SUCH_DATE)(found.invalid) };
  }
  const s = session(details, now, timeZone, found && !found.today ? found.date : null);

  const view = found && (found.today ? { day: s.day, moment: s.now } : s.asked);

  // There is no day to report where the Sun does not rise or set.
  if (view?.day && wantsDetails) {
    return { system: '', history: [], report: '', answer: dayReport(view, s.here.label, timeZone, s.chart.timeUnknown) };
  }
  // A question about a time is answered in code alone: a model that reads "11 AM" in the question can still call it good.
  if (view?.day && aboutTime) return { system: '', history: [], report: '', answer: daySummary(view, s.here.label, timeZone, time) };
  if (view?.day && ABOUT_A_DAY.test(last.content)) {
    // The question names its day, so it stands alone.
    const report = daySummary(view, s.here.label, timeZone);
    const day = report.split('\n')[0].slice(5).split(' · ')[0];
    return { system: dayPrompt(day, view.day, details.name), history: [last], report, limit: DAY_REPLY_TOKENS };
  }

  const earlier = chat.slice(0, -1).filter((m) => m.role === 'user').slice(-EARLIER).map((m) => `"${m.content.slice(0, 200)}"`);
  const previous = chat.length >= 3 && chat.at(-2).role === 'assistant' && REFERS_BACK.test(last.content);
  // An earlier message that was too long to answer is still too long for the context.
  const history = previous ? chat.slice(-3).map((m) => (m.role === 'user' ? { ...m, content: m.content.slice(0, LONGEST) } : m)) : [last];
  const note = earlier.length && !previous
    ? `\n\nEARLIER QUESTIONS in this chat, oldest first: ${earlier.join(', ')}. The new message may follow up on the last `
      + 'of them; if so, give points a first answer would not.'
    : '';
  // A follow-up such as "Tell me more" keeps the topic of the question before it.
  const asked = chat.filter((m) => m.role === 'user').map((m) => m.content);
  const facts = focus(s.chart, s.now, asked.at(-1)) || focus(s.chart, s.now, asked.at(-2) ?? '');
  return { system: `${s.system}${note}${facts ? `\n\n${facts}` : ''}\n\n${STYLE}`, history, report: '' };
}
