// Analisis pola otomatis dari data transaksi (hanya membaca data, tanpa mengubah rumus lain).
import { buatHarian } from './models'
import { rp, sum, tgl } from './format'

const NAMA_BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember']
const NAMA_HARI = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu']
export const namaBulan = (ym) => NAMA_BULAN[Number(ym.slice(5, 7)) - 1]
const persen = (a, b) => (b > 0 ? Math.round((a / b) * 100) : 0)
const urutDesc = (obj) => Object.entries(obj).sort((a, b) => b[1] - a[1])

export function analisisPola(dataset) {
  const tx = dataset.tx
  if (!tx.length) return null
  const harian = buatHarian(tx)
  const akhir = harian.akhir
  const totalMasuk = sum(tx.map((t) => t.masuk))
  const totalKeluar = sum(tx.map((t) => t.keluar))

  // Per bulan
  const bulanMap = {}
  tx.forEach((t) => {
    const b = (bulanMap[t.tgl.slice(0, 7)] ||= { masuk: 0, keluar: 0, sumber: {}, kat: {} })
    b.masuk += t.masuk
    b.keluar += t.keluar
    if (t.masuk) b.sumber[t.kat] = (b.sumber[t.kat] || 0) + t.masuk
    if (t.keluar) b.kat[t.kat] = (b.kat[t.kat] || 0) + t.keluar
  })
  const bulanList = Object.keys(bulanMap).sort()
  const hariDalamBulan = (ym) => new Date(Date.UTC(+ym.slice(0, 4), +ym.slice(5, 7), 0)).getUTCDate()
  const bulan = bulanList.map((ym) => {
    const b = bulanMap[ym]
    const penuh = !(ym === akhir.slice(0, 7) && Number(akhir.slice(8)) < hariDalamBulan(ym))
    return { ym, nama: namaBulan(ym), ...b, sisa: b.masuk - b.keluar, persenSisa: persen(b.masuk - b.keluar, b.masuk), penuh }
  })

  // Sumber pemasukan dan pos pengeluaran
  const sumber = {}
  const pos = {}
  tx.forEach((t) => {
    if (t.masuk) sumber[t.kat] = (sumber[t.kat] || 0) + t.masuk
    if (t.keluar) pos[t.kat] = (pos[t.kat] || 0) + t.keluar
  })
  const sumberUrut = urutDesc(sumber)
  const posUrut = urutDesc(pos)

  // Rata-rata pengeluaran per hari dalam seminggu
  const hari = Array.from({ length: 7 }, () => ({ total: 0, n: 0 }))
  harian.rows.forEach((r) => {
    const h = hari[new Date(`${r.tgl}T00:00:00Z`).getUTCDay()]
    h.total += r.keluar
    h.n += 1
  })
  const rataHari = hari.map((h, i) => ({ nama: NAMA_HARI[i], rata: h.n ? h.total / h.n : 0 })).filter((h) => h.rata > 0 || true)
  const boros = [...rataHari].sort((a, b) => b.rata - a.rata)[0]
  const hemat = [...rataHari].sort((a, b) => a.rata - b.rata)[0]

  const pengeluaranTerbesar = [...tx].sort((a, b) => b.keluar - a.keluar)[0]

  // --- Kalimat pola ---
  const pola = {}
  const sumber2 = sumberUrut.slice(1).find(([k]) => bulan.filter((b) => b.sumber[k]).length >= 2)
  pola.masuk = [`Total pemasukan ${rp(totalMasuk)}. ${sumberUrut.slice(0, 3).map(([k, v]) => `${k} ${persen(v, totalMasuk)}%`).join(', ')}.`]
  if (sumber2) {
    const [k, v] = sumber2
    pola.masuk.push(`${k} (${persen(v, totalMasuk)}%) berubah-ubah tiap bulan: ${bulan.filter((b) => b.sumber[k]).map((b) => `${b.nama} ${rp(b.sumber[k])}`).join(', ')}. Sumber ini tidak bisa dipastikan.`)
  }
  pola.keluar = [`Total pengeluaran ${rp(totalKeluar)}. ${posUrut.map(([k, v]) => `${k} ${persen(v, totalKeluar)}%`).join(', ')}.`]
  if (boros && hemat && boros.rata > 0) {
    pola.keluar.push(`Rata-rata pengeluaran paling tinggi di hari ${boros.nama} (${rp(boros.rata)} per hari) dan paling rendah di hari ${hemat.nama} (${rp(hemat.rata)} per hari).`)
  }

  // --- Temuan ---
  const temuan = []
  const penuh = bulan.filter((b) => b.penuh)
  if (penuh.length > 1) {
    const t = [...penuh].sort((a, b) => b.keluar - a.keluar)[0]
    const katT = urutDesc(t.kat)[0]
    temuan.push(`${t.nama} adalah bulan terboros (${rp(t.keluar)}). Pos terbesarnya ${katT[0]} (${rp(katT[1])}).`)
  }
  for (let i = 1; i < penuh.length; i++) {
    const a = penuh[i - 1]
    const b = penuh[i]
    const turunMasuk = a.masuk > 0 ? ((a.masuk - b.masuk) / a.masuk) * 100 : 0
    if (turunMasuk >= 15) {
      const turunKeluar = a.keluar > 0 ? ((a.keluar - b.keluar) / a.keluar) * 100 : 0
      temuan.push(`Pemasukan ${b.nama} turun ${Math.round(turunMasuk)}% dari ${a.nama} (${rp(a.masuk)} menjadi ${rp(b.masuk)}). Pengeluaran ${turunKeluar > 0 ? `ikut turun ${Math.round(turunKeluar)}%` : 'tidak ikut turun'}, jadi sisa uang ${b.persenSisa >= a.persenSisa ? 'tetap terjaga' : 'menyempit'} (${b.persenSisa}% dari pemasukan).`)
    }
  }
  if (bulan.length > 1) {
    const awal = bulan[0]
    const kini = bulan[bulan.length - 1]
    const kata = kini.penuh ? '' : ` (baru sampai ${tgl(akhir)})`
    temuan.push(`Sisa uang dari pemasukan ${kini.persenSisa < awal.persenSisa ? 'menurun' : 'naik'}: ${awal.nama} ${awal.persenSisa}%, ${kini.nama} ${kini.persenSisa}%${kata}.`)
  }
  if (pengeluaranTerbesar?.keluar > 0) {
    temuan.push(`Pengeluaran tunggal terbesar: ${pengeluaranTerbesar.ket} ${rp(pengeluaranTerbesar.keluar)} pada ${tgl(pengeluaranTerbesar.tgl)}.`)
  }
  const defisit = Object.values(tx.reduce((o, t) => ({ ...o, [t.tgl]: (o[t.tgl] || 0) + t.masuk - t.keluar }), {})).filter((v) => v < 0).length
  const hariAda = new Set(tx.map((t) => t.tgl)).size
  temuan.push(`Dari ${hariAda} hari yang ada transaksinya, ${defisit} hari pengeluaran lebih besar dari pemasukan. Saldo tetap aman karena hari ber-pemasukan besar menutupinya.`)

  // --- Dampak dan saran ---
  const porsiTop = posUrut[0] ? persen(posUrut[0][1], totalKeluar) : 0
  const dampak = []
  const saran = []
  if (posUrut[0] && porsiTop >= 50) {
    const k = posUrut[0][0]
    dampak.push(`${k} menyerap ${porsiTop}% pengeluaran. Kalau tidak dikendalikan, sisa uang ikut menyempit.`)
    saran.push(`Pasang batas ${k} harian sekitar ${rp(Math.round((posUrut[0][1] / harian.rows.length) * 0.9 / 1000) * 1000)} (10% di bawah rata-rata sekarang).`)
  }
  if (sumber2) {
    dampak.push(`${persen(sumber2[1], totalMasuk)}% pemasukan bergantung pada ${sumber2[0]} yang tidak tetap, sehingga sisa uang per bulan ikut naik turun.`)
    saran.push(`Siapkan cadangan untuk bulan ketika ${sumber2[0]} sepi.`)
  }
  if (boros?.rata > 0) saran.push(`Perhatikan hari ${boros.nama}, saat pengeluaran paling tinggi.`)

  return { bulan, pola, temuan, dampak, saran }
}
