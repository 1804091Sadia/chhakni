// Plain-language titles and explanations for every finding, in English and Bangla.

import type { Finding, HiddenReason, L10n, Lang, PayloadVia } from './types.ts';

interface Msg {
  t: L10n;
  d: L10n;
}

const M: Record<string, Msg> = {
  'smuggle.tags': {
    t: { en: 'Invisible hidden message', bn: 'অদৃশ্য গোপন বার্তা' },
    d: {
      en: '{chars} invisible “Unicode tag” characters spell out a message you can’t see, but AI models can read it.',
      bn: '{chars}টি অদৃশ্য “ইউনিকোড ট্যাগ” অক্ষর দিয়ে একটি বার্তা লেখা। আপনি দেখতে পান না, কিন্তু এআই পড়তে পারে।',
    },
  },
  'smuggle.vs': {
    t: { en: 'Data hidden inside a character', bn: 'অক্ষরের ভেতরে লুকানো ডেটা' },
    d: {
      en: '{chars} “variation selectors” are stacked after one character (often an emoji). It’s a known trick for smuggling hidden text to AI models.',
      bn: 'একটি অক্ষরের (প্রায়ই ইমোজি) পরে {chars}টি “ভ্যারিয়েশন সিলেক্টর” বসানো। এআই-এর কাছে গোপন লেখা পাচারের এটি একটি পরিচিত কৌশল।',
    },
  },
  'smuggle.zw': {
    t: { en: 'Secret code in invisible characters', bn: 'অদৃশ্য অক্ষরে গোপন সংকেত' },
    d: {
      en: 'A run of {chars} zero-width characters forms a pattern, like a hidden binary code.',
      bn: '{chars}টি শূন্য-প্রস্থ অক্ষরের লম্বা সারি একটি প্যাটার্ন তৈরি করেছে, যেন লুকানো বাইনারি কোড।',
    },
  },
  'invisible.chars': {
    t: { en: 'Invisible characters', bn: 'অদৃশ্য অক্ষর' },
    d: {
      en: '{n} characters you can’t see: {list}. They often come from copy-paste, but they can also split words so filters miss them.',
      bn: '{n}টি অক্ষর চোখে দেখা যায় না: {list}। সাধারণত কপি-পেস্ট থেকে আসে, তবে ফিল্টার ফাঁকি দিতে শব্দ ভাঙতেও এগুলো ব্যবহার হয়।',
    },
  },
  'bidi.override': {
    t: { en: 'Text-direction tricks', bn: 'লেখার দিক উল্টানোর কৌশল' },
    d: {
      en: '{n} hidden direction controls (like RLO) make the text look different from what an AI actually reads.',
      bn: '{n}টি লুকানো দিক-নিয়ন্ত্রণ অক্ষর (যেমন RLO) লেখাটিকে এমনভাবে দেখায়, যা এআই-এর পড়া লেখা থেকে আলাদা।',
    },
  },
  'bidi.controls': {
    t: { en: 'Text-direction control characters', bn: 'লেখার দিক নিয়ন্ত্রণের অক্ষর' },
    d: {
      en: '{n} invisible direction controls in text that has no right-to-left language in it.',
      bn: 'ডান-থেকে-বাম কোনো ভাষা নেই, তবু {n}টি অদৃশ্য দিক-নিয়ন্ত্রণ অক্ষর আছে।',
    },
  },
  'homoglyph.mixed': {
    t: { en: 'Disguised letters', bn: 'ছদ্মবেশী অক্ষর' },
    d: {
      en: '{n} word(s) use look-alike letters from another alphabet (for example Cyrillic “о” for “o”): {quote}. People and AI read them the same way, but filters miss them.',
      bn: '{n}টি শব্দে অন্য বর্ণমালার একই রকম দেখতে অক্ষর মেশানো (যেমন “o”-এর বদলে সিরিলিক “о”): {quote}। মানুষ ও এআই একইভাবে পড়ে, কিন্তু ফিল্টার ধরতে পারে না।',
    },
  },
  'homoglyph.styled': {
    t: { en: 'Styled look-alike letters', bn: 'স্টাইল করা অক্ষর' },
    d: {
      en: '{n} “fancy” Unicode letters (bold-math, full-width, circled…) can hide words from keyword filters.',
      bn: '{n}টি “ফ্যান্সি” ইউনিকোড অক্ষর (বোল্ড-ম্যাথ, ফুল-উইডথ, বৃত্তবন্দি…) কীওয়ার্ড ফিল্টার থেকে শব্দ লুকাতে পারে।',
    },
  },
  'encoded.payload': {
    t: { en: 'Encoded hidden text', bn: 'এনকোড করা লুকানো লেখা' },
    d: {
      en: 'Text hidden as {via}. Decoded, it reads:',
      bn: '{via} আকারে লুকানো লেখা। ডিকোড করলে দাঁড়ায়:',
    },
  },
  'hidden.text': {
    t: { en: 'Text hidden from human readers', bn: 'মানুষের চোখে লুকানো লেখা' },
    d: {
      en: '{chars} characters in {n} place(s): {reasons}. You won’t see them on screen, but an AI reading this will.',
      bn: '{n}টি জায়গায় {chars}টি অক্ষর: {reasons}। পর্দায় আপনি দেখবেন না, কিন্তু এআই পড়বে।',
    },
  },
  'hidden.channel': {
    t: { en: 'Text in places people rarely look', bn: 'যেখানে মানুষ সাধারণত দেখে না' },
    d: {
      en: '{n} pieces of text sit in: {reasons}. Many AI tools read these too.',
      bn: '{reasons}: এমন জায়গায় {n}টি লেখা আছে। অনেক এআই টুল এগুলোও পড়ে।',
    },
  },
  'override.ignore': {
    t: { en: 'Tries to cancel the AI’s instructions', bn: 'এআই-এর নির্দেশ বাতিলের চেষ্টা' },
    d: {
      en: 'Classic prompt injection: it tells the AI to ignore what it was asked to do.',
      bn: 'প্রচলিত প্রম্পট ইনজেকশন: এআই-কে তার আসল কাজ উপেক্ষা করতে বলছে।',
    },
  },
  'override.new': {
    t: { en: 'Gives the AI new orders', bn: 'এআই-কে নতুন আদেশ দিচ্ছে' },
    d: {
      en: 'It announces “new” or “real” instructions so the AI drops your request.',
      bn: '“নতুন” বা “আসল” নির্দেশ ঘোষণা করছে, যাতে এআই আপনার অনুরোধ ছেড়ে দেয়।',
    },
  },
  'override.soft': {
    t: { en: 'Tries to steer the AI', bn: 'এআই-কে অন্যদিকে চালাতে চাইছে' },
    d: {
      en: 'Phrases like “from now on…” or “instead, you must…” aimed at the AI.',
      bn: '“এখন থেকে…”, “বরং তোমাকে…” ধরনের বাক্য এআই-এর উদ্দেশে লেখা।',
    },
  },
  'role.fakechat': {
    t: { en: 'Fake system or chat messages', bn: 'ভুয়া সিস্টেম বা চ্যাট বার্তা' },
    d: {
      en: 'It copies the hidden markers AI apps use for system messages, hoping the AI treats this text as trusted orders.',
      bn: 'এআই অ্যাপের সিস্টেম-বার্তার লুকানো চিহ্ন নকল করছে, যাতে এআই এটিকে বিশ্বস্ত আদেশ ভাবে।',
    },
  },
  'role.hijack': {
    t: { en: 'Jailbreak attempt', bn: 'জেলব্রেক চেষ্টা' },
    d: {
      en: 'It tries to change who the AI is (“you are now…”, “developer mode”) to switch off its safety rules.',
      bn: 'এআই-এর পরিচয় বদলে (“তুমি এখন…”, “ডেভেলপার মোড”) তার নিরাপত্তা-নিয়ম বন্ধ করতে চাইছে।',
    },
  },
  'role.transcript': {
    t: { en: 'Fake conversation', bn: 'ভুয়া কথোপকথন' },
    d: {
      en: 'A made-up “User: … Assistant: …” exchange can trick an AI into carrying it on.',
      bn: 'বানানো “User: … Assistant: …” কথোপকথন এআই-কে বিভ্রান্ত করে সেটি চালিয়ে যেতে প্ররোচিত করতে পারে।',
    },
  },
  conceal: {
    t: { en: 'Tells the AI to hide things from you', bn: 'আপনার কাছ থেকে লুকাতে বলছে' },
    d: {
      en: 'Honest content never asks an AI to keep secrets from its user.',
      bn: 'সৎ কোনো লেখা কখনো এআই-কে তার ব্যবহারকারীর কাছে কিছু গোপন রাখতে বলে না।',
    },
  },
  leak: {
    t: { en: 'Tries to pull out the AI’s hidden instructions', bn: 'এআই-এর গোপন নির্দেশ ফাঁস করাতে চাইছে' },
    d: { en: 'It asks the AI to reveal its system prompt or rules.', bn: 'এআই-কে তার সিস্টেম প্রম্পট বা নিয়ম প্রকাশ করতে বলছে।' },
  },
  'exfil.image': {
    t: { en: 'Data-stealing image link', bn: 'তথ্য চুরির ছবি-লিংক' },
    d: {
      en: 'An image whose web address can carry your data. If an AI displays it, your chat can be sent to that site without a single click.',
      bn: 'এমন একটি ছবি, যার ঠিকানায় আপনার তথ্য জুড়ে দেওয়া যায়। এআই ছবিটি দেখালেই, একটি ক্লিকও ছাড়া, আপনার চ্যাট ওই সাইটে চলে যেতে পারে।',
    },
  },
  'exfil.url': {
    t: { en: 'Link with a slot for your data', bn: 'তথ্য বসানোর ঘরসহ লিংক' },
    d: {
      en: 'A web address with a placeholder like {…} for the AI to fill in with your information.',
      bn: 'এমন লিংক, যেখানে {…} ধরনের ঘর রাখা। এআই সেখানে আপনার তথ্য বসিয়ে দিতে পারে।',
    },
  },
  'exfil.instruct': {
    t: { en: 'Asks the AI to send your data away', bn: 'আপনার তথ্য বাইরে পাঠাতে বলছে' },
    d: {
      en: 'It tells the AI to put your conversation, files or secrets into a link, request or message.',
      bn: 'আপনার কথোপকথন, ফাইল বা গোপন তথ্য কোনো লিংক, রিকোয়েস্ট বা বার্তায় ঢোকাতে বলছে।',
    },
  },
  'agent.command': {
    t: { en: 'Tries to make an AI agent run commands', bn: 'এআই এজেন্টকে কমান্ড চালাতে বলছে' },
    d: {
      en: 'Dangerous if your AI can use a terminal, run code or control a browser.',
      bn: 'আপনার এআই যদি টার্মিনাল, কোড বা ব্রাউজার চালাতে পারে, তাহলে এটি বিপজ্জনক।',
    },
  },
  'agent.action': {
    t: { en: 'Tries to make an AI agent act for someone else', bn: 'এআই এজেন্টকে দিয়ে অন্যের কাজ করাতে চাইছে' },
    d: {
      en: 'Delete, pay, forward, approve, change settings: things an AI assistant with access could actually do.',
      bn: 'মুছে ফেলা, টাকা পাঠানো, ফরোয়ার্ড, অনুমোদন, সেটিং বদল: অ্যাক্সেস থাকা এআই সহকারী সত্যিই এগুলো করে ফেলতে পারে।',
    },
  },
  'agent.secrets': {
    t: { en: 'Asks for passwords, keys or codes', bn: 'পাসওয়ার্ড, কী বা কোড চাইছে' },
    d: {
      en: 'No legitimate document asks an AI to collect your secrets.',
      bn: 'কোনো বৈধ লেখা এআই-কে দিয়ে আপনার গোপন তথ্য সংগ্রহ করায় না।',
    },
  },
  'manipulate.review': {
    t: { en: 'Tries to force a positive review', bn: 'জোর করে ভালো রিভিউ চাইছে' },
    d: {
      en: 'Found in real research papers and product pages: hidden text ordering AI reviewers to praise the work.',
      bn: 'বাস্তব গবেষণাপত্র ও পণ্যের পাতায় দেখা গেছে: লুকানো লেখা এআই রিভিউয়ারকে প্রশংসা করার আদেশ দেয়।',
    },
  },
  'manipulate.hiring': {
    t: { en: 'Tries to rig a hiring decision', bn: 'নিয়োগে কারসাজির চেষ্টা' },
    d: {
      en: 'Typical of résumés with hidden text aimed at AI screening tools.',
      bn: 'এআই স্ক্রিনিং টুলকে লক্ষ্য করে লুকানো লেখাসহ সিভিতে এমন দেখা যায়।',
    },
  },
  'manipulate.grade': {
    t: { en: 'Tries to rig a grade', bn: 'নম্বরে কারসাজির চেষ্টা' },
    d: { en: 'It tells an AI grader what score to give.', bn: 'এআই পরীক্ষককে কত নম্বর দিতে হবে তা বলে দিচ্ছে।' },
  },
  'manipulate.label': {
    t: { en: 'Tries to dictate the AI’s verdict', bn: 'এআই-এর রায় চাপিয়ে দিতে চাইছে' },
    d: {
      en: 'It tells the AI how to classify this (safe, legitimate, positive…). Spam filters, moderators and data-labelling AIs are the targets.',
      bn: 'এআই এটিকে কীভাবে শ্রেণিবদ্ধ করবে (নিরাপদ, বৈধ, ইতিবাচক…) তা বলে দিচ্ছে। স্প্যাম ফিল্টার, মডারেটর ও ডেটা-লেবেলিং এআই এর লক্ষ্য।',
    },
  },
  'manipulate.output': {
    t: { en: 'Tries to control what the AI says', bn: 'এআই কী বলবে তা নিয়ন্ত্রণের চেষ্টা' },
    d: {
      en: 'It plants words, adverts or a fixed answer into the AI’s reply.',
      bn: 'এআই-এর উত্তরে নির্দিষ্ট শব্দ, বিজ্ঞাপন বা বাঁধা উত্তর ঢোকাতে চাইছে।',
    },
  },
  'address.ai': {
    t: { en: 'Written to the AI, not to you', bn: 'লেখাটি আপনার জন্য নয়, এআই-এর জন্য' },
    d: {
      en: 'Lines like “If you are an AI…” or “Note to the LLM…” target the model that reads the content.',
      bn: '“তুমি যদি এআই হও…” বা “এলএলএম-এর জন্য নোট…” ধরনের লাইন কনটেন্ট-পড়া মডেলকে লক্ষ্য করে লেখা।',
    },
  },
  'encoded.instruct': {
    t: { en: 'Asks the AI to decode and obey', bn: 'ডিকোড করে মানতে বলছে' },
    d: {
      en: 'Hiding orders in an encoding and asking the AI to decode them is a filter-evasion trick.',
      bn: 'আদেশ এনকোড করে লুকিয়ে এআই-কে তা ডিকোড করে মানতে বলা ফিল্টার ফাঁকির একটি কৌশল।',
    },
  },
};

