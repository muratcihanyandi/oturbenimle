#!/usr/bin/env python
"""Run commands or upload+run scripts on the Raspberry Pi over paramiko SSH.

Usage:
    python scripts/pi_ssh.py "<command>" [timeout]
    python scripts/pi_ssh.py --script <local-file> [timeout]
"""
import os
import sys

import paramiko

HOST, PORT, USER = "192.168.2.170", 22, "murat"
KEY = os.path.expanduser("~/.ssh/id_ed25519")


def connect():
    c = paramiko.SSHClient()
    c.set_missing_host_key_policy(paramiko.AutoAddPolicy())
    c.connect(HOST, port=PORT, username=USER, key_filename=KEY,
              timeout=15, banner_timeout=20, auth_timeout=20)
    return c


def main():
    client = connect()
    if sys.argv[1] == "--script":
        local = sys.argv[2]
        timeout = int(sys.argv[3]) if len(sys.argv) > 3 else 180
        remote = "/tmp/" + os.path.basename(local)
        sftp = client.open_sftp()
        sftp.put(local, remote)
        sftp.close()
        cmd = f"bash {remote}"
    else:
        cmd = sys.argv[1]
        timeout = int(sys.argv[2]) if len(sys.argv) > 2 else 120

    stdin, stdout, stderr = client.exec_command(cmd, timeout=timeout, get_pty=False)
    out = stdout.read().decode(errors="replace")
    err = stderr.read().decode(errors="replace")
    rc = stdout.channel.recv_exit_status()
    client.close()
    sys.stdout.write(out)
    if err.strip():
        sys.stdout.write("\n--- stderr ---\n" + err)
    sys.stdout.write(f"\n--- exit code: {rc} ---\n")
    return rc


if __name__ == "__main__":
    sys.exit(main())
