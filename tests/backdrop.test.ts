import { describe, it, expect } from 'vitest';
import {
  acesFilmic,
  backdropClearColor,
  srgbToLinear,
} from '../src/render/backdrop';

const display = (hex: number) =>
  [16, 8, 0].map((shift) => srgbToLinear(((hex >> shift) & 255) / 255));

describe('flat tone-mapped backdrop', () => {
  it('clears with a linear colour that the output pass shows as #030907', () => {
    const clear = backdropClearColor(0x030907, 1.15);
    expect(clear.every((v) => v > 0 && v < 0.02)).toBe(true);
    const shown = acesFilmic(clear, 1.15);
    display(0x030907).forEach((v, i) => expect(shown[i]).toBeCloseTo(v, 6));
  });
  it('differs from the naive clear that tone mapping would crush', () => {
    const naive = acesFilmic(
      display(0x030907) as [number, number, number],
      1.15,
    );
    expect(Math.max(...naive)).toBeLessThan(srgbToLinear(3 / 255));
  });
  it('rejects malformed colours and exposure', () => {
    expect(() => backdropClearColor(-1, 1)).toThrow(RangeError);
    expect(() => backdropClearColor(0x1000000, 1)).toThrow(RangeError);
    expect(() => backdropClearColor(0x030907, 0)).toThrow(RangeError);
    expect(() => backdropClearColor(0x030907, Number.NaN)).toThrow(RangeError);
  });
});