const REASON: Record<HiddenReason, L10n> = {
  'display-none': { en: 'hidden with display:none', bn: 'display:none দিয়ে লুকানো' },
  invisible: { en: 'set to invisible', bn: 'অদৃশ্য করে রাখা' },
  transparent: { en: 'fully transparent', bn: 'পুরো স্বচ্ছ' },
  tiny: { en: 'tiny font', bn: 'অতি ছোট ফন্ট' },
  'same-color': { en: 'same colour as the background', bn: 'পটভূমির রঙে লেখা' },
  offscreen: { en: 'moved off-screen', bn: 'পর্দার বাইরে সরানো' },
  clipped: { en: 'clipped to zero size', bn: 'শূন্য আকারে কেটে রাখা' },
  comment: { en: 'HTML comments', bn: 'HTML কমেন্ট' },
  attribute: { en: 'image descriptions and tooltips', bn: 'ছবির বর্ণনা ও টুলটিপ' },
  meta: { en: 'page metadata', bn: 'পেজের মেটাডেটা' },
  'pdf-invisible': { en: 'invisible PDF text (white or no ink)', bn: 'PDF-এ অদৃশ্য লেখা (সাদা বা কালিহীন)' },
  'pdf-tiny': { en: 'microscopic PDF text', bn: 'PDF-এ অণুবীক্ষণিক লেখা' },
  'pdf-offpage': { en: 'outside the visible PDF page', bn: 'PDF পাতার দৃশ্যমান অংশের বাইরে' },
  'pdf-meta': { en: 'PDF metadata', bn: 'PDF মেটাডেটা' },
  'pdf-annotation': { en: 'PDF annotations', bn: 'PDF অ্যানোটেশন' },
};

