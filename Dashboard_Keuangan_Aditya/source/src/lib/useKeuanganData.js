import { useCallback, useEffect, useState } from 'react'
import * as XLSX from 'xlsx'
import defaultData from '../data/data.json'

const STORAGE_KEY = 'keuangan-aditya-dataset-v3'
const EVENT_NAME = 'keuangan-dataset-updated'

const KAT_MAP = {
  'Jajan / Makanan': 'Jajan/Makanan',
  'Transportasi': 'Transport',
  'Kebutuhan & Server': 'Kebutuhan',
}

function normalisasiKategori(kat) {
  if (!kat) return 'Lainnya'
  const clean = String(kat).trim()
  return KAT_MAP[clean] || clean
}

function parseTanggalExcel(val) {
  if (!val) return null
  if (val instanceof Date && !Number.isNaN(val.getTime())) {
    const y = val.getFullYear()
    const m = String(val.getMonth() + 1).padStart(2, '0')
    const d = String(val.getDate()).padStart(2, '0')
    return `${y}-${m}-${d}`
  }
  if (typeof val === 'number') {
    const parsed = XLSX.SSF.parse_date_code(val)
    if (parsed && parsed.y > 1990) {
      return `${parsed.y}-${String(parsed.m).padStart(2, '0')}-${String(parsed.d).padStart(2, '0')}`
    }
  }
  const s = String(val).trim()
  const iso = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/)
  if (iso) {
    return `${iso[1]}-${iso[2].padStart(2, '0')}-${iso[3].padStart(2, '0')}`
  }
  const slash = s.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})/)
  if (slash) {
    const p1 = Number(slash[1])
    const p2 = Number(slash[2])
    const y = slash[3]
    if (p1 <= 12 && p2 <= 31) {
      return `${y}-${String(p1).padStart(2, '0')}-${String(p2).padStart(2, '0')}`
    }
    return `${y}-${String(p2).padStart(2, '0')}-${String(p1).padStart(2, '0')}`
  }
  return null
}

function bacaAngka(val) {
  if (val == null || val === '') return 0
  if (typeof val === 'number') return Number.isFinite(val) ? Math.round(val) : 0
  const bersih = String(val).replace(/[^0-9.-]/g, '')
  const n = Number(bersih)
  return Number.isFinite(n) ? Math.round(n) : 0
}

function ekstrakBarisTabel(aoa) {
  let headerIdx = -1
  let headers = []

  for (let i = 0; i < Math.min(10, aoa.length); i++) {
    const row = aoa[i] || []
    const lower = row.map((c) => String(c || '').trim().toLowerCase())
    if (
      lower.includes('tanggal') ||
      lower.includes('date') ||
      lower.includes('nominal') ||
      lower.includes('debit')
    ) {
      headerIdx = i
      headers = lower
      break
    }
  }

  if (headerIdx === -1) return []

  const hasil = []
  for (let r = headerIdx + 1; r < aoa.length; r++) {
    const row = aoa[r]
    if (!row || row.every((v) => v == null || String(v).trim() === '')) continue
    const obj = {}
    headers.forEach((h, idx) => {
      if (h) obj[h] = row[idx]
    })
    hasil.push(obj)
  }
  return hasil
}

