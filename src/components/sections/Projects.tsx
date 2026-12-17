import projects from "../../../content/projects.json"
import { SectionHead } from "./SectionHead"

export function Projects() {
  return (
    <section id="projects" className="section" aria-labelledby="projects-h">
      <div className="wrap">
        <SectionHead id="projects" title="Datasets" intro="Research datasets and interactive resources, with links to their published records." />
        <div className="project-grid">
          {projects.map((project) => (
            <article className="project-card" key={project.id}>
              <div className="project-main">
                <p className="project-meta">{project.type} · {project.version}</p>
                <h3>{project.title}</h3>
                <p>{project.description}</p>
              </div>
              <div className="project-side">
                <div className="project-links">
                  {project.explorer && <a href={project.explorer}>Explore dataset ↗</a>}
                  <a href={`https://doi.org/${project.doi}`}>DOI: {project.doi} ↗</a>
                </div>
                <p className="project-meta">{project.license}</p>
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  )
}
