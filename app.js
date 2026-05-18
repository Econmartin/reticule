(() => {
  const body = document.body;
  const screenCanvas = document.getElementById("screen-canvas");
  const centerBox = document.getElementById("center-box");
  const centerLockBtn = centerBox.querySelector(".center-box-lock");

  const MIN_BOX_W = 220;
  const MIN_BOX_H = 140;

  const isViewMode = () => body.dataset.mode === "view";

  // ---------- ITEM TYPES ----------
  // Each type defines its display name, default size, aspect-ratio-locked
  // min/max width, an HTML renderer for its content, and an optional
  // `requiresFlight` flag (hidden in view mode — used for the event stream).
  const ITEM_TYPES = {
    capacitor: {
      name: "Capacitor",
      w: 240, h: 56, minW: 140, maxW: 720,
      render: () => `
        <div class="content content-capacitor">
          <div class="cap-row">
            <span class="cap-label">Capacitor</span>
            <span class="cap-value">80/80</span>
          </div>
          <div class="cap-cells">${'<div class="cap-cell"></div>'.repeat(10)}</div>
        </div>`,
    },
    "fuel-counter": {
      name: "Fuel (Counter)",
      w: 140, h: 56, minW: 100, maxW: 360,
      render: () => `
        <div class="content content-counter">
          <span class="counter-label">Fuel</span>
          <span class="counter-value">1.42K / 1.42K</span>
        </div>`,
    },
    "fuel-bar": {
      name: "Fuel (Bar)",
      w: 320, h: 30, minW: 140, maxW: 800,
      render: () => `
        <div class="content content-bar bar-fuel">
          <span class="bar-label">Fuel</span>
          <div class="bar-track"><div class="bar-fill" style="width:95%"></div></div>
        </div>`,
    },
    speed: {
      name: "Speed",
      w: 90, h: 140, minW: 60, maxW: 220,
      render: () => `
        <div class="content content-speed">
          <div class="speed-bars">
            <div class="speed-bar speed-current"><span class="bar-inner" style="height:62%"></span></div>
            <div class="speed-bar speed-max"><span class="bar-inner" style="height:88%"></span></div>
          </div>
          <span class="speed-value">826 M/S</span>
        </div>`,
    },
    hull: {
      name: "Hull",
      w: 220, h: 30, minW: 120, maxW: 600,
      render: () => `
        <div class="content content-bar bar-hull">
          <span class="bar-label">Hull</span>
          <div class="bar-track"><div class="bar-fill" style="width:100%"></div></div>
          <span class="bar-value">100%</span>
        </div>`,
    },
    armour: {
      name: "Armour",
      w: 220, h: 30, minW: 120, maxW: 600,
      render: () => `
        <div class="content content-bar bar-armour">
          <span class="bar-label">Armour</span>
          <div class="bar-track"><div class="bar-fill" style="width:85%"></div></div>
          <span class="bar-value">85%</span>
        </div>`,
    },
    shield: {
      name: "Shield",
      w: 220, h: 30, minW: 120, maxW: 600,
      render: () => `
        <div class="content content-bar bar-shield">
          <span class="bar-label">Shield</span>
          <div class="bar-track"><div class="bar-fill" style="width:70%"></div></div>
          <span class="bar-value">70%</span>
        </div>`,
    },
    heat: {
      name: "Heat",
      w: 64, h: 140, minW: 44, maxW: 140,
      render: () => `
        <div class="content content-temp temp-heat">
          <span class="temp-label">Heat</span>
          <div class="temp-track"><div class="temp-fill" style="height:42%"></div></div>
          <span class="temp-value">42°</span>
        </div>`,
    },
    cooling: {
      name: "Cooling",
      w: 64, h: 140, minW: 44, maxW: 140,
      render: () => `
        <div class="content content-temp temp-cool">
          <span class="temp-label">Cooling</span>
          <div class="temp-track"><div class="temp-fill" style="height:75%"></div></div>
          <span class="temp-value">-12°</span>
        </div>`,
    },
    compass: {
      name: "Compass",
      w: 110, h: 110, minW: 70, maxW: 260,
      render: () => `
        <div class="content content-compass">
          <div class="compass-disc">
            <span class="compass-mark mark-n">N</span>
            <span class="compass-mark mark-e">E</span>
            <span class="compass-mark mark-s">S</span>
            <span class="compass-mark mark-w">W</span>
            <span class="compass-needle"></span>
          </div>
          <span class="compass-heading">N 0°</span>
        </div>`,
    },
    "event-stream": {
      name: "Event Stream",
      w: 300, h: 90, minW: 220, maxW: 800,
      requiresFlight: true,
      render: () => `
        <div class="content content-events">
          <div class="event-line event-hit">Target successfully hit · 3000</div>
          <div class="event-line event-hit">Target successfully hit · 3000</div>
          <div class="event-line event-hit">Target successfully hit · 3000</div>
          <div class="event-line event-hit">Target successfully hit · 3000</div>
        </div>`,
    },
  };

  // ---------- geometry helpers ----------
  const rectOf = (el) => ({
    x: parseFloat(el.style.left) || 0,
    y: parseFloat(el.style.top) || 0,
    w: parseFloat(el.style.width) || el.offsetWidth,
    h: parseFloat(el.style.height) || el.offsetHeight,
  });

  const writeRect = (el, r) => {
    el.style.left = `${r.x}px`;
    el.style.top = `${r.y}px`;
    if (r.w != null) el.style.width = `${r.w}px`;
    if (r.h != null) el.style.height = `${r.h}px`;
  };

  const overlaps = (a, b) =>
    a.x < b.x + b.w &&
    a.x + a.w > b.x &&
    a.y < b.y + b.h &&
    a.y + a.h > b.y;

  const allItemRects = (exclude) =>
    Array.from(screenCanvas.querySelectorAll(".item"))
      .filter((el) => el !== exclude)
      .map(rectOf);

  const collides = (rect, others) => others.some((o) => overlaps(rect, o));

  function screenBounds() {
    return {
      minX: 0,
      minY: 0,
      maxX: screenCanvas.clientWidth,
      maxY: screenCanvas.clientHeight,
    };
  }

  function focusBoxBounds() {
    const r = centerBox.getBoundingClientRect();
    const c = screenCanvas.getBoundingClientRect();
    return {
      minX: r.left - c.left,
      minY: r.top - c.top,
      maxX: r.left - c.left + r.width,
      maxY: r.top - c.top + r.height,
    };
  }

  function boundsForItem(item) {
    return item.dataset.focus === "true" ? focusBoxBounds() : screenBounds();
  }

  function slideRect(start, dx, dy, others, bounds) {
    const clampX = (x) => Math.max(bounds.minX, Math.min(Math.max(bounds.minX, bounds.maxX - start.w), x));
    const clampY = (y) => Math.max(bounds.minY, Math.min(Math.max(bounds.minY, bounds.maxY - start.h), y));

    let newX = clampX(start.x + dx);
    if (newX !== start.x) {
      const dir = newX > start.x ? 1 : -1;
      for (const o of others) {
        if (start.y + start.h <= o.y || start.y >= o.y + o.h) continue;
        if (dir > 0 && start.x + start.w <= o.x) newX = Math.min(newX, o.x - start.w);
        else if (dir < 0 && start.x >= o.x + o.w) newX = Math.max(newX, o.x + o.w);
      }
      newX = dir > 0 ? Math.max(newX, start.x) : Math.min(newX, start.x);
    }

    let newY = clampY(start.y + dy);
    if (newY !== start.y) {
      const dir = newY > start.y ? 1 : -1;
      for (const o of others) {
        if (newX + start.w <= o.x || newX >= o.x + o.w) continue;
        if (dir > 0 && start.y + start.h <= o.y) newY = Math.min(newY, o.y - start.h);
        else if (dir < 0 && start.y >= o.y + o.h) newY = Math.max(newY, o.y + o.h);
      }
      newY = dir > 0 ? Math.max(newY, start.y) : Math.min(newY, start.y);
    }
    return { x: newX, y: newY };
  }

  // ---------- item creation ----------
  function findEmptySpot(w, h, region) {
    const sb = screenBounds();
    const reg = region || { minX: sb.minX, minY: sb.minY, maxX: sb.maxX, maxY: sb.maxY };
    const others = allItemRects(null);
    const step = 16;
    const startX = Math.max(8, reg.minX + 8);
    const startY = Math.max(8, reg.minY + 8);
    const endX = Math.min(sb.maxX - 8, reg.maxX - 8) - w;
    const endY = Math.min(sb.maxY - 8, reg.maxY - 8) - h;
    for (let y = startY; y <= endY; y += step) {
      for (let x = startX; x <= endX; x += step) {
        if (!collides({ x, y, w, h }, others)) return { x, y };
      }
    }
    if (region) return findEmptySpot(w, h, null);
    return { x: 8, y: 8 };
  }

  function createItem(opts = {}) {
    const typeId = opts.type;
    const type = ITEM_TYPES[typeId];
    if (!type) {
      console.warn("Unknown item type:", typeId);
      return null;
    }
    const focus = !!opts.focus;
    const w = type.w;
    const h = type.h;

    const item = document.createElement("div");
    item.className = "item";
    item.dataset.locked = "false";
    item.dataset.focus = String(focus);
    item.dataset.type = typeId;
    if (type.requiresFlight) item.dataset.requiresFlight = "true";
    item.style.width = `${w}px`;
    item.style.height = `${h}px`;

    const region = focus ? focusBoxBounds() : null;
    const spot = findEmptySpot(w, h, region);
    item.style.left = `${spot.x}px`;
    item.style.top = `${spot.y}px`;

    // Content from the type renderer
    item.innerHTML = type.render();

    // Buttons + handle appended after content so they stay on top
    const deleteBtn = document.createElement("button");
    deleteBtn.className = "item-delete";
    deleteBtn.title = "Remove item";
    deleteBtn.textContent = "×";
    deleteBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      if (isViewMode()) return;
      item.remove();
    });
    item.appendChild(deleteBtn);

    const lockBtn = document.createElement("button");
    lockBtn.className = "item-lock";
    lockBtn.setAttribute("aria-pressed", "false");
    lockBtn.title = "Lock item";
    lockBtn.innerHTML = '<span class="lock-icon"></span>';
    lockBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      if (isViewMode()) return;
      const next = item.dataset.locked !== "true";
      item.dataset.locked = String(next);
      lockBtn.setAttribute("aria-pressed", String(next));
    });
    item.appendChild(lockBtn);

    const resize = document.createElement("div");
    resize.className = "item-resize";
    resize.title = "Resize (locked aspect ratio)";
    item.appendChild(resize);

    attachItemDrag(item);
    attachItemResize(item, type);
    screenCanvas.appendChild(item);
    return item;
  }

  // ---------- item drag with swept collision + tear-out resistance ----------
  const RIP_THRESHOLD = 80;

  function overshootFromBox(start, dx, dy) {
    const b = focusBoxBounds();
    const desiredX = start.x + dx;
    const desiredY = start.y + dy;
    const xOver =
      Math.max(0, desiredX - (b.maxX - start.w)) +
      Math.max(0, b.minX - desiredX);
    const yOver =
      Math.max(0, desiredY - (b.maxY - start.h)) +
      Math.max(0, b.minY - desiredY);
    return Math.hypot(xOver, yOver);
  }

  function attachItemDrag(item) {
    item.addEventListener("mousedown", (e) => {
      if (isViewMode()) return;
      if (e.target.closest(".item-lock, .item-delete, .item-resize")) return;
      if (item.dataset.locked === "true") return;
      if (e.button !== 0) return;

      e.preventDefault();
      const start = rectOf(item);
      const sx = e.clientX;
      const sy = e.clientY;
      const startedAsFocus = item.dataset.focus === "true";

      item.classList.add("dragging");

      const onMove = (ev) => {
        const dx = ev.clientX - sx;
        const dy = ev.clientY - sy;

        if (item.dataset.focus === "true") {
          const over = overshootFromBox(start, dx, dy);
          if (over > RIP_THRESHOLD) {
            item.dataset.focus = "false";
            item.classList.remove("resisting");
          } else if (over > 0) {
            item.classList.add("resisting");
          } else {
            item.classList.remove("resisting");
          }
        }

        // Free-form drag: no item-item collision, just clamp to bounds.
        // Overlaps are allowed — the user can rearrange after dropping.
        const bounds = boundsForItem(item);
        writeRect(item, slideRect(start, dx, dy, [], bounds));
      };

      const onUp = () => {
        item.classList.remove("dragging");
        item.classList.remove("resisting");

        if (!startedAsFocus && item.dataset.focus === "false") {
          const r = rectOf(item);
          const b = focusBoxBounds();
          if (r.x >= b.minX && r.y >= b.minY && r.x + r.w <= b.maxX && r.y + r.h <= b.maxY) {
            item.dataset.focus = "true";
          }
        }

        document.removeEventListener("mousemove", onMove);
        document.removeEventListener("mouseup", onUp);
      };

      document.addEventListener("mousemove", onMove);
      document.addEventListener("mouseup", onUp);
    });
  }

  // ---------- item resize (aspect-ratio locked, bottom-right corner) ----------
  function attachItemResize(item, type) {
    const handle = item.querySelector(".item-resize");
    if (!handle) return;
    const ratio = type.w / type.h;

    handle.addEventListener("mousedown", (e) => {
      if (isViewMode()) return;
      if (item.dataset.locked === "true") return;
      if (e.button !== 0) return;
      e.preventDefault();
      e.stopPropagation();

      const startW = item.offsetWidth;
      const startH = item.offsetHeight;
      const start = { x: parseFloat(item.style.left), y: parseFloat(item.style.top), w: startW, h: startH };
      const sx = e.clientX;
      const sy = e.clientY;
      const others = allItemRects(item);

      const onMove = (ev) => {
        const dx = ev.clientX - sx;
        const dy = ev.clientY - sy;
        // Use whichever axis the user is dragging "harder" (in ratio terms).
        const desiredW = Math.max(startW + dx, (startH + dy) * ratio);

        const bounds = boundsForItem(item);
        // Bound-derived limits
        let maxW = Math.min(type.maxW, bounds.maxX - start.x, (bounds.maxY - start.y) * ratio);

        // Obstacle-derived limits (analytical, AABB).
        // Skip obstacles that already overlap the start rect — they can't
        // constrain growth past where the item already sits.
        for (const o of others) {
          if (o.x + o.w <= start.x || o.y + o.h <= start.y) continue;
          if (overlaps(start, o)) continue;
          const dxToO = o.x - start.x;
          const dyToO = o.y - start.y;
          // Largest newW for which item does NOT overlap O: newW <= max(dxToO, dyToO*ratio)
          const constraint = Math.max(dxToO < 0 ? -Infinity : dxToO, dyToO < 0 ? -Infinity : dyToO * ratio);
          if (Number.isFinite(constraint) && constraint >= 0) maxW = Math.min(maxW, constraint);
        }

        const newW = Math.max(type.minW, Math.min(desiredW, maxW));
        const newH = newW / ratio;
        item.style.width = `${newW}px`;
        item.style.height = `${newH}px`;
      };

      const onUp = () => {
        document.removeEventListener("mousemove", onMove);
        document.removeEventListener("mouseup", onUp);
      };

      document.addEventListener("mousemove", onMove);
      document.addEventListener("mouseup", onUp);
    });
  }

  // ---------- center box resize (with focus-item compaction) ----------
  function simulateFitFocus(newBounds, opts = {}) {
    const focusItems = Array.from(screenCanvas.querySelectorAll('.item[data-focus="true"]'));
    const positions = new Map();
    for (const item of focusItems) positions.set(item, { ...rectOf(item) });

    const clampOne = (r) => {
      r.x = Math.max(newBounds.minX, Math.min(Math.max(newBounds.minX, newBounds.maxX - r.w), r.x));
      r.y = Math.max(newBounds.minY, Math.min(Math.max(newBounds.minY, newBounds.maxY - r.h), r.y));
    };
    for (const r of positions.values()) clampOne(r);

    const N = focusItems.length;
    for (let iter = 0; iter < 60; iter++) {
      let any = false;
      for (let i = 0; i < N; i++) {
        for (let j = i + 1; j < N; j++) {
          const a = positions.get(focusItems[i]);
          const b = positions.get(focusItems[j]);
          if (!overlaps(a, b)) continue;
          any = true;
          const ox = Math.min(a.x + a.w - b.x, b.x + b.w - a.x);
          const oy = Math.min(a.y + a.h - b.y, b.y + b.h - a.y);
          if (ox < oy) {
            const push = ox / 2;
            if (a.x < b.x) { a.x -= push; b.x += push; } else { a.x += push; b.x -= push; }
          } else {
            const push = oy / 2;
            if (a.y < b.y) { a.y -= push; b.y += push; } else { a.y += push; b.y -= push; }
          }
        }
      }
      for (const r of positions.values()) clampOne(r);
      if (!any) break;
    }

    if (opts.compact && N > 0) {
      const cx = (newBounds.minX + newBounds.maxX) / 2;
      const cy = (newBounds.minY + newBounds.maxY) / 2;
      const blockedBy = (rect, ignoreItem) => {
        for (const o of focusItems) {
          if (o === ignoreItem) continue;
          const orect = positions.get(o);
          if (rect.x < orect.x + orect.w && rect.x + rect.w > orect.x &&
              rect.y < orect.y + orect.h && rect.y + rect.h > orect.y) return true;
        }
        return false;
      };
      for (let iter = 0; iter < 300; iter++) {
        let moved = false;
        for (const item of focusItems) {
          const r = positions.get(item);
          const itemCx = r.x + r.w / 2;
          if (Math.abs(itemCx - cx) > 0.5) {
            const stepX = itemCx < cx ? 1 : -1;
            const tryX = r.x + stepX;
            if (tryX >= newBounds.minX && tryX + r.w <= newBounds.maxX &&
                !blockedBy({ x: tryX, y: r.y, w: r.w, h: r.h }, item)) {
              r.x = tryX; moved = true;
            }
          }
          const itemCy = r.y + r.h / 2;
          if (Math.abs(itemCy - cy) > 0.5) {
            const stepY = itemCy < cy ? 1 : -1;
            const tryY = r.y + stepY;
            if (tryY >= newBounds.minY && tryY + r.h <= newBounds.maxY &&
                !blockedBy({ x: r.x, y: tryY, w: r.w, h: r.h }, item)) {
              r.y = tryY; moved = true;
            }
          }
        }
        if (!moved) break;
      }
    }

    const TOL = 0.5;
    let valid = true;
    for (let i = 0; i < N && valid; i++) {
      const a = positions.get(focusItems[i]);
      if (a.x < newBounds.minX - TOL || a.y < newBounds.minY - TOL ||
          a.x + a.w > newBounds.maxX + TOL || a.y + a.h > newBounds.maxY + TOL) {
        valid = false; break;
      }
      for (let j = i + 1; j < N; j++) {
        const b = positions.get(focusItems[j]);
        if (a.x + TOL < b.x + b.w && a.x + a.w > b.x + TOL &&
            a.y + TOL < b.y + b.h && a.y + a.h > b.y + TOL) { valid = false; break; }
      }
    }
    return { valid, positions };
  }

  function attachBoxResize() {
    centerBox.querySelectorAll(".resize-handle").forEach((handle) => {
      handle.addEventListener("mousedown", (e) => {
        if (isViewMode()) return;
        if (centerBox.dataset.locked === "true") return;
        e.preventDefault();
        e.stopPropagation();

        const dir = handle.dataset.direction;
        const startW = centerBox.offsetWidth;
        const startH = centerBox.offsetHeight;
        const sx = e.clientX;
        const sy = e.clientY;
        const maxW = window.innerWidth - 40;
        const maxH = window.innerHeight - 40;

        const onMove = (ev) => {
          const dx = ev.clientX - sx;
          const dy = ev.clientY - sy;
          let dw = 0, dh = 0;
          if (dir.includes("e")) dw += dx * 2;
          if (dir.includes("w")) dw += -dx * 2;
          if (dir.includes("s")) dh += dy * 2;
          if (dir.includes("n")) dh += -dy * 2;
          const newW = Math.max(MIN_BOX_W, Math.min(maxW, startW + dw));
          const newH = Math.max(MIN_BOX_H, Math.min(maxH, startH + dh));
          const cx = window.innerWidth / 2;
          const cy = window.innerHeight / 2;
          const newBounds = {
            minX: cx - newW / 2, minY: cy - newH / 2,
            maxX: cx + newW / 2, maxY: cy + newH / 2,
          };
          const shrinking = newW < centerBox.offsetWidth || newH < centerBox.offsetHeight;
          const result = simulateFitFocus(newBounds, { compact: shrinking });
          if (!result.valid) return;
          centerBox.style.width = `${newW}px`;
          centerBox.style.height = `${newH}px`;
          for (const [item, r] of result.positions) writeRect(item, r);
        };
        const onUp = () => {
          document.removeEventListener("mousemove", onMove);
          document.removeEventListener("mouseup", onUp);
        };
        document.addEventListener("mousemove", onMove);
        document.addEventListener("mouseup", onUp);
      });
    });
  }

  centerLockBtn.addEventListener("click", () => {
    if (isViewMode()) return;
    const next = centerBox.dataset.locked !== "true";
    centerBox.dataset.locked = String(next);
    centerLockBtn.setAttribute("aria-pressed", String(next));
  });

  // ---------- toolbar dropdowns ----------
  function populateTypeSelects() {
    const screenSel = document.getElementById("add-screen-select");
    const focusSel = document.getElementById("add-focus-select");
    for (const [id, type] of Object.entries(ITEM_TYPES)) {
      [screenSel, focusSel].forEach((sel) => {
        const opt = document.createElement("option");
        opt.value = id;
        opt.textContent = type.name;
        sel.appendChild(opt);
      });
    }
    screenSel.addEventListener("change", () => {
      if (screenSel.value) {
        createItem({ type: screenSel.value, focus: false });
        screenSel.value = "";
      }
    });
    focusSel.addEventListener("change", () => {
      if (focusSel.value) {
        createItem({ type: focusSel.value, focus: true });
        focusSel.value = "";
      }
    });
  }

  document.getElementById("clear-all").addEventListener("click", () => {
    screenCanvas.querySelectorAll(".item").forEach((el) => el.remove());
  });

  const modeToggle = document.getElementById("mode-toggle");
  modeToggle.addEventListener("click", () => {
    const next = isViewMode() ? "edit" : "view";
    body.dataset.mode = next;
    modeToggle.textContent = next === "view" ? "Edit" : "Preview";
  });

  // Crosshair style selector — the crosshair element itself is permanent.
  const crosshair = document.getElementById("crosshair");
  const crosshairSelect = document.getElementById("crosshair-select");
  crosshairSelect.value = crosshair.dataset.style;
  crosshairSelect.addEventListener("change", () => {
    crosshair.dataset.style = crosshairSelect.value;
  });

  window.addEventListener("resize", () => {
    Array.from(screenCanvas.querySelectorAll(".item")).forEach((el) => {
      const b = boundsForItem(el);
      const r = rectOf(el);
      writeRect(el, {
        ...r,
        x: Math.max(b.minX, Math.min(Math.max(b.minX, b.maxX - r.w), r.x)),
        y: Math.max(b.minY, Math.min(Math.max(b.minY, b.maxY - r.h), r.y)),
      });
    });
  });

  // ---------- init ----------
  attachBoxResize();
  populateTypeSelects();

  requestAnimationFrame(() => {
    // A small starter layout that showcases a handful of types.
    createItem({ type: "capacitor", focus: false });
    createItem({ type: "fuel-bar", focus: false });
    createItem({ type: "speed", focus: false });
    createItem({ type: "hull", focus: false });
    createItem({ type: "armour", focus: false });
    createItem({ type: "shield", focus: false });
    createItem({ type: "compass", focus: true });
    createItem({ type: "event-stream", focus: false });
  });
})();
