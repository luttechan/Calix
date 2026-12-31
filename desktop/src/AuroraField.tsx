import { memo } from "react";

// A single static vector layer behind the app, independent of scroll and
// window hit-testing. Its light follows the selected scene. Custom or plain
// wallpapers remain unmodified.
export const AuroraField=memo(function AuroraField(){
  return <div className="aurora-field" aria-hidden="true">
    <svg viewBox="0 0 1440 900" preserveAspectRatio="none" focusable="false">
      <defs>
        <linearGradient id="af-prism" x1=".08" y1=".96" x2=".9" y2=".1">
          <stop stopColor="var(--lens-bloom)" stopOpacity="0"/>
          <stop offset=".46" stopColor="var(--lens-mist)" stopOpacity=".22"/>
          <stop offset=".8" stopColor="var(--view-light)" stopOpacity=".6"/>
          <stop offset="1" stopColor="var(--lens-second)" stopOpacity="0"/>
        </linearGradient>
        <linearGradient id="af-edge" x1="0" x2="1" y1="0" y2="0">
          <stop stopColor="var(--view-light)" stopOpacity="0"/>
          <stop offset=".25" stopColor="var(--view-light)" stopOpacity=".15"/>
          <stop offset=".74" stopColor="var(--lens-accent)" stopOpacity=".62"/>
          <stop offset="1" stopColor="var(--lens-bloom)" stopOpacity="0"/>
        </linearGradient>
      </defs>
      <path fill="url(#af-prism)" opacity=".23"
        d="M-50 470C396 305 259 92 834 190S1308 373 1610 -150L1712 -161C1167 637 856 105 588 171S286 475 -30 532Z"/>
      <g stroke="url(#af-edge)" fill="none">
        <path opacity=".45" d="M-30 470C396 305 259 92 834 190S1308 373 1610 -150"/>
        <path opacity=".22" d="M-30 532C286 475 320 237 588 171S1167 637 1712 -161"/>
        <path opacity=".21" d="M120 879C590 492 1024 892 1416 406S1790 403 1558 515"/>
        <path opacity=".13" d="M120 910C639 510 1132 900 1488 304"/>
      </g>
      <path fill="url(#af-prism)" opacity=".14"
        d="M-50 944C396 620 640 804 1010 674S1330 456 1610 200V920Z"/>
    </svg>
  </div>;
});
