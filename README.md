# Daily practice lab

A class activity app. Each student picks one well-being practice, checks in once a day (positive and negative feelings, life satisfaction, tiredness, and optionally relationship satisfaction, closeness and conflict), and sees their own charts. The class has a discussion board for questions and observations, and the instructor has a dashboard with everyone's data.

- **Student check-ins**: visible only to that student and the instructor.
- **Discussion board**: questions and observations, replies, optional anonymous posting (the instructor can still see who wrote it), and instructor pin / answered / delete.
- **Class view**: opt-in, anonymous, practice-day vs. other-day differences by practice.
- **Instructor dashboard**: per-student table, a chart and notes for each student, and a CSV download of all check-ins.
- **Demo mode**: "Try the demo" runs with sample data and no sign-in. Use it for presentations.

Hosting: GitHub Pages (static) + Firebase (Google sign-in + Firestore database). The free Spark plan is enough for a class.

---

## 설정 방법 (한국어)

### 0. 로컬에서 먼저 보기 (VS Code)
1. 이 폴더를 VS Code로 엽니다.
2. 확장 프로그램 **Live Server**를 설치합니다.
3. `index.html`을 오른쪽 클릭한 뒤 **Open with Live Server**를 누릅니다.
4. Firebase를 설정하기 전에도 **Try the demo** 버튼으로 모든 기능(강사 화면 포함)을 볼 수 있습니다.

> `index.html`을 더블클릭해서 열면 작동하지 않습니다(ES module은 http 서버가 필요합니다). Live Server 또는 `python3 -m http.server`를 쓰세요.

### 1. Firebase 프로젝트 만들기
1. https://console.firebase.google.com 에서 **Add project**를 누릅니다. Google Analytics는 꺼도 됩니다.
2. **Build → Authentication → Get started → Sign-in method → Google → Enable**을 선택합니다.
3. **Build → Firestore Database → Create database**를 누르고, 지역(예: `asia-northeast3` 서울)을 고른 뒤 **production mode**로 시작합니다.
4. **Project settings(톱니바퀴) → Your apps → Web(`</>`)**에서 앱을 등록하고, 나오는 `firebaseConfig` 값을 복사합니다.

### 2. 코드에 붙여넣기
- `js/config.js`
  - `firebaseConfig`: 복사한 값으로 바꿉니다.
  - `INSTRUCTOR_EMAILS`: 본인 Google 이메일로 바꿉니다.
  - `COURSE_NAME`: 과목명으로 바꿉니다.
- `firestore.rules`: `'your.email@gmail.com'`을 **같은 이메일**로 바꿉니다.

### 3. 보안 규칙 게시
Firestore Database → **Rules** 탭에 `firestore.rules` 전체를 붙여넣고 **Publish**를 누릅니다.
이 규칙이 "학생 데이터는 본인과 강사만 볼 수 있다"를 실제로 강제합니다.

### 4. 수업 코드 만들기 (모르는 사람의 가입 차단)
Firestore Database → **Data**에서 다음을 만듭니다.
- **Start collection**: 컬렉션 ID는 `config`, 문서 ID는 `class`
- 필드: `code` (string) = 원하는 수업 코드 (예: `DS2027-psych`)

학생은 처음 로그인할 때 이름과 이 코드를 입력해야 들어올 수 있습니다. 강사 계정은 코드 없이 바로 들어갑니다.

### 5. GitHub에 올리기
```bash
git init
git add .
git commit -m "Daily practice lab"
git branch -M main
git remote add origin https://github.com/<아이디>/practice-lab.git
git push -u origin main
```
(VS Code 왼쪽의 Source Control 패널 → **Publish to GitHub** 버튼으로 해도 됩니다.)

그다음 GitHub 저장소에서 **Settings → Pages → Source: Deploy from a branch → `main` / `(root)` → Save**를 누릅니다. 1~2분 뒤 `https://<아이디>.github.io/practice-lab/` 주소가 생깁니다.

### 6. 도메인 허용
Firebase → Authentication → **Settings → Authorized domains → Add domain**에 `<아이디>.github.io`를 추가합니다. 이걸 안 하면 Google 로그인이 `auth/unauthorized-domain` 오류를 냅니다. `localhost`는 기본으로 허용되어 있습니다.

### 7. 수업에서
- 학생에게 사이트 주소와 수업 코드를 알려줍니다.
- 강사는 본인 계정으로 로그인하면 **Instructor** 탭이 보입니다. 학생별 표와 그래프, 메모를 볼 수 있고, **Download all check-ins (CSV)**로 전체 데이터를 받을 수 있습니다(Excel, R, SPSS용).
- Discussion 탭에서 질문을 고정(Pin)하거나 답변 완료(Mark answered)로 표시하고, 부적절한 글은 삭제할 수 있습니다.

---

## 개인정보와 보안 메모
- `firebaseConfig` 값은 공개되어도 괜찮도록 설계되어 있습니다(Google 공식 안내). 실제 보안은 `firestore.rules`가 담당합니다. 저장소를 public으로 올려도 됩니다.
- 학생은 자기 문서(`users/{uid}`, `users/{uid}/entries`)만 읽고 쓸 수 있습니다. 강사 이메일만 전체 데이터를 읽을 수 있습니다.
- 익명 게시글은 다른 학생에게 이름이 보이지 않지만, 강사에게는 보입니다(화면에 그렇게 안내되어 있습니다).
- Class 탭 공유는 기본값이 꺼짐이며, 이름과 메모 없이 점수만 공유됩니다.
- 학기 중간에 수업 코드를 바꾸면, 이미 가입한 학생이 My practice 설정을 저장할 수 없게 됩니다. 코드는 학기 내내 같은 값을 유지하세요.
- 수업 데이터를 연구에 쓰려면 IRB 승인과 학생 동의가 별도로 필요합니다.
- 학기가 끝나면 CSV를 받은 뒤 Firestore에서 `users`, `pool`, `posts` 컬렉션을 삭제하면 됩니다.

---

## Setup (English, short)
1. Create a Firebase project. Enable **Authentication → Google** and create a **Firestore** database in production mode.
2. Register a Web app and paste its config into `js/config.js`. Set `INSTRUCTOR_EMAILS`.
3. Put the same email in `firestore.rules`, then paste the rules into Firestore → Rules → Publish.
4. In Firestore Data, create the document `config/class` with the field `code` (string): your class code.
5. Push to GitHub and enable **Settings → Pages** (branch `main`, root).
6. Add `<username>.github.io` under Firebase **Authentication → Settings → Authorized domains**.

## Files
```
index.html        page structure
css/style.css     styles (light and dark mode)
js/config.js      Firebase config, instructor email, course name  ← edit this
js/app.js         app logic (Firebase backend + demo backend)
firestore.rules   database security rules                          ← edit email, then publish
```

## Practice sources
Seligman et al. (2005); Lyubomirsky et al. (2005); Jacques-Hamilton et al. (2019); Sun et al. (2020); Cheon & Kim (2026); Hunt et al. (2018); Bryant & Veroff (2007).
