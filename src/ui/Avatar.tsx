const TONES = ["#7f9f6b", "#c09a4e", "#a8735a", "#6f8fa3", "#8c7aa0", "#5f9488", "#9a6b6b", "#8a8f5a"];

function hash(s: string) {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return Math.abs(h);
}

/** The person's color (same as their avatar). */
export const avatarTone = (name: string) => TONES[hash(name) % TONES.length];

export function initials(name: string) {
  const words = name.replace(/\(.*?\)/g, "").trim().split(/\s+/).filter(Boolean);
  if (!words.length) return "?";
  return (words[0][0] + (words.length > 1 ? words[words.length - 1][0] : "")).toUpperCase();
}

/** Circle with initials; the color comes from the name (always the same for the same person). */
export function Avatar({ name, size = 26 }: { name: string; size?: number }) {
  return (
    <span
      className="ui-avatar"
      aria-hidden="true"
      style={{ width: size, height: size, fontSize: size * 0.4, ["--avatar" as string]: TONES[hash(name) % TONES.length] }}
    >
      {initials(name)}
    </span>
  );
}
