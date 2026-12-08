import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Search, X } from 'lucide-react';

export interface SearchableSelectOption {
  value: string;
  label: string;
  searchText?: string;
}

interface SearchableSelectProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: SearchableSelectOption[];
  placeholder: string;
  typePlaceholder: string;
  required?: boolean;
  emptyMessage?: string;
}

export const SearchableSelect: React.FC<SearchableSelectProps> = ({
  label,
  value,
  onChange,
  options,
  placeholder,
  typePlaceholder,
  required = false,
  emptyMessage = 'No matching options',
}) => {
  const [query, setQuery] = useState('');
  const [isOpen, setIsOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);

  const filteredOptions = useMemo(() => {
    const tokens = query
      .trim()
      .toLowerCase()
      .split(/\s+/)
      .filter(Boolean);
    if (tokens.length === 0) return options;
    return options.filter((opt) => {
      const haystack = `${opt.label} ${opt.searchText ?? ''}`.toLowerCase();
      return tokens.every((t) => haystack.includes(t));
    });
  }, [options, query]);

  const selectedOption = useMemo(
    () => options.find((opt) => opt.value === value) ?? null,
    [options, value]
  );

  const selectOptions = useMemo(() => {
    if (!selectedOption || filteredOptions.some((o) => o.value === selectedOption.value)) {
      return filteredOptions;
    }
    return [selectedOption, ...filteredOptions];
  }, [filteredOptions, selectedOption]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const pickOption = (nextValue: string) => {
    onChange(nextValue);
    setQuery('');
    setIsOpen(false);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setIsOpen(true);
      setActiveIndex((prev) =>
        filteredOptions.length === 0 ? 0 : Math.min(prev + 1, filteredOptions.length - 1)
      );
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((prev) => Math.max(prev - 1, 0));
    } else if (e.key === 'Enter') {
      if (isOpen && filteredOptions.length > 0) {
        e.preventDefault();
        const chosen = filteredOptions[Math.min(activeIndex, filteredOptions.length - 1)];
        if (chosen) pickOption(chosen.value);
      }
    } else if (e.key === 'Escape') {
      setIsOpen(false);
    }
  };

  const hasQuery = query.trim().length > 0;

  return (
    <div ref={containerRef} className="relative space-y-1.5">
      <label className="block text-xs font-semibold uppercase text-[#526071]">
        {label}
      </label>

      {/* Type / Search Box */}
      <div className="relative">
        <Search className="w-3.5 h-3.5 text-[#8492A6] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="text"
          value={query}
          onFocus={() => setIsOpen(true)}
          onChange={(e) => {
            setQuery(e.target.value);
            setIsOpen(true);
          }}
          onKeyDown={handleKeyDown}
          placeholder={typePlaceholder}
          aria-label={`Type to search ${label}`}
          className="w-full pl-8 pr-8 py-2 text-sm border border-[#D4DDE8] rounded-xl bg-[#F8FAFC] focus:bg-white focus:outline-none focus:border-[#14181F] transition-colors"
        />
        {hasQuery && (
          <button
            type="button"
            onClick={() => {
              setQuery('');
              setIsOpen(false);
            }}
            aria-label={`Clear ${label} search`}
            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#8492A6] hover:text-[#14181F] cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}

        {/* Instant Type-Ahead Suggestions Popover */}
        {isOpen && hasQuery && (
          <div className="absolute left-0 right-0 top-full mt-1 z-30 bg-white border border-[#D4DDE8] rounded-xl shadow-lg max-h-52 overflow-y-auto py-1">
            {filteredOptions.length === 0 ? (
              <div className="px-3 py-2 text-xs text-[#64748B]">{emptyMessage}</div>
            ) : (
              filteredOptions.slice(0, 12).map((opt, idx) => {
                const isSelected = opt.value === value;
                const isActive = idx === activeIndex;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onMouseDown={(e) => {
                      e.preventDefault();
                      pickOption(opt.value);
                    }}
                    className={`w-full text-left px-3 py-2 text-xs transition-colors cursor-pointer flex items-center justify-between gap-2 ${
                      isSelected
                        ? 'bg-[#7B93F0]/15 text-[#14181F] font-semibold'
                        : isActive
                        ? 'bg-[#F1F5F9] text-[#14181F]'
                        : 'text-[#14181F] hover:bg-[#F8FAFC]'
                    }`}
                  >
                    <span className="truncate">{opt.label}</span>
                    {isSelected && (
                      <span className="text-[10px] font-semibold text-[#4E69D6] shrink-0">
                        Selected
                      </span>
                    )}
                  </button>
                );
              })
            )}
          </div>
        )}
      </div>

      {/* Choose Box */}
      <select
        value={value}
        onChange={(e) => {
          onChange(e.target.value);
          setQuery('');
          setIsOpen(false);
        }}
        required={required}
        className="w-full px-3.5 py-2 text-sm border border-[#D4DDE8] rounded-xl bg-white focus:outline-none focus:border-[#14181F]"
      >
        <option value="">
          {hasQuery
            ? filteredOptions.length > 0
              ? `Choose from ${filteredOptions.length} match${filteredOptions.length === 1 ? '' : 'es'}...`
              : emptyMessage
            : placeholder}
        </option>
        {selectOptions.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </select>
    </div>
  );
};
