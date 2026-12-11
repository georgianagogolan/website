#!/usr/bin/env python3
"""Compares _site/ with the live server and, with --upload, adds or updates files (standard library only).

Usage:  python3 tools/release.py [--upload]      (run by .github/workflows/release.yml)
Needs FTP_HOST, FTP_USER, FTP_PASSWORD and FTP_DIR (website folder as the FTP account sees it).
Without --upload nothing is changed. Nothing is ever deleted; files that exist only on the server stay.
Login and files are always encrypted (FTPS) and the server certificate is checked.

.htaccess comes from the repository, not from _site/, and gets extra care because a mistake takes the whole site down:
it goes last, is left alone if the server's copy has lines ours lacks, and is put back if the site stops working.
"""
import ftplib
import io
import os
import posixpath
import ssl
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path

SITE = Path(__file__).resolve().parent.parent / "_site"
HTACCESS = SITE.parent / ".htaccess"
LIVE = os.environ.get("LIVE_URL", "https://georgianagogolan.com").rstrip("/")
MUST_EXIST = ("index.html", "css/style.css", "designingladolcevita/index.html")  # proves it is the website folder
TEMP = ".release-upload.tmp"


class FTPS(ftplib.FTP_TLS):
    """FTP_TLS that reuses the TLS session for transfers, which many servers require."""

    def ntransfercmd(self, cmd, rest=None):
        conn, size = ftplib.FTP.ntransfercmd(self, cmd, rest)
        if self._prot_p:
            conn = self.context.wrap_socket(conn, server_hostname=self.host, session=self.sock.session)
        return conn, size


def connect(host, port, user, password):
    """Logs in over an encrypted connection. Retries if the server does not answer, but never a refused login."""
    waits = [int(x) for x in os.environ.get("RETRY_WAITS", "15,30,60").split(",")]
    for attempt, wait in enumerate([*waits, None], 1):
        ftp = FTPS(context=ssl.create_default_context(), timeout=30)
        try:
            ftp.connect(host, port)
            ftp.login(user, password)
            ftp.prot_p()
            return ftp
        except ssl.SSLCertVerificationError as e:
            sys.exit(f"The server's certificate is not valid for this name ({e.verify_message}). Nothing was changed.")
        except ftplib.error_perm as e:
            sys.exit(f"The server refused the login: {e}. Check user and password in the production environment. Nothing was changed.")
        except (OSError, EOFError, ftplib.Error) as e:
            ftp.close()
            print(f"Attempt {attempt}: no connection to the server ({type(e).__name__}).", flush=True)
            if wait is None:
                sys.exit("The server did not answer. Nothing was changed. Try 'Re-run failed jobs' in about 15 minutes; "
                         "if it keeps happening, see docs/romarg-release.md.")
            time.sleep(wait)


def remote_bytes(ftp, path):
    """Content of a remote file, or None if it does not exist."""
    buf = io.BytesIO()
    try:
        ftp.retrbinary(f"RETR {path}", buf.write)
    except ftplib.error_perm as e:
        if str(e).startswith("550"):
            return None
        raise
    return buf.getvalue()


def put(ftp, local, remote):
    with open(SITE / local, "rb") as fh:
        ftp.storbinary(f"STOR {remote}", fh)


def lines(data):
    return [x.strip() for x in data.decode("utf-8", "replace").splitlines() if x.strip()]


def site_status():
    """200 if three live pages all work, otherwise the first other answer (0 = no answer)."""
    for page in ("", "ro/", "designingladolcevita/"):
        req = urllib.request.Request(f"{LIVE}/{page}?check={time.time_ns()}", headers={"User-Agent": "Mozilla/5.0 (release check)"})
        try:
            code = urllib.request.urlopen(req, timeout=30).status
        except urllib.error.HTTPError as e:
            code = e.code
        except OSError:
            code = 0
        if code != 200:
            return code
    return 200


def release_htaccess(ftp, root, old, new):
    """Replaces .htaccess, checks the live site and restores the old file if the site broke."""
    target = posixpath.join(root, ".htaccess")
    before = site_status()
    if before != 200:  # broken, or Cloudflare blocks this check: we could not see whether the new file works
        sys.exit(f"The website files are done, but the site answers this check with {before}. .htaccess was not changed.")
    ftp.storbinary(f"STOR {target}", io.BytesIO(new))
    for wait in (2, 5, 10):  # give the server time to notice the new file
        time.sleep(wait)
        after = site_status()
        if after != 200:
            if old is None:
                ftp.delete(target)  # the file we just added
            else:
                ftp.storbinary(f"STOR {target}", io.BytesIO(old))
            time.sleep(3)
            sys.exit(f"The site answered with {after} after the new .htaccess. The old one is back; the site now answers with {site_status()}.")
    print(f"uploaded .htaccess (site still works)")


