import { useMemo, useState } from 'react'
import { buatHarian, modelPengeluaran, rentang, ukuran } from '../lib/models'
import { rp, sum, tgl } from '../lib/format'
import { useLokal } from '../lib/useLokal'
import { Kartu, Angka, Strip, KepalaHalaman, Lencana, Catatan } from '../components/Ui'
import Icon from '../components/Icon'
import { BarChart, Cincin, WARNA } from '../components/Charts'

const POS_KELUAR = [
  { k: 'Jajan/Makanan', ket: 'Kopi, makan di luar, camilan' },
  { k: 'Transport', ket: 'Bensin, parkir, ongkos' },
  { k: 'Kebutuhan', ket: 'Potong rambut, server, keperluan harian' },
]

export default function Keputusan({ dataset }) {
  const [alpha] = useLokal('alpha', 0.2)
  const [pilihanId, setPilihanId] = useLokal('keputusan-terpilih-v1', 'seimbang')

  const harian = useMemo(() => buatHarian(dataset.tx), [dataset.tx])
  const m = useMemo(() => modelPengeluaran(harian, alpha), [harian, alpha])

  const tglAkhirData = harian.akhir || '2026-12-10'
  const sisaDesember = useMemo(
    () => rentang('2026-12-01', '2026-12-31').filter((d) => d > tglAkhirData),
    [tglAkhirData]
  )
  const nSisa = sisaDesember.length
  const N = m.baris.length

  const sisaPred = sisaDesember.map((d, j) => ({
    tgl: d,
    es: m.levelAkhir,
    reg: Math.max(0, m.full.a + m.full.b * (N + 1 + j)),
  }))

  // 1. Output Prediction: Pilih model terbaik (MAE terendah dari 1 Okt - akhir data)
  const rentangUji = m.baris.filter((b) => b.tgl >= '2026-10-01' && b.es != null)
  const ukES = ukuran(rentangUji.map((b) => ({ aktual: b.aktual, pred: b.es })))
  const ukReg = ukuran(rentangUji.map((b) => ({ aktual: b.aktual, pred: b.reg })))
  const modelTerbaik = ukES.mae <= ukReg.mae ? 'Exponential Smoothing' : 'Regresi Linear'

  const aktualDesTercatat = sum(m.baris.filter((b) => b.tgl.startsWith('2026-12')).map((b) => b.aktual))
  const prediksiSisaKeluar = ukES.mae <= ukReg.mae
    ? sum(sisaPred.map((d) => d.es))
    : sum(sisaPred.map((d) => d.reg))
  const estimasiKeluarDesBaseline = Math.round(aktualDesTercatat + prediksiSisaKeluar)

  const totalHari = harian.rows.length || 1
  const rataMasuk = Math.round(sum(harian.rows.map((r) => r.masuk)) / totalHari)
  const saldoTerakhir = harian.rows[harian.rows.length - 1]?.saldo ?? 0
  const estimasiSaldo31DesBaseline = Math.round(saldoTerakhir + rataMasuk * nSisa - prediksiSisaKeluar)

  // Target & Tabungan dari dataset
  const targetObj = dataset.tab.find((t) => t.jenis === 'Target')
  const targetTabungan = targetObj ? targetObj.jumlah : 1000000
  const tabunganTercatat = sum(dataset.tab.filter((t) => t.jenis === 'Setoran').map((t) => t.jumlah))
  const kekuranganTarget = Math.max(0, targetTabungan - tabunganTercatat)

  // Proporsi pengeluaran per kategori dari seluruh histori untuk alokasi batas harian
  const totalKeluarHistori = Math.max(1, sum(dataset.tx.map((t) => t.keluar)))
  const proporsiKategori = useMemo(() => {
    return POS_KELUAR.map((p) => {
      const katSum = sum(dataset.tx.filter((t) => t.kat === p.k).map((t) => t.keluar))
      return { ...p, rasio: katSum / totalKeluarHistori }
    })
  }, [dataset.tx, totalKeluarHistori])

  // 2 & 3. Sintesis Alternatif Keputusan Keuangan (Gabungan Prediction + Optimization + Adaptability)
  const alternatif = useMemo(() => {
    const opsi = [
      {
        id: 'konservatif',
        nama: 'Alternatif A · Status Quo (Tanpa Perubahan)',
        badge: 'Risiko Defisit Target',
        jenisBadge: 'kuning',
        potongPct: 0,
        ekstraMasuk: 0,
        fokus: 'Mempertahankan pola pengeluaran sesuai proyeksi model prediksi saat ini tanpa pemangkasan.',
        aksiUtama: 'Biarkan pengeluaran berjalan sesuai tren historis dan pantau saldo harian.',
      },
      {
        id: 'seimbang',
        nama: 'Alternatif B · Optimal Seimbang (Rekomendasi)',
        badge: 'Paling Realistis',
        jenisBadge: 'hijau',
        potongPct: 20,
        ekstraMasuk: 0,
        fokus: 'Memangkas pos konsumtif (Jajan & Transport) sebesar 20% pada sisa hari Desember tanpa mengganggu kebutuhan pokok.',
        aksiUtama: 'Terapkan batas belanja harian ketat di sisa Desember dan alihkan selisihnya ke tabungan.',
      },
      {
        id: 'akselerasi',
        nama: 'Alternatif C · Akselerasi Target Akhir Tahun',
        badge: 'Surplus Maksimal',
        jenisBadge: 'biru',
        potongPct: 30,
        ekstraMasuk: 150000,
        fokus: 'Kombinasi efisiensi pengeluaran 30% + mencari tambahan pemasukan sampingan (jual item game / freelance) Rp150.000.',
        aksiUtama: 'Kunci anggaran harian & targetkan 1–2 kali penjualan item/jasa sebelum 31 Desember 2026.',
      },
    ]

    return opsi.map((o) => {
      const hematSisaDes = Math.round((prediksiSisaKeluar * o.potongPct) / 100)
      const totalKeluarDes = Math.max(0, estimasiKeluarDesBaseline - hematSisaDes)
      const saldoAkhirDes = estimasiSaldo31DesBaseline + hematSisaDes + o.ekstraMasuk
      const potensiTabunganTotal = tabunganTercatat + Math.max(0, saldoAkhirDes)
      const capaiTargetPct = Math.min(100, (potensiTabunganTotal / Math.max(1, targetTabungan)) * 100)
      const sisaGapTarget = Math.max(0, targetTabungan - potensiTabunganTotal)

      const anggaranSisaTotal = Math.max(0, prediksiSisaKeluar - hematSisaDes)
      const batasHarianTotal = nSisa > 0 ? Math.round(anggaranSisaTotal / nSisa) : 0
      const alokasiPos = proporsiKategori.map((pk) => ({
        kategori: pk.k,
        ket: pk.ket,
        batasTotal: Math.round(anggaranSisaTotal * pk.rasio),
        batasHarian: nSisa > 0 ? Math.round((anggaranSisaTotal * pk.rasio) / nSisa) : 0,
      }))

      return {
        ...o,
        hematSisaDes,
        totalKeluarDes,
        saldoAkhirDes,
        potensiTabunganTotal,
        capaiTargetPct,
        sisaGapTarget,
        batasHarianTotal,
        alokasiPos,
      }
    })
  }, [
    prediksiSisaKeluar,
    estimasiKeluarDesBaseline,
    estimasiSaldo31DesBaseline,
    tabunganTercatat,
    targetTabungan,
    nSisa,
    proporsiKategori,
  ])

  const aktif = alternatif.find((a) => a.id === pilihanId) || alternatif[1]

  return (
    <>
      <KepalaHalaman
        judul="Keputusan keuangan"
        sub={<>Gabungan <b>prediksi</b> ({modelTerbaik}), <b>optimasi</b>, dan <b>adaptif</b> untuk menentukan langkah terbaik sampai 31 Desember 2026.</>}
        aksi={<Lencana jenis={aktif.jenisBadge}>Dipilih: {aktif.nama.split('·')[0].trim()}</Lencana>}
      />

      <Strip kolom={4}>
        <Angka
          label="Data keuangan"
          ikon="dashboard"
          nilai={`${dataset.tx.length} transaksi`}
          warna={WARNA.biru}
          catatan={`Sampai ${tgl(tglAkhirData)} · saldo ${rp(saldoTerakhir)}`}
          kecil
        />
        <Angka
          label="Prediksi pengeluaran Desember"
          ikon="prediksi"
          nilai={rp(estimasiKeluarDesBaseline)}
          warna={WARNA.oranye}
          catatan={`${modelTerbaik} (MAE ${rp(Math.min(ukES.mae, ukReg.mae))}/hr)`}
          kecil
        />
        <Angka
          label="Optimasi dan adaptif"
          ikon="optimasi"
          nilai={`+${rp(aktif.hematSisaDes + aktif.ekstraMasuk)}`}
          warna={WARNA.ungu}
          catatan={`Batas belanja sisa Desember ${rp(aktif.batasHarianTotal)}/hari`}
          kecil
        />
        <Angka
          label="Hasil keputusan (31 Des)"
          ikon="tabungan"
          nilai={rp(aktif.potensiTabunganTotal)}
          warna={WARNA.hijau}
          catatan={aktif.sisaGapTarget === 0 ? `Target ${rp(targetTabungan)} tercapai 100%` : `Kurang ${rp(aktif.sisaGapTarget)} dari target ${rp(targetTabungan)}`}
          kecil
        />
      </Strip>

      <Kartu judul="Pilih strategi" sub="Pilih satu opsi untuk melihat batas belanja dan dampaknya ke target tabungan.">
        <div className="opsi-grid" role="group" aria-label="Alternatif keputusan">
          {alternatif.map((alt) => {
            const terpilih = alt.id === aktif.id
            const [kode, ...judulAlt] = alt.nama.split('·')
            return (
              <button key={alt.id} type="button" className="opsi" aria-pressed={terpilih} onClick={() => setPilihanId(alt.id)}>
                <div className="opsi-atas">
                  <Lencana jenis={alt.jenisBadge}>{alt.badge}</Lencana>
                  <span className="tanda" aria-hidden="true"><Icon nama="cek" ukuran={12} /></span>
                </div>
                <div>
                  <h4><small>{kode.trim()}</small>{judulAlt.join('·').trim()}</h4>
                  <p>{alt.fokus}</p>
                </div>
                <dl className="kv">
                  <div><dt>Batas belanja sisa Des</dt><dd>{rp(alt.batasHarianTotal)}/hari</dd></div>
                  <div><dt>Saldo 31 Des</dt><dd className={alt.saldoAkhirDes >= 0 ? 'pos' : 'neg'}>{rp(alt.saldoAkhirDes)}</dd></div>
                  <div><dt>Pencapaian target</dt><dd className="ungu">{Math.round(alt.capaiTargetPct)}%</dd></div>
                </dl>
              </button>
            )
          })}
        </div>
      </Kartu>

      <div className="grid g-7-5">
        <Kartu
          polos
          judul={`Rencana aksi: ${aktif.nama.split('·')[1]?.trim() || aktif.nama}`}
          sub={`Batas pengeluaran untuk ${nSisa} hari tersisa di Desember 2026`}
        >
          <div style={{ padding: '14px 22px 0' }}>
            <p className="langkah"><Icon nama="cek" ukuran={16} /><span><b>Langkah:</b> {aktif.aksiUtama}</span></p>
          </div>
          <div className="gulir" style={{ marginTop: 0 }}>
            <table>
              <thead>
                <tr>
                  <th>Pos pengeluaran</th>
                  <th className="n">Plafon sisa Des ({nSisa} hr)</th>
                  <th className="n">Maks. per hari</th>
                </tr>
              </thead>
              <tbody>
                {aktif.alokasiPos.map((pos) => (
                  <tr key={pos.kategori}>
                    <td><b>{pos.kategori}</b><div className="redup" style={{ fontSize: 12 }}>{pos.ket}</div></td>
                    <td className="n">{rp(pos.batasTotal)}</td>
                    <td className="n"><b>{rp(pos.batasHarian)}/hari</b></td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <td>Total plafon</td>
                  <td className="n">{rp(sum(aktif.alokasiPos.map((p) => p.batasTotal)))}</td>
                  <td className="n">{rp(aktif.batasHarianTotal)}/hari</td>
                </tr>
              </tfoot>
            </table>
          </div>
        </Kartu>

        <Kartu judul="Pencapaian target tabungan" sub={`Tabungan tercatat ${rp(tabunganTercatat)} + proyeksi sisa kas akhir Desember`}>
          <div className="target" style={{ marginBottom: 18 }}>
            <Cincin persen={aktif.capaiTargetPct} warna={aktif.capaiTargetPct >= 100 ? WARNA.hijau : WARNA.ungu} ukuran={128} sub="dari target" />
            <dl className="kv">
              <div><dt>Target akhir tahun</dt><dd>{rp(targetTabungan)}</dd></div>
              <div><dt>Sudah disetor</dt><dd className="ungu">{rp(tabunganTercatat)}</dd></div>
              <div><dt>Kurang dari target</dt><dd>{rp(kekuranganTarget)}</dd></div>
              <div><dt>Proyeksi dana 31 Des</dt><dd className="pos">{rp(aktif.potensiTabunganTotal)}</dd></div>
            </dl>
          </div>
          <p className={`pesan ${aktif.sisaGapTarget === 0 ? 'sukses' : 'info'}`} style={{ marginBottom: 16 }}>
            <Icon nama={aktif.sisaGapTarget === 0 ? 'cek' : 'info'} ukuran={16} />
            <span>{aktif.sisaGapTarget === 0 ? 'Target tercapai penuh sebelum tahun berganti' : `Perlu tambahan ${rp(aktif.sisaGapTarget)} lagi untuk mencapai 100%`}</span>
          </p>
          <BarChart
            tinggi={220}
            kategori={alternatif.map((a) => a.nama.split('·')[0].trim())}
            seri={[
              { nama: 'Proyeksi total dana', warna: WARNA.hijau, nilai: alternatif.map((a) => a.potensiTabunganTotal) },
              { nama: `Target (${rp(targetTabungan)})`, warna: WARNA.ungu, nilai: alternatif.map(() => targetTabungan) },
            ]}
          />
          <Catatan>
            Setiap alternatif menggabungkan proyeksi <b>{modelTerbaik}</b> dengan skenario hemat dan tambahan pemasukan, sehingga keputusannya terukur.
          </Catatan>
        </Kartu>
      </div>
    </>
  )
}
