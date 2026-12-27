import { createSignal, onCleanup, onMount } from "solid-js";
import { bindDrawerInput } from "./drawer-input";

export function createDrawer() {
  const [open, setOpen] = createSignal(false);
  const [backdrop, setBackdrop] = createSignal(false);
  let panel: HTMLElement | undefined;
  let trigger: HTMLButtonElement | undefined;
  let initialFocus: HTMLElement | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const show = () => {
    clearTimeout(timer);
    setOpen(true);
    setBackdrop(true);
    requestAnimationFrame(() => {
      if (open()) initialFocus?.focus();
    });
  };
  const close = () => {
    if (!open()) return;
    setOpen(false);
    timer = setTimeout(() => setBackdrop(false), 240);
    queueMicrotask(() => trigger?.focus());
  };
  const dismiss = () => {
    clearTimeout(timer);
    setOpen(false);
    setBackdrop(false);
  };

  onMount(() => {
    const unbind = bindDrawerInput({ isOpen: open, open: show, close, panel: () => panel });
    onCleanup(() => {
      unbind();
      clearTimeout(timer);
    });
  });

  return {
    open,
    backdrop,
    show,
    close,
    dismiss,
    panelRef: (element: HTMLElement) => (panel = element),
    triggerRef: (element: HTMLButtonElement) => (trigger = element),
    initialFocusRef: (element: HTMLElement) => (initialFocus = element),
  };
}
