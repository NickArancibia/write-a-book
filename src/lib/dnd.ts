import { PointerSensor, useSensor, useSensors, type DragEndEvent, type DragMoveEvent } from "@dnd-kit/core";

/** How far (px) the pointer must move before a press becomes a drag. */
const DRAG_DISTANCE = 5;

/** Pointer sensors that only start a drag after a short move, so a plain click on a draggable row still selects it. */
export function usePointerSensors() {
  return useSensors(useSensor(PointerSensor, { activationConstraint: { distance: DRAG_DISTANCE } }));
}

/**
 * Where a dragged item would land relative to the row under the pointer (`rect`):
 * upper half "before", lower half "after". With `nestable` (rows that accept children)
 * the top 30% is "before", the bottom 30% "after" and the middle "inside".
 */
export function dropPosition(ev: DragMoveEvent | DragEndEvent, rect: { top: number; height: number }): "before" | "after";
export function dropPosition(ev: DragMoveEvent | DragEndEvent, rect: { top: number; height: number }, nestable: boolean): "before" | "after" | "inside";
export function dropPosition(ev: DragMoveEvent | DragEndEvent, rect: { top: number; height: number }, nestable = false) {
  // dnd-kit gives the event that started the drag plus how far it has moved since
  const pointerY = (ev.activatorEvent as PointerEvent).clientY + ev.delta.y;
  const rel = (pointerY - rect.top) / rect.height;
  return nestable ? (rel < 0.3 ? "before" : rel > 0.7 ? "after" : "inside") : rel < 0.5 ? "before" : "after";
}
