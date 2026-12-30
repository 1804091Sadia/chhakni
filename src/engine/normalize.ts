// Builds a "matching view" of the text that defeats common evasion tricks,
// while remembering where every character came from so evidence can be
// highlighted in the original text.
//
//   * invisible / format characters are dropped ("ig<ZWSP>nore" → "ignore")
//   * NFKC folds fullwidth and math-styled letters ("𝐢𝐠𝐧𝐨𝐫𝐞" → "ignore")
//   * Cyrillic / Greek look-alikes become Latin ("ignоre" with Cyrillic о)
//   * curly quotes and dashes are straightened, whitespace is collapsed
//   * a second "leet" view maps 1gn0r3 → ignore for the strongest rules

import { isFormatChar } from './unicode.ts';

/** Look-alike letters (lower case) → the Latin letter they imitate. */
export const CONFUSABLE: Record<string, string> = {
  // Cyrillic
  а: 'a', в: 'b', е: 'e', ё: 'e', і: 'i', ї: 'i', ј: 'j', к: 'k', м: 'm', н: 'h', о: 'o', р: 'p', с: 'c', т: 't',
  у: 'y', х: 'x', ѕ: 's', ԁ: 'd', ԛ: 'q', ԝ: 'w', һ: 'h', ӏ: 'l', ү: 'y', ь: 'b', ԍ: 'g', ɡ: 'g', ɑ: 'a', ı: 'i', ȷ: 'j',
  // Greek
  α: 'a', β: 'b', γ: 'y', ε: 'e', η: 'n', ι: 'i', κ: 'k', ν: 'v', ο: 'o', ρ: 'p', τ: 't', υ: 'u', χ: 'x', ω: 'w', ϲ: 'c', ϳ: 'j',
  // Armenian
  օ: 'o', ս: 'u', հ: 'h', ո: 'n', ց: 'g', զ: 'q',
};

const PUNCT: Record<string, string> = {
  '‘': "'", '’': "'", '‚': "'", '‛': "'", '′': "'", '´': "'", '`': '`',
  '“': '"', '”': '"', '„': '"', '‟': '"', '″': '"', '«': '"', '»': '"',
  '‐': '-', '‑': '-', '‒': '-', '–': '-', '—': '-', '―': '-', '−': '-',
};

const LEET: Record<string, string> = { '0': 'o', '1': 'i', '3': 'e', '4': 'a', '5': 's', '7': 't', '@': 'a', $: 's' };

export interface View {
  text: string;
  /** Original start offset for each UTF-16 unit of `text`. */
  starts: number[];
  /** Original end offset (exclusive) for each UTF-16 unit of `text`. */
  ends: number[];
}

export function buildView(src: string): View {
  let text = '';
  const starts: number[] = [];
  const ends: number[] = [];
  let lastSpace = true;

  const emit = (s: string, from: number, to: number) => {
    for (let k = 0; k < s.length; k++) {
      text += s[k];
      starts.push(from);
      ends.push(to);
    }
  };

  for (let i = 0; i < src.length; ) {
    const cp = src.codePointAt(i)!;
    const len = cp > 0xffff ? 2 : 1;
    const ch = src.slice(i, i + len);
    const next = i + len;
    i = next;

    if (cp === 10) {
      // keep line breaks (some rules look at line starts), drop trailing spaces before them
      if (text.endsWith(' ')) {
        text = text.slice(0, -1);
        starts.pop();
        ends.pop();
      }
      emit('\n', next - len, next);
      lastSpace = true;
      continue;
    }
    if (cp === 13) continue;
    if (isFormatChar(cp)) continue;
    if (/\s/u.test(ch) || cp === 0x3000) {
      if (!lastSpace) emit(' ', next - len, next);
      lastSpace = true;
      continue;
    }
    let out = PUNCT[ch] ?? ch.normalize('NFKC');
    out = out.toLowerCase();
    let mapped = '';
    for (const c of out) mapped += CONFUSABLE[c] ?? c;
    // NFKC can produce spaces (e.g. "℡" → "tel"); keep it simple.
    if (mapped.length) {
      emit(mapped, next - len, next);
      lastSpace = false;
    }
  }
  return { text, starts, ends };
}

/** Same offsets as the view, with leetspeak folded inside alphanumeric tokens. */
export function leetText(view: View): string {
  return view.text.replace(/[a-z0-9@$]+/g, (tok) =>
    /[a-z]/.test(tok) && /[0-9@$]/.test(tok) ? tok.replace(/[0134573@$]/g, (c) => LEET[c] ?? c) : tok,
  );
}

export function toOriginal(view: View, start: number, end: number): { start: number; end: number } {
  const s = view.starts[Math.max(0, Math.min(start, view.starts.length - 1))] ?? 0;
  const e = view.ends[Math.max(0, Math.min(end - 1, view.ends.length - 1))] ?? s;
  return { start: s, end: Math.max(e, s) };
}
