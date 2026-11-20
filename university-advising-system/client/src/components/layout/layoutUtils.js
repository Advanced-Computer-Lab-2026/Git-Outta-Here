/** First letter of the first and last word of a name, upper-cased ("Ada Lovelace" -> "AL"). */
export function getInitials(name) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return parts
    .map((part, index) => (index === 0 || index === parts.length - 1 ? part.charAt(0) : ''))
    .join('')
    .toUpperCase();
}
