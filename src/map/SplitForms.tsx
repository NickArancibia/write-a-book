import type { Dispatch, SetStateAction } from "react";
import { useT, type Dict } from "../i18n";
import { Button, Drawer, Field, PanelSection, Segmented, Stepper } from "../ui";
import { DraftInput } from "../editor/DraftInput";
import { newSeed } from "./generation";
import type { Dividing, Generating, Rough } from "./types";

const bordersOptions = (t: Dict): { value: Rough; label: string }[] =>
  [{ value: "low", label: t.map.bordersStraight }, { value: "mid", label: t.map.bordersNatural }, { value: "high", label: t.map.bordersRugged }];
const sizesOptions = (t: Dict) => [{ value: "even", label: t.map.sizesEven }, { value: "varied", label: t.map.sizesVaried }];

/** Side drawer of "Generar territorio" (Generate territory) */
export function GenerateDrawer({ generating, setGenerating, onApply }: {
  generating: Generating;
  setGenerating: Dispatch<SetStateAction<Generating | null>>;
  onApply: () => void;
}) {
  const t = useT();
  return (
    <Drawer
      closeLabel={t.find.close}
      onClose={() => setGenerating(null)}
      title={t.map.generateTitle}
      footer={
        <>
          <Button size="sm" variant="ghost" onClick={() => setGenerating({ ...generating, seed: newSeed() })}>{t.map.another}</Button>
          <span style={{ flex: 1 }} />
          <Button size="sm" variant="ghost" onClick={() => setGenerating(null)}>{t.common.cancel}</Button>
          <Button size="sm" variant="primary" onClick={onApply}>{t.map.createTerritory}</Button>
        </>
      }
    >
      <div className="divide-form">
        <Field label={t.map.generateName}>
          <DraftInput value={generating.name} onCommit={(name) => setGenerating((g) => g && { ...g, name })} />
        </Field>
        <Field as="div" label={t.map.coast}>
          <Segmented size="md" ariaLabel={t.map.coast} value={generating.coast} onChange={(coast) => setGenerating({ ...generating, coast })}
            options={[{ value: "low", label: t.map.coastSoft }, { value: "mid", label: t.map.coastNatural }, { value: "high", label: t.map.coastRugged }]} />
        </Field>
        <Field as="div" label={t.map.size}>
          <Segmented size="md" ariaLabel={t.map.size} value={generating.size} onChange={(size) => setGenerating({ ...generating, size })}
            options={[{ value: "large", label: t.map.sizeLarge }, { value: "medium", label: t.map.sizeMedium }, { value: "small", label: t.map.sizeSmall }]} />
        </Field>
        <Field as="div" label={t.map.parts}>
          <Stepper value={generating.parts} min={1} max={40} ariaLabel={t.map.parts} onChange={(parts) => setGenerating({ ...generating, parts })} />
        </Field>
        {generating.parts > 1 && (
          <>
            <Field label={t.map.partPrefix}>
              <DraftInput value={generating.prefix} onCommit={(prefix) => setGenerating((g) => g && { ...g, prefix })} />
            </Field>
            <Field as="div" label={t.map.borders}>
              <Segmented size="md" ariaLabel={t.map.borders} value={generating.borders} onChange={(borders) => setGenerating({ ...generating, borders })}
                options={bordersOptions(t)} />
            </Field>
            <Field as="div" label={t.map.sizes}>
              <Segmented size="md" ariaLabel={t.map.sizes} value={generating.even ? "even" : "varied"} onChange={(v) => setGenerating({ ...generating, even: v === "even" })}
                options={sizesOptions(t)} />
            </Field>
          </>
        )}
        <p className="divide-hint">{t.map.generateHint}</p>
      </div>
    </Drawer>
  );
}

/** "Dividir" (Split) form, shown inside the selected area's drawer */
export function DivideForm({ dividing, setDividing, onApply }: {
  dividing: Dividing;
  setDividing: Dispatch<SetStateAction<Dividing | null>>;
  onApply: () => void;
}) {
  const t = useT();
  return (
    <PanelSection title={t.map.divideTitle}>
      <div className="divide-form">
        <Field as="div" label={t.map.parts}>
          <Stepper value={dividing.n} min={2} max={40} ariaLabel={t.map.parts} onChange={(n) => setDividing({ ...dividing, n })} />
        </Field>
        <Field label={t.map.partPrefix}>
          <DraftInput value={dividing.prefix} onCommit={(prefix) => setDividing((d) => d && { ...d, prefix })} />
        </Field>
        <Field as="div" label={t.map.borders}>
          <Segmented size="md" ariaLabel={t.map.borders} value={dividing.borders} onChange={(borders) => setDividing({ ...dividing, borders })}
            options={bordersOptions(t)} />
        </Field>
        <Field as="div" label={t.map.sizes}>
          <Segmented size="md" ariaLabel={t.map.sizes} value={dividing.even ? "even" : "varied"} onChange={(v) => setDividing({ ...dividing, even: v === "even" })}
            options={sizesOptions(t)} />
        </Field>
        <p className="divide-hint">{t.map.divideHint}</p>
        <div className="divide-actions">
          <Button size="sm" variant="ghost" onClick={() => setDividing({ ...dividing, seed: dividing.seed + 1 })}>{t.map.reroll}</Button>
          <span style={{ flex: 1 }} />
          <Button size="sm" variant="ghost" onClick={() => setDividing(null)}>{t.common.cancel}</Button>
          <Button size="sm" variant="primary" onClick={onApply}>{t.map.apply}</Button>
        </div>
      </div>
    </PanelSection>
  );
}
