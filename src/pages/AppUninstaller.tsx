import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Trash2,
  PackageX,
  RefreshCw,
  Search,
  Shield,
  FolderOpen,
  AlertTriangle,
  X,
  HardDrive,
} from 'lucide-react';
import { ForceRemovePreview, InstalledProgramItem } from '../types/behvio';
import { LangCode, tx } from '../i18n/translations';
import { pageCache } from '../utils/pageCache';

interface AppUninstallerProps {
  lang: LangCode;
  onNotify: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

export const AppUninstaller: React.FC<AppUninstallerProps> = ({ lang, onNotify }) => {
  const [programs, setPrograms] = useState<InstalledProgramItem[]>(
    () => pageCache.uninstallerPrograms || []
  );
  const [loading, setLoading] = useState(() => !pageCache.uninstallerPrograms);
  const [query, setQuery] = useState('');
  const [sortBy, setSortBy] = useState<'size' | 'name'>('size');
  const [preview, setPreview] = useState<ForceRemovePreview | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [executingForce, setExecutingForce] = useState(false);

  const loadPrograms = async () => {
    setLoading(true);
    try {
      const list = await window.behvio.uninstaller.list();
      pageCache.uninstallerPrograms = list;
      setPrograms(list);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!pageCache.uninstallerPrograms) {
      loadPrograms();
    }
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = programs.filter(
      (p) => p.name.toLowerCase().includes(q) || p.publisher.toLowerCase().includes(q)
    );
    return [...list].sort((a, b) =>
      sortBy === 'size'
        ? b.sizeMB - a.sizeMB || a.name.localeCompare(b.name)
        : a.name.localeCompare(b.name)
    );
  }, [programs, query, sortBy]);

  const handleStandardUninstall = async (prog: InstalledProgramItem) => {
    const res = await window.behvio.uninstaller.standard(prog);
    onNotify(res.message, res.ok ? 'info' : 'error');
  };

  const handleOpenForcePreview = async (prog: InstalledProgramItem) => {
    setPreviewLoading(true);
    try {
      const data = await window.behvio.uninstaller.previewForce(prog);
      setPreview(data);
    } finally {
      setPreviewLoading(false);
    }
  };

  const handleExecuteForceRemove = async () => {
    if (!preview) return;
    setExecutingForce(true);
    try {
      const res = await window.behvio.uninstaller.executeForce(preview);
      onNotify(res.message, res.ok ? 'success' : 'error');
      setPreview(null);
      if (res.ok) await loadPrograms();
    } finally {
      setExecutingForce(false);
    }
  };

