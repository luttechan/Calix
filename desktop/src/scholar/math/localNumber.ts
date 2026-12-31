// Normalize only the parser input. Keep the original text for editors and exports.
export function mathInput(text: string) {
  if (!/[٠-٩۰-۹٫،؛]/u.test(text)) return text;
  return text.replace(/[٠-٩۰-۹]/gu, digit => String(digit.charCodeAt(0) & 15))
    .replaceAll("٫", ".").replaceAll("،", ",").replaceAll("؛", ";");
}
