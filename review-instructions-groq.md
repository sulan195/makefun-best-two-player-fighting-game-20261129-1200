# Instruksi lensa kepatuhan (GPT-OSS 120B) — EMBERCLASH

Lensa KEPATUHAN KIT saja (bukan review gameplay — sudah direview Luna).
Periksa main.ts, main.js, input.js terhadap:
1. main.ts memakai buildDossier dari vendor/makefun-game.ts tanpa modifikasi vendor; game/ disalin utuh; dossier.json ditulis benar.
2. game/ statis: tidak ada fetch/XHR/WebSocket/import http di kode game; semua aset di bawah game/.
3. Input: mapping tombol P1/P2 konsisten dengan yang ditampilkan menu (F/G/H dan ,/./); translasi input ke Match (move string) benar; tidak ada key yang tidak terpakai/bertabrakan.
4. Struktur: file terpecah per tugas jelas, nama deskriptif (kriteria juri #5).
Laporkan temuan per severity (CRITICAL/MAJOR/MINOR) dengan file:baris. Jangan mengarang; bila tidak ada bukti, katakan tidak ada.
