// Tests for the glass gauge SVG.
import { describe, expect, it } from 'vitest';
import { describeScore, glassSvg } from '../../src/ui/field/glass';

const fillHeight = (svg: string) => Number(/data-fill="([\d.]+)"/.exec(svg)![1]);

describe('describeScore', () => {
  it('writes the meaning in words, never only a color', () => {
    expect(describeScore(0)).toBe('No flow, 0 of 10');
    expect(describeScore(3)).toBe('Low flow, 3 of 10');
    expect(describeScore(5)).toBe('Moderate flow, 5 of 10');
    expect(describeScore(8)).toBe('Strong flow, 8 of 10');
    expect(describeScore(10)).toBe('Strong flow, 10 of 10');
  });
  it('clamps and rounds odd input', () => {
    expect(describeScore(-4)).toBe('No flow, 0 of 10');
    expect(describeScore(14)).toBe('Strong flow, 10 of 10');
    expect(describeScore(Number.NaN)).toBe('No flow, 0 of 10');
    expect(describeScore(6.6)).toBe('Strong flow, 7 of 10');
  });
});

describe('glassSvg', () => {
  it('is an accessible image labeled with the score in words', () => {
    const svg = glassSvg(7);
    expect(svg.startsWith('<svg')).toBe(true);
    expect(svg).toContain('role="img"');
    expect(svg).toContain('aria-label="Strong flow, 7 of 10"');
    expect(svg).not.toMatch(/<script/i);
  });
  it('fills in proportion to the score', () => {
    expect(fillHeight(glassSvg(0))).toBe(0);
    expect(fillHeight(glassSvg(10))).toBeCloseTo(fillHeight(glassSvg(5)) * 2, 5);
    expect(fillHeight(glassSvg(5))).toBeGreaterThan(fillHeight(glassSvg(2)));
    expect(fillHeight(glassSvg(99))).toBe(fillHeight(glassSvg(10)));
  });
});
