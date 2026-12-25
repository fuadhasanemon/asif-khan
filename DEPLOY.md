# Hosting on a VPS (Ubuntu)

How asifkhan.net runs on a RackNerd VPS, and how to add more Next.js projects
to the same server later.

```
visitor ─► Nginx :443 (HTTPS, certbot) ─► Next.js on 127.0.0.1:3001 (PM2)
                                          Next.js on 127.0.0.1:3002 (next project)…

git push / admin save ─► GitHub ─► Actions ─ssh─► deploy/deploy.sh on the VPS
```

- **Nginx** receives all traffic, handles HTTPS, and passes each domain to its app.
- **PM2** keeps each app running and restarts it after a crash or a reboot.
- **deploy/deploy.sh** builds each new version in its own folder while the old
  one keeps serving, then switches over. A failed build never takes the site down.
- **GitHub Actions** runs the deploy on every push to `main`, including saves
  from the admin panel.

Each app gets its own port. Keep a list:

| App | Domain | Port |
|---|---|---|
| asifkhan | asifkhan.net | 3001 |

In the commands below, replace `YOUR_VPS_IP` with the server's IP address
(from RackNerd's welcome email). Commands marked **(your PC)** run in
PowerShell on Windows; the rest run on the server.

---

## 1. Point the domain at the VPS (do this first: DNS takes time)

In Spaceship → Domain Manager → asifkhan.net → Nameservers & DNS:

1. Delete the old Vercel records for `@` and `www`.
2. Add **A** · host `@` · value `YOUR_VPS_IP`.
3. Add **A** · host `www` · value `YOUR_VPS_IP`.

Leave any email (MX/TXT) records alone.

## 2. First login and a deploy user

**(your PC)** Make an SSH key if you don't have one (press Enter at each prompt):

```powershell
ssh-keygen -t ed25519
```

Log in as root with the password from RackNerd:

```powershell
ssh root@YOUR_VPS_IP
```

On the server, update it and create a user named `deploy` that runs the sites:

```bash
apt update && apt upgrade -y
adduser deploy            # choose a password
usermod -aG sudo deploy
```

**(your PC)** Copy your key to the new user, so you can log in without a password:

```powershell
type $env:USERPROFILE\.ssh\id_ed25519.pub | ssh root@YOUR_VPS_IP "mkdir -p /home/deploy/.ssh && cat >> /home/deploy/.ssh/authorized_keys && chown -R deploy:deploy /home/deploy/.ssh && chmod 700 /home/deploy/.ssh && chmod 600 /home/deploy/.ssh/authorized_keys"
```

Check that it works: `ssh deploy@YOUR_VPS_IP`. It should log you in without
asking for the deploy password. **From now on, log in as `deploy`.**

Optional but recommended once the key works: turn off password logins.

```bash
sudo sed -i 's/^#\?PasswordAuthentication.*/PasswordAuthentication no/; s/^#\?PermitRootLogin.*/PermitRootLogin prohibit-password/' /etc/ssh/sshd_config
sudo systemctl restart ssh
```

On Ubuntu 24.04, also check `/etc/ssh/sshd_config.d/` for a file that sets
`PasswordAuthentication yes` (often `50-cloud-init.conf`) and change it to `no`.
Keep your current session open and test a new login before closing it.

## 3. Firewall and swap

```bash
# Ports 80/443 are opened in step 4, once Nginx is installed.
sudo ufw allow OpenSSH
sudo ufw --force enable

# Swap: lets a small VPS (1–2 GB RAM) finish Next.js builds.
sudo fallocate -l 2G /swapfile
sudo chmod 600 /swapfile
sudo mkswap /swapfile
sudo swapon /swapfile
echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab
```

## 4. Install Node.js, pnpm, PM2, Nginx and Certbot (once per server)

```bash
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt install -y nodejs git nginx certbot python3-certbot-nginx
sudo corepack enable          # provides pnpm, at the version each project's package.json asks for
sudo npm install -g pm2
sudo ufw allow 'Nginx Full'   # open ports 80 and 443

# Start PM2 apps automatically after a reboot.
sudo env PATH=$PATH:/usr/bin pm2 startup systemd -u deploy --hp /home/deploy

sudo mkdir -p /var/www && sudo chown deploy:deploy /var/www
```

Check: `node -v` shows v22, `pnpm -v` prints a version, `pm2 -v` prints a version.

## 5. Let the server read the GitHub repository (once per project)

GitHub allows a "deploy key" on one repository only, so each project gets
its own key and a short name for it (`github-asifkhan`).

```bash
ssh-keygen -t ed25519 -f ~/.ssh/asifkhan_repo -N "" -C "vps asifkhan"
cat >> ~/.ssh/config <<'EOF'
Host github-asifkhan
  HostName github.com
  User git
  IdentityFile ~/.ssh/asifkhan_repo
  IdentitiesOnly yes
EOF
chmod 600 ~/.ssh/config
ssh-keyscan github.com >> ~/.ssh/known_hosts
cat ~/.ssh/asifkhan_repo.pub
```

On GitHub → **fuadhasanemon/asif-khan → Settings → Deploy keys → Add deploy
key**: paste that line, title "VPS", leave *Allow write access* **off**.

Check: `ssh -T github-asifkhan` should say "successfully authenticated".

## 6. Nginx site (once per project)

The shared proxy settings are installed once per server; the site file is per project.
Copy both files from this repository's `deploy/nginx/` folder onto the server.

**(your PC)**, from the project folder:

```powershell
scp deploy/nginx/nextjs-proxy.conf deploy/nginx/asifkhan.net.conf deploy@YOUR_VPS_IP:/tmp/
```

On the server:

```bash
sudo mv /tmp/nextjs-proxy.conf /etc/nginx/snippets/nextjs-proxy.conf
sudo mv /tmp/asifkhan.net.conf /etc/nginx/sites-available/asifkhan.net
sudo ln -s /etc/nginx/sites-available/asifkhan.net /etc/nginx/sites-enabled/
sudo rm -f /etc/nginx/sites-enabled/default
sudo nginx -t && sudo systemctl reload nginx
```

## 7. Environment variables (admin panel)

```bash
mkdir -p /var/www/asifkhan/shared
nano /var/www/asifkhan/shared/.env.production
```

Put in (use your own values; see ADMIN.md for the GitHub token):

```
ADMIN_PASSWORD=a-long-unique-password
ADMIN_SECRET=paste-a-long-random-string
GITHUB_TOKEN=github_pat_...
GITHUB_REPO=fuadhasanemon/asif-khan
GITHUB_BRANCH=main
```

`openssl rand -hex 32` prints a good `ADMIN_SECRET`. Save with Ctrl+O, Enter,
Ctrl+X, then lock the file: `chmod 600 /var/www/asifkhan/shared/.env.production`.

## 8. First deploy (by hand)

```bash
cd ~ && git clone github-asifkhan:fuadhasanemon/asif-khan.git asifkhan-src
APP=asifkhan PORT=3001 REPO=github-asifkhan:fuadhasanemon/asif-khan.git bash asifkhan-src/deploy/deploy.sh
rm -rf asifkhan-src
```

It ends with "Deployed asifkhan". Then `pm2 status` shows `asifkhan` online,
and `http://asifkhan.net` opens the site (no HTTPS yet).

## 9. HTTPS

Once `asifkhan.net` opens the site from the VPS (DNS from step 1 has updated):

```bash
sudo certbot --nginx -d asifkhan.net -d www.asifkhan.net --redirect -m you@example.com --agree-tos -n
```

Use your own email for expiry notices. Certificates renew automatically
(`sudo certbot renew --dry-run` tests it).

## 10. Automatic deploys from GitHub

Make a key that GitHub Actions uses to log in as `deploy`:

```bash
ssh-keygen -t ed25519 -f ~/gha_key -N "" -C "github-actions"
cat ~/gha_key.pub >> ~/.ssh/authorized_keys
cat ~/gha_key        # copy everything, including the BEGIN/END lines
```

**(your PC)** Get the server's fingerprint line:

```powershell
ssh-keyscan -t ed25519 YOUR_VPS_IP
```

On GitHub → **asif-khan → Settings → Secrets and variables → Actions → New
repository secret**, add:

| Name | Value |
|---|---|
| `VPS_HOST` | `YOUR_VPS_IP` |
| `VPS_USER` | `deploy` |
| `VPS_SSH_KEY` | the private key you copied |
| `VPS_KNOWN_HOSTS` | the line from `ssh-keyscan` |
| `ANTHROPIC_API_KEY` | optional: turns on the research assistant (see ASK.md) |

Then delete the private key from the server: `rm ~/gha_key ~/gha_key.pub`.

Test: GitHub → **Actions → Deploy → Run workflow**. From now on every push to
`main` (and every admin save) deploys automatically in a few minutes.

## 11. Turn off Vercel

In Vercel, remove the domain from the project (Settings → Domains) and either
delete the project or disconnect its Git repository, so it stops trying to build.

---

## Everyday commands

```bash
pm2 status                 # what is running
pm2 logs asifkhan          # live logs (Ctrl+C to leave)
pm2 restart asifkhan       # restart
ls /var/www/asifkhan/releases   # the last 3 deployed versions
```

**Roll back** to the previous version:

```bash
cd /var/www/asifkhan
ln -sfn "$(ls -1dt releases/*/ | sed -n 2p)" current
pm2 delete asifkhan && pm2 start /var/www/asifkhan/current/node_modules/next/dist/bin/next --name asifkhan --cwd /var/www/asifkhan/current -- start -p 3001 -H 127.0.0.1 && pm2 save
```

## Adding another Next.js project

1. Pick the next free port (3002, 3003, …) and add it to the table at the top.
2. DNS: A records for the new domain → `YOUR_VPS_IP` (step 1).
3. Deploy key for that repository with its own short name, e.g. `github-myapp` (step 5).
4. Copy `deploy/` and `.github/workflows/deploy.yml` into that project. In
   the workflow, change `APP`, `PORT` and `REPO`. In the Nginx file, change the
   domain names, the port, and the `limit_req_zone` name (or drop the /admin
   block if that site has no admin).
5. Install the Nginx file (step 6, without the snippet), create
   `/var/www/<app>/shared/.env.production` if the app needs one (step 7),
   do the first deploy (step 8), then certbot for the new domain (step 9).
6. Add the four GitHub secrets to that repository (step 10). The same
   `gha_key` can be reused if you keep a copy somewhere safe, or make a new one.

Each running Next.js app uses roughly 100–250 MB of RAM. Watch `free -h` and
`pm2 status` as you add projects; builds need the most memory, and only one
runs at a time per repository.
