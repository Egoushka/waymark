#!/bin/sh
# One invented reader on two devices: finds a post on a laptop, joins a waitlist on a phone.
# Usage: sh examples/two-devices.sh [WAYMARK_URL]   (run it against a local or throwaway install)
set -eu
url="${1:-http://localhost:3000}"
laptop='Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0 Safari/537.36'
phone='Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1'

send() { # user agent, JSON event
  curl -fsS -X POST "$url/api/track" -H "User-Agent: $1" -H 'Content-Type: application/json' -d "$2" >/dev/null
  echo "sent $2"
}

send "$laptop" '{"t":"pageview","p":"/blog/why-sqlite/","r":"https://news.ycombinator.com/"}'
send "$laptop" '{"t":"pageview","p":"/pricing/"}'
send "$laptop" '{"t":"identify","email":"reader@example.com"}'
send "$phone" '{"t":"pageview","p":"/pricing/"}'
send "$phone" '{"t":"event","n":"waitlist-signup","p":"/pricing/"}'
send "$phone" '{"t":"identify","email":"Reader@Example.com"}'
