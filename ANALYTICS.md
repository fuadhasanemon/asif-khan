# Visitor statistics

## The statistics page

Open https://asifkhan.net/stats and sign in with the **admin panel password**
(`ADMIN_PASSWORD`, see ADMIN.md). The page shows unique visitors, where they
are (city, region, country), their network (such as a university), the pages
they opened and the website they came from. It refreshes every 30 seconds.

It is part of the site, so it ships with a normal deploy and needs no Nginx
setting. Counting starts with the deploy that adds it.

**What is stored.** Each view of a public page adds one line to
`/var/www/asifkhan/shared/visits/<day>.jsonl` on the server: time, page, the
website the visitor came from, device type, approximate location, network, and
a visitor code. The code is a keyed hash of the internet address and browser.
The address itself is not stored and no cookie is set. Files are deleted after
400 days. Deploys do not touch them. Keep the file named `key` in that folder:
without it, returning visitors count as new.

**What counts as a unique visitor.** One browser on one internet connection.
A phone that moves from Wi-Fi to mobile data counts twice; two identical
browsers behind one office connection can count once. Known bots and visitors
who block JavaScript are not counted, nor are the dataset explorers under
`/project/`.

**Locations** come from the free DB-IP Lite databases and are looked up on the
server, so no visitor data goes to another company. The app uses
`/usr/local/share/geoip` if the script below installed it; otherwise deploy.sh
downloads a copy into `/var/www/asifkhan/shared/geoip`. The deploy log says
which.

**It relies on** the `X-Real-IP` header that `deploy/nginx/nextjs-proxy.conf`
sets. If every visitor shows as one, or none are counted, check that line in
`/etc/nginx/snippets/nextjs-proxy.conf`.

# Server log report (GoAccess)

A second set of numbers, built from the Nginx logs every night. It covers every
request, bots included, and visits from before the statistics page existed. The
tab *All traffic and bots* at https://asifkhan.net/admin/stats/server shows it
with known bots on their own, and links to the full GoAccess report.

**It covers every website on the server** while they share
`/var/log/nginx/access.log`; that log does not say which site a request was for.
To count asifkhan.net alone from then on, add
`access_log /var/log/nginx/asifkhan.net.access.log;` to its HTTPS `server` block
and reload Nginx. The report then starts again from that day, so keep a copy of
`/var/www/stats/asifkhan.net/index.html` first.

**Public page.** https://asifkhan.net/traffic, *All Traffic and Visitors*, shows
anyone the totals of this report: requests, visitors, known bots, data sent,
requests per day, and well-known crawlers. It leaves out addresses, locations,
networks, requested pages and the names of the other websites. It takes new
figures every seven days, on Fridays, and keeps them in
`/var/www/asifkhan/shared/visits/public-traffic.json`. Delete that file and
restart the site to refresh them at once. The statistics page above stays
behind the sign-in.

## Install (once per server)

```bash
cd /var/www/asifkhan/current   # or any checkout of this repo
sudo bash scripts/setup-analytics.sh
```

## Reading the report

The site reads `/var/www/stats/asifkhan.net/index.html`. The full report is at
https://asifkhan.net/admin/stats/asifkhan.net, behind the same sign-in.

Older setups used a `location /stats/` block in Nginx with its own login. If
that block is still active, Nginx answers `/stats/` before the site does; use
https://asifkhan.net/admin/stats, or remove the block.

## Adding a site (RouteGaze, Guerrilla Solution, ...)

1. In the new site's Nginx `server` block, add its own log:
   `access_log /var/log/nginx/<domain>.access.log;`
2. Add the domain as a line in `/etc/goaccess-sites`.
3. Reload Nginx. The nightly job picks the site up; its report appears at
   `/admin/stats/<domain>`.

To refresh a report now: `sudo /usr/local/bin/build-stats`
