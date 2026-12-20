# Visitor statistics

GoAccess builds a private report from the Nginx logs every night: visitors
per day, pages, referrers, and where visitors come from (country, city/state,
and organization, such as a university network). Bots are included and
listed in their own panel. Location comes from the free DB-IP Lite databases.

## Install (once per server)

```bash
cd /var/www/asifkhan/current   # or any checkout of this repo
sudo bash scripts/setup-analytics.sh
```

## Private /stats page

1. Make a login: `sudo htpasswd -c /etc/nginx/.stats_htpasswd asif`
2. Add this to the HTTPS `server` block of `/etc/nginx/sites-available/asifkhan.net`
   (the copy on the server, which certbot changed), above `location /`:

   ```nginx
   location /stats/ {
       alias /var/www/stats/;
       auth_basic "Private";
       auth_basic_user_file /etc/nginx/.stats_htpasswd;
   }
   ```

3. `sudo nginx -t && sudo systemctl reload nginx`

The report is then at https://asifkhan.net/stats/asifkhan.net/

## Adding a site (RouteGaze, Guerrilla Solution, ...)

1. In the new site's Nginx `server` block, add its own log:
   `access_log /var/log/nginx/<domain>.access.log;`
2. Add the domain as a line in `/etc/goaccess-sites`.
3. Reload Nginx. The nightly job picks the site up; its report appears at
   `/stats/<domain>/`.

To refresh a report now: `sudo /usr/local/bin/build-stats`
