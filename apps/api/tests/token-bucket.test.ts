/**
 * Throttle `order:location_update` (usulan D378, H196) dengan jam palsu.
 */

import { describe, expect, it } from 'vitest';
import { createTokenBucket, LOCATION_UPDATE_BUCKET } from '../src/realtime/token-bucket';

function clock(start = 0) {
  let t = start;
  return { now: () => t, advance: (ms: number) => (t += ms) };
}

describe('createTokenBucket', () => {
  it('mengizinkan ledakan 3 lalu menolak, dan terisi lagi setelah satu detik', () => {
    const c = clock();
    const bucket = createTokenBucket({ ...LOCATION_UPDATE_BUCKET, now: c.now });
    expect([bucket.take(), bucket.take(), bucket.take(), bucket.take()]).toEqual([true, true, true, false]);
    c.advance(999);
    expect(bucket.take()).toBe(false);
    c.advance(1);
    expect(bucket.take()).toBe(true);
    expect(bucket.take()).toBe(false);
  });

  it('isi tidak melebihi ledakan walau lama diam', () => {
    const c = clock();
    const bucket = createTokenBucket({ ...LOCATION_UPDATE_BUCKET, now: c.now });
    c.advance(60_000);
    const passed = Array.from({ length: 10 }, () => bucket.take()).filter(Boolean).length;
    expect(passed).toBe(3);
  });

  // Pola D325 terburuk: pindah 30 m tiap ~1,1 detik (100 km/jam), dengan jitter
  // jaringan ±300 ms yang bisa merapatkan dua kiriman. Tidak boleh ada yang terbuang.
  it('kiriman sah D325 selama dua menit tidak pernah dibuang', () => {
    const c = clock();
    const bucket = createTokenBucket({ ...LOCATION_UPDATE_BUCKET, now: c.now });
    let sentAt = 0;
    let previousArrival = 0;
    for (let i = 0; i < 110; i += 1) {
      sentAt += 1100;
      const jitter = i % 2 === 0 ? 300 : -300;
      const arrival = Math.max(previousArrival, sentAt + jitter);
      c.advance(arrival - c.now());
      previousArrival = arrival;
      expect(bucket.take(), `kiriman ke-${i + 1}`).toBe(true);
    }
  });

  it('banjir 20 per detik hanya lolos kira-kira satu per detik', () => {
    const c = clock();
    const bucket = createTokenBucket({ ...LOCATION_UPDATE_BUCKET, now: c.now });
    let passed = 0;
    for (let i = 0; i < 20 * 30; i += 1) {
      if (bucket.take()) passed += 1;
      c.advance(50);
    }
    // 30 detik: 3 dari ledakan awal + sekitar 30 isi ulang.
    expect(passed).toBeGreaterThanOrEqual(31);
    expect(passed).toBeLessThanOrEqual(33);
  });
});
