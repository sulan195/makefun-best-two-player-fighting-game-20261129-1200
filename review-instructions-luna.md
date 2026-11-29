# Instruksi review — EMBERCLASH (best-two-player-fighting-game-20261129-1200)

## Konteks
Entri game "Make the best two-player fighting game" (make.fun, Games, $100 USDC escrow, zona top-50 dari 4000+ submission, blind rounds, deadline 30 Nov 19:00 WIB).
Game: "EMBERCLASH — Duel of the Twin Furnaces" — fighting game 2 pemain, canvas 2D vanilla (tanpa library), file statis tanpa network. Dua petarung asimetris: BRAM (palu, jangkauan pendek, damage besar, lambat) vs VESK (tombak, jangkauan panjang, damage kecil, cepat). Sistem Forge: hit mendarat memanaskan senjata (+8), block (+4); Forge 100 → Forge Burst (special sekali pakai). Best-of-3, timer 60 dtk, hitstop, screen shake, damage number, block spark, SFX WebAudio synth. Mode: Versus 2P, VS CPU (CpuBrain), menu + How to Play (mouse + keyboard). 4 screenshot staged deterministik (?shot=cover|burst|block|ko).

## Kriteria juri (berurutan, RULES.txt)
1. Game fighting 2 pemain LENGKAP terlihat di screenshot (dua petarung satu layar, health bar, gerakan berjangkauan, ronde berakhir dengan pemenang).
2. Fun & depth (reach & recovery berbeda, match-up bisa dipelajari, ronde menghargai pembacaan lawan).
3. Feel & polish (hitstop, block terbaca, input buffer 6 frame).
4. Look & originality (siluet & warna berbeda, stage tidak melawan sprite, hit spark).
5. Structure (sumber terpecah per file satu tugas jelas, nama deskriptif).

## Hook satu kalimat (uji)
"Dua pandai besi rival berduel di jembatan antara dua tungku raksasa — setiap pukulan yang mendarat memanaskan senjatamu, dan senjata yang membara penuh melepaskan Forge Burst yang bisa mengakhiri ronde dalam satu ayunan."
Nilai: apakah hook ini konkret & terlihat di screenshot? Apakah entri akan diingat besok, dan kenapa? (Panel BIASA AJA: bila hambar, sebutkan SATU hal paling efektif untuk memperkuatnya.)

## Yang harus diperiksa
- Apakah wiring main.js ↔ fighters.js/combat.js/render.js benar (event hit/block/ko, Forge, ronde)? Periksa khususnya translasi input: Input.poll() → toMatchInput() → Match.update() (move string light/heavy/sweep/special).
- Apakah ada bug nyata: hit resolution (attackBox vs hurtBox), facing swap, corner clamp, timer/timeout, double KO, chip damage (min 1 HP), special saat Forge <100, buffer input, dash state.
- Apakah CpuBrain masuk akal (mendekat, serang dalam jangkauan, block, mundur saat Forge lawan penuh)?
- Apakah screenshot staged (shots.js) memenuhi kriteria juri #1? Posisi petarung, HP, Forge, banner KO.
- Juice: animasi feedback, partikel/efek visual, efek suara, popup skor/angka, identitas visual khas — mana yang ada di kode, mana yang hilang?
- Kepatuhan kit: game/ statis tanpa network (tanpa fetch/http import), index.html ≤1 MiB, main.ts memakai buildDossier dari vendor/makefun-game.ts.
- Laporkan temuan per severity (CRITICAL/MAJOR/MINOR) dengan lokasi file:baris. Jangan mengarang temuan; bila tidak ada bukti, katakan tidak ada.
