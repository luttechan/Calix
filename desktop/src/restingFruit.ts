// The resting sprite has only three positions per 3.6 s. A continuous
// steps() animation on the header kept every page repainting at screen Hz.
export function restingFruit(element: HTMLElement | null) {
  if (!element) return;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  let timer: number | undefined;
  const wait = [2412, 432, 756];

  const move = (step: number) => {
    element.dataset.bob = String(step);
    timer = window.setTimeout(() => move(step === 0 ? 2 : step - 1), wait[step]);
  };
  const reset = () => {
    window.clearTimeout(timer);
    delete element.dataset.bob;
    if (!reduced.matches && !document.hidden && !document.documentElement.hasAttribute("data-reduce-motion")) {
      timer = window.setTimeout(() => move(2), 1404);
    }
  };

  const settings = new MutationObserver(reset);
  settings.observe(document.documentElement, { attributeFilter: ["data-reduce-motion"] });
  document.addEventListener("visibilitychange", reset);
  reduced.addEventListener("change", reset);
  reset();
  return () => {
    settings.disconnect();
    document.removeEventListener("visibilitychange", reset);
    reduced.removeEventListener("change", reset);
    window.clearTimeout(timer);
    delete element.dataset.bob;
  };
}
