import "server-only"
import { headers } from "next/headers"
import { cache } from "react"
import { lastForwardedFor } from "./session-server"

/**
 * Header pengunjung untuk fetch Server Component ke API (W9b Bagian 2 butir 0, bekas H242). Tanpa ini
 * seluruh pengunjung halaman publik terhitung dari IP server Next, dan batas global per IP di Express
 * habis untuk semua orang sekaligus saat UAT. Pola sama dengan route sesi (D232): hanya entri paling
 * kanan, yaitu yang ditambahkan hop terdekat di depan Next. Express membacanya lewat TRUST_PROXY (D117,
 * H128); dengan TRUST_PROXY=0 header ini diabaikan, sama seperti di route login.
 *
 * React.cache: satu request memakai satu objek yang sama. getListing dan getProvider juga React.cache,
 * dan objek ini ikut menjadi kunci cache-nya, jadi generateMetadata dan halaman tetap satu fetch.
 */
export const visitorHeaders = cache(async (): Promise<Record<string, string>> => {
  const forwardedFor = lastForwardedFor((await headers()).get("x-forwarded-for"))
  return forwardedFor ? { "X-Forwarded-For": forwardedFor } : {}
})
