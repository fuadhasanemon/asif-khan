# Admin panel

Edit the site's content at **/admin** without touching code: publications,
profile and contact, section order and titles, research lines, experience,
methods, the record numbers, and the CV PDF.

Every save is checked with the same rules the build uses, across all content
files. If something is wrong (a missing field, a duplicate slug, an author
not written as "Surname, I. I."), nothing is saved and the panel lists what to
fix. A save can never break the site.

## Turn it on

Set `ADMIN_PASSWORD` (at least 8 characters). Without it, /admin shows
"The admin panel is off".

## Where saves go

| Where the site runs | What a save does | Setup |
|---|---|---|
| Your computer, `pnpm dev` | Writes `content/*.json` (and `public/files/…` for the CV); the page reloads with the change | `ADMIN_PASSWORD` in `.env.local` |
| Your VPS (production, see DEPLOY.md) | Commits the file to GitHub; the deploy workflow rebuilds on the server and the change is live in a few minutes | Same variables, in `/var/www/asifkhan/shared/.env.production` |
| Vercel (production) | Commits the file to GitHub; Vercel rebuilds and the change is live in about a minute | `ADMIN_PASSWORD`, `GITHUB_TOKEN`, `GITHUB_REPO`, optional `GITHUB_BRANCH` |

### Production setup (once)

On the VPS, follow DEPLOY.md (step 7 creates the environment file). On Vercel:

1. Push this project to a GitHub repository and import it in Vercel.
2. On GitHub, create a **fine-grained personal access token**: only this
   repository, permission **Contents: Read and write**.
3. In Vercel → Project → Settings → Environment Variables, add
   `ADMIN_PASSWORD`, `GITHUB_TOKEN`, `GITHUB_REPO` (`owner/name`) and, if the
   branch is not `main`, `GITHUB_BRANCH`. Redeploy.
4. Open `https://your-domain/admin` and sign in.

## Using it

- **Lists** (publications, roles, paragraphs, authors…): *Add item*,
  *Up* / *Down* to reorder, *Remove* then *Confirm remove*.
- **Empty fields** marked “(empty)” are saved as “none” (for example, an empty
  abstract hides the Abstract section).
- **Publication slug**: *From title* fills it from the title.
- **Status of a paper**: *Publications* → the paper → *Status*. This is the only
  place it is stored; the lists, pages, citations, share images and counts all
  read it from there. *Presentation* is one line for an accepted conference
  talk. Leave *Venue* and *Publisher* empty for manuscripts.
- **Section order**: *Sections and order* → *Home order*; the nav follows it.
- **CV**: on the admin home, upload a PDF (up to 8 MB). The "CV last updated" date on the CV page becomes the day of the upload.
- Leaving a page with unsaved changes asks for confirmation.

- **Talks & Events photos**: see below.

## Talks & Events photos

*Talks & Events photos* on the admin home manages the page /talks-and-events.

- **Who can see it**: *Only me* (the default) or *Everyone*. The switch works
  at once, without a deploy. On *Only me*, or with no photos, the page answers
  "not found", nothing links to it, it is not in the sitemap, and the photo
  files can't be opened either. *Preview* shows you the page meanwhile.
- **How many**: 8 to 12 photos is a good size; the limit is 24. Each photo is
  saved in three sizes and only loads when a visitor scrolls near it.
- **Privacy**: photos are saved as new files without location or camera
  details. The original upload is not kept.
- **Where they are**: `/var/www/asifkhan/shared/gallery` on the server
  (`GALLERY_DIR`, set by deploy.sh). Deploys don't touch it, but it is not in
  GitHub, so keep your own originals.

## AI assistant

*AI assistant* on the admin home manages the assistant at /ask: visitors'
requests, who can see it, its name and greeting, the entries it may read, the
money spent, the launch questions and the saved chats. New requests are counted
on the admin home. See ASK.md.

## Security notes

- Sessions last 8 hours in an httpOnly, SameSite=Strict cookie scoped to
  /admin, signed with `ADMIN_SECRET` (or a key derived from the password).
  Changing the password signs everyone out.
- Every save action re-checks the session on the server.
- /admin is excluded from search engines (robots.txt and `noindex`).
- On the VPS, Nginx limits /admin to about 30 requests a minute per IP address
  (deploy/nginx), which slows password guessing. On Vercel there is no such
  limit. Either way, use a long, unique password.
