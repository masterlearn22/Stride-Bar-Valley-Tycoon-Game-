---
name: git-commit-per-change
description: >-
  Use this skill when the user asks to commit changes, update commit details/messages,
  and push to GitHub with granular, atomic commits (one commit per logical change
  rather than bundling everything into a single commit).
---

# Git Commit Per Change & Push

Skill ini memandu agent untuk melakukan commit secara **terpisah per perubahan (atomic commits)**, menuliskan deskripsi yang jelas tentang apa yang dilakukan pada setiap commit, lalu melakukan push ke repository GitHub.

## Aturan Utama

1. **Dilarang menggabungkan semua perubahan menjadi satu commit.** Jangan menjalankan `git add .` atau `git add -A` lalu satu `git commit` jika ada lebih dari satu perubahan yang berbeda.
2. **Satu commit = satu perubahan logis.** Kelompokkan file (atau hunk) berdasarkan fitur, perbaikan bug, refactor, dokumentasi, atau konfigurasi yang berdiri sendiri.
3. **Pesan commit harus menjelaskan apa yang dilakukan.** Gunakan format yang jelas (disarankan Conventional Commits) agar riwayat Git mudah dibaca.
4. **Lindungi file sensitif.** Jangan pernah meng-commit file rahasia seperti `.env`, credential, token, API key, atau file sementara yang tidak seharusnya masuk repo.

---

## Langkah Kerja

### 1. Periksa Semua Perubahan
Jalankan perintah untuk melihat daftar file yang berubah dan isi perubahannya:
```bash
git status -sb
git diff
```
Jika ada file baru (untracked), periksa juga isinya sebelum memutuskan apakah harus di-commit atau diabaikan.

### 2. Rencanakan Pemecahan Commit
Kelompokkan perubahan ke dalam daftar commit yang terpisah, misalnya:
- Perubahan 1: perbaikan bug pada modul A (`fileA.py`)
- Perubahan 2: penambahan endpoint baru (`fileB.py`, `test_fileB.py`)
- Perubahan 3: pembaruan dokumentasi (`README.md`, `CHANGELOG.md`)

Jika satu file memiliki beberapa perubahan yang tidak berkaitan, pisahkan staging per bagian menggunakan `git add -p <file>` atau jelaskan pemisahannya jika tidak memungkinkan secara interaktif.

### 3. Stage & Commit Satu per Satu
Ulangi proses berikut untuk **setiap** perubahan dalam rencana:

1. Stage hanya file yang termasuk dalam perubahan tersebut:
   ```bash
   git add <file-yang-relevan>
   ```
2. Pastikan yang masuk staging hanya perubahan yang dimaksud:
   ```bash
   git diff --cached --stat
   ```
3. Buat commit dengan judul dan detail perubahan yang jelas:
   ```bash
   git commit -m "<type>: <ringkasan singkat apa yang diubah>" -m "- <detail perubahan 1>" -m "- <detail perubahan 2>"
   ```
   Tipe commit yang umum digunakan:
   - `feat`: penambahan fitur baru
   - `fix`: perbaikan bug
   - `refactor`: perbaikan struktur kode tanpa mengubah perilaku
   - `docs`: pembaruan dokumentasi / catatan
   - `style`: formatting, whitespace, linting
   - `chore`: konfigurasi, build, dependency, atau maintenance

### 4. Verifikasi Daftar Commit
Setelah semua perubahan di-commit, cek hasil commit untuk memastikan semuanya terpisah dengan rapi:
```bash
git log -n 10 --oneline --stat
```

### 5. Push ke Repository GitHub
1. Cek branch aktif dan remote:
   ```bash
   git branch --show-current
   git remote -v
   ```
2. Push ke remote GitHub:
   ```bash
   git push origin <nama-branch>
   ```
   Jika branch baru belum memiliki upstream, gunakan:
   ```bash
   git push -u origin <nama-branch>
   ```
   > **Catatan:** Jangan gunakan `--force` kecuali diminta secara eksplisit oleh pengguna.

### 6. Laporkan Hasil ke Pengguna
Sampaikan ringkasan kepada pengguna berisi:
- Daftar commit yang dibuat (hash singkat, pesan commit, dan file yang masuk di dalamnya).
- Status push ke branch dan remote GitHub.
- File apa saja (jika ada) yang sengaja dilewati/tidak di-commit.
