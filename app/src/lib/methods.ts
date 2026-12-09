import { SOURCE_COLOR } from "./dims";

export const METHODS = [
  { href: "/hr/import", c: SOURCE_COLOR.OWN, i: "⇪", when: "이미 리더십 진단을 하고 있다면", b: "진단 결과 불러오기", d: "회사 진단 결과 파일(엑셀·CSV)을 올리면 AI가 항목을 정리합니다. HR은 확인만 하면 됩니다." },
  { href: "/hr/surveys/new?source=AI", c: SOURCE_COLOR.AI, i: "✦", when: "진단이 없고 빨리 시작하고 싶다면", b: "AI로 맞춤 문항 만들기", d: "리더의 직무기술서(JD)와 회사가 바라는 리더상으로 AI가 그 자리에 맞는 문항을 만듭니다." },
  { href: "/hr/surveys/new?source=HR", c: SOURCE_COLOR.HR, i: "✎", when: "회사 리더십 원칙으로 묻고 싶다면", b: "문항 직접 만들어 보내기", d: "문항 은행에서 고르거나 직접 써서 리더와 팀원에게 보냅니다." },
];
