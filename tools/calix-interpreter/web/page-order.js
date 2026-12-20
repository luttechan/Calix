// A page's identity is an instance in the output, not its source page number.
// A duplicate can be selected, moved and edited independently of the original.
export function atBoundary(items, selected, boundary) {
  const before = items.slice(0, boundary).filter((it) => !selected.has(it));
  const after = items.slice(boundary).filter((it) => !selected.has(it));
  return [...before, ...items.filter((it) => selected.has(it)), ...after];
}

export function toPosition(items, selected, position) {
  const chosen = items.filter((it) => selected.has(it));
  const others = items.filter((it) => !selected.has(it));
  if (!chosen.length || !Number.isInteger(position) || position < 1 || position > others.length + 1)
    throw Error("이동할 첫 쪽은 1~" + (others.length + 1) + " 사이입니다.");
  return [...others.slice(0, position - 1), ...chosen, ...others.slice(position - 1)];
}

export function swapPair(items, selected) {
  const [a, b] = selected;
  if (selected.size !== 2 || !items.includes(a) || !items.includes(b)) return items;
  return items.map((it) => (it === a ? b : it === b ? a : it));
}
export function replaced(items, selected, incoming) {
  if (!selected.size || !incoming.length) return items;
  const first = items.findIndex((it) => selected.has(it));
  if (first < 0) return items;
  if (incoming.length === selected.size) {
    let index = 0;
    return items.map((it) => (selected.has(it) ? incoming[index++] : it));
  }
  return [
    ...items.slice(0, first),
    ...incoming,
    ...items.slice(first).filter((it) => !selected.has(it)),
  ];
}

export function editHistory(limit = 40) {
  const back = [],
    forward = [];
  const snapshot = (items, selection) => ({ items, selected: new Set(selection) });
  return {
    record(items, selected) {
      forward.length = 0;
      back.push(snapshot(items, selected));
      if (back.length > limit) back.shift();
    },
    travel(next, items, selected) {
      const [from, to] = next ? [forward, back] : [back, forward];
      if (!from.length) return null;
      to.push(snapshot(items, selected));
      return from.pop();
    },
    get canUndo() {
      return back.length > 0;
    },
    get canRedo() {
      return forward.length > 0;
    },
  };
}

// Native file drops in WebView2 can pre-empt HTML drag events. Use pointer
// capture for internal moves so file drops and page moves remain independent.
export function bindPageMoves(grid, count, drop) {
  let drag = null,
    marker = null,
    frame = 0,
    suppress = false;
  const chip = document.createElement("div");
  chip.className = "moving-pages";
  chip.hidden = true;
  chip.setAttribute("aria-hidden", "true");
  grid.parentNode.append(chip);
  function mark(node, after) {
    if (marker && marker !== node) delete marker.dataset.insert;
    marker = node;
    if (marker) marker.dataset.insert = after ? "after" : "before";
  }
  function locate() {
    const { x, y } = drag;
    const rect = grid.getBoundingClientRect();
    const inside = x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom;
    if (!inside) {
      mark(null);
      return;
    }
    const node = document.elementFromPoint(x, y)?.closest(".page-tile");
    if (!node || !grid.contains(node)) {
      const last = grid.lastElementChild;
      const box = last?.getBoundingClientRect();
      if (box && (y > box.bottom || (y >= box.top && x > box.right))) mark(last, true);
      else if (marker) {
        const b = marker.getBoundingClientRect();
        if (x < b.left - 16 || x > b.right + 16 || y < b.top - 16 || y > b.bottom + 16) mark(null);
      }
      return;
    }
    const box = node.getBoundingClientRect();
    mark(node, x >= box.left + box.width / 2);
  }
  function autoscroll() {
    if (!drag?.moving) return;
    const { top, bottom, left, right } = grid.getBoundingClientRect();
    const dy = drag.y < top + 40 ? -13 : drag.y > bottom - 40 ? 13 : 0;
    if (dy && drag.x >= left && drag.x < right) {
      grid.scrollTop += dy;
      locate();
    }
    frame = requestAnimationFrame(autoscroll);
  }
  function clear() {
    if (!drag) return;
    const { id, moving, node } = drag;
    drag = null;
    if (moving) {
      suppress = true;
      setTimeout(() => {
        suppress = false;
      }, 0);
    }
    if (node.hasPointerCapture(id)) node.releasePointerCapture(id);
    cancelAnimationFrame(frame);
    mark(null);
    chip.hidden = true;
    grid.classList.remove("moving");
    node.classList.remove("picked-up");
  }
  grid.addEventListener(
    "click",
    (ev) => {
      if (suppress && ev.detail) {
        ev.stopImmediatePropagation();
        ev.preventDefault();
      }
    },
    true,
  );
  grid.onpointerdown = (e) => {
    const node = e.target.closest(".page-tile");
    if (e.button !== 0 || !e.isPrimary || !node || drag || grid.inert) return;
    node.setPointerCapture(e.pointerId);
    drag = { id: e.pointerId, node, startX: e.clientX, startY: e.clientY };
  };
  grid.onpointermove = (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    if (!drag.moving) {
      if (Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY) < 6) return;
      drag.moving = true;
      grid.classList.add("moving");
      drag.node.classList.add("picked-up");
      chip.textContent = count(drag.node.item) + "쪽 이동";
      chip.hidden = false;
      frame = requestAnimationFrame(autoscroll);
    }
    drag.x = e.clientX;
    drag.y = e.clientY;
    chip.style.left = Math.max(8, Math.min(innerWidth - 110, drag.x + 12)) + "px";
    chip.style.top = Math.max(8, Math.min(innerHeight - 45, drag.y + 13)) + "px";
    locate();
  };
  grid.onpointerup = (e) => {
    if (drag?.id !== e.pointerId) return;
    const node = drag.node;
    const at =
      drag.moving && marker
        ? Number(marker.dataset.order) - (marker.dataset.insert === "before" ? 1 : 0)
        : -1;
    clear();
    if (at >= 0) drop(node.item, at);
  };
  grid.onlostpointercapture = grid.onpointercancel = (e) => {
    if (drag?.id === e.pointerId) clear();
  };
  return () => {
    const wasMoving = !!drag?.moving;
    clear();
    return wasMoving;
  };
}
