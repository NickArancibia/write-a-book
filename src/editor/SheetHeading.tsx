import { useLayoutEffect, useRef } from "react";
import { DraftTextArea } from "./DraftInput";

/**
 * The chapter's title at the top of its first page, as it will look in the book. The text starts below it:
 * whoever draws the pages leaves room for `onHeight` pixels. The page counts (see chapterLayout.ts) reserve the same space.
 */
export function SheetHeading({ title, placeholder, autoFocus, onCommit, onHeight, onLeave }: {
  title: string;
  placeholder?: string;
  autoFocus?: boolean;
  onCommit: (title: string) => void;
  onHeight: (height: number) => void;
  /** Enter or down arrow: move on to the text */
  onLeave: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const report = useRef(onHeight);
  report.current = onHeight;

  useLayoutEffect(() => {
    const el = ref.current!;
    const measure = () => report.current(el.offsetHeight);
    measure();
    const resize = new ResizeObserver(measure);
    resize.observe(el);
    return () => resize.disconnect();
  }, []);

  return (
    <div ref={ref} className="chapter-head chapter-head--edit">
      <DraftTextArea
        className="chapter-head__title"
        rows={1}
        value={title}
        placeholder={placeholder}
        aria-label={placeholder}
        autoFocus={autoFocus}
        onCommit={(v) => onCommit(v.replace(/\s*\n\s*/g, " "))}
        onKeyDown={(e) => {
          if (e.key !== "Enter" && e.key !== "ArrowDown") return;
          e.preventDefault();
          onLeave();
        }}
      />
    </div>
  );
}
