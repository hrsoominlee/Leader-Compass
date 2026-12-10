// 단계 설명 카드 8단계 문구와 그림(2026-12-10 수민님 선택: 카드만, ? 다시 보기).
// 문구 출처: docs/design/2026-12-09-method-explainers.md 2절, 그림 출처: docs/design/mockups-v2/growth/growth.html FIG·EXC. 그림은 우리가 쓴 정적 HTML이라 그대로 넣는다(사용자 입력 없음).
// 예시는 가상 리더 오세진 팀장. 책 문장을 옮기지 않았고 "90일"·"습관"을 쓰지 않는다.
const check = '<i class="ic s16 i-check"></i>';
const lvBar = (lab: string, v: number, goal: number, ok?: boolean) => `<div class="wkbar"><span class="t12 strong">${lab}</span><span class="tr"><span class="fl" style="width:${v}%"></span><span class="gl8" style="left:${goal}%"></span></span><span class="t12 num strong data">${v}%</span>${ok ? `<span class="okd">${check}</span>` : '<span></span>'}</div>`;
const FIG: Record<string, string> = {
  s1a: `<div class="abc"><div class="bx w2"><div class="card q"><span class="t14">경청하기</span></div><span class="t12 tag">흐린 말</span></div>
      <i class="ic s20 i-arrow ar"></i>
      <div class="bx w2"><div class="card on"><span class="t12 strong">주간회의에서</span><span class="t12">보고가 끝날 때까지 듣기</span></div><span class="t12 tag">상황 + 동작</span></div></div>`,
  s1b: `<div class="figw rows2"><div><span class="t12 sub">예전 행동</span><span class="t12 strong">보고 중간에 끼어들어 결론 말하기</span></div>
      <div><span class="t12 sub">기록 기준</span><span class="t12 strong">보고가 끝난 뒤 첫 마디 → 했어요</span></div></div>`,
  s1c: `<div class="eqrow"><div class="figcol"><div class="mini-rec sm"><span>했어요</span><span>못 했어요</span><span>없었어요</span></div><span class="t12 figcap">하루 한 번 이하</span></div>
      <div class="figcol"><div class="mini-rec sm two"><span>+1 했어요</span><span>+1 못 했어요</span></div><span class="t12 figcap">하루 여러 번</span></div></div>`,
  s2a: `<div class="mini-rec"><span>새 행동이<br>나왔어요</span><span class="on">예전처럼<br>했어요</span><span>상황<br>없었어요</span></div>
    <div class="figcol"><div class="mini-days"><i class="cell miss"></i><i class="cell na"></i><i class="cell miss"></i><i class="cell done"></i><i class="cell miss is-today"></i><i class="cell future"></i><i class="cell future"></i></div>
    <span class="t12 figcap">관찰 기록 · 1일~7일</span></div>`,
  s2b: `<div class="eqrow"><div class="figcol"><div class="dots5"><i class="cell done"></i><i class="cell miss"></i><i class="cell miss"></i><i class="cell miss"></i><i class="cell miss"></i></div>
      <span class="t12 figcap">장면 5건 · 새 행동 1건</span></div>
    <span class="eq">=</span>
    <div class="figcol"><span><span class="t28 big num data">20</span><span class="unit">%</span></span><span class="t12 figcap">기준선</span></div></div>`,
  s2c: `<div class="figw">
      <div class="cond t12"><span class="strong">관찰 7일 이상</span><span class="okmark strong">${check}9일째</span></div>
      <div class="daytrack"><span class="tr"></span><span class="fl" style="width:40%"></span><span class="mk" style="left:30%"></span><span class="nowd" style="left:40%"></span></div>
      <div class="daylab t12 sub" style="margin-top:calc(-1 * var(--s-4))"><span style="left:0">1일</span><span style="left:30%;transform:translateX(-50%)">7일</span><span style="right:0">21일</span></div>
      <div class="cond t12" style="margin-top:var(--s-4)"><span class="strong">장면 5건</span><span class="okmark strong">${check}5건 모임</span></div>
      <div class="scenes"><i class="on"></i><i class="on"></i><i class="on"></i><i class="on"></i><i class="on"></i></div></div>`,
  s3a: `<div class="abc">
      <div class="bx"><div class="card"><span class="ab">A</span><span class="t12 strong">계기</span></div><span class="t12 tag">보고가 길어짐</span></div>
      <i class="ic s20 i-arrow ar"></i>
      <div class="bx"><div class="card"><span class="ab">B</span><span class="t12 strong">행동</span></div><span class="t12 tag">끼어듦</span></div>
      <i class="ic s20 i-arrow ar"></i>
      <div class="bx"><div class="card"><span class="ab">C</span><span class="t12 strong">바로 생긴 일</span></div><span class="t12 tag">제시간에 끝남</span></div></div>`,
  s3b: `<div class="loop"><div class="abc">
      <div class="bx"><div class="card"><span class="ab">B</span><span class="t12 strong">끼어듦</span></div></div>
      <i class="ic s20 i-arrow ar"></i>
      <div class="bx"><div class="card on2"><span class="ab">C</span><span class="t12 strong">제시간에 끝남</span></div></div></div>
      <svg class="back" viewBox="0 0 180 32" aria-hidden="true"><path d="M140 2 V18 Q140 28 130 28 H50 Q40 28 40 18 V8" fill="none" stroke="currentColor" stroke-width="1.75"/><path d="M34 13 L40 6 L46 13" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linejoin="round"/></svg>
      <span class="t12 tag">다시 나오게 함</span></div>`,
  s3c: `<div class="chain"><span class="on">안건이 많음</span><i></i><span>보고가 길어짐</span><i></i><span>시계를 봄</span><i></i><span>끼어듦</span></div>`,
  s4a: `<div class="abc">
      <div class="bx"><div class="card"><span class="ab">A</span><span class="t12 strong">계기</span></div><span class="t12 tag">미리 바꾸기</span></div>
      <i class="ic s20 i-arrow ar"></i>
      <div class="bx"><div class="card"><span class="ab">B</span><span class="t12 strong">행동</span></div><span class="t12 tag">함께 할 수 없는<br>행동 넣기</span></div>
      <i class="ic s20 i-arrow ar"></i>
      <div class="bx"><div class="card"><span class="ab">C</span><span class="t12 strong">결과</span></div><span class="t12 tag">새 행동 뒤에<br>반가운 일</span></div></div>`,
  s4b: `<div class="stairs"><div class="base" style="bottom:20%"><span class="t12 sub">기준선 20%</span></div>
      <div class="st" style="height:30%"><span class="t12 num strong data">30%</span><span class="t12 sub">수준 1</span></div>
      <div class="st" style="height:50%"><span class="t12 num strong data">50%</span><span class="t12 sub">수준 2</span></div>
      <div class="st" style="height:70%"><span class="t12 num strong data">70%</span><span class="t12 sub">수준 3</span></div></div>`,
  s4c: `<div class="figw"><div class="ptrack"><span class="tr"></span><span class="fl" style="width:46%"></span>
      <span class="tk" style="left:53%"></span><span class="tk" style="left:80%"></span><span class="tk" style="left:100%"></span></div>
      <div class="daylab t12 sub"><span style="left:53%;transform:translateX(-50%)">8점</span><span style="left:80%;transform:translateX(-50%)">12점</span><span style="right:0">15점</span></div>
      <span class="t12 figcap" style="justify-self:center">지금 7점 · 했어요 1번에 1점</span></div>`,
  s5a: `<div class="paper"><span class="t12 strong">자기 계약서</span><i></i><i></i><i class="s"></i><i></i><span class="t12 sub sig">오세진</span></div>`,
  s5b: `<div class="paper"><span class="t12 strong">자기 계약서</span><i></i><i></i><span class="hl t12">못 미친 주에는 계획을 고칩니다</span><i class="s"></i></div>`,
  s5c: `<div class="figcol"><div class="paper sm"><span class="t12 strong">자기 계약서</span><i></i><i class="s"></i></div><span class="chg t12"><span class="num">12월 29일</span> 변경 · 주간 목표 50% → 45%</span></div>`,
  s6a: `<div class="figcol" style="gap:var(--s-12)"><div class="mini-rec sm two"><span class="on">했어요</span><span>못 했어요</span></div><span class="ptoast t12"><span class="strong">"끝까지 들었다. 좋아."</span><span class="num">+1점</span></span></div>`,
  s6b: `<div class="figw"><div class="mini-days"><i class="cell done"></i><i class="cell miss"></i><i class="cell done"></i><i class="cell na"></i><i class="cell done"></i><i class="cell miss"></i><i class="cell na"></i></div>
      ${lvBar('이번 주', 60, 50, true)}<span class="t12 figcap" style="justify-self:center">했어요 3 · 못 했어요 2 → 60% · 목표 50%</span></div>`,
  s6c: `<div class="eqrow"><div class="figcol"><i class="ic s20 i-arrow up"></i><span class="t12 strong">채운 주 다음</span><span class="t12 figcap">수준 올릴지 묻기</span></div>
      <div class="stairs sm"><div class="st" style="height:35%"></div><div class="st on" style="height:60%"></div><div class="st" style="height:85%"></div></div>
      <div class="figcol"><i class="ic s20 i-arrow dn"></i><span class="t12 strong">2주 연속 못 미침</span><span class="t12 figcap">낮추거나 앞뒤 바꾸기</span></div></div>`,
  s7a: `<div class="figw rows2"><div class="pr"><span class="t12 strong">마감 전날 회의</span><i class="ic s16 i-arrow"></i><span class="t12">2분 타이머 켜고 끝까지 듣기</span></div>
      <div class="pr"><span class="t12 strong">임원 보고 직전</span><i class="ic s16 i-arrow"></i><span class="t12">질문부터 메모하기</span></div></div>`,
  s7b: `<div class="figcol"><div class="dots5"><i class="cell done"></i><i class="cell done"></i><i class="cell miss"></i><i class="cell done"></i><i class="cell done"></i></div><span class="t12 figcap">놓친 하루 뒤에 다시 했어요</span></div>`,
  s8a: `<div class="figw">${lvBar('7주차', 75, 70, true)}${lvBar('8주차', 80, 70, true)}<span class="t12 figcap" style="justify-self:center">연습 수준 3 · 목표 70%</span></div>`,
  s8b: `<div class="figw"><div class="wk4"><span><span class="t12">1주</span></span><span><span class="t12">2주</span><span class="t12 strong rw">보상</span></span><span><span class="t12">3주</span></span><span><span class="t12">4주</span><span class="t12 strong rw">보상</span></span></div><span class="t12 figcap" style="justify-self:center">유지 4주 · 보상은 2주에 한 번</span></div>`,
  s8c: `<div class="figw"><div class="daytrack"><span class="tr"></span><span class="nowd" style="left:0"></span><span class="pt" style="left:33%"></span><span class="pt" style="left:66%"></span><span class="pt" style="left:100%"></span></div>
      <div class="daylab t12 sub"><span style="left:0">마친 날</span><span style="left:33%;transform:translateX(-50%)">4주</span><span style="left:66%;transform:translateX(-50%)">8주</span><span style="right:0">12주</span></div></div>`,
};

