#!/usr/bin/env sh
# parts/ 조각을 순서대로 합쳐 leadership-coach-demo.html 하나로 만든다.
set -e
cd "$(dirname "$0")"
cat parts/p1.html parts/p2.html parts/p3.html parts/p3b.html parts/p3c.html parts/p3d.html parts/p3e.html parts/p4.html > leadership-coach-demo.html
echo "built leadership-coach-demo.html ($(wc -c < leadership-coach-demo.html) bytes)"
