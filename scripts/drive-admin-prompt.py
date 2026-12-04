"""Drive the generated admin:create command in a disposable fixture via a PTY."""
import errno
import os
import pty
import select
import subprocess
import sys
import time

answers = sys.stdin.buffer.read().splitlines()
if len(answers) != 3:
    raise ValueError("Expected name, email, and password on three fixture lines")

master, tty = pty.openpty()
process = subprocess.Popen(["pnpm", "run", "admin:create"], stdin=tty, stdout=tty, stderr=tty)
os.close(tty)
transcript = b""
deadline = time.monotonic() + 45
try:
    for prompt, answer in zip(
        (b"Administrator name: ", b"Administrator email: ", b"Administrator password (hidden): "),
        answers,
    ):
        while prompt not in transcript:
            if process.poll() is not None or time.monotonic() > deadline:
                raise RuntimeError("Administrator prompt unavailable: " + prompt.decode())
            if select.select([master], [], [], 0.2)[0]:
                transcript += os.read(master, 4096)
        os.write(master, answer + b"\n")
    while time.monotonic() < deadline:
        if select.select([master], [], [], 0.2)[0]:
            try:
                output = os.read(master, 4096)
                if not output:
                    break
                transcript += output
            except OSError as error:
                if error.errno != errno.EIO:
                    raise
                break
    if answers[2] in transcript:
        raise RuntimeError("Administrator password was echoed")
    sys.stdout.buffer.write(transcript)
    sys.exit(process.wait(timeout=3))
finally:
    os.close(master)
    if process.poll() is None:
        process.terminate()
        process.wait(timeout=3)
