import { NextResponse, type NextRequest } from "next/server"
import { serverEnv } from "@/lib/env.server"
import { loginHref } from "@/lib/safe-next"
import { SESSION_FLAG_COOKIE } from "@/lib/session-constants"
import { lastForwardedFor } from "@/lib/session-server"

// Dua tugas, keduanya BUKAN PENGAMAN.
//
// 1. Area login (CLAUDE.md web jebakan 4, PRD Frontend 4.3): proxy hanya mengalihkan tamu ke /masuk berdasarkan
//    ADA TIDAKNYA cookie penanda, supaya tamu tidak melihat layar kosong dulu. Penanda bisa dipalsukan siapa
//    pun, dan bypass seperti CVE-2025-29927 bisa melewati proxy. Kapabilitas dicek di layout area dari
//    /auth/me, dan penentu akhirnya Express.
// 2. Usulan D388 (H126): 404 sungguhan untuk /listing/:id dan /penyedia/:id. Dengan cacheComponents shell
//    terkirim 200 sebelum halaman jalan, jadi notFound() di halaman hanya soft-404 (D228). Status request-time
//    hanya bisa ditetapkan di sini (dokumentasi Next 16, streaming.md "The HTTP contract").
//
// Lokasi src/proxy.ts, bukan akar apps/web, karena app/ ada di src/ (dokumentasi Next 16).

// token-check-ignore: regex UUID, bukan kelas Tailwind
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** Halaman publik yang keberadaannya diperiksa, beserta endpoint API dan rute 404-nya. */
const PUBLIC_DETAIL = {
  listing: { api: "/listings/", notFound: "/listing/tidak-ditemukan" },
  penyedia: { api: "/providers/", notFound: "/penyedia/tidak-ditemukan" },
} as const
type PublicDetail = keyof typeof PUBLIC_DETAIL

/** Batas tunggu HEAD ke API. Lewat batas, halaman tetap dirender dan memakai soft-404 sebagai cadangan. */
export const EXISTENCE_TIMEOUT_MS = 2000

/** `/listing/<id>` atau `/penyedia/<id>` persis satu segmen. Rute 404 statis sendiri tidak diperiksa lagi. */
export function publicDetailOf(pathname: string): { kind: PublicDetail; id: string } | null {
  const match = /^\/(listing|penyedia)\/([^/]+)\/?$/.exec(pathname)
  if (!match) return null
  const kind = match[1] as PublicDetail
  let id = match[2]!
  try {
    id = decodeURIComponent(id)
  } catch {
    // Persen rusak: tetap diperlakukan sebagai id, lalu ditolak pemeriksaan UUID.
  }
  if (`/${kind}/${id}` === PUBLIC_DETAIL[kind].notFound) return null
  return { kind, id }
}

/**
 * Permintaan yang bukan dokumen penuh: payload RSC navigasi klien dan prefetch (Link di kartu hasil pencarian,
 * prefetch browser). Tidak diperiksa, supaya puluhan prefetch tidak memicu puluhan HEAD yang ikut memakan batas
 * IP pengunjung di Express. Navigasi klien ke id yang tidak ada tetap soft-404 D228 (batasan D388).
 */
export function isDocumentRequest(headers: Headers): boolean {
  if (headers.has("rsc") || headers.has("next-router-prefetch")) return false
  const purpose = `${headers.get("purpose") ?? ""} ${headers.get("sec-purpose") ?? ""}`.toLowerCase()
  return !purpose.includes("prefetch")
}

/**
 * true hanya kalau API menjawab tidak ada (404, atau 422 karena id bukan UUID yang sah). 200, 5xx, timeout,
 * dan galat jaringan = false: halaman dirender seperti biasa dan error.tsx atau soft-404 yang menangani.
 */
async function confirmedMissing(kind: PublicDetail, id: string, request: NextRequest): Promise<boolean> {
  const forwardedFor = lastForwardedFor(request.headers.get("x-forwarded-for"))
  try {
    const res = await fetch(`${serverEnv.API_INTERNAL_BASE_URL}${PUBLIC_DETAIL[kind].api}${encodeURIComponent(id)}`, {
      method: "HEAD",
      // IP pengunjung, bukan IP server Next, sama dengan fetch Server Component (W9b, H242).
      headers: forwardedFor ? { "X-Forwarded-For": forwardedFor } : {},
      cache: "no-store",
      signal: AbortSignal.timeout(EXISTENCE_TIMEOUT_MS),
    })
    return res.status === 404 || res.status === 422
  } catch {
    return false
  }
}

const notFoundResponse = (kind: PublicDetail, request: NextRequest) =>
  NextResponse.rewrite(new URL(PUBLIC_DETAIL[kind].notFound, request.url), { status: 404 })

async function publicDetail(request: NextRequest, kind: PublicDetail, id: string) {
  if (!isDocumentRequest(request.headers)) return NextResponse.next()
  // id yang jelas bukan UUID tidak perlu bertanya ke API.
  if (!UUID.test(id)) return notFoundResponse(kind, request)
  return (await confirmedMissing(kind, id, request)) ? notFoundResponse(kind, request) : NextResponse.next()
}

export async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl
  const detail = publicDetailOf(pathname)
  if (detail) return publicDetail(request, detail.kind, detail.id)
  if (request.cookies.get(SESSION_FLAG_COOKIE)?.value) return NextResponse.next()
  return NextResponse.redirect(new URL(loginHref(pathname + search), request.url))
}

export const config = {
  // Area login PRD Frontend 4.1. "/pesan/:path*" tidak mencocokkan "/pesanan" maupun "/penyedia" (pola
  // berjangkar per segmen). Dua pola terakhir untuk 404 halaman publik (D388), satu segmen id saja.
  matcher: [
    "/pesan/:path*",
    "/pesanan/:path*",
    "/akun/:path*",
    "/notifikasi/:path*",
    "/usaha/:path*",
    "/pekerja/:path*",
    "/admin/:path*",
    "/listing/:id",
    "/penyedia/:id",
  ],
}
