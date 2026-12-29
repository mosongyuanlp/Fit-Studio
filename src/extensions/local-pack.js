// The offline bundle carries the model bytes, covers and built-in projects as JSON.
export function readLocalPack() {
  const raw = document.getElementById('localPack')?.textContent;
  return raw?.trim() ? JSON.parse(raw) : {};
}
