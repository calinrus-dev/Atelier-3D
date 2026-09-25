export function Mark() {
  return (
    <svg viewBox="0 0 40 40" fill="none" aria-hidden="true">
      <path
        d="M6 29V12L20 5l14 7v17L20 36 6 29Z"
        stroke="currentColor"
        strokeWidth="1.7"
      />
      <path
        d="m6 12 14 7 14-7M20 19v17M13 25l7-3 7 3"
        stroke="currentColor"
        strokeWidth="1.7"
      />
      <path d="M13 25v-8l7-3 7 3v8" stroke="currentColor" strokeWidth="1.7" />
    </svg>
  );
}
export function NodeIcon({
  kind,
}: {
  kind: "room" | "furniture" | "group" | "mesh";
}) {
  const paths = {
    room: "M3 19V6l9-3 9 3v13l-9 3-9-3Zm0-13 9 3 9-3M12 9v13",
    furniture:
      "M5 10V7a3 3 0 0 1 3-3h8a3 3 0 0 1 3 3v3M5 10H3v8h18v-8h-2M5 10v5h14v-5M5 18v3m14-3v3",
    group: "M3 6h7l2 3h9v11H3V6Z",
    mesh: "m12 3 9 5v9l-9 5-9-5V8l9-5Zm-9 5 9 5 9-5M12 13v9",
  };
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.55"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={paths[kind]} />
    </svg>
  );
}
