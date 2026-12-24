import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown } from 'lucide-react';

export interface SelectOption {
  value: string;
  label: string;
  meta?: string;
}

interface CustomSelectProps {
  value: string;
  options: SelectOption[];
  onChange: (value: string) => void;
  placeholder?: string;
  className?: string;
  size?: 'xs' | 'sm' | 'md';
  ariaLabel?: string;
}

export function CustomSelect({
  value,
  options,
  onChange,
  placeholder = 'Chọn...',
  className = '',
  size = 'sm',
  ariaLabel,
}: CustomSelectProps) {
  const [open, setOpen] = useState(false);
  const [highlightIdx, setHighlightIdx] = useState(-1);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const [coords, setCoords] = useState<{
    top: number;
    left: number;
    width: number;
    openUp: boolean;
  }>({ top: 0, left: 0, width: 180, openUp: false });

  const selected = options.find((o) => o.value === value);

  const updatePosition = () => {
    const el = triggerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const menuMaxH = 260;
    const spaceBelow = window.innerHeight - rect.bottom;
    const openUp = spaceBelow < Math.min(menuMaxH, options.length * 36 + 16) && rect.top > spaceBelow;
    const minW = Math.max(rect.width, 160);
    const maxW = Math.min(340, window.innerWidth - 16);
    const width = Math.min(Math.max(minW, rect.width), maxW);
    const left = Math.max(8, Math.min(rect.left, window.innerWidth - width - 8));
    setCoords({
      top: openUp ? rect.top - 6 : rect.bottom + 6,
      left,
      width,
      openUp,
    });
  };

  useLayoutEffect(() => {
    if (!open) return;
    updatePosition();
    const curIdx = options.findIndex((o) => o.value === value);
    setHighlightIdx(curIdx >= 0 ? curIdx : 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      const t = e.target as Node;
      if (triggerRef.current?.contains(t) || menuRef.current?.contains(t)) return;
      setOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        triggerRef.current?.focus();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setHighlightIdx((i) => Math.min(options.length - 1, i + 1));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setHighlightIdx((i) => Math.max(0, i - 1));
      } else if (e.key === 'Enter' && highlightIdx >= 0 && options[highlightIdx]) {
        e.preventDefault();
        onChange(options[highlightIdx].value);
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    const onScrollOrResize = () => updatePosition();

    window.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('resize', onScrollOrResize);
    window.addEventListener('scroll', onScrollOrResize, true);
    return () => {
      window.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('resize', onScrollOrResize);
      window.removeEventListener('scroll', onScrollOrResize, true);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, highlightIdx, options]);

  const sizeStyles =
    size === 'xs'
      ? 'px-2.5 py-1 text-[11px] rounded-md gap-1.5'
      : size === 'md'
        ? 'px-3 py-2 text-[13px] rounded-lg gap-2'
        : 'px-2.5 py-1.5 text-xs rounded-lg gap-1.5';

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        aria-label={ariaLabel}
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className={`inline-flex items-center justify-between border bg-[#151310] text-left transition-colors ${
          open
            ? 'border-[#e2a241]/70 bg-[#1d1a16] text-[#f3ede0]'
            : 'border-[#353029] hover:border-[#4b4439] text-[#e6dfd1]'
        } ${sizeStyles} ${className}`}
      >
        <span className={`truncate ${selected ? 'text-[#f3ede0]' : 'text-[#8c8477]'}`}>
          {selected ? selected.label : placeholder}
        </span>
        <ChevronDown
          className={`w-3.5 h-3.5 text-[#8c8477] shrink-0 transition-transform ${
            open ? 'rotate-180 text-[#e2a241]' : ''
          }`}
        />
      </button>

      {open &&
        createPortal(
          <div
            ref={menuRef}
            style={{
              position: 'fixed',
              top: coords.top,
              left: coords.left,
              width: coords.width,
              transform: coords.openUp ? 'translateY(-100%)' : undefined,
              zIndex: 100,
            }}
            className="animate-menu-in rounded-xl border border-[#463f35] bg-[#1c1915] shadow-[0_18px_48px_rgba(0,0,0,0.65)] p-1.5 max-h-[260px] overflow-y-auto"
          >
            {options.length === 0 ? (
              <div className="px-2.5 py-2 text-xs text-[#756d61]">Không có lựa chọn</div>
            ) : (
              options.map((opt, idx) => {
                const isSelected = opt.value === value;
                const isHighlighted = idx === highlightIdx;
                return (
                  <button
                    key={`${opt.value}_${idx}`}
                    type="button"
                    onMouseEnter={() => setHighlightIdx(idx)}
                    onClick={() => {
                      onChange(opt.value);
                      setOpen(false);
                    }}
                    className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-left text-xs transition-colors ${
                      isSelected
                        ? 'bg-[#e2a241]/15 text-[#f0be71]'
                        : isHighlighted
                          ? 'bg-[#2a251f] text-[#f3ede0]'
                          : 'text-[#d8d0c2] hover:bg-[#25211c]'
                    }`}
                  >
                    <span className="truncate flex-1">{opt.label}</span>
                    {opt.meta && (
                      <span className="font-mono text-[10px] text-[#8c8477] shrink-0">
                        {opt.meta}
                      </span>
                    )}
                    {isSelected && <Check className="w-3.5 h-3.5 text-[#e2a241] shrink-0" />}
                  </button>
                );
              })
            )}
          </div>,
          document.body,
        )}
    </>
  );
}
