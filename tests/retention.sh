#!/usr/bin/env bash
# Retention rules, against the local dev server (.data/). Run from the project folder.
# Makes gifts in each state, ages them by editing their stored dates, runs the clean-up, checks the result.
set -euo pipefail
B=${BASE:-http://localhost:3100}
U=tests/uploads
pass=0; fail=0
check() { if [ "$1" = "$2" ]; then echo "ok   $3"; pass=$((pass+1)); else echo "FAIL $3 (got $1, want $2)"; fail=$((fail+1)); fi; }
j() { python3 -c "import json,sys;print(json.load(sys.stdin)$1)"; }
new() { curl -s -X POST -H "x-forwarded-for: 198.18.$((RANDOM%250)).$((RANDOM%250))" -H 'content-type: application/json' -d '{"answers":{"recipientRole":"A friend","recipientName":"Keep","relationship":"","occasion":"Birthday","occasionDate":"","describe":"","memories":["x"],"jokes":"","feeling":"","message":"","tones":[],"fromName":""}}' $B/api/gifts; }
write() { curl -s -H "x-edit-token: $2" -X POST -H 'content-type: application/json' -d '{}' $B/api/gifts/$1/generate >/dev/null; }
publish() { curl -s -H "x-edit-token: $2" -X POST -H 'content-type: application/json' -d '{"publish":true}' $B/api/gifts/$1/publish >/dev/null; }
age() { python3 - "$1" "$2" "$3" <<'PY'
import json,sys,datetime
gid,field,days=sys.argv[1],sys.argv[2],float(sys.argv[3])
p=f'.data/gifts/{gid}.json'; g=json.load(open(p))
g[field]=(datetime.datetime.now(datetime.timezone.utc)-datetime.timedelta(days=days)).isoformat().replace('+00:00','Z')
json.dump(g,open(p,'w'))
PY
}
exists() { [ -f ".data/gifts/$1.json" ] && echo yes || echo no; }

# never written: 15 days (go) and 10 days (stay)
A=$(new | j "['id']"); age $A createdAt 15
A2=$(new | j "['id']"); age $A2 createdAt 10
# written, unpublished: 91 days since last change (go) and 80 (stay)
R=$(new); C=$(echo "$R" | j "['id']"); CT=$(echo "$R" | j "['editToken']"); write $C $CT; age $C updatedAt 91
R=$(new); C2=$(echo "$R" | j "['id']"); C2T=$(echo "$R" | j "['editToken']"); write $C2 $C2T; age $C2 updatedAt 80
# published, unopened 2.1 years, with a photo, a video (with still) and music: trimmed, kept
R=$(new); D=$(echo "$R" | j "['id']"); DT=$(echo "$R" | j "['editToken']"); H="x-edit-token: $DT"
curl -s -H "$H" -F "photos=@$U/beach.jpg;type=image/jpeg" $B/api/gifts/$D/photos >/dev/null
write $D $DT
V=$(curl -s -H "$H" -X POST -H 'content-type: application/json' -d '{"type":"video/mp4","size":1419106}' $B/api/gifts/$D/videos)
VP=$(echo "$V" | j "['photoId']"); VS=$(echo "$V" | j "['storagePath']"); VU=$(echo "$V" | j "['url']")
curl -s -H "$H" -X PUT --data-binary @$U/clip.mp4 "$B$VU" >/dev/null
curl -s -H "$H" -F "storagePath=$VS" -F "width=720" -F "height=1280" -F "poster=@$U/poster.jpg;type=image/jpeg" $B/api/gifts/$D/videos/$VP >/dev/null
S=$(curl -s -H "$H" -X POST -H 'content-type: application/json' -d '{"type":"audio/mpeg","size":72768}' $B/api/gifts/$D/music)
MP=$(echo "$S" | j "['photoId']"); MS=$(echo "$S" | j "['storagePath']"); MU=$(echo "$S" | j "['url']")
curl -s -H "$H" -X PUT --data-binary @$U/song.mp3 "$B$MU" >/dev/null
curl -s -H "$H" -X POST -H 'content-type: application/json' -d "{\"storagePath\":\"$MS\",\"title\":\"song\"}" $B/api/gifts/$D/music/$MP >/dev/null
publish $D $DT; age $D lastOpenedAt 770
# published, unopened 3.1 years: deleted. Published, opened last week: untouched.
R=$(new); E=$(echo "$R" | j "['id']"); ET=$(echo "$R" | j "['editToken']"); write $E $ET; publish $E $ET; age $E lastOpenedAt 1135
R=$(new); F=$(echo "$R" | j "['id']"); FT=$(echo "$R" | j "['editToken']"); write $F $FT; publish $F $FT; age $F lastOpenedAt 7
# a network hash from 2 days ago
age $F createdAt 2

OUT=$(curl -s $B/api/cron/cleanup); echo "clean-up: $OUT"

check "$(exists $A)" no "never-written gift deleted after 14 days"
check "$(exists $A2)" yes "never-written gift kept at 10 days"
check "$(exists $C)" no "unpublished gift deleted 90 days after its last change"
check "$(exists $C2)" yes "unpublished gift kept at 80 days"
check "$(exists $D)" yes "gift unopened for 2 years kept"
check "$(python3 -c "import json;print(json.load(open('.data/photos/$VP.json'))['mimeType'])")" image/jpeg "its video became its still photo"
check "$([ -f .data/files/$VP ] && echo yes || echo no)" yes "the still is what's stored now"
check "$([ -f .data/files/$MP ] && echo yes || echo no)" no "its music file deleted"
check "$(python3 -c "import json;print(json.load(open('.data/gifts/$D.json'))['content']['modules']['music'])")" None "its music switched off"
check "$(curl -s -o /dev/null -w '%{content_type}' "$B$(curl -s -H "$H" $B/api/gifts/$D | j "['photos'][1]['src']" 2>/dev/null || echo /x)")" image/jpeg "the retired video is served as a photo"
check "$(exists $E)" no "gift unopened for 3 years deleted"
check "$(exists $F)" yes "recently opened gift untouched"
check "$(python3 -c "import json;print(json.load(open('.data/gifts/$F.json')).get('creatorKey'))")" None "2-day-old network hash forgotten"

# opening a gift moves the clock
SL=$(python3 -c "import json;print(json.load(open('.data/gifts/$D.json'))['slug'])")
curl -s -o /dev/null $B/g/$SL
check "$(python3 -c "
import json,datetime
t=json.load(open('.data/gifts/$D.json'))['lastOpenedAt']
d=datetime.datetime.now(datetime.timezone.utc)-datetime.datetime.fromisoformat(t.replace('Z','+00:00'))
print('fresh' if d.total_seconds()<120 else t)")" fresh "opening the gift resets its clock"

for g in $A2:x $C2:$C2T $D:$DT $F:$FT; do id=${g%%:*}; tk=${g##*:}; [ "$tk" = x ] && rm -f .data/gifts/$id.json || curl -s -o /dev/null -H "x-edit-token: $tk" -X DELETE $B/api/gifts/$id; done
echo "pass $pass, fail $fail"
