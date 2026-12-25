/** The mark of Guerrilla Solution, drawn from its logo. */
const CAP = "M55.5 78.4A155 155 0 0 1 315 81.3A97.5 97.5 0 0 0 190.1 118.9A9.6 9.6 0 0 1 173.6 118.9A97.5 97.5 0 0 0 55.5 78.4Z"
const FRAME = "M158.8 128.2A26.9 26.9 0 0 0 204.9 128.2A80 80 0 1 1 204.9 210.8A26.9 26.9 0 0 0 158.8 210.8A80 80 0 1 1 158.8 128.2ZM31.3 169.5a59 59 0 1 0 118 0a59 59 0 1 0-118 0ZM214.4 169.5a59 59 0 1 0 118 0a59 59 0 1 0-118 0Z"
/** The assistant's face. Its eyes are moved by rain.ts on the opening screen, and by CSS while it looks something up. */
export const Avatar = () => (
  <svg className="gs" viewBox="4 4 356 252" aria-hidden="true">
    <path className="gs-cap" d={CAP} />
    <path className="gs-lens" d="M90.3 169.5h0M273.4 169.5h0" />
    <path className="gs-frame" fillRule="evenodd" d={FRAME} />
    <g className="gs-eyes">
      <circle cx="90.3" cy="169.5" r="34.8" />
      <circle cx="273.4" cy="169.5" r="34.8" />
    </g>
  </svg>
)
