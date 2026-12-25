# Write A Book design system

**Golden rule:** the interface is built only with the components in `src/ui/` and the tokens in
`tokens.css`. No native system controls and no ad-hoc colors/sizes.

## Character

**Bosque** (forest): deep green night with greenish grays, golden brass as the accent.
Headings in inscription-style capitals (Cinzel), long-form text in a reading serif (Newsreader),
interface in a neutral sans (Inter).

## Tokens (`tokens.css`)

| Group | Variables | Use |
|---|---|---|
| Backgrounds | `--bg-0` … `--bg-4` | from deepest (wells, sunken controls) to most elevated (hover, popovers) |
| Text | `--ink-1/2/3` | primary · secondary · tertiary/placeholder |
| Accent | `--accent`, `--accent-hover`, `--accent-press`, `--accent-soft`, `--accent-softer`, `--on-accent` | main action, selection, focus |
| Main button | `--primary(-hover/-press)`, `--on-primary` | old bronze: flat and muted, never bright gold |
| States | `--amber(-soft)` pending items/warnings · `--rust(-soft)` danger · `--blue` grammar suggestions · `--comment(-soft/-strong)` the writer's comments on the text (see-through, so the selection shows) |
| Lines | `--line`, `--line-strong` | borders and dividers |
| Typography | `--font-ui` (Inter) · `--font-display` (Cinzel) · `--font-prose` (Newsreader) · `--display-*`, `--label-*` · `--text-2xs` … `--text-4xl` |
| Space | `--space-1` (4px) … `--space-8` (56px) |
| Radii | `--radius-xs/sm/md/lg/pill` |
| Shadows | `--shadow-1/2/pop`, `--focus-ring` |
| Motion | `--dur-fast/dur/dur-slow`, `--ease-out`, `--ease-spring` |

Light by default; the writer switches to dark next to the language (`data-mode` on `<html>`, see `theme.ts`). In light mode,
cards and fields are lighter than the page, and pages of text are the lightest of all.

## Components (`index.ts`)

| Component | What for | Instead of |
|---|---|---|
| `Button` (primary · secondary · ghost · danger · quiet-danger; sm · md · lg) | actions | a bare `<button>` |
| `IconButton` (required label → tooltip) | icon actions | native `title=""` |
| `Tooltip` | hover hints | native `title=""` |
| `Field` + `TextInput` / `TextArea` | forms | bare inputs |
| `DisplayInput` | large editable titles | |
| `TextArea appearance="page"` | writing page | |
| `Select` (with search, hierarchy, `heading` group titles and `custom` values typed by hand) | picking from a list | native `<select>` |
| `Segmented` | 2–4 mutually exclusive options (language, mode) | radios / select |
| `Chip`, `Badge` | relations, tags, entity type | |
| `Modal` (md · lg), `ConfirmDialog` | dialogs | native `alert/confirm` |
| `Checkbox` (with indeterminate state) | check / select | native checkbox |
| `Heading` | non-editable page title | a bare `<h1>` |
| `Toolbar`, `ToolbarButton`, `ToolbarDivider` | editor floating menu, action bars | |
| `Menu` | an item's actions: right-click and the ⋯ button (always the same in both) | native context menu |
| `Drawer`, `PanelSection` | non-modal side panel (e.g. map region) | |
| `Swatches` | picking a color from a fixed palette | `<input type=color>` |
| `Stepper` | small numbers with − / + | `<input type=number>` |
| `Avatar` | character (initials, stable color per name) | |

## Rules

- Field labels: small caps (`.ui-field__label`), they turn green on focus.
- Only one `primary` button per view.
- Bright brass (`--accent`) only for small things (text, icons, lines, progress), never as the fill of a button or switch;
  no gradients or sheen on controls.
- Every destructive action goes through `ConfirmDialog` with `danger`.
- Icons come from `lucide-react`, size 14–16 in the interface, default stroke.
- No `transform` on card hovers: WebKitGTK sometimes stops painting them during the transition.
- No colored side borders to highlight cards or items (it looks generic): use background, typography or an icon.
- Pending items: wavy amber underline (`.pending-mark`), the same in the editor and in lists.
- Comments: soft green background with a thin line under it (`.comment-mark`), stronger while open.
- Respect `prefers-reduced-motion` (already handled in `components.css`).
