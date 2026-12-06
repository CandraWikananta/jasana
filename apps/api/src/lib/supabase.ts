/**
 * Klien Supabase Storage, lewat REST API langsung.
 *
 * Sengaja tanpa `@supabase/supabase-js`: yang dipakai hanya tiga operasi
 * (unggah, hapus, signed URL), dan `fetch` bawaan Node 20 cukup untuk itu.
 *
 * Kunci yang dipakai SERVICE ROLE, jadi modul ini hanya boleh dipanggil dari
 * server. Bucket private tetap bisa ditulis dan dibaca lewat kunci ini,
 * sedangkan pengguna biasa hanya mendapat signed URL berumur pendek.
 *
 * Diekspor sebagai objek `storage` (bukan fungsi lepas) supaya uji bisa
 * menyadapnya dengan `vi.spyOn(storage, 'upload')`, sama polanya dengan
 * `mailer` di lib/mailer.ts.
 */

import { env } from '../config/env';
import { STORAGE_TIMEOUT_MS } from '../config/constants';

export class StorageError extends Error {
  constructor(
    message: string,
    public readonly status?: number,
  ) {
    super(message);
    this.name = 'StorageError';
  }
}

function baseUrl(): string {
  return `${env.SUPABASE_URL.replace(/\/+$/, '')}/storage/v1`;
}

/** Setiap segmen path di-encode terpisah, garis miring tetap pemisah. */
function objectPath(bucket: string, path: string): string {
  return [bucket, ...path.split('/')].map(encodeURIComponent).join('/');
}

