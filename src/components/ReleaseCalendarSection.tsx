import React, { useEffect, useMemo, useState } from 'react';
import {
  Calendar,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Gamepad2,
  RefreshCw,
  Search,
  X
} from 'lucide-react';
import { useGame } from '../context/GameContext';

export interface UpcomingReleaseItem {
  id: string;
  title: string;
  isoDate: string | null;
  monthKey: string | null;
  dateLabel: string;
  isExactDate: boolean;
  platforms: string[];
  genres: string[];
  summary: string;
  developer: string;
  publisher: string;
  coverUrl: string;
  sourceUrl: string;
  sources: string[];
  catalogGameId?: string;
  catalogSlug?: string;
}

type PlatformFilter = 'all' | 'pc' | 'playstation' | 'nintendo' | 'xbox';
type CalendarTab = 'dated' | 'tba';

const WEEKDAYS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
const MONTH_NAMES_PT = [
  'Janeiro',
  'Fevereiro',
  'Março',
  'Abril',
  'Maio',
  'Junho',
  'Julho',
  'Agosto',
  'Setembro',
  'Outubro',
  'Novembro',
  'Dezembro'
];

const WEEKDAY_NAMES_PT = [
  'Domingo',
  'Segunda-feira',
  'Terça-feira',
  'Quarta-feira',
  'Quinta-feira',
  'Sexta-feira',
  'Sábado'
];

function formatMonthLabel(monthKey: string): string {
  const [y, m] = monthKey.split('-').map(Number);
  if (!y || !m) return monthKey;
  return `${MONTH_NAMES_PT[m - 1] || ''} ${y}`;
}

function formatDayHeading(isoDate: string): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  if (!y || !m || !d) return isoDate;
  const dt = new Date(Date.UTC(y, m - 1, d));
  const wd = WEEKDAY_NAMES_PT[dt.getUTCDay()] || '';
  const monthName = MONTH_NAMES_PT[m - 1] || '';
  return `${String(d).padStart(2, '0')} de ${monthName} de ${y} · ${wd}`;
}

function matchesPlatformFilter(platforms: string[], filter: PlatformFilter): boolean {
  if (filter === 'all') return true;
  const low = platforms.map(p => p.toLowerCase());
  if (filter === 'pc') return low.some(p => p === 'pc' || p === 'mac' || p === 'linux');
  if (filter === 'playstation') return low.some(p => p.includes('ps'));
  if (filter === 'nintendo') return low.some(p => p.includes('switch'));
  if (filter === 'xbox') return low.some(p => p.includes('xbox'));
  return true;
}

