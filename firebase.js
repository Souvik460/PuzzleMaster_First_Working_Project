// Import the functions you need from the SDKs you need
import { initializeApp } from "firebase/app";
import { getAnalytics } from "firebase/analytics";
// TODO: Add SDKs for Firebase products that you want to use
// https://firebase.google.com/docs/web/setup#available-libraries

// Your web app's Firebase configuration
// For Firebase JS SDK v7.20.0 and later, measurementId is optional
const firebaseConfig = {
  apiKey: "AIzaSyDSkKS-L297cpsUvA-QA0-8wMqEWh_9ksA",
  authDomain: "puzzle-master-b2de2.firebaseapp.com",
  projectId: "puzzle-master-b2de2",
  storageBucket: "puzzle-master-b2de2.firebasestorage.app",
  messagingSenderId: "956913037974",
  appId: "1:956913037974:web:22bb548da3db71a70288b7",
  measurementId: "G-XSRB2HJRK9"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);
const analytics = getAnalytics(app);
export { app, analytics };
