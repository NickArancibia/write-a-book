import { useBookComments } from "../../hooks/useBookComments";
import { useT } from "../../i18n";
import { ChapterType, chapterNumbers, numberedTitle } from "../../model/documents";
import type { DocMeta } from "../../model/types";
import { useApp } from "../../store";

/** How many comments the book has: separate, so recounting them doesn't redraw the index. */
export function CommentCount({ chapters }: { chapters: DocMeta[] }) {
  const n = useBookComments(chapters).reduce((sum, c) => sum + c.comments.length, 0);
  return n > 0 ? <span className="comment-count">{n}</span> : null;
}

/** Every comment left on the book, by chapter; clicking one goes to its passage (to write, even from reading). */
export function CommentList({ chapters, onPick }: { chapters: DocMeta[]; onPick: () => void }) {
  const t = useT();
  const goTo = useApp((s) => s.goTo);
  const groups = useBookComments(chapters);
  const numbers = chapterNumbers(chapters);

  if (groups.length === 0) return <p className="comment-list__empty">{t.comments.empty}</p>;
  return (
    <div className="comment-list">
      {groups.map(({ chapter, comments }) => {
        const number = numbers[chapter.id];
        const name = chapter.title || (chapter.chapterType === ChapterType.FreePage ? t.manuscript.freePage : t.common.untitled);
        return (
          <section key={chapter.id}>
            <h5 className="comment-list__chapter">{numberedTitle(number, name)}</h5>
            <ul>
              {comments.map((c) => (
                <li key={c.id}>
                  <button type="button" className="comment-list__item"
                    onClick={() => { goTo({ kind: "doc", id: chapter.id }, { field: "content", markId: c.id }); onPick(); }}>
                    <span className="comment-list__text">{c.comment}</span>
                    <span className="comment-list__passage">{c.passage}</span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
