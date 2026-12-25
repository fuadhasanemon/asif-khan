/** AK-47: a policy analyst in a beret, with a bar chart in one lens and a parliament in the other. */
export function Analyst({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 200 200" className={`an ${className}`} aria-hidden="true">
      <path className="an-ink" d="M22 200C24 168 48 156 78 149L100 172 122 149C152 156 176 168 178 200Z" />
      <path className="an-bare" d="M78 149L66 158 86 188 100 172 114 188 134 158 122 149 100 171Z" />
      <path className="an-tie" d="M92 170H108L105 180 111 200H89L95 180Z" />
      <path className="an-bare" d="M60 78H140V112C140 142 122 158 100 158S60 142 60 112Z" />
      <path className="an-ink" d="M60 76V104C55 100 52 92 53 76ZM140 76V104C145 100 148 92 147 76Z" />
      <path
        className="an-ink"
        fillRule="evenodd"
        d="M60 118C64 122 70 126 78 126C88 126 92 130 100 130S112 126 122 126C130 126 136 122 140 118C140 146 122 164 100 164S60 146 60 118ZM88 139Q100 134 112 139 100 146 88 139Z"
      />
      <circle className="an-ink" cx="79" cy="100" r="19" />
      <circle className="an-ink" cx="121" cy="100" r="19" />
      <path className="an-line" d="M95 97Q100 93 105 97M60 97L54 94M140 97L146 94" />
      <g className="an-bare an-bars">
        <rect x="68" y="101" width="5" height="9" rx="1" />
        <rect x="76.5" y="95" width="5" height="15" rx="1" />
        <rect x="85" y="88" width="5" height="22" rx="1" />
      </g>
      <g className="an-bare">
        <circle cx="110.5" cy="106" r="2.3" />
        <circle cx="113" cy="98.5" r="2.3" />
        <circle cx="121" cy="95" r="2.3" />
        <circle cx="129" cy="98.5" r="2.3" />
        <circle cx="131.5" cy="106" r="2.3" />
        <circle cx="117.5" cy="105.5" r="2.3" />
        <circle cx="124.5" cy="105.5" r="2.3" />
      </g>
      <g className="an-hat">
        <path className="an-ink" d="M50 80C38 74 32 58 40 44 52 24 82 14 112 17 146 20 170 36 174 56 177 72 166 81 153 80Q100 60 50 80Z" />
        <path className="an-ink" d="M108 18Q110 9 116 8L118 11Q114 13 114 19Z" />
        <circle className="an-bare" cx="72" cy="50" r="13" />
        <text className="an-num" x="72" y="55.5" textAnchor="middle">
          47
        </text>
      </g>
    </svg>
  )
}