def make_dirs(ftp, root, folder, done):
    if folder in ("", ".") or folder in done:
        return
    make_dirs(ftp, root, posixpath.dirname(folder), done)
    try:
        ftp.mkd(posixpath.join(root, folder))
    except ftplib.error_perm:
        ftp.cwd(posixpath.join(root, folder))  # already there; anything else is a real error
        ftp.cwd(root)
    done.add(folder)


def main():
    upload = sys.argv[1:] == ["--upload"]
    if sys.argv[1:] and not upload:
        sys.exit(__doc__)
    env = {k: os.environ.get(k, "").strip() for k in ("FTP_HOST", "FTP_USER", "FTP_PASSWORD", "FTP_DIR")}
    missing = [k for k, v in env.items() if not v]
    if missing:
        sys.exit(f"Not set: {', '.join(missing)}")
    files = sorted(p.relative_to(SITE).as_posix() for p in SITE.rglob("*") if p.is_file())
    if "index.html" not in files:
        sys.exit("No site in _site/. Run: node tools/build.mjs")

    root = env["FTP_DIR"]
    host, _, port = env["FTP_HOST"].partition(":")
    ftp = connect(host, int(port or 21), env["FTP_USER"], env["FTP_PASSWORD"])
    ftp.cwd(root)

    for f in MUST_EXIST:
        if remote_bytes(ftp, posixpath.join(root, f)) is None:
            sys.exit(f"{f} not found in {root}. This does not look like the website folder. Nothing was changed.")

    new, changed = [], []
    for f in files:
        old = remote_bytes(ftp, posixpath.join(root, f))
        if old is None:
            new.append(f)
        elif old != (SITE / f).read_bytes():
            changed.append(f)
    for label, group in (("NEW", new), ("CHANGED", changed)):
        for f in group:
            print(f"{label:8}{f}")

    # .htaccess: never overwrite lines someone (or the hosting panel) added on the server.
    rules = HTACCESS.read_bytes().replace(b"\r\n", b"\n")
    server_rules = remote_bytes(ftp, posixpath.join(root, ".htaccess"))
    unknown = [x for x in lines(server_rules or b"") if x not in lines(rules)]
    rules_differ = lines(server_rules or b"") != lines(rules)
    if unknown:  # content is not printed: the log of a public repository is public
        print(f"SKIPPED .htaccess: the server's file has {len(unknown)} line(s) missing in the repository. Compare them by hand first.")
    elif rules_differ:
        print("CHANGED .htaccess (server rules, uploaded last)")
    else:
        print("SAME    .htaccess")

    print(f"\n{len(new)} new, {len(changed)} changed, {len(files) - len(new) - len(changed)} identical, 0 deleted")

    if not upload:
        print("List only. Nothing was changed on the server.")
    else:
        # Images, styles and scripts first, pages last: visitors never get a page whose files are missing.
        done = set()
        for f in sorted(new + changed, key=lambda f: (f.endswith((".html", ".xml", ".txt")), f)):
            make_dirs(ftp, root, posixpath.dirname(f), done)
            # Upload under a temporary name, then swap, so a lost connection cannot leave half a file online.
            temp = posixpath.join(root, posixpath.dirname(f), TEMP)
            put(ftp, f, temp)
            try:
                ftp.rename(temp, posixpath.join(root, f))
            except ftplib.error_perm:  # server does not replace files by renaming: write the file directly
                put(ftp, f, posixpath.join(root, f))
                ftp.delete(temp)  # our own temporary file, the only thing ever removed
            print(f"uploaded {f}", flush=True)
        if rules_differ and not unknown:
            release_htaccess(ftp, root, server_rules, rules)
        print(f"\nDone: {len(new) + len(changed)} files uploaded.")
    ftp.quit()


if __name__ == "__main__":
    try:
        main()
    except (OSError, EOFError, ftplib.Error) as e:
        sys.exit(f"Stopped by a connection or server error: {type(e).__name__}: {e}\n"
                 "Files listed as uploaded are online, the others are unchanged. It is safe to run this again.")
