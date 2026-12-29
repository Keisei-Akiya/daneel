import type { JSX } from "@solidjs/web";

const Icon = (props: { size: number; children: JSX.Element }) => (
  <svg
    width={props.size}
    height={props.size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    stroke-width="2"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
  >
    {props.children}
  </svg>
);

export const MenuIcon = (props: { size: number }) => (
  <Icon size={props.size}>
    <path d="M4 5h16" />
    <path d="M4 12h16" />
    <path d="M4 19h16" />
  </Icon>
);

export const PencilIcon = (props: { size: number }) => (
  <Icon size={props.size}>
    <path d="M17 3a2.8 2.8 0 0 1 4 4L7.5 20.5 3 21l.5-4.5Z" />
  </Icon>
);

export const XIcon = (props: { size: number }) => (
  <Icon size={props.size}>
    <path d="M18 6 6 18" />
    <path d="m6 6 12 12" />
  </Icon>
);

export const NewChatIcon = (props: { size: number }) => (
  <Icon size={props.size}>
    <path d="M22 17a2 2 0 0 1-2 2H6.828a2 2 0 0 0-1.414.586l-2.202 2.202A.71.71 0 0 1 2 21.286V5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2z" />
    <path d="M12 8v6" />
    <path d="M9 11h6" />
  </Icon>
);

export const SettingsIcon = (props: { size: number }) => (
  <Icon size={props.size}>
    <path d="M9.671 4.136a2.34 2.34 0 0 1 4.659 0 2.34 2.34 0 0 0 3.319 1.915 2.34 2.34 0 0 1 2.33 4.033 2.34 2.34 0 0 0 0 3.831 2.34 2.34 0 0 1-2.33 4.033 2.34 2.34 0 0 0-3.319 1.915 2.34 2.34 0 0 1-4.659 0 2.34 2.34 0 0 0-3.32-1.915 2.34 2.34 0 0 1-2.33-4.033 2.34 2.34 0 0 0 0-3.831A2.34 2.34 0 0 1 6.35 6.051a2.34 2.34 0 0 0 3.319-1.915" />
    <circle cx="12" cy="12" r="3" />
  </Icon>
);

export const ChevronRightIcon = (props: { size: number }) => (
  <Icon size={props.size}>
    <path d="m9 18 6-6-6-6" />
  </Icon>
);

export const HomeIcon = (props: { size: number }) => (
  <Icon size={props.size}>
    <path d="M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8" />
    <path d="M3 10a2 2 0 0 1 .71-1.53l7-6a2 2 0 0 1 2.58 0l7 6A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
  </Icon>
);

export const ImagesIcon = (props: { size: number }) => (
  <Icon size={props.size}>
    <rect width="18" height="18" x="3" y="3" rx="2" />
    <circle cx="9" cy="9" r="2" />
    <path d="m21 15-3.09-3.09a2 2 0 0 0-2.82 0L6 21" />
  </Icon>
);

export const PlusIcon = (props: { size: number }) => (
  <Icon size={props.size}>
    <path d="M5 12h14" />
    <path d="M12 5v14" />
  </Icon>
);

export const SendIcon = (props: { size: number }) => (
  <Icon size={props.size}>
    <path d="M10.03 15.76a3 3 0 0 0-1.8-1.8l-5.71-2.08a1 1 0 0 1 .1-1.8l17-7a1 1 0 0 1 1.3 1.3l-7 17a1 1 0 0 1-1.86-.04z" />
    <path d="M20.7 3.3 9.34 14.66" />
  </Icon>
);
