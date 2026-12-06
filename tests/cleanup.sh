#!/usr/bin/env bash
# Clean-up test against the local dev server (local store in .data/). Run from the project folder.
set -euo pipefail
B=${BASE:-http://localhost:3100}
U=tests/uploads
j() { python3 -c "import json,sys;print(json.load(sys.stdin)$1)"; }
pass=0; fail=0
check() { if [ "$1" = "$2" ]; then echo "ok   $3"; pass=$((pass+1)); else echo "FAIL $3 (got $1, want $2)"; fail=$((fail+1)); fi; }

R=$(curl -s -X POST -H "x-forwarded-for: 192.0.2.$((RANDOM%250))" -H 'content-type: application/json' -d '{"answers":{"recipientRole":"A friend","recipientName":"Clean","relationship":"","occasion":"Birthday","occasionDate":"","describe":"","memories":["x"],"jokes":"","feeling":"","message":"","tones":[],"fromName":""}}' $B/api/gifts)
ID=$(echo "$R" | j "['id']"); TK=$(echo "$R" | j "['editToken']")
H="x-edit-token: $TK"
curl -s -H "$H" -F "photos=@$U/beach.jpg;type=image/jpeg" $B/api/gifts/$ID/photos >/dev/null
curl -s -H "$H" -X POST -H 'content-type: application/json' -d '{}' $B/api/gifts/$ID/generate >/dev/null
# music: sign, upload, complete
S=$(curl -s -H "$H" -X POST -H 'content-type: application/json' -d '{"type":"audio/mpeg","size":72768}' $B/api/gifts/$ID/music)
MP=$(echo "$S" | j "['photoId']"); MS=$(echo "$S" | j "['storagePath']"); MU=$(echo "$S" | j "['url']")
curl -s -H "$H" -X PUT --data-binary @$U/song.mp3 "$B$MU" >/dev/null
curl -s -H "$H" -X POST -H 'content-type: application/json' -d "{\"storagePath\":\"$MS\",\"title\":\"song\"}" $B/api/gifts/$ID/music/$MP >/dev/null
# a video upload abandoned halfway: signed and sent, never completed
V=$(curl -s -H "$H" -X POST -H 'content-type: application/json' -d '{"type":"video/mp4","size":1419106}' $B/api/gifts/$ID/videos)
VP=$(echo "$V" | j "['photoId']"); VU=$(echo "$V" | j "['url']")
curl -s -H "$H" -X PUT --data-binary @$U/clip.mp4 "$B$VU" >/dev/null

check "$(ls .data/files | grep -c "$VP")" 1 "stray upload is on disk"
touch -t 202601010000 ".data/files/$VP"          # make it look a day old
check "$(curl -s $B/api/cron/cleanup | j "['strayFiles']")" 1 "sweep removes exactly the stray upload"
check "$(ls .data/files | grep -c "$VP")" 0 "stray upload gone"
check "$(ls .data/files | grep -c "$MP")" 1 "music still there (it's in use)"

curl -s -H "$H" -X DELETE $B/api/gifts/$ID >/dev/null
check "$(ls .data/files | grep -c "$MP")" 0 "deleting the gift removes its music"
left=$(python3 -c "
import json,glob
print(sum(1 for p in glob.glob('.data/photos/*.json') if json.load(open(p)).get('giftId')=='$ID'))")
check "$left" 0 "no records left for the deleted gift"
echo "pass $pass, fail $fail"
