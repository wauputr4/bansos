# Kontribusi bansos lewat MCP

Server MCP menerima koneksi Streamable HTTP dan mengharuskan izin OAuth pada scope
`submission:write`. Izin terikat pada akun GitHub. Agent dapat memeriksa isian dengan
`validate_submission` lalu memakai `submit_for_review` setelah pengguna menyetujui
isinya. Hasil submit berisi nomor usulan serta tautan dashboard. Usulan mengikuti antrean
dan aturan moderasi yang sama dengan form web.

## Demo lokal

Gunakan konfigurasi D1 demo dan migrasi lokal seperti dijelaskan di
[Panduan katalog dinamis](dynamic-catalog.md). Jalankan Vite pada `127.0.0.1:5198` dan
masuk lewat `/auth/demo?as=user`. Di terminal lain dari checkout yang sama, jalankan:

```sh
npm run dev:mcp
node scripts/smoke-mcp-local.mjs
```

Worker mendengarkan di `http://127.0.0.1:5199/mcp`. Kedua proses harus memakai direktori
penyimpanan Wrangler yang sama. Jika Vite menggunakan direktori berbeda, teruskan
`-- --persist-to /absolute/path/.wrangler/state` ke skrip `dev:mcp`. Demo memakai sesi web
lokal untuk consent. Smoke test hanya menargetkan loopback dan menarik kembali fixture usulannya.

## Konfigurasi staging dan produksi

- Jalankan Worker terpisah melalui HTTPS. Pakai origin Worker yang sebenarnya sebagai
  `MCP_ORIGIN` dan origin web sebagai `SITE_ORIGIN`.
- Ikat `DB` ke D1 milik lingkungan web yang sama dan gunakan namespace `OAUTH_KV` terpisah
  untuk setiap lingkungan. Konfigurasi lokal berisi binding demo.
- Gunakan GitHub OAuth App khusus MCP dengan callback `<MCP_ORIGIN>/github/callback`.
  Konfigurasikan `MCP_GITHUB_CLIENT_ID` dan Secret `MCP_GITHUB_CLIENT_SECRET` pada Worker.
- Pakai `global_fetch_strictly_public` untuk dukungan Client ID Metadata Document.
  Jika notifikasi dibutuhkan, gunakan konfigurasi Discord lingkungan yang sama.
- Setelah Worker siap, set `BANSOS_MCP_URL` pada web ke URL HTTPS server yang berakhir
  dengan `/mcp`. Tanpa variabel ini tab MCP hanya muncul pada demo lokal.

Sebelum rilis, uji login GitHub nyata, pembatalan consent, token kedaluwarsa, scope,
akun terblokir, dan alur review dengan klien tujuan di staging.
