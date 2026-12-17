import { SectionHead } from "./SectionHead"

const pieces = [
  { title: "Is Bangladesh Prepared for Snowfall?", cover: "/files/snowfall.svg", alt: "Illustrated cover with topographic contours and a snow crystal" },
  { title: "Whose Sentiment Counts?", cover: "/files/sentiment.svg", alt: "Illustrated cover with overlapping distributions" },
]

export function Insights() {
  return (
    <section id="insights" className="section insights" aria-labelledby="insights-h">
      <div className="wrap">
        <SectionHead id="insights" title="Policy Insights" intro="Forthcoming essays on public policy and the politics of evidence." />
        <div className="insights-grid">
          {pieces.map((piece) => (
            <article className="insight-card" key={piece.title}>
              {/* The covers are original illustrations with their titles set as vector type. */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={piece.cover} alt={piece.alt} width="480" height="640" />
              <div className="insight-meta"><span>{piece.title}</span><span className="insight-status">Coming soon</span></div>
            </article>
          ))}
        </div>
      </div>
    </section>
  )
}
