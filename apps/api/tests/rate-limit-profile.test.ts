/**
 * Profil uji beban (usulan D380, H91): pengali batas per IP dan teks log saat mulai.
 */

import { describe, expect, it } from 'vitest';
import {
  describeRateLimitProfile,
  ipLimitMultiplier,
  LOAD_TEST_IP_MULTIPLIER,
  scaleLimit,
} from '../src/middlewares/rateLimit';

describe('profil rate limit', () => {
  it('standard tidak mengubah apa pun dan tidak menulis log', () => {
    expect(ipLimitMultiplier('standard')).toBe(1);
    expect(describeRateLimitProfile('standard')).toBeNull();
  });

  it('load-test mengalikan batas per IP dan menulis peringatan yang jelas', () => {
    expect(ipLimitMultiplier('load-test')).toBe(LOAD_TEST_IP_MULTIPLIER);
    expect(describeRateLimitProfile('load-test')).toMatch(/load-test AKTIF.*dikali 100/);
  });

  it('mengalikan batas angka maupun batas dari platform_settings', async () => {
    expect(scaleLimit(10, 100)).toBe(1000);
    expect(scaleLimit(10, 1)).toBe(10);
    const fromSettings = scaleLimit(async () => 50, 100);
    expect(typeof fromSettings).toBe('function');
    expect(await (fromSettings as () => Promise<number>)()).toBe(5000);
  });
});
