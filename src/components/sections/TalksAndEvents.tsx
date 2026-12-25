import { byEvent, GALLERY_PATH, GALLERY_TITLE, type Photo } from "@/lib/gallery/model"

const day = (date: string) => new Date(date).toLocaleDateString("en-US", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" })

/** Photos two by two; each takes a share of the row that gives both the same height, uncropped. */
const pairs = (photos: Photo[]) => photos.flatMap((_, i) => (i % 2 ? [] : [photos.slice(i, i + 2)]))

/** The Talks & Events page: one entry per event. `previewKey` lets the admin preview load hidden photos. */
export function TalksAndEvents({ photos, previewKey }: { photos: Photo[]; previewKey?: string }) {
  const src = (p: Photo, width: number) => `${GALLERY_PATH}/photo/${p.id}-${width}.webp${previewKey ? `?key=${previewKey}` : ""}`
  const events = byEvent(photos)
  // Phones: 60vw, though photos fill the width, picks files near twice the display size; three times costs far more data than it shows.
  const first = events[0]?.photos[0]

  return (
    <section className="section first page-top" aria-labelledby="talks-h">
      <div className="wrap">
        {/* SectionHead without its scroll reveal: this page streams in, and the admin preview has no motion layer. */}
        <div className="sec-head" data-shown="">
          <span className="sec-rule" aria-hidden="true" />
          <h1 className="h2" id="talks-h">
            {GALLERY_TITLE}
          </h1>
        </div>
        <ol className="ev">
          {events.map((e) => (
            <li key={e.key} className="ev-item">
              <div className="ev-head">
                <h2 className="ev-t">{e.event}</h2>
                <p className="ev-m">
                  <time dateTime={e.date}>{day(e.date)}</time>
                  {e.place ? <span>{e.place}</span> : null}
                </p>
              </div>
              <div className="ev-photos">
                {pairs(e.photos).map((row) => (
                  <div key={row[0]!.id} className="ev-row">
                    {row.map((p) => (
                      <figure key={p.id} style={{ "--ratio": p.width / p.height } as React.CSSProperties}>
                        {/* Already sized on upload; next/image would keep its own public copies. */}
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={src(p, p.sizes.at(-1)!)}
                          srcSet={p.sizes.map((w) => `${src(p, w)} ${w}w`).join(", ")}
                          sizes={row.length > 1 ? "(max-width: 760px) 60vw, 480px" : "(max-width: 760px) 60vw, 720px"}
                          width={p.width}
                          height={p.height}
                          alt={`${e.event}, photo ${e.photos.indexOf(p) + 1} of ${e.photos.length}`}
                          loading={p === first ? "eager" : "lazy"}
                          fetchPriority={p === first ? "high" : undefined}
                          decoding="async"
                        />
                        {p.caption ? <figcaption>{p.caption}</figcaption> : null}
                      </figure>
                    ))}
                  </div>
                ))}
              </div>
            </li>
          ))}
        </ol>
      </div>
    </section>
  )
}
