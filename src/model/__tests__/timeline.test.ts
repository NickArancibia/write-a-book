import { describe, expect, it } from "vitest";
import { eraOfEvents, insertEvent, itemKey, moveItem, normalizeTimeline, parseTimeline, type TimelineItem } from "../timeline";

const ev = (id: string): TimelineItem => ({ kind: "event", id });
const era = (id: string, collapsed = false): TimelineItem => ({ kind: "era", id, name: id.toUpperCase(), collapsed: collapsed || undefined });
const keys = (items: TimelineItem[]) => items.map(itemKey).join(" ");

describe("parseTimeline", () => {
  it("tolerates empty or broken values", () => {
    expect(parseTimeline(null).items).toEqual([]);
    expect(parseTimeline("no es json").items).toEqual([]);
    expect(parseTimeline('{"items": 3}').items).toEqual([]);
  });
  it("reads events and eras", () => {
    const tl = parseTimeline(JSON.stringify({ items: [{ kind: "era", id: "a", name: "Antes" }, { kind: "event", id: "e1" }, { kind: "unknown", id: "x" }] }));
    expect(keys(tl.items)).toBe("era:a event:e1");
  });
});

describe("normalizeTimeline", () => {
  it("removes deleted and duplicate events, and appends new ones at the end by creation order", () => {
    const events = [
      { id: "e1", sort: 1, createdAt: "2026-01-01" },
      { id: "e3", sort: 0, createdAt: "2026-01-03" },
      { id: "e4", sort: 0, createdAt: "2026-01-02" },
    ];
    const out = normalizeTimeline({ items: [era("a"), ev("e1"), ev("e2"), ev("e1")] }, events);
    expect(keys(out)).toBe("era:a event:e1 event:e4 event:e3");
  });
});

describe("moveItem", () => {
  const items = [ev("x"), era("a"), ev("a1"), ev("a2"), era("b"), ev("b1")];

  it("moves an event before or after another", () => {
    expect(keys(moveItem(items, "event:b1", "event:a1", "before"))).toBe("event:x era:a event:b1 event:a1 event:a2 era:b");
    expect(keys(moveItem(items, "event:x", "event:a2", "after"))).toBe("era:a event:a1 event:a2 event:x era:b event:b1");
  });

  it("an event dropped after an era's title becomes the first in it", () => {
    expect(keys(moveItem(items, "event:x", "era:b", "after"))).toBe("era:a event:a1 event:a2 era:b event:x event:b1");
  });

  it("an event dropped on a collapsed era goes to the end of that era", () => {
    const folded = [ev("x"), era("a", true), ev("a1"), ev("a2"), era("b"), ev("b1")];
    expect(keys(moveItem(folded, "event:b1", "era:a", "after"))).toBe("event:x era:a event:a1 event:a2 event:b1 era:b");
  });

  it("an era moves with its events", () => {
    expect(keys(moveItem(items, "era:b", "era:a", "before"))).toBe("event:x era:b event:b1 era:a event:a1 event:a2");
    expect(keys(moveItem(items, "era:a", "era:b", "after"))).toBe("event:x era:b event:b1 era:a event:a1 event:a2");
  });

  it("dropping an era inside itself changes nothing", () => {
    expect(moveItem(items, "era:a", "event:a2", "after")).toBe(items);
    expect(moveItem(items, "event:a1", "event:a1", "after")).toBe(items);
  });
});

describe("insertEvent", () => {
  const items = [era("a"), ev("a1"), era("b"), ev("b1")];
  it("at the end of an era or of the whole timeline", () => {
    expect(keys(insertEvent(items, "n", "a"))).toBe("era:a event:a1 event:n era:b event:b1");
    expect(keys(insertEvent(items, "n", null))).toBe("era:a event:a1 era:b event:b1 event:n");
    expect(keys(insertEvent(items, "n", "no-existe"))).toBe("era:a event:a1 era:b event:b1 event:n");
  });
});

describe("eraOfEvents", () => {
  it("each event belongs to the last era above it", () => {
    const m = eraOfEvents([ev("x"), era("a"), ev("a1"), era("b"), ev("b1")]);
    expect(m.has("x")).toBe(false);
    expect(m.get("a1")?.id).toBe("a");
    expect(m.get("b1")?.id).toBe("b");
  });
});
