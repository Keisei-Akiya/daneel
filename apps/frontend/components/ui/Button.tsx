import { splitProps, type JSX } from "solid-js";
import { tv, type VariantProps } from "tailwind-variants";

const buttonStyles = tv({
  base: "inline-flex items-center justify-center gap-2 rounded-xl font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-600 disabled:pointer-events-none disabled:opacity-50",
  variants: {
    intent: {
      primary: "bg-sky-700 text-amber-50 hover:bg-sky-900",
      neutral: "bg-amber-100 text-slate-800 hover:bg-amber-200",
      ghost: "bg-transparent text-slate-700 hover:bg-amber-100",
    },
    size: {
      md: "min-h-11 px-4 py-2",
      icon: "size-11 text-lg",
    },
  },
  defaultVariants: { intent: "neutral", size: "md" },
});

type ButtonProps = JSX.ButtonHTMLAttributes<HTMLButtonElement> & VariantProps<typeof buttonStyles>;

export function Button(props: ButtonProps) {
  const [variants, buttonProps] = splitProps(props, ["intent", "size", "class"]);
  return <button {...buttonProps} class={buttonStyles({ ...variants, class: variants.class })} />;
}
