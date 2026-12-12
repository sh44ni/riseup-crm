import React, { useState, useRef, useEffect, useMemo, useLayoutEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { Calendar, ChevronLeft, ChevronRight, Clock, X } from 'lucide-react';

export interface CrmDatePickerProps {
  value: string; // 'YYYY-MM-DD' or 'YYYY-MM-DDTHH:mm'
  onChange: (value: string) => void;
  includeTime?: boolean;
  placeholder?: string;
  disabled?: boolean;
  className?: string;
  label?: string;
  minDate?: string;
  maxDate?: string;
  name?: string;
  id?: string;
}

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

const TIME_PRESETS = [
  { label: '9 AM', h: 9, m: 0 },
  { label: '11 AM', h: 11, m: 0 },
  { label: '1 PM', h: 13, m: 0 },
  { label: '3 PM', h: 15, m: 0 },
  { label: '5 PM', h: 17, m: 0 },
];

export function CrmDatePicker({
  value,
  onChange,
  includeTime = false,
  placeholder = 'Select date...',
  disabled = false,
  className = '',
  label,
  name,
  id,
}: CrmDatePickerProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [popoverStyle, setPopoverStyle] = useState<React.CSSProperties>({});
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);

  const parsedDate = useMemo(() => {
    if (!value) return null;
    // Handle YYYY-MM-DD in local time without UTC shift
    if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
      const [y, m, d] = value.split('-').map(Number);
      return new Date(y, m - 1, d, 9, 0);
    }
    const d = new Date(value);
    return isNaN(d.getTime()) ? null : d;
  }, [value]);

  const [viewDate, setViewDate] = useState<Date>(() => parsedDate || new Date());
  const [selectedHour, setSelectedHour] = useState<number>(() => (parsedDate ? parsedDate.getHours() : 9));
  const [selectedMinute, setSelectedMinute] = useState<number>(() => (parsedDate ? parsedDate.getMinutes() : 0));

  useEffect(() => {
    if (parsedDate) {
      setViewDate(parsedDate);
      setSelectedHour(parsedDate.getHours());
      setSelectedMinute(parsedDate.getMinutes());
    }
  }, [parsedDate]);

  const updatePosition = useCallback(() => {
    const trigger = triggerRef.current;
    if (!trigger) return;
    const rect = trigger.getBoundingClientRect();
    const popW = 292;
    const popH = includeTime ? 410 : 340;
    const spaceBelow = window.innerHeight - rect.bottom;
    const flipUp = spaceBelow < popH + 14 && rect.top > popH + 14;
    const clampedLeft = Math.max(10, Math.min(rect.left, window.innerWidth - popW - 10));

    setPopoverStyle({
      position: 'fixed',
      left: clampedLeft,
      width: popW,
      zIndex: 100050,
      ...(flipUp
        ? { bottom: window.innerHeight - rect.top + 8, transformOrigin: 'bottom left' }
        : { top: rect.bottom + 8, transformOrigin: 'top left' }),
    });
  }, [includeTime]);

  useLayoutEffect(() => {
    if (isOpen) updatePosition();
  }, [isOpen, updatePosition]);

  useEffect(() => {
    if (!isOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        containerRef.current &&
        !containerRef.current.contains(target) &&
        (!popoverRef.current || !popoverRef.current.contains(target))
      ) {
        setIsOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopImmediatePropagation();
        e.stopPropagation();
        e.preventDefault();
        setIsOpen(false);
      }
    };
    const handleScrollOrResize = (e: Event) => {
      if (popoverRef.current && e.target instanceof Node && popoverRef.current.contains(e.target)) return;
      updatePosition();
    };
    document.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('keydown', handleKeyDown, true);
    window.addEventListener('resize', handleScrollOrResize);
    window.addEventListener('scroll', handleScrollOrResize, true);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('keydown', handleKeyDown, true);
      window.removeEventListener('resize', handleScrollOrResize);
      window.removeEventListener('scroll', handleScrollOrResize, true);
    };
  }, [isOpen, updatePosition]);

  const year = viewDate.getFullYear();
  const month = viewDate.getMonth();

  const handleSelectDay = (dayNum: number) => {
    const newDate = new Date(year, month, dayNum, selectedHour, selectedMinute);
    const y = newDate.getFullYear();
    const m = String(newDate.getMonth() + 1).padStart(2, '0');
    const d = String(newDate.getDate()).padStart(2, '0');
    if (includeTime) {
      const hh = String(selectedHour).padStart(2, '0');
      const mm = String(selectedMinute).padStart(2, '0');
      onChange(`${y}-${m}-${d}T${hh}:${mm}`);
    } else {
      onChange(`${y}-${m}-${d}`);
      setIsOpen(false);
    }
  };

  const handleApplyTime = (h: number, m: number) => {
    setSelectedHour(h);
    setSelectedMinute(m);
    const base = parsedDate || new Date();
    const y = base.getFullYear();
    const mo = String(base.getMonth() + 1).padStart(2, '0');
    const d = String(base.getDate()).padStart(2, '0');
    onChange(`${y}-${mo}-${d}T${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`);
  };

  const daysGrid = useMemo(() => {
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const firstDayWeekday = new Date(year, month, 1).getDay();
    const prevMonthDays = new Date(year, month, 0).getDate();
    const days: Array<{ day: number; currentMonth: boolean; dateStr: string }> = [];

    for (let i = firstDayWeekday - 1; i >= 0; i--) {
      const d = prevMonthDays - i;
      days.push({ day: d, currentMonth: false, dateStr: `${year}-${String(month).padStart(2, '0')}-${String(d).padStart(2, '0')}` });
    }
    for (let d = 1; d <= daysInMonth; d++) {
      days.push({ day: d, currentMonth: true, dateStr: `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}` });
    }
    const remaining = (7 - (days.length % 7)) % 7;
    for (let d = 1; d <= remaining; d++) {
      days.push({ day: d, currentMonth: false, dateStr: `${year}-${String(month + 2).padStart(2, '0')}-${String(d).padStart(2, '0')}` });
    }
    return days;
  }, [year, month]);

  const displayText = useMemo(() => {
    if (!parsedDate) return null;
    return parsedDate.toLocaleDateString('en-US', includeTime
      ? { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' }
      : { month: 'short', day: 'numeric', year: 'numeric' });
  }, [parsedDate, includeTime]);

  const todayStr = useMemo(() => {
    const t = new Date();
    return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`;
  }, []);

  const selectedDateStr = parsedDate
    ? `${parsedDate.getFullYear()}-${String(parsedDate.getMonth() + 1).padStart(2, '0')}-${String(parsedDate.getDate()).padStart(2, '0')}`
    : '';

  const popoverNode = isOpen ? (
    <div
      ref={popoverRef}
      role="dialog"
      style={popoverStyle}
      className="rounded-3xl glass-popover-menu p-4 space-y-3 animate-in fade-in zoom-in-95 duration-150 select-none"
    >
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={(e) => { e.stopPropagation(); setViewDate(new Date(year, month - 1, 1)); }}
          className="p-1.5 rounded-xl hover:bg-slate-900/[0.06] dark:hover:bg-white/10 text-slate-600 dark:text-slate-300 transition-colors cursor-pointer"
        >
          <ChevronLeft size={15} />
        </button>
        <div className="font-extrabold text-xs text-slate-800 dark:text-slate-100">
          {MONTH_NAMES[month]} {year}
        </div>
        <button
          type="button"
          onClick={(e) => { e.stopPropagation(); setViewDate(new Date(year, month + 1, 1)); }}
          className="p-1.5 rounded-xl hover:bg-slate-900/[0.06] dark:hover:bg-white/10 text-slate-600 dark:text-slate-300 transition-colors cursor-pointer"
        >
          <ChevronRight size={15} />
        </button>
      </div>

      <div className="grid grid-cols-7 gap-1 text-center">
        {['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map((wd) => (
          <span key={wd} className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase">{wd}</span>
        ))}
      </div>

      <div className="grid grid-cols-7 gap-1 text-center">
        {daysGrid.map((item, idx) => {
          const isSelected = item.currentMonth && item.dateStr === selectedDateStr;
          const isToday = item.dateStr === todayStr;
          return (
            <button
              key={idx}
              type="button"
              onClick={() => item.currentMonth && handleSelectDay(item.day)}
              disabled={!item.currentMonth}
              className={`h-8 w-8 mx-auto flex items-center justify-center rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                !item.currentMonth
                  ? 'text-slate-300 dark:text-slate-600 pointer-events-none'
                  : isSelected
                  ? 'bg-gradient-to-r from-[#087CAE] to-[#5BC3EF] text-white font-black shadow-xs scale-105'
                  : isToday
                  ? 'bg-sky-500/12 dark:bg-sky-500/20 text-[#087CAE] dark:text-sky-300 font-bold border border-sky-400/50'
                  : 'text-slate-700 dark:text-slate-200 hover:bg-slate-900/[0.06] dark:hover:bg-white/10'
              }`}
            >
              {item.day}
            </button>
          );
        })}
      </div>

      {includeTime && (
        <div className="pt-2.5 border-t border-slate-200/60 dark:border-white/10 space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-bold text-slate-600 dark:text-slate-400 flex items-center gap-1">
              <Clock size={12} />
              <span>Time</span>
            </span>
            <span className="font-mono font-bold text-slate-800 dark:text-slate-100">
              {selectedHour % 12 || 12}:{String(selectedMinute).padStart(2, '0')} {selectedHour >= 12 ? 'PM' : 'AM'}
            </span>
          </div>
          <div className="flex items-center gap-1.5 justify-between">
            {TIME_PRESETS.map((preset) => {
              const isActive = selectedHour === preset.h && selectedMinute === preset.m;
              return (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => handleApplyTime(preset.h, preset.m)}
                  className={`px-2 py-1 rounded-lg text-[10.5px] font-bold transition-all cursor-pointer ${
                    isActive
                      ? 'bg-[#087CAE] text-white shadow-2xs'
                      : 'bg-slate-900/[0.05] dark:bg-white/5 text-slate-600 dark:text-slate-300 hover:bg-slate-900/10 dark:hover:bg-white/10'
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>
        </div>
      )}

      <div className="pt-2 border-t border-slate-200/60 dark:border-white/10 flex items-center justify-between">
        <button
          type="button"
          onClick={() => {
            const now = new Date();
            setViewDate(now);
            handleSelectDay(now.getDate());
          }}
          className="text-xs font-bold text-[#087CAE] dark:text-sky-400 hover:underline cursor-pointer"
        >
          Today
        </button>
        <button
          type="button"
          onClick={() => setIsOpen(false)}
          className="px-3.5 py-1 rounded-xl bg-gradient-to-r from-[#087CAE] to-[#5BC3EF] text-white text-xs font-bold shadow-2xs hover:brightness-105 transition-all cursor-pointer btn-alive-sheen"
        >
          Done
        </button>
      </div>
    </div>
  ) : null;

  return (
    <div ref={containerRef} className={`relative inline-block w-full select-none ${className}`}>
      {name && <input type="hidden" name={name} id={id} value={value || ''} />}
      {label && <label className="block text-xs font-bold text-slate-800 dark:text-slate-200 mb-1">{label}</label>}

      <button
        ref={triggerRef}
        type="button"
        disabled={disabled}
        onClick={() => !disabled && setIsOpen((prev) => !prev)}
        className={`w-full flex items-center justify-between gap-2 px-3 py-2 min-h-[36px] rounded-xl border text-xs transition-all shadow-2xs cursor-pointer ${
          disabled ? 'opacity-50 cursor-not-allowed' : ''
        } ${
          isOpen
            ? 'border-[#087CAE] dark:border-sky-400 ring-2 ring-[#087CAE]/20 bg-white dark:bg-slate-900 shadow-sm'
            : 'border-slate-200/90 dark:border-white/12 bg-white/90 dark:bg-white/[0.06] hover:border-sky-400/80 hover:bg-white dark:hover:bg-slate-900/90'
        }`}
      >
        <div className="flex items-center gap-2 truncate">
          {includeTime ? (
            <Clock size={13} className="text-[#087CAE] dark:text-sky-400 shrink-0" />
          ) : (
            <Calendar size={13} className="text-[#087CAE] dark:text-sky-400 shrink-0" />
          )}
          <span className={`font-semibold truncate ${displayText ? 'text-slate-900 dark:text-white font-bold' : 'text-slate-400 dark:text-slate-500'}`}>
            {displayText || placeholder}
          </span>
        </div>

        {value && !disabled && (
          <span
            onClick={(e) => {
              e.stopPropagation();
              onChange('');
            }}
            className="p-0.5 rounded-md hover:bg-slate-200 dark:hover:bg-white/10 text-slate-400 hover:text-slate-600 transition-colors"
            title="Clear date"
          >
            <X size={12} />
          </span>
        )}
      </button>

      {popoverNode && (typeof document !== 'undefined' ? createPortal(popoverNode, document.body) : popoverNode)}
    </div>
  );
}


