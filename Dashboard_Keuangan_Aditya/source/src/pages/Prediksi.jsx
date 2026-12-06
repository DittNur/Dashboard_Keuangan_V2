import { useMemo, useState } from 'react'
import { buatHarian, modelPengeluaran, rentang, ukuran } from '../lib/models'
import { rp, tgl, sum } from '../lib/format'
import { useLokal } from '../lib/useLokal'
import { Kartu, Angka, Strip, KepalaHalaman, PilihBulan, Lencana, Catatan, Kosong } from '../components/Ui'
import { LineChart, WARNA } from '../components/Charts'

const AMBANG_DEKAT = 10000, AMBANG_SEDANG = 25000

const Gap = ({ aktual, pred }) => {
  if (aktual == null || pred == null) return <td className="n">-</td>
  const g = aktual - pred, a = Math.abs(g)
  const jenis = a <= AMBANG_DEKAT ? 'hijau' : a <= AMBANG_SEDANG ? 'kuning' : 'merah'
  return <td className="n"><span className="gap">{g > 0 ? '+' : g < 0 ? '-' : ''}{rp(a)}</span> <Lencana jenis={jenis}>{jenis === 'hijau' ? 'dekat' : jenis === 'kuning' ? 'sedang' : 'jauh'}</Lencana></td>
}

