type Edit = { text: string; start: number; end: number };
const commands: Record<string, [string, string, string]> = {
  "∫": ["int(", "exp(-x)", ",0,∞)"],
  "∫∫": ["int2(", "x+y", ",0,1,0,x)"],
  "d/dx": ["diff(", "x^2", ",1)"],
  lim: ["limit(", "sin(x)/x", ",0)"],
  "∑": ["sum(", "1/k^2", ",k,1,∞)"],
  "∏": ["prod(", "1+1/k", ",k,1,10)"],
};

export function editExpression(raw: string, start: number, end: number, key: string): Edit {
  if (key === "AC") return { text: "", start: 0, end: 0 };
  const selected = raw.slice(start, end);
  if (Object.hasOwn(commands, key)) {
    const [prefix, example, suffix] = commands[key];
    const body = selected || example;
    const text = raw.slice(0, start) + prefix + body + suffix + raw.slice(end);
    return { text, start: start + prefix.length, end: start + prefix.length + body.length };
  }
  let token = key,
    back = 0;
  if (key === "⌫") {
    if (start === end && start > 0)
      start -= /[\ud800-\udbff][\udc00-\udfff]$/.test(raw.slice(0, start)) ? 2 : 1;
    token = "";
  } else if (key === "x²") token = selected ? "(" + selected + ")^2" : "^2";
  else if (key === "1/x") {
    token = "1/(" + selected + ")";
    back = selected ? 0 : 1;
  } else if (["×", "÷", "−", "+", "^", "!", "%"].includes(key) && selected)
    token = "(" + selected + ")" + key;
  else if (
    key === "√" ||
    (/^[a-z][a-z0-9]*$/i.test(key) && !["a", "b", "e", "Ans", "i", "j", "x", "y", "k"].includes(key))
  ) {
    const multi = ["beta", "ncr", "npr", "polar", "mod", "root", "atan2"].includes(key);
    token = (key === "√" ? "sqrt" : key) + "(" + selected + (multi ? "," : "") + ")";
    back = selected ? (multi ? 1 : 0) : multi ? 2 : 1;
  }
  const at = start + token.length - back;
  return { text: raw.slice(0, start) + token + raw.slice(end), start: at, end: at };
}
