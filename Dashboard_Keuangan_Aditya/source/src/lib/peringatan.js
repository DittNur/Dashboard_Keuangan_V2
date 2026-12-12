// Peringatan otomatis: aturan sederhana yang dicek ulang setiap data berubah.
// Tidak mengubah rumus prediksi/optimasi/adaptif, hanya membaca data yang sama.
import { buatHarian, rentang } from './models'
import { rp, sum, tgl } from './format'

export const BATAS = {
  keluarHarian: 25000, // batas pengeluaran per hari
  turunMasuk: 30, // pemasukan 7 hari turun lebih dari ini (%) dari rata-rata
  porsiJajan: 60, // jajan/makanan lebih dari ini (%) dari pengeluaran bulan berjalan
}

const HARI = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu']
const hariDari = (s) => new Date(`${s}T00:00:00Z`).getUTCDay()
const tambahHari = (s, n) => new Date(Date.parse(`${s}T00:00:00Z`) + n * 864e5).toISOString().slice(0, 10)

export function hitungPeringatan(dataset) {
  const harian = buatHarian(dataset.tx)
  const n = harian.rows.length
  if (n === 0) return []
  const akhir = harian.akhir
  const terakhir = harian.rows[n - 1]
  const rataMasuk = sum(harian.rows.map((r) => r.masuk)) / n
  const rataKeluar = sum(harian.rows.map((r) => r.keluar)) / n
  const hasil = []

  // 1. Pengeluaran hari terakhir
  hasil.push(
    terakhir.keluar > BATAS.keluarHarian
      ? { id: 'harian', level: 'merah', judul: 'Pengeluaran melewati batas harian', detail: `Pada ${tgl(akhir)} kamu keluar ${rp(terakhir.keluar)}, batasnya ${rp(BATAS.keluarHarian)} (rata-rata kamu ${rp(rataKeluar)}).`, saran: `Besok usahakan di bawah ${rp(Math.round(rataKeluar))} agar rata-rata kembali normal.` }
      : { id: 'harian', level: 'hijau', judul: 'Pengeluaran harian aman', detail: `Pada ${tgl(akhir)} kamu keluar ${rp(terakhir.keluar)}, di bawah batas ${rp(BATAS.keluarHarian)}.`, saran: 'Pertahankan.' }
  )

  // 2. Pemasukan 7 hari terakhir
  if (n >= 14) {
    const masuk7 = sum(harian.rows.slice(-7).map((r) => r.masuk))
    const normal7 = rataMasuk * 7
    const turun = normal7 > 0 ? ((normal7 - masuk7) / normal7) * 100 : 0
    hasil.push(
      turun > BATAS.turunMasuk
        ? { id: 'masuk', level: 'merah', judul: 'Pemasukan minggu ini turun', detail: `Pemasukan 7 hari terakhir ${rp(masuk7)}, turun ${Math.round(turun)}% dari biasanya (${rp(normal7)} per minggu).`, saran: 'Coba skenario Mode Hemat Ketat di bawah, atau pilih Opsi B (hemat 20%) di halaman Keputusan.' }
        : { id: 'masuk', level: 'hijau', judul: 'Pemasukan minggu ini normal', detail: `Pemasukan 7 hari terakhir ${rp(masuk7)}, ${turun > 0 ? `turun ${Math.round(turun)}%` : 'tidak turun'} dari biasanya (${rp(normal7)} per minggu).`, saran: 'Tidak perlu tindakan.' }
    )
  }

  // 3. Perkiraan saldo akhir Desember terhadap target tabungan
  const target = dataset.tab.find((t) => t.jenis === 'Target')?.jumlah
  if (target) {
    const sisaHari = rentang('2026-12-01', '2026-12-31').filter((d) => d > akhir).length
    const tabungan = sum(dataset.tab.filter((t) => t.jenis === 'Setoran').map((t) => t.jumlah))
    const saldo31 = terakhir.saldo + (rataMasuk - rataKeluar) * sisaHari
    const total = tabungan + Math.max(0, saldo31)
    const kurang = target - total
    hasil.push(
      kurang > 0
        ? { id: 'target', level: 'merah', judul: 'Target tabungan terancam meleset', detail: `Perkiraan total tabungan 31 Desember ${rp(total)}, kurang ${rp(kurang)} dari target ${rp(target)}.`, saran: sisaHari > 0 ? `Hemat tambahan sekitar ${rp(Math.ceil(kurang / sisaHari))} per hari sampai 31 Desember.` : 'Tambah setoran tabungan.' }
        : { id: 'target', level: 'hijau', judul: 'Target tabungan diperkirakan tercapai', detail: `Perkiraan total tabungan 31 Desember ${rp(total)}, lebih ${rp(-kurang)} dari target ${rp(target)}.`, saran: 'Jaga kebiasaan sekarang.' }
    )
  }

  // 4. Porsi jajan di bulan berjalan
  const bulan = akhir.slice(0, 7)
  const txBulan = dataset.tx.filter((t) => t.tgl.startsWith(bulan))
  const keluarBulan = sum(txBulan.map((t) => t.keluar))
  const jajan = sum(txBulan.filter((t) => t.kat === 'Jajan/Makanan').map((t) => t.keluar))
  if (keluarBulan > 0) {
    const porsi = (jajan / keluarBulan) * 100
    const hariBulan = Math.max(1, Number(akhir.slice(8)))
    hasil.push(
      porsi > BATAS.porsiJajan
        ? { id: 'jajan', level: 'kuning', judul: 'Jajan terlalu dominan', detail: `Jajan dan makanan ${Math.round(porsi)}% dari pengeluaran bulan ini (${rp(jajan)} dari ${rp(keluarBulan)}).`, saran: `Batasi jajan sekitar ${rp(Math.round(((jajan / hariBulan) * 7 * 0.8) / 1000) * 1000)} per minggu (turun 20%).` }
        : { id: 'jajan', level: 'hijau', judul: 'Porsi jajan seimbang', detail: `Jajan dan makanan ${Math.round(porsi)}% dari pengeluaran bulan ini.`, saran: 'Pertahankan.' }
    )
  }

  // 5. Hari rawan boros (Jumat sampai Minggu), dilihat dari hari setelah data terakhir
  const besok = tambahHari(akhir, 1)
  const idx = hariDari(besok)
  if (idx === 5 || idx === 6 || idx === 0) {
    hasil.push({ id: 'rawan', level: 'kuning', judul: `Besok ${HARI[idx]}, hari rawan boros`, detail: 'Dari datamu, pengeluaran paling tinggi ada di Jumat sampai Minggu.', saran: `Tetapkan batas belanja ${rp(BATAS.keluarHarian)} untuk hari itu.` })
  }

  const urut = { merah: 0, kuning: 1, hijau: 2 }
  return hasil.sort((a, b) => urut[a.level] - urut[b.level])
}
