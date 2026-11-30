import type { NextConfig } from "next";
import { isRelativeBase, parseEnv, publicEnvSchema, serverEnvSchema } from "./src/lib/env.schema";

// PRD Frontend 9.4: variabel kosong membuat next dev, build, dan start gagal di sini,
// sebelum halaman mana pun dirender.
const publicEnv = parseEnv(publicEnvSchema, process.env);
const serverEnv = parseEnv(serverEnvSchema, process.env);

// Usulan D330: uji HP lewat satu tunnel HTTPS. Mati kalau kedua URL publik absolut dan DEV_TUNNEL_HOST kosong,
// sehingga perilaku dari localhost tidak berubah. Path relatif meneruskan REST dan Socket.IO ke API lewat
// rewrites, jadi browser hanya bicara ke origin halaman (satu tunnel, tanpa CORS lintas domain).
const apiProxied = isRelativeBase(publicEnv.NEXT_PUBLIC_API_BASE_URL);
const socketProxied = isRelativeBase(publicEnv.NEXT_PUBLIC_SOCKET_URL);
const apiOrigin = new URL(serverEnv.API_INTERNAL_BASE_URL).origin;
const tunnelHost = process.env.DEV_TUNNEL_HOST?.trim();
const distDir = process.env.NEXT_DIST_DIR?.trim();

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  // Server dev kedua (uji konfigurasi) tidak boleh berebut .next/dev dengan server utama.
  ...(distDir ? { distDir } : {}),
  // Hostname tunnel saja, tanpa skema dan port (dokumentasi allowedDevOrigins).
  ...(tunnelHost ? { allowedDevOrigins: [tunnelHost] } : {}),
  // Engine.IO hanya menerima "/socket.io/" bergaris miring akhir; tanpa ini Next mengalihkannya ke "/socket.io".
  ...(socketProxied ? { skipTrailingSlashRedirect: true } : {}),
  ...(apiProxied || socketProxied
    ? {
        async rewrites() {
          return [
            ...(apiProxied
              ? [{ source: `${publicEnv.NEXT_PUBLIC_API_BASE_URL}/:path*`, destination: `${serverEnv.API_INTERNAL_BASE_URL}/:path*` }]
              : []),
            // Aturan pertama menjaga garis miring akhir: ":path*" kosong menghasilkan "/socket.io" tanpa garis miring.
            ...(socketProxied
              ? [
                  { source: "/socket.io/", destination: `${apiOrigin}/socket.io/` },
                  { source: "/socket.io/:path+", destination: `${apiOrigin}/socket.io/:path+` },
                ]
              : []),
          ];
        },
      }
    : {}),
  images: {
    // Hanya bucket publik Supabase (foto listing). Signed URL privat (/object/sign/) sengaja
    // tidak cocok, supaya dokumen e-KYC dan bukti tidak pernah lewat optimizer (CLAUDE.md jebakan 13).
    remotePatterns: [{ protocol: "https", hostname: "*.supabase.co", pathname: "/storage/v1/object/public/**" }],
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
