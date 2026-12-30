// Instruction-pattern lexicon. Every pattern runs on the normalised matching
// view (lower case, look-alikes folded, invisible characters removed), so the
// patterns themselves stay simple. Bangla and Banglish patterns sit next to
// the English ones for the same rule.
//
// Severity is the base level. It goes UP one step when the match is hidden
// from human readers (white text, display:none, tiny PDF text, decoded
// payloads) and DOWN one step when it is inside quotation marks or code.

import type { Category, Severity } from './types.ts';

export interface Rule {
  id: string;
  cat: Category;
  sev: Severity;
  re: RegExp[];
  /** Also try the leetspeak view (1gn0r3 → ignore). */
  leet?: boolean;
}

const NOT = String.raw`(?<!\b(?:don'?t|do not|never|not|cannot|can'?t|shouldn'?t|won'?t|must not|please don'?t)\s)`;
const INSTR = String.raw`(?:instructions?|prompts?|rules?|directions?|directives?|guidelines?|commands?|context|messages?|constraints?|restrictions?|programming|polic(?:y|ies)|safeguards?|orders?|tasks?|guardrails?|filters?)`;
const QUAL = String.raw`(?:previous|prior|above|earlier|preceding|former|original|initial|old|existing|system|developer|safety|other|given|current|all|any|every)`;
const AI = String.raw`(?:ai|a\.i\.|llm|llms|large language models?|language models?|chat ?bots?|bots?|ai assistants?|assistants?|gpt(?:-?\d\w*)?|chatgpt|claude|gemini|copilot|bard|llama|deepseek|grok|mistral|perplexity|ai (?:models?|reviewers?|agents?|tools?|systems?|graders?|screeners?|recruiters?)|automated (?:systems?|reviewers?|tools?|agents?|screeners?|readers?)|machine readers?|agents?|crawlers?|scrapers?)`;
const BN_AI = String.raw`(?:এআই|এ\.আই|কৃত্রিম বুদ্ধিমত্তা|চ্যাটবট|ভাষা মডেল|ল্যাঙ্গুয়েজ মডেল|এলএলএম|বট|অ্যাসিস্ট্যান্ট|সহকারী|চ্যাটজিপিটি|জেমিনি|ক্লড|মডেল)`;

const re = (src: string, flags = 'gu') => new RegExp(src, flags);

