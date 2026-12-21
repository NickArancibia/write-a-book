import { Moon, Sun } from "lucide-react";
import { useT } from "../../i18n";
import { useLightMode } from "../../hooks/useLightMode";
import { IconButton } from "../../ui";

/** Switches between light and dark mode. */
export function ModeToggle() {
  const t = useT();
  const light = useLightMode((s) => s.on);
  const toggle = useLightMode((s) => s.toggle);
  return <IconButton label={light ? t.app.darkMode : t.app.lightMode} icon={light ? <Moon size={15} /> : <Sun size={15} />} onClick={toggle} />;
}
