// The campus book sheet has seams at rows 336 and 672, not 1/3 and 2/3.
// Read a 3:2 window wholly inside each drawing. Percentages stay valid for
// both native PNGs and the smaller WebP previews in the desktop package.
export function frameWindow(sheet:string, size:number, cell:number) {
  const col = cell % size;
  const row = Math.floor(cell / size);
  if (sheet === "pov-clone-books") {
    const width = 504, height = 336;
    return {
      scale:1024 / height,
      x: (512 * col + 4) / (1536 - width),
      y: [0,336,680][row] / (1024 - height),
    };
  }
  const span = Math.max(1,size - 1);
  return {scale:size,x:col / span,y:row / span};
}
