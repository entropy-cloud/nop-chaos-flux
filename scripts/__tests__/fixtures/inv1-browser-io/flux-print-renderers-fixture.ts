export async function loadPrintTemplates() {
  return fetch('/api/print-templates');
}
