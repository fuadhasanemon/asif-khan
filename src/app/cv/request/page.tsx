import { CvRequestForm } from "@/components/site/CvRequestForm"
export const metadata = { title: "Request CV access" }
export default function RequestPage() {
  return <article className="wrap cv-page">
    <h1>Request CV download</h1>
    <p>Submit your details for review. After submitting, save your private status link to check for approval.</p>
    <CvRequestForm />
  </article>
}
