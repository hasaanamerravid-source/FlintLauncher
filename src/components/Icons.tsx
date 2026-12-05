import type { JSX } from "solid-js";

interface IconProps {
  size?: number;
  class?: string;
}

function base(props: IconProps, children: JSX.Element): JSX.Element {
  return (
    <svg
      width={props.size ?? 20}
      height={props.size ?? 20}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="1.8"
      stroke-linecap="round"
      stroke-linejoin="round"
      class={props.class}
      aria-hidden="true"
    >
      {children}
    </svg>
  );
}

export function ChevronDown(props: IconProps) {
  return base(props, <path d="M6 9l6 6 6-6" />);
}

export function Pause(props: IconProps) {
  return base(
    props,
    <>
      <rect x="7" y="5" width="3.5" height="14" rx="0.5" />
      <rect x="13.5" y="5" width="3.5" height="14" rx="0.5" />
    </>,
  );
}

export function Stop(props: IconProps) {
  return base(props, <rect x="6.5" y="6.5" width="11" height="11" rx="0.5" />);
}

export function ChevronUp(props: IconProps) {
  return base(props, <path d="M6 15l6-6 6 6" />);
}

export function ArrowRight(props: IconProps) {
  return base(props, <path d="M5 12h14M13 6l6 6-6 6" />);
}

export function Folder(props: IconProps) {
  return base(
    props,
    <path d="M3 7.5A2.5 2.5 0 0 1 5.5 5H9l2 2.5h7.5A2.5 2.5 0 0 1 21 10v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7.5z" />,
  );
}

export function Plus(props: IconProps) {
  return base(props, <path d="M12 5v14M5 12h14" />);
}

export function Trash(props: IconProps) {
  return base(
    props,
    <>
      <path d="M4 7h16M9 7V4.8A.8.8 0 0 1 9.8 4h4.4a.8.8 0 0 1 .8.8V7M6.5 7l.8 12.2a1.8 1.8 0 0 0 1.8 1.8h5.8a1.8 1.8 0 0 0 1.8-1.8L17.5 7" />
      <path d="M10 11v6M14 11v6" />
    </>,
  );
}

export function Check(props: IconProps) {
  return base(props, <path d="M4.5 12.5l5 5 10-11" />);
}

export function Close(props: IconProps) {
  return base(props, <path d="M6 6l12 12M18 6L6 18" />);
}

export function Download(props: IconProps) {
  return base(
    props,
    <>
      <path d="M12 3v12M7 10l5 5 5-5" />
      <path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" />
    </>,
  );
}

export function Refresh(props: IconProps) {
  return base(
    props,
    <>
      <path d="M20 11a8 8 0 0 0-14.8-4M4 13a8 8 0 0 0 14.8 4" />
      <path d="M20 4v7h-7M4 20v-7h7" />
    </>,
  );
}

export function NewsIcon(props: IconProps) {
  return base(
    props,
    <>
      <path d="M4 5h12v14H6a2 2 0 0 1-2-2V5z" />
      <path d="M16 8h3a1 1 0 0 1 1 1v8a2 2 0 0 1-2 2h-2" />
      <path d="M7 8.5h6M7 12h6M7 15.5h4" />
    </>,
  );
}

export function Sliders(props: IconProps) {
  return base(
    props,
    <>
      <path d="M4 7h10M18 7h2M4 17h4M12 17h8" />
      <circle cx="16" cy="7" r="2" />
      <circle cx="10" cy="17" r="2" />
    </>,
  );
}

export function Play(props: IconProps) {
  return base(props, <path d="M8 5.5l10 6.5-10 6.5z" fill="currentColor" stroke="none" />);
}

export function PlayDemo(props: IconProps) {
  return base(
    props,
    <>
      <path d="M8 6l9 6-9 6z" fill="currentColor" stroke="none" />
      <path d="M5 5v14" />
    </>,
  );
}

export function User(props: IconProps) {
  return base(
    props,
    <>
      <circle cx="12" cy="8" r="3.5" />
      <path d="M4.5 20a7.5 7.5 0 0 1 15 0" />
    </>,
  );
}

export function ExternalLink(props: IconProps) {
  return base(
    props,
    <>
      <path d="M14 4h6v6M20 4l-9 9" />
      <path d="M19 14v4a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h4" />
    </>,
  );
}

export function Search(props: IconProps) {
  return base(
    props,
    <>
      <circle cx="11" cy="11" r="7" />
      <path d="M20 20l-3.5-3.5" />
    </>,
  );
}

export function JavaCup(props: IconProps) {
  return base(
    props,
    <>
      <path d="M5 8h12v6a5 5 0 0 1-5 5h-2a5 5 0 0 1-5-5V8z" />
      <path d="M17 9h1.5a2.5 2.5 0 0 1 0 5H17" />
      <path d="M8 3c0 1.2 1 1.6 1 2.8M12 3c0 1.2 1 1.6 1 2.8" />
    </>,
  );
}

export function Info(props: IconProps) {
  return base(
    props,
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 11v5M12 8h.01" />
    </>,
  );
}

export function Puzzle(props: IconProps) {
  return base(
    props,
    <path d="M10 4.5A2 2 0 0 1 14 5v1.5h2.5A1.5 1.5 0 0 1 18 8v2.5h1.5a2 2 0 1 1 0 4H18V17a1.5 1.5 0 0 1-1.5 1.5H14V20a2 2 0 1 1-4 0v-1.5H7.5A1.5 1.5 0 0 1 6 17v-2.5H4.5a2 2 0 1 1 0-4H6V8a1.5 1.5 0 0 1 1.5-1.5H10z" />,
  );
}

export function Terminal(props: IconProps) {
  return base(
    props,
    <>
      <path d="M4 5h16v14H4z" />
      <path d="M8 10l2.5 2L8 14M13 14h3" />
    </>,
  );
}
