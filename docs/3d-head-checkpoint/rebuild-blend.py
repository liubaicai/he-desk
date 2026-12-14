"""Reassemble the archived 92B Blender file, without replacing an existing file."""
from hashlib import sha256
from pathlib import Path
import sys

HERE = Path(__file__).resolve().parent
EXPECTED = "e119d658d31c8e3edec1e11769956aafd80b2722d5bf1aed40874aeac6386b95"
output = Path(sys.argv[1]) if len(sys.argv) > 1 else HERE / "head-92b.blend"
parts = [HERE / f"head-92b.blend.part-{i:02}" for i in range(5)]
data = b"".join(p.read_bytes() for p in parts)
if sha256(data).hexdigest() != EXPECTED:
    sys.exit("Blender archive checksum mismatch; no output written.")
with output.open("xb") as sink:
    sink.write(data)
print(f"Reassembled {len(data):,} bytes.")
