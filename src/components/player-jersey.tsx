/** Decorative identity, not a real player photograph or official jersey design. */
export function PlayerJersey({ name }: { name: string }) {
  const words = name.trim().split(/\s+/);
  const initials = `${words[0]?.[0] ?? ""}${words.length > 1 ? words[words.length - 1][0] : ""}`;
  return <span className="jersey-art display-font" aria-hidden="true">{initials}</span>;
}
