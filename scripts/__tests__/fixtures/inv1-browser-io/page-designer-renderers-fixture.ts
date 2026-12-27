export async function loadDesignTokens() {
  return fetch('/api/design-tokens');
}
