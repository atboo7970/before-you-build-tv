#!/usr/bin/env node
/* gen-stills.mjs — يولّد صور الحلقات الست كـ SVG، من نفس بيانات الموقع.
   Deterministic: مفيش عشوائية غير seed ثابت، مفيش تاريخ، مفيش أي صورة خارجية.
   التشغيل: node scripts/gen-stills.mjs
   الناتج: src/assets/stills/ch-1.svg … ch-6.svg (بتتحقن في البيلد بالـ glob). */

import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PROJECTS, YEAR } from '../src/portfolio/data.js';

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT = join(HERE, '..', 'src', 'assets', 'stills');

const W = 640;
const H = 480;
const AR = '٠١٢٣٤٥٦٧٨٩';
const ar = (n) => String(n).replace(/\d/g, (d) => AR[+d]);
const FONT = "Noto Kufi Arabic, Noto Sans Arabic, system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif";

const esc = (s) =>
  String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/* لفّ النص على سطرين بالكتير، بتقدير عرض الحرف في الخط الكوفي */
function wrap(text, size, maxWidth, maxLines = 2) {
  const per = Math.max(1, Math.floor(maxWidth / (size * 0.54)));
  const words = String(text).split(/\s+/);
  const lines = [];
  let cur = '';
  for (const w of words) {
    const next = cur ? cur + ' ' + w : w;
    if (next.length > per && cur) {
      lines.push(cur);
      cur = w;
    } else {
      cur = next;
    }
  }
  if (cur) lines.push(cur);
  for (let k = 0; k < lines.length - 1; k++) lines[k] = lines[k].replace(/\s*—\s*$/, '');
  if (lines.length > maxLines) {
    const kept = lines.slice(0, maxLines);
    kept[maxLines - 1] = kept[maxLines - 1].replace(/\s+\S*$/, '') + ' …';
    return kept;
  }
  return lines;
}

function still(project, i) {
  const seed = 17 + i * 7;
  const num = ar(i + 1);
  const title = wrap(project.t, 40, 430, 2);
  const meta = [project.tag, project.year || YEAR].filter(Boolean).join(' · ');
  const client = project.client ? 'العميل: ' + project.client : '';

  const titleY = title.length > 1 ? 296 : 318;
  const ruleY = titleY + 50;
  const metaY = ruleY + 32;
  const clientY = metaY + 26;

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="${esc(project.t)}">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="0.4" y2="1">
      <stop offset="0" stop-color="#191813"/>
      <stop offset="0.55" stop-color="#100f0c"/>
      <stop offset="1" stop-color="#070706"/>
    </linearGradient>
    <radialGradient id="pool" cx="0.16" cy="0.02" r="0.85">
      <stop offset="0" stop-color="#fff6e2" stop-opacity="0.16"/>
      <stop offset="0.45" stop-color="#ffefd2" stop-opacity="0.05"/>
      <stop offset="1" stop-color="#000000" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="vig" cx="0.5" cy="0.46" r="0.78">
      <stop offset="0.45" stop-color="#000000" stop-opacity="0"/>
      <stop offset="1" stop-color="#000000" stop-opacity="0.72"/>
    </radialGradient>
    <linearGradient id="fade" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0.5" stop-color="#000000" stop-opacity="0"/>
      <stop offset="1" stop-color="#000000" stop-opacity="0.55"/>
    </linearGradient>
    <filter id="grain" x="0" y="0" width="100%" height="100%">
      <feTurbulence type="fractalNoise" baseFrequency="0.86" numOctaves="3" seed="${seed}" result="n"/>
      <feColorMatrix type="saturate" values="0" in="n"/>
    </filter>
    <pattern id="scan" width="4" height="3" patternUnits="userSpaceOnUse">
      <rect width="4" height="1" fill="#000000" opacity="0.55"/>
    </pattern>
  </defs>

  <rect width="${W}" height="${H}" fill="url(#bg)"/>
  <rect width="${W}" height="${H}" fill="url(#pool)"/>

  <text x="320" y="300" text-anchor="middle" font-family="${FONT}" font-size="300" font-weight="800"
        fill="#f4efe4" opacity="0.062">${num}</text>

  <g font-family="${FONT}" fill="#f1ece0" text-anchor="end">
    <text x="${W - 44}" y="86" font-size="17" opacity="0.5" letter-spacing="3">قناة ${num}</text>
    <rect x="${W - 44}" y="100" width="46" height="2" fill="#f1ece0" opacity="0.32"/>
    ${title.map((line, k) => `<text x="${W - 44}" y="${titleY + k * 50}" font-size="40" font-weight="800">${esc(line)}</text>`).join('\n    ')}
    <rect x="${W - 44 - 396}" y="${ruleY}" width="396" height="1" fill="#f1ece0" opacity="0.18"/>
    <text x="${W - 44}" y="${metaY}" font-size="18" opacity="0.72">${esc(meta)}</text>
    ${client ? `<text x="${W - 44}" y="${clientY}" font-size="16" opacity="0.5">${esc(client)}</text>` : ''}
  </g>

  <rect width="${W}" height="${H}" fill="url(#scan)" opacity="0.22"/>
  <rect width="${W}" height="${H}" filter="url(#grain)" opacity="0.2" style="mix-blend-mode:screen"/>
  <rect y="${H * 0.5}" width="${W}" height="${H * 0.5}" fill="url(#fade)"/>
  <rect width="${W}" height="${H}" fill="url(#vig)"/>

  <g stroke="#f1ece0" stroke-opacity="0.2" fill="none">
    <rect x="18.5" y="18.5" width="${W - 37}" height="${H - 37}"/>
    <path d="M18.5 44.5 V18.5 H44.5 M${W - 44.5} 18.5 H${W - 18.5} V44.5
             M${W - 18.5} ${H - 44.5} V${H - 18.5} H${W - 44.5}
             M44.5 ${H - 18.5} H18.5 V${H - 44.5}"/>
  </g>
  <circle cx="44" cy="44" r="3.2" fill="#e9e2d2" opacity="0.45"/>
</svg>
`;
}

mkdirSync(OUT, { recursive: true });
let n = 0;
PROJECTS.forEach((p, i) => {
  const file = join(OUT, `ch-${i + 1}.svg`);
  writeFileSync(file, still(p, i), 'utf8');
  n++;
});
console.log(`wrote ${n} stills to ${OUT}`);
