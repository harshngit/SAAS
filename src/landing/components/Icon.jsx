// Simple line icons (stroke = currentColor). Usage: <Icon name="lead" className="w-5 h-5" />
const paths = {
  check: <path d="M5 12.5l4.5 4.5L19 7.5" strokeWidth="3" />,
  arrow: <path d="M5 12h14M13 6l6 6-6 6" />,
  up: <path d="M12 19V5M5.5 11.5L12 5l6.5 6.5" />,
  dashboard: <><rect x="3.5" y="3.5" width="7" height="7" rx="1.5" /><rect x="13.5" y="3.5" width="7" height="7" rx="1.5" /><rect x="3.5" y="13.5" width="7" height="7" rx="1.5" /><rect x="13.5" y="13.5" width="7" height="7" rx="1.5" /></>,
  users: <><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20c.8-3.6 3.4-5.5 6.5-5.5s5.7 1.9 6.5 5.5" /><path d="M16 4.6a3.5 3.5 0 010 6.8M18.5 14.8c1.6.8 2.7 2.5 3 5.2" /></>,
  lead: <><circle cx="10" cy="8" r="3.5" /><path d="M3.5 20c.8-3.6 3.4-5.5 6.5-5.5 1.6 0 3 .5 4.1 1.4M19 14v6M16 17h6" /></>,
  doc: <><path d="M14 3H6.5A1.5 1.5 0 005 4.5v15A1.5 1.5 0 006.5 21h11a1.5 1.5 0 001.5-1.5V8z" /><path d="M14 3v5h5M8.5 13h7M8.5 17h5" /></>,
  cart: <><path d="M3 4h2.5l2.2 11h10.6l2-8H6.4" /><circle cx="9" cy="19.5" r="1.4" /><circle cx="17" cy="19.5" r="1.4" /></>,
  truck: <><path d="M2.5 6.5h11v10h-11zM13.5 10h4l3.5 3.5v3h-7.5" /><circle cx="7" cy="18" r="1.8" /><circle cx="17.5" cy="18" r="1.8" /></>,
  invoice: <><path d="M6 2.5h12v19l-3-2-3 2-3-2-3 2z" /><path d="M9.5 7.5h5M9.5 11h5M10.5 14.5h3" /></>,
  rupee: <path d="M6.5 4h11M6.5 8.5h11M9 4c5 0 5 9 0 9H6.5l8 7" />,
  wallet: <><path d="M3.5 7.5h15a2 2 0 012 2v8.5a2 2 0 01-2 2h-13a2 2 0 01-2-2z" /><path d="M3.5 7.5l11-3.5v3.5M16.5 13.5h1" /></>,
  chart: <path d="M3.5 20.5h17M6.5 16.5v-4M11 16.5v-8M15.5 16.5V11M20 16.5V5" />,
  trend: <path d="M3 17l6-6 4 4 8-8M15 7h6v6" />,
  box: <><path d="M12 2.8l8.5 4.6v9.2L12 21.2l-8.5-4.6V7.4z" /><path d="M3.5 7.4L12 12l8.5-4.6M12 12v9.2" /></>,
  shield: <><path d="M12 2.8l7.5 3v5.6c0 4.6-3.1 8.4-7.5 9.8-4.4-1.4-7.5-5.2-7.5-9.8V5.8z" /><path d="M8.8 12l2.2 2.2 4.4-4.4" /></>,
  cal: <><rect x="3.5" y="5" width="17" height="15.5" rx="2" /><path d="M3.5 10h17M8 3v4M16 3v4M8 14l2 2 4-4" /></>,
  wa: <><path d="M4 20l1.3-4A8.5 8.5 0 1112 20.5a8.6 8.6 0 01-4-1z" /><path d="M9 9c0 3 2.5 6 6 6l1-1.6-2-1-1 1c-1-.4-2-1.4-2.4-2.4l1-1-1-2z" /></>,
  building: <path d="M4 21V4.5A1.5 1.5 0 015.5 3h8A1.5 1.5 0 0115 4.5V21M15 9h3.5A1.5 1.5 0 0120 10.5V21M2.5 21h19M8 7h3M8 11h3M8 15h3" />,
  log: <><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12l3 2" /></>,
  palette: <><path d="M12 3a9 9 0 100 18c1.2 0 1.8-.9 1.8-1.8 0-1.4-1.3-1.7-1.3-3 0-.9.7-1.6 1.6-1.6H17a4 4 0 004-4C21 6.6 17 3 12 3z" /><circle cx="7.5" cy="11" r="1" /><circle cx="10.5" cy="7" r="1" /><circle cx="15" cy="7.5" r="1" /></>,
  sliders: <><path d="M4 6h9M17 6h3M4 12h3M11 12h9M4 18h11M19 18h1" /><circle cx="15" cy="6" r="2" /><circle cx="9" cy="12" r="2" /><circle cx="17" cy="18" r="2" /></>,
  drop: <path d="M12 3s6.5 7 6.5 11.5a6.5 6.5 0 01-13 0C5.5 10 12 3 12 3z" />,
  store: <path d="M3.5 9l1.5-5h14l1.5 5M3.5 9a2.8 2.8 0 005.5 0 2.8 2.8 0 005.8 0 2.8 2.8 0 005.7 0M5 11.5V20h14v-8.5M10 20v-5h4v5" />,
  factory: <path d="M3 21V10l5 3V10l5 3V10l5 3V4h3v17zM7 17h2M12 17h2M17 17h1" />,
  tool: <path d="M14.5 6.5a4 4 0 015.2-2.2l-2.6 2.6 1 2 2 1 2.6-2.6a4 4 0 01-5.3 5.3L9 21a2.1 2.1 0 01-3-3l8.3-8.3a4 4 0 01.2-3.2z" />,
  pill: <><rect x="2.8" y="8.5" width="18.4" height="7" rx="3.5" transform="rotate(-45 12 12)" /><path d="M8.7 8.7l6.6 6.6" /></>,
  bolt: <path d="M13 2.5L4.5 13.5H12l-1 8 8.5-11H12z" />,
  cloud: <path d="M7 18.5a4.5 4.5 0 01-.6-9A6 6 0 0118 8.5a5 5 0 01-.5 10z" />,
  download: <path d="M12 4v12M6.5 10.5L12 16l5.5-5.5M4.5 20h15" />,
  returns: <path d="M9 14L4 9l5-5M4 9h10.5a5.5 5.5 0 010 11H11" />,
  settings: <><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.7 1.7 0 00.3 1.8l.1.1a2 2 0 11-2.8 2.8l-.1-.1a1.7 1.7 0 00-1.8-.3 1.7 1.7 0 00-1 1.5V21a2 2 0 11-4 0v-.1a1.7 1.7 0 00-1.1-1.5 1.7 1.7 0 00-1.8.3l-.1.1a2 2 0 11-2.8-2.8l.1-.1a1.7 1.7 0 00.3-1.8 1.7 1.7 0 00-1.5-1H3a2 2 0 110-4h.1a1.7 1.7 0 001.5-1.1 1.7 1.7 0 00-.3-1.8l-.1-.1a2 2 0 112.8-2.8l.1.1a1.7 1.7 0 001.8.3H9a1.7 1.7 0 001-1.5V3a2 2 0 114 0v.1a1.7 1.7 0 001 1.5 1.7 1.7 0 001.8-.3l.1-.1a2 2 0 112.8 2.8l-.1.1a1.7 1.7 0 00-.3 1.8V9a1.7 1.7 0 001.5 1H21a2 2 0 110 4h-.1a1.7 1.7 0 00-1.5 1z" /></>,
  heart: <path d="M12 20s-7.5-4.6-7.5-10A4.3 4.3 0 0112 7.6 4.3 4.3 0 0119.5 10c0 5.4-7.5 10-7.5 10z" />,
  menu: <path d="M4 7h16M4 12h16M4 17h16" />,
  close: <path d="M6 6l12 12M18 6L6 18" />,
  phone: <><rect x="6.5" y="2.5" width="11" height="19" rx="2.5" /><path d="M10.5 18.5h3" /></>,
  plus: <path d="M12 5v14M5 12h14" />,
  devices: <><rect x="2.5" y="4" width="14" height="10" rx="1.5" /><path d="M1.5 17h12" /><rect x="16" y="8" width="6" height="12" rx="1.5" /><path d="M18.5 17.5h1" /></>,
}

export default function Icon({ name, className = 'w-5 h-5', strokeWidth = 2 }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth}
      strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      {paths[name]}
    </svg>
  )
}

// Beas Suite cloud + butterfly mark (transparent PNG, ~1.6:1)
export function LogoMark({ className = 'h-9 w-auto' }) {
  return <img src="/logo-mark.png" alt="" aria-hidden="true" width="160" height="100" className={`logo-mark object-contain ${className}`} />
}
