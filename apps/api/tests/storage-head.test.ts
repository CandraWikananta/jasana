/**
 * `storage.readObjectHead` (usulan D379, H224) dengan fetch palsu: Range,
 * ukuran dari Content-Range, objek yang tidak ada, dan galat Storage.
 */

import { afterEach, describe, expect, it, vi } from 'vitest';
import { StorageError, storage } from '../src/lib/supabase';

function respond(status: number, body: ConstructorParameters<typeof Response>[0], headers: Record<string, string> = {}) {
  return vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(body, { status, headers }));
}

describe('storage.readObjectHead', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('meminta Range dan membaca ukuran total dari Content-Range', async () => {
    const fetch = respond(206, new Uint8Array([0xff, 0xd8, 0xff, 0xe0]), { 'content-range': 'bytes 0-3/123456' });
    const head = await storage.readObjectHead('listing-photos', 'u1/a.jpg', 4);
    expect(head).toEqual({ bytes: new Uint8Array([0xff, 0xd8, 0xff, 0xe0]), size: 123456 });
    const [url, init] = fetch.mock.calls[0]!;
    expect(String(url)).toMatch(/\/storage\/v1\/object\/listing-photos\/u1\/a\.jpg$/);
    expect((init?.headers as Record<string, string>).Range).toBe('bytes=0-3');
  });

  it('tanpa dukungan Range: ukuran dari Content-Length dan hanya N byte pertama yang diambil', async () => {
    respond(200, new Uint8Array(1000).fill(7), { 'content-length': '1000' });
    const head = await storage.readObjectHead('listing-photos', 'u1/a.jpg', 16);
    expect(head?.size).toBe(1000);
    expect(head?.bytes).toHaveLength(16);
  });

  it('objek yang tidak ada dibalas null, termasuk gaya lama 400 not_found', async () => {
    respond(404, '{"error":"not_found"}');
    expect(await storage.readObjectHead('listing-photos', 'u1/x', 16)).toBeNull();
    vi.restoreAllMocks();
    respond(400, '{"statusCode":"404","error":"not_found","message":"Object not found"}');
    expect(await storage.readObjectHead('listing-photos', 'u1/x', 16)).toBeNull();
  });

  it('galat Storage lain dilempar sebagai StorageError', async () => {
    respond(500, 'meledak');
    await expect(storage.readObjectHead('listing-photos', 'u1/x', 16)).rejects.toBeInstanceOf(StorageError);
  });
});
