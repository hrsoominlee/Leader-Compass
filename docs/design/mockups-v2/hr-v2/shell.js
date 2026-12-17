// HR v2 공통 셸: 왼쪽 내비 + 위 막대. <body data-on="..." data-path="리더/한서윤">
(function () {
  const b = document.body, on = b.dataset.on, path = (b.dataset.path || '').split('/');
  const g = [
    ['', [['home', 'i-home', '대시보드', '4', 'due'], ['leaders', 'i-people', '리더', '6'], ['diag', 'i-doc', '진단 확인', '2', 'due']]],
    ['설문', [['bank', 'i-bank', '문항 은행', '52'], ['surveys', 'i-survey', '설문·팀 펄스', '']]],
    ['결과', [['report', 'i-report', '성과 리포트', ''], ['coach', 'i-chat', '코칭 대화', '']]],
    ['관리', [['mail', 'i-mail', '보낸 메일', ''], ['settings', 'i-gear', '설정', '']]],
  ];
  const mark = `<svg width="28" height="16" viewBox="0 0 28 16" aria-hidden="true"><path d="M1 8h26" stroke="#B6BFC9" stroke-width="2" stroke-linecap="round"/><path d="M1 4v8M10 5v6M19 5v6M27 4v8" stroke="#8E99A6" stroke-width="1.5" stroke-linecap="round"/><circle cx="20" cy="8" r="5" fill="#1B6676" stroke="#fff" stroke-width="2"/></svg>`;
  const side = `<nav class="side" aria-label="HR 메뉴"><div class="brand">${mark}Leader Compass</div>
    <div class="org"><span class="lg">한</span><span class="orgwho"><span class="strong">한결테크(가상)</span><span class="fine">2026 하반기 리더 과정</span></span></div>` +
    g.map(([t, items]) => (t ? `<div class="grp">${t}</div>` : '') + items.map(([k, i, l, n, c]) =>
      `<a class="it${k === on ? ' on' : ''}" href="#"${k === on ? ' aria-current="page"' : ''}><i class="ic s20 ${i}"></i>${l}${n ? `<span class="cnt ${c || ''}">${n}</span>` : ''}</a>`).join('')).join('') +
    `<div class="foot"><span class="row small sub"><i class="ic s16 i-shield"></i>육성 전용 · 평가에 쓰지 않음</span><a class="small link" href="#">운영 원칙</a></div></nav>`;
  const crumbs = path.map((p, i) => i === path.length - 1 ? `<b>${p}</b>` : `<span>${p}</span><span class="sl">/</span>`).join('');
  const bar = `<header class="bar"><div class="path">${crumbs}</div><div class="field find"><i class="ic s16 i-search"></i>리더, 문항 검색<kbd>/</kbd></div><span class="me" title="정유진 · HR">유진</span></header>`;
  const page = document.querySelector('.page');
  const shell = document.createElement('div'); shell.className = 'shell';
  shell.innerHTML = side + `<div class="main">${bar}</div>`;
  b.insertBefore(shell, b.firstChild);
  shell.querySelector('.main').appendChild(page);
})();
