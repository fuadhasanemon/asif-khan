#!/usr/bin/env bash
# Visitor statistics for every site on this VPS (GoAccess + free DB-IP data).
# Shows visitors per day, pages, referrers, and location: country, city/state,
# and organization (for example a university network).
#
# Run once on the server as a sudo user (not from GitHub Actions; the deploy
# user has no passwordless sudo, on purpose):
#   sudo bash scripts/setup-analytics.sh
# Safe to run again, e.g. after adding a site to /etc/goaccess-sites.
# See ANALYTICS.md for the private /stats page and for adding new sites.
set -euo pipefail

# Sites to report on, one per line. Keep existing lines when re-running.
touch /etc/goaccess-sites
grep -qx 'asifkhan.net' /etc/goaccess-sites || echo 'asifkhan.net' >> /etc/goaccess-sites

apt-get update
apt-get install -y goaccess wget apache2-utils
mkdir -p /usr/local/share/geoip /var/www/stats

# Location databases (free DB-IP Lite, updated monthly).
cat > /usr/local/bin/update-geoip <<'EOF'
#!/usr/bin/env bash
set -e
cd /usr/local/share/geoip
M=$(date +%Y-%m)
for db in city asn; do
  wget -q "https://download.db-ip.com/free/dbip-$db-lite-$M.mmdb.gz" -O "$db.mmdb.gz"
  gunzip -f "$db.mmdb.gz"
done
EOF

# One report per site: /var/www/stats/<site>/index.html
# A site uses /var/log/nginx/<site>.access.log if it has one, else the shared log.
cat > /usr/local/bin/build-stats <<'EOF'
#!/usr/bin/env bash
while read -r site; do
  [ -z "$site" ] && continue
  log="/var/log/nginx/$site.access.log"
  [ -f "$log" ] || log="/var/log/nginx/access.log"
  mkdir -p "/var/www/stats/$site"
  zcat -f "$log"* | goaccess - --log-format=COMBINED \
    --geoip-database=/usr/local/share/geoip/city.mmdb \
    --geoip-database=/usr/local/share/geoip/asn.mmdb \
    -o "/var/www/stats/$site/index.html"
done < /etc/goaccess-sites
EOF

chmod +x /usr/local/bin/update-geoip /usr/local/bin/build-stats

# Nightly report at 02:15; fresh location data on the 2nd of each month.
cat > /etc/cron.d/goaccess <<'EOF'
15 2 * * * root /usr/local/bin/build-stats
0 3 2 * * root /usr/local/bin/update-geoip
EOF

# Keep 90 days of Nginx logs instead of 14.
sed -i 's/rotate [0-9]\+/rotate 90/' /etc/logrotate.d/nginx

/usr/local/bin/update-geoip
/usr/local/bin/build-stats
echo "Done. Reports: /var/www/stats/<site>/index.html"
