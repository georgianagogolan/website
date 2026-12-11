#!/usr/bin/env python3
"""Compares _site/ with the live server and, with --upload, adds or updates files (standard library only).

Usage:  python3 tools/release.py [--upload]      (run by .github/workflows/release.yml)
Needs FTP_HOST, FTP_USER, FTP_PASSWORD and FTP_DIR (website folder as the FTP account sees it).
Without --upload nothing is changed. Nothing is ever deleted; files that exist only on the server stay.
Login and files are always encrypted (FTPS) and the server certificate is checked.
"""
import ftplib
import io
import os
import posixpath
import ssl
import sys
from pathlib import Path

SITE = Path(__file__).resolve().parent.parent / "_site"
MUST_EXIST = ("index.html", "css/style.css", "designingladolcevita/index.html")  # proves it is the website folder
TEMP = ".release-upload.tmp"


class FTPS(ftplib.FTP_TLS):
    """FTP_TLS that reuses the TLS session for transfers, which many servers require."""

    def ntransfercmd(self, cmd, rest=None):
        conn, size = ftplib.FTP.ntransfercmd(self, cmd, rest)
        if self._prot_p:
            conn = self.context.wrap_socket(conn, server_hostname=self.host, session=self.sock.session)
        return conn, size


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
    ftp = FTPS(context=ssl.create_default_context(), timeout=60)
    ftp.connect(host, int(port or 21))
    ftp.login(env["FTP_USER"], env["FTP_PASSWORD"])
    ftp.prot_p()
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
        print(f"\nDone: {len(new) + len(changed)} files uploaded.")
    ftp.quit()


if __name__ == "__main__":
    main()
