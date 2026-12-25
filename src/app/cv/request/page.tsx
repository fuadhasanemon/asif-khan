import { CvBand } from "@/components/site/CvBand"
import { CvRequestForm } from "@/components/site/CvRequestForm"
export const metadata = { title: "Request CV access" }
export default function RequestPage() {
  return <article>
    <CvBand title="Request CV download" />
    <div className="wrap cv-page">
    <p>Submit your details for review. After submitting, save your private status link to check for approval.</p>
    <CvRequestForm />
    </div>
  </article>
}
