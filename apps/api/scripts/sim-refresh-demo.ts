/**
 * Pembaruan DI TEMPAT judul dan foto listing simulasi (H141, usulan D304).
 *
 *   npm run sim:refresh-demo                          dry-run: unduh foto, cetak rencana
 *   npm run sim:refresh-demo -- --apply --confirm-host <host> [--laporan berkas.json]
 *   ... --tanpa-foto                                  judul saja (selama foto belum tersedia, H184)
 *
 * Tidak menjalankan seed ulang: basis data dev memuat order uji dan data
 * penelitian (Data-Simulasi Bagian 11). Yang diubah hanya `listings.title` dan
 * `listing_photos.file_url` milik akun @sim.jasana.test, id baris tetap. Order,
 * snapshot judul di order (aturan 8), dan ledger tidak disentuh.
 *
 * Pembagian judul dan foto memakai `assignDemoContent`, sama dengan seed, jadi
 * seed berikutnya menghasilkan pembagian yang sama untuk urutan id yang sama.
 * Foto diunduh menurut `sim/photo-credits.json` ke `scripts/sim-photos/<slug>/`.
 *
 * Urutan per foto: unggah objek baru, baru UPDATE baris, baru hapus objek lama.
 * Gagal di tengah meninggalkan baris lama yang masih utuh, jadi aman diulang.
 */

import './sim/env';
import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { prisma } from '@jasana/database';
import { LISTING_PHOTO_BUCKET } from '../src/config/constants';
import { detectFileType } from '../src/lib/file-signature';
import { storage } from '../src/lib/supabase';
import { assignDemoContent, photosPerSub, TITLES, type SubSlug } from './sim/data';
import { assertTarget, simPhotoDir, simPhotoFiles, SIM_DOMAIN } from './sim/lib';

export interface PhotoCredit {
  file: string;
  unsplash_id: string;
  page_url: string;
  photographer: string;
  download_url: string;
}
export interface PhotoCredits {
  license: { name: string; url: string };
  photos: Record<SubSlug, PhotoCredit[]>;
}

export const CREDITS_PATH = resolve(__dirname, 'sim/photo-credits.json');
export const loadCredits = (): PhotoCredits => JSON.parse(readFileSync(CREDITS_PATH, 'utf8')) as PhotoCredits;

const args = process.argv.slice(2);
const value = (name: string) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
};
const APPLY = args.includes('--apply');
const TANPA_FOTO = args.includes('--tanpa-foto');

/** Unduh foto yang belum ada, validasi JPEG lewat magic bytes dan batas 5 MB bucket listing-photos. */
async function fetchPhotos(credits: PhotoCredits) {
  for (const [slug, photos] of Object.entries(credits.photos) as [SubSlug, PhotoCredit[]][]) {
    const dir = simPhotoDir(slug);
    mkdirSync(dir, { recursive: true });
    for (const photo of photos) {
      const path = join(dir, photo.file);
      if (existsSync(path)) continue;
      const res = await fetch(photo.download_url);
      if (!res.ok) throw new Error(`Unduh ${slug}/${photo.file} gagal: ${res.status}`);
      const bytes = Buffer.from(await res.arrayBuffer());
      if (detectFileType(bytes)?.mime !== 'image/jpeg' || bytes.length > 5 * 1024 * 1024) {
        throw new Error(`${slug}/${photo.file} bukan JPEG atau lebih dari 5 MB`);
      }
      writeFileSync(path, bytes);
      console.log(`  unduh ${slug}/${photo.file} (${Math.round(bytes.length / 1024)} KB)`);
    }
    writeFileSync(
      join(dir, 'SUMBER.txt'),
      photos.map((p) => `${p.file}  ${p.page_url}  oleh ${p.photographer}  ${credits.license.name} (${credits.license.url})`).join('\n') + '\n',
    );
  }
}

const objectPath = (fileUrl: string) => fileUrl.slice(storage.publicUrl(LISTING_PHOTO_BUCKET, '').length);

