<h1>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/logo-dark.svg" />
    <img src="docs/logo-light.svg" alt="StemBlocks" height="56" />
  </picture>
</h1>

[English](README.md) | **Bahasa Indonesia**

StemBlocks adalah pustaka React untuk model fisika interaktif. Setiap model berupa satu dokumen JSON.

**[Coba bloknya](https://stemblocks.org/id)** di browser. Tidak perlu memasang apa pun.

StemBlocks adalah bagian dari [Sulur](https://github.com/sulurdotdev): alat sumber terbuka yang tumbuh bersamamu.

[![CI](https://github.com/sulurdotdev/stemblocks/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/sulurdotdev/stemblocks/actions/workflows/ci.yml)
[![Lisensi MIT](https://img.shields.io/badge/licence-MIT-c4491b)](LICENSE)

![Dua kereta di antara pegas dan dihubungkan oleh pegas ketiga. Pena pada tiap kereta menggambar ayunannya di kertas yang bergerak](docs/coupled-carts.png)

## Apa itu StemBlocks

Sebuah **blok** adalah model yang berjalan di browser. Pada blok mesin engkol-torak, persamaan menghitung posisi dan kecepatan torak saat engkol berputar. Cerita di dalamnya dapat meminta siswa menebak geraknya sebelum mereka melihat hasilnya.

- **Untuk pelajar dan mahasiswa.** Ubah panjang batang penghubung, lalu amati bagaimana gerak toraknya berubah.
- **Untuk guru, dosen, dan penulis.** Tulis persamaan dan bagian model dalam JSON. StemBlocks menggambar modelnya dan membangun kontrol dari parameternya. Banyak blok memiliki [jenjang sekolah](docs/LEVELS.md) dari SD hingga S2, masing-masing dengan bahasa, kontrol, dan pertanyaan yang sesuai. Bagikan satu jenjang lewat alamatnya: `/id/blocks/<blok>?level=smp`.
- **Untuk developer.** Pasang blok di halaman React dengan komponen `StemBlock`.
- **Untuk asisten AI.** Gunakan persamaan model untuk menjawab pertanyaan tentang geraknya, lalu hentikan model di momen yang tepat.

Pemeriksa otomatis melaporkan nama yang tidak dikenal, satuan yang tidak cocok, dan label yang bertumpuk. Pemeriksa juga menguji hukum dari dokumennya, misalnya apakah panjang batang penghubung tetap konstan.

| | |
| --- | --- |
| ![Rangkaian listrik di atas papan kayu: baterai, sakelar, resistor, dan kapasitor yang terisi](docs/rc-circuit.png) | ![Mesin torak yang dibelah dengan koin yang terangkat dari atas torak](docs/slider-crank.png) |
| ![Tiga kumparan mengelilingi magnet pada poros. Arusnya menghasilkan medan yang berputar, dan magnet mengikutinya](docs/rotating-field.png) | ![Roda berputar yang digantung pada satu ujung porosnya dan bergerak mengelilingi tiang](docs/gyroscope.png) |

## Mulai cepat

> [!NOTE]
> StemBlocks masih di versi 0.1 dan **belum tersedia di npm**. Saat ini kamu bisa memakainya langsung dari repositori ini. Format dokumennya masih dapat berubah.

Kamu memerlukan Git, Node 22.18 atau lebih baru, dan [pnpm](https://pnpm.io/installation). Browser juga perlu mendukung WebGL2.

```sh
git clone https://github.com/sulurdotdev/stemblocks
cd stemblocks
pnpm install
pnpm dev
```

Perintah tersebut membuka situs lokal berisi semua blok.

### Di proyek React

Selama paket belum terbit di npm, bangun paketnya lalu pasang berkas arsipnya:

```sh
# di dalam folder stemblocks
pnpm build
pnpm pack:all ~/stemblocks-packs

# di dalam proyekmu
npm install ~/stemblocks-packs/sulur-stemblocks-{0,react,blocks}*.tgz @ui-sdk/core@0.1.0-beta.26 @ui-sdk/react@0.1.0-beta.26
```

```tsx
import { StemBlock } from "@sulur/stemblocks-react";
import "@sulur/stemblocks-react/styles.css";
import doc from "@sulur/stemblocks-blocks/slider-crank.json";

export default function Page() {
  return <StemBlock doc={doc} />;
}
```

Komponen ini membutuhkan React 19. Kontrolnya dibangun dengan [UI SDK](https://ui-sdk.dev), dan warnanya mengikuti variabel shadcn/ui bila proyekmu memakainya. Server mengirim gambar pertama dalam format SVG sehingga pembaca langsung melihat model sebelum skrip berjalan.

Kamu juga bisa menyusun tiap bagiannya sendiri:

```tsx
import { StemLink, StemPlayer, StemRoot, StemStage, StemValue } from "@sulur/stemblocks-react";
import "@sulur/stemblocks-react/styles.css";
import doc from "@sulur/stemblocks-blocks/slider-crank.json";

export default function Page() {
  return (
    <StemRoot doc={doc}>
      <div data-slot="stem">
        <StemStage />
        <StemPlayer />
        <p>
          Torak bergerak paling cepat <StemLink href="stem:slider-crank?t=0.207">di sini</StemLink>, dengan kecepatan <StemValue name="v" />.
        </p>
      </div>
    </StemRoot>
  );
}
```

## Satu blok adalah satu dokumen JSON

Dokumen hanya berisi data dan rumus, tanpa kode program. Contoh berikut adalah satu blok yang utuh:

```json
{
  "stem": 1,
  "id": "pendulum",
  "title": "How a pendulum swings",
  "about": "A pendulum swings from a pin. The wider it swings, the longer one swing takes.",
  "params": {
    "L": { "value": 1, "min": 0.4, "max": 1.6, "label": "Length", "tex": "L", "unit": "m" },
    "a0": { "value": 40, "min": 5, "max": 150, "label": "Start angle", "unit": "deg" },
    "g": { "value": 9.81, "hidden": true, "unit": "m/s^2" }
  },
  "states": {
    "th": { "init": "a0*pi/180", "rate": "om", "label": "Angle", "tex": "\\theta", "unit": "rad" },
    "om": { "init": 0, "rate": "-g/L*sin(th)", "label": "Speed of turning", "tex": "\\omega", "unit": "rad/s" }
  },
  "vars": { "E": { "expr": "(L*om)^2/2 + g*L*(1 - cos(th))", "label": "Energy per mass", "unit": "J/kg" } },
  "time": { "duration": 8 },
  "nodes": {
    "arm": { "type": "group", "rot": [0, 0, "th"] },
    "rod": { "type": "cylinder", "in": "arm", "from": [0, 0, 0], "to": [0, "-L", 0], "r": 0.015, "material": "steel" },
    "bob": { "type": "sphere", "in": "arm", "at": [0, "-L", 0], "r": 0.1, "material": "copper", "about": "The bob." }
  },
  "plots": { "angle": { "y": ["th"] } },
  "checks": [{ "about": "Nothing takes energy away", "expr": "E", "constant": true }]
}
```

`checks` menyimpan hukum fisika yang harus selalu terpenuhi. Pemeriksa mengujinya pada berbagai pengaturan sehingga kesalahan tanda pada persamaan tidak sampai ke siswa.

## Bersama agen AI

### Menulis blok dari terminal

Agen coding dapat menulis blok dan memeriksa tampilannya tanpa browser. [Panduan skill](skills/stemblocks/SKILL.md) mengajarkan caranya.

```sh
pnpm stem format                                    # format dokumen, bagian demi bagian
pnpm stem check my-block.json                       # nama, satuan, fisika, tata letak
pnpm stem prove my-block.json                       # rumus yang belum dijaga pemeriksaan
pnpm stem render my-block.json --beats -o out.png   # gambar untuk setiap langkah cerita
pnpm stem compute my-block.json "m*v^2/2" --t 1.2   # menghitung nilai dari model
pnpm stem patch my-block.json edit.json --write     # menyunting dokumen bila hasilnya lolos
pnpm stem data "g, R, k_B"                          # konstanta, sifat material, satuan
```

Di proyekmu sendiri yang memasang `@sulur/stemblocks`, ganti `pnpm stem` dengan `npx stemblocks`. [Panduan data](apps/site/content/id/docs/guides/data.mdx) menjelaskan sumber konstanta dan sifat material tersebut.

### Plugin untuk Claude Code dan Codex

Satu plugin memuat skill, alat, dan semua blok langsung dari GitHub. Kamu hanya butuh Node 22.18 atau lebih baru, tanpa perlu mengklon repositori atau memakai npm. Jalankan dua perintah untuk asistenmu di terminal:

```sh
# Claude Code
claude plugin marketplace add sulurdotdev/stemblocks
claude plugin install stemblocks@stemblocks

# Codex
codex plugin marketplace add sulurdotdev/stemblocks
codex plugin add stemblocks@stemblocks
```

Setelah itu, buka Claude Code atau Codex di folder tempat blokmu akan disimpan, lalu minta dibuatkan blok.

### Server MCP

`@sulur/stemblocks-mcp` memberi kemampuan yang sama kepada asisten mana pun yang mendukung [Model Context Protocol](https://modelcontextprotocol.io). Paket ini masih baru, masih berkembang, dan belum ada di npm. Jalankan dari repositori ini setelah `pnpm install`. Sebagian besar asisten memakai konfigurasi seperti berikut:

```json
{
  "mcpServers": {
    "stemblocks": {
      "command": "node",
      "args": ["/path/to/stemblocks/packages/mcp/src/cli.ts", "--root", "/path/to/your/blocks"]
    }
  }
}
```

Server ini membaca dokumen di dalam `--root`. Server hanya mengubah berkas jika kamu menambahkan `--write`.

### Di samping blok pada halaman web

```ts
import { stemTools } from "@sulur/stemblocks/agent";

const tools = stemTools(); // masing-masing memiliki name, description, inputSchema, dan execute
```

| Alat | Kegunaan |
| --- | --- |
| `stem_read` | Menjelaskan apa yang sedang dilihat siswa, ringkasan seluruh model, atau isi dokumennya |
| `stem_compute` | Menghitung rumus model untuk pengaturan apa pun tanpa mengubah gambar di layar |
| `stem_control` | Menggeser parameter, berpindah ke momen tertentu, memutar, mengubah tampilan, atau membongkar model |
| `stem_patch` | Menyunting dokumen. Adegan langsung berubah, atau tetap sama disertai pesan kesalahannya |

Alat-alat ini berjalan di browser. `registerStemTools()` menyediakannya untuk browser yang mendukung WebMCP. Dalam jawabannya, asisten dapat menautkan momen, pengaturan, atau bagian tertentu, seperti `[dua detik kemudian](stem:coupled-carts?t=2.24)`. Tampilkan tautan seperti itu dengan `StemLink`.

Properti `onAsk` pada `StemBlock` menambahkan tombol untuk bertanya tentang momen yang sedang tampil, lengkap dengan uraian kata dan angkanya.

## Daftar blok

Setiap blok mengajarkan satu bab pelajaran sekolah atau mata kuliah. Untuk blok buatanmu sendiri, formatnya menyediakan bagian siap pakai untuk struktur, rangkaian listrik, elektronika dan logika, instalasi pembangkit, unit proses, alat laboratorium, graf, antrean, sel hidup, tubuh dan reaktor, bumi dan laut, molekul, optika, statistika, serta peta medan.

Lihat [katalog lengkap di stemblocks.org](https://stemblocks.org/id/blocks) untuk mencoba setiap blok secara interaktif dalam bahasa Indonesia, atau lihat [daftar lengkap berkas blok di README.md](README.md#the-blocks).

Ada topik yang belum tersedia? [Usulkan blok baru](https://github.com/sulurdotdev/stemblocks/issues/new?template=3-block.yml). Kamu tidak perlu menulisnya sendiri.

## Dokumentasi

| | |
| --- | --- |
| [Berkontribusi (Bahasa Indonesia)](CONTRIBUTING.id.md) | Empat jalur kontribusi, daftar periksa tinjauan, persiapan lokal, dan alur PR |
| [Contributing (English)](CONTRIBUTING.md) | Panduan kontribusi versi bahasa Inggris |
| [Menulis blok](skills/stemblocks/SKILL.md) | Model, adegan, cerita, dan cara memeriksanya |
| [Jenjang sekolah](docs/LEVELS.md) | Satu blok untuk beberapa jenjang usia (SD hingga S2) |
| [Menerjemahkan](docs/TRANSLATING.md) | Cara menerjemahkan blok dan situs ke bahasa Indonesia |
| [Desain](DESIGN.md) | Aturan tampilan dan penulisan teks pada blok |
| [Peta jalan](ROADMAP.md) | Apa yang sudah ada dan apa yang direncanakan berikutnya |
| [Catatan perubahan](CHANGELOG.md) | Daftar perubahan yang dapat dirasakan pengguna |
| [Keamanan](SECURITY.md) | Jaminan keamanan saat membuka dokumen dari orang lain |
| [Bantuan](SUPPORT.md) | Tempat bertanya dan melapor |

## Struktur proyek

- `packages/core`: bahasa rumus, satuan, penyelesai numerik, adegan, perender, pemeriksa, alat agen, dan antarmuka baris perintah. Paket ini hanya memiliki satu dependensi kecil untuk memotong kontur menjadi segitiga.
- `packages/react`: komponen React.
- `packages/mcp`: server MCP. `plugins/stemblocks` adalah plugin yang dihasilkan dari paket ini lewat `pnpm build:plugin`.
- `packages/studio` (`@sulur/stemblocks-studio`): Studio, editor dan tampilan kelas yang dipakai situs dan aplikasi desktop. Paket ini tidak diterbitkan ke npm.
- `packages/data`: konstanta, satuan, dan sifat material beserta sumbernya.
- `blocks`: dokumen blok, lengkap dengan jenjang sekolah dan terjemahan bahasa Indonesianya.
- `apps/site`: situs web dalam bahasa Inggris dan bahasa Indonesia.
- `apps/desktop`, `apps/mobile`: Studio sebagai aplikasi desktop, dan aplikasi Android untuk memainkan blok. Keduanya tersedia dalam versi beta di [halaman unduhan](https://stemblocks.org/download/).

Setiap bidang ilmu disimpan dalam satu berkas di `packages/core` di balik [satu antarmuka](AGENTS.md#how-to-add-a-vocabulary).

Perendernya ditulis khusus untuk pustaka ini dengan WebGL2. Rumus dikompilasi menjadi closure atas typed array. Adegan yang tidak bergerak tidak digambar ulang, dan blok yang berada di luar layar tidak dijalankan.

## Berkontribusi

Kami menyambut issue, diskusi, dan pull request dalam **bahasa Indonesia** maupun bahasa Inggris. Kamu tidak harus bisa memprogram: meninjau fisika dan pedagogi, menyusun adaptasi jenjang SD/SMP/SMA, memperbaiki terjemahan bahasa Indonesia, atau mengusulkan blok baru sama berharganya dengan menulis kode.

Mulai dari [CONTRIBUTING.id.md](CONTRIBUTING.id.md) (atau [CONTRIBUTING.md](CONTRIBUTING.md) dalam bahasa Inggris). Jika kamu menemukan fisika yang keliru di sebuah blok, beri tahu kami lewat [formulir kesalahan fisika](https://github.com/sulurdotdev/stemblocks/issues/new?template=2-physics.yml) atau kirim tinjauan lewat [formulir tinjau blok](https://github.com/sulurdotdev/stemblocks/issues/new?template=6-review.yml).

## Sponsor

StemBlocks gratis dan dikerjakan oleh satu orang. Jika alat ini membantu kamu atau siswamu, kamu bisa [mendukung pengembangannya](https://github.com/sponsors/soezyxstt).

## Lisensi

[MIT](LICENSE). Garis luar huruf pada baris perintah berasal dari dua fon, dan sebagian data berasal dari OpenStax, CoolProp, serta Modelica Buildings Library. Masing-masing memiliki [lisensi tersendiri](packages/core/THIRD-PARTY.md).