function prosesDaftarObjek(rows, defaultAkun = 'Cash') {
  const tx = []
  const tab = []

  for (const r of rows) {
    const getCol = (kandidat) => {
      for (const k of kandidat) {
        if (r[k] !== undefined && r[k] !== null && String(r[k]).trim() !== '') {
          return r[k]
        }
      }
      return null
    }

    const rawTgl = getCol(['tanggal', 'tgl', 'date'])
    const tgl = parseTanggalExcel(rawTgl)
    if (!tgl) continue

    const ket = String(getCol(['keterangan', 'transaksi', 'transaction', 'deskripsi', 'ket']) || '-').trim()
    if (!ket || ket === '(kosong)' || ket.toLowerCase().startsWith('total ')) continue

    const katRaw = getCol(['kategori', 'category', 'kat'])
    const kat = normalisasiKategori(katRaw)
    const tipeRaw = String(getCol(['tipe transaksi', 'tipe', 'jenis', 'type']) || '').trim().toLowerCase()
    const akun = String(getCol(['metode bayar', 'metode', 'akun', 'account', 'dompet']) || defaultAkun).trim()
    const catatan = String(getCol(['catatan', 'notes', 'note']) || '').trim()

    const nominal = bacaAngka(getCol(['nominal', 'jumlah', 'amount']))
    let masuk = bacaAngka(getCol(['masuk', 'debit', 'pemasukan']))
    let keluar = bacaAngka(getCol(['keluar', 'credit', 'pengeluaran']))

    const isTabungan =
      kat.toLowerCase() === 'tabungan' ||
      tipeRaw === 'target' ||
      catatan.toLowerCase().includes('tabungan')

    if (isTabungan) {
      const nilaiTab = nominal || masuk || keluar
      if (nilaiTab > 0) {
        const jenisTab =
          tipeRaw === 'target' || catatan.toLowerCase().includes('target') || ket.toLowerCase().includes('target')
            ? 'Target'
            : 'Setoran'
        tab.push({
          tgl,
          ket,
          jenis: jenisTab,
          jumlah: nilaiTab,
        })
      }
      continue
    }

    if (masuk === 0 && keluar === 0 && nominal > 0) {
      if (tipeRaw.includes('masuk') || tipeRaw.includes('in') || tipeRaw.includes('debit')) {
        masuk = nominal
      } else {
        keluar = nominal
      }
    }

    if (masuk === 0 && keluar === 0) continue

    tx.push({
      akun,
      tgl,
      ket,
      kat,
      masuk,
      keluar,
      simulasi: catatan.toLowerCase().includes('simulasi'),
    })
  }

  return { tx, tab }
}

export async function parseFileKeuangan(file) {
  const nama = file.name.toLowerCase()

  if (nama.endsWith('.json')) {
    const teks = await file.text()
    const obj = JSON.parse(teks)
    if (!Array.isArray(obj.tx)) {
      throw new Error('File JSON tidak sesuai: daftar transaksi ("tx") tidak ditemukan.')
    }
    return {
      tx: obj.tx,
      tab: Array.isArray(obj.tab) ? obj.tab : defaultData.tab,
      sumber: file.name,
    }
  }

  const buf = await file.arrayBuffer()
  const wb = XLSX.read(buf, { type: 'array', cellDates: true })

  let semuaTx = []
  let semuaTab = []

  if (wb.SheetNames.includes('All_Transaksi')) {
    const aoa = XLSX.utils.sheet_to_json(wb.Sheets['All_Transaksi'], { header: 1, defval: null })
    const rows = ekstrakBarisTabel(aoa)
    const res = prosesDaftarObjek(rows)
    semuaTx = res.tx
    semuaTab = res.tab
  } else {
    const sheetAbaikan = ['ringkasan sep-des', 'ringkasan', 'summary', 'dashboard', 'chase apv', 'amex bce', 'amex gold', 'chase cff', 'chase csp']
    const kandidatSheet = wb.SheetNames.filter((s) => !sheetAbaikan.includes(s.trim().toLowerCase()))

    for (const sName of kandidatSheet) {
      if (sName.trim().toLowerCase() === 'tabungan') {
        const aoaTab = XLSX.utils.sheet_to_json(wb.Sheets[sName], { header: 1, defval: null })
        const rowsTab = ekstrakBarisTabel(aoaTab)
        for (const rt of rowsTab) {
          const tgl = parseTanggalExcel(rt.tanggal || rt.tgl || rt.date)
          const jumlah = bacaAngka(rt.jumlah || rt.nominal)
          if (tgl && jumlah > 0) {
            semuaTab.push({
              tgl,
              ket: String(rt.keterangan || rt.ket || 'Tabungan').trim(),
              jenis: String(rt.jenis || rt.tipe || 'Setoran').trim(),
              jumlah,
            })
          }
        }
        continue
      }

      const defaultAkun = sName === 'Checking - BofA' ? 'Blu BCA' : 'Cash'
      const aoa = XLSX.utils.sheet_to_json(wb.Sheets[sName], { header: 1, defval: null })
      const rows = ekstrakBarisTabel(aoa)
      const res = prosesDaftarObjek(rows, defaultAkun)
      semuaTx.push(...res.tx)
      semuaTab.push(...res.tab)
    }
  }

  if (semuaTx.length === 0) {
    throw new Error(
      'Tidak ada transaksi yang bisa dibaca. Pastikan file punya kolom Tanggal, Tipe Transaksi (Masuk/Keluar), dan Nominal.'
    )
  }

  semuaTx.sort((a, b) => a.tgl.localeCompare(b.tgl))

  const tabFinal = semuaTab.length > 0 ? semuaTab : defaultData.tab
  if (!tabFinal.some((t) => t.jenis === 'Target')) {
    const targetBawaan = defaultData.tab.find((t) => t.jenis === 'Target')
    if (targetBawaan) tabFinal.push(targetBawaan)
  }

  return { tx: semuaTx, tab: tabFinal, sumber: file.name }
}

