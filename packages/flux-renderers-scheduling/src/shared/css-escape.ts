export function escapeCssAttrValue(value: string): string {
  if (typeof CSS !== 'undefined' && typeof CSS.escape === 'function') {
    return CSS.escape(`a${value}`).slice(1);
  }
  return value.replace(/["\\\n\r\f]/g, '\\$&');
}
