import { useApp } from "../store";

/** Goes to the top of the home page (also when it's already open, scrolled down). */
export function useGoHome(): () => void {
  const select = useApp((s) => s.select);
  return () => {
    select(null);
    document.querySelector(".main")?.scrollTo({ top: 0, behavior: "smooth" });
  };
}
