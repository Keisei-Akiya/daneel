import type { JSX } from "solid-js";

export function SideNav(props: {
  ref: (element: HTMLElement) => void;
  open: boolean;
  children: JSX.Element;
}) {
  return (
    <nav
      ref={(element) => props.ref(element)}
      class={`side${props.open ? " open" : ""}`}
      id="side"
      aria-label="メインメニュー"
      aria-hidden={!props.open}
      inert={!props.open}
    >
      {props.children}
    </nav>
  );
}