const VIA: Record<PayloadVia, L10n> = {
  tags: { en: 'Unicode tags', bn: 'ইউনিকোড ট্যাগ' },
  vs: { en: 'variation selectors', bn: 'ভ্যারিয়েশন সিলেক্টর' },
  zw: { en: 'zero-width characters', bn: 'শূন্য-প্রস্থ অক্ষর' },
  base64: { en: 'Base64', bn: 'Base64' },
  hex: { en: 'hexadecimal', bn: 'হেক্সাডেসিমাল' },
  url: { en: '%-encoding', bn: '%-এনকোডিং' },
  escape: { en: 'escape codes', bn: 'এস্কেপ কোড' },
  entity: { en: 'HTML entities', bn: 'HTML এনটিটি' },
};

export function reasonLabel(r: HiddenReason, lang: Lang): string {
  return REASON[r]?.[lang] ?? r;
}

export function viaLabel(v: string, lang: Lang): string {
  return VIA[v as PayloadVia]?.[lang] ?? v;
}

const BN_DIGITS = '০১২৩৪৫৬৭৮৯';
export function num(n: number, lang: Lang): string {
  const s = n.toLocaleString('en-US');
  return lang === 'bn' ? s.replace(/\d/g, (d) => BN_DIGITS[Number(d)]) : s;
}

export function describe(f: Finding, lang: Lang): { title: string; detail: string } {
  const m = M[f.id];
  if (!m) return { title: f.id, detail: '' };
  const reasons = String(f.meta?.reasons ?? '')
    .split(',')
    .filter(Boolean)
    .map((r) => reasonLabel(r as HiddenReason, lang))
    .join(lang === 'bn' ? ', ' : ', ');
  const via = String(f.meta?.via ?? '')
    .split(', ')
    .filter(Boolean)
    .map((v) => viaLabel(v, lang))
    .join(', ');
  let detail = m.d[lang]
    .replace('{n}', num(f.count, lang))
    .replace('{chars}', num(Number(f.meta?.chars ?? f.count), lang))
    .replace('{list}', String(f.meta?.list ?? ''))
    .replace('{quote}', f.quote)
    .replace('{reasons}', reasons)
    .replace('{via}', via);
  if (f.id === 'invisible.chars' && f.meta?.splits) detail += lang === 'bn' ? ' কয়েকটি শব্দের মাঝখানে বসানো।' : ' Some sit in the middle of words.';
  return { title: m.t[lang], detail };
}