function headers(extra: Record<string, string> = {}): Record<string, string> {
  return {
    Authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`,
    apikey: env.SUPABASE_SERVICE_ROLE_KEY,
    ...extra,
  };
}

async function call(url: string, init: RequestInit, action: string): Promise<Response> {
  let response: Response;
  try {
    response = await fetch(url, { ...init, signal: AbortSignal.timeout(STORAGE_TIMEOUT_MS) });
  } catch (error) {
    throw new StorageError(
      `${action} gagal: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
  if (!response.ok) {
    // Isi balasan Storage hanya untuk log, tidak pernah diteruskan ke client.
    const body = await response.text().catch(() => '');
    throw new StorageError(`${action} ditolak Storage (${response.status}): ${body.slice(0, 300)}`, response.status);
  }
  return response;
}

export const storage = {
  /**
   * Unggah satu objek. `x-upsert: false`, jadi objek yang sudah ada tidak
   * pernah tertimpa diam-diam. Nama objek selalu UUID baru, jadi tabrakan
   * berarti ada yang salah, bukan hal yang perlu ditimpa.
   */
  async upload(bucket: string, path: string, body: Uint8Array, contentType: string): Promise<void> {
    await call(
      `${baseUrl()}/object/${objectPath(bucket, path)}`,
      {
        method: 'POST',
        headers: headers({ 'Content-Type': contentType, 'x-upsert': 'false' }),
        body,
      },
      'Unggah berkas',
    );
  },

  /** Hapus beberapa objek sekaligus. Objek yang tidak ada tidak dianggap galat. */
  async remove(bucket: string, paths: string[]): Promise<void> {
    if (paths.length === 0) return;
    await call(
      `${baseUrl()}/object/${encodeURIComponent(bucket)}`,
      {
        method: 'DELETE',
        headers: headers({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ prefixes: paths }),
      },
      'Hapus berkas',
    );
  },

  /** Signed URL berumur `expiresInSeconds` untuk objek di bucket private. */
  async createSignedUrl(bucket: string, path: string, expiresInSeconds: number): Promise<string> {
    const response = await call(
      `${baseUrl()}/object/sign/${objectPath(bucket, path)}`,
      {
        method: 'POST',
        headers: headers({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ expiresIn: expiresInSeconds }),
      },
      'Membuat signed URL',
    );
    const payload = (await response.json().catch(() => null)) as { signedURL?: unknown } | null;
    if (!payload || typeof payload.signedURL !== 'string') {
      throw new StorageError('Balasan signed URL dari Storage tidak dikenali');
    }
    // Storage mengembalikan path relatif terhadap /storage/v1.
    return `${baseUrl()}${payload.signedURL.startsWith('/') ? '' : '/'}${payload.signedURL}`;
  },

  /**
   * Byte pertama dan ukuran total satu objek (usulan D379, H224), dengan
   * `Range` supaya berkas besar tidak ikut terunduh. `null` kalau objeknya
   * tidak ada. Ukuran dari `Content-Range` (206), cadangannya `Content-Length`.
   */
  async readObjectHead(bucket: string, path: string, bytes: number): Promise<ObjectHead | null> {
    let response: Response;
    try {
      response = await fetch(`${baseUrl()}/object/${objectPath(bucket, path)}`, {
        headers: headers({ Range: `bytes=0-${bytes - 1}` }),
        signal: AbortSignal.timeout(STORAGE_TIMEOUT_MS),
      });
    } catch (error) {
      throw new StorageError(`Membaca objek gagal: ${error instanceof Error ? error.message : String(error)}`);
    }
    if (!response.ok) {
      const body = await response.text().catch(() => '');
      // Storage lama membalas 400 berisi not_found untuk objek yang tidak ada.
      if (response.status === 404 || (response.status === 400 && /not.?found/i.test(body))) return null;
      throw new StorageError(`Membaca objek ditolak Storage (${response.status}): ${body.slice(0, 300)}`, response.status);
    }

    const total = /\/(\d+)$/.exec(response.headers.get('content-range') ?? '')?.[1];
    const length = response.headers.get('content-length');
    const size = total !== undefined ? Number(total) : response.status === 200 && length !== null ? Number(length) : null;

    const head = new Uint8Array(bytes);
    let filled = 0;
    const reader = response.body?.getReader();
    if (reader) {
      while (filled < bytes) {
        const { done, value } = await reader.read();
        if (done) break;
        const take = value.subarray(0, bytes - filled);
        head.set(take, filled);
        filled += take.length;
      }
      await reader.cancel().catch(() => undefined);
    }
    return { bytes: head.subarray(0, filled), size };
  },

  /**
   * Signed URL untuk UNGGAH langsung dari frontend (PUT ke URL ini). Masa
   * berlakunya ditetapkan konfigurasi server Storage (sekitar 2 jam di
   * Supabase hosted), endpoint ini tidak menerima pengaturan dari pemanggil
   * (usulan H240).
   */
  async createSignedUploadUrl(bucket: string, path: string): Promise<string> {
    const response = await call(
      `${baseUrl()}/object/upload/sign/${objectPath(bucket, path)}`,
      { method: 'POST', headers: headers() },
      'Membuat signed upload URL',
    );
    const payload = (await response.json().catch(() => null)) as { url?: unknown } | null;
    if (!payload || typeof payload.url !== 'string') {
      throw new StorageError('Balasan signed upload URL dari Storage tidak dikenali');
    }
    return `${baseUrl()}${payload.url.startsWith('/') ? '' : '/'}${payload.url}`;
  },

  /**
   * Isi satu "folder", TIDAK rekursif. Subfolder muncul sebagai entri dengan
   * `id` null. Dipaginasi sampai habis.
   */
  async list(bucket: string, prefix: string): Promise<StorageObject[]> {
    const pageSize = 1000;
    const objects: StorageObject[] = [];
    for (let offset = 0; ; offset += pageSize) {
      const response = await call(
        `${baseUrl()}/object/list/${encodeURIComponent(bucket)}`,
        {
          method: 'POST',
          headers: headers({ 'Content-Type': 'application/json' }),
          body: JSON.stringify({ prefix, limit: pageSize, offset, sortBy: { column: 'name', order: 'asc' } }),
        },
        'Membaca daftar berkas',
      );
      const page = (await response.json()) as StorageObject[];
      objects.push(...page);
      if (page.length < pageSize) return objects;
    }
  },

  /** URL publik objek di bucket publik. Tidak memanggil jaringan. */
  publicUrl(bucket: string, path: string): string {
    return `${baseUrl()}/object/public/${objectPath(bucket, path)}`;
  },
};

export interface StorageObject {
  name: string;
  /** null untuk subfolder. */
  id: string | null;
  created_at: string | null;
}

export interface ObjectHead {
  /** Paling banyak sejumlah byte yang diminta. */
  bytes: Uint8Array;
  /** Ukuran total berkas, `null` kalau Storage tidak menyebutkannya. */
  size: number | null;
}
