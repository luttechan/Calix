import { describe, expect, it } from "vitest";
import { frameWindow } from "./frameWindow";

describe("graduation image boundaries",()=>{
  it("preserves uniform sheets and full-frame artwork",()=>{
    for (const size of [1,2,3]) for(let cell=0;cell<size*size;cell++) {
      const {scale,x,y}=frameWindow("pov-lisette-campus",size,cell);
      expect(scale).toBe(size);
      expect((scale-1)*x).toBe(cell%size);
      expect((scale-1)*y).toBe(Math.floor(cell/size));
    }
  });
  it("keeps every Cloné book photo within its own painted bounds",()=>{
    const seams=[0,336,672,1024];
    for (let cell=0;cell<9;cell++) {
      const row=Math.floor(cell/3),col=cell%3;
      const {scale,x,y}=frameWindow("pov-clone-books",3,cell);
      const width=1536/scale,height=1024/scale;
      const left=x*(1536-width),top=y*(1024-height);
      expect(top).toBeGreaterThanOrEqual(seams[row]);
      expect(top+height).toBeLessThanOrEqual(seams[row+1]);
      expect(left).toBeGreaterThanOrEqual(col*512);
      expect(left+width).toBeLessThanOrEqual((col+1)*512);
      expect(width/height).toBeCloseTo(1.5);
    }
  });
});
