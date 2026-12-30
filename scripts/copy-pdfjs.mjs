// Copies the PDF.js font + image-decoder files into public/pdfjs (git-ignored).
import { cpSync, existsSync, mkdirSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const src = join('node_modules', 'pdfjs-dist');
const out = join('public', 'pdfjs');
if (!existsSync(src)) process.exit(0);
mkdirSync(out, { recursive: true });
cpSync(join(src, 'standard_fonts'), join(out, 'standard_fonts'), { recursive: true });
mkdirSync(join(out, 'wasm'), { recursive: true });
for (const f of readdirSync(join(src, 'wasm'))) {
  if (f.startsWith('quickjs')) continue; // form scripting sandbox: not needed
  cpSync(join(src, 'wasm', f), join(out, 'wasm', f));
}
console.log('pdfjs assets copied');
