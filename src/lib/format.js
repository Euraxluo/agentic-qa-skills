const useColor = Boolean(process.stdout.isTTY) && process.env.NO_COLOR === undefined;

function wrap(code, text) {
  const value = String(text);
  return useColor ? `\x1b[${code}m${value}\x1b[0m` : value;
}

export const style = {
  bold: (text) => wrap('1', text),
  dim: (text) => wrap('2', text),
  red: (text) => wrap('31', text),
  green: (text) => wrap('32', text),
  yellow: (text) => wrap('33', text),
  blue: (text) => wrap('34', text),
  magenta: (text) => wrap('35', text),
  cyan: (text) => wrap('36', text),
};

export function shortDigest(digest) {
  if (typeof digest !== 'string') return '(none)';
  const [algorithm, hex] = digest.split(':');
  if (!hex) return digest;
  return `${algorithm}:${hex.slice(0, 12)}…`;
}

export function bulletList(items, limit = 6) {
  const list = Array.isArray(items) ? items : [];
  if (list.length <= limit) return list.join(', ');
  return `${list.slice(0, limit).join(', ')} … +${list.length - limit} more`;
}
