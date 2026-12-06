/**
 * Token bucket untuk throttle event socket (usulan D378, H196).
 *
 * Kenapa bucket, bukan jeda minimum: frontend (D325) mengirim posisi setiap
 * pindah 30 m tanpa jeda minimum, jadi saat kendaraan melaju 100 km/jam
 * kiriman sah datang kira-kira tiap 1,1 detik, dan jitter jaringan bisa
 * merapatkan dua kiriman menjadi di bawah satu detik. Ledakan kecil menyerap
 * jitter itu, sementara laju rata-rata tetap terkunci.
 *
 * Fungsi murni dengan jam yang bisa disuntik, supaya bisa diuji tanpa timer.
 */

export interface TokenBucketOptions {
  /** Token yang terisi per detik, yaitu laju rata-rata yang diizinkan. */
  ratePerSecond: number;
  /** Isi maksimum, sekaligus isi awal. */
  burst: number;
  now?: () => number;
}

export interface TokenBucket {
  /** `true` kalau satu token tersedia dan sudah dipakai. */
  take(): boolean;
}

export function createTokenBucket({ ratePerSecond, burst, now = Date.now }: TokenBucketOptions): TokenBucket {
  let tokens = burst;
  let last = now();
  return {
    take() {
      const current = now();
      tokens = Math.min(burst, tokens + ((current - last) / 1000) * ratePerSecond);
      last = current;
      if (tokens < 1) return false;
      tokens -= 1;
      return true;
    },
  };
}

/** Nilai usulan D378 untuk `order:location_update`. */
export const LOCATION_UPDATE_BUCKET = { ratePerSecond: 1, burst: 3 } as const;
