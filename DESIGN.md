# DESIGN — EMBERCLASH: Duel of the Twin Furnaces

## Hook (wajib Fase 2)
(a) Hook satu kalimat: "Dua pandai besi rival berduel di jembatan antara dua tungku raksasa — setiap pukulan yang mendarat memanaskan senjatamu, dan senjata yang membara penuh melepaskan Forge Burst yang bisa mengakhiri ronde dalam satu ayunan."
(b) Referensi papan atas + langkah melampaui:
- Street Fighter 6 — meter modern (Drive) yang mengatur tempo + move list yang terbaca. Melampaui: meter kami (Forge) bukan sumber daya netral — ia tumbuh dari agresi yang mendarat dan terlihat langsung di senjata (pijar bertahap), jadi penonton/juri membaca momentum tanpa HUD tambahan.
- Tekken 8 — sistem Heat yang mengubah agresi jadi tekanan. Melampaui: Forge Burst kami satu momen klimaks tunggal per ronde (bukan mode berkepanjangan), dengan sinematik zoom + slow-mo, sehingga screenshot KO-nya ikonik.
- Guilty Gear Strive — siluet & warna petarung sangat berbeda, hit spark besar yang terbaca. Melampaui: dua petarung asimetris ekstrem (reach vs damage): VESK tombak panjang/cepat/rusak kecil vs BRAM palu pendek/lambat/rusak besar — match-up yang bisa dipelajari dalam 30 detik, bukan sekadar reskin.
(c) Skrip 30 detik pertama (pemain/juri): 0–3 dtk: layar judul "EMBERCLASH" di atas jembatan tungku, api menyala, tekan ENTER/klik START. 3–6 dtk: "ROUND 1 — FIGHT!" kedua petarung saling mendekat. 6–15 dtk: VESK menusuk dari jauh (jangkauan tombak terlihat), BRAM menahan (block spark biru) lalu membalas palu berat (hitstop + shake + angka damage). 15–25 dtk: senjata BRAM mulai berpijar oranye (Forge naik), VESK dash mundur, penonton paham taruhannya. 25–30 dtk: Forge Burst pertama atau ronde 1 berakhir KO — pemenang berpose di atas lawan yang jatuh.

## Petarung (rev4 — roster 4, dipilih di layar pilih karakter)
- BRAM, Ironclad Forgewarden (merah-oranye/besi): palu perang raksasa. Light: ayunan palu pendek, cepat-ish; Heavy: hantaman atas, lambat, damage besar, armor saat startup; Special: Forge Burst palu (jarak 130px). Combo: ANVIL BREAKER (L→L→H). HP 100.
- VESK, Ashen Spearweaver (teal/biru-es): tombak kembar. Light: tusukan 110px cepat; Heavy: sapuan putar 120px; Special: Forge Burst tombak (jarak 160px, cepat). Combo: IMPALE THRUST (S→L→H). HP 100.
- SABLE, Harbour Chainwright (hijau lumut/kuningan): rantai + jangkar. Jangkauan terpanjang, HP 120, jalan paling lambat. Combo: ANCHOR CRUSH (L→S→H).
- JUNO, Twin-Flash Dancer (ungu/fuchsia): belati kembar. Tercepat, HP 85, sweep & special meluncur. Combo: CRIMSON SPIRAL (L→L→S→H).
- Semua: block (chip, tidak bisa mati oleh chip — min 1 HP), dash, jump, crouch, sweep (crouch+light), throw (light+heavy bersamaan — grab tak-terblock, whiff vs lawan di udara).
- Layar pilih: kursor per pemain (P1 A/D + F lock/G unlock; P2 panah + , lock/. unlock), mirror boleh (P2 palet alternatif), auto-lock 900 frame, mode CPU memilih sendiri saat P1 lock.

