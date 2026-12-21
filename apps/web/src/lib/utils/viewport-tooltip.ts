type TooltipPosition = "top" | "bottom" | "left" | "right";

const tooltipRoots = new Set<HTMLElement>();
const scheduledFrames = new Map<HTMLElement, number>();
let listenersInstalled = false;

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), Math.max(min, max));
}

function positionTooltip(root: HTMLElement): void {
  const trigger = root.querySelector<HTMLElement>(".ns-tooltip-anchor > span > *");
  const tooltip = root.querySelector<HTMLElement>(".ns-floating-tooltip");
  if (!trigger || !tooltip) return;

  Object.assign(tooltip.style, {
    position: "fixed",
    inset: "auto",
    top: "0px",
    right: "auto",
    bottom: "auto",
    left: "0px",
    transform: "none",
    width: "max-content",
    maxWidth: "min(16rem, calc(100vw - 1rem))",
    maxHeight: "calc(100dvh - 1rem)",
    overflowY: "auto",
    whiteSpace: "normal",
    overflowWrap: "anywhere",
    pointerEvents: "auto",
    zIndex: "2000",
  });

  const triggerRect = trigger.getBoundingClientRect();
  const tooltipRect = tooltip.getBoundingClientRect();
  const viewportWidth = document.documentElement.clientWidth;
  const viewportHeight = document.documentElement.clientHeight;
  const gap = 8;
  const padding = 8;
  const topSpace = triggerRect.top - padding;
  const bottomSpace = viewportHeight - triggerRect.bottom - padding;
  const leftSpace = triggerRect.left - padding;
  const rightSpace = viewportWidth - triggerRect.right - padding;
  const preferred = (root.dataset.position ?? "top") as TooltipPosition;
  let position = preferred;

  if (preferred === "top" && topSpace < tooltipRect.height + gap) {
    position = bottomSpace >= tooltipRect.height + gap ? "bottom" : "top";
  } else if (preferred === "bottom" && bottomSpace < tooltipRect.height + gap) {
    position = topSpace >= tooltipRect.height + gap ? "top" : "bottom";
  } else if (preferred === "left" && leftSpace < tooltipRect.width + gap) {
    position = rightSpace >= tooltipRect.width + gap ? "right" : "left";
  } else if (preferred === "right" && rightSpace < tooltipRect.width + gap) {
    position = leftSpace >= tooltipRect.width + gap ? "left" : "right";
  }

  if ((position === "top" || position === "bottom") &&
      topSpace < tooltipRect.height + gap &&
      bottomSpace < tooltipRect.height + gap) {
    position = topSpace >= bottomSpace ? "top" : "bottom";
  }
  if ((position === "left" || position === "right") &&
      leftSpace < tooltipRect.width + gap &&
      rightSpace < tooltipRect.width + gap) {
    position = topSpace >= bottomSpace ? "top" : "bottom";
  }

  let left: number;
  let top: number;
  if (position === "left" || position === "right") {
    left = position === "left"
      ? triggerRect.left - tooltipRect.width - gap
      : triggerRect.right + gap;
    top = triggerRect.top + (triggerRect.height - tooltipRect.height) / 2;
  } else {
    left = triggerRect.left + (triggerRect.width - tooltipRect.width) / 2;
    top = position === "top"
      ? triggerRect.top - tooltipRect.height - gap
      : triggerRect.bottom + gap;
  }

  tooltip.dataset.position = position;
  tooltip.style.left = `${clamp(left, padding, viewportWidth - tooltipRect.width - padding)}px`;
  tooltip.style.top = `${clamp(top, padding, viewportHeight - tooltipRect.height - padding)}px`;
}

function schedulePosition(root: HTMLElement): void {
  if (scheduledFrames.has(root)) return;
  const frame = requestAnimationFrame(() => {
    scheduledFrames.delete(root);
    positionTooltip(root);
  });
  scheduledFrames.set(root, frame);
}

function rootFromTarget(target: EventTarget | null): HTMLElement | null {
  if (!(target instanceof Element)) return null;
  const root = target.closest<HTMLElement>("[data-adaptive-tooltip]");
  return root && tooltipRoots.has(root) ? root : null;
}

function handleInterest(event: Event): void {
  const root = rootFromTarget(event.target);
  if (root) schedulePosition(root);
}

function handleViewportChange(): void {
  for (const root of tooltipRoots) {
    if (root.querySelector(".ns-floating-tooltip.is-visible")) schedulePosition(root);
  }
}

function installListeners(): void {
  if (listenersInstalled || typeof window === "undefined") return;
  window.addEventListener("pointerover", handleInterest);
  window.addEventListener("focusin", handleInterest);
  window.addEventListener("resize", handleViewportChange);
  document.addEventListener("scroll", handleViewportChange, true);
  listenersInstalled = true;
}

function removeListeners(): void {
  if (!listenersInstalled || tooltipRoots.size > 0) return;
  window.removeEventListener("pointerover", handleInterest);
  window.removeEventListener("focusin", handleInterest);
  window.removeEventListener("resize", handleViewportChange);
  document.removeEventListener("scroll", handleViewportChange, true);
  listenersInstalled = false;
}

export function viewportTooltip(node: HTMLElement) {
  tooltipRoots.add(node);
  installListeners();

  return {
    destroy() {
      tooltipRoots.delete(node);
      const frame = scheduledFrames.get(node);
      if (frame !== undefined) cancelAnimationFrame(frame);
      scheduledFrames.delete(node);
      removeListeners();
    },
  };
}
