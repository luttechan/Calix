/** Public interface for the local rule-based parser used by the tree editor. */
export interface SyntaxNode {
  label: string;
  word?: string;
  children: SyntaxNode[];
  from: number;
  to: number;
}
export function syntax(text: string, ai: null): {
  root: SyntaxNode;
  tokens: string[];
  surface: (start: number, end: number) => string;
  lang: string;
  description: string;
  approximate: boolean;
};
