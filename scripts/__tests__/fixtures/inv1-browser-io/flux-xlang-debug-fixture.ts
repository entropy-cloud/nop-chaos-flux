export function openDebugChannel(url: string) {
  return new WebSocket(url);
}
