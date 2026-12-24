#!/usr/bin/env bash
# Experimental compile only. No model, GPU passthrough, credentials or system install.
set -Eeuo pipefail
umask 077
export LC_ALL=C GIT_TERMINAL_PROMPT=0
unset CUDA_VISIBLE_DEVICES LD_PRELOAD
export CUDA_VISIBLE_DEVICES=''
test "$(uname -m)" = x86_64
. /etc/os-release
test "$ID" = ubuntu && test "$VERSION_ID" = 24.04
: "${RUNNER_TEMP:?}"
mkdir -p "$HOME"
work=$(mktemp -d "$RUNNER_TEMP/dory-build.XXXXXXXX")
out="$RUNNER_TEMP/dory-artifact"
test ! -e "$out"
mkdir -m700 "$out"
src="$work/source"
toolkit="$work/cuda"
build="$work/build"
package="$work/package"
mkdir "$toolkit" "$package"
# Free hosted runner needs bounded headroom; never remove preinstalled tools or caches.
disk_avail() { df -B1 --output=avail "$work" | tail -1 | tr -d ' '; }
ram_avail() { awk '/^MemAvailable:/ {print $2*1024}' /proc/meminfo | awk '{printf "%.0f", $1}'; }
require_headroom() {
  test "$(disk_avail)" -ge "$1" || { echo "Insufficient free scratch bytes"; exit 10; }
  test "$(ram_avail)" -ge "$2" || { echo "Insufficient available memory"; exit 11; }
}
require_headroom 11811160064 8589934592
for tool in git curl sha256sum tar cmake ninja gcc g++ readelf ldd timeout setsid gzip python3; do command -v "$tool" >/dev/null; done
commit=c7a2009584dce855eb7dece379010e89f1ceb521
git init -q "$src"
git -C "$src" remote add origin https://github.com/shan18/llama.cpp.git
git -C "$src" fetch --no-tags --depth 1 origin "$commit"
git -C "$src" checkout --detach FETCH_HEAD
test "$(git -C "$src" rev-parse HEAD)" = "$commit"
test -z "$(git -C "$src" status --porcelain)"
# Pins from NVIDIA's official redistrib_12.8.1.json, linux-x86_64.
# Keep toolkit local to ephemeral runner. CUDA redistributables are NOT published.
while read -r bytes digest path; do
  test -n "$path" || continue
  require_headroom 4294967296 4294967296
  archive="$work/component.tar.xz"
  test ! -e "$archive"
  curl --fail --silent --show-error --retry 2 --connect-timeout 20 --max-time 900 \
    --proto '=https' --proto-redir '=https' --location --max-filesize "$bytes" \
    "https://developer.download.nvidia.com/compute/cuda/redist/$path" -o "$archive"
  test "$(stat -c %s "$archive")" = "$bytes"
  printf '%s  %s\n' "$digest" "$archive" | sha256sum --check --strict
  # Do not unpack cuBLAS static archives (dynamic linkage only).
  if [[ "$path" == libcublas/* ]]; then
    tar -xJf "$archive" --no-same-owner --no-same-permissions --strip-components=1 --exclude='*/lib/*.a' -C "$toolkit"
  else
    tar -xJf "$archive" --no-same-owner --no-same-permissions --strip-components=1 -C "$toolkit"
  fi
  rm -- "$archive" # exact owned transient archive, no broad cleanup
done <<'PINS'
79015464 9961b3484b6b71314063709a4f9529654f96782ad39e72bf1e00f070db8210d3 cuda_nvcc/linux-x86_64/cuda_nvcc-linux-x86_64-12.8.93-archive.tar.xz
1354240 8d566b5fe745c46842dc16945cf36686227536decd2302c372be86da37faca68 cuda_cudart/linux-x86_64/cuda_cudart-linux-x86_64-12.8.90-archive.tar.xz
928524 0740e9e01e4f15e17c5ab8d68bba4f8ec0eb6b84edccba4ac45112d2d2174e4b cuda_cccl/linux-x86_64/cuda_cccl-linux-x86_64-12.8.90-archive.tar.xz
124456 d68109dcbf59691909c05b01213e5c3d19b4b27f7e7c18e42c6adc0a7f4f6f31 cuda_nvml_dev/linux-x86_64/cuda_nvml_dev-linux-x86_64-12.8.90-archive.tar.xz
938651324 21718957c2cf000bacd69d36c95708a2319199e39e056f8b4f0f68e3b9f323bb libcublas/linux-x86_64/libcublas-linux-x86_64-12.8.4.1-archive.tar.xz
PINS
test -x "$toolkit/bin/nvcc"
test -f "$toolkit/include/cuda_runtime.h"
test -f "$toolkit/include/nvml.h"
test -f "$toolkit/include/cublas_v2.h"
test -f "$toolkit/lib/libcublas.so"
test -f "$toolkit/lib/libcublasLt.so"
test -f "$toolkit/lib/stubs/libcuda.so"
test -f "$toolkit/lib/libcudart.so"
if [[ ! -e "$toolkit/lib64" ]]; then ln -s lib "$toolkit/lib64"; fi
# NVIDIA ships a linker stub libcuda.so only; the versioned SONAME is needed
# solely for the no-driver version/help/ldd checks on the hosted runner.
# The link is never copied to the output and no CUDA operation is attempted.
if [[ ! -e "$toolkit/lib/stubs/libcuda.so.1" ]]; then ln -s libcuda.so "$toolkit/lib/stubs/libcuda.so.1"; fi
export PATH="$toolkit/bin:$PATH"
export LD_LIBRARY_PATH="$toolkit/lib:$toolkit/lib/stubs"
"$toolkit/bin/nvcc" --version
require_headroom 5368709120 7516192768
cmake -S "$src" -B "$build" -G Ninja \
  -DCMAKE_BUILD_TYPE=Release -DCMAKE_EXPORT_COMPILE_COMMANDS=ON \
  -DCMAKE_CUDA_COMPILER="$toolkit/bin/nvcc" -DCUDAToolkit_ROOT="$toolkit" \
  -DCMAKE_CUDA_ARCHITECTURES=75-real -DCMAKE_CUDA_RUNTIME_LIBRARY=Shared \
  -DCMAKE_C_FLAGS="-march=ivybridge -mtune=generic -mno-avx2 -mno-fma -mno-bmi2" \
  -DCMAKE_CXX_FLAGS="-march=ivybridge -mtune=generic -mno-avx2 -mno-fma -mno-bmi2" \
  -DCMAKE_CUDA_FLAGS="-Xcompiler=-march=ivybridge,-mtune=generic,-mno-avx2,-mno-fma,-mno-bmi2" \
  -DCMAKE_BUILD_WITH_INSTALL_RPATH=ON '-DCMAKE_INSTALL_RPATH=$ORIGIN' \
  -DBUILD_SHARED_LIBS=ON -DGGML_STATIC=OFF -DGGML_NATIVE=OFF \
  -DGGML_SSE42=ON -DGGML_AVX=ON -DGGML_F16C=ON \
  -DGGML_AVX2=OFF -DGGML_FMA=OFF -DGGML_BMI2=OFF -DGGML_AVX_VNNI=OFF \
  -DGGML_AVX512=OFF -DGGML_AVX512_VBMI=OFF -DGGML_AVX512_VNNI=OFF -DGGML_AVX512_BF16=OFF \
  -DGGML_AMX_TILE=OFF -DGGML_AMX_INT8=OFF -DGGML_AMX_BF16=OFF \
  -DGGML_CPU_ALL_VARIANTS=OFF -DGGML_BACKEND_DL=OFF -DGGML_LTO=OFF -DGGML_CCACHE=OFF \
  -DGGML_CUDA=ON -DGGML_CUDA_NCCL=OFF -DGGML_CUDA_FA_ALL_QUANTS=OFF \
  -DLLAMA_BUILD_TESTS=OFF -DLLAMA_BUILD_EXAMPLES=OFF -DLLAMA_BUILD_TOOLS=ON \
  -DLLAMA_BUILD_SERVER=ON -DLLAMA_BUILD_APP=OFF -DLLAMA_BUILD_UI=OFF \
  -DLLAMA_USE_PREBUILT_UI=OFF -DFETCHCONTENT_FULLY_DISCONNECTED=ON \
  -DLLAMA_OPENSSL=OFF
# Validate actual compiler arguments before compiling; do not trust just CMake flags.
python3 - "$build/compile_commands.json" <<'PY'
import json, shlex, sys
commands = json.load(open(sys.argv[1]))
assert commands, "missing compilation plan"
cuda = 0
for record in commands:
    args = shlex.split(record["command"])
    joined = " ".join(args)
    assert "-march=ivybridge" in joined and "-mno-avx2" in joined and "-mno-fma" in joined and "-mno-bmi2" in joined, "missing explicit CPU ISA contract"
    assert not any(a in {"-mavx2","-mfma","-mbmi2","-march=native","-march=haswell"} or a.startswith(("-mavx512","-mamx","-mavxvnni")) for a in args), "unexpected host ISA"
    if record["file"].endswith(".cu"):
        cuda += 1
        joined = " ".join(args)
        assert "compute_75" in joined and "sm_75" in joined, "missing sm75 compilation"
        import re
        assert set(re.findall(r"(?:compute|sm)_(\d+)", joined)) == {"75"}, "unexpected CUDA architecture"
assert cuda, "no CUDA translation units"
PY
# Only the exact owned process group is killed if hard resource floors breached.
setsid timeout --kill-after=30s 85m cmake --build "$build" --target llama-server llama-cli --parallel 2 &
pid=$!
cleanup() { kill -TERM -- "-$pid" 2>/dev/null || true; }
trap cleanup EXIT INT TERM
while kill -0 "$pid" 2>/dev/null; do
  if (( $(disk_avail) < 2147483648 || $(ram_avail) < 2147483648 )); then
    echo "Build resource floor reached; stopping owned process group only"
    cleanup
    wait "$pid" || true
    exit 12
  fi
  sleep 5
done
wait "$pid"
trap - EXIT INT TERM
require_headroom 2147483648 2147483648
# Package only engine binaries and engine-built shared libs from exact output directory.
test -x "$build/bin/llama-server"
test -x "$build/bin/llama-cli"
cp "$build/bin/llama-server" "$build/bin/llama-cli" "$package/"
for f in "$build"/bin/lib*.so*; do
  [[ -e "$f" ]] || continue
  name=${f##*/}
  case "$name" in libggml*.so*|libllama*.so*|libmtmd*.so*|libserver*.so*|libcommon*.so*|libcpp-httplib*.so*) cp -P "$f" "$package/" ;; *) echo "Unexpected built library $name"; exit 13;; esac
