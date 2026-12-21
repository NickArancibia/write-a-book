import { useDeferredValue, useMemo } from "react";
import { useApp } from "../store";
import { commentsIn, type CommentInfo } from "../editor/comments";
import type { DocMeta } from "../model/types";

/** The comments left on a book's chapters, in order (only the chapters that have any). */
export function useBookComments(chapters: DocMeta[]): { chapter: DocMeta; comments: CommentInfo[] }[] {
  const contents = useDeferredValue(useApp((s) => s.contents));
  return useMemo(
    () => chapters.map((chapter) => ({ chapter, comments: commentsIn(contents[chapter.id]) })).filter((c) => c.comments.length > 0),
    [chapters, contents],
  );
}
