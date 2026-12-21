import { useLayoutEffect, useRef, useState } from "react";
import { DEFAULT_TEXT_PROPS, type Region } from "../model/types";
import type { Pt } from "./geometry";

/** Texts drawn on the map canvas (they measure themselves after rendering to size their hit boxes). */

/** Free map text: multi-line, can be tilted; its box shows when selected. */
export function MapText({ region, selected, movable, onPointerDown }: {
  region: Region; selected: boolean; movable: boolean; onPointerDown: (e: React.PointerEvent) => void;
}) {
  const ref = useRef<SVGTextElement>(null);
  const [box, setBox] = useState<{ x: number; y: number; width: number; height: number } | null>(null);
  const props = region.props ?? DEFAULT_TEXT_PROPS;
  const lines = (region.text ?? "").split("\n");
  const [x, y] = region.points[0];
  // The box is measured with the text already drawn (it changes with text, size and style)
  useLayoutEffect(() => {
    const b = ref.current?.getBBox();
    setBox(b ? { x: b.x, y: b.y, width: b.width, height: b.height } : null);
  }, [region.text, props.size, props.font]);
  const pad = props.size * 0.25;
  const empty = !(region.text ?? "").trim();
  return (
    <g transform={`translate(${x} ${y}) rotate(${props.angle})`} className={`map-text map-text--${props.font} ${selected ? "is-selected" : ""}`}
      style={{ ["--text-color" as string]: region.color || undefined, cursor: movable ? "move" : undefined }}>
      {box && (
        <rect className="map-text__hit" x={box.x - pad} y={box.y - pad} width={box.width + pad * 2} height={box.height + pad * 2}
          rx={pad * 0.6} onPointerDown={onPointerDown} />
      )}
      <text ref={ref} className={empty ? "map-text__label is-empty" : "map-text__label"} fontSize={props.size} textAnchor="middle" pointerEvents="none">
        {lines.map((line, i) => (
          <tspan key={i} x={0} dy={i === 0 ? `${0.35 - ((lines.length - 1) * 1.2) / 2}em` : "1.2em"}>{line || "\u00a0"}</tspan>
        ))}
      </text>
    </g>
  );
}

/** An area's name; if movable, it has a box to grab it by (not just the letters). */
export function AreaLabel({ at: [x, y], natural, fontSize, name, onPointerDown }: {
  at: Pt; natural: boolean; fontSize: number; name: string; onPointerDown?: (e: React.PointerEvent) => void;
}) {
  const ref = useRef<SVGTextElement>(null);
  const [box, setBox] = useState<{ x: number; y: number; width: number; height: number } | null>(null);
  useLayoutEffect(() => {
    if (!onPointerDown) return;
    const b = ref.current?.getBBox();
    setBox(b ? { x: b.x - x, y: b.y - y, width: b.width, height: b.height } : null);
  }, [name, fontSize, !!onPointerDown]); // eslint-disable-line react-hooks/exhaustive-deps
  const pad = fontSize * 0.3;
  return (
    <g className={onPointerDown ? "area-label is-movable" : "area-label"}>
      {onPointerDown && box && (
        <rect className="area-label__hit" x={x + box.x - pad} y={y + box.y - pad} width={box.width + pad * 2} height={box.height + pad * 2}
          rx={pad * 0.6} onPointerDown={onPointerDown} />
      )}
      <text ref={ref} x={x} y={y} className={natural ? "region-label region-label--natural" : "region-label"}
        fontSize={fontSize} textAnchor="middle" dominantBaseline="middle">
        {name}
      </text>
    </g>
  );
}

/** Ghost label: the pill fits the actual text width. */
export function GhostLabel({ x, y, label, hint, center }: { x: number; y: number; label: string; hint: string; center?: boolean }) {
  const text = useRef<SVGTextElement>(null);
  const [w, setW] = useState(0);
  useLayoutEffect(() => setW((text.current?.getComputedTextLength() ?? 0) + 20), [label, hint]);
  return (
    <g transform={`translate(${center ? x - w / 2 : x} ${y})`}>
      <rect className="ghost__pill" x={0} y={0} rx={11} height={22} width={w} />
      <text ref={text} className="ghost__label" x={10} y={15}>{label}<tspan className="ghost__hint"> · {hint}</tspan></text>
    </g>
  );
}
