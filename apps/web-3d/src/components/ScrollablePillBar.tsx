import { useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

interface ScrollablePillBarProps {
  children: ReactNode;
  className?: string;
  innerClassName?: string;
  style?: CSSProperties;
  innerStyle?: CSSProperties;
  as?: "div" | "nav";
  scrollStep?: number;
  ariaLabel?: string;
}

/**
 * Ergonomic horizontal scrollable bar with automatic edge fade masks and clickable glowing
 * left/right chevron hints whenever off-screen items exist. Zero clutter when all items fit!
 */
export function ScrollablePillBar({
  children,
  className = "",
  innerClassName = "",
  style,
  innerStyle,
  as = "div",
  scrollStep = 170,
  ariaLabel,
}: ScrollablePillBarProps) {
  const scrollerRef = useRef<HTMLDivElement>(null);
  const [canLeft, setCanLeft] = useState(false);
  const [canRight, setCanRight] = useState(false);

  const updateScrollState = useCallback(() => {
    const el = scrollerRef.current;
    if (!el) return;
    const maxScroll = el.scrollWidth - el.clientWidth;
    setCanLeft(el.scrollLeft > 6);
    setCanRight(maxScroll - el.scrollLeft > 6);
  }, []);

  useEffect(() => {
    const el = scrollerRef.current;
    if (!el) return;
    updateScrollState();

    el.addEventListener("scroll", updateScrollState, { passive: true });
    const ro = new ResizeObserver(updateScrollState);
    ro.observe(el);
    window.addEventListener("resize", updateScrollState);

    return () => {
      el.removeEventListener("scroll", updateScrollState);
      ro.disconnect();
      window.removeEventListener("resize", updateScrollState);
    };
  }, [updateScrollState]);

  const scrollByDelta = (delta: number) => {
    scrollerRef.current?.scrollBy({ left: delta, behavior: "smooth" });
  };

  const Container = as;

  return (
    <Container
      className={`scroll-bar-shell ${className}`}
      style={style}
      aria-label={ariaLabel}
    >
      <div
        ref={scrollerRef}
        className={`scroll-bar-track hud-scroll-x ${innerClassName}`}
        style={innerStyle}
      >
        {children}
      </div>

      {canLeft && (
        <div className="scroll-edge-mask left">
          <button
            type="button"
            onClick={() => scrollByDelta(-scrollStep)}
            aria-label="向左滑动查看更多"
            className="scroll-chevron-btn"
          >
            <ChevronLeft size={14} />
          </button>
        </div>
      )}

      {canRight && (
        <div className="scroll-edge-mask right">
          <button
            type="button"
            onClick={() => scrollByDelta(scrollStep)}
            aria-label="向右滑动查看更多"
            className="scroll-chevron-btn pulse-right"
          >
            <ChevronRight size={14} />
          </button>
        </div>
      )}
    </Container>
  );
}
