import { methods, sections, site } from "@/lib/content"
import { SectionHead } from "./SectionHead"

const groups = [
  { title: "Quantitative and computational", ids: ["regression", "text", "survey"] },
  { title: "Qualitative and comparative", ids: ["interviews", "mixed", "pt", "case", "archival", "policy"] },
  { title: "Design and synthesis", ids: ["experiment", "slr"] },
]

export function Methods() {
  const s = sections.skills
  return <section id="skills" className="section" aria-labelledby="skills-h">
    <div className="wrap">
      <SectionHead id="skills" title={s.title} intro="Research methods and tools drawn from my current CV." />
      <div className="methods-cards">
        {groups.map(group => <section className="methods-card" key={group.title}>
          <h3>{group.title}</h3>
          <ul>{group.ids.map(id => {
            const method = methods.methods.find(item => item.id === id)
            return method ? <li key={id}>{method.name}</li> : null
          })}</ul>
        </section>)}
      </div>
      <div className="tool-grid">
        <div><h3 className="small-h">{s.softwareHeading}</h3><p className="tool-line">{site.skills.software.join(", ")}</p></div>
        <div><h3 className="small-h">{s.languagesHeading}</h3><p className="tool-line">{site.skills.languages}</p></div>
        <div><h3 className="small-h">{s.teachingHeading}</h3><p className="tool-line">{site.skills.teaching}</p></div>
      </div>
    </div>
  </section>
}
