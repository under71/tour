# 여행일기 준비 안내

여행일기(사진·소감 올리기, 스레드 자동 게시)를 켜려면 아래를 한 번만 해 두면 됩니다. 비밀번호와 인증 코드가 들어가는 단계라 직접 하셔야 하고, 표시한 곳에서 값을 Claude에게 알려 주시면 나머지는 Claude가 합니다.

> 알려 주셔도 되는 값: Supabase Project URL, anon(public) 키, 스레드 사용자 ID
> 채팅에 붙이지 말 값: 비밀번호, service_role 키, 스레드 토큰, 앱 시크릿. 이 값들은 아래 안내대로 Supabase 화면에 직접 넣습니다.

## 1. Supabase 프로젝트 (약 10분)

1. https://supabase.com 에서 가입하고 **New project**를 만듭니다. 지역은 가까운 곳(예: Northeast Asia (Seoul))이면 됩니다. 데이터베이스 비밀번호는 따로 잘 보관하세요.
2. 왼쪽 **SQL Editor** → 새 쿼리에 저장소의 `supabase/migrations/001_journal.sql` 내용을 전부 붙여 넣고 **Run**.
3. **Authentication → Sign In / Providers → Email**에서 **Allow new users to sign up**을 끕니다(아무나 가입하지 못하게). **Confirm email**도 끕니다.
4. **Authentication → Users → Add user → Create new user**로 가족마다 이메일과 비밀번호를 만듭니다(비밀번호는 가족에게 직접 전달).
5. **Table Editor → family**에 같은 이메일과 이름(예: 아빠, 엄마, 민지)을 한 줄씩 넣습니다. 여기 있는 사람만 글을 올릴 수 있습니다.
6. **Project Settings → API**에서 **Project URL**과 **anon public** 키를 Claude에게 알려 주세요. → Claude가 `journal/config.js`에 넣습니다.

## 2. 스레드 연결 (약 20분)

가족 공용으로 쓸 스레드 계정 하나로 올립니다.

1. https://developers.facebook.com 에 로그인 → **My Apps → Create App** → 사용 사례에서 **Access the Threads API** 선택.
2. 앱의 **Use cases → Access the Threads API → Customize**에서 권한 `threads_basic`, `threads_content_publish`, `threads_delete`를 추가합니다.
3. 같은 화면 **Settings → Roles / Threads testers**에 가족 스레드 계정을 테스터로 초대하고, 스레드 앱의 **설정 → 계정 → 웹사이트 권한 → 초대**에서 수락합니다.
4. **User Token Generator**에서 그 계정의 토큰을 만듭니다(짧은 토큰).
5. 짧은 토큰을 60일짜리로 바꾸고 사용자 ID를 확인하는 단계는 Claude가 터미널 명령으로 안내합니다. 앱 시크릿과 토큰은 Claude에게 보내지 말고, 안내받은 명령을 직접 실행하세요.
6. 받은 값을 Supabase **Table Editor → secrets_threads**에 한 줄 넣습니다: `id`=1, `user_id`=스레드 사용자 ID, `token`=60일 토큰, `expires_at`=60일 뒤 날짜.

## 3. 서버 함수 배포 (Claude가 진행)

Supabase CLI 로그인(`supabase login`)은 브라우저에서 직접 승인해 주셔야 합니다. 그 뒤 Claude가 함수를 배포하고, 처음에는 **시험 모드**(`THREADS_DRY_RUN=1`)로 켜 둡니다. 시험 모드에서는 스레드에 실제로 올리지 않고 보낼 내용만 기록합니다.

토큰 자동 갱신(매주 월요일)을 위해 Claude가 임의의 긴 문자열을 만들어 함수 secret `CRON_SECRET`과 Vault의 `cron_secret`에 같은 값으로 넣고, Vault `project_url`에 프로젝트 주소를 넣은 뒤 `supabase/migrations/002_threads_cron.sql`을 실행합니다. 이 함수는 `supabase/config.toml`에 따라 로그인 검사 없이 배포되고(`supabase functions deploy refresh-threads-token --no-verify-jwt`), 대신 함수 안에서 `CRON_SECRET`을 확인합니다.

## 확인

- 가족 계정으로 `tour.lupa.kr/write.html`에 로그인해 사진 한 장을 올려 봅니다.
- 사이트 **여행일기**에 바로 보이면 준비 끝입니다.