## Sistem
- Forge meter 0–100: +8 per hit mendarat, gain kecil saat block/diblock (+2 untuk yang mem-block). Penuh → senjata berpijar putih-oranye + Special tersedia (sekali pakai, meter habis).
- Combo: hit beruntun selama lawan masih hitstun menaikkan counter; damage diskala 85%/70%/60% untuk hit ke-2/3/4+, menyelesaikan sekuens khas petarung = FINISHER bernama + bonus damage. Hit yang mendarat bisa di-cancel ke move berikutnya.
- Guard meter 0–100: block menguras (light 8 / heavy 14 / special 20); kosong → GUARD BREAK (stun 42 frame, meter pulih penuh); regen sesudah 55 frame di luar block.
- Hitstop 3–6 frame; screen shake skala damage; damage number popup; hit spark partikel; block spark; KO slow-mo 40 frame + burst + banner pemenang.
- Ronde best-of-3, timer 60 dtk; timeout → HP lebih tinggi menang; double KO → ronde seri (ulang, pip tidak bertambah).
- Input buffer 6 frame; coyote? tidak perlu. Cross-up: saat melewati lawan, arah hadap bertukar otomatis.
- Mode: Versus 2P (default), vs CPU (AI: mendekat, string combo sendiri, throw dari dekat, block acak, mundur saat Forge lawan penuh), Attract/demo (CPU vs CPU sesudah menu diam 600 frame).
- Staging screenshot deterministik (?shot=cover|burst|block|ko&seed=1, &pair=SABLE,JUNO memilih pasangan): posisi/HP/meter/pose dipatok, tanpa RNG.

## File (satu tugas jelas per file)
- game/index.html — halaman, canvas 1280x720, HUD DOM? (HUD digambar canvas agar tampil di screenshot) + status aria.
- game/src/config.js — konstanta, tabel move 4 petarung, warna, stage.
- game/src/audio.js — WebAudio synth: hit/clang/whoosh/KO/UI + drone tungku; init saat input pertama.
- game/src/input.js — keyboard P1/P2 + mouse menu; buffer input; cegah scroll panah.
- game/src/fighters.js — state machine petarung (idle/walk/jump/attack/block/hitstun/KO), hitbox & hurtbox, facing.
- game/src/combat.js — resolusi hit, Forge meter, ronde/timer, AI CPU, kondisi menang.
- game/src/particles.js — spark, damage popup, shake, jejak api.
- game/src/render.js — gambar stage (tungku, jembatan, rantai, lava), petarung (prosedural, siluet berbeda), HUD (health bar, pip, timer, Forge).
- game/src/shots.js — staging deterministik 4 adegan screenshot.
- game/src/main.js — loop fixed timestep 60 Hz, state menu/fight/end, wiring.
- main.ts / serve.ts / vendor/makefun-game.ts / tests/test-game.mjs (Node, logika murni).

## Edge case (12)
1. Timer habis → pemenang HP tertinggi; seri HP → ronde seri.
2. Double KO di frame sama → ronde seri.
3. Chip damage block tidak bisa membunuh (HP min 1).
4. Special saat meter <100 → ditolak, bunyi "deny", tanpa konsumsi.
5. Input saat hitstun/blockstun → masuk buffer 6 frame, dieksekusi saat pulih; bila kedaluwarsa dibuang.
6. Lompat melewati lawan → facing bertukar; serangan tidak bisa mengenai punggung sendiri.
7. Dorong ke sudut → clamp di tepi stage; tidak ada push-through lawan (soft push).
8. Pause (P/Esc) & blur window → kunci dilepas, loop dijeda, audio disenyapkan.
9. Resize canvas → skala letterbox tetap 1280x720 logis; screenshot tetap 1280x720.
10. Audio belum diizinkan browser → init pada input pertama; tanpa audio game tetap jalan.
11. Rematch (R/klik) → reset penuh HP/meter/pip/timer tanpa reload.
12. ?shot deterministik: seed tetap, tanpa RNG/time; dua render berturut sama persis (kecuali animasi api — dipatok frame-nya).

## Rencana iterasi (grade-race terkompresi, deadline <24 jam)
- Putaran 1 (siklus ini): build penuh → playtest + screenshot → panel → submit sebelum cutoff ronde 1 (01:00 WIB).
- Putaran berikut: tunggu skor ronde (AMENDEMEN JEDA SKOR), perbaiki temuan playtest/panel paling berdampak dulu, resubmit selama kuota + cadangan ≥2 slot sesudah resubmit.
