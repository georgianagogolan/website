# Cloudflare settings

Cloudflare sits between visitors and Romarg: DNS, HTTPS, caching, protection and visitor statistics.
It is configured by hand in the Cloudflare dashboard. Nothing in this repository changes it.

**Status 11 December 2026:** steps 1 to 5 are done and checked. Step 6 (HSTS) is open.

Change one thing at a time, in this order, and check the website after each step.

| # | Where | Setting | Why |
|---|---|---|---|
| 1 | SSL/TLS > Overview | **Full (strict)** | Encrypts and verifies the route to Romarg. Needs a valid certificate at Romarg; if the site shows an error, switch back and ask Romarg to renew it |
| 2 | SSL/TLS > Edge Certificates | **Always Use HTTPS**: on | Nobody lands on an unencrypted page |
| 3 | SSL/TLS > Edge Certificates | **Minimum TLS Version**: 1.2 | Switches off outdated encryption |
| 4 | Rules > Redirect Rules | Template **Redirect from WWW to root**, status 301 | One address for visitors and Google |
| 5 | Caching > Configuration | **Browser Cache TTL**: Respect Existing Headers | Uses the caching rules in the server's `.htaccess` |
| 6 | SSL/TLS > Edge Certificates | **HSTS**: 6 months, without subdomains, without preload | Browsers always use HTTPS. Only after steps 1 to 4 have worked for two weeks, because it is slow to undo |

Set 1 before 2: with the mode "Flexible", some setups end in a redirect loop.

## Leave as it is

- **Mail records (MX, SPF, DMARC).** Changing them can stop email.
- **Web Analytics.** Works without cookies and is described in the privacy policy, section 3. If it is switched off or another statistics tool is added, update the policy in both languages.
- **Rocket Loader**: keep off. It changes how the scripts load and can break the site.

## If visitors still see an old file

Cloudflare keeps copies of some files. After a release, Caching > Configuration > **Purge Everything** clears them. It is safe, the copies rebuild themselves.

## FTP

`ftp.georgianagogolan.com` goes through Cloudflare, which does not pass FTP on.
Use the server name from the Romarg account for uploads. The encryption certificate also belongs to that name.
