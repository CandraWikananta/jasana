// Screenshot perbandingan redesign v3. Next di port 3100 dan API di port 3000 harus sudah berjalan.
// Dari root repo: npx tsx design-v3/scripts/ambil-gambar.mts <folder> [halaman,halaman] [lebar,lebar] [--ganti]
//   npx tsx design-v3/scripts/ambil-gambar.mts sesudah
// <folder> ada di dalam design-v3/screenshot/. "sekarang" dan "sekarang-tambahan" adalah gambar SEBELUM redesign untuk
// laporan TA: skrip tidak pernah menimpa berkas di sana, dengan --ganti sekalipun.
import { existsSync, mkdirSync } from "node:fs"
import { basename } from "node:path"
import { fileURLToPath } from "node:url"
import { chromium, HALAMAN_UTAMA, openPage, PAGES } from "./halaman.mts"

const args = process.argv.slice(2).filter((a) => a !== "--ganti")
const [folder, nama, lebar] = args
if (!folder || folder !== basename(folder)) throw new Error("Isi nama folder tujuan, misalnya: sesudah")
if (folder === "sekarang") throw new Error("Folder sekarang/ terkunci.")
const ganti = process.argv.includes("--ganti") && !folder.startsWith("sekarang")
const semua = Object.keys(PAGES)
const pilihan = !nama || nama === "semua" ? semua : nama === "utama" ? HALAMAN_UTAMA : nama === "tambahan" ? semua.filter((n) => !HALAMAN_UTAMA.includes(n)) : nama.split(",")
const lebarnya = (lebar ?? "390,1280").split(",").map(Number)
const out = fileURLToPath(new URL(`../screenshot/${folder}`, import.meta.url))
mkdirSync(out, { recursive: true })

const browser = await chromium.launch({ channel: "msedge" })
for (const n of pilihan)
  for (const w of lebarnya) {
    const f = `${out}/${n}-${w}.png`
    if (existsSync(f) && !ganti) {
      console.log("LEWATI, sudah ada", n, w)
      continue
    }
    try {
      const { page, ctx, errors } = await openPage(browser, n, w)
      const info = await page.evaluate(() => ({
        path: location.pathname,
        h1: document.querySelector("h1")?.textContent,
        geser: document.documentElement.scrollWidth - innerWidth,
        alert: [...document.querySelectorAll('main [role="alert"]')].map((a) => a.textContent!.slice(0, 80)),
      }))
      // Tinggi layar dibuat setinggi isi: bar yang menempel jatuh di ujung bawah, bukan menutupi tengah halaman.
      const h = await page.evaluate(() => document.documentElement.scrollHeight)
      await page.setViewportSize({ width: w, height: Math.max(h, w < 700 ? 844 : 900) })
      await page.waitForTimeout(700)
      await page.evaluate(() => document.querySelectorAll("nextjs-portal").forEach((e) => e.remove()))
      await page.screenshot({ path: f, fullPage: true })
      console.log(n, w, JSON.stringify(info), errors.length ? errors : "")
      await ctx.close()
    } catch (e) {
      console.log("GAGAL", n, w, String(e).slice(0, 300))
    }
  }
await browser.close()
