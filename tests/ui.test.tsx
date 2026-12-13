import React from 'react';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import App from '../src/App';
import { KepalaTpqWorkspace } from '../src/components/KepalaTpqWorkspace';
import { PimpinanWorkspace } from '../src/components/PimpinanWorkspace';
import { VerifikasiPage } from '../src/components/VerifikasiPage';
import {
  saveAuthSession,
  saveMudirData,
  saveProfilLembaga,
  saveSantriList,
  saveSuratList,
  saveTpqBinaanList,
  saveUstadzList,
} from '../src/lib/storage';
import type { SuratPengajuan } from '../src/types';

describe('Alur UI & Aksesibilitas', () => {
  it('tombol menu seluler memiliki aria-label dan memperbarui aria-expanded saat diklik', async () => {
    const user = userEvent.setup();
    render(<App initialRoute="home" />);

    const menuButton = screen.getByRole('button', { name: /buka menu navigasi/i });
    expect(menuButton).toHaveAttribute('aria-expanded', 'false');

    await user.click(menuButton);

    const closeMenuButton = screen.getByRole('button', { name: /tutup menu navigasi/i });
    expect(closeMenuButton).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('navigation', { name: /navigasi peran seluler/i })).toBeInTheDocument();
  });

  it('alur masuk Kepala TPQ dengan PIN menyimpan token ke sessionStorage dan membuka antrean persetujuan surat', async () => {
    const user = userEvent.setup();
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(
        JSON.stringify({
          ok: true,
          token: 'kepala-tpq-token.sig',
          role: 'kepala_tpq',
          expiresAt: Date.now() + 3600_000,
        }),
        { status: 200 }
      )
    );

    const suratList: SuratPengajuan[] = [
      {
        localId: 'SRT-1',
        ustadzId: 'UST-1',
        ustadzNama: 'Ustadz Hasan',
        ustadzNik: '3327090101800001',
        lembagaNama: 'TPQ Nurul Huda',
        alamatLembaga: 'Petarukan',
        jenisSurat: 'Surat Tugas Mengajar',
        nomorSurat: '01/LPQ/2026',
        keperluan: 'Tugas mengajar',
        tahunAjaran: '2026/2027',
        status: 'Pending',
        tanggalAjukan: '11 Desember 2026',
      },
    ];

    render(<KepalaTpqWorkspace suratList={suratList} onApproveSurat={vi.fn()} />);

    const pinInput = screen.getByLabelText(/masukkan pin kepala tpq/i);
    await user.type(pinInput, '778899');
    await user.click(screen.getByRole('button', { name: /masuk/i }));

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /persetujuan surat menyurat kepala tpq/i })).toBeInTheDocument();
    });

    expect(sessionStorage.getItem('badko_auth_token_kepala_tpq')).toContain('kepala-tpq-token.sig');
    expect(screen.getByText('Ustadz Hasan')).toBeInTheDocument();
  });

  it('penerbitan dokumen oleh Kepala TPQ menjaga status Pending bila server gagal, lalu menjadi Disetujui bila berhasil', async () => {
    const user = userEvent.setup();

    saveAuthSession({
      role: 'kepala_tpq',
      token: 'valid-kepala-tpq-token',
      expiresAt: Date.now() + 3600_000,
    });

    const initialSurat: SuratPengajuan[] = [
      {
        localId: 'SRT-99',
        ustadzId: 'UST-99',
        ustadzNama: 'Ustadzah Aminah',
        ustadzNik: '3327094101850002',
        lembagaNama: 'TPQ Al-Ikhlas',
        alamatLembaga: 'Klareyan',
        jenisSurat: 'Surat Keterangan Aktif',
        nomorSurat: '09/LPQ/2026',
        keperluan: 'Keterangan aktif',
        tahunAjaran: '2026/2027',
        status: 'Pending',
        tanggalAjukan: '11 Desember 2026',
      },
    ];
    saveSuratList(initialSurat);

    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ ok: false, error: 'Google Sheets tidak merespons (502).' }),
          { status: 502 }
        )
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            ok: true,
            document: {
              id: 'DOC-LPQ-23456789AB',
              nama: 'Ustadzah Aminah',
              jenisSurat: 'Surat Keterangan Aktif',
              lembaga: 'TPQ Al-Ikhlas',
              tanggalTerbit: '11 Desember 2026',
              status: 'Disetujui',
            },
          }),
          { status: 201 }
        )
      );

    render(<App initialRoute="kepala_tpq" />);

    const issueBtn = screen.getByRole('button', { name: /terbitkan qr/i });
    await user.click(issueBtn);

    // Gagal pertama: status harus tetap Pending dan muncul pesan galat
    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(/502/i);
    });
    expect(screen.getByText('Pending')).toBeInTheDocument();

    // Coba lagi -> berhasil
    await user.click(screen.getByRole('button', { name: /terbitkan qr/i }));

    await waitFor(() => {
      expect(screen.getByText(/status surat kini disetujui/i)).toBeInTheDocument();
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(screen.getByRole('heading', { name: /dokumen disetujui \(1\)/i })).toBeInTheDocument();
  });

  it('ketua BADKO dapat mendaftarkan unit TPQ binaan dan menerbitkan edaran koordinasi yang tampil di operator', async () => {
    const user = userEvent.setup();

    saveAuthSession({
      role: 'pimpinan',
      token: 'valid-badko-token',
      username: 'Ketua123',
      expiresAt: Date.now() + 3600_000,
    });

    const { unmount } = render(<App initialRoute="pimpinan" />);
    expect(screen.getByRole('heading', { name: /pusat koordinasi seluruh tpq/i })).toBeInTheDocument();

    // Daftarkan unit TPQ binaan
    await user.click(screen.getByRole('button', { name: /daftarkan unit tpq/i }));
    await user.type(screen.getByLabelText(/nama tpq \/ lpq/i), 'TPQ Baitul Muttaqin');
    await user.type(screen.getByLabelText(/desa \/ kelurahan/i), 'Kendalsari');
    await user.click(screen.getByRole('button', { name: /simpan unit tpq/i }));

    await waitFor(() => {
      expect(screen.getByText('TPQ Baitul Muttaqin')).toBeInTheDocument();
    });

    // Terbitkan edaran koordinasi
    await user.type(screen.getByLabelText(/judul edaran \/ agenda/i), 'Rapat Koordinasi Kecamatan');
    await user.type(
      screen.getByLabelText(/isi instruksi koordinasi/i),
      'Mohon seluruh operator melengkapi data santri minggu ini.'
    );
    await user.click(screen.getByRole('button', { name: /terbitkan edaran koordinasi/i }));
    expect(screen.getByText('Rapat Koordinasi Kecamatan')).toBeInTheDocument();
    unmount();

    // Cek edaran tampil di Dashboard Operator
    saveAuthSession({
      role: 'operator',
      token: 'valid-op-token',
      username: 'Op1234',
      expiresAt: Date.now() + 3600_000,
    });
    render(<App initialRoute="operator" />);
    expect(screen.getByText('Rapat Koordinasi Kecamatan')).toBeInTheDocument();
    expect(
      screen.getByText(/mohon seluruh operator melengkapi data santri minggu ini/i)
    ).toBeInTheDocument();
  });

  it('halaman verifikasi QR menampilkan status terdaftar, tidak terdaftar, server mati, dan format salah', async () => {
    const user = userEvent.setup();

    // 1. Terdaftar
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          ok: true,
          document: {
            id: 'DOC-LPQ-23456789AB',
            nama: 'Ustadz Ridwan',
            jenisSurat: 'Surat Rekomendasi',
            lembaga: 'TPQ Darussalam',
            tanggalTerbit: '11 Desember 2026',
            status: 'Disetujui',
          },
        }),
        { status: 200 }
      )
    );

    const { rerender } = render(<VerifikasiPage initialId="DOC-LPQ-23456789AB" />);
    await waitFor(() => {
      expect(screen.getByText(/dokumen terdaftar & sah/i)).toBeInTheDocument();
    });
    expect(screen.getByText('Ustadz Ridwan')).toBeInTheDocument();
    expect(screen.getByText(/bukan tanda tangan digital tersertifikasi/i)).toBeInTheDocument();

    // 2. Format salah (tidak memanggil server)
    const input = screen.getByLabelText(/id dokumen/i);
    await user.clear(input);
    await user.type(input, 'DOC-SALAH-000');
    await user.click(screen.getByRole('button', { name: /periksa dokumen/i }));
    expect(screen.getByText(/format id salah/i)).toBeInTheDocument();

    // 3. Tidak terdaftar (404)
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({ ok: false, error: 'Dokumen tidak ditemukan.' }),
        { status: 404 }
      )
    );
    await user.clear(input);
    await user.type(input, 'DOC-LPQ-99999999ZZ');
    await user.click(screen.getByRole('button', { name: /periksa dokumen/i }));
    await waitFor(() => {
      expect(screen.getByText(/id tidak terdaftar/i)).toBeInTheDocument();
    });

    // 4. Server mati (network error)
    vi.spyOn(globalThis, 'fetch').mockRejectedValueOnce(new Error('Network error'));
    rerender(<VerifikasiPage initialId="DOC-LPQ-23456789CD" />);
    await waitFor(() => {
      expect(screen.getByText(/server tidak terjangkau/i)).toBeInTheDocument();
    });
  });

  it('form login username dan password memisahkan Operator, Kepala TPQ, Ketua BADKO, dan Admin serta tidak menampilkan stopwatch', async () => {
    const user = userEvent.setup();

    vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            ok: true,
            token: 'op-token.sig',
            role: 'operator',
            username: 'op_lpq',
            expiresAt: Date.now() + 3600_000,
          }),
          { status: 200 }
        )
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            ok: true,
            token: 'ktpq-token.sig',
            role: 'kepala_tpq',
            username: 'kepala_tpq',
            expiresAt: Date.now() + 3600_000,
          }),
          { status: 200 }
        )
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            ok: true,
            token: 'badko-token.sig',
            role: 'pimpinan',
            username: 'ketua_badko',
            expiresAt: Date.now() + 3600_000,
          }),
          { status: 200 }
        )
      );

    render(<App initialRoute="home" />);

    expect(screen.getByRole('heading', { name: /masuk sistem administrasi lpq/i })).toBeInTheDocument();
    const usernameInput = screen.getByLabelText(/^username$/i);
    const passwordInput = screen.getByLabelText(/^password$/i);

    // 1. Login sebagai Operator
    await user.type(usernameInput, 'op_lpq');
    await user.type(passwordInput, 'sandi-op');
    await user.click(screen.getByRole('button', { name: /^masuk$/i }));

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /ruang kerja operator lpq/i })).toBeInTheDocument();
    });
    expect(screen.queryByText(/pewaktu entri/i)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /mulai pewaktu/i })).not.toBeInTheDocument();

    // Uji tombol sembunyikan / tampilkan menu kiri
    const toggleSidebarBtn = screen.getByRole('button', { name: /sembunyikan menu kiri|tampilkan menu kiri/i });
    const initialExpanded = toggleSidebarBtn.getAttribute('aria-expanded') === 'true';
    await user.click(toggleSidebarBtn);
    expect(
      screen.getByRole('button', { name: /sembunyikan menu kiri|tampilkan menu kiri/i })
    ).toHaveAttribute('aria-expanded', String(!initialExpanded));

    // Keluar kembali ke halaman login
    await user.click(screen.getAllByRole('button', { name: /keluar/i })[0]);
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /masuk sistem administrasi lpq/i })).toBeInTheDocument();
    });

    // 2. Login sebagai Kepala TPQ
    await user.type(screen.getByLabelText(/^username$/i), 'kepala_tpq');
    await user.type(screen.getByLabelText(/^password$/i), 'sandi-ktpq');
    await user.click(screen.getByRole('button', { name: /^masuk$/i }));

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /persetujuan surat menyurat kepala tpq/i })).toBeInTheDocument();
    });

    await user.click(screen.getAllByRole('button', { name: /keluar/i })[0]);
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /masuk sistem administrasi lpq/i })).toBeInTheDocument();
    });

    // 3. Login sebagai Ketua BADKO
    await user.type(screen.getByLabelText(/^username$/i), 'ketua_badko');
    await user.type(screen.getByLabelText(/^password$/i), 'sandi-kepala');
    await user.click(screen.getByRole('button', { name: /^masuk$/i }));

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /pusat koordinasi seluruh tpq/i })).toBeInTheDocument();
    });
  });

  it('menampilkan menu Sarana Prasarana, Mudir/Pimpinan, Rombongan Belajar serta dropdown wilayah se-Indonesia', async () => {
    const user = userEvent.setup();

    saveAuthSession({
      role: 'operator',
      token: 'op-token.sig',
      username: 'op_lpq',
      expiresAt: Date.now() + 3600_000,
    });

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('provinces.json')) {
        return new Response(JSON.stringify([{ id: '33', name: 'JAWA TENGAH' }]), { status: 200 });
      }
      if (url.includes('regencies/33.json')) {
        return new Response(JSON.stringify([{ id: '3327', name: 'KABUPATEN PEMALANG' }]), { status: 200 });
      }
      if (url.includes('districts/3327.json')) {
        return new Response(JSON.stringify([{ id: '3327090', name: 'PETARUKAN' }]), { status: 200 });
      }
      if (url.includes('villages/3327090.json')) {
        return new Response(
          JSON.stringify([
            { id: '3327090001', name: 'KLAREYAN' },
            { id: '3327090002', name: 'PETARUKAN' },
          ]),
          { status: 200 }
        );
      }
      return new Response(JSON.stringify([]), { status: 200 });
    });

    render(<App initialRoute="operator" />);

    // Cek menu samping baru & pastikan tombol Unduh Excel di header atas sudah dihilangkan
    expect(screen.getByRole('button', { name: /mudir \/ pimpinan/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /data sarana prasarana/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /rombongan belajar/i })).toBeInTheDocument();
    const headerBanner = screen.getByRole('banner');
    expect(within(headerBanner).queryByRole('button', { name: /unduh excel/i })).not.toBeInTheDocument();

    // Cek tombol Unduh Excel berada di atas daftar pada tab dashboard Data Santri (atau Rombel/Ustadz)
    expect(screen.getByRole('button', { name: /unduh excel/i })).toBeInTheDocument();

    // Buka Profil Lembaga dan cek dropdown wilayah se-Indonesia & form unggah logo lembaga
    await user.click(screen.getByRole('button', { name: /profil lembaga/i }));
    await waitFor(() => {
      expect(screen.getByLabelText(/desa \/ kelurahan/i).tagName).toBe('SELECT');
    });
    await waitFor(() => {
      expect(screen.getByRole('option', { name: 'KLAREYAN' })).toBeInTheDocument();
    });
    expect(screen.getByLabelText(/logo lembaga/i)).toBeInTheDocument();

    // Buka menu Mudir / Pimpinan
    await user.click(screen.getByRole('button', { name: /mudir \/ pimpinan/i }));
    expect(screen.getByRole('heading', { name: /data mudir \/ pimpinan lembaga/i })).toBeInTheDocument();

    // Buka menu Sarana Prasarana
    await user.click(screen.getByRole('button', { name: /data sarana prasarana/i }));
    expect(screen.getByRole('heading', { name: /lahan, gedung & utilitas pendukung/i })).toBeInTheDocument();

    // Pastikan tidak ada tombol verifikasi / cek QR di dalam ruang kerja role
    expect(screen.queryByRole('button', { name: /verifikasi qr/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /verifikasi qr/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /cek surat/i })).not.toBeInTheDocument();

    // Buka menu Rombongan Belajar
    await user.click(screen.getByRole('button', { name: /rombongan belajar/i }));
    expect(screen.getByRole('heading', { name: /rombongan belajar \(rombel\)/i })).toBeInTheDocument();
  });

  it('tombol verifikasi QR hanya tersedia di halaman login dan tidak muncul di ruang kerja kepala tpq, ketua badko, maupun admin', async () => {
    const user = userEvent.setup();
    saveAuthSession({
      token: 'tok-ktpq',
      role: 'kepala_tpq',
      username: 'Kepala TPQ',
      expiresAt: Date.now() + 60_000,
    });
    const ktpqRender = render(<App initialRoute="kepala_tpq" />);
    expect(screen.queryByRole('button', { name: /verifikasi qr/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /verifikasi qr/i })).not.toBeInTheDocument();
    ktpqRender.unmount();

    saveAuthSession({
      token: 'tok-pimpinan',
      role: 'pimpinan',
      username: 'Ketua BADKO',
      expiresAt: Date.now() + 60_000,
    });

    const { unmount } = render(<App initialRoute="pimpinan" />);
    expect(screen.queryByRole('button', { name: /verifikasi qr/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /verifikasi qr/i })).not.toBeInTheDocument();
    unmount();

    saveAuthSession({
      token: 'tok-admin',
      role: 'admin',
      username: 'Admin',
      expiresAt: Date.now() + 60_000,
    });

    const adminRender = render(<App initialRoute="admin" />);
    expect(screen.queryByRole('button', { name: /verifikasi qr/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /verifikasi qr/i })).not.toBeInTheDocument();
    adminRender.unmount();

    window.sessionStorage.clear();
    render(<App initialRoute="home" />);
    const verifBtn = screen.getByRole('button', { name: /verifikasi keaslian surat/i });
    expect(verifBtn).toBeInTheDocument();
    await user.click(verifBtn);
    expect(
      screen.getByRole('heading', { name: /verifikasi keaslian dokumen lpq/i })
    ).toBeInTheDocument();
  });

  it('menampilkan kuesioner System Usability Scale (SUS) 10 pernyataan dan menghitung skor SUS otomatis', async () => {
    const user = userEvent.setup();
    saveAuthSession({
      token: 'tok-op-sus',
      role: 'operator',
      username: 'Operator LPQ',
      expiresAt: Date.now() + 60_000,
    });

    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ ok: true, skorSus: 82.5 }), { status: 200 })
    );

    render(<App initialRoute="operator" />);
    await user.click(screen.getByRole('button', { name: /kuesioner evaluasi/i }));
    expect(
      screen.getByRole('heading', { name: /kuesioner system usability scale \(sus\)/i })
    ).toBeInTheDocument();

    const groups = screen.getAllByRole('radiogroup');
    expect(groups).toHaveLength(10);

    const sampleScores = [5, 2, 4, 2, 5, 1, 4, 2, 4, 2];
    for (let i = 0; i < 10; i++) {
      const radios = within(groups[i]).getAllByRole('radio');
      await user.click(radios[sampleScores[i] - 1]);
    }

    expect(screen.getByText('82.5')).toBeInTheDocument();
    expect(screen.getByText(/acceptable · grade b/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /hitung & kirim kuesioner sus/i }));
    await waitFor(() => {
      expect(
        screen.getByRole('heading', { name: /hasil evaluasi system usability scale \(sus\)/i })
      ).toBeInTheDocument();
    });
  });

  it('menu santri dan ustadz menampilkan tombol input Manual & OCR serta daftar dengan Unduh Excel di atasnya, dan surat hanya PDF dengan kop lembaga', async () => {
    const user = userEvent.setup();
    saveAuthSession({
      token: 'tok-op-flow',
      role: 'operator',
      username: 'Operator LPQ',
      expiresAt: Date.now() + 60_000,
    });

    saveProfilLembaga({
      pengujiNama: 'Budi Santoso',
      jabatan: 'Operator LPQ',
      lembagaNama: 'TPQ Miftahul Huda',
      nspq: '411233270099',
      logoDataUrl: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
      alamatLembaga: 'Jl. Melati No. 10',
      desa: 'KLAREYAN',
      kecamatan: 'PETARUKAN',
      kabupaten: 'KABUPATEN PEMALANG',
      provinsi: 'JAWA TENGAH',
      rt: '01',
      rw: '02',
      kodePos: '52362',
      nomorHp: '081234567890',
    });

    saveSantriList([
      {
        id: 'SNT-101',
        nikAnak: '3327090101150001',
        noKk: '3327090101100001',
        nama: 'Ahmad Fauzan',
        tempatLahir: 'Pemalang',
        tglLahir: '01/01/2015',
        jenisKelamin: 'Laki-laki',
        agama: 'Islam',
        alamat: {
          provinsi: 'JAWA TENGAH',
          kabupaten: 'KABUPATEN PEMALANG',
          kecamatan: 'PETARUKAN',
          desa: 'KLAREYAN',
          jalan: 'Jl. Melati No. 10',
          rt: '01',
          rw: '02',
          kodePos: '52362',
        },
        ayah: { status: 'Hidup', nik: '', nama: 'Slamet', tempatLahir: '', tglLahir: '', pekerjaan: '' },
        ibu: { status: 'Hidup', nik: '', nama: 'Siti', tempatLahir: '', tglLahir: '', pekerjaan: '' },
        waliNama: '',
        waliHubungan: '',
        metode: 'manual',
        durasiDetik: 10,
        createdAt: new Date().toISOString(),
      },
    ]);

    saveUstadzList([
      {
        id: 'UST-101',
        nik: '3327090101850001',
        gelarDepan: 'Ust.',
        nama: 'Muhamad Ali',
        gelarBelakang: 'S.Pd.I',
        tempatLahir: 'Pemalang',
        tglLahir: '01/01/1985',
        jenisKelamin: 'Laki-laki',
        agama: 'Islam',
        golonganDarah: 'O',
        statusPerkawinan: 'Kawin',
        pekerjaan: 'Guru',
        alamat: {
          provinsi: 'JAWA TENGAH',
          kabupaten: 'KABUPATEN PEMALANG',
          kecamatan: 'PETARUKAN',
          desa: 'KLAREYAN',
          jalan: 'Jl. Melati No. 10',
          rt: '01',
          rw: '02',
          kodePos: '52362',
        },
        ibuNama: 'Aminah',
        noKk: '3327090101100002',
        namaPasangan: 'Fatimah',
        jumlahAnak: '2',
        metode: 'ekstraksi',
        durasiDetik: 12,
        createdAt: new Date().toISOString(),
      },
    ]);

    saveSuratList([
      {
        localId: 'SRT-201',
        ustadzId: 'UST-101',
        ustadzNama: 'Ust. Muhamad Ali S.Pd.I',
        ustadzNik: '3327090101850001',
        lembagaNama: 'TPQ Miftahul Huda',
        lembagaNspq: '411233270099',
        alamatLembaga: 'Jl. Melati No. 10, Desa KLAREYAN, Kec. PETARUKAN',
        jenisSurat: 'Surat Tugas Mengajar',
        nomorSurat: '01/LPQ/PTR/2026',
        keperluan: 'Mengajar TPQ',
        tahunAjaran: '2026/2027',
        status: 'Disetujui',
        docId: 'DOC-LPQ-23456789AB',
        tanggalAjukan: '12 Desember 2026',
        tanggalTerbit: '12 Desember 2026',
        pimpinanNama: 'Ketua BADKO',
      },
    ]);

    render(<App initialRoute="operator" />);

    // 1. Menu Santri: tombol Input Data Manual & Input Data OCR, form tersembunyi awal, daftar & tombol Excel tampil
    await user.click(screen.getByRole('button', { name: /daftar & entri santri/i }));
    expect(screen.getByRole('button', { name: /input data manual/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /input data ocr/i })).toBeInTheDocument();
    expect(screen.queryByLabelText(/nik anak \/ santri/i)).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /daftar santri terdaftar \(1\)/i })).toBeInTheDocument();
    expect(screen.getByText('Ahmad Fauzan')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /unduh excel \(\.xlsx\)/i })).toBeInTheDocument();

    // Klik Input Data OCR -> menampilkan langkah 1 (Input NIK Santri) -> lanjut Upload KK
    await user.click(screen.getByRole('button', { name: /input data ocr/i }));
    const nikOcrInput = screen.getByPlaceholderText(/16 digit nik santri/i);
    expect(nikOcrInput).toBeInTheDocument();
    await user.type(nikOcrInput, '3327090101150099');
    await user.click(screen.getByRole('button', { name: /lanjutkan ke upload kk/i }));
    expect(screen.getByText(/pilih berkas gambar kk/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /mulai pindai ai/i })).toBeInTheDocument();

    // 2. Menu Ustadz: tombol Input Data Manual & Input Data OCR + daftar + tombol Excel
    await user.click(screen.getByRole('button', { name: /daftar & entri ustadz/i }));
    expect(screen.getByRole('button', { name: /input data manual/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /input data ocr/i })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /daftar ustadz terdaftar \(1\)/i })).toBeInTheDocument();
    expect(screen.getByText(/ust\. muhamad ali s\.pd\.i/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /unduh excel \(\.xlsx\)/i })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /input data ocr/i }));
    expect(screen.getByText(/pilih berkas gambar ktp/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /pindai ktp dengan ai/i })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /input data manual/i }));
    expect(screen.getByRole('heading', { name: /formulir entri ustadz — mode input manual/i })).toBeInTheDocument();

    // 3. Menu Arsip & Unduh Surat (PDF): tidak ada tombol Unduh Excel, hanya PDF & Pratinjau
    await user.click(screen.getByRole('button', { name: /arsip & cetak a4/i }));
    expect(screen.queryByRole('button', { name: /unduh excel/i })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /unduh pdf/i })).toBeInTheDocument();

    // Buka Pratinjau A4 dan verifikasi kop surat menampilkan logo, nama, NSPQ, alamat lembaga, serta hanya tombol Unduh PDF
    await user.click(screen.getByRole('button', { name: /pratinjau a4/i }));
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByAltText(/logo tpq miftahul huda/i)).toBeInTheDocument();
    expect(within(dialog).getByText(/nspq: 411233270099/i)).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: /unduh pdf/i })).toBeInTheDocument();
    expect(within(dialog).queryByRole('button', { name: /unduh excel/i })).not.toBeInTheDocument();
  });

  it('memperbarui profil lembaga langsung memperbarui nama lembaga di header dan pengajuan surat Pending', async () => {
    const user = userEvent.setup();
    saveAuthSession({
      token: 'tok-op-profil',
      role: 'operator',
      username: 'Operator LPQ',
      expiresAt: Date.now() + 60_000,
    });

    saveProfilLembaga({
      pengujiNama: 'Budi Santoso',
      jabatan: 'Operator LPQ',
      lembagaNama: 'd',
      nspq: '',
      logoDataUrl: '',
      alamatLembaga: 'Jl. Melati No. 10',
      desa: 'KLAREYAN',
      kecamatan: 'PETARUKAN',
      kabupaten: 'KABUPATEN PEMALANG',
      provinsi: 'JAWA TENGAH',
      rt: '01',
      rw: '02',
      kodePos: '52362',
      nomorHp: '081234567890',
    });

    saveSuratList([
      {
        localId: 'SRT-OLD-1',
        ustadzId: 'UST-1',
        ustadzNama: 'Ustadz Ahmad',
        ustadzNik: '3327090101850001',
        lembagaNama: 'd',
        alamatLembaga: 'Jl. Melati No. 10',
        jenisSurat: 'Surat Tugas Mengajar',
        nomorSurat: '01/LPQ/2026',
        keperluan: 'Mengajar',
        tahunAjaran: '2026/2027',
        status: 'Pending',
        tanggalAjukan: '13 Desember 2026',
      },
    ]);

    render(<App initialRoute="operator" />);
    expect(screen.getByText('[LPQ] d')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /profil lembaga/i }));
    const lembagaInput = screen.getByLabelText(/nama lembaga \(lpq\/tpq\)/i);
    await user.clear(lembagaInput);
    await user.type(lembagaInput, 'TPQ Al-Hidayah Klareyan');
    await user.click(screen.getByRole('button', { name: /simpan profil & lanjutkan/i }));

    await waitFor(() => {
      expect(screen.getByText('[LPQ] TPQ Al-Hidayah Klareyan')).toBeInTheDocument();
    });

    const savedSurat = JSON.parse(localStorage.getItem('badko_surat_pengajuan_v1') || '[]');
    expect(savedSurat[0].lembagaNama).toBe('TPQ Al-Hidayah Klareyan');
  });

  it('tanda tangan surat tidak pernah menampilkan Ketua BADKO dan menyesuaikan nama Kepala TPQ dari input Operator', async () => {
    const user = userEvent.setup();
    saveAuthSession({
      token: 'tok-op-ttd',
      role: 'operator',
      username: 'Operator LPQ',
      expiresAt: Date.now() + 60_000,
    });

    saveProfilLembaga({
      pengujiNama: 'Budi Santoso',
      jabatan: 'Operator LPQ',
      lembagaNama: 'TPQ Darul Hikmah',
      nspq: '411233270123',
      logoDataUrl: '',
      alamatLembaga: 'Jl. Kartini No. 5',
      desa: 'KLAREYAN',
      kecamatan: 'PETARUKAN',
      kabupaten: 'KABUPATEN PEMALANG',
      provinsi: 'JAWA TENGAH',
      rt: '02',
      rw: '03',
      kodePos: '52362',
      nomorHp: '081234567890',
    });

    saveMudirData({
      nama: 'K.H. Ahmad Fauzi',
      nik: '3327090101700001',
      jabatan: 'Mudir / Kepala TPQ',
      noHp: '081234567899',
      pendidikanTerakhir: 'S1',
      noSkPengangkatan: '01/SK/2025',
      tanggalSk: '01/01/2025',
      alamat: 'Klareyan, Petarukan',
    });

    // Simulasi surat lama yang sebelumnya masih menyimpan pimpinanNama: 'Ketua BADKO'
    saveSuratList([
      {
        localId: 'SRT-LEGACY-1',
        ustadzId: 'UST-1',
        ustadzNama: 'Ustadzah Fatimah',
        ustadzNik: '3327094101880001',
        lembagaNama: 'TPQ Darul Hikmah',
        alamatLembaga: 'Jl. Kartini No. 5, Desa KLAREYAN',
        jenisSurat: 'Surat Tugas Mengajar',
        nomorSurat: '05/LPQ/2026',
        keperluan: 'Tugas mengajar',
        tahunAjaran: '2026/2027',
        status: 'Disetujui',
        docId: 'DOC-LPQ-LEGACY0001',
        tanggalAjukan: '12 Desember 2026',
        tanggalTerbit: '12 Desember 2026',
        pimpinanNama: 'Ketua BADKO LPQ Petarukan',
        pimpinanJabatan: 'Ketua BADKO LPQ Kecamatan Petarukan',
      },
    ]);

    render(<App initialRoute="operator" />);
    await user.click(screen.getByRole('button', { name: /arsip & cetak a4/i }));
    await user.click(screen.getByRole('button', { name: /pratinjau a4/i }));

    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByText('Kepala TPQ Darul Hikmah')).toBeInTheDocument();
    expect(within(dialog).getByText('K.H. Ahmad Fauzi')).toBeInTheDocument();
    expect(within(dialog).queryByText(/ketua badko lpq/i)).not.toBeInTheDocument();
  });

  it('kepala TPQ dapat memilih TPQ dari data yang diinputkan Ketua BADKO dan menerbitkan surat atas nama Kepala TPQ tersebut', async () => {
    const user = userEvent.setup();
    saveAuthSession({
      role: 'kepala_tpq',
      token: 'valid-kepala-tpq-token',
      username: 'Kepala TPQ',
      expiresAt: Date.now() + 3600_000,
    });

    saveTpqBinaanList([
      {
        id: 'TPQ-BADKO-1',
        namaTpq: 'TPQ Baitul Muttaqin',
        nspq: '411233270777',
        kepalaTpq: 'Ust. Zainal Abidin',
        desa: 'Kendalsari',
        kecamatan: 'PETARUKAN',
        nomorHp: '081234560000',
        jumlahSantri: 85,
        jumlahUstadz: 7,
        jumlahRombel: 4,
        statusKoordinasi: 'Aktif Terbina',
        terakhirDiperbarui: '13/12/2026',
      },
    ]);

    saveSuratList([
      {
        localId: 'SRT-KTPQ-1',
        ustadzId: 'UST-5',
        ustadzNama: 'Ustadz Sulaiman',
        ustadzNik: '3327090101820005',
        lembagaNama: 'TPQ Baitul Muttaqin',
        alamatLembaga: 'Desa Kendalsari, Kec. PETARUKAN',
        jenisSurat: 'Surat Keterangan Aktif',
        nomorSurat: '12/LPQ/2026',
        keperluan: 'Administrasi',
        tahunAjaran: '2026/2027',
        status: 'Pending',
        tanggalAjukan: '13 Desember 2026',
      },
    ]);

    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(
        JSON.stringify({
          ok: true,
          document: {
            id: 'DOC-LPQ-88889999AA',
            nama: 'Ustadz Sulaiman',
            jenisSurat: 'Surat Keterangan Aktif',
            lembaga: 'TPQ Baitul Muttaqin',
            tanggalTerbit: '13 Desember 2026',
            status: 'Disetujui',
          },
        }),
        { status: 201 }
      )
    );

    render(<App initialRoute="kepala_tpq" />);

    const selectTpq = screen.getByLabelText(/pilih unit tpq/i);
    await user.selectOptions(selectTpq, 'TPQ-BADKO-1');

    const inputNamaKepala = screen.getByLabelText(/nama kepala tpq/i) as HTMLInputElement;
    expect(inputNamaKepala.value).toBe('Ust. Zainal Abidin');

    await user.click(screen.getByRole('button', { name: /terbitkan qr/i }));

    await waitFor(() => {
      expect(screen.getByText(/status surat kini disetujui/i)).toBeInTheDocument();
    });

    const savedSurat = JSON.parse(localStorage.getItem('badko_surat_pengajuan_v1') || '[]');
    expect(savedSurat[0].pimpinanNama).toBe('Ust. Zainal Abidin');
    expect(savedSurat[0].pimpinanJabatan).toBe('Kepala TPQ Baitul Muttaqin');
    expect(savedSurat[0].lembagaNspq).toBe('411233270777');
  });

  it('kepala TPQ dapat menambahkan tanda tangan digital dan tampil pada kolom TTD surat serta tersimpan saat disetujui', async () => {
    const user = userEvent.setup();
    saveAuthSession({
      role: 'kepala_tpq',
      token: 'valid-kepala-tpq-token',
      username: 'Kepala TPQ',
      expiresAt: Date.now() + 3600_000,
    });

    saveProfilLembaga({
      pengujiNama: 'Budi',
      jabatan: 'Operator LPQ',
      lembagaNama: 'TPQ Nurul Iman',
      nspq: '411233270555',
      logoDataUrl: '',
      alamatLembaga: 'Jl. Diponegoro No. 8',
      desa: 'PETARUKAN',
      kecamatan: 'PETARUKAN',
      kabupaten: 'KABUPATEN PEMALANG',
      provinsi: 'JAWA TENGAH',
      rt: '01',
      rw: '01',
      kodePos: '52362',
      nomorHp: '081234567890',
    });

    saveMudirData({
      nama: 'Ust. Mansyur',
      nik: '3327090101750003',
      jabatan: 'Mudir / Kepala TPQ',
      noHp: '081234567891',
      pendidikanTerakhir: 'S1',
      noSkPengangkatan: '02/SK/2025',
      tanggalSk: '02/01/2025',
      alamat: 'Petarukan',
      ttdDataUrl: '',
    });

    saveSuratList([
      {
        localId: 'SRT-TTD-1',
        ustadzId: 'UST-7',
        ustadzNama: 'Ustadz Anwar',
        ustadzNik: '3327090101860007',
        lembagaNama: 'TPQ Nurul Iman',
        alamatLembaga: 'Jl. Diponegoro No. 8, Petarukan',
        jenisSurat: 'Surat Rekomendasi',
        nomorSurat: '15/LPQ/2026',
        keperluan: 'Rekomendasi mengajar',
        tahunAjaran: '2026/2027',
        status: 'Pending',
        tanggalAjukan: '13 Desember 2026',
      },
    ]);

    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(
        JSON.stringify({
          ok: true,
          document: {
            id: 'DOC-LPQ-55556666BB',
            nama: 'Ustadz Anwar',
            jenisSurat: 'Surat Rekomendasi',
            lembaga: 'TPQ Nurul Iman',
            tanggalTerbit: '13 Desember 2026',
            status: 'Disetujui',
          },
        }),
        { status: 201 }
      )
    );

    render(<App initialRoute="kepala_tpq" />);

    const fileInput = screen.getByLabelText(/tanda tangan digital kepala tpq.*unggah file gambar/i);
    const pngBytes = Uint8Array.from([137, 80, 78, 71, 13, 10, 26, 10]);
    const file = new File([pngBytes], 'ttd-kepala.png', { type: 'image/png' });
    await user.upload(fileInput, file);

    await waitFor(() => {
      expect(screen.getByAltText(/pratinjau tanda tangan digital/i)).toBeInTheDocument();
    });

    // Cek pratinjau surat menampilkan tanda tangan digital di kolom TTD
    await user.click(screen.getByRole('button', { name: /pratinjau/i }));
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByAltText(/tanda tangan ust\. mansyur/i)).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: /tutup pratinjau surat/i }));

    // Setujui surat -> TTD digital tersimpan ke surat yang disetujui
    await user.click(screen.getByRole('button', { name: /terbitkan qr/i }));
    await waitFor(() => {
      expect(screen.getByText(/status surat kini disetujui/i)).toBeInTheDocument();
    });

    const savedSurat = JSON.parse(localStorage.getItem('badko_surat_pengajuan_v1') || '[]');
    expect(savedSurat[0].ttdDataUrl).toMatch(/^data:image\/png;base64,/);
  });
});


