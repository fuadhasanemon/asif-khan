import Link from "next/link"
import { Suspense } from "react"
import { connection } from "next/server"
import { isSignedIn } from "@/lib/admin/session"
import { listRequests } from "@/lib/cv-store"
import { decide } from "./actions"
async function Requests() {
  await connection()
  if (!(await isSignedIn())) return <p>Please <Link href="/admin">sign in</Link>.</p>
  const requests = await listRequests()
  return <>
    <h1 className="admin-h1">CV access requests</h1>
    {!requests.length && <p>No requests yet.</p>}
    {requests.map(r => <section className="admin-card" key={r.id}>
      <h2 className="admin-h2">{r.name}</h2>
      <p>{r.affiliation} · {r.email}</p>
      <p>{r.reason}</p>
      <p>{new Date(r.created).toISOString()} · {r.expires < Date.now() ? "expired" : r.status}</p>
      {r.expires >= Date.now() && <form action={decide} className="admin-row">
        <input type="hidden" name="id" value={r.id} />
        <button className="btn btn-line" name="status" value="approved">Approve</button>
        <button className="btn btn-line" name="status" value="denied">Deny</button>
      </form>}
    </section>)}
  </>
}
export default function Page() {
  return <Suspense fallback={<p>Loading…</p>}><Requests /></Suspense>
}
