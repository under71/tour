# 오픈클로 지시문: Supabase 설정 (tour.lupa.kr 여행일기)

목표: Supabase 프로젝트를 만들고 아래 1~6을 끝낸 뒤, 마지막에 Project URL과 anon public 키 두 값만 보고한다.

## 지킬 것
- 비밀번호, service_role(secret) 키, DB 비밀번호는 채팅·텔레그램·파일·저장소 어디에도 쓰지 않는다.
- 이메일 인증, 캡차, 로그인 승인, 비밀번호 입력이 나오면 멈추고 대표님에게 "여기서 직접 해 주세요"라고 알린다. 대표님이 끝냈다고 하면 이어서 한다.
- 가입은 가능하면 GitHub 로그인으로 한다(대표님 승인 필요).
- 모든 보고는 한국어로 한다.
- 저장소(/Volumes/WD_NVMe_1T/DEV/tour)는 읽기만 한다. 수정, 커밋, 푸시는 하지 않는다.

## 할 일
1. supabase.com 가입 후 New project 생성. 지역은 Northeast Asia (Seoul). DB 비밀번호는 대표님이 직접 정하고 입력한다.
2. SQL Editor에서 `supabase/migrations/001_journal.sql` 전체를 붙여 넣고 Run. 오류 없이 끝났는지 확인한다. (002는 실행하지 않는다)
3. Authentication > Sign In / Providers > Email: "Allow new users to sign up" 끄기, "Confirm email" 끄기. 저장 후 다시 열어 꺼졌는지 확인한다.
4. Authentication > Users > Add user > Create new user로 가족 4명 계정을 만든다. 이메일은 대표님이 알려 주는 것을 쓰고, 비밀번호는 대표님이 직접 입력한다.
5. Table Editor > family 표에 같은 이메일과 표시 이름(예: 아빠, 엄마, 딸1, 딸2) 4줄을 넣는다. 이메일은 소문자로 쓰고 Users의 것과 정확히 같아야 한다.
6. Project Settings > API에서 Project URL과 anon public(Publishable) 키를 확인한다.

## 보고 형식
- 완료한 단계와 못 한 단계
- Project URL
- anon public 키 (service_role 키는 절대 보고하지 않는다)
- 막힌 곳이 있으면 화면 이름과 문구

참고 문서: docs/journal-setup.md 1장