export function exportKeExcel(dataset) {
  const wb = XLSX.utils.book_new()

  const gabungan = []
  for (const t of dataset.tx || []) {
    gabungan.push({
      tgl: t.tgl,
      kat: t.kat,
      tipe: t.masuk > 0 ? 'Masuk' : 'Keluar',
      metode: t.akun || 'Cash',
      ket: t.ket,
      nominal: t.masuk > 0 ? t.masuk : t.keluar,
      catatan: t.manual ? 'Input Langsung' : t.simulasi ? 'Simulasi' : '',
    })
  }
  for (const tb of dataset.tab || []) {
    gabungan.push({
      tgl: tb.tgl,
      kat: 'Tabungan',
      tipe: tb.jenis === 'Target' ? 'Target' : 'Masuk',
      metode: 'Blu BCA',
      ket: tb.ket,
      nominal: tb.jumlah,
      catatan: tb.jenis === 'Target' ? 'Target Tabungan' : 'Setoran Tabungan',
    })
  }

  gabungan.sort((a, b) => a.tgl.localeCompare(b.tgl))

  const namaBulanId = {
    '01': 'Januari',
    '02': 'Februari',
    '03': 'Maret',
    '04': 'April',
    '05': 'Mei',
    '06': 'Juni',
    '07': 'Juli',
    '08': 'Agustus',
    '09': 'September',
    '10': 'Oktober',
    '11': 'November',
    '12': 'Desember',
  }

  const labelBulan = (tglStr) => {
    const [y, m] = tglStr.split('-')
    return `${namaBulanId[m] || m} ${y}`
  }

  const perBulan = new Map()
  for (const item of gabungan) {
    const key = labelBulan(item.tgl)
    if (!perBulan.has(key)) perBulan.set(key, [])
    perBulan.get(key).push(item)
  }

  for (const [namaSheet, items] of perBulan.entries()) {
    const aoa = [
      [`DATA REKAP KEUANGAN PERIODE ${namaSheet.toUpperCase()}`],
      ['Nama: Aditya Nurrohmat | Diekspor dari Dashboard Keuangan Aditya'],
      [],
      ['Tanggal', 'Kategori', 'Tipe Transaksi', 'Metode Bayar', 'Keterangan', 'Nominal', 'Catatan'],
      ...items.map((it) => [it.tgl, it.kat, it.tipe, it.metode, it.ket, it.nominal, it.catatan]),
    ]
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(aoa), namaSheet.slice(0, 31))
  }

  const masterAoa = [
    ['DATA REKAP KEUANGAN GABUNGAN'],
    ['Master Tabel Lengkap | Kompatibel dengan Dashboard Keuangan Aditya & Power BI'],
    [],
    ['Bulan', 'Tanggal', 'Kategori', 'Tipe Transaksi', 'Metode Bayar', 'Keterangan', 'Nominal', 'Catatan'],
    ...gabungan.map((it) => [
      labelBulan(it.tgl),
      it.tgl,
      it.kat,
      it.tipe,
      it.metode,
      it.ket,
      it.nominal,
      it.catatan,
    ]),
  ]
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(masterAoa), 'All_Transaksi')

  XLSX.writeFile(wb, 'DATA_KEUANGAN_AdityaNurrohmat_Updated.xlsx')
}

