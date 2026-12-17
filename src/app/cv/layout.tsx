import { SiteHeader } from "@/components/site/SiteHeader"
export default function Layout({ children }: { children: React.ReactNode }) {
  return <><SiteHeader /><main id="main">{children}</main></>
}
