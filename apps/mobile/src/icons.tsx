const PATHS = {
  back: "M9.75 3.5 5.25 8l4.5 4.5",
  star: "m8 2 1.8 3.8 4.2.5-3.1 2.9.8 4.1L8 11.3l-3.7 2 .8-4.1L2 6.3l4.2-.5z",
  code: "M2.5 2.5h4v4h-4zM9.5 2.5h4v4h-4zM2.5 9.5h4v4h-4zM9.5 9.5h1.5v1.5H9.5zM12 12h1.5v1.5H12z",
};
export const Icon = ({ name, full }: { name: keyof typeof PATHS; full?: boolean }) => (
  <svg viewBox="0 0 16 16" aria-hidden="true" fill={full ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round"><path d={PATHS[name]} /></svg>
);
