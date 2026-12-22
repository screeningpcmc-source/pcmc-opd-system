import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  List,
  X,
  ArrowUp,
  ArrowDown,
  ChevronLeft,
} from 'lucide-react';

interface JumpSectionItem {
  id: string;
  label: string;
  element: HTMLElement;
}

interface FloatingSectionJumpProps {
  activeTab: string;
  activeTabLabel: string;
}

const STORAGE_POS_KEY = 'pcmc_edge_jump_top_pct';

function cleanHeadingText(raw: string): string {
  const txt = String(raw || '')
    .replace(/\s+/g, ' ')
    .trim();
  if (txt.length <= 52) return txt;
  return `${txt.slice(0, 50).trim()}…`;
}

function collectVisibleSections(): JumpSectionItem[] {
  const root = document.querySelector<HTMLElement>('.macos-gg-window-body');
  if (!root) return [];

  const isVisible = (el: HTMLElement): boolean => {
    if (el.closest('.fixed, [role="dialog"], [aria-hidden="true"], .no-jump')) return false;
    const style = window.getComputedStyle(el);
    if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') {
      return false;
    }
    const rect = el.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0;
  };

  // Prefer explicit data-jump-label landmarks when provided (e.g. Admin Panel 1..6)
  const explicitEls = Array.from(root.querySelectorAll<HTMLElement>('[data-jump-label]')).filter(
    isVisible
  );

  const rawTargets: Array<{ el: HTMLElement; label: string }> =
    explicitEls.length >= 2
      ? explicitEls.map((el) => ({
          el,
          label: cleanHeadingText(el.getAttribute('data-jump-label') || ''),
        }))
      : Array.from(root.querySelectorAll<HTMLElement>('h2, h3'))
          .filter(isVisible)
          .filter((el) => {
            // Skip headings inside small stat cards or nested duplicate headers
            const rect = el.getBoundingClientRect();
            return rect.width >= 80 && rect.height >= 12;
          })
          .map((el) => ({
            el,
            label: cleanHeadingText(el.textContent || ''),
          }));

  const seenLabels = new Set<string>();
  const items: JumpSectionItem[] = [];

  rawTargets.forEach(({ el, label }, idx) => {
    if (!label || label.length < 2) return;
    // Skip pure numeric/counter-only headings
    if (/^[\d\s.,%+\-–()/:]+$/.test(label)) return;
    const normKey = label.toLowerCase();
    if (seenLabels.has(normKey)) return;
    seenLabels.add(normKey);

    items.push({
      id: el.id || `jump-sec-${idx}`,
      label,
      element: el,
    });
  });

  return items;
}

