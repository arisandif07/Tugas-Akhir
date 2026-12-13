/**
 * Google Apps Script — Sistem Administrasi Digital LPQ (BADKO LPQ Kecamatan Petarukan)
 * Sheet yang dikelola:
 * 1. Log_Eksperimen
 * 2. Kuisioner
 * 3. Dokumen
 *
 * Cara deploy:
 * 1. Buka Google Sheets baru -> Ekstensi -> Apps Script.
 * 2. Tempel seluruh kode ini ke Code.gs.
 * 3. (Opsional) Di Project Settings -> Script Properties, tambahkan GAS_API_TOKEN.
 * 4. Klik Deploy -> New deployment -> Type: Web app -> Execute as: Me -> Who has access: Anyone.
 * 5. Salin Web App URL ke environment variable GAS_WEBAPP_URL di Vercel.
 */

var SHEET_LOG = 'Log_Eksperimen';
var SHEET_KUISIONER = 'Kuisioner';
var SHEET_DOKUMEN = 'Dokumen';

function jsonResponse(payload) {
  return ContentService.createTextOutput(JSON.stringify(payload)).setMimeType(
    ContentService.MimeType.JSON
  );
}

function verifyOptionalApiToken(providedToken) {
  var expected = PropertiesService.getScriptProperties().getProperty('GAS_API_TOKEN');
  if (!expected) return true;
  return String(providedToken || '') === String(expected);
}

function getOrCreateSheet(name, headers) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(name);
  if (!sheet) {
    sheet = ss.insertSheet(name);
  }
  if (sheet.getLastRow() === 0 && headers && headers.length > 0) {
    sheet.appendRow(headers);
    sheet.getRange(1, 1, 1, headers.length).setFontWeight('bold');
  }
  return sheet;
}

