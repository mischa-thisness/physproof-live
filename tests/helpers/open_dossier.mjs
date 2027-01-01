/**
 * Opens a module's dossier as a visitor does: searches for the module, then clicks the first matching row. This waits for the last
 * build, because a dossier shows it only if it is there first.
 */
export const openDossier = (module) => `(() => {
  const search = document.getElementById('q');
  if (!search || !window.__received?.has('main')) return;
  search.value = '${module}';
  search.dispatchEvent(new Event('input', { bubbles: true }));
  search.blur();
  setTimeout(() => {
    const row = [...document.querySelectorAll('#viewport .vrow')].find((r) => r.getClientRects().length);
    row?.click();
  }, 400);
})()`;