export const FloatingSectionJump: React.FC<FloatingSectionJumpProps> = ({
  activeTab,
  activeTabLabel,
}) => {
  const [isOpen, setIsOpen] = useState<boolean>(false);
  const [sections, setSections] = useState<JumpSectionItem[]>([]);
  const [activeIdx, setActiveIdx] = useState<number>(0);
  const [topPct, setTopPct] = useState<number>(() => {
    try {
      const saved = Number(localStorage.getItem(STORAGE_POS_KEY));
      if (Number.isFinite(saved) && saved >= 18 && saved <= 78) return saved;
    } catch {
      // ignore storage errors
    }
    return 48;
  });

  const dragStateRef = useRef<{
    active: boolean;
    moved: boolean;
    startY: number;
    startPct: number;
  }>({
    active: false,
    moved: false,
    startY: 0,
    startPct: 48,
  });

  const refreshSections = useCallback(() => {
    const found = collectVisibleSections();
    setSections(found);
    return found;
  }, []);

  // Update active section indicator based on current scroll position
  const updateActiveSection = useCallback((list: JumpSectionItem[]) => {
    if (list.length === 0) {
      setActiveIdx(0);
      return;
    }
    const anchorY = 140;
    let current = 0;
    for (let i = 0; i < list.length; i++) {
      const el = list[i].element;
      if (!el.isConnected) continue;
      const top = el.getBoundingClientRect().top;
      if (top <= anchorY) {
        current = i;
      } else {
        break;
      }
    }
    setActiveIdx(current);
  }, []);

  // Re-scan when active tab changes
  useEffect(() => {
    setIsOpen(false);
    const timer = window.setTimeout(() => {
      const found = refreshSections();
      updateActiveSection(found);
    }, 150);
    return () => window.clearTimeout(timer);
  }, [activeTab, refreshSections, updateActiveSection]);

  // Track scroll position to keep current section highlighted
  useEffect(() => {
    let rafId = 0;
    const onScroll = () => {
      if (rafId) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = 0;
        if (sections.length > 0) {
          updateActiveSection(sections);
        }
      });
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [sections, updateActiveSection]);

  // Close drawer on Escape key
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen]);

  const handleToggleOpen = () => {
    if (!isOpen) {
      const found = refreshSections();
      updateActiveSection(found);
      setIsOpen(true);
    } else {
      setIsOpen(false);
    }
  };

  const handleJumpTo = (item: JumpSectionItem, idx: number) => {
    setActiveIdx(idx);
    setIsOpen(false);
    if (!item.element.isConnected) return;
    const rect = item.element.getBoundingClientRect();
    const targetTop = Math.max(0, rect.top + window.scrollY - 88);
    window.scrollTo({ top: targetTop, behavior: 'smooth' });
  };

  const handleScrollEdge = (dir: 'top' | 'bottom') => {
    setIsOpen(false);
    if (dir === 'top') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else {
      window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'smooth' });
    }
  };

  // Drag handle vertically along right edge (Samsung Edge Panel style)
  const handlePointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    dragStateRef.current = {
      active: true,
      moved: false,
      startY: e.clientY,
      startPct: topPct,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (!dragStateRef.current.active) return;
    const dy = e.clientY - dragStateRef.current.startY;
    if (Math.abs(dy) > 6) {
      dragStateRef.current.moved = true;
    }
    if (!dragStateRef.current.moved) return;
    const vh = Math.max(400, window.innerHeight);
    const nextPct = Math.min(78, Math.max(18, dragStateRef.current.startPct + (dy / vh) * 100));
    setTopPct(nextPct);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (!dragStateRef.current.active) return;
    const wasMoved = dragStateRef.current.moved;
    dragStateRef.current.active = false;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore if already released
    }
    if (wasMoved) {
      try {
        localStorage.setItem(STORAGE_POS_KEY, String(Math.round(topPct)));
      } catch {
        // ignore storage errors
      }
    } else {
      handleToggleOpen();
    }
  };

  const handleKeyPress = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      handleToggleOpen();
    }
  };

  return (
    <div className="no-print">
      {/* Click-outside backdrop when expanded */}
      {isOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-900/15 backdrop-blur-[1px] transition-opacity"
          onClick={() => setIsOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Samsung Edge-style Floating Right Handle (follows scroll & vertically draggable) */}
      {!isOpen && (
        <button
          type="button"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          onKeyDown={handleKeyPress}
          style={{ top: `${topPct}%` }}
          aria-label="เปิดทางลัดข้ามไปหัวข้อ"
          title="ข้ามไปหัวข้อ (กดเพื่อเปิด • ลากขึ้น/ลงเพื่อปรับตำแหน่ง)"
          className="fixed right-0 -translate-y-1/2 z-40 touch-none select-none group flex flex-col items-center justify-center gap-1.5 w-7 sm:w-8 py-3 rounded-l-2xl bg-slate-900/72 hover:bg-teal-800/90 text-white shadow-lg ring-1 ring-white/25 backdrop-blur-md cursor-pointer transition-[background-color,width,box-shadow] duration-150 hover:w-9"
        >
          <span className="w-1 h-5 rounded-full bg-white/75 group-hover:bg-white transition-colors" />
          <List className="w-3.5 h-3.5 text-white/95 shrink-0" />
          <ChevronLeft className="w-3 h-3 text-white/80 shrink-0 -mt-1" />
        </button>
      )}

      {/* Expanded Edge Shortcut Panel */}
      {isOpen && (
        <aside
          role="dialog"
          aria-label="ทางลัดข้ามไปหัวข้อ"
          style={{ top: `${Math.min(Math.max(topPct, 28), 64)}%` }}
          className="fixed right-2 sm:right-3 -translate-y-1/2 z-50 w-[84vw] max-w-[300px] max-h-[68vh] flex flex-col rounded-2xl bg-white/95 backdrop-blur-xl border border-slate-200/90 shadow-2xl overflow-hidden"
        >
          {/* Header */}
          <div className="px-4 py-3 bg-slate-900 text-white flex items-center justify-between gap-2 shrink-0">
            <div className="min-w-0">
              <div className="text-xs font-bold flex items-center gap-1.5">
                <List className="w-3.5 h-3.5 text-teal-300 shrink-0" />
                <span>ข้ามไปหัวข้อ</span>
              </div>
              <div className="text-[11px] text-slate-300 truncate mt-0.5">
                {activeTabLabel}
              </div>
            </div>
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              aria-label="ปิดทางลัด"
              className="w-7 h-7 rounded-lg hover:bg-white/15 flex items-center justify-center cursor-pointer shrink-0 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Section List */}
          <div className="flex-1 overflow-y-auto p-2 space-y-1">
            {sections.length === 0 ? (
              <div className="px-3 py-6 text-center text-xs text-slate-400">
                ไม่พบหัวข้อเพิ่มเติมในหน้านี้
              </div>
            ) : (
              sections.map((item, idx) => {
                const isActive = idx === activeIdx;
                return (
                  <button
                    key={`${item.id}-${idx}`}
                    type="button"
                    onClick={() => handleJumpTo(item, idx)}
                    className={`w-full text-left px-3 py-2.5 rounded-xl text-xs flex items-center gap-2.5 transition-colors cursor-pointer ${
                      isActive
                        ? 'bg-teal-50 text-teal-900 font-bold ring-1 ring-teal-500/25'
                        : 'text-slate-700 hover:bg-slate-100 hover:text-slate-950 font-medium'
                    }`}
                  >
                    <span
                      className={`w-5 h-5 rounded-md text-[10.5px] font-bold flex items-center justify-center shrink-0 tabular-nums ${
                        isActive
                          ? 'bg-teal-700 text-white'
                          : 'bg-slate-100 text-slate-500'
                      }`}
                    >
                      {idx + 1}
                    </span>
                    <span className="leading-snug line-clamp-2 flex-1">{item.label}</span>
                  </button>
                );
              })
            )}
          </div>

          {/* Footer Quick Scroll Top / Bottom */}
          <div className="px-2.5 py-2 border-t border-slate-100 bg-slate-50/90 grid grid-cols-2 gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => handleScrollEdge('top')}
              className="py-2 px-2.5 rounded-lg bg-white hover:bg-slate-100 border border-slate-200 text-xs font-semibold text-slate-700 inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
            >
              <ArrowUp className="w-3.5 h-3.5 text-slate-500" />
              <span>บนสุด</span>
            </button>
            <button
              type="button"
              onClick={() => handleScrollEdge('bottom')}
              className="py-2 px-2.5 rounded-lg bg-white hover:bg-slate-100 border border-slate-200 text-xs font-semibold text-slate-700 inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
            >
              <ArrowDown className="w-3.5 h-3.5 text-slate-500" />
              <span>ล่างสุด</span>
            </button>
          </div>
        </aside>
      )}
    </div>
  );
};
