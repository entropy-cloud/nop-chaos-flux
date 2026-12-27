export async function loadLanguageAssets() {
  return fetch('/api/xlang-assets');
}
