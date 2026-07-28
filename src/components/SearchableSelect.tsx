'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, Search, X } from 'lucide-react';

interface SearchableSelectProps {
  options: readonly string[];
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  searchPlaceholder?: string;
  emptyMessage?: string;
  name?: string;
  id?: string;
}

export default function SearchableSelect({
  options,
  value,
  onChange,
  placeholder = 'Search and select...',
  searchPlaceholder = 'Type to search...',
  emptyMessage = 'No match found',
  name,
  id
}: SearchableSelectProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter((opt) => opt.toLowerCase().includes(q));
  }, [options, query]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
        setQuery('');
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleSelect = (opt: string) => {
    onChange(opt);
    setOpen(false);
    setQuery('');
  };

  const handleClear = (e: React.MouseEvent) => {
    e.stopPropagation();
    onChange(options[0] || '');
    setQuery('');
    setOpen(false);
  };

  return (
    <div ref={containerRef} style={{ position: 'relative', width: '100%' }}>
      {name && <input type="hidden" name={name} value={value} />}

      <button
        type="button"
        id={id}
        className="form-select"
        onClick={() => {
          setOpen((prev) => !prev);
          setTimeout(() => inputRef.current?.focus(), 0);
        }}
        style={{
          width: '100%',
          textAlign: 'left',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '0.35rem',
          backgroundImage: 'none',
          paddingRight: '0.55rem'
        }}
        aria-haspopup="listbox"
        aria-expanded={open}
      >
        <span
          style={{
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
            flex: 1,
            color: value ? 'var(--text-primary)' : 'var(--text-muted)'
          }}
        >
          {value || placeholder}
        </span>
        <span style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', flexShrink: 0 }}>
          {value && (
            <span
              role="button"
              tabIndex={0}
              onClick={handleClear}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') handleClear(e as unknown as React.MouseEvent);
              }}
              style={{
                display: 'inline-flex',
                color: 'var(--text-muted)',
                cursor: 'pointer',
                padding: '0.15rem'
              }}
              aria-label="Reset selection"
            >
              <X size={12} />
            </span>
          )}
          <ChevronDown
            size={14}
            style={{
              color: 'var(--text-muted)',
              transform: open ? 'rotate(180deg)' : 'none',
              transition: 'transform 0.15s ease'
            }}
          />
        </span>
      </button>

      {open && (
        <div
          style={{
            position: 'absolute',
            zIndex: 50,
            top: 'calc(100% + 4px)',
            left: 0,
            right: 0,
            background: 'var(--bg-card, var(--bg-input))',
            border: '1px solid var(--border-medium)',
            borderRadius: 'var(--radius-sm)',
            boxShadow: 'var(--shadow-md, 0 8px 24px rgba(0,0,0,0.12))',
            overflow: 'hidden'
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.5rem',
              padding: '0.4rem 0.55rem',
              borderBottom: '1px solid var(--border-subtle)'
            }}
          >
            <Search size={13} style={{ color: 'var(--text-muted)', flexShrink: 0 }} />
            <input
              ref={inputRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={searchPlaceholder}
              className="form-input"
              style={{
                border: 'none',
                boxShadow: 'none',
                padding: '0.25rem 0',
                background: 'transparent'
              }}
              onKeyDown={(e) => {
                if (e.key === 'Escape') {
                  setOpen(false);
                  setQuery('');
                }
                if (e.key === 'Enter' && filtered.length === 1) {
                  e.preventDefault();
                  handleSelect(filtered[0]);
                }
              }}
            />
          </div>

          <ul
            role="listbox"
            style={{
              listStyle: 'none',
              margin: 0,
              padding: '0.25rem 0',
              maxHeight: 'min(280px, 45vh)',
              overflowY: 'auto'
            }}
          >
            {filtered.length === 0 ? (
              <li
                style={{
                  padding: '0.55rem 0.75rem',
                  color: 'var(--text-muted)',
                  fontSize: '0.8rem'
                }}
              >
                {emptyMessage}
              </li>
            ) : (
              filtered.map((opt) => (
                <li key={opt}>
                  <button
                    type="button"
                    role="option"
                    aria-selected={opt === value}
                    onClick={() => handleSelect(opt)}
                    style={{
                      width: '100%',
                      textAlign: 'left',
                      padding: '0.4rem 0.75rem',
                      border: 'none',
                      cursor: 'pointer',
                      background: opt === value ? 'var(--accent-blue-light)' : 'transparent',
                      color: opt === value ? 'var(--accent-blue)' : 'var(--text-primary)',
                      fontWeight: opt === value ? 600 : 400,
                      fontSize: '0.8rem',
                      fontFamily: 'var(--font-sans)'
                    }}
                    onMouseEnter={(e) => {
                      if (opt !== value) {
                        (e.currentTarget as HTMLButtonElement).style.background = 'var(--bg-input)';
                      }
                    }}
                    onMouseLeave={(e) => {
                      (e.currentTarget as HTMLButtonElement).style.background =
                        opt === value ? 'var(--accent-blue-light)' : 'transparent';
                    }}
                  >
                    {opt}
                  </button>
                </li>
              ))
            )}
          </ul>
        </div>
      )}
    </div>
  );
}