  return (
    <div className="space-y-5 pb-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-black text-white flex items-center gap-2.5">
            <PackageX className="w-5 h-5 text-rose-400" />
            {tx(lang, {
              tr: 'Uygulama Kaldırıcı & Zorla Kaldır',
              en: 'App Uninstaller & Force Remove',
              de: 'App-Deinstaller & Tiefenentfernung',
              es: 'Desinstalador y Eliminación Forzada',
              ru: 'Удаление программ и Принудительная очистка',
            })}
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            {tx(lang, {
              tr: 'İnatçı programların çalışan süreçlerini durdurur, artık klasörlerini ve kayıt defterini temizler',
              en: 'Stops running processes of stubborn apps, cleans leftover folders, and removes registry keys',
              de: 'Beendet laufende Prozesse, löscht Restordner und bereinigt die Windows-Registry',
              es: 'Detiene procesos activos, elimina carpetas residuales y limpia el registro de Windows',
              ru: 'Завершает процессы программ, удаляет остаточные папки и очищает реестр Windows',
            })}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={tx(lang, {
                tr: 'Program veya yayıncı ara...',
                en: 'Search app or publisher...',
                de: 'Programm oder Herausgeber suchen...',
                es: 'Buscar programa o editor...',
                ru: 'Поиск программы или издателя...',
              })}
              className="pl-8 pr-3 py-2 rounded-xl text-xs bg-white/[0.05] border border-white/[0.08] text-white placeholder:text-slate-500 focus:outline-none focus:border-rose-500/50 w-56"
            />
          </div>
          <button
            onClick={() => setSortBy((s) => (s === 'size' ? 'name' : 'size'))}
            className="px-3 py-2 rounded-xl text-xs font-bold bg-white/[0.05] hover:bg-white/[0.1] text-slate-200 border border-white/[0.08] transition cursor-pointer"
          >
            {tx(lang, {
              tr: `Sırala: ${sortBy === 'size' ? 'Boyut' : 'İsim'}`,
              en: `Sort: ${sortBy === 'size' ? 'Size' : 'Name'}`,
              de: `Sortieren: ${sortBy === 'size' ? 'Größe' : 'Name'}`,
              es: `Ordenar: ${sortBy === 'size' ? 'Tamaño' : 'Nombre'}`,
              ru: `Сорт.: ${sortBy === 'size' ? 'Размер' : 'Имя'}`,
            })}
          </button>
          <button
            onClick={loadPrograms}
            disabled={loading}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-rose-500/20 hover:bg-rose-500/30 text-rose-200 border border-rose-500/30 transition cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>
              {tx(lang, {
                tr: 'Yenile',
                en: 'Refresh',
                de: 'Aktualisieren',
                es: 'Actualizar',
                ru: 'Обновить',
              })}
            </span>
          </button>
        </div>
      </div>

      {/* Safety Notice */}
      <div className="rounded-2xl p-3.5 bg-white/[0.03] border border-white/[0.08] flex items-center gap-3 text-xs text-slate-300">
        <Shield className="w-4 h-4 text-emerald-400 shrink-0" />
        <span>
          {tx(lang, {
            tr: 'Sistem Koruma Kalkanı: Kritik Windows, Visual C++, .NET ve ekran kartı sürücüleri kazara silinmeye karşı korumalıdır.',
            en: 'System Protection Shield: Critical Windows, Visual C++, .NET, and GPU drivers are protected against accidental removal.',
            de: 'Systemschutzschild: Wichtige Windows-, Visual C++-, .NET- und GPU-Treiber sind vor versehentlichem Löschen geschützt.',
            es: 'Escudo del Sistema: Los controladores críticos de Windows, Visual C++, .NET y GPU están protegidos.',
            ru: 'Защита системы: Важные компоненты Windows, Visual C++, .NET и драйверы GPU защищены от удаления.',
          })}
        </span>
      </div>

      {/* Programs List */}
      <div className="glass-card rounded-2xl overflow-hidden">
        <div className="px-4 py-3 border-b border-white/[0.07] flex items-center justify-between text-[11px] font-bold text-slate-400 uppercase tracking-wider">
          <span>
            {tx(lang, {
              tr: `Kurulu Programlar (${filtered.length})`,
              en: `Installed Programs (${filtered.length})`,
              de: `Installierte Programme (${filtered.length})`,
              es: `Programas Instalados (${filtered.length})`,
              ru: `Установленные программы (${filtered.length})`,
            })}
          </span>
          <span>
            {tx(lang, {
              tr: 'İşlemler',
              en: 'Actions',
              de: 'Aktionen',
              es: 'Acciones',
              ru: 'Действия',
            })}
          </span>
        </div>

        {loading ? (
          <div className="p-10 text-center text-xs text-slate-400">
            {tx(lang, {
              tr: 'Kurulu programlar taranıyor...',
              en: 'Scanning installed programs...',
              de: 'Installierte Programme werden gescannt...',
              es: 'Escaneando programas instalados...',
              ru: 'Сканирование установленных программ...',
            })}
          </div>
        ) : (
          <div className="divide-y divide-white/[0.05] max-h-[540px] overflow-y-auto">
            {filtered.map((prog) => (
              <div
                key={prog.id}
                className="px-4 py-3 flex flex-wrap items-center justify-between gap-3 hover:bg-white/[0.025] transition"
              >
                <div className="min-w-[240px] flex-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs font-bold text-white">{prog.name}</span>
                    {prog.version && (
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-white/[0.06] text-slate-400">
                        v{prog.version}
                      </span>
                    )}
                    {prog.sizeMB > 0 && (
                      <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-violet-500/15 text-violet-300 tabular-nums">
                        {prog.sizeMB >= 1024
                          ? `${(prog.sizeMB / 1024).toFixed(2)} GB`
                          : `${prog.sizeMB} MB`}
                      </span>
                    )}
                    {prog.isSystemProtected && (
                      <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300">
                        {tx(lang, {
                          tr: 'Sistem Korumalı',
                          en: 'Protected',
                          de: 'Geschützt',
                          es: 'Protegido',
                          ru: 'Защищено',
                        })}
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5 truncate max-w-xl">
                    {prog.publisher ||
                      tx(lang, {
                        tr: 'Bilinmeyen Yayıncı',
                        en: 'Unknown Publisher',
                        de: 'Unbekannter Herausgeber',
                        es: 'Editor Desconocido',
                        ru: 'Неизвестный издатель',
                      })}
                    {prog.installLocation ? ` • ${prog.installLocation}` : ''}
                  </div>
                </div>

                <div className="flex items-center gap-1.5">
                  {prog.installLocation && (
                    <button
                      onClick={() => window.behvio.shell.openPath(prog.installLocation)}
                      title={tx(lang, {
                        tr: 'Klasörü Aç',
                        en: 'Open Folder',
                        de: 'Ordner öffnen',
                        es: 'Abrir Carpeta',
                        ru: 'Открыть папку',
                      })}
                      className="p-2 rounded-lg bg-white/[0.05] hover:bg-white/[0.1] text-slate-300 border border-white/[0.08] cursor-pointer"
                    >
                      <FolderOpen className="w-3.5 h-3.5" />
                    </button>
                  )}

                  <button
                    onClick={() => handleStandardUninstall(prog)}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-bold bg-white/[0.06] hover:bg-white/[0.12] text-slate-200 border border-white/[0.08] transition cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>
                      {tx(lang, {
                        tr: 'Kaldır',
                        en: 'Uninstall',
                        de: 'Deinstallieren',
                        es: 'Desinstalar',
                        ru: 'Удалить',
                      })}
                    </span>
                  </button>

                  <button
                    onClick={() => handleOpenForcePreview(prog)}
                    disabled={previewLoading || prog.isSystemProtected}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-bold bg-rose-500/18 hover:bg-rose-500/30 text-rose-200 border border-rose-500/35 transition cursor-pointer disabled:opacity-35"
                  >
                    <PackageX className="w-3.5 h-3.5" />
                    <span>
                      {tx(lang, {
                        tr: 'Zorla Kaldır',
                        en: 'Force Remove',
                        de: 'Erzwingen',
                        es: 'Forzar Borrado',
                        ru: 'Принудительно',
                      })}
                    </span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Force Remove Safety Preview Modal */}
      <AnimatePresence>
        {preview && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setPreview(null)}
            className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-5"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 14 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 10 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-xl rounded-3xl bg-[#0d111d] border border-rose-500/35 shadow-2xl p-6 space-y-4"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-10 h-10 rounded-xl bg-rose-500/20 border border-rose-500/35 flex items-center justify-center">
                    <PackageX className="w-5 h-5 text-rose-400" />
                  </div>
                  <div>
                    <h3 className="text-base font-black text-white">
                      {tx(lang, {
                        tr: 'Derin Kaldırma Önizlemesi',
                        en: 'Deep Force Remove Preview',
                        de: 'Tiefenentfernung Vorschau',
                        es: 'Vista Previa de Borrado Profundo',
                        ru: 'Предпросмотр глубокого удаления',
                      })}
                    </h3>
                    <div className="text-xs text-rose-300 font-semibold">{preview.programName}</div>
                  </div>
                </div>
                <button
                  onClick={() => setPreview(null)}
                  className="w-8 h-8 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] flex items-center justify-center text-slate-300 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {preview.blockedReason ? (
                <div className="p-4 rounded-xl bg-amber-500/15 border border-amber-500/30 text-xs text-amber-200 flex items-center gap-2.5">
                  <AlertTriangle className="w-5 h-5 shrink-0" />
                  <span>{preview.blockedReason}</span>
                </div>
              ) : (
                <>
                  <div className="space-y-3 max-h-72 overflow-y-auto pr-1">
                    <div className="p-3.5 rounded-xl bg-black/35 border border-white/[0.07]">
                      <div className="text-[11px] font-bold text-slate-300 mb-1.5">
                        {tx(lang, {
                          tr: `Durdurulacak Çalışan Süreçler (${preview.runningProcesses.length})`,
                          en: `Running Processes to Stop (${preview.runningProcesses.length})`,
                          de: `Zu beendende Prozesse (${preview.runningProcesses.length})`,
                          es: `Procesos a Detener (${preview.runningProcesses.length})`,
                          ru: `Активные процессы (${preview.runningProcesses.length})`,
                        })}
                      </div>
                      {preview.runningProcesses.length === 0 ? (
                        <div className="text-[11px] text-slate-500">
                          {tx(lang, {
                            tr: 'Arka planda çalışan süreç yok.',
                            en: 'No running background processes.',
                            de: 'Keine laufenden Hintergrundprozesse.',
                            es: 'No hay procesos activos.',
                            ru: 'Нет запущенных процессов.',
                          })}
                        </div>
                      ) : (
                        <div className="flex flex-wrap gap-1.5">
                          {preview.runningProcesses.map((p) => (
                            <span
                              key={p.pid}
                              className="text-[10px] font-mono px-2 py-0.5 rounded bg-rose-500/20 text-rose-200"
                            >
                              {p.name}.exe (PID {p.pid})
                            </span>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="p-3.5 rounded-xl bg-black/35 border border-white/[0.07]">
                      <div className="flex items-center justify-between text-[11px] font-bold text-slate-300 mb-1.5">
                        <span>
                          {tx(lang, {
                            tr: `Silinecek Klasör & Artıklar (${preview.leftoverPaths.length})`,
                            en: `Leftover Folders (${preview.leftoverPaths.length})`,
                            de: `Zu löschende Restordner (${preview.leftoverPaths.length})`,
                            es: `Carpetas Residuales (${preview.leftoverPaths.length})`,
                            ru: `Остаточные папки (${preview.leftoverPaths.length})`,
                          })}
                        </span>
                        <span className="text-emerald-300 flex items-center gap-1">
                          <HardDrive className="w-3 h-3" /> +{preview.totalReclaimMB} MB
                        </span>
                      </div>
                      {preview.leftoverPaths.length === 0 ? (
                        <div className="text-[11px] text-slate-500">
                          {tx(lang, {
                            tr: 'Diskte eşleşen klasör yok — kayıt defteri girdisi temizlenecek.',
                            en: 'No leftover folders on disk — registry entry will be cleaned.',
                            de: 'Keine Ordner auf der Festplatte — Registry-Eintrag wird bereinigt.',
                            es: 'Sin carpetas residuales — se limpiará la entrada del registro.',
                            ru: 'Папки не найдены — будет очищена запись реестра.',
                          })}
                        </div>
                      ) : (
                        <div className="space-y-1">
                          {preview.leftoverPaths.map((lp) => (
                            <div
                              key={lp.path}
                              className="text-[11px] font-mono text-slate-300 flex items-center justify-between gap-2"
                            >
                              <span className="truncate">{lp.path}</span>
                              <span className="text-amber-300 shrink-0">{lp.sizeMB} MB</span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="p-3 rounded-xl bg-black/35 border border-white/[0.07] text-[10px] font-mono text-slate-400 break-all">
                      Registry: {preview.registryPath}
                    </div>
                  </div>

                  <div className="flex items-center justify-end gap-2 pt-2 border-t border-white/[0.07]">
                    <button
                      onClick={() => setPreview(null)}
                      className="px-4 py-2 rounded-xl text-xs font-bold bg-white/[0.06] hover:bg-white/[0.12] text-slate-200 cursor-pointer"
                    >
                      {tx(lang, {
                        tr: 'Vazgeç',
                        en: 'Cancel',
                        de: 'Abbrechen',
                        es: 'Cancelar',
                        ru: 'Отмена',
                      })}
                    </button>
                    <button
                      onClick={handleExecuteForceRemove}
                      disabled={executingForce}
                      className="px-4 py-2 rounded-xl text-xs font-bold bg-gradient-to-r from-rose-600 to-red-600 hover:from-rose-500 hover:to-red-500 text-white shadow-lg shadow-rose-600/25 cursor-pointer disabled:opacity-40"
                    >
                      {executingForce
                        ? '...'
                        : tx(lang, {
                            tr: 'Onayla ve Zorla Kaldır',
                            en: 'Confirm & Force Remove',
                            de: 'Bestätigen & Entfernen',
                            es: 'Confirmar y Eliminar',
                            ru: 'Подтвердить и удалить',
                          })}
                    </button>
                  </div>
                </>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
