# Installing TOWEL PRO at the factory (Windows)

Everything runs on one office PC. Phones reach it over the factory Wi-Fi. No cloud.

**Status:** the database steps were rehearsed on a Linux test machine. The PowerShell scripts, the HTTPS setup, start-on-boot, the firewall rule and the phone certificate have **not** been run on Windows. Do the whole guide on a laptop with one phone before the factory PC.

## What is needed
- A Windows 10/11 PC that stays on, on a UPS, with the administrator password.
- Internet during installation.
- The router login, to reserve a fixed address for the PC.
- A second drive or USB disk for backup copies.
- A password manager belonging to the client.

## Install
1. Install **Node.js 26 LTS** (22 and 24 also work; not 27), **PostgreSQL** (note the `postgres` password you choose) and **Git**.
2. Download the Windows `caddy.exe` from caddyserver.com and put it in `C:\TowelPro\caddy\`.
3. In PowerShell (Run as administrator): `git clone https://github.com/kathirveles199-ux/towelpro C:\TowelPro\app`
   (If the repository is made private, Git will ask for a GitHub sign-in that may read it.)
4. In the router, reserve the PC's current address so it never changes.
5. Run: `powershell -ExecutionPolicy Bypass -File C:\TowelPro\app\install\install.ps1`
   It asks for the PC's address, the `postgres` password, and the admin's ID, name and PIN.
6. Save the two database passwords it prints into the client's password manager.
7. Open `https://<PC address>` on the PC, sign in as admin and print the recovery code (Settings).

## Each phone (once) - not needed when the domain is used
Connect to the factory Wi-Fi, then open `http://<PC address>/towelpro.crt` to download the certificate.
- **Android:** Settings → search "CA certificate" → install the downloaded file. Menu names differ by phone.
- **iPhone:** open the link in Safari, then Settings → Profile Downloaded → Install. After that: Settings → General → About → Certificate Trust Settings → switch it on.

Then open `https://<PC address>` and add it to the home screen. Installing a certificate is a trust decision: tell staff it is only for this factory system.

## Use the domain (so phones need no certificate)
Do this after the install works on the PC's own address. The domain, the GoDaddy account and the Cloudflare account belong to the client.

1. **Cloudflare:** create a free account with the client's email and add `towelpro.co.in` on the Free plan. It shows two nameservers.
2. **GoDaddy:** My Products → the domain → DNS → Nameservers → Change → enter those two. If DNSSEC is on, turn it off first. The change can take from minutes to a day; Cloudflare emails when it is active.
3. **Cloudflare → DNS → Add record:** type **A**, name `app`, address = the PC's Wi-Fi address (for example 192.168.1.10), proxy **off** ("DNS only", grey cloud).
4. **Cloudflare → My Profile → API Tokens → Create Token → "Edit zone DNS"**, for the specific zone `towelpro.co.in` only. Copy it into the client's password manager. Never send it in chat or email.
5. On the PC: `powershell -ExecutionPolicy Bypass -File C:\TowelPro\app\install\domain.ps1`
   It asks for `app.towelpro.co.in` and the token.
6. On a phone on the factory Wi-Fi, open `https://app.towelpro.co.in` and add it to the home screen.

What it means:
- The PC needs internet now and then, to renew the certificate (Caddy does it by itself, weeks before it ends). No factory data is sent.
- The address `app.towelpro.co.in` and the PC's private address are publicly visible in DNS. The app is still reachable only on the factory Wi-Fi.
- Testing on a laptop first: point `app` at the laptop's address, then change the record to the factory PC's address on install day.
- **Phone says the site is not found, on Wi-Fi only:** the router is blocking a public name that points to a private address ("DNS rebind protection"). Allow `towelpro.co.in` in the router, or set its DNS server to 1.1.1.1. Until then use `https://<PC address>` with the certificate above on that phone.
- **If Wi-Fi internet is down**, phones may not be able to look the name up. `https://<PC address>` still works on phones that have the certificate, so install it on at least the supervisor's phone.

## Check before trusting it
- Sign in on a phone as tailor, supervisor and admin.
- Walk to the farthest machine and record an hour.
- Restart the PC, wait two minutes **without signing in to Windows**, and open the app from a phone.
- Run `backup.ps1`, then `restore.ps1` with that file, and confirm it finishes.
- Turn mobile data on and Wi-Fi off: the app must not open.

## Daily backup
Runs at 10:45 pm (or at the next start if the PC was off) into `C:\TowelPro\backups`, kept 30 days.
For a second copy, write the folder on the other drive (for example `E:\TowelProBackups`, which must exist) into `C:\TowelPro\config\backup-copy.txt`.
**On demand:** double-click **TOWEL PRO Backup** on the desktop, answer **Yes** to Windows, plug in the pen drive when asked. It copies every backup to `TowelProBackups` on the drive, checks each copy, then offers to clear backup files older than the newest 7 from the PC. Factory records are never cleared. Keep the drive locked away: it holds names and pay, and is not encrypted. A USB hard disk is not listed as a pen drive; use `backup-copy.txt` for one that stays plugged in.
Check `C:\TowelPro\logs\backup.log` once a week: each day should say OK.
The backup on the same PC does not protect against the PC failing.

## Restore
`powershell -ExecutionPolicy Bypass -File C:\TowelPro\app\install\restore.ps1 -File <backup file>`
It restores into a new database and leaves the present one untouched. To switch, change the database name at the end of `DATABASE_URL` in `C:\TowelPro\config\.env` and restart the PC.

## New version
`powershell -ExecutionPolicy Bypass -File C:\TowelPro\app\install\update.ps1` (asks for the `towelpro_owner` password; takes a backup first).

## Clearing trial data before go-live
Use made-up names and wages during the trial. To start empty:
1. Restart the PC after disabling the tasks "TowelPro Server" and "TowelPro Backup" in Task Scheduler.
2. In pgAdmin, delete the database `towelpro`, then the roles `towelpro_app` and `towelpro_owner`.
3. Delete `C:\TowelPro\config\.env` and the files in `C:\TowelPro\backups` (and the second copy).
4. Run `install.ps1` again. The certificate is kept, so phones need nothing new.

## If something fails
- **App does not open:** look at the end of `C:\TowelPro\logs\server.log` and `caddy.log`.
- **Phone says "not private":** the certificate is not installed or trusted on that phone.
- **Sign-in says not on the factory network:** check `FACTORY_NETWORKS` in the settings file.
- **Installer stopped halfway:** if no `config\.env` was written but the database exists, delete the database and both roles (step 2 above) and run it again.
