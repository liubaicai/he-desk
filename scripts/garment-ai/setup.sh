#!/bin/sh
# Run with sh scripts/garment-ai/setup.sh. No network access during inference.
set -eu
cd "$(dirname "$0")"
export TMPDIR="$PWD/.cache/tmp" UV_CACHE_DIR="$PWD/.cache"
export UV_PYTHON_INSTALL_DIR="$PWD/.python" UV_PYTHON_BIN_DIR="$PWD/.tools/bin"
export UV_SYSTEM_CERTS=true
mkdir -p "$TMPDIR"
if [ ! -x .tools/bin/uv ]; then
  python3 -m pip install --no-cache-dir --target .tools uv==0.13.17
fi
if [ ! -x .venv/bin/python ]; then
  .tools/bin/uv venv --python 3.12 .venv
fi
.tools/bin/uv pip install --python .venv/bin/python numpy==2.2.6 pillow==12.2.0 onnxruntime==1.24.4

verify() {
  echo "$2  $1" | sha256sum -c -
}
seg_hash=309c8469258dda742793dce0ebea8e6dd393174f89934733ecc8b14c76f4ddd8
if [ ! -f u2netp.onnx ] || ! verify u2netp.onnx "$seg_hash"; then
  curl -fsSL --retry 3 --max-time 90 https://github.com/danielgatis/rembg/releases/download/v0.0.0/u2netp.onnx -o u2netp.tmp
  verify u2netp.tmp "$seg_hash"
  mv u2netp.tmp u2netp.onnx
fi

classifier=mobilenetv2-12-int8.onnx
cls_hash=cc028fe6cae7bc11a4ff53cfc9b79c920e8be65ce33a904ec3e2a8f66d77f95f
if [ ! -f "$classifier" ] || ! verify "$classifier" "$cls_hash"; then
  if curl -fsSL --max-time 25 "https://media.githubusercontent.com/media/onnx/models/main/validated/vision/classification/mobilenet/model/$classifier" -o .cache/mobile.tmp && verify .cache/mobile.tmp "$cls_hash"; then
    mv .cache/mobile.tmp "$classifier"
  else
    echo 'MobileNetV2 unavailable, using garment rules only.' >&2
  fi
fi
