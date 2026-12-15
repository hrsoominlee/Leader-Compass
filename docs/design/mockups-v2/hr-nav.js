// HR 왼쪽 내비(시안 공통). data-on 으로 선택 메뉴 지정
(function () {
  const el = document.querySelector('.nav[data-on]'); if (!el) return;
  const on = el.dataset.on, cnt = el.dataset.count || '3';
  const items = [['todo', 'i-list', '할 일'], ['leaders', 'i-people', '리더'], ['diag', 'i-doc', '진단 확인'], ['survey', 'i-survey', '설문·팀 펄스'], ['report', 'i-report', '성과 리포트'], ['settings', 'i-gear', '설정']];
  el.innerHTML = `<span class="mark"><svg width="28" height="16" viewBox="0 0 28 16" aria-hidden="true"><path d="M1 8h26" stroke="#B6BFC9" stroke-width="2" stroke-linecap="round"/><path d="M1 4v8M10 5v6M19 5v6M27 4v8" stroke="#8E99A6" stroke-width="1.5" stroke-linecap="round"/><circle cx="20" cy="8" r="5" fill="#1B6676" stroke="#fff" stroke-width="2"/></svg>Leader Compass</span>
    <div class="org"><span class="t14 strong">세온물산</span><span class="t12 sub">오세진 · 인사팀</span></div>` +
    items.map(([k, i, t]) => `<a class="item${k === on ? ' on' : ''}" href="#"><i class="ic s20 ${i}"></i>${t}${k === 'diag' && cnt !== '0' ? `<span class="count num">${cnt}</span>` : ''}</a>`).join('') +
    `<div class="bottom"><span class="t12 sub">육성 전용 서비스예요</span><a class="t12 link" href="#">운영 원칙 보기</a></div>`;
})();
