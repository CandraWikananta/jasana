import { expect, test } from "@playwright/test"

// Usulan D388 (H126): 404 sungguhan untuk /listing/:id dan /penyedia/:id dari proxy. Membaca API sungguhan di port
// 3000 (data simulasi), hanya GET. Permintaan RSC dan prefetch sengaja tetap soft-404 (200 + noindex).

const API = "http://localhost:3000/api/v1"
const RANDOM = "0f0e0d0c-0b0a-4908-8706-050403020100"

async function realIds(request: import("@playwright/test").APIRequestContext) {
  const res = await request.get(`${API}/listings`, { params: { limit: 1 } })
  const listing = ((await res.json()) as { data: { id: string; provider: { id: string } }[] }).data[0]!
  return { listing: listing.id, provider: listing.provider.id }
}

for (const [path, title] of [
  ["/listing", "Jasa tidak ditemukan"],
  ["/penyedia", "Penyedia tidak ditemukan"],
] as const) {
  test(`${path}: UUID acak dan id bukan UUID dijawab 404 dengan halaman tidak ditemukan`, async ({ page, request }) => {
    for (const id of [RANDOM, "abc"]) {
      const res = await request.get(`${path}/${id}`)
      expect(res.status(), `${path}/${id}`).toBe(404)
    }
    const res = await page.goto(`${path}/${RANDOM}`)
    expect(res?.status()).toBe(404)
    await expect(page.getByRole("heading", { name: title })).toBeVisible()
    // URL tidak berubah: rewrite, bukan redirect.
    expect(new URL(page.url()).pathname).toBe(`${path}/${RANDOM}`)
  })
}

test("jasa dan penyedia yang ada tetap 200", async ({ request }) => {
  const ids = await realIds(request)
  expect((await request.get(`/listing/${ids.listing}`)).status()).toBe(200)
  expect((await request.get(`/penyedia/${ids.provider}`)).status()).toBe(200)
})

test("permintaan RSC dan prefetch tidak diperiksa proxy (tetap soft-404)", async ({ request }) => {
  // Tanpa mengikuti redirect: Next 16 mengalihkan RSC yang `_rsc`-nya tidak cocok (307) ke URL baru, dan URL itu
  // tanpa header RSC adalah dokumen penuh yang memang diperiksa proxy. Yang diuji di sini hanya permintaan pertama.
  const variants: Record<string, string>[] = [{ RSC: "1" }, { RSC: "1", "Next-Router-Prefetch": "1" }, { "Sec-Purpose": "prefetch" }]
  for (const headers of variants) {
    const res = await request.get(`/listing/${RANDOM}`, { headers, maxRedirects: 0 })
    expect(res.status(), JSON.stringify(headers)).not.toBe(404)
  }
})
