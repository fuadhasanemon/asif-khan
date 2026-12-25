/** Ledger title band shared by the CV reading page and its request pages. */
export function CvBand({ title }: { title: string }) {
  return <header className="cv-band on-ledger"><div className="wrap"><h1>{title}</h1></div></header>
}
