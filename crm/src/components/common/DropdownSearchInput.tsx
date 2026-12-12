import React, { useEffect, useRef } from 'react';
import { Search, X } from 'lucide-react';

interface DropdownSearchInputProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  /** Fired on Enter, typically to pick the first visible match. */
  onEnter?: () => void;
  className?: string;
}

/**
 * Compact filter box for the top of hand-rolled popover menus. Auto-focuses on mount,
 * so render it only while the menu is open.
 */
export function DropdownSearchInput({
  value,
  onChange,
  placeholder = 'Search...',
  onEnter,
  className = '',
}: DropdownSearchInputProps) {
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  return (
    <div className={`relative mb-1 ${className}`}>
      <Search
        size={12}
        className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
      />
      <input
        ref={inputRef}
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && onEnter) {
            e.preventDefault();
            onEnter();
          }
        }}
        placeholder={placeholder}
        aria-label={placeholder}
        autoComplete="off"
        spellCheck={false}
        className="w-full pl-7 pr-7 py-1.5 rounded-lg text-[11px] font-medium bg-white/80 dark:bg-white/[0.06] border border-slate-200/90 dark:border-white/12 text-slate-800 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-[#087CAE] dark:focus:border-sky-400 focus:ring-2 focus:ring-[#087CAE]/15"
      />
      {value && (
        <button
          type="button"
          aria-label="Clear search"
          onClick={() => {
            onChange('');
            inputRef.current?.focus();
          }}
          className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
        >
          <X size={12} />
        </button>
      )}
    </div>
  );
}


