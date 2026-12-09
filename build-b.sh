#!/usr/bin/env sh
# 시나리오 B(독자 사업) 데모: 시나리오 A 조각을 재사용하고 parts-b/ 조각으로 데이터와 화면을 바꾼다.
# p2 대신 parts-b/b2.html(데이터·상태), 마지막에 parts-b/b5.html(리더 앱·HR 웹 덮어쓰기)을 붙인다.
set -e
cd "$(dirname "$0")"
{
  sed 's#<title>.*</title>#<title>Leader Compass (가칭) · 시나리오 B 데모</title>#' parts/p1.html
  cat parts-b/b2.html parts/p3.html parts/p3b.html parts/p3c.html parts/p3d.html parts/p3e.html
  grep -v -e '^setView(S.view' -e '^</body>' -e '^</html>' parts/p4.html
  cat parts-b/b5.html
} > leader-compass-b.html
echo "built leader-compass-b.html ($(wc -c < leader-compass-b.html) bytes)"
