"""Rebuild the reviewer download. Standard Python 3.10+ and Node.js 20+."""
from pathlib import Path
import hashlib
import subprocess
import sys
import zipfile

root = Path(__file__).resolve().parents[1]
proof = root / "docs" / "box"
dest = Path(sys.argv[1]).resolve() if len(sys.argv) > 1 else root / "dist" / "DarnTape-Box.zip"
dest.parent.mkdir(parents=True, exist_ok=True)
player = root / "dist" / "DarnTape-Box.html"
subprocess.run(["node", "tools/box-player.mjs", str(player)], cwd=root, check=True)
entries = {
    "DarnTape-Box.html": player.read_bytes(),
    "DarnTape-Box.mp4": (proof / "DarnTape-Box.mp4").read_bytes(),
    "Before-and-after.wav": (proof / "before-after.wav").read_bytes(),
    "Box-run.json": (proof / "snapshot.json").read_bytes().replace(b"\r\n", b"\n"),
    "Read-me.txt": (root / "box" / "read-me.txt").read_bytes().replace(b"\r\n", b"\n")
}
with zipfile.ZipFile(dest, "w") as out:
    for name, data in entries.items():
        info = zipfile.ZipInfo(name, date_time=(2026, 12, 26, 19, 37, 48))
        info.create_system = 3
        info.external_attr = 0o100644 << 16
        out.writestr(info, data, compress_type=zipfile.ZIP_DEFLATED, compresslevel=9)
with zipfile.ZipFile(dest) as check:
    if check.testzip() is not None or check.namelist() != list(entries):
        raise ValueError("Incomplete reviewer kit.")
    for name, data in entries.items():
        if check.read(name) != data:
            raise ValueError("Reviewer file differs from source.")
print(dest.name, dest.stat().st_size, hashlib.sha256(dest.read_bytes()).hexdigest())