export const ReleaseCalendarSection: React.FC = () => {
  const { games, setActiveGame, setFilters, setIsGameRequestOpen } = useGame();

  const [items, setItems] = useState<UpcomingReleaseItem[]>([]);
  const [sourcesActive, setSourcesActive] = useState<string[]>([]);
  const [updatedAt, setUpdatedAt] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const [isExpanded, setIsExpanded] = useState<boolean>(false);

  const [activeTab, setActiveTab] = useState<CalendarTab>('dated');
  const [platformFilter, setPlatformFilter] = useState<PlatformFilter>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedMonth, setSelectedMonth] = useState<string>(() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  });
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [brokenImages, setBrokenImages] = useState<Record<string, boolean>>({});

  const loadReleases = async (forceRefresh = false) => {
    if (forceRefresh) setRefreshing(true);
    else setLoading(true);
    setError(null);

    try {
      const res = await fetch(
        forceRefresh ? '/api/upcoming-releases?refresh=1' : '/api/upcoming-releases'
      );
      if (!res.ok) {
        throw new Error(`Falha ao carregar lançamentos (${res.status})`);
      }
      const data = await res.json();
      const loadedItems: UpcomingReleaseItem[] = Array.isArray(data?.items) ? data.items : [];
      setItems(loadedItems);
      setSourcesActive(Array.isArray(data?.sourcesActive) ? data.sourcesActive : []);
      setUpdatedAt(String(data?.updatedAt || ''));

      // Ensure selectedMonth points to a month that actually has releases if current month has none
      const months = [...new Set(loadedItems.map(i => i.monthKey).filter(Boolean) as string[])].sort();
      if (months.length > 0 && !months.includes(selectedMonth)) {
        setSelectedMonth(months[0]);
      }
    } catch (err: any) {
      setError(err?.message || 'Não foi possível carregar o calendário de lançamentos.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    loadReleases(false);
    // Automatic background refresh every 60 minutes while tab remains open
    const timer = setInterval(() => {
      loadReleases(false);
    }, 60 * 60 * 1000);

    const handleOpenCalendar = () => setIsExpanded(true);
    window.addEventListener('vortex:open-release-calendar', handleOpenCalendar);

    return () => {
      clearInterval(timer);
      window.removeEventListener('vortex:open-release-calendar', handleOpenCalendar);
    };
  }, []);

  const toggleExpanded = () => {
    setIsExpanded(prev => !prev);
  };

  // Apply platform + search filter across all items
  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return items.filter(item => {
      if (!matchesPlatformFilter(item.platforms, platformFilter)) return false;
      if (q) {
        const hay = `${item.title} ${item.genres.join(' ')} ${item.publisher} ${item.developer} ${item.platforms.join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [items, platformFilter, searchQuery]);

  // Available months with exact or month-level items
  const availableMonths = useMemo(() => {
    const set = new Set<string>();
    for (const item of filteredItems) {
      if (item.monthKey) set.add(item.monthKey);
    }
    const list = [...set].sort();
    if (list.length === 0) {
      return [selectedMonth];
    }
    return list;
  }, [filteredItems, selectedMonth]);

  // Keep selectedMonth valid when platform filter changes
  useEffect(() => {
    if (availableMonths.length > 0 && !availableMonths.includes(selectedMonth)) {
      setSelectedMonth(availableMonths[0]);
      setSelectedDate(null);
    }
  }, [availableMonths, selectedMonth]);

  // Map day ISO -> releases count & items for the active month
  const dayCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const item of filteredItems) {
      if (item.isoDate && item.isoDate.startsWith(selectedMonth)) {
        counts.set(item.isoDate, (counts.get(item.isoDate) || 0) + 1);
      }
    }
    return counts;
  }, [filteredItems, selectedMonth]);

  // Calendar grid cells for selectedMonth
  const calendarCells = useMemo(() => {
    const [year, month] = selectedMonth.split('-').map(Number);
    if (!year || !month) return [];
    const firstWeekday = new Date(Date.UTC(year, month - 1, 1)).getUTCDay();
    const totalDays = new Date(Date.UTC(year, month, 0)).getUTCDate();

    const cells: Array<{ day: number | null; iso: string | null }> = [];
    for (let i = 0; i < firstWeekday; i++) {
      cells.push({ day: null, iso: null });
    }
    for (let d = 1; d <= totalDays; d++) {
      const iso = `${year}-${String(month).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      cells.push({ day: d, iso });
    }
    while (cells.length % 7 !== 0) {
      cells.push({ day: null, iso: null });
    }
    return cells;
  }, [selectedMonth]);

  const todayIso = useMemo(() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  }, []);

  // Visible schedule list on the right pane
  const scheduleGroups = useMemo(() => {
    if (activeTab === 'tba') {
      const approx = filteredItems.filter(i => !i.isoDate);
      const map = new Map<string, UpcomingReleaseItem[]>();
      for (const item of approx) {
        const key = item.dateLabel || 'Em breve';
        const arr = map.get(key) || [];
        arr.push(item);
        map.set(key, arr);
      }
      return [...map.entries()].map(([label, entries]) => ({ key: label, heading: label, entries }));
    }

    const dated = filteredItems.filter(i => {
      if (!i.isoDate) return false;
      if (selectedDate) return i.isoDate === selectedDate;
      return i.isoDate.startsWith(selectedMonth);
    });

    const map = new Map<string, UpcomingReleaseItem[]>();
    for (const item of dated) {
      const k = item.isoDate!;
      const arr = map.get(k) || [];
      arr.push(item);
      map.set(k, arr);
    }

    return [...map.entries()].map(([iso, entries]) => ({
      key: iso,
      heading: formatDayHeading(iso),
      entries
    }));
  }, [activeTab, filteredItems, selectedDate, selectedMonth]);

  const monthIdx = availableMonths.indexOf(selectedMonth);
  const canPrevMonth = monthIdx > 0;
  const canNextMonth = monthIdx >= 0 && monthIdx < availableMonths.length - 1;

  const updatedLabel = useMemo(() => {
    if (!updatedAt) return '';
    try {
      const d = new Date(updatedAt);
      return d.toLocaleString('pt-BR', {
        day: '2-digit',
        month: '2-digit',
        hour: '2-digit',
        minute: '2-digit'
      });
    } catch {
      return '';
    }
  }, [updatedAt]);

  const handleOpenCatalogOrRequest = (item: UpcomingReleaseItem) => {
    if (item.catalogGameId) {
      const found = games.find(g => g.id === item.catalogGameId);
      if (found) {
        window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
        setActiveGame(found);
        return;
      }
      setFilters(prev => ({ ...prev, search: item.title }));
      document.getElementById('catalogo-section')?.scrollIntoView({ behavior: 'smooth' });
      return;
    }
    setIsGameRequestOpen(true);
  };

  const monthTotalCount = useMemo(() => {
    let total = 0;
    for (const c of dayCounts.values()) total += c;
    return total;
  }, [dayCounts]);

  const tbaCount = useMemo(() => filteredItems.filter(i => !i.isoDate).length, [filteredItems]);

  return (
    <section
      id="calendario-lancamentos"
      aria-label="Calendário de Lançamentos"
      className="w-full mb-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/95 overflow-hidden transition-colors"
    >
      {/* Top Header Bar (always starts closed; opens only via the "Abrir Calendário" button) */}
      <div
        className={`px-4 sm:px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 transition-colors ${
          isExpanded ? 'border-b border-slate-200 dark:border-slate-800' : ''
        }`}
      >
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-lg bg-cyan-500/10 text-cyan-600 dark:text-cyan-400 flex items-center justify-center shrink-0">
            <Calendar className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white leading-tight truncate">
              Calendário de Lançamentos
            </h2>
            <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 tabular-nums mt-0.5">
              <span>{items.length} lançamentos monitorados</span>
              {sourcesActive.length > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>Fontes: {sourcesActive.join(' / ')}</span>
                </>
              )}
              {updatedLabel && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>Atualizado {updatedLabel}</span>
                </>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {isExpanded && (
            <button
              type="button"
              onClick={() => loadReleases(true)}
              disabled={refreshing || loading}
              className="px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 transition-colors cursor-pointer flex items-center gap-1.5 whitespace-nowrap shrink-0 disabled:opacity-50"
              title="Sincronizar calendário agora"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
              <span>{refreshing ? 'Atualizando...' : 'Atualizar'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={toggleExpanded}
            aria-expanded={isExpanded}
            className={`px-3.5 py-2 rounded-lg text-xs font-bold transition-colors cursor-pointer flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
              isExpanded
                ? 'text-slate-700 dark:text-slate-200 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700'
                : 'bg-cyan-500 hover:bg-cyan-400 text-slate-950 shadow-sm shadow-cyan-500/20'
            }`}
          >
            {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            <span>{isExpanded ? 'Fechar Calendário' : 'Abrir Calendário'}</span>
          </button>
        </div>
      </div>

      {isExpanded && (
        <>
          {/* Filter & Tabs Strip */}
          <div className="px-4 sm:px-5 py-2.5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2.5 bg-slate-50/70 dark:bg-slate-950/40">
            <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none">
              {/* View mode switch */}
              <div className="flex items-center gap-1 p-0.5 bg-slate-200/70 dark:bg-slate-800/90 rounded-lg mr-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setActiveTab('dated')}
                  className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    activeTab === 'dated'
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  Por Datas
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('tba')}
                  className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 tabular-nums ${
                    activeTab === 'tba'
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  Em Breve ({tbaCount})
                </button>
              </div>

              {/* Platform buttons */}
              {([
                { id: 'all', label: 'Todas' },
                { id: 'pc', label: 'PC' },
                { id: 'playstation', label: 'PlayStation' },
                { id: 'nintendo', label: 'Nintendo' },
                { id: 'xbox', label: 'Xbox' }
              ] as Array<{ id: PlatformFilter; label: string }>).map(tab => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setPlatformFilter(tab.id)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    platformFilter === tab.id
                      ? 'bg-cyan-500 text-slate-950'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {/* Live calendar search */}
            <div className="relative w-full sm:w-56">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                placeholder="Filtrar jogo no calendário..."
                className="w-full pl-8 pr-7 py-1.5 rounded-lg text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-cyan-500"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
                  aria-label="Limpar busca do calendário"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* Main Calendar + Day Agenda Split */}
          {loading ? (
            <div className="p-6 grid grid-cols-1 lg:grid-cols-[330px_1fr] gap-6">
              <div className="h-64 rounded-xl bg-slate-100 dark:bg-slate-800/60 animate-pulse" />
              <div className="space-y-3">
                {[1, 2, 3, 4].map(n => (
                  <div key={n} className="h-14 rounded-xl bg-slate-100 dark:bg-slate-800/60 animate-pulse" />
                ))}
              </div>
            </div>
          ) : error ? (
            <div className="p-8 text-center space-y-3">
              <p className="text-sm text-rose-500 font-medium">{error}</p>
              <button
                type="button"
                onClick={() => loadReleases(true)}
                className="px-4 py-2 rounded-lg text-xs font-semibold bg-cyan-500 text-slate-950 hover:bg-cyan-400 transition-colors cursor-pointer"
              >
                Tentar novamente
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-[340px_1fr]">
              {/* Left Pane: Monthly Calendar Grid */}
              {activeTab === 'dated' && (
                <div className="p-4 border-b lg:border-b-0 lg:border-r border-slate-200 dark:border-slate-800">
                  <div className="flex items-center justify-between mb-3">
                    <button
                      type="button"
                      disabled={!canPrevMonth}
                      onClick={() => {
                        if (canPrevMonth) {
                          setSelectedMonth(availableMonths[monthIdx - 1]);
                          setSelectedDate(null);
                        }
                      }}
                      className="p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30 cursor-pointer disabled:cursor-default"
                      aria-label="Mês anterior"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>

                    <div className="text-center">
                      <div className="text-sm font-bold text-slate-900 dark:text-white">
                        {formatMonthLabel(selectedMonth)}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                        {monthTotalCount} jogos no mês
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={!canNextMonth}
                      onClick={() => {
                        if (canNextMonth) {
                          setSelectedMonth(availableMonths[monthIdx + 1]);
                          setSelectedDate(null);
                        }
                      }}
                      className="p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30 cursor-pointer disabled:cursor-default"
                      aria-label="Próximo mês"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>

                  {/* Weekday header */}
                  <div className="grid grid-cols-7 gap-1 mb-1">
                    {WEEKDAYS.map(wd => (
                      <div
                        key={wd}
                        className="text-center text-[11px] font-semibold text-slate-400 py-1"
                      >
                        {wd}
                      </div>
                    ))}
                  </div>

                  {/* Day grid */}
                  <div className="grid grid-cols-7 gap-1 tabular-nums">
                    {calendarCells.map((cell, idx) => {
                      if (!cell.day || !cell.iso) {
                        return <div key={`empty-${idx}`} className="h-10" />;
                      }
                      const count = dayCounts.get(cell.iso) || 0;
                      const isSelected = selectedDate === cell.iso;
                      const isToday = cell.iso === todayIso;

                      return (
                        <button
                          key={cell.iso}
                          type="button"
                          onClick={() =>
                            setSelectedDate(prev => (prev === cell.iso ? null : cell.iso))
                          }
                          className={`h-10 rounded-lg flex flex-col items-center justify-center text-xs transition-colors cursor-pointer ${
                            isSelected
                              ? 'bg-cyan-500 text-slate-950 font-bold'
                              : count > 0
                              ? 'bg-slate-100 dark:bg-slate-800/80 text-slate-900 dark:text-white hover:bg-cyan-500/15 font-semibold'
                              : 'text-slate-400 dark:text-slate-600 hover:bg-slate-50 dark:hover:bg-slate-800/40'
                          } ${isToday && !isSelected ? 'ring-1 ring-cyan-500' : ''}`}
                          title={
                            count > 0
                              ? `${cell.day}: ${count} lançamento(s)`
                              : `Dia ${cell.day}`
                          }
                        >
                          <span className="leading-none">{cell.day}</span>
                          {count > 0 && (
                            <span
                              className={`text-[9px] leading-none mt-1 ${
                                isSelected
                                  ? 'text-slate-950 font-bold'
                                  : 'text-cyan-600 dark:text-cyan-400 font-semibold'
                              }`}
                            >
                              {count}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>

                  {selectedDate && (
                    <button
                      type="button"
                      onClick={() => setSelectedDate(null)}
                      className="mt-3 w-full py-1.5 rounded-lg text-xs font-semibold text-cyan-600 dark:text-cyan-400 bg-cyan-500/10 hover:bg-cyan-500/20 transition-colors cursor-pointer"
                    >
                      Mostrar todo o mês ({formatMonthLabel(selectedMonth)})
                    </button>
                  )}
                </div>
              )}

              {/* Right Pane: Chronological Release Agenda */}
              <div
                className={`max-h-[430px] overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/80 ${
                  activeTab === 'tba' ? 'lg:col-span-2' : ''
                }`}
              >
                {scheduleGroups.length === 0 ? (
                  <div className="p-8 text-center space-y-2">
                    <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">
                      Nenhum lançamento encontrado para este filtro.
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Tente limpar a busca ou selecionar outro dia / plataforma no calendário.
                    </p>
                    {(selectedDate || platformFilter !== 'all' || searchQuery) && (
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedDate(null);
                          setPlatformFilter('all');
                          setSearchQuery('');
                        }}
                        className="mt-2 px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors cursor-pointer"
                      >
                        Resetar filtros do calendário
                      </button>
                    )}
                  </div>
                ) : (
                  scheduleGroups.map(group => (
                    <div key={group.key}>
                      <div className="sticky top-0 z-10 px-4 py-2 bg-slate-50/95 dark:bg-slate-900/95 backdrop-blur-sm border-b border-slate-200/80 dark:border-slate-800 flex items-center justify-between">
                        <span className="text-xs font-bold text-slate-800 dark:text-slate-200 tabular-nums">
                          {group.heading}
                        </span>
                        <span className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                          {group.entries.length}{' '}
                          {group.entries.length === 1 ? 'lançamento' : 'lançamentos'}
                        </span>
                      </div>

                      <div className="divide-y divide-slate-100 dark:divide-slate-800/70">
                        {group.entries.map(item => {
                          const hasImg = Boolean(item.coverUrl) && !brokenImages[item.id];
                          return (
                            <div
                              key={item.id}
                              className="px-4 py-2.5 flex items-center gap-3 hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
                            >
                              {/* Thumbnail with resilient CSS fallback */}
                              <div className="w-16 h-10 sm:w-20 sm:h-11 rounded-lg overflow-hidden shrink-0 bg-slate-100 dark:bg-slate-800 flex items-center justify-center">
                                {hasImg ? (
                                  <img
                                    src={item.coverUrl}
                                    alt={item.title}
                                    referrerPolicy="no-referrer"
                                    loading="lazy"
                                    onError={() =>
                                      setBrokenImages(prev => ({ ...prev, [item.id]: true }))
                                    }
                                    className="w-full h-full object-cover"
                                  />
                                ) : (
                                  <div className="w-full h-full bg-gradient-to-br from-slate-200 to-slate-300 dark:from-slate-800 dark:to-slate-900 flex items-center justify-center text-slate-500 dark:text-slate-400">
                                    <Gamepad2 className="w-4 h-4" />
                                  </div>
                                )}
                              </div>

                              {/* Title + Unboxed Metadata */}
                              <div className="flex-1 min-w-0">
                                <div className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                                  {item.title}
                                </div>
                                <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                                  <span>{item.platforms.join(' · ')}</span>
                                  {item.genres.length > 0 && (
                                    <>
                                      <span aria-hidden="true">·</span>
                                      <span>{item.genres.slice(0, 2).join(', ')}</span>
                                    </>
                                  )}
                                  {item.publisher && (
                                    <>
                                      <span aria-hidden="true">·</span>
                                      <span className="truncate">{item.publisher}</span>
                                    </>
                                  )}
                                </div>
                              </div>

                              {/* Actions */}
                              <div className="flex items-center gap-1.5 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => handleOpenCatalogOrRequest(item)}
                                  className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                                    item.catalogGameId
                                      ? 'bg-emerald-600 hover:bg-emerald-500 text-white'
                                      : 'bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200'
                                  }`}
                                >
                                  {item.catalogGameId ? 'Ver no Catálogo' : 'Pedir Jogo'}
                                </button>

                                {item.sourceUrl && (
                                  <a
                                    href={item.sourceUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                                    title={`Ver ficha em ${item.sources[0] || 'fonte externa'}`}
                                    aria-label={`Abrir ${item.title} na fonte`}
                                  >
                                    <ExternalLink className="w-3.5 h-3.5" />
                                  </a>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </>
      )}
    </section>
  );
};
