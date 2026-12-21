import type { ReactNode } from "react";
import { useT } from "../../i18n";
import type { DocMeta } from "../../model/types";
import { Segmented } from "../../ui";
import { CommentCount, CommentList } from "./CommentList";

export type BookPanelTab = "index" | "comments";

/** Panel next to the pages of the whole book: the chapter index or the comments. */
export function BookPanel({ tab, onTab, chapters, floating, onPick, children }: {
  tab: BookPanelTab;
  onTab: (tab: BookPanelTab) => void;
  chapters: DocMeta[];
  /** Over the page instead of next to it */
  floating: boolean;
  /** A comment was chosen */
  onPick: () => void;
  /** The chapter index */
  children: ReactNode;
}) {
  const t = useT();
  return (
    <nav className={`chapter-index ${floating ? "is-floating" : ""}`} aria-label={tab === "index" ? t.wholeBook.index : t.comments.title}>
      <div className="chapter-index__tabs">
        <Segmented<BookPanelTab> size="sm" ariaLabel={t.wholeBook.panel} value={tab} onChange={onTab}
          options={[
            { value: "index", label: t.wholeBook.index },
            { value: "comments", label: <>{t.comments.title}<CommentCount chapters={chapters} /></> },
          ]} />
      </div>
      {tab === "index" ? children : <CommentList chapters={chapters} onPick={onPick} />}
    </nav>
  );
}