async function main() {
  if (!TANPA_FOTO) {
    await fetchPhotos(loadCredits());
    const incomplete = (Object.keys(TITLES) as SubSlug[]).filter((slug) => simPhotoFiles(slug).length !== photosPerSub(slug));
    if (incomplete.length > 0) throw new Error(`Foto belum lengkap untuk: ${incomplete.join(', ')}. Pakai --tanpa-foto untuk judul saja.`);
  }

  const listings = await prisma.listing.findMany({
    where: { providerProfile: { user: { email: { endsWith: SIM_DOMAIN } } } },
    select: {
      id: true, title: true,
      subcategory: { select: { slug: true } },
      providerProfile: { select: { userId: true } },
      photos: { select: { id: true, fileUrl: true }, orderBy: [{ displayOrder: 'asc' }, { createdAt: 'asc' }] },
    },
  });
  const plan = assignDemoContent(
    listings.map((l) => ({ id: l.id, slug: l.subcategory.slug as SubSlug, photoCount: l.photos.length })),
    (slug) => simPhotoFiles(slug).length,
  );
  const report = listings.map((l) => {
    const { title, photos } = plan.get(l.id)!;
    const files = simPhotoFiles(l.subcategory.slug);
    return {
      listing_id: l.id,
      slug: l.subcategory.slug,
      old_title: l.title,
      new_title: title,
      photos: TANPA_FOTO ? [] : l.photos.map((p, k) => ({ photo_id: p.id, old_url: p.fileUrl, file: files[photos[k]!]!.name, new_url: null as string | null })),
    };
  });
  const titleChanges = report.filter((r) => r.old_title !== r.new_title).length;
  const photoRows = report.reduce((n, r) => n + r.photos.length, 0);
  console.log(`${listings.length} listing simulasi: ${titleChanges} judul berubah, ${photoRows} baris foto diganti.`);
  console.log(`Judul unik setelah pembaruan: ${new Set(report.map((r) => r.new_title)).size} dari ${report.length}.`);

  if (APPLY) {
    const target = assertTarget(process.env.DATABASE_URL, { confirmHost: value('--confirm-host') });
    console.log(`Menulis ke ${target.host}/${target.database}`);
    for (const r of report) {
      const listing = listings.find((l) => l.id === r.listing_id)!;
      if (r.old_title !== r.new_title) await prisma.listing.update({ where: { id: r.listing_id }, data: { title: r.new_title } });
      for (const photo of r.photos) {
        const file = simPhotoFiles(r.slug).find((f) => f.name === photo.file)!;
        // Folder milik pemilik dengan nama UUID, bentuk yang sama dengan signed-url, supaya lolos aturan addPhoto.
        const path = `${listing.providerProfile.userId}/${randomUUID()}`;
        await storage.upload(LISTING_PHOTO_BUCKET, path, file.bytes, file.mime);
        photo.new_url = storage.publicUrl(LISTING_PHOTO_BUCKET, path);
        await prisma.listingPhoto.update({ where: { id: photo.photo_id }, data: { fileUrl: photo.new_url } });
        // Objek lama dihapus terakhir. Kalau gagal, sisanya disapu cron berkas yatim.
        await storage.remove(LISTING_PHOTO_BUCKET, [objectPath(photo.old_url)]).catch((e: Error) => console.warn(`  hapus objek lama gagal: ${e.message}`));
      }
      process.stdout.write('.');
    }
    console.log('\nSelesai.');
  } else {
    console.log('Dry-run. Jalankan ulang dengan --apply untuk menulis.');
  }
  const out = value('--laporan');
  if (out) writeFileSync(out, JSON.stringify(report, null, 2));
}

if (require.main === module) {
  main()
    .catch((error) => {
      console.error(error instanceof Error ? error.message : error);
      process.exitCode = 1;
    })
    .finally(() => prisma.$disconnect());
}
