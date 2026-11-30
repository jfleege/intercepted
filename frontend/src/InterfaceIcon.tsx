type IconName = 'dashboard' | 'matchups' | 'performance' | 'players' | 'markets' | 'right' | 'left' | 'up' | 'down' | 'chevron-left' | 'chevron-right' | 'chevron-down' | 'external' | 'poker-chips';

export default function InterfaceIcon({ name, size = 22 }: { name: IconName; size?: number | string }) {
  return <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false" style={{ verticalAlign: 'middle', flexShrink: 0 }}>
    {name === 'dashboard' && <path d="m3 10 9-7 9 7v9a2 2 0 0 1-2 2h-4v-7H9v7H5a2 2 0 0 1-2-2z"/>}
    {name === 'matchups' && <><path d="M4 7h15m-4-4 4 4-4 4M20 17H5m4-4-4 4 4 4"/></>}
    {name === 'performance' && <><path d="M3 3v16a2 2 0 0 0 2 2h16M7 15l4-5 4 3 6-7m-5 0h5v5"/></>}
    {name === 'players' && <><circle cx="12" cy="7" r="3.5"/><path d="M5 21v-2a5 5 0 0 1 5-5h4a5 5 0 0 1 5 5v2"/></>}
    {name === 'markets' && <><path d="M4 7h16M4 17h16"/><circle cx="9" cy="7" r="2" fill="#0e2030"/><circle cx="15" cy="17" r="2" fill="#0e2030"/></>}
    {name === 'right' && <path d="M3 12h18m-7-7 7 7-7 7"/>}
    {name === 'left' && <path d="M21 12H3m7-7-7 7 7 7"/>}
    {name === 'up' && <path d="M12 21V3m-7 7 7-7 7 7"/>}
    {name === 'down' && <path d="M12 3v18m-7-7 7 7 7-7"/>}
    {name === 'chevron-left' && <path d="m15 5-7 7 7 7"/>}
    {name === 'chevron-right' && <path d="m9 5 7 7-7 7"/>}
    {name === 'chevron-down' && <path d="m5 9 7 7 7-7"/>}
    {name === 'poker-chips' && <g stroke="none">
      <circle cx="12" cy="12" r="11" fill="currentColor"/>
      <circle cx="12" cy="12" r="8.7" fill="none" stroke="#e8f1f5" strokeWidth="2.75" strokeDasharray="2.8 6.31" transform="rotate(-13 12 12)"/>
      <circle cx="12" cy="12" r="10.45" fill="none" stroke="#fff" strokeOpacity=".28" strokeWidth=".65"/>
      <circle cx="12" cy="12" r="7.15" fill="#0a1824"/>
      <circle cx="12" cy="12" r="6.25" fill="#142d40" stroke="#2a4b5c" strokeWidth=".65"/>
    </g>}
    {name === 'external' && <path d="m4 20 16-16M9 4h11v11"/>}
  </svg>;
}
