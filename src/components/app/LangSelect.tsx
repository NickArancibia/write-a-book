import { Segmented } from "../../ui";
import { useLang, useT, type Lang } from "../../i18n";

const OPTIONS: { value: Lang; label: string }[] = [
  { value: "es", label: "Es" },
  { value: "en", label: "En" },
];

export function LangSelect({ size = "sm" }: { size?: "sm" | "md" }) {
  const lang = useLang((s) => s.lang);
  const setLang = useLang((s) => s.setLang);
  const t = useT();
  return <Segmented value={lang} options={OPTIONS} onChange={setLang} ariaLabel={t.sidebar.language} size={size} />;
}
