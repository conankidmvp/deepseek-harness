#!/bin/bash
# Usage: bash verify.sh [smoke.mjs|smoke-chatgpt.mjs|smoke-picker.mjs]
set -eu
cd "$(dirname "$0")"
umask 077
script=${1:-smoke.mjs}
src=$PWD
mkdir -p ../.tmp-files/alfred-test
cd ../.tmp-files/alfred-test
mkdir -p .state
# Same layout as production: state lives outside the release, so nothing resolves by accident.
# Fixed path on purpose: it is wiped here and must never point at live data.
home=$PWD/home
rm -rf "$home"
mkdir -p "$home/.dsh"
patch=
if [ "$script" != smoke.mjs ];then
 patch=',"patch":"'"$src"'/chatgpt.test.patch.yml"'
 cat > "$home/.dsh/.credentials.yaml" <<YAML
version: 1
records:
  llm-pi-ai/openai-codex:
    kind: grant
    payload:
      type: oauth
      access: fake-access
      refresh: fake-refresh
      expires: 4102444800000
YAML
 if [ "$script" = smoke-chatgpt.mjs ];then
  cat >> "$home/.dsh/.credentials.yaml" <<YAML
  alfred-chatgpt/account-4d658460421bad98:
    kind: grant
    payload:
      type: oauth
      access: fake-second
      refresh: fake-other
      expires: 4102444800000
YAML
 fi
fi
echo '{"origin":"http://127.0.0.1:28833","owner_uid":"fixture","state":"'"$home"'"'"$patch"'}' > .state/test.json
cat > .state/nginx.conf <<CONF
pid $PWD/.state/nginx.pid;
error_log $PWD/.state/error.log;
events {}
http {
 access_log off;
  include "$src/http.inc";
 server {
 listen 127.0.0.1:28833;
 location = /_alfred_session {internal; return 204;}
 include $PWD/.state/dsh.inc;
 }
}
CONF
# The live service owns 28831; tests use 28835.
sed s/28831/28835/ "$src/dsh.inc" > .state/dsh.inc
: > .state/ready
nginx -t -p "$PWD/.state/" -c "$PWD/.state/nginx.conf"
nginx -p "$PWD/.state/" -c "$PWD/.state/nginx.conf" -g 'daemon off;' &
ng=$!
node "$src/bridge.mjs" .state/test.json >.state/ready 2>.state/bridge.log &
pid=$!
trap 'kill -TERM "$pid" "$ng" 2>/dev/null || true; wait' EXIT
for i in {1..60};do grep -q ready .state/ready && break; sleep .5;done
grep -q ready .state/ready
sleep 2
# "ready" only means DSH answered; a plugin that failed to load is reported here.
if grep -q 'did not activate' .state/bridge.log;then cat .state/bridge.log;exit 1;fi
node "$src/$script"
echo "PASS $script"
