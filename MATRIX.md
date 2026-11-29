# Matriks Persyaratan & Kriteria — best-two-player-fighting-game-20261129-1200

## Uji satu kalimat (Fase 1 butir 2B)
"Dua pandai besi rival berduel di jembatan antara dua tungku raksasa — setiap pukulan yang mendarat memanaskan senjatamu, dan senjata yang membara penuh melepaskan Forge Burst yang bisa mengakhiri ronde dalam satu ayunan."

## Persyaratan (detail API + requirements + RULES.txt)
| # | Persyaratan | Bukti / lokasi |
|---|---|---|
| R1 | Game fighting 2 pemain lengkap, desktop browser, file statis, tanpa network request | game/ statis; index.html + ES modules lokal; tanpa fetch/CDN |
| R2 | Keyboard + mouse | P1 WASD+F/G/H, P2 panah+`,`/`.`/`/`; mouse: menu, rematch, pause |
| R3 | Orisinal: ide, art, suara, nama sendiri; bukan tiruan game komersial | Nama BRAM & VESK, stage Twin Furnaces, semua art prosedural canvas + SFX WebAudio synth |
| R4 | Dua petarung satu layar, health bar, gerakan berjangkauan, ronde berakhir dengan pemenang — TERLIHAT di screenshot | HUD health bar + round pip + timer; 4 screenshot staged deterministik |
| R5 | Repo GitHub publik milik akun sendiri, dibuat sesudah kompetisi dibuka (29 Nov 19:00 WIB), lisensi OSI | makefun-best-two-player-fighting-game-20261129-1200, LICENSE MIT 2026 |
| R6 | main.ts (Node 22) di root; vendor/makefun-game.ts dari kit tanpa diubah | main.ts adaptasi starter (ditulis sendiri); vendor disalin byte-identik |
| R7 | game/ playable: index.html buka di desktop Chrome dan bisa dimainkan; semua file yang dimuat di bawah game/ | serve.ts; uji headless Chrome |
| R8 | 3–4 screenshot di screenshots/, render asli kode game sendiri; pertama = cover | 4 shot staged (?shot=cover/burst/block/ko), 1280x720, ≤256 KiB |
| R9 | Transkrip sesi AI yang membangunnya; ≥30% authored, ≥5 turn, ≥2 revisi/file | bundle kit CLI + --muse-usage (diserahkan ke orkestrator bila perlu) |
| R10 | Maks 10 submit/hari, 20 total; submit terakhir = entri final | Kuota: day 6/6 tersisa, total 40 hard limit |
| R11 | Entry signature (escrow OPEN) — submit --keypair w37x | CLI kit submit --keypair ~/workspace/makefun/makefun-keypair.json |
| R12 | Dossier ≤163.840 byte; game/ ≤993 file & 48 MiB; index.html ≤1 MiB; screenshot ≤256 KiB, sisi panjang ≤1280, sisi pendek ≥480 | main.ts buildDossier + kit check 0 gagal |
| R13 | README bawa 3 badge make.fun live + About repo (website make.fun, topik makefun) | README.md template requirements |

## Kriteria juri (RULES.txt, urutan penting)
1. **Kelengkapan di screenshot**: dua petarung, health bar, gerakan berjangkauan, ronde berakhir dengan pemenang.
2. **Fun & depth**: gerakan dengan reach & recovery berbeda, match-up yang bisa dipelajari, ronde menghargai pembacaan lawan.
3. **Feel & polish**: hitstop, block yang terbaca, input yang keluar saat dimaksud (buffer).
4. **Look & originality**: siluet & warna petarung berbeda, stage tidak melawan sprite, hit spark yang mendarat.
5. **Structure**: sumber terpecah per file satu tugas jelas, nama file/fungsi deskriptif (outline juri hanya menampilkan deklarasi pertama).

## Pelajaran yang diterapkan (makefun-lessons.md)
- Screenshot pertama = wajah entri; cover harus adegan clash paling padat (bukan menu kosong).
- Juri hanya melihat contact sheet + outline sumber → nama file/fungsi deskriptif; stage & sprite harus terbaca saat diperkecil.
- Blind rounds: tidak ada dev rank live; yang menentukan = lolos cut 200 dev-board (12 game dev vs house) → final heat (Swiss + playoff top-40). Target: menang meyakinkan vs 4 house games di dev.
- Dev rate bukan proksi peringkat final; kualitas screenshot + kedalaman gameplay yang menentukan.
- Jangan salin starter (dossier identik = house game #2, rate ikut house).
- Budget dossier: kode harus ringkas tapi terstruktur (cap 160 KiB teks).