// 8단계 카드 문구(명세 2절과 같음). dfn = 그 카드에서 쓰는 용어를 카드 안에서 푸는 "낱말" 줄
const EXC: Record<number, { name: string; last: string; cards: ExCard[] }> = {
  1: { name: '목표 정하기', last: '목표 적기', cards: [
    { fig: 's1a', title: '바꿀 행동 하나를 눈에 보이게', body: '남이 봐도 했는지 알 수 있게, 어떤 상황에서 무엇을 할지 한 문장으로 적어요.',
      eg: '"경청하기" 대신 "주간회의에서 팀원 보고가 끝날 때까지 끼어들지 않고 듣기"' },
    { fig: 's1b', title: '예전 행동과 기록 기준도 함께', body: '두 가지를 미리 정해 두면 매일 망설이지 않고 누를 수 있어요.',
      dfn: [['예전 행동', '새 행동 대신 지금 나오는 행동'], ['기록 기준', '"했어요"로 칠지 가르는 한 줄']],
      eg: '예전 행동 "보고 중간에 끼어들어 결론 말하기" / 기록 기준 "보고가 끝난 뒤 첫 마디를 했으면 했어요"' },
    { fig: 's1c', title: '기록 방식은 상황이 오는 횟수로', body: '하루 한 번 이하면 하루에 한 번 누르고, 여러 번이면 올 때마다 +1로 세요. 시작하면 바꿀 수 없어요.',
      eg: '보고 자리는 하루 한 번 이하라, 오세진 팀장은 "하루 한 번 이하"를 골랐어요.' },
  ]},
  2: { name: '관찰하기', last: '기록하러 가기', cards: [
    { fig: 's2a', title: '바꾸기 전에, 지금 모습부터 적어요', body: '이 기간에는 잘하려고 애쓰지 않아도 돼요. 그 상황이 오면 내가 실제로 어떻게 했는지만 눌러요.',
      eg: '오세진 팀장은 주간회의를 마치고 자리로 돌아오며 "예전처럼 했어요"를 눌렀어요.' },
    { fig: 's2b', title: '지금 모습을 숫자 하나로: 기준선', body: '장면 가운데 새 행동이 나온 비율이에요. 나중에 얼마나 달라졌는지 이 숫자와 비교해요.',
      dfn: [['장면', '그 상황이 실제로 온 한 번'], ['새 행동', '이번 계획에서 늘리려는 행동']],
      eg: '9일 동안 장면 5건 중 끝까지 들은 건 1건이라 <span style="white-space:nowrap">기준선은 <span class="num">20%</span>예요.</span>' },
    { fig: 's2c', title: '7일이 지나고 장면 5건이 모이면 다음 단계로', body: '둘이 모두 차면 다음 날 3단계 패턴 찾기가 열려요. 장면이 적어도 21일째가 지나면 열려요.',
      eg: '5번째 장면이 9일째에 모여, 오세진 팀장은 10일째에 패턴 찾기를 시작했어요.',
      after: '<p class="t12 sub">예전처럼 한 날은 \'장면 적기\'로 바로 앞과 뒤에 있던 일을 한 줄 남겨 두면 다음 단계에서 그대로 써요.</p>' },
  ]},
  3: { name: '패턴 찾기', last: '내 패턴 보기', cards: [
    { fig: 's3a', title: '한 장면을 A·B·C로 나눠 봐요', body: '바로 앞에 있던 일(계기, A), 내가 한 행동(B), 바로 뒤에 생긴 일(C)로 나누면 되풀이되는 모습이 보여요.',
      eg: 'A 보고가 길어지고 회의가 10분 남음 → B 끼어들어 결론을 말함 → C 회의가 제시간에 끝남',
      after: '<p class="t12 sub">이 단계의 내용은 모두 내 관찰 기록에서 나와요.</p>' },
    { fig: 's3b', title: '바로 생긴 일이 예전 행동을 붙잡아요', body: '예전 행동 바로 뒤에 반가운 일이 따라오면 그 행동은 또 나와요. C를 보면 무엇이 붙잡는지 보여요.',
      dfn: [['예전 행동', '바꾸려는, 지금 나오는 행동'], ['C', '행동 바로 뒤에 실제로 생긴 일']],
      eg: '끼어들면 회의가 제시간에 끝나요. 오세진 팀장이 또 끼어들게 되는 이유였어요.' },
    { fig: 's3c', title: '사슬의 앞쪽 고리에서 끊어요', body: '예전 행동까지 이어지는 일을 순서대로 적고, 그중 바꿀 일 하나를 골라요. 앞쪽일수록 끊기 쉬워요.',
      dfn: [['행동 사슬', '예전 행동까지 이어지는 일들의 순서'], ['고리', '사슬 속 일 하나하나']],
      eg: '안건이 많음 → 보고가 길어짐 → 시계를 봄 → 끼어듦. 오세진 팀장은 "안건이 많음"을 골랐어요.' },
  ]},
  4: { name: '계획 세우기', last: '계획 세우기', cards: [
    { fig: 's4a', title: '계기, 행동, 결과를 하나씩 바꿔요', body: '계기는 미리 바꾸고, 예전 행동 자리에는 함께 할 수 없는 행동을 넣고, 새 행동 뒤에는 반가운 일을 붙여요.',
      dfn: [['계기(A)', '행동 바로 앞에 있던 일'], ['결과(C)', '행동 바로 뒤에 생긴 일'], ['예전 행동', '지금 나오는, 바꾸려는 행동'], ['새 행동', '이번 계획에서 늘리려는 행동']],
      eg: '<span class="strong">A</span> 안건마다 보고 시간 적어 두기<br><span class="strong">B</span> 보고를 들으며 질문을 메모하기<br><span class="strong">C</span> 목표를 채운 주에 원두 한 봉' },
    { fig: 's4b', title: '목표는 지금보다 조금 높게, 세 수준으로', body: '수준마다 한 주에 채울 비율을 기준선보다 조금 높게 잡아요. 채우면 다음 수준으로 넓혀요.',
      dfn: [['기준선', '관찰 때 장면 가운데 새 행동이 나온 비율'], ['연습 수준', '쉬운 상황부터 넓히는 연습 계단 3개']],
      eg: '기준선 20% → 수준 1 "1:1" 30% · 수준 2 "+ 주간회의" 50% · 수준 3 "모든 보고 자리" 70%' },
    { fig: 's4c', title: '했어요 1번에 1점, 보상은 작고 자주', body: '목표를 채운 주 다음 주에 모은 점수로 나에게 보상을 줘요. 큰 보상 하나보다 작은 보상 여러 개가 좋아요.',
      eg: '8점 원두 한 봉 · 12점 사고 싶던 책 · 15점 토요일 골프' },
  ]},
  5: { name: '자기 계약', last: '계약서 보기', cards: [
    { fig: 's5a', title: '정한 계획을 글로 적어 나에게 약속해요', body: '이 약속이 자기 계약이에요. 앞 단계에서 정한 내용이 한 장으로 모여, 흔들릴 때 다시 꺼내 보기 쉬워요.',
      eg: '"나 오세진은 12월 21일부터 보고 자리에서, 보고가 끝날 때까지 끼어들지 않고 듣습니다."' },
    { fig: 's5b', title: '목표에 못 미친 주에 할 일도 약속에 넣어요', body: '한 주의 목표에 못 미치면 나를 탓하지 않고 계획을 고친다는 줄이 계약서에 들어 있어요.',
      eg: '2주 연속 못 미치면 목표를 낮추거나, 행동 바로 앞뒤에 있던 일을 바꿉니다.' },
    { fig: 's5c', title: '"이대로 시작하기"는 한 번만', body: '누르면 매일 기록하는 실행이 시작돼요. 시작 뒤에 고친 내용은 날짜와 함께 계약서 아래에 붙어요.',
      eg: '12월 29일 변경: 주간 목표 50% → 45%' },
  ]},
  6: { name: '실행·기록', last: '오늘 기록하기', cards: [
    { fig: 's6a', title: '그 장면이 끝나면 바로 눌러요', body: '했어요 1번에 1점이 쌓여요. 못 했어요는 탓할 일이 아니라, 앞뒤에 있던 일을 살펴볼 기록이에요.',
      eg: '오세진 팀장은 1:1을 마치고 회의실을 나서며 "했어요"를 눌러요.' },
    { fig: 's6b', title: '하루보다 한 주를 봐요', body: '한 주의 했어요와 못 했어요 가운데 했어요의 비율이 주간 성공률이에요.',
      dfn: [['판정일', '했어요나 못 했어요를 누른 날'], ['– 표시', '판정일이 3일보다 적은 주. 0%와 달라요']],
      eg: '했어요 3일, 못 했어요 2일, 상황 없었어요 2일 → 60%. 목표 50%를 채웠어요.' },
    { fig: 's6c', title: '채우면 올리고, 막히면 고쳐요', body: '목표를 채운 주 다음에는 수준을 올릴지 묻고, 2주 연속 못 미치면 낮출지 앞뒤의 일을 바꿀지 골라요.',
      dfn: [['수준', '쉬운 상황부터 넓히는 연습 계단 3개']],
      eg: '4·5주차 모두 못 미친 오세진 팀장은 안건에 보고 시간 칸을 넣는 쪽을 골랐어요.' },
  ]},
  7: { name: '재발 대비', last: '상황 적기', cards: [
    { fig: 's7a', title: '무너지기 쉬운 상황을 미리 적어요', body: '바쁜 날, 긴장되는 자리처럼 예전 행동이 다시 나오기 쉬운 상황과 그때 할 행동을 짝지어 둬요.',
      dfn: [['예전 행동', '바꾸려는, 지금까지 나오던 행동'], ['재발', '바꾸던 행동이 예전으로 돌아가는 것']],
      eg: '마감 전날 회의 → 보고마다 휴대폰 2분 타이머를 켜고 끝까지 듣기' },
    { fig: 's7b', title: '놓친 하루는 하루일 뿐이에요', body: '계획을 놓게 만드는 건 놓친 하루보다 "어차피 틀렸다"는 생각이에요. 놓친 다음 날 할 일을 정해 두세요.',
      eg: '놓친 다음 날, 첫 회의 전에 계약서를 1분 다시 읽기' },
  ]},
  8: { name: '유지·종료', last: '유지 단계 보기', cards: [
    { fig: 's8a', title: '날짜가 아니라 기준을 채우면 열려요', body: '연습 수준 3에서 2주 연속 목표를 채우면 8단계가 열려요. 걸리는 기간은 사람마다 달라요.',
      dfn: [['연습 수준 3', '모든 상황으로 넓힌 마지막 연습 계단']],
      eg: '오세진 팀장은 7주차 75%, 8주차 80%로 목표 70%를 채워 9주차에 열렸어요.' },
    { fig: 's8b', title: '유지 4주, 도움을 조금씩 줄여요', body: '유지 단계에는 기록은 이어 가고 보상은 2주에 한 번, 알림은 줄어요. 그래도 새 행동이 이어지는지 봐요.',
      dfn: [['새 행동', '이번 계획에서 늘리려는 행동'], ['자연스러운 결과', '보상 없이 새 행동 뒤에 오는 좋은 일']],
      eg: '팀원 보고가 짧고 분명해진 것을 오세진 팀장은 자연스러운 결과로 적었어요.' },
    { fig: 's8c', title: '마친 뒤에도 가끔 안부를 물어요', body: '마친 날부터 4주, 8주, 12주에 "요즘도 이어지고 있나요?"를 여쭤봐요. 흔들렸다면 바로 다시 시작해요.',
      eg: '8주 확인에서 "흔들렸어요"를 고른 오세진 팀장은 지난 계획 그대로, 관찰 없이 다시 시작했어요.' },
  ]},
};
export type ExCard = { fig: string; title: string; body: string; dfn?: string[][]; eg: string; after?: string };
export const EXPLAINERS: Record<number, { name: string; last: string; cards: ExCard[] }> = EXC;
export const EX_FIG: Record<string, string> = FIG;