export default function Prediksi({ dataset }) {
  const [alpha, setAlpha] = useLokal('alpha', 0.2)
  const [bulan, setBulan] = useState('all')
  const [aktualDes, setAktualDes] = useLokal('aktual-desember', {})

  const harian = useMemo(() => buatHarian(dataset.tx), [dataset.tx])
  const m = useMemo(() => modelPengeluaran(harian, alpha), [harian, alpha])

  const tglAkhirData = harian.akhir || '2026-12-10'
  // Sisa tanggal Desember setelah tanggal transaksi terakhir di dataset
  const sisaDesember = useMemo(
    () => rentang('2026-12-01', '2026-12-31').filter((d) => d > tglAkhirData),
    [tglAkhirData]
  )

  const N = m.baris.length
  const sisaPred = sisaDesember.map((d, j) => ({
    tgl: d,
    es: m.levelAkhir,
    reg: Math.max(0, m.full.a + m.full.b * (N + 1 + j)),
  }))

  const x = [...m.baris.map((b) => b.tgl), ...sisaPred.map((d) => d.tgl)]
  const aktualSeri = [...m.baris.map((b) => b.aktual), ...sisaPred.map((d) => aktualDes[d.tgl] ?? null)]
  const esSeri = [...m.baris.map((b) => b.es), ...sisaPred.map((d) => d.es)]
  const regSeri = [...m.baris.map((b) => b.reg), ...sisaPred.map((d) => d.reg)]

  // Evaluasi akurasi model dari 1 Oktober 2026 sampai data aktual terakhir (termasuk input manual Desember jika ada)
  const rentangUji = useMemo(() => {
    const dariHistori = m.baris.filter((b) => b.tgl >= '2026-10-01' && b.es != null)
    const dariInputManual = sisaPred
      .filter((d) => aktualDes[d.tgl] != null)
      .map((d) => ({ tgl: d.tgl, aktual: aktualDes[d.tgl], es: d.es, reg: d.reg }))
    return [...dariHistori, ...dariInputManual]
  }, [m.baris, sisaPred, aktualDes])

  const ukES = ukuran(rentangUji.map((b) => ({ aktual: b.aktual, pred: b.es })))
  const ukReg = ukuran(rentangUji.map((b) => ({ aktual: b.aktual, pred: b.reg })))
  const dekat = (k) => rentangUji.filter((b) => Math.abs(b.aktual - b[k]) <= AMBANG_DEKAT).length

  const esLebihBaik = ukES.mae <= ukReg.mae
  const modelTerbaik = esLebihBaik ? 'Exponential Smoothing' : 'Regresi Linear'
  const selisihMae = Math.abs(ukES.mae - ukReg.mae)

  // Total pengeluaran Desember = Aktual Desember yang sudah tercatat + Prediksi sisa tanggal Desember
  const aktualDesTercatat = sum(m.baris.filter((b) => b.tgl.startsWith('2026-12')).map((b) => b.aktual))
  const totalDesES = aktualDesTercatat + sum(sisaPred.map((d) => d.es))
  const totalDesReg = aktualDesTercatat + sum(sisaPred.map((d) => d.reg))

  const semuaBaris = [
    ...m.baris.filter((b) => b.es != null),
    ...sisaPred.map((d) => ({ tgl: d.tgl, aktual: aktualDes[d.tgl] ?? null, es: d.es, reg: d.reg, proyeksi: true })),
  ]

  const barisTabel =
    bulan === 'all'
      ? semuaBaris.filter((b) => b.tgl >= '2026-10-01')
      : semuaBaris.filter((b) => b.tgl.startsWith(bulan))

  const terisi = barisTabel.filter((b) => b.aktual != null)
  const tglAkhirEvaluasi = rentangUji.length > 0 ? rentangUji[rentangUji.length - 1].tgl : tglAkhirData

  return (
    <>
      <KepalaHalaman
        judul="Prediksi pengeluaran Desember 2026"
        sub={<>Dievaluasi dari <b>1 Okt 2026 – {tgl(tglAkhirEvaluasi)}</b> untuk memperkirakan sisa Desember (<b>{sisaPred.length} hari</b> tersisa)</>}
        aksi={<Lencana jenis="hijau">Model terbaik: {modelTerbaik}</Lencana>}
      />

      <Strip>
        <Angka
          label="Estimasi total Desember · Exponential Smoothing"
          ikon="prediksi"
          nilai={rp(totalDesES)}
          warna={WARNA.oranye}
          catatan={`Aktual ${rp(aktualDesTercatat)} + sisa ${sisaPred.length} hr (${rp(m.levelAkhir)}/hr)`}
        />
        <Angka
          label="Estimasi total Desember · Regresi Linear"
          ikon="prediksi"
          nilai={rp(totalDesReg)}
          warna={WARNA.biru}
          catatan={`Tren ${m.full.b < 0 ? 'turun' : 'naik'} ${rp(Math.abs(m.full.b))} per hari`}
        />
        <Angka
          label="Model yang disarankan untuk sisa Desember"
          ikon="info"
          nilai={modelTerbaik}
          warna={WARNA.hijau}
          catatan={`MAE terendah ${rp(Math.min(ukES.mae, ukReg.mae))}/hari, unggul ${rp(selisihMae)}`}
          kecil
        />
      </Strip>

      <div className="grid g2">
        <Kartu
          judul="Exponential Smoothing"
          sub="Level terakhir dipakai sebagai perkiraan harian"
          aksi={
            <label className="ctl">
              <span>α = {alpha.toFixed(2)}</span>
              <input type="range" min="0.1" max="0.9" step="0.05" value={alpha} onChange={(e) => setAlpha(+e.target.value)} aria-label="Nilai alpha" />
            </label>
          }
        >
          <LineChart
            x={x}
            garisVertikal={N - 1}
            label="Exponential Smoothing"
            seri={[
              { nama: 'Pengeluaran harian (asli)', warna: WARNA.oranye, nilai: aktualSeri, tebal: 1.6 },
              { nama: 'Prediksi Exponential Smoothing', warna: WARNA.navy, nilai: esSeri, tebal: 2.2 },
            ]}
          />
          <Catatan>
            Garis putus-putus menandai data terakhir (<b>{tgl(tglAkhirData)}</b>). Di sebelah kanannya adalah proyeksi sisa Desember.
          </Catatan>
        </Kartu>

        <Kartu judul="Regresi Linear" sub="Garis tren dari seluruh histori transaksi">
          <LineChart
            x={x}
            garisVertikal={N - 1}
            label="Regresi Linear"
            seri={[
              { nama: 'Pengeluaran harian (asli)', warna: WARNA.biru, nilai: aktualSeri, tebal: 1.6 },
              { nama: 'Prediksi Regresi Linear', warna: WARNA.navy, nilai: regSeri, tebal: 2.2 },
            ]}
          />
          <Catatan>
            Tren dihitung dari semua histori, lalu diproyeksikan untuk sisa hari Desember 2026.
          </Catatan>
        </Kartu>
      </div>

      <Kartu
        polos
        judul="Seberapa dekat prediksi dengan data asli"
        sub={`Evaluasi ${rentangUji.length} hari (1 Oktober – ${tgl(tglAkhirEvaluasi)}) untuk memilih model paling akurat`}
      >
        <div className="gulir">
          <table>
            <thead>
              <tr>
                <th>Metode</th>
                <th className="n">Selisih rata-rata/hari (MAE)</th>
                <th className="n">RMSE</th>
                <th className="n">Hari dekat (selisih ≤ {rp(AMBANG_DEKAT)})</th>
                <th className="n">Status</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td><b>Exponential Smoothing</b></td>
                <td className="n">{rp(ukES.mae)}</td>
                <td className="n">{rp(ukES.rmse)}</td>
                <td className="n">{dekat('es')} dari {rentangUji.length} hari</td>
                <td className="n"><Lencana jenis={esLebihBaik ? 'hijau' : 'abu'}>{esLebihBaik ? 'Terbaik' : 'Pembanding'}</Lencana></td>
              </tr>
              <tr>
                <td><b>Regresi Linear</b></td>
                <td className="n">{rp(ukReg.mae)}</td>
                <td className="n">{rp(ukReg.rmse)}</td>
                <td className="n">{dekat('reg')} dari {rentangUji.length} hari</td>
                <td className="n"><Lencana jenis={!esLebihBaik ? 'hijau' : 'abu'}>{!esLebihBaik ? 'Terbaik' : 'Pembanding'}</Lencana></td>
              </tr>
            </tbody>
          </table>
        </div>
        <Catatan>
          Dari <b>{rentangUji.length} hari</b> pengujian, <b>{modelTerbaik}</b> punya rata-rata kesalahan (MAE) terkecil, yaitu <b>{rp(Math.min(ukES.mae, ukReg.mae))}/hari</b>. Model ini paling disarankan untuk sisa Desember 2026.
        </Catatan>
      </Kartu>

      <Kartu
        polos
        judul="Prediksi vs pengeluaran asli per hari"
        sub="Isi kolom “Asli” pada tanggal Desember yang belum tercatat untuk memperbarui evaluasi akurasi."
        aksi={<PilihBulan value={bulan} onChange={setBulan} termasukDesember />}
      >
        {barisTabel.length === 0 ? (
          <Kosong judul="Belum ada data untuk bulan ini" teks="Pilih bulan lain atau impor data yang mencakup periode ini." />
        ) : (
          <div className="gulir tinggi">
            <table>
              <thead>
                <tr>
                  <th>Tanggal</th>
                  <th className="n">Asli</th>
                  <th className="n">Prediksi ES</th>
                  <th className="n">Selisih ES</th>
                  <th className="n">Prediksi regresi</th>
                  <th className="n">Selisih regresi</th>
                </tr>
              </thead>
              <tbody>
                {barisTabel.map((b) => (
                  <tr key={b.tgl}>
                    <td>
                      <span className="tx-ket">{tgl(b.tgl)}{b.proyeksi && <Lencana jenis="abu">prediksi</Lencana>}</span>
                    </td>
                    <td className="n">
                      {b.proyeksi ? (
                        <input
                          className="angka-in"
                          type="number"
                          min="0"
                          step="1000"
                          placeholder="isi"
                          aria-label={`Pengeluaran asli ${tgl(b.tgl)}`}
                          value={aktualDes[b.tgl] ?? ''}
                          onChange={(e) => {
                            const v = e.target.value
                            setAktualDes((s) => {
                              const n = { ...s }
                              if (v === '') delete n[b.tgl]
                              else n[b.tgl] = +v
                              return n
                            })
                          }}
                        />
                      ) : (
                        rp(b.aktual)
                      )}
                    </td>
                    <td className="n">{rp(b.es)}</td>
                    <Gap aktual={b.aktual} pred={b.es} />
                    <td className="n">{rp(b.reg)}</td>
                    <Gap aktual={b.aktual} pred={b.reg} />
                  </tr>
                ))}
              </tbody>
              {terisi.length > 0 && (
                <tfoot>
                  <tr>
                    <td>Total {terisi.length} hari</td>
                    <td className="n">{rp(sum(terisi.map((b) => b.aktual)))}</td>
                    <td className="n">{rp(sum(terisi.map((b) => b.es)))}</td>
                    <td className="n">{rp(sum(terisi.map((b) => b.aktual - b.es)))}</td>
                    <td className="n">{rp(sum(terisi.map((b) => b.reg)))}</td>
                    <td className="n">{rp(sum(terisi.map((b) => b.aktual - b.reg)))}</td>
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        )}
      </Kartu>
    </>
  )
}
