/** The element that scrolls the screen `el` is in: the main area, or a view's own scroller (`data-scroller`). */
export function scrollerOf(el: Element): HTMLElement | null {
  return el.closest<HTMLElement>("[data-scroller], .main");
}