done
test -e "$package/libggml-cuda.so"
cp "$src/LICENSE" "$package/SOURCE-LICENSE"
cp -a "$src/licenses" "$package/licenses"
# Third-party source notices, when present. Do not copy any vendor binaries.
mkdir "$package/vendor-notices"
while IFS= read -r -d '' notice; do
  rel=${notice#"$src/"}
  dest="$package/vendor-notices/$rel"
  mkdir -p "$(dirname "$dest")"
  cp "$notice" "$dest"
done < <(find "$src/vendor" -type f \( -iname LICENSE -o -iname 'LICENSE.*' -o -iname COPYING -o -iname 'NOTICE*' \) -print0)
# All links must resolve to a regular file contained in this package.
while IFS= read -r -d '' link; do
  resolved=$(realpath "$link")
  [[ "$resolved" == "$package/"* && -f "$resolved" ]]
done < <(find "$package" -type l -print0)
# No GPU runtime test is possible on this runner: record only binary/ABI evidence.
export LD_LIBRARY_PATH="$package:$toolkit/lib:$toolkit/lib/stubs"
for f in "$package"/llama-server "$package"/llama-cli "$package"/lib*.so*; do
  [[ -L "$f" ]] && continue
  readelf -h "$f" | grep -q 'Advanced Micro Devices X86-64'
  dynamic=$(readelf -d "$f")
  if grep -E 'RPATH|RUNPATH' <<< "$dynamic" | grep -vqF '[$ORIGIN]'; then
    echo "Unexpected runtime search path"; exit 13
  fi
  printf '%s\n' "$dynamic" >> "$package/ELF-dependencies.txt"
  readelf --version-info "$f" >> "$work/versions.txt"
  ldd "$f" >> "$package/ldd-build-only.txt"
done
! grep -q 'not found' "$package/ldd-build-only.txt"
# Remove build-local absolute strings from report, not from ELF files.
sed -i "s|$work|<build>|g" "$package/ldd-build-only.txt" "$package/ELF-dependencies.txt"
grep -oE 'GLIBC_[0-9.]+|GLIBCXX_[0-9.]+' "$work/versions.txt" | sort -Vu > "$package/ABI-versions.txt"
python3 - "$package/ABI-versions.txt" <<'PYGLIBC'
import sys
versions=[tuple(map(int,x.strip().removeprefix("GLIBC_").split("."))) for x in open(sys.argv[1]) if x.startswith("GLIBC_")]
assert versions and max(versions) <= (2, 39), "engine requires a newer GLIBC than Ubuntu 24.04"
PYGLIBC
timeout 20s "$package/llama-server" --version > "$package/server-version.txt" 2>&1
grep -q "${commit:0:7}" "$package/server-version.txt"
timeout 30s "$package/llama-server" --help > "$package/server-help.txt" 2>&1
printf 'source=https://github.com/shan18/llama.cpp\ncommit=%s\nCUDA=12.8.1\nCUDA_ARCH=75-real\nCPU=ivybridge AVX/F16C no AVX2/FMA\nOS=ubuntu-24.04\nGPU_test=not-run\n' "$commit" > "$package/build-identity.txt"
gcc --version | head -1 >> "$package/build-identity.txt"
cmake --version | head -1 >> "$package/build-identity.txt"
(cd "$package"; find . -type f ! -name SHA256SUMS -print0 | sort -z | xargs -0 sha256sum > SHA256SUMS; sha256sum -c SHA256SUMS >/dev/null)
tar --sort=name --owner=0 --group=0 --numeric-owner -C "$package" -czf "$out/dory-engine.tar.gz" .
test "$(stat -c %s "$out/dory-engine.tar.gz")" -le 1610612736
(cd "$out"; sha256sum dory-engine.tar.gz > dory-engine.tar.gz.sha256)
cat "$out/dory-engine.tar.gz.sha256"
