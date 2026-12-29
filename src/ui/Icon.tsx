const PATHS = {
  back: 'M15 5l-7 7 7 7',
  next: 'M9 5l7 7-7 7',
  up: 'M12 19V5M6 11l6-6 6 6',
  down: 'M12 5v14M6 13l6 6 6-6',
  home: 'M4 11l8-7 8 7v9h-5v-6H9v6H4z',
  trade: 'M7 4v14M3 14l4 4 4-4M17 20V6M13 10l4-4 4 4',
  cash: 'M3 7h18v11H3zM12 10a2.500 2.500 0 1 0 0 5 2.500 2.500 0 0 0 0-5M6 10.500v4M18 10.500v4',
  dollar: 'M12 2.500v19M17 7.500C16.500 6 14.500 5 12 5 9 5 7 6.300 7 8.500c0 4.700 10 2.300 10 7 0 2.200-2 3.500-5 3.500-2.700 0-4.700-1.100-5.200-3',
  backup: 'M7 18a4.500 4.500 0 0 1 0-9 5.500 5.500 0 0 1 10.500 1.500A3.800 3.800 0 0 1 17 18M12 20v-8M9 15l3-3 3 3',
  sync: 'M20 5v5h-5M4 19v-5h5M19 10a7.500 7.500 0 0 0-13-2.500M5 14a7.500 7.500 0 0 0 13 2.500',
  eye: 'M2 12s3.600-6.500 10-6.500S22 12 22 12s-3.600 6.500-10 6.500S2 12 2 12ZM12 9.200a2.800 2.800 0 1 0 0 5.600 2.800 2.800 0 0 0 0-5.600',
  eyeOff: 'M2 12s3.600-6.500 10-6.500S22 12 22 12s-3.600 6.500-10 6.500S2 12 2 12ZM4 4l16 16',
  settings: 'M10.3 4.9L10.5 2.1h3L13.7 4.9L15.8 5.8L17.9 4L20 6.1L18.2 8.2L19.1 10.3L21.9 10.5v3L19.1 13.7L18.2 15.8L20 17.9L17.9 20L15.8 18.2L13.7 19.1L13.5 21.9h-3L10.3 19.1L8.2 18.2L6.1 20L4 17.9L5.8 15.8L4.9 13.7L2.1 13.5v-3L4.9 10.3L5.8 8.2L4 6.1L6.1 4L8.2 5.8ZM12 8.8a3.2 3.2 0 1 0 0 6.4 3.2 3.2 0 0 0 0-6.4',
  grip: 'M4 8h16M4 12h16M4 16h16',
  file: 'M6 3h8l4 4v14H6zM14 3v4h4',
  graph: 'M4 4v16h16M7 15l4-5 3 3 6-7',
  key: 'M14 10a4.500 4.500 0 1 0-4.300 4.500L12 12h2.500v2.500H17V17h3v-3l-6-4',
  list: 'M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01',
  help: 'M9 9a3 3 0 1 1 4 2.800c-.8.400-1 1-1 1.700M12 17h.01M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18',
  guide: 'M5 4h11l3 3v13H5zM9 11l2 2 4-4',
  play: 'M8 5l11 7-11 7z',
  undo: 'M9 14L4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3',
  redo: 'M15 14l5-5-5-5M20 9H10a6 6 0 0 0 0 12h3',
  tick: 'M5 13l5 5 9-11',
  close: 'M6 6l12 12M18 6L6 18',
  expand: 'M9 4H4v5M15 4h5v5M9 20H4v-5M15 20h5v-5',
  shrink: 'M4 9h5V4M20 9h-5V4M4 15h5v5M20 15h-5v5',
  sliders: 'M4 7h9M17 7h3M15 5v4M4 17h3M11 17h9M9 15v4',
  bell: 'M6 16v-5a6 6 0 0 1 12 0v5l2 2H4zM10 21h4',
  warning: 'M12 4l9 16H3zM12 10v4M12 17h.01',
} as const;

export type IconName = keyof typeof PATHS;

export function Icon({ name, size = 22, weight = 2 }: { name: IconName; size?: number; weight?: number }) {
  return (
    <svg
      aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth={weight} strokeLinecap="round" strokeLinejoin="round"
    >
      <path d={PATHS[name]} />
    </svg>
  );
}
