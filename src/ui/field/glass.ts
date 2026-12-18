// Sap Outlook glass gauge. Guarantee: pure string output, no DOM or scripts; the score is always
// written in words in the label. Colors come from CSS variables so light and dark themes work.
// Copyright (c) Brass & Ember.
const INNER_H = 100;

const clampScore = (score: number): number =>
  Number.isFinite(score) ? Math.max(0, Math.min(10, Math.round(score))) : 0;

export function describeScore(score: number): string {
  const s = clampScore(score);
  const word = s === 0 ? 'No flow' : s <= 3 ? 'Low flow' : s <= 6 ? 'Moderate flow' : 'Strong flow';
  return `${word}, ${s} of 10`;
}

export function glassSvg(score: number, idSuffix = ''): string {
  const s = clampScore(score);
  const fill = (INNER_H * s) / 10;
  const label = describeScore(s);
  const clipId = idSuffix ? `glass-clip-${idSuffix}` : 'glass-clip';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 120" width="80" height="120" role="img" aria-label="${label}">` +
    `<title>${label}</title>` +
    `<clipPath id="${clipId}"><path d="M12 8h56l-6 104H18z"/></clipPath>` +
    `<g clip-path="url(#${clipId})"><rect x="0" y="${8 + INNER_H - fill}" width="80" height="${fill}" data-fill="${fill}" fill="var(--orange, #e27a43)"/></g>` +
    `<path d="M12 8h56l-6 104H18z" fill="none" stroke="var(--brown, #7a5b44)" stroke-width="3" stroke-linejoin="round"/>` +
    `</svg>`;
}
