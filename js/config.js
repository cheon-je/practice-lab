// ---------------------------------------------------------------
// 1) Paste your Firebase web-app config here
//    (Firebase console → Project settings → Your apps → Web app → Config).
//    These values are public by design; security comes from firestore.rules.
// ---------------------------------------------------------------
export const firebaseConfig = {
  apiKey: "AIzaSyAZGuy3AapFz16U-zC970wJty-00voGMfI",
  authDomain: "daily-practice-lab.firebaseapp.com",
  projectId: "daily-practice-lab",
  storageBucket: "daily-practice-lab.firebasestorage.app",
  messagingSenderId: "241804055548",
  appId: "1:241804055548:web:e6d6940ce7c0850725d879"
};

// ---------------------------------------------------------------
// 2) Instructor account(s): these Google emails see the Instructor tab.
//    The SAME emails must be listed in firestore.rules → isInstructor().
//    (This list only controls what the page shows; the rules control access.)
// ---------------------------------------------------------------
export const INSTRUCTOR_EMAILS = ["choen910@gmail.com"];

// ---------------------------------------------------------------
// 3) Course name shown in the header.
// ---------------------------------------------------------------
export const COURSE_NAME = "Social Psychology";
