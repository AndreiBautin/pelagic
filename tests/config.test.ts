import { describe, it, expect } from 'vitest';
import { parseConfig } from '../src/platform/config';
describe('untrusted configuration', () => {
  it('defaults totally for malformed values', () => {
    for (const value of [
      null,
      undefined,
      42,
      'bad',
      [],
      { pixelRatio: NaN },
      { pixelRatio: Infinity },
      { pixelRatio: 8 },
    ])
      expect(parseConfig(value, () => {})).toEqual({
        pixelRatio: 1.5,
        reducedMotion: false,
      });
  });
  it('warns on invalid fields and preserves valid fields', () => {
    const warnings: string[] = [];
    expect(
      parseConfig({ pixelRatio: 0.75, reducedMotion: 'false' }, (event) =>
        warnings.push(event),
      ),
    ).toEqual({ pixelRatio: 0.75, reducedMotion: false });
    expect(warnings).toEqual(['config.motion_defaulted']);
  });
});
