# Berkontribusi

[English](CONTRIBUTING.md) | **Bahasa Indonesia**

Terima kasih sudah ingin membantu. Kamu tidak perlu menjadi programmer: koreksi fisika, adaptasi untuk jenjang sekolah, kalimat yang lebih jelas, atau ide blok baru sama berharganya dengan kode.

Kamu boleh menulis issue, diskusi, dan pull request dalam **bahasa Indonesia** maupun bahasa Inggris.

- **Punya pertanyaan?** Gunakan [Discussions](https://github.com/sulurdotdev/stemblocks/discussions).
- **Menemukan bug, fisika yang keliru, atau punya ide?** Buka [issue](https://github.com/sulurdotdev/stemblocks/issues/new/choose). Formulirnya memandu informasi apa saja yang diperlukan.
- **Perbaikan kecil?** Langsung kirim pull request.
- **Blok baru, tipe node baru, atau fitur baru?** Buka issue terlebih dulu agar tidak ada pekerjaan yang sia-sia.

Semua kontributor di sini mengikuti [kode etik](CODE_OF_CONDUCT.md).

## Empat jalur kontribusi

Guru, dosen, mahasiswa, pelajar, dan kontributor non-programmer bisa langsung memilih salah satu dari empat jalur berikut:

1. **Peninjau fisika dan pedagogi.** Periksa blok yang sudah ada terhadap miskonsepsi siswa, satuan, dan hukum fisika. Gunakan [daftar periksa tinjauan](#daftar-periksa-tinjauan) lalu kirim temuanmu lewat [formulir tinjau blok](https://github.com/sulurdotdev/stemblocks/issues/new?template=6-review.yml). Tidak perlu Git atau koding.
2. **Penyusun level SD, SMP, SMA.** Adaptasikan blok tingkat kuliah (`s1`) menjadi patch jenjang `sd`, `smp`, atau `sma` di `blocks/levels/` dengan mengikuti [docs/LEVELS.md](docs/LEVELS.md). Sebagian besar blok berawal dari `s1`, sementara `smp` dan `sd` masih membutuhkan banyak adaptasi. Kamu juga bisa mengusulkan adaptasi tanpa menulis JSON lewat [formulir adaptasi jenjang sekolah](https://github.com/sulurdotdev/stemblocks/issues/new?template=7-level.yml).
3. **Penyunting bahasa Indonesia dan konteks lokal.** Perbaiki terjemahan di `blocks/id/` dan dokumentasi bahasa Indonesia dengan mengikuti [docs/TRANSLATING.md](docs/TRANSLATING.md) agar penjelasannya mengalir seperti guru Indonesia yang baik.
4. **Pembuat blok baru (Studio atau dibantu AI).** Usulkan blok lewat [formulir blok baru](https://github.com/sulurdotdev/stemblocks/issues/new?template=3-block.yml), susun langsung di [Studio](https://stemblocks.org/studio) di browser tanpa persiapan lokal, atau buat bersama asisten AI dengan panduan [skills/stemblocks/SKILL.md](skills/stemblocks/SKILL.md).

## Daftar periksa tinjauan

Saat meninjau sebuah blok, periksa lima hal berikut:

- **Hukum fisika dan satuan.** Apakah persamaan, tanda positif/negatif, kasus batas, dan satuan SI sudah benar? Apakah nilai yang tampil sesuai dengan hukum fisikanya?
- **Kesesuaian miskonsepsi.** Apakah blok membahas kekeliruan yang memang sering dialami siswa, dan apakah pertanyaan dalam cerita mengujinya tanpa membocorkan jawaban?
- **Kejelasan visual 2D dan 3D.** Apakah siswa mudah melihat apa yang berubah saat parameter digeser? Apakah label, panah, dan diagram terbaca jelas di tampilan 3D maupun 2D?
- **Kesesuaian jenjang.** Apakah kosakata, jumlah kontrol, grafik, dan tempo gerak sesuai dengan jenjang target (`sd`, `smp`, `sma`, `s1`, atau `s2`) di [docs/LEVELS.md](docs/LEVELS.md)?
- **Bahasa Indonesia.** Apakah terjemahannya terdengar alami bagi pelajar, memakai sapaan "kamu", istilah buku teks, dan koma desimal sesuai [docs/TRANSLATING.md](docs/TRANSLATING.md)?

## Persiapan

Kamu memerlukan Git, Node 22.18 atau lebih baru, dan [pnpm](https://pnpm.io/installation). Versi pnpm tercantum di `package.json`.

```sh
git clone https://github.com/sulurdotdev/stemblocks
cd stemblocks
pnpm install
pnpm dev
```

Node menjalankan sumber TypeScript secara langsung, sehingga tes dan baris perintah tidak memerlukan tahap build.

| Perintah | Kegunaan |
| --- | --- |
| `pnpm dev` | Menjalankan situs lokal dengan semua blok |
| `pnpm check` | Memeriksa semua blok: nama, satuan, fisika, tata letak |
| `pnpm test` | Menjalankan semua tes |
| `pnpm lint` | Menemukan kemungkinan kesalahan kode tanpa menghakimi gaya format |
| `pnpm typecheck` | Pemeriksaan TypeScript untuk seluruh repositori |
| `pnpm build` | Membangun paket |
| `pnpm build:site` | Membangun situs |
| `pnpm check:words` | Mendaftar kalimat yang belum diterjemahkan ke bahasa Indonesia dan gagal bila ada nilai atau tautan yang hilang |
| `pnpm check:levels` | Memeriksa jenjang sekolah pada blok. Jika diberi nama blok, juga memeriksa fisika setiap jenjangnya |
| `pnpm check:docs` | Memeriksa tautan di berkas Markdown dan daftar blok di README |
| `pnpm changelog` | Menulis CHANGELOG.md dari berkas di `changes` |
| `pnpm stem help` | Bantuan baris perintah untuk blok |

## Peta repositori

| Folder | Isinya |
| --- | --- |
| `blocks/json` | Dokumen blok, satu berkas JSON per blok |
| `blocks/levels`, `blocks/id` | Perubahan blok untuk tiap [jenjang sekolah](docs/LEVELS.md) dan terjemahan [bahasa Indonesianya](docs/TRANSLATING.md) |
| `changes` | Perubahan yang dirasakan pengguna, satu berkas per perubahan |
| `packages/core` | Mesin inti: format, rumus, satuan, penyelesai, adegan, perender, pemeriksa, baris perintah |
| `packages/react` | Komponen React |
| `packages/mcp` | Server MCP untuk asisten AI |
| `packages/studio` | Studio yang dipakai oleh situs dan aplikasi desktop |
| `apps/desktop` | Studio sebagai aplikasi desktop dengan Tauri |
| `apps/mobile` | Aplikasi ponsel dengan Tauri untuk mencari dan memainkan blok |
| `packages/data` | Konstanta, satuan, dan sifat material beserta sumbernya |
| `apps/site` | Situs web |
| `skills` | Instruksi untuk agen coding |
| `docs` | Gambar, logo, serta panduan jenjang sekolah dan penerjemahan |
| `.github`, `scripts` | Alur kerja CI, templat, dan skrip bantu |

[AGENTS.md](AGENTS.md) menyebutkan berkas untuk setiap bagian mesin inti. [DESIGN.md](DESIGN.md) memuat aturan tampilan dan penulisan teks.

## Menulis blok

Satu blok menjelaskan satu hal yang sering disalahpahami siswa. [Panduan skill](skills/stemblocks/SKILL.md) adalah rujukan lengkap bagi manusia maupun agen AI. Secara ringkas:

1. **Jawab empat pertanyaan.** Apa yang sering disalahpahami siswa? Benda nyata apa yang menunjukkannya? Besaran apa yang harus terlihat? Hukum apa yang akan gagal jika modelnya keliru?
2. **Mulai dari contoh terdekat.** Salin satu berkas di `blocks/json`. Nama berkas dan `id` harus sama. VS Code melengkapi nama field secara otomatis. `title` menyebut mekanismenya dengan kata sederhana, misalnya "How a capacitor charges", dan tidak pernah berupa pertanyaan. `about` menjelaskan cara kerjanya dulu, baru apa yang tampak di layar.
3. **Tulis modelnya dulu:** `params`, `states`, `vars`, dan `checks`. Jalankan `pnpm stem check blocks/json/my-block.json` sampai lolos. `pnpm stem format` menjelaskan setiap field.
4. **Uji pemeriksaanmu.** Sengaja rusak satu persamaan, misalnya dengan membalik tanda. Jika `check` tetap lolos, pemeriksaan itu belum membuktikan apa-apa. Cari hukum yang lebih kuat.
5. **Susun adegannya,** lalu lihat hasilnya: `pnpm stem render blocks/json/my-block.json --t 1.2 -o out.png`. Coba semua sudut pandang.
6. **Susun ceritanya** dalam empat sampai enam beat. Biarkan pembaca menebak terlebih dulu. Periksa semua beat: `pnpm stem render blocks/json/my-block.json --beats -o story.png`.
7. **Daftarkan di situs.** Tempatkan di `FIRST` pada `packages/studio/src/catalog.ts`, dan tambahkan satu perubahan yang patut dicoba di `TRY` pada `apps/site/src/try.ts`. Tanpa daftar terjemahan di `blocks/id`, halamannya tetap berbahasa Inggris: lihat [docs/TRANSLATING.md](docs/TRANSLATING.md).
8. **Tambahkan jenjang sekolahnya** di `blocks/levels`: minimal jenjang asal tempat blok itu ditulis. Lihat [docs/LEVELS.md](docs/LEVELS.md).
9. **Tambahkan satu baris** di tabel [README.md](README.md#the-blocks) dan satu berkas di [`changes`](#catatan-perubahan).
10. Jalankan `pnpm check`, `pnpm check:levels my-block`, dan `pnpm check:docs`.

Angka di dalam teks berasal dari model dalam bentuk `{name}`. Jangan mengetik angka secara manual. Gunakan kata-kata dan rancanganmu sendiri, bukan menyalin dari buku atau situs lain. Sebutkan sumber data penting di pull request.

## Menambahkan tipe node

Periksa dulu apakah node yang sudah ada di dalam `group` cukup untuk kebutuhanmu. Tipe baru akan bertahan di format dokumen selama bertahun-tahun.

1. Temukan kosakata bidangnya, misalnya `circuit.ts` atau `structure.ts` di `packages/core/src`, lalu deskripsikan tipenya di `types`. Validasi, skema, bantuan CLI, dan Studio dibangun dari sana. Untuk bidang ilmu baru, lihat [cara menambahkan kosakata](AGENTS.md#how-to-add-a-vocabulary).
2. Ubah tipe itu menjadi bentuk grafis di fungsi `draw` pada kosakata yang sama. Bentuk 3D baru masuk ke `geo.ts`. Hanya bentuk dasar dan penanda yang berada di `spec.ts` dan `scene.ts`.
3. Gunakan bentuk yang sudah tersedia: mesh, garis, bidang, dan label, agar ketiga perender langsung bisa menggambarnya. Bentuk baru memerlukan perubahan di `webgl.ts`, `svg.ts`, dan `raster.ts`.
4. Beri tampilan 2D, yaitu simbol standar jika ada. Lihat [setiap elemen punya tampilan 2D](AGENTS.md#every-element-has-a-2d-look). Tambahkan demo di `apps/site/src/elements/demos.ts` karena tes menggambar setiap tipe dari sana.
5. Uji di `packages/core/test`: pastikan ukurannya wajar, nilainya terhingga, dan tergambar di 2D maupun 3D. `circuit.test.ts` adalah contoh yang baik.
6. Tulis ulang skemanya: `node packages/core/src/cli.ts schema > packages/core/schema.json`.
7. Pakai tipe itu di sebuah blok dan sebutkan di panduan skill bila penulis tidak akan menemukannya sendiri.

Dokumen adalah data. Tidak boleh ada node yang membawa kode, HTML, atau URL yang dimuat. Beri batas atas pada setiap perulangan baru karena dokumen dapat berasal dari siapa saja.

## Kode

- Tulis TypeScript yang hanya memakai sintaks yang bisa dihapus saat dijalankan langsung oleh Node: tanpa `enum` dan tanpa parameter properties. Gunakan akhiran `.ts` saat mengimpor.
- `packages/core` hanya memiliki satu dependensi. Penambahan dependensi kedua memerlukan alasan yang sangat kuat.
- Gunakan ulang buffer di perender dan penyelesai numerik. Jika kamu mengubah loop tersebut, ukur performa sebelum dan sesudahnya lalu tulis kedua angkanya di pull request.
- Tidak ada formatter otomatis. Ikuti gaya berkas yang disunting dan jangan memformat ulang baris yang tidak kamu ubah.

## Tes

`pnpm test` menjalankan semua tes dengan test runner bawaan Node. Untuk satu berkas saja: `node --test packages/core/test/expr.test.ts`.

Perbaikan bug dimulai dari tes yang gagal terlebih dulu. Fisika diuji terhadap jawaban yang diketahui benar, bukan terhadap keluaran kemarin.

## Gambar

Jika perubahanmu terlihat oleh pembaca, lampirkan gambar sebelum dan sesudah di pull request. Untuk blok yang berubah, alur kerja "Changed blocks" menggambar setiap beat dan menautkan gambarnya di ringkasan.

Gambar untuk dokumentasi disimpan di `docs`, berformat PNG dengan lebar maksimal 1300 piksel. Gunakan `pnpm stem render` untuk membuatnya.

## Catatan perubahan

Folder `changes` menyimpan satu berkas kecil untuk setiap perubahan yang terlihat oleh pengguna di situs, Studio, aplikasi, blok, atau format dokumen. Nama berkas diawali tanggal, misalnya `changes/2026-12-28-new-address.md`:

```md
---
date: 2026-12-28
kind: better
where: site, blocks
---

Satu atau dua kalimat untuk pengguna: apa yang berbeda sekarang dan apa yang perlu dilakukan.
```

- `kind` bernilai `new`, `better`, `fixed`, atau `breaking`. `breaking` berarti pengguna perlu melakukan sesuatu.
- `where` berisi satu atau lebih dari `site`, `studio`, `blocks`, `format`, `desktop`, `android`, dan `agents`.
- `pull` adalah nomor pull request jika sudah diketahui.

`pnpm changelog` memeriksa berkas-berkas tersebut dan menulis [CHANGELOG.md](CHANGELOG.md). Commit keduanya. Jika `CHANGELOG.md` mengalami konflik merge, jalankan ulang perintah tersebut.

Tes, alur kerja CI, panduan, dan perubahan kode internal yang tidak terlihat pengguna tidak memerlukan berkas di `changes`.

### Changeset

Paket npm memiliki versi, sehingga perubahan pada paket nantinya juga memerlukan changeset setelah versi 0.1.0 terbit di npm: `pnpm changeset`.

> [!NOTE]
> Versi 0.1.0 belum terbit di npm. Sampai saat itu, jangan tambahkan changeset.

## Commit dan pull request

- Jaga setiap pull request fokus pada satu topik.
- Awali pesan commit dengan kata kerja dan jelaskan perubahannya, misalnya `Add the capacitor` atau `Fix units of a sum`. Bagian isi menjelaskan alasannya. Tidak perlu awalan khusus.
- Isi templat pull request dan tautkan issue terkait.
- Kamu boleh memakai asisten AI, tetapi kamu harus memahami setiap barisnya dan memeriksa sendiri fisikanya.
- Karyamu diterbitkan di bawah [lisensi MIT](LICENSE).

## Proses tinjauan

1. Pemeriksaan otomatis berjalan. Pada pull request pertamamu, maintainer perlu menyalakannya terlebih dulu.
2. Maintainer membacanya. Untuk blok, urutannya: fisika, gagasan, adegan, kata-kata. Untuk kode: perilaku, batas, kecepatan, gaya.
3. Kamu akan menerima komentar. Label "Must" menahan merge, sedangkan "Could" bersifat opsional.
4. Dorong commit baru dan jangan menulis ulang commit yang sudah ditinjau. Proses merge menggabungkan semuanya menjadi satu commit.

Proyek ini dirawat oleh satu orang sehingga tanggapan bisa memakan waktu seminggu atau lebih. Setelah dua minggu tanpa kabar, tulis komentar pengingat.

Jika pertanyaan pada pull request belum dijawab lebih dari 30 hari, bot akan mengingatkan dan menutupnya 14 hari kemudian. Kamu selalu bisa membukanya kembali.
