# CV access setup

The public CV page renders images. The original PDF is served only after an
admin approves a request. Readers save their private status link and revisit
it within seven days. The link grants access to the approved PDF, so readers
should keep it private. The site does not send email notifications.

## Before deploying

This implementation requires a single persistent VPS instance and Poppler's
`pdftoppm` command. Set `CV_DATA_DIR` in the shared production environment
to an absolute directory outside the repository and web root, writable only
by the account running the app. For example, use
`/var/www/asifkhan/shared/cv-private`. Back up that directory securely.

Install Poppler on the VPS (Ubuntu package `poppler-utils`). Before deploying
the change, seed the private directory with the current CV as the app user.

```sh
CV_DATA_DIR=/var/www/asifkhan/shared/cv-private node scripts/seed-cv.mjs /path/to/current-cv.pdf
```

Run this from a checkout containing the new script. The script renders the
pages and writes the private PDF. The admin upload form can replace it later.
Ensure the app user can read and write the directory. Never commit the private
directory or put it under `public/`. This filesystem implementation is not
suitable for ephemeral serverless storage or multiple app instances.

## Operations

Open Admin → CV access requests to review name, affiliation, email and reason.
Approve or deny each request there. Requests expire after seven days. Denying
an approved request revokes access. The requester checks their saved status
link to download. The server stores a hash of the link token, so the admin
cannot recover a lost link. Ask the requester to submit again if needed.

Use a reverse proxy rate limit on POST requests to /cv/request and on the
admin login. Configure access logging to omit query strings for /cv/status
and /cv/file because those URLs contain bearer tokens. Do not send these URLs
to analytics. Remove expired request records and old CV versions according
to your retention needs. The app does not automatically purge them.

The previous PDF was already public in this repository and may remain in
Git history, caches, or copies. Removing the current file does not revoke
those copies. Consider a new CV if historical access matters. Anyone who can
read the public pages can save images or reproduce their contents.

## Capture deterrents

The reading view includes an attribution watermark, disables context menus
and dragging on the viewer, and suppresses printing and common save shortcuts
where the browser permits. A detected PrintScreen key briefly covers the
viewer. Browsers cannot reliably detect or prevent OS screenshots, screen
recording, developer tools, or photographing the screen. Public images can
be retrieved and approved PDFs can be copied. These controls deter casual
reuse only.