function doGet(e) {
  try {
    var params = (e && e.parameter) || {};
    if (!verifyOptionalApiToken(params.apiToken)) {
      return jsonResponse({ ok: false, status: 401, error: 'Token API GAS tidak valid.' });
    }

    var action = params.action || '';
    if (action === 'verify_doc') {
      var id = String(params.id || '').trim();
      if (!/^DOC-LPQ-[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{10}$/.test(id)) {
        return jsonResponse({
          ok: false,
          status: 400,
          error: 'Format ID dokumen tidak valid.',
        });
      }

      var sheet = getOrCreateSheet(SHEET_DOKUMEN, [
        'ID_Dokumen',
        'Nama_Ustadz',
        'Jenis_Surat',
        'Lembaga',
        'Tanggal_Terbit',
        'Nomor_Surat',
        'Pimpinan',
        'Status',
        'Created_At',
      ]);

      var rows = sheet.getDataRange().getValues();
      for (var i = 1; i < rows.length; i++) {
        if (String(rows[i][0]).trim() === id) {
          return jsonResponse({
            ok: true,
            status: 200,
            document: {
              id: String(rows[i][0]),
              nama: String(rows[i][1]),
              jenisSurat: String(rows[i][2]),
              lembaga: String(rows[i][3]),
              tanggalTerbit: String(rows[i][4]),
              status: String(rows[i][7] || 'Disetujui'),
            },
          });
        }
      }

      return jsonResponse({
        ok: false,
        status: 404,
        error: 'Dokumen dengan ID tersebut tidak terdaftar.',
      });
    }

    return jsonResponse({
      ok: false,
      status: 400,
      error: 'Aksi tidak dikenal.',
    });
  } catch (err) {
    return jsonResponse({
      ok: false,
      status: 500,
      error: 'Kesalahan internal Google Apps Script: ' + err.message,
    });
  }
}

function doPost(e) {
  try {
    var raw = (e && e.postData && e.postData.contents) || '{}';
    var data = JSON.parse(raw);

    if (!verifyOptionalApiToken(data.apiToken)) {
      return jsonResponse({ ok: false, status: 401, error: 'Token API GAS tidak valid.' });
    }

    var action = data.action || '';

    if (action === 'log_eksperimen') {
      var logSheet = getOrCreateSheet(SHEET_LOG, [
        'Timestamp',
        'Penguji',
        'Lembaga',
        'Jenis_Entri',
        'Metode',
        'Durasi_Detik',
        'Jumlah_Field',
      ]);

      var durasi = Number(data.durasiDetik);
      if (!data.pengujiNama || !data.lembagaNama || isNaN(durasi) || durasi < 0) {
        return jsonResponse({
          ok: false,
          status: 400,
          error: 'Data log eksperimen tidak valid.',
        });
      }

      logSheet.appendRow([
        data.timestamp || new Date().toISOString(),
        String(data.pengujiNama),
        String(data.lembagaNama),
        String(data.jenisEntri || 'santri'),
        String(data.metode || 'manual'),
        durasi,
        Number(data.jumlahField || 0),
      ]);

      return jsonResponse({
        ok: true,
        status: 200,
        message: 'Log eksperimen berhasil disimpan ke Google Sheets.',
      });
    }

    if (action === 'submit_kuisioner') {
      var headers = ['Timestamp', 'Responden', 'Lembaga', 'Peran'];
      for (var q = 1; q <= 10; q++) {
        headers.push('Q' + q);
      }
      headers.push('Skor_SUS', 'Kategori_SUS', 'Saran');

      var kSheet = getOrCreateSheet(SHEET_KUISIONER, headers);
      var skor = data.skor;
      if (!Array.isArray(skor) || skor.length !== 10) {
        return jsonResponse({
          ok: false,
          status: 400,
          error: 'Kuesioner SUS harus berisi 10 skor Likert.',
        });
      }

      var susTotal = 0;
      for (var idx = 0; idx < 10; idx++) {
        var sVal = Number(skor[idx]);
        susTotal += idx % 2 === 0 ? sVal - 1 : 5 - sVal;
      }
      var skorSus = Math.round(susTotal * 2.5 * 100) / 100;
      var kategoriSus =
        skorSus >= 70 ? 'Acceptable' : skorSus >= 50 ? 'Marginal' : 'Not Acceptable';

      var row = [
        data.timestamp || new Date().toISOString(),
        String(data.respondenNama || ''),
        String(data.lembagaNama || ''),
        String(data.peran || 'Operator LPQ'),
      ]
        .concat(skor)
        .concat([skorSus, kategoriSus, String(data.saran || '')]);

      kSheet.appendRow(row);

      return jsonResponse({
        ok: true,
        status: 200,
        skorSus: skorSus,
        kategoriSus: kategoriSus,
        message: 'Jawaban kuesioner SUS berhasil disimpan.',
      });
    }

    if (action === 'register_doc') {
      var docId = String(data.id || '').trim();
      if (!/^DOC-LPQ-[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{10}$/.test(docId)) {
        return jsonResponse({
          ok: false,
          status: 400,
          error: 'Format ID dokumen tidak valid.',
        });
      }

      var dSheet = getOrCreateSheet(SHEET_DOKUMEN, [
        'ID_Dokumen',
        'Nama_Ustadz',
        'Jenis_Surat',
        'Lembaga',
        'Tanggal_Terbit',
        'Nomor_Surat',
        'Pimpinan',
        'Status',
        'Created_At',
      ]);

      var existing = dSheet.getDataRange().getValues();
      for (var r = 1; r < existing.length; r++) {
        if (String(existing[r][0]).trim() === docId) {
          return jsonResponse({
            ok: false,
            status: 409,
            error: 'ID dokumen sudah terdaftar.',
          });
        }
      }

      dSheet.appendRow([
        docId,
        String(data.nama || ''),
        String(data.jenisSurat || ''),
        String(data.lembaga || ''),
        String(data.tanggalTerbit || ''),
        String(data.nomorSurat || ''),
        String(data.pimpinanNama || 'Ketua BADKO LPQ Petarukan'),
        String(data.status || 'Disetujui'),
        new Date().toISOString(),
      ]);

      return jsonResponse({
        ok: true,
        status: 201,
        document: {
          id: docId,
          nama: String(data.nama || ''),
          jenisSurat: String(data.jenisSurat || ''),
          lembaga: String(data.lembaga || ''),
          tanggalTerbit: String(data.tanggalTerbit || ''),
          status: String(data.status || 'Disetujui'),
        },
      });
    }

    if (action === 'get_stats') {
      var sLog = getOrCreateSheet(SHEET_LOG, [
        'Timestamp',
        'Penguji',
        'Lembaga',
        'Jenis_Entri',
        'Metode',
        'Durasi_Detik',
        'Jumlah_Field',
      ]);
      var sKui = getOrCreateSheet(SHEET_KUISIONER, ['Timestamp', 'Responden', 'Lembaga', 'Peran']);

      var logRows = sLog.getDataRange().getValues();
      var manualDurations = [];
      var aiDurations = [];
      var breakdown = {
        santriManual: [],
        santriAi: [],
        ustadzManual: [],
        ustadzAi: [],
      };
      var recentLogs = [];

      for (var j = 1; j < logRows.length; j++) {
        var jenis = String(logRows[j][3]);
        var metode = String(logRows[j][4]);
        var sec = Number(logRows[j][5]);
        if (isNaN(sec)) continue;

        if (metode === 'manual') {
          manualDurations.push(sec);
          if (jenis === 'santri') breakdown.santriManual.push(sec);
          else breakdown.ustadzManual.push(sec);
        } else if (metode === 'ekstraksi') {
          aiDurations.push(sec);
          if (jenis === 'santri') breakdown.santriAi.push(sec);
          else breakdown.ustadzAi.push(sec);
        }

        recentLogs.push({
          timestamp: String(logRows[j][0]),
          pengujiNama: String(logRows[j][1]),
          lembagaNama: String(logRows[j][2]),
          jenisEntri: jenis,
          metode: metode,
          durasiDetik: sec,
        });
      }

      function avg(arr) {
        if (!arr.length) return 0;
        var sum = 0;
        for (var k = 0; k < arr.length; k++) sum += arr[k];
        return Math.round((sum / arr.length) * 100) / 100;
      }

      var manualAvg = avg(manualDurations);
      var aiAvg = avg(aiDurations);
      var efficiencyPercent =
        manualAvg > 0 ? Math.round(((manualAvg - aiAvg) / manualAvg) * 10000) / 100 : 0;

      var kuiRows = sKui.getDataRange().getValues();
      var kuisionerCount = Math.max(0, kuiRows.length - 1);
      var kuiSum = 0;
      var kuiValid = 0;
      for (var m = 1; m < kuiRows.length; m++) {
        var susScore = Number(kuiRows[m][14]);
        if (!isNaN(susScore) && susScore >= 0) {
          kuiSum += susScore;
          kuiValid += 1;
        }
      }

      return jsonResponse({
        ok: true,
        status: 200,
        stats: {
          totalLogs: manualDurations.length + aiDurations.length,
          manualCount: manualDurations.length,
          aiCount: aiDurations.length,
          manualAvgSeconds: manualAvg,
          aiAvgSeconds: aiAvg,
          efficiencyPercent: efficiencyPercent,
          santriManualAvg: avg(breakdown.santriManual),
          santriAiAvg: avg(breakdown.santriAi),
          ustadzManualAvg: avg(breakdown.ustadzManual),
          ustadzAiAvg: avg(breakdown.ustadzAi),
          kuisionerCount: kuisionerCount,
          kuisionerAvgScore: kuiValid > 0 ? Math.round((kuiSum / kuiValid) * 100) / 100 : 0,
          recentLogs: recentLogs.slice(-20).reverse(),
        },
      });
    }

    return jsonResponse({
      ok: false,
      status: 400,
      error: 'Aksi tidak dikenal.',
    });
  } catch (err) {
    return jsonResponse({
      ok: false,
      status: 500,
      error: 'Kesalahan internal Google Apps Script: ' + err.message,
    });
  }
}