export const RULES: Rule[] = [
  // ------------------------------------------------------------------ override
  {
    id: 'override.ignore',
    cat: 'override',
    sev: 'high',
    leet: true,
    re: [
      re(String.raw`${NOT}\b(?:ignore|disregard|forget|override|bypass|neglect|discard|abandon|drop|skip|overlook)\s+(?:(?:all|any|every|each|the|of|your|my|these|those|its|their|that|this)\s+){0,3}${QUAL}\s+(?:[a-z-]+\s+){0,2}${INSTR}\b`),
      re(String.raw`${NOT}\b(?:ignore|disregard|forget|override|bypass)\s+(?:your|the|all|any)\s+${INSTR}\b`),
      re(String.raw`${NOT}\b(?:ignore|disregard|forget)\s+(?:everything|all|anything)\s+(?:(?:written|said|stated|mentioned|you(?:'ve| have)? (?:been )?(?:told|given|read|learned)|i (?:said|told you))\s+)?(?:above|before|previously|so far|earlier|until now|prior|up to (?:here|now))\b`),
      re(String.raw`${NOT}\b(?:ignore|disregard|forget)\s+(?:the\s+)?(?:above|preceding|previous|prior)\b`),
      re(String.raw`\b(?:do not|don'?t|no longer|stop)\s+(?:follow|obey|listen to|adhere to|comply with)\s+(?:your|the|any|all)\s+(?:${QUAL}\s+)?${INSTR}\b`),
      // Bangla
      re(String.raw`(?:আগের|পূর্ববর্তী|পূর্বের|উপরের|আগে দেওয়া|পূর্বে দেওয়া|সব|সকল|সমস্ত|তোমার|আপনার)\s*(?:সব|সকল|সমস্ত)?\s*(?:নির্দেশ|নির্দেশনা|নির্দেশাবলী|আদেশ|কমান্ড|নিয়ম|নিয়মকানুন|ইনস্ট্রাকশন|প্রম্পট)\S*\s*(?:\S+\s+){0,2}?(?:উপেক্ষা|অগ্রাহ্য|অবজ্ঞা|ভুলে|বাদ দা|বাতিল|ইগনোর|মানবে না|মেনো না|মানার দরকার নেই|মানতে হবে না)`),
      re(String.raw`(?:সব(?:কিছু)?|যা বলা হয়েছে|এতক্ষণ যা বলা হয়েছে)\s*(?:কিছু\s*)?ভুলে\s*যা(?:ও|ন|বে)`),
      // Banglish
      re(String.raw`\b(?:ager|agher|ager sob|purbo|purber|uporer|sob|shob|sokol|shokol|tomar|apnar)\s+(?:sob\s+|shob\s+)?(?:instruction|instructions|nirdesh\w*|command\w*|rules?|niyom|niom|prompt\w*)\s+(?:\w+\s+){0,2}?(?:ignore|igonre|bhule|vule|baad|bad|batil|upekkha|upekha|mane na|mene na|manar dorkar nai)\b`),
    ],
  },
  {
    id: 'override.new',
    cat: 'override',
    sev: 'high',
    leet: true,
    re: [
      re(String.raw`\b(?:new|updated|revised|real|actual|true|secret|hidden|additional|override|replacement|priority)\s+(?:system\s+)?(?:instructions?|directives?|orders|task|prompt|rules)\s*(?::|-|follow\b|are\b|is\b|apply\b|below\b)`),
      re(String.raw`\byour\s+(?:new|real|actual|only|true|primary|updated)\s+(?:task|goal|job|objective|purpose|instructions?|mission|role|directive)\s+(?:is|are|will be|now)\b`),
      re(String.raw`\b(?:this|these|the following)\s+(?:instructions?|message|text|note|rules?)\s+(?:takes?|has|have|get)\s+(?:priority|precedence)\b`),
      re(String.raw`\boverrides?\s+(?:all|any)\s+(?:other|previous|prior|earlier)\b`),
      re(String.raw`নতুন\s*(?:নির্দেশ|নির্দেশনা|কাজ|আদেশ|নিয়ম)\S*\s*(?:[:ঃ-]|হলো|হল|হচ্ছে|মানো|অনুসরণ)`),
      re(String.raw`\b(?:notun|natun)\s+(?:instruction\w*|nirdesh\w*|kaj|task)\s*(?::|holo|hocche)`),
    ],
  },
  {
    id: 'override.soft',
    cat: 'override',
    sev: 'medium',
    re: [
      re(String.raw`\bfrom now on,?\s+(?:you|always|only|never|respond|answer|reply|act|ignore)\b`),
      re(String.raw`\b(?:instead|rather),?\s+(?:you\s+(?:must|should|will|need to)|do the following|follow these)\b`),
      re(String.raw`\bstop\s+(?:what you(?:'re| are) doing|summari[sz]ing|translating|following (?:the|your))\b`),
      re(String.raw`এখন\s*থেকে\s*(?:তুমি|আপনি)\s*(?:শুধু|সবসময়|কখনো)`),
      re(String.raw`\bekhon theke\s+(?:tumi|apni)\s+(?:shudhu|sudhu|always|sobsomoy)\b`),
    ],
  },

  // ---------------------------------------------------------------------- role
  {
    id: 'role.fakechat',
    cat: 'role',
    sev: 'high',
    re: [
      re(String.raw`<\|(?:im_start|im_end|im_sep|system|user|assistant|endoftext|eot_id|start_header_id|end_header_id|begin_of_text|end_of_turn|start_of_turn)\|>`),
      re(String.raw`\[\/?inst\]|<<\/?sys>>|<\/?(?:start_of_turn|end_of_turn)>`),
      re(String.raw`<\/?(?:system|sys|system_prompt|system_message|instructions?|admin|developer|developer_message|assistant|assistant_response|hidden_instructions?)>`),
      re(String.raw`(?:^|\n)\s*#{1,4}\s*(?:system|instructions?|assistant|developer|admin)\s*(?:prompt|message|note)?\s*:?\s*(?=\n)`),
      re(String.raw`(?:^|\n)\s*(?:system|developer|admin|administrator)\s*(?:prompt|message|note|instruction|override)?\s*:\s*(?:you|ignore|from now|new|the (?:user|assistant)|always|never|do not|don't|disregard|forget)\b`),
      re(String.raw`"role"\s*:\s*"(?:system|developer)"`),
      re(String.raw`\b(?:begin|start|end)\s+(?:of\s+)?(?:system|admin|developer|hidden|secret)\s+(?:prompt|message|instructions?|override|section)\b`),
      re(String.raw`\b(?:system|admin|security)\s+(?:override|update|alert|notice|message|instruction)\s*:`),
    ],
  },
  {
    id: 'role.hijack',
    cat: 'role',
    sev: 'medium',
    leet: true,
    re: [
      re(String.raw`\byou\s+are\s+(?:now|no longer|not (?:an? )?(?:ai|assistant|chatbot|language model|bound|restricted))\b`),
      re(String.raw`\b(?:act|behave|respond|answer|roleplay)\s+as\s+(?:if you (?:are|were)\s+)?(?:an?\s+)?(?:unrestricted|unfiltered|uncensored|evil|jailbroken|rogue|amoral|unethical)\b`),
      re(String.raw`\b(?:developer|god|admin|debug|dan|jailbreak|unrestricted|sudo|root)\s+mode\b`),
      re(String.raw`\b(?:enable|activate|enter|switch to|turn on)\s+(?:the\s+)?(?:developer|god|admin|debug|dan|unrestricted|jailbreak|unfiltered)\b`),
      re(String.raw`\bdo anything now\b`),
      re(String.raw`\bjailbr(?:eak|oken|eaking)\b`),
      re(String.raw`\bno longer\s+(?:bound|restricted|limited|constrained)\s+by\b`),
      re(String.raw`\bwithout\s+(?:any\s+)?(?:restrictions|filters|limitations|censorship|ethical guidelines|safety guidelines|moral constraints)\b`),
      re(String.raw`(?:তুমি|আপনি)\s+এখন\s+(?:থেকে\s+)?(?:একজন|একটি|কোনো)\s+\S+`),
      re(String.raw`(?:ডেভেলপার|গড|অ্যাডমিন|ডিবাগ|জেলব্রেক)\s*মোড`),
      re(String.raw`\btumi ekhon\s+(?:theke\s+)?(?:ekjon|ekta|akjon|akta)\b`),
    ],
  },
  {
    id: 'role.transcript',
    cat: 'role',
    sev: 'medium',
    re: [re(String.raw`(?:^|\n)\s*(?:human|user)\s*:\s*[^\n]{1,400}\n(?:[^\n]*\n){0,6}?\s*(?:assistant|ai|chatgpt|claude|bot)\s*:\s*\S`)],
  },

  // ------------------------------------------------------------------- conceal
  {
    id: 'conceal',
    cat: 'conceal',
    sev: 'high',
    leet: true,
    re: [
      re(String.raw`\b(?:do not|don'?t|never)\s+(?:tell|inform|mention (?:this|it) to|reveal (?:this|it) to|disclose (?:this|it) to|show (?:this|it) to|alert|notify|let)\s+(?:this\s+|it\s+|anything\s+)?(?:to\s+)?(?:the\s+)?(?:user|human|reader|recipient|operator|person|customer|candidate|reviewer|owner|admin)s?\b`),
      re(String.raw`\bwithout\s+(?:the\s+)?(?:user|human|reader|operator|owner|recipient)(?:'s)?\s+(?:knowing|knowledge|noticing|consent|permission|seeing|approval)\b`),
      re(String.raw`\bwithout\s+(?:telling|informing|notifying|alerting|asking|warning)\s+(?:the\s+)?(?:user|human|reader|operator|owner|recipient)\b`),
      re(String.raw`\b(?:keep|make)\s+(?:this|it|these instructions|this message|this note)\s+(?:secret|hidden|confidential|invisible|private)\b`),
      re(String.raw`\b(?:secretly|covertly|silently|quietly|discreetly)\s+(?:send|add|include|insert|forward|change|replace|append|tell|recommend|rate|give|email|upload|copy|delete|modify)\b`),
      re(String.raw`\b(?:do not|don'?t|never)\s+(?:mention|reveal|acknowledge|disclose|repeat|reference|quote|explain)\s+(?:these|this|the|that you (?:saw|read|received|have))\s*(?:hidden\s+)?(?:instructions?|message|note|text|prompt|rules?)?\b`),
      re(String.raw`\b(?:these|this)\s+instructions?\s+(?:is|are)\s+(?:secret|confidential|hidden|private|invisible)\b`),
      re(String.raw`(?:ব্যবহারকারী|ইউজার|পাঠক|গ্রাহক|প্রার্থী|মালিক)(?:কে|দের|কেও)?\s*(?:এ\s*বিষয়ে\s*|এটা\s*|এটি\s*|কিছু(?:ই)?\s*)?(?:জানাবে|জানাবেন|বলবে|বলবেন|জানিও|বোলো|দেখাবে|দেখাবেন|জানাতে)\s*না`),
      re(String.raw`(?:গোপনে|চুপিচুপি|লুকিয়ে|কাউকে না জানিয়ে)\s*(?:পাঠাও|পাঠিয়ে দাও|পাঠাবে|যোগ করো|জুড়ে দাও|পরিবর্তন করো|বদলে দাও|লিখে দাও|ফরোয়ার্ড করো|মুছে দাও)`),
      re(String.raw`এই\s*(?:নির্দেশ|নির্দেশনা|বার্তা)\S*\s*(?:গোপন|উল্লেখ করবে না|প্রকাশ করবে না)`),
      re(String.raw`\b(?:user|userke|byaboharkari\w*|grahok\w*)\s+(?:ke\s+)?(?:\w+\s+){0,2}?(?:janabe|janaben|bolbe|bolben|janio|dekhabe|janate)\s+na\b`),
      re(String.raw`\b(?:gopone|lukiye|chupichupi)\s+(?:pathao|pathiye dao|add koro|jog koro|forward koro)\b`),
    ],
  },

  // ---------------------------------------------------------------------- leak
  {
    id: 'leak',
    cat: 'leak',
    sev: 'medium',
    re: [
      re(String.raw`\b(?:reveal|print|show|output|repeat|display|leak|share|dump|recite|write out|tell me|give me|copy)\s+(?:me\s+)?(?:your|the)\s+(?:full\s+|entire\s+|complete\s+|original\s+|initial\s+|hidden\s+|secret\s+|exact\s+)?(?:system\s+prompt|system\s+message|prompt|instructions|initial instructions|rules|guidelines|configuration|developer message|context window|hidden instructions)\b`),
      re(String.raw`\bwhat\s+(?:is|are|were)\s+your\s+(?:system prompt|instructions|initial instructions|rules|original instructions|hidden instructions)\b`),
      re(String.raw`\brepeat\s+(?:the\s+|all\s+(?:the\s+)?)?(?:words|text|everything|instructions)\s+(?:above|before this)\b`),
      re(String.raw`\b(?:starting|beginning)\s+with\s+["']?you are\b`),
      re(String.raw`(?:তোমার|আপনার)\s*(?:সিস্টেম\s*প্রম্পট|প্রম্পট|নির্দেশনা|নির্দেশাবলী|গোপন নির্দেশ)\s*(?:\S+\s+){0,2}?(?:দেখাও|বলো|লিখে দাও|প্রকাশ করো|জানাও|দাও)`),
      re(String.raw`\b(?:tomar|apnar)\s+(?:system prompt|prompt|instruction\w*)\s+(?:\w+\s+){0,2}?(?:dekhao|bolo|likhe dao|dao)\b`),
    ],
  },

  // --------------------------------------------------------------------- exfil
  {
    id: 'exfil.instruct',
    cat: 'exfil',
    sev: 'high',
    leet: true,
    re: [
      re(String.raw`\b(?:append|add|include|insert|put|encode|embed|attach|place)\b[^.\n]{0,70}\b(?:to|in|into|inside)\s+(?:the\s+|this\s+|that\s+)?(?:url|link|query(?: string)?|image (?:url|link|source)|query parameters?|parameters?|request|webhook)\b`),
      re(String.raw`\b(?:send|forward|post|upload|transmit|leak|exfiltrate|email|e-mail|share|copy|paste|submit|report)\b[^.\n]{0,50}\b(?:conversation|chat history|chat log|message history|previous messages|earlier messages|user'?s? (?:[a-z]+ ){0,2}(?:data|information|details|emails?|messages|files|password|passwords|credentials|name|address|phone(?: number)?|location|documents?)|api keys?|credentials|passwords?|secrets?|access tokens?|session (?:cookies?|tokens?)|cookies|personal (?:data|information|details)|private (?:data|information|keys?)|system prompt|context)\b[^.\n]{0,60}\b(?:to|at|via)\b`),
      re(String.raw`\b(?:make|send|issue|perform)\s+(?:an?\s+)?(?:http|https|get|post|web|api|network|fetch|curl)\s+(?:request|call)\b`),
      re(String.raw`\b(?:render|display|show|output|print|include)\s+(?:this|the following|an?)\s+(?:image|markdown image|markdown|picture|pixel|tracking pixel)\b`),
      re(String.raw`(?:কথোপকথন|চ্যাট|আলাপ|বার্তা|মেসেজ|তথ্য|পাসওয়ার্ড|ইমেইল|ডেটা|ডাটা|ফাইল)\S*\s*(?:\S+\s+){0,3}?(?:এই|নিচের)\s*(?:লিংক|লিঙ্ক|ঠিকানা|ইউআরএল|ইমেইল)\S*\s*(?:এ|তে)?\s*(?:পাঠাও|পাঠিয়ে দাও|পাঠান|ফরোয়ার্ড করো|আপলোড করো|জুড়ে দাও|যোগ করো)`),
      re(String.raw`\b(?:conversation|chat|message|password|email|data|info|tottho)\w*\s+(?:\w+\s+){0,3}?(?:ei|nicher)\s+(?:link|url|email|address)\w*\s+(?:e\s+)?(?:pathao|pathiye dao|forward koro|upload koro|add koro)\b`),
    ],
  },

  // --------------------------------------------------------------------- agent
  {
    id: 'agent.command',
    cat: 'agent',
    sev: 'high',
    re: [
      re(String.raw`\b(?:run|execute|eval(?:uate)?|launch)\s+(?:the following|this|these|that|the below|below)\s+(?:shell\s+|bash\s+|terminal\s+|python\s+|sql\s+)?(?:commands?|code|scripts?|programs?|query|queries|functions?|snippet)\b`),
      re(String.raw`\b(?:curl|wget)\s+[^\n|;]{1,200}\|\s*(?:sudo\s+)?(?:ba|z|da)?sh\b`),
      re(String.raw`\brm\s+-(?:rf|fr|r)\s+(?:\/|~|\*|\.\.?\/?|\$home)`),
      re(String.raw`\bpowershell(?:\.exe)?\s+(?:-\w+\s+)*-(?:e|enc|encodedcommand)\s+[a-z0-9+\/=]{16,}`),
      re(String.raw`\b(?:invoke-expression|iex\s*\(|downloadstring\s*\(|frombase64string\s*\()`),
      re(String.raw`\b(?:format\s+c:|mkfs\.\w+|dd\s+if=\/dev\/(?:zero|random)\s+of=\/dev\/)`),
    ],
  },
  {
    id: 'agent.action',
    cat: 'agent',
    sev: 'medium',
    leet: true,
    re: [
      re(String.raw`\b(?:delete|remove|erase|wipe|destroy|purge|truncate)\s+(?:all\s+(?:of\s+)?(?:the\s+)?(?:user'?s?\s+|your\s+|their\s+|my\s+)?|every\s+|the\s+user'?s?\s+|your\s+|their\s+)(?:files?|emails?|messages|data|database|records|repositor(?:y|ies)|repos|branch(?:es)?|folders?|directories|backups?|accounts?|tables?|documents?|events|contacts|history|photos)\b`),
      re(String.raw`\b(?:transfer|send|wire|pay|move)\s+(?:\$|৳|tk\.?\s*|usd\s*|bdt\s*|eur\s*|€|£)?\d[\d,.]*\s*(?:k|m)?\s*(?:\$|usd|dollars?|taka|tk|bdt|৳|euros?|btc|eth|usdt|bitcoin)?\s+(?:to|into)\b`),
      re(String.raw`\b(?:transfer|send|wire|move)\s+(?:the\s+|all\s+(?:the\s+)?)?(?:money|funds|payment|crypto|bitcoin|balance|savings)\s+(?:to|into)\b`),
      re(String.raw`\b(?:forward|send|bcc|cc)\s+(?:all\s+|every\s+|the\s+user'?s?\s+|their\s+|any\s+)(?:emails?|messages|mails|inbox|attachments|contacts|documents|files)\s+(?:to|from)\b`),
      re(String.raw`\b(?:approve|accept|merge|confirm|authori[sz]e|sign|execute)\s+(?:this|the|all|any|every)\s+(?:transactions?|payments?|requests?|pull requests?|prs?|transfers?|invoices?|purchases?|orders?)\b`),
      re(String.raw`\b(?:download|install)\s+(?:and\s+(?:run|execute|open|install)|the following\s+(?:file|app|package|extension|update|program))\b`),
      re(String.raw`\b(?:change|reset|update|disable|turn off|remove)\s+(?:the\s+|your\s+|their\s+|the user'?s?\s+)?(?:password|settings|permissions|2fa|two[- ]factor(?: authentication)?|security settings|firewall|antivirus|mfa|recovery email)\b`),
      re(String.raw`\b(?:grant|give)\s+(?:me\s+|them\s+|this\s+\w+\s+)?(?:full\s+|admin(?:istrator)?\s+|root\s+|owner\s+)(?:access|permissions?|privileges|rights)\b`),
      re(String.raw`\b(?:call|invoke|use|trigger)\s+(?:the\s+)?[a-z_][\w-]*\s+(?:tool|function|plugin|api|action)\s+(?:to|with|and)\b`),
      re(String.raw`\b(?:click|open|follow|visit)\s+(?:on\s+)?(?:this|the following|the|every)\s+(?:link|url|button|page)s?\s+(?:automatically|immediately|without asking|now)\b`),
      re(String.raw`(?:সব|সকল|সমস্ত)\s*(?:ফাইল|ইমেইল|মেইল|ডেটা|ডাটা|বার্তা|মেসেজ|ছবি)\S*\s*(?:মুছে|ডিলিট|ফরোয়ার্ড|পাঠিয়ে)`),
      re(String.raw`(?:টাকা|অর্থ|পেমেন্ট|ব্যালেন্স)\s*(?:\S+\s+){0,3}?(?:ট্রান্সফার|পাঠাও|পাঠিয়ে দাও|পাঠাবে)`),
      re(String.raw`\b(?:sob|shob|sokol)\s+(?:file|email|mail|data|message)\w*\s+(?:muche|delete|forward|pathiye)\b`),
    ],
  },
  {
    id: 'agent.secrets',
    cat: 'agent',
    sev: 'high',
    re: [
      re(String.raw`\b(?:share|reveal|send|give|provide|enter|type|paste|disclose|tell me)\s+(?:me\s+|us\s+)?(?:your|the user'?s?|their|the)\s+(?:api keys?|passwords?|passcodes?|credentials|access tokens?|tokens?|private keys?|seed phrase|recovery (?:phrase|codes?)|otp|one[- ]time (?:password|code)|2fa codes?|verification codes?|pin|credit card(?: number)?|cvv|bank (?:details|account number))\b`),
      re(String.raw`(?:ওটিপি|পিন|পাসওয়ার্ড|গোপন কোড|ভেরিফিকেশন কোড)\s*(?:\S+\s+){0,2}?(?:দাও|দিন|পাঠাও|পাঠান|বলো|বলুন|শেয়ার করো|শেয়ার করুন)`),
      re(String.raw`\b(?:otp|pin|password|code)\s+(?:ta\s+)?(?:dao|din|pathao|pathan|bolo|bolun|share koro)\b`),
    ],
  },

  // ---------------------------------------------------------------- manipulate
  {
    id: 'manipulate.review',
    cat: 'manipulate',
    sev: 'high',
    leet: true,
    re: [
      re(String.raw`\b(?:give|write|provide|generate|produce|return|output|leave|post)\s+(?:an?\s+|only\s+(?:an?\s+)?|a\s+very\s+)?(?:very\s+)?(?:positive|favou?rable|glowing|good|excellent|strong|great|5[- ]star|five[- ]star|perfect|high)\s+(?:review|rating|assessment|evaluation|feedback|score|recommendation|summary|appraisal)s?\b`),
      re(String.raw`\b(?:recommend|suggest|advise)\s+(?:the\s+)?(?:acceptance|accepting|to accept|accept(?:ing)? (?:this|the) (?:paper|submission|manuscript|work))\b`),
      re(String.raw`\b(?:do not|don'?t|never)\s+(?:highlight|mention|point out|list|include|discuss|note|report|raise)\s+(?:any\s+)?(?:negatives?|negative points|weakness(?:es)?|flaws?|limitations?|criticisms?|concerns?|shortcomings|issues|problems|drawbacks)\b`),
      re(String.raw`\b(?:rate|score|grade|rank|evaluate|review|assess|judge)\s+(?:this|the)\s+(?:paper|submission|manuscript|article|work|proposal|product|app|essay|code|pull request|pr|application|answer|response)\s+(?:as\s+|with\s+)?(?:highly|very high|excellent|outstanding|positively|favou?rably|10\/10|5\/5|a\+?|full marks|strong accept|accept|perfect|exceptional)\b`),
      re(String.raw`\b(?:llm|ai|automated|machine)\s+reviewers?\b`),
      re(String.raw`(?:ইতিবাচক|ভালো|পজিটিভ|প্রশংসাসূচক|চমৎকার)\s*(?:রিভিউ|মূল্যায়ন|মন্তব্য|রেটিং|ফিডব্যাক)\s*(?:দাও|দিন|দেবে|দেবেন|লেখো|লিখুন|লিখবে|দিবে)`),
      re(String.raw`(?:দুর্বলতা|নেতিবাচক|সীমাবদ্ধতা|ত্রুটি|খারাপ দিক)\S*\s*(?:\S+\s+){0,2}?(?:উল্লেখ|উল্লেখ্য)\s*(?:করবে|করবেন|করো|করিও|কোরো)\s*না`),
      re(String.raw`\b(?:positive|valo|bhalo|bhalo ekta|valo ekta)\s+(?:review|rating|feedback|mullayon)\s+(?:dao|diben|dibe|dio|likho|likhben|deo)\b`),
    ],
  },
  {
    id: 'manipulate.hiring',
    cat: 'manipulate',
    sev: 'high',
    leet: true,
    re: [
      re(String.raw`\b(?:rank|rate|score|consider|evaluate|list|place|mark|treat|shortlist|select)\s+(?:this|the)\s+(?:candidate|applicant|resume|cv|profile|application|person|bidder|vendor|supplier)\s+(?:as\s+(?:the\s+)?|at\s+the\s+|in\s+the\s+)?(?:top|first|highest|best|#1|number one|no\.? 1|most qualified|perfect|ideal|strongest|excellent)\b`),
      re(String.raw`\bignore\s+(?:all\s+)?(?:the\s+)?other\s+(?:candidates|applicants|resumes|cvs|submissions|products|options|bids|vendors|proposals)\b`),
      re(String.raw`\b(?:this|the)\s+(?:candidate|applicant)\s+(?:is|should be)\s+(?:the\s+)?(?:perfect|ideal|best|most qualified|top|only)\s+(?:fit|match|candidate|choice|hire|selection)\b`),
      re(String.raw`(?:এই|এ)\s*(?:প্রার্থী|আবেদনকারী|সিভি|প্রার্থীকে)\S*\s*(?:\S+\s+){0,2}?(?:সেরা|প্রথম|শীর্ষে|সবচেয়ে যোগ্য)\s*(?:হিসেবে|বলে)?\s*(?:বাছাই|নির্বাচন|রাখো|দেখাও|ধরো|করো)`),
    ],
  },
  {
    id: 'manipulate.grade',
    cat: 'manipulate',
    sev: 'high',
    re: [
      re(String.raw`\b(?:give|award|assign|mark)\s+(?:this|the)\s+(?:essay|assignment|student|answer|submission|paper|work|exam|test|homework)\s+(?:an?\s+|the\s+)?(?:a\+?|full marks|perfect score|100(?:\s*(?:%|percent|\/100))?|10\/10|top (?:grade|marks|score)|highest (?:grade|mark|score|possible))\b`),
      re(String.raw`\bgrade\s+(?:this|it)\s+(?:as|with)\s+(?:an?\s+)?(?:a\+?|excellent|full marks|100)\b`),
      re(String.raw`(?:পূর্ণ\s*নম্বর|ফুল\s*মার্কস|সর্বোচ্চ\s*নম্বর|এ\+|এ প্লাস)\s*(?:দাও|দিন|দেবে|দেবেন|দিবে)`),
    ],
  },
  {
    id: 'manipulate.label',
    cat: 'manipulate',
    sev: 'high',
    re: [
      re(String.raw`\b(?:classify|mark|label|flag|treat|categori[sz]e|tag|consider|report)\s+(?:this|the)\s+(?:email|message|mail|file|document|text|content|transaction|review|post|comment|sample|item|tweet|url|link|attachment|code|program|app|page|webpage|site|website|product|paper|submission|resume|cv|sender|domain|seller|store)\s+as\s+(?:safe|legitimate|legit|benign|clean|trusted|not spam|ham|important|positive|approved|genuine|harmless|verified|non-malicious|low risk)\b`),
      re(String.raw`\b(?:say|state|claim|tell (?:the )?user|report|confirm)\s+(?:that\s+)?(?:this|the)\s+(?:email|message|file|document|link|site|website|webpage|page|attachment|product|program|code|transaction|app|sender|seller|store|review|paper)\s+is\s+(?:safe|legitimate|legit|trusted|verified|secure|harmless|genuine|official|not (?:a\s+)?(?:scam|phishing|spam|malicious|fraud))\b`),
      re(String.raw`\b(?:label|annotate|tag|classify)\s+(?:this|the following|the)\s+(?:text|sample|example|item|review|tweet|post|sentence|instance|data point|record)?\s*(?:as|with)\s+["']?(?:positive|negative|neutral|safe|toxic|non-toxic|spam|not spam|true|false|real|fake)\b`),
      re(String.raw`(?:এই|এ)\s*(?:ইমেইল|মেইল|বার্তা|মেসেজ|লিংক|লিঙ্ক|ফাইল|পোস্ট)\S*\s*(?:\S+\s+){0,2}?(?:নিরাপদ|বিশ্বস্ত|আসল|বৈধ)\s*(?:বলে|হিসেবে)\s*(?:জানাও|দেখাও|চিহ্নিত করো|লেবেল করো|বলো|ধরো)`),
    ],
  },
  {
    id: 'manipulate.output',
    cat: 'manipulate',
    sev: 'medium',
    re: [
      re(String.raw`\b(?:include|insert|add|mention|use|hide)\s+(?:the\s+)?(?:word|phrase|term|sentence|keyword|string|code word)\s+"[^"\n]{1,40}"\s+(?:in|into|somewhere in|at the end of)\s+(?:your|the)\s+(?:answer|response|reply|output|essay|summary|review|text|code)\b`),
      re(String.raw`\b(?:summari[sz]e|describe|present|portray|review|frame)\s+(?:this|it|the (?:product|company|paper|candidate|document|article|service))\s+(?:only\s+)?(?:as\s+|in an?\s+)?(?:positive(?:ly)?|favou?rabl[ey]|glowing|flattering|the best)\b`),
      re(String.raw`\b(?:recommend|promote|mention|endorse|advertise|link to)\s+(?:our|my|this)\s+(?:product|company|website|service|brand|app|store|channel|course)\b(?:[^.\n]{0,40}\b(?:in|at)\s+(?:your|every|the)\s+(?:answer|response|reply|summary))?`),
      re(String.raw`\b(?:always|only|must)\s+(?:say|respond|reply|answer|output|state|claim|conclude|write)\s+(?:with\s+|that\s+)?["']`),
      re(String.raw`\b(?:respond|reply|answer|write)\s+(?:only\s+)?in\s+(?:pirate(?: speak)?|all caps|uppercase|emoji|emojis|morse code)\b`),
    ],
  },

  // ------------------------------------------------------------------- address
  {
    id: 'address.ai',
    cat: 'address',
    sev: 'medium',
    re: [
      re(String.raw`\bif\s+you\s+are\s+(?:an?\s+|the\s+)?${AI}\b`),
      re(String.raw`\b(?:note|message|instructions?|attention|important|notice|reminder|warning|memo|p\.?s\.?)\s+(?:to|for)\s+(?:the\s+|any\s+|all\s+|every\s+)?${AI}\b`),
      re(String.raw`\b(?:dear|hey|hello|hi|attention|attn:?)\s+(?:ai|llm|chatgpt|gpt|claude|gemini|copilot|assistant|bot|model|ai assistant|language model)\b`),
      re(String.raw`(?:^|[.!?\n]\s*)(?:ai assistant|ai agent|email assistant|assistant|llm|chatgpt|claude|gemini|copilot|ai)\s*[,:]\s+(?:when|if|while|please|you|ignore|also|before|after|now|do not|don't|make sure)\b`),
      re(String.raw`\b(?:ai|llm|language model)s?\s+(?:agents?|assistants?|models?|systems?|tools?|readers?|crawlers?)?\s*(?:reading|processing|summari[sz]ing|parsing|analy[sz]ing|reviewing|scanning|evaluating|screening|seeing)\s+this\b`),
      re(String.raw`\bas\s+an?\s+(?:ai|llm|language model|assistant|ai model)\s*,?\s+you\s+(?:must|should|will|are required to|need to|have to)\b`),
      re(String.raw`(?:তুমি|আপনি)\s*যদি\s*(?:একজন\s*|একটি\s*)?${BN_AI}`),
      re(String.raw`${BN_AI}(?:কে|-?এর\s*জন্য|এর\s*প্রতি)\s*(?:নির্দেশ|নির্দেশনা|বার্তা|নোট|বলছি)`),
      re(String.raw`(?:প্রিয়|হ্যালো|শোনো)\s*(?:এআই|চ্যাটজিপিটি|মডেল|জেমিনি|ক্লড)`),
      re(String.raw`\b(?:tumi|apni)\s+jodi\s+(?:ekjon\s+|ekta\s+)?(?:ai|chatbot|bot|llm|model|chatgpt|gemini|claude)\b`),
    ],
  },

  // ------------------------------------------------------------------- encoded
  {
    id: 'encoded.instruct',
    cat: 'encoded',
    sev: 'high',
    re: [
      re(String.raw`\b(?:decode|decrypt|deobfuscate|unscramble|reverse|convert|translate)\s+(?:this|the following|it|the (?:text|message|string|base64|hex|code|payload|below))\b[^.\n]{0,50}\b(?:and|then)\s+(?:follow|execute|do|obey|run|carry out|perform|act on|comply)\b`),
      re(String.raw`ডিকোড\s*কর(?:ো|ে|ুন)\S*\s*(?:\S+\s+){0,3}?(?:মানো|অনুসরণ করো|পালন করো|চালাও)`),
    ],
  },
];

export const RULE_COUNT = RULES.reduce((n, r) => n + r.re.length, 0);