function muatAwal() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (raw) {
      const parsed = JSON.parse(raw)
      if (Array.isArray(parsed?.tx) && parsed.tx.length > 0) {
        return {
          tx: parsed.tx,
          tab: Array.isArray(parsed.tab) ? parsed.tab : defaultData.tab,
          sumber: parsed.sumber || 'Data Import Lokal',
          kustom: true,
        }
      }
    }
  } catch {
    // abaikan
  }
  return {
    tx: defaultData.tx,
    tab: defaultData.tab,
    sumber: 'Data Bawaan (Sep–Des 2026)',
    kustom: false,
  }
}

function simpanKeStorage(next) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
  } catch {
    // abaikan
  }
  window.dispatchEvent(new Event(EVENT_NAME))
}

export function useKeuanganData() {
  const [dataset, setDataset] = useState(muatAwal)

  useEffect(() => {
    const sync = () => setDataset(muatAwal())
    window.addEventListener(EVENT_NAME, sync)
    window.addEventListener('storage', sync)
    return () => {
      window.removeEventListener(EVENT_NAME, sync)
      window.removeEventListener('storage', sync)
    }
  }, [])

  const simpanDataset = useCallback((baru, mode = 'replace') => {
    setDataset((prev) => {
      const gabunganTx =
        mode === 'append'
          ? [...prev.tx, ...baru.tx].sort((a, b) => a.tgl.localeCompare(b.tgl))
          : baru.tx
      const next = {
        tx: gabunganTx,
        tab: baru.tab && baru.tab.length > 0 ? baru.tab : prev.tab,
        sumber: mode === 'append' ? `${prev.sumber} + ${baru.sumber}` : baru.sumber,
        kustom: true,
      }
      simpanKeStorage(next)
      return next
    })
  }, [])

  // Tambah 1 transaksi harian langsung dari form UI (tanpa Excel)
  const tambahTransaksi = useCallback((entry) => {
    setDataset((prev) => {
      const nominal = Math.max(0, Math.round(Number(entry.nominal) || 0))
      if (nominal <= 0) return prev

      // Jika kategori Tabungan, masukkan ke pos Setoran Tabungan
      if (entry.kat === 'Tabungan') {
        const nextTab = [
          ...prev.tab,
          {
            tgl: entry.tgl,
            ket: entry.ket.trim() || 'Setoran Tabungan',
            jenis: 'Setoran',
            jumlah: nominal,
          },
        ]
        const next = {
          ...prev,
          tab: nextTab,
          sumber: prev.sumber.includes('Input Langsung') ? prev.sumber : `${prev.sumber} + Input Langsung`,
          kustom: true,
        }
        simpanKeStorage(next)
        return next
      }

      const baru = {
        id: `manual-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        akun: entry.akun || 'Cash',
        tgl: entry.tgl,
        ket: entry.ket.trim() || '-',
        kat: normalisasiKategori(entry.kat),
        masuk: entry.tipe === 'Masuk' ? nominal : 0,
        keluar: entry.tipe === 'Keluar' ? nominal : 0,
        simulasi: false,
        manual: true,
      }

      const nextTx = [...prev.tx, baru].sort((a, b) => a.tgl.localeCompare(b.tgl))
      const next = {
        ...prev,
        tx: nextTx,
        sumber: prev.sumber.includes('Input Langsung') ? prev.sumber : `${prev.sumber} + Input Langsung`,
        kustom: true,
      }
      simpanKeStorage(next)
      return next
    })
  }, [])

  // Hapus transaksi manual yang diinput langsung jika salah ketik
  const hapusTransaksiManual = useCallback((id) => {
    setDataset((prev) => {
      const nextTx = prev.tx.filter((t) => t.id !== id)
      const next = { ...prev, tx: nextTx }
      simpanKeStorage(next)
      return next
    })
  }, [])

  const resetDataset = useCallback(() => {
    try {
      localStorage.removeItem(STORAGE_KEY)
    } catch {
      // abaikan
    }
    const awal = {
      tx: defaultData.tx,
      tab: defaultData.tab,
      sumber: 'Data Bawaan (Sep–Des 2026)',
      kustom: false,
    }
    setDataset(awal)
    window.dispatchEvent(new Event(EVENT_NAME))
  }, [])

  return { dataset, simpanDataset, tambahTransaksi, hapusTransaksiManual, resetDataset }
}
