import React, { useEffect, useMemo, useState } from 'react';
import type { AlamatData } from '../types';
import {
  fetchDistricts,
  fetchProvinces,
  fetchRegencies,
  fetchVillages,
  matchWilayahByName,
  type WilayahItem,
} from '../lib/wilayah';

interface WilayahSelectorProps {
  value: AlamatData;
  onChange: (next: AlamatData) => void;
  idPrefix: string;
  streetLabel?: string;
  desaLabel?: string;
  requiredRegionLabels?: boolean;
  hideBottomFields?: boolean;
  regionErrors?: {
    provinsi?: string;
    kabupaten?: string;
    kecamatan?: string;
    desa?: string;
  };
}

export const WilayahSelector: React.FC<WilayahSelectorProps> = ({
  value,
  onChange,
  idPrefix,
  streetLabel = 'Alamat Jalan / Dusun',
  desaLabel = 'Desa / Kelurahan',
  requiredRegionLabels = false,
  hideBottomFields = false,
  regionErrors,
}) => {
  const [provinces, setProvinces] = useState<WilayahItem[]>([]);
  const [regencies, setRegencies] = useState<WilayahItem[]>([]);
  const [districts, setDistricts] = useState<WilayahItem[]>([]);
  const [villages, setVillages] = useState<WilayahItem[]>([]);
  const [villageQuery, setVillageQuery] = useState<string>('');
  const [manualFallback, setManualFallback] = useState<boolean>(false);
  const [apiError, setApiError] = useState<string>('');
  const [loadingLevel, setLoadingLevel] = useState<string>('');

  useEffect(() => {
    let active = true;
    setLoadingLevel('provinsi');
    fetchProvinces()
      .then((list) => {
        if (!active) return;
        setProvinces(list);
        setApiError('');
      })
      .catch(() => {
        if (!active) return;
        setApiError('Database wilayah Indonesia sedang tidak terjangkau. Anda dapat beralih ke mode isi manual.');
      })
      .finally(() => {
        if (active) setLoadingLevel('');
      });
    return () => {
      active = false;
    };
  }, []);

  // Otomatis cocokkan provinsi jika tersedia nama provinsi tanpa provinsiId
  useEffect(() => {
    if (!provinces.length || !value.provinsi || value.provinsiId) return;
    const matched = matchWilayahByName(provinces, value.provinsi);
    if (matched) {
      onChange({ ...value, provinsiId: matched.id, provinsi: matched.name });
    }
  }, [provinces, value, onChange]);

  useEffect(() => {
    if (!value.provinsiId) {
      setRegencies([]);
      return;
    }
    let active = true;
    setLoadingLevel('kabupaten');
    fetchRegencies(value.provinsiId)
      .then((list) => {
        if (!active) return;
        setRegencies(list);
      })
      .catch(() => {
        if (active) setRegencies([]);
      })
      .finally(() => {
        if (active) setLoadingLevel('');
      });
    return () => {
      active = false;
    };
  }, [value.provinsiId]);

  useEffect(() => {
    if (!regencies.length || !value.kabupaten || value.kabupatenId) return;
    const matched = matchWilayahByName(regencies, value.kabupaten);
    if (matched) {
      onChange({ ...value, kabupatenId: matched.id, kabupaten: matched.name });
    }
  }, [regencies, value, onChange]);

  useEffect(() => {
    if (!value.kabupatenId) {
      setDistricts([]);
      return;
    }
    let active = true;
    setLoadingLevel('kecamatan');
    fetchDistricts(value.kabupatenId)
      .then((list) => {
        if (!active) return;
        setDistricts(list);
      })
      .catch(() => {
        if (active) setDistricts([]);
      })
      .finally(() => {
        if (active) setLoadingLevel('');
      });
    return () => {
      active = false;
    };
  }, [value.kabupatenId]);

  useEffect(() => {
    if (!districts.length || !value.kecamatan || value.kecamatanId) return;
    const matched = matchWilayahByName(districts, value.kecamatan);
    if (matched) {
      onChange({ ...value, kecamatanId: matched.id, kecamatan: matched.name });
    }
  }, [districts, value, onChange]);

  useEffect(() => {
    if (!value.kecamatanId) {
      setVillages([]);
      return;
    }
    let active = true;
    setLoadingLevel('desa');
    fetchVillages(value.kecamatanId)
      .then((list) => {
        if (!active) return;
        setVillages(list);
      })
      .catch(() => {
        if (active) setVillages([]);
      })
      .finally(() => {
        if (active) setLoadingLevel('');
      });
    return () => {
      active = false;
    };
  }, [value.kecamatanId]);

  useEffect(() => {
    if (!villages.length || !value.desa || value.desaId) return;
    const matched = matchWilayahByName(villages, value.desa);
    if (matched) {
      onChange({ ...value, desaId: matched.id, desa: matched.name });
    }
  }, [villages, value, onChange]);

  const filteredVillages = useMemo(() => {
    const q = villageQuery.trim().toLowerCase();
    if (!q) return villages;
    return villages.filter((v) => v.name.toLowerCase().includes(q));
  }, [villages, villageQuery]);

  const inputClass =
    'mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#16a34a] focus:outline-none focus:ring-2 focus:ring-[#16a34a]/20 disabled:bg-slate-100 disabled:text-slate-500';

  return (
    <div className="space-y-4">
      {apiError && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
          <span>{apiError}</span>
          <button
            type="button"
            onClick={() => setManualFallback((prev) => !prev)}
            className="font-semibold underline whitespace-nowrap shrink-0"
          >
            {manualFallback ? 'Coba Dropdown API' : 'Isi Manual'}
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor={`${idPrefix}-provinsi`} className="block text-xs font-medium text-slate-700">
            Provinsi {requiredRegionLabels && <span className="text-rose-600">*</span>}{' '}
            {loadingLevel === 'provinsi' ? '(memuat...)' : ''}
          </label>
          {!manualFallback ? (
            <select
              id={`${idPrefix}-provinsi`}
              value={value.provinsiId || ''}
              onChange={(e) => {
                const selected = provinces.find((p) => p.id === e.target.value);
                setVillageQuery('');
                onChange({
                  ...value,
                  provinsiId: selected?.id || '',
                  provinsi: selected?.name || '',
                  kabupatenId: '',
                  kabupaten: '',
                  kecamatanId: '',
                  kecamatan: '',
                  desaId: '',
                  desa: '',
                });
              }}
              className={inputClass}
            >
              <option value="">
                {provinces.length > 0 ? '-- Pilih Provinsi --' : 'Memuat daftar provinsi Indonesia...'}
              </option>
              {provinces.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          ) : (
            <input
              id={`${idPrefix}-provinsi`}
              type="text"
              value={value.provinsi}
              onChange={(e) => onChange({ ...value, provinsi: e.target.value })}
              placeholder="Contoh: JAWA TENGAH"
              className={inputClass}
            />
          )}
          {regionErrors?.provinsi && (
            <p className="mt-1 text-[11px] font-medium text-rose-600">{regionErrors.provinsi}</p>
          )}
        </div>

        <div>
          <label htmlFor={`${idPrefix}-kabupaten`} className="block text-xs font-medium text-slate-700">
            Kabupaten / Kota {requiredRegionLabels && <span className="text-rose-600">*</span>}{' '}
            {loadingLevel === 'kabupaten' ? '(memuat...)' : ''}
          </label>
          {!manualFallback ? (
            <select
              id={`${idPrefix}-kabupaten`}
              disabled={!value.provinsiId && regencies.length === 0}
              value={value.kabupatenId || ''}
              onChange={(e) => {
                const selected = regencies.find((r) => r.id === e.target.value);
                setVillageQuery('');
                onChange({
                  ...value,
                  kabupatenId: selected?.id || '',
                  kabupaten: selected?.name || '',
                  kecamatanId: '',
                  kecamatan: '',
                  desaId: '',
                  desa: '',
                });
              }}
              className={inputClass}
            >
              <option value="">
                {!value.provinsiId
                  ? '-- Pilih Provinsi terlebih dahulu --'
                  : loadingLevel === 'kabupaten'
                    ? 'Memuat kabupaten/kota...'
                    : '-- Pilih Kabupaten/Kota --'}
              </option>
              {regencies.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </select>
          ) : (
            <input
              id={`${idPrefix}-kabupaten`}
              type="text"
              value={value.kabupaten}
              onChange={(e) => onChange({ ...value, kabupaten: e.target.value })}
              placeholder="Contoh: KABUPATEN PEMALANG"
              className={inputClass}
            />
          )}
          {regionErrors?.kabupaten && (
            <p className="mt-1 text-[11px] font-medium text-rose-600">{regionErrors.kabupaten}</p>
          )}
        </div>

        <div>
          <label htmlFor={`${idPrefix}-kecamatan`} className="block text-xs font-medium text-slate-700">
            Kecamatan {requiredRegionLabels && <span className="text-rose-600">*</span>}{' '}
            {loadingLevel === 'kecamatan' ? '(memuat...)' : ''}
          </label>
          {!manualFallback ? (
            <select
              id={`${idPrefix}-kecamatan`}
              disabled={!value.kabupatenId && districts.length === 0}
              value={value.kecamatanId || ''}
              onChange={(e) => {
                const selected = districts.find((d) => d.id === e.target.value);
                setVillageQuery('');
                onChange({
                  ...value,
                  kecamatanId: selected?.id || '',
                  kecamatan: selected?.name || '',
                  desaId: '',
                  desa: '',
                });
              }}
              className={inputClass}
            >
              <option value="">
                {!value.kabupatenId
                  ? '-- Pilih Kabupaten/Kota terlebih dahulu --'
                  : loadingLevel === 'kecamatan'
                    ? 'Memuat kecamatan...'
                    : '-- Pilih Kecamatan --'}
              </option>
              {districts.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
          ) : (
            <input
              id={`${idPrefix}-kecamatan`}
              type="text"
              value={value.kecamatan}
              onChange={(e) => onChange({ ...value, kecamatan: e.target.value })}
              placeholder="Contoh: PETARUKAN"
              className={inputClass}
            />
          )}
          {regionErrors?.kecamatan && (
            <p className="mt-1 text-[11px] font-medium text-rose-600">{regionErrors.kecamatan}</p>
          )}
        </div>

        <div>
          <label htmlFor={`${idPrefix}-desa`} className="block text-xs font-medium text-slate-700">
            {desaLabel} {requiredRegionLabels && <span className="text-rose-600">*</span>}{' '}
            {loadingLevel === 'desa' ? '(memuat...)' : ''}
          </label>
          {!manualFallback ? (
            <div className="space-y-1.5">
              {villages.length > 8 && (
                <input
                  type="search"
                  aria-label="Saring nama desa atau kelurahan"
                  value={villageQuery}
                  onChange={(e) => setVillageQuery(e.target.value)}
                  placeholder="Saring nama desa di kecamatan ini..."
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs text-slate-800 focus:border-[#16a34a] focus:outline-none"
                />
              )}
              <select
                id={`${idPrefix}-desa`}
                disabled={!value.kecamatanId && villages.length === 0}
                value={value.desaId || ''}
                onChange={(e) => {
                  const selected = villages.find((v) => v.id === e.target.value);
                  onChange({
                    ...value,
                    desaId: selected?.id || '',
                    desa: selected?.name || '',
                  });
                }}
                className={inputClass}
              >
                <option value="">
                  {!value.kecamatanId
                    ? '-- Pilih Kecamatan terlebih dahulu --'
                    : loadingLevel === 'desa'
                      ? 'Memuat daftar desa/kelurahan...'
                      : `-- Pilih Desa/Kelurahan (${filteredVillages.length}) --`}
                </option>
                {filteredVillages.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.name}
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <input
              id={`${idPrefix}-desa`}
              type="text"
              value={value.desa}
              onChange={(e) => onChange({ ...value, desa: e.target.value })}
              placeholder="Contoh: KLAREYAN"
              className={inputClass}
            />
          )}
          {regionErrors?.desa && (
            <p className="mt-1 text-[11px] font-medium text-rose-600">{regionErrors.desa}</p>
          )}
        </div>
      </div>

      {!hideBottomFields && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-6">
          <div className="sm:col-span-2 lg:col-span-3">
            <label htmlFor={`${idPrefix}-jalan`} className="block text-xs font-medium text-slate-700">
              {streetLabel}
            </label>
            <input
              id={`${idPrefix}-jalan`}
              type="text"
              value={value.jalan}
              onChange={(e) => onChange({ ...value, jalan: e.target.value })}
              placeholder="Dusun / Nama Jalan"
              className={inputClass}
            />
          </div>
          <div>
            <label htmlFor={`${idPrefix}-rt`} className="block text-xs font-medium text-slate-700">
              RT
            </label>
            <input
              id={`${idPrefix}-rt`}
              type="text"
              value={value.rt}
              onChange={(e) => onChange({ ...value, rt: e.target.value })}
              placeholder="001"
              className={inputClass}
            />
          </div>
          <div>
            <label htmlFor={`${idPrefix}-rw`} className="block text-xs font-medium text-slate-700">
              RW
            </label>
            <input
              id={`${idPrefix}-rw`}
              type="text"
              value={value.rw}
              onChange={(e) => onChange({ ...value, rw: e.target.value })}
              placeholder="002"
              className={inputClass}
            />
          </div>
          <div>
            <label htmlFor={`${idPrefix}-kodepos`} className="block text-xs font-medium text-slate-700">
              Kode Pos
            </label>
            <input
              id={`${idPrefix}-kodepos`}
              type="text"
              value={value.kodePos}
              onChange={(e) => onChange({ ...value, kodePos: e.target.value })}
              placeholder="52362"
              className={inputClass}
            />
          </div>
        </div>
      )}
    </div>
  );
};
