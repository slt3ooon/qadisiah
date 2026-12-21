/** The entrance motif is repeated in the teacher's class directory. */
export function SchoolIllustration() {
  return (
    <svg className="school-scene" aria-hidden="true" viewBox="0 0 440 270" fill="none">
      <defs>
        <linearGradient id="school-wall" x2="0" y2="1">
          <stop stopColor="#fffdf6" /><stop offset="1" stopColor="#f1ddc8" />
        </linearGradient>
        <linearGradient id="school-roof" x2="1" y2=".7">
          <stop stopColor="#9586df" /><stop offset="1" stopColor="#51428f" />
        </linearGradient>
        <linearGradient id="school-glass" x2=".85" y2="1">
          <stop stopColor="#6e8cce" /><stop offset="1" stopColor="#b1dbf8" />
        </linearGradient>
        <g id="school-window">
          <rect width="23" height="31" rx="5" fill="#fff" />
          <rect x="2" y="2" width="19" height="26" rx="3" fill="url(#school-glass)" />
          <path d="M11.5 3v26M2 12h19" stroke="white" strokeWidth="2" />
          <rect y="29" width="23" height="4" rx="2" fill="#cbb7b0" />
        </g>
        <g id="school-wing">
          <rect x="67" y="116" width="126" height="110" rx="6" fill="url(#school-wall)" />
          <path fill="#524184" opacity=".1" d="M67 117h126v109h-26v-94H67z" />
          <rect x="59" y="107" width="125" height="14" rx="6" fill="url(#school-roof)" />
          {[85,117,149].map(x => <g key={x}><use href="#school-window" x={x} y="137"/><use href="#school-window" x={x} y="180"/></g>)}
        </g>
        <g id="school-tree">
          <rect x="-18" width="36" height="76" rx="18" fill="#62b5a3" />
          <path d="M0 32v64m0-37-10-12m10 3 10-11" stroke="#356c72" strokeWidth="4" strokeLinecap="round"/>
        </g>
        <path id="school-cloud" d="M0 0a12 12 0 0 1 12-12 18 18 0 0 1 36 2A10 10 0 0 1 58 0Z" fill="white" />
      </defs>
      <circle cx="118" cy="75" r="38" fill="#ffca7b" />
      <g className="scene-wind"><use href="#school-cloud" x="48" y="79"/><use href="#school-cloud" x="329" y="61"/></g>
      <path d="M276 52q6-2 11 5 1-7 9-9m5 24q7-2 11 4 1-6 8-8" stroke="#655da4" strokeWidth="3" strokeLinecap="round"/>
      <ellipse cx="220" cy="233" rx="209" ry="15" fill="#56458e" opacity=".13"/>
      <use href="#school-wing" /><use href="#school-wing" transform="translate(440 0) scale(-1 1)" />
      <rect x="169" y="101" width="102" height="128" rx="5" fill="url(#school-wall)" />
      <path d="M169 108h102v15H169z" fill="#d0bbaa"/>
      <path d="M220 73V19" stroke="#655794" strokeWidth="4" strokeLinecap="round"/>
      <path d="M222 20q22-10 44 0v25q-23-10-44 0z" fill="#299577"/>
      <path d="M158 102l55-44q7-5 14 0l55 44q7 10-5 10H163q-12 0-5-10" fill="url(#school-roof)"/>
      <circle cx="220" cy="100" r="22" fill="#443978"/><circle cx="220" cy="100" r="18" fill="white"/>
      <path d="M220 89v11l9 5" stroke="#564482" strokeLinecap="round" strokeWidth="3.2" />
      <path d="M191 226v-48a29 29 0 0 1 58 0v48" fill="#fff8ed" stroke="#dfc2ac" strokeWidth="3"/>
      <path d="M197 226v-48a23 23 0 0 1 46 0v48" fill="url(#school-roof)" />
      <path d="M220 157v68m-22-46h44" stroke="#d2c6f8" strokeWidth="2.5"/>
      <path d="M183 227h74m-84 7h94" stroke="#958cc0" strokeWidth="7" strokeLinecap="round"/>
      <use href="#school-tree" x="49" y="137" /><use href="#school-tree" x="391" y="137" />
      <path d="M19 232a22 22 0 0 1 37-16 27 27 0 0 1 52 8 20 20 0 0 1 29 8Z" fill="#81cab5"/>
      <path d="M311 232a16 16 0 0 1 29-10 24 24 0 0 1 46-10 19 19 0 0 1 33 20Z" fill="#419789"/>
    </svg>
  );
}
