#!/bin/bash
# Builds one phone app on GitHub, for example: build-app.sh arm64-v8a appbeam.apk
# Problems are written on the run's page, where nobody has to search the log for them.
set -eo pipefail
code=$1
file=$2
cd "$(dirname "$0")/../android"

# say <error or notice> <title> <text>
say() {
  local text=${3//'%'/%25}
  echo "::$1 title=$2::${text//$'\n'/%0A}"
}

# Writes down the least free memory and disk, in MB, while the build runs. Also logs it every minute.
watch_machine() {
  local memory disk least_memory=999999 least_disk=999999 count=0
  while sleep 5; do
    memory=$(awk '/^(MemAvailable|SwapFree)/ { sum += $2 } END { print int(sum / 1024) }' /proc/meminfo)
    disk=$(df -m . | awk 'END { print $4 }')
    if ((memory < least_memory)); then least_memory=$memory; fi
    if ((disk < least_disk)); then least_disk=$disk; fi
    echo "Least free while building: $least_memory MB memory, $least_disk MB disk" > machine.txt
    count=$((count + 1))
    if ((count % 12 == 0)); then echo "Free now: $memory MB memory, $disk MB disk"; fi
  done
}

# GitHub ends a machine that runs out of memory or disk. This is the last chance to say what happened.
stopped() {
  trap - TERM INT
  kill "$watcher" 2>/dev/null || true
  say error "GitHub stopped the build" "$(cat machine.txt; echo 'Last steps:'; grep '^> Task' build.log | tail -5; echo 'Largest programs (KB):'; ps -eo rss,comm --sort=-rss | head -8)"
  exit 143
}

echo "Nothing measured yet" > machine.txt
watch_machine &
watcher=$!
trap stopped TERM INT
status=0

# In the background, because only then the stop signal is noticed at once.
# The lower priority keeps the machine itself responsive.
# Legacy packaging compresses the native code, which makes the download about a third smaller.
run_gradle() {
  nice -n 10 ./gradlew "$@" --no-daemon "-PreactNativeArchitectures=$code" -Pexpo.useLegacyPackaging=true \
    "-Pkotlin.daemon.jvmargs=-Xmx3g" > >(tee -a build.log) 2>&1 &
  wait "$!" || status=$?
}

# The C++ code first and one library at a time, then the rest. Both at once can need more memory than there is.
: > build.log
run_gradle :app:mergeDebugOptimizedNativeLibs --max-workers=1 "-Dorg.gradle.jvmargs=-Xmx3g -XX:MaxMetaspaceSize=1g"
if ((!status)); then
  run_gradle :app:assembleDebugOptimized --max-workers=2 "-Dorg.gradle.jvmargs=-Xmx4g -XX:MaxMetaspaceSize=1g"
fi
trap - TERM INT
sleep 1 # The last lines may still be on their way to build.log.
kill "$watcher" 2>/dev/null || true

if ((status)); then
  reason=$(sed -n '/What went wrong/,/^\* Try/p' build.log | head -40)
  say error "The build failed" "${reason:-$(tail -20 build.log)}"
  exit 1
fi

cp app/build/outputs/apk/debugOptimized/app-debugOptimized.apk "../$file"
inside=$(unzip -Z1 "../$file" | grep '^lib/' | cut -d/ -f2 | sort -u | xargs)
if [ "$inside" != "$code" ]; then
  say error "Wrong app" "$file should hold only $code but holds: $inside"
  exit 1
fi
say notice "$file" "$(du -m "../$file" | cut -f1) MB. $(cat machine.txt)"
