import React, { useState, useRef, useEffect, useId, useLayoutEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown, Check, Search, X } from 'lucide-react';
import { matchesSearch } from './matchesSearch';

export interface CrmSelectOption {
  value: string;
  label: string;
  icon?: React.ReactNode;
  badge?: string;
  badgeClass?: string;
  /** Extra hidden text matched by the search box (e.g. email, phone, role). */
  keywords?: string;
}

export type CrmSelectOptionItem = CrmSelectOption | string;

export interface CrmSelectProps {
  value: string;
  onChange: (value: string) => void;
  options: CrmSelectOptionItem[];
  placeholder?: string;
  disabled?: boolean;
  className?: string;
  triggerClassName?: string;
  menuClassName?: string;
  prefix?: React.ReactNode;
  icon?: React.ReactNode;
  name?: string;
  id?: string;
  label?: string;
  size?: 'xs' | 'sm' | 'md';
  /** Render a filter input at the top of the menu (use for user / client pickers). */
  searchable?: boolean;
  searchPlaceholder?: string;
}

export function CrmSelect({
  value,
  onChange,
  options,
  placeholder = 'Select option...',
  disabled = false,
  className = '',
  triggerClassName = '',
  menuClassName = '',
  prefix,
  icon,
  name,
  id,
  label,
  size = 'sm',
  searchable = false,
  searchPlaceholder = 'Search...',
}: CrmSelectProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [menuStyle, setMenuStyle] = useState<React.CSSProperties>({});
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(-1);
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const generatedId = useId();
  const selectId = id || generatedId;

  const normalizedOptions: CrmSelectOption[] = options.map((opt) =>
    typeof opt === 'string' ? { value: opt, label: opt } : opt
  );

  const selectedOption = normalizedOptions.find((o) => o.value === value);

  const visibleOptions =
    searchable && query.trim()
      ? normalizedOptions.filter((o) =>
          matchesSearch(`${o.label} ${o.badge ?? ''} ${o.keywords ?? ''}`, query)
        )
      : normalizedOptions;

  const closeMenu = useCallback(() => {
    setIsOpen(false);
    setQuery('');
    setActiveIndex(-1);
  }, []);

  const selectOption = (opt: CrmSelectOption) => {
    onChange(opt.value);
    closeMenu();
    if (searchable) triggerRef.current?.focus();
  };

  const updatePosition = useCallback(() => {
    const trigger = triggerRef.current;
    if (!trigger) return;
    const rect = trigger.getBoundingClientRect();
    const minWidth = Math.max(rect.width, 184);
    const estimatedHeight =
      Math.min(normalizedOptions.length * 36 + 16, 248) + (searchable ? 48 : 0);
    const spaceBelow = window.innerHeight - rect.bottom;
    const flipUp = spaceBelow < estimatedHeight + 16 && rect.top > estimatedHeight + 16;
    const clampedLeft = Math.max(10, Math.min(rect.left, window.innerWidth - minWidth - 10));

    setMenuStyle({
      position: 'fixed',
      left: clampedLeft,
      minWidth,
      maxWidth: Math.min(360, window.innerWidth - 20),
      zIndex: 100050,
      ...(flipUp
        ? { bottom: window.innerHeight - rect.top + 6, transformOrigin: 'bottom left' }
        : { top: rect.bottom + 6, transformOrigin: 'top left' }),
    });
  }, [normalizedOptions.length, searchable]);

  useLayoutEffect(() => {
    if (isOpen) {
      updatePosition();
    }
  }, [isOpen, updatePosition]);

  // Focus the filter box as soon as a searchable menu opens.
  useEffect(() => {
    if (isOpen && searchable) {
      searchInputRef.current?.focus();
    }
  }, [isOpen, searchable]);

  // Keep the keyboard-highlighted option scrolled into view.
  useEffect(() => {
    if (!isOpen || activeIndex < 0 || !listRef.current) return;
    const el = listRef.current.querySelectorAll<HTMLElement>('[role="option"]')[activeIndex];
    el?.scrollIntoView?.({ block: 'nearest' });
  }, [activeIndex, isOpen]);

  useEffect(() => {
    if (!isOpen) return;

    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        containerRef.current &&
        !containerRef.current.contains(target) &&
        (!menuRef.current || !menuRef.current.contains(target))
      ) {
        closeMenu();
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopImmediatePropagation();
        e.stopPropagation();
        e.preventDefault();
        closeMenu();
      }
    };

    const handleScrollOrResize = (e: Event) => {
      if (menuRef.current && e.target instanceof Node && menuRef.current.contains(e.target)) {
        return;
      }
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
  }, [isOpen, updatePosition, closeMenu]);

  const sizeClasses = {
    xs: 'px-2.5 py-1 text-[11px] rounded-lg min-h-[28px]',
    sm: 'px-3 py-1.5 text-xs rounded-xl min-h-[34px]',
    md: 'px-3.5 py-2 text-xs font-semibold rounded-xl min-h-[38px]',
  }[size];

  const handleSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((i) => (visibleOptions.length ? (i + 1) % visibleOptions.length : -1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((i) =>
        visibleOptions.length ? (i <= 0 ? visibleOptions.length - 1 : i - 1) : -1
      );
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const target = visibleOptions[activeIndex >= 0 ? activeIndex : 0];
      if (target) selectOption(target);
    } else if (e.key === 'Tab') {
      closeMenu();
    }
  };

  const renderOptions = (list: CrmSelectOption[]) =>
    list.map((opt, idx) => {
      const isSelected = opt.value === value;
      const isActive = searchable && idx === activeIndex;
      return (
        <button
          key={opt.value}
          type="button"
          role="option"
          aria-selected={isSelected}
          onClick={() => selectOption(opt)}
          onMouseEnter={searchable ? () => setActiveIndex(idx) : undefined}
          className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-xl text-xs font-semibold text-left transition-colors cursor-pointer ${
            isSelected
              ? 'bg-sky-500/12 dark:bg-sky-500/20 text-[#087CAE] dark:text-sky-300 font-bold'
              : isActive
                ? 'bg-slate-900/[0.05] dark:bg-white/10 text-slate-700 dark:text-slate-200'
                : 'hover:bg-slate-900/[0.05] dark:hover:bg-white/10 text-slate-700 dark:text-slate-200'
          } ${isActive && isSelected ? 'ring-1 ring-sky-400/50' : ''}`}
        >
          <div className="flex items-center gap-2 truncate">
            {opt.icon && <span className="shrink-0">{opt.icon}</span>}
            <span className="truncate">{opt.label}</span>
            {opt.badge && (
              <span
                className={`text-[9.5px] font-bold px-1.5 py-0.5 rounded-md ${
                  opt.badgeClass || 'bg-sky-100 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300'
                }`}
              >
                {opt.badge}
              </span>
            )}
          </div>
          {isSelected && (
            <Check size={13} className="text-[#087CAE] dark:text-sky-400 shrink-0 ml-1.5" />
          )}
        </button>
      );
    });

  const menuNode = !isOpen ? null : searchable ? (
    <div
      ref={menuRef}
      style={menuStyle}
      className={`rounded-2xl glass-popover-menu p-1.5 animate-in fade-in zoom-in-95 duration-150 ${menuClassName}`}
    >
      <div className="relative mb-1">
        <Search
          size={12}
          className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
        />
        <input
          ref={searchInputRef}
          type="text"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setActiveIndex(e.target.value.trim() ? 0 : -1);
          }}
          onKeyDown={handleSearchKeyDown}
          placeholder={searchPlaceholder}
          aria-label={searchPlaceholder}
          autoComplete="off"
          spellCheck={false}
          className="w-full pl-7 pr-7 py-1.5 rounded-xl text-xs font-medium bg-white/80 dark:bg-white/[0.06] border border-slate-200/90 dark:border-white/12 text-slate-800 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-[#087CAE] dark:focus:border-sky-400 focus:ring-2 focus:ring-[#087CAE]/15"
        />
        {query && (
          <button
            type="button"
            aria-label="Clear search"
            onClick={() => {
              setQuery('');
              setActiveIndex(-1);
              searchInputRef.current?.focus();
            }}
            className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
          >
            <X size={12} />
          </button>
        )}
      </div>
      <div ref={listRef} role="listbox" className="max-h-60 overflow-y-auto space-y-0.5 no-scrollbar">
        {visibleOptions.length > 0 ? (
          renderOptions(visibleOptions)
        ) : (
          <div className="px-2.5 py-3 text-center text-xs text-slate-400 dark:text-slate-500">
            No matches for &ldquo;{query.trim()}&rdquo;
          </div>
        )}
      </div>
    </div>
  ) : (
    <div
      ref={menuRef}
      role="listbox"
      style={menuStyle}
      className={`max-h-60 overflow-y-auto rounded-2xl glass-popover-menu p-1.5 space-y-0.5 animate-in fade-in zoom-in-95 duration-150 no-scrollbar ${menuClassName}`}
    >
      {renderOptions(normalizedOptions)}
    </div>
  );

  return (
    <div ref={containerRef} className={`relative inline-block w-full select-none ${className}`}>
      {label && (
        <label htmlFor={selectId} className="block text-xs font-bold text-slate-800 dark:text-slate-200 mb-1">
          {label}
        </label>
      )}
      {name && <input type="hidden" name={name} value={value} />}

      <button
        ref={triggerRef}
        type="button"
        id={selectId}
        disabled={disabled}
        onClick={() => {
          if (disabled) return;
          if (isOpen) closeMenu();
          else setIsOpen(true);
        }}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        className={`w-full flex items-center justify-between gap-2 border transition-all text-slate-800 dark:text-slate-100 shadow-2xs cursor-pointer ${sizeClasses} ${
          disabled ? 'opacity-50 cursor-not-allowed' : ''
        } ${
          isOpen
            ? 'border-[#087CAE] dark:border-sky-400 ring-2 ring-[#087CAE]/20 bg-white dark:bg-slate-900 shadow-sm'
            : 'border-slate-200/90 dark:border-white/12 bg-white/90 dark:bg-white/[0.06] hover:border-sky-400/80 hover:bg-white dark:hover:bg-slate-900/90'
        } ${triggerClassName}`}
      >
        <div className="flex items-center gap-1.5 truncate">
          {prefix && <span className="text-slate-400 font-normal shrink-0">{prefix}</span>}
          {icon && <span className="shrink-0 text-slate-400">{icon}</span>}
          {selectedOption?.icon && <span className="shrink-0">{selectedOption.icon}</span>}
          <span className={`truncate ${selectedOption ? 'font-bold' : 'font-normal text-slate-400 dark:text-slate-500'}`}>
            {selectedOption ? selectedOption.label : placeholder}
          </span>
          {selectedOption?.badge && (
            <span
              className={`text-[9.5px] font-bold px-1.5 py-0.5 rounded-md ${
                selectedOption.badgeClass || 'bg-sky-100 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300'
              }`}
            >
              {selectedOption.badge}
            </span>
          )}
        </div>

        <ChevronDown
          size={13}
          className={`text-slate-400 shrink-0 transition-transform duration-200 ${
            isOpen ? 'rotate-180 text-[#087CAE] dark:text-sky-400' : ''
          }`}
        />
      </button>

      {menuNode && (typeof document !== 'undefined' ? createPortal(menuNode, document.body) : menuNode)}
    </div>
  );
}


