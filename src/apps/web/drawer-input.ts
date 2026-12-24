type DrawerPorts = {
  isOpen: () => boolean;
  open: () => void;
  close: () => void;
  panel: () => HTMLElement | undefined;
};

export const bindDrawerInput = (ports: DrawerPorts): (() => void) => {
  const keydown = (event: KeyboardEvent) => {
    if (!ports.isOpen()) return;
    if (event.key === "Escape") {
      event.preventDefault();
      ports.close();
      return;
    }
    if (event.key === "Tab") {
      const items = [
        ...(ports
          .panel()
          ?.querySelectorAll<HTMLElement>(
            'button:not([disabled]),a[href],input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])',
          ) ?? []),
      ].filter((el) => !el.hidden);
      if (event.shiftKey && document.activeElement === items[0]) {
        event.preventDefault();
        items.at(-1)?.focus();
      } else if (!event.shiftKey && document.activeElement === items.at(-1)) {
        event.preventDefault();
        items[0]?.focus();
      }
    }
  };
  let touch: { x: number; y: number; inside: boolean } | undefined;
  const touchstart = (event: TouchEvent) => {
    const t = event.changedTouches[0];
    touch = {
      x: t.clientX,
      y: t.clientY,
      inside: (event.target as Element).closest("#side") !== null,
    };
  };
  const touchend = (event: TouchEvent) => {
    if (!touch) return;
    const start = touch;
    touch = undefined;
    const t = event.changedTouches[0];
    const dx = t.clientX - start.x;
    const dy = t.clientY - start.y;
    if (Math.abs(dx) < 70 || Math.abs(dx) < Math.abs(dy) * 1.4) return;
    if (!ports.isOpen() && start.x <= 24 && dx > 0) ports.open();
    else if (ports.isOpen() && start.inside && dx < 0) ports.close();
  };
  document.addEventListener("keydown", keydown);
  document.addEventListener("touchstart", touchstart, { passive: true });
  document.addEventListener("touchend", touchend, { passive: true });
  return () => {
    document.removeEventListener("keydown", keydown);
    document.removeEventListener("touchstart", touchstart);
    document.removeEventListener("touchend", touchend);
  };
};
