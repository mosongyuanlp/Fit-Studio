// Optional local-only geometry and thumbnail payload. Source builds ship without it.
export function readLocalPack() {
  const raw = document.getElementById('localPack')?.textContent;
  return raw?.trim() ? JSON.parse(raw) : {};
}
