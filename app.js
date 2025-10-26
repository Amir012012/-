import { initializeApp } from "https://www.gstatic.com/firebasejs/9.23.0/firebase-app.js";
import { getAuth, onAuthStateChanged, signInWithPopup, GoogleAuthProvider, signOut } from "https://www.gstatic.com/firebasejs/9.23.0/firebase-auth.js";
import { getFirestore, doc, setDoc, getDoc } from "https://www.gstatic.com/firebasejs/9.23.0/firebase-firestore.js";

// جایگزین با firebaseConfig خودت
const firebaseConfig = {
  apiKey: "AIzaSyCaAdk0GhsVsmLA3gUzqZGSdgOGjJtgW44",
  authDomain: "daytracker-dcb7b.firebaseapp.com",
  projectId: "daytracker-dcb7b",
  storageBucket: "daytracker-dcb7b.firebasestorage.app",
  messagingSenderId: "492511271777",
  appId: "1:492511271777:web:5b0585f8096d22fe430320",
  measurementId: "G-ZP7QRLGEBV"
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

let currentUser = null;

// ---------- عناصر HTML ----------
const loginBtn = document.getElementById("loginBtn");
const logoutBtn = document.getElementById("logoutBtn");
const daysContainer = document.getElementById("days");
const remainingEl = document.getElementById("remaining");
const progressFill = document.getElementById("progress");
const undoBtn = document.getElementById("undo");
const titleEl = document.querySelector("h1");

let totalDays = 107; 
let checkedDays = [];
let history = [];
let notes = {};
let progressChart;

// ---------- ورود با گوگل ----------
loginBtn.addEventListener("click", async () => {
  const provider = new GoogleAuthProvider();
  try {
    const result = await signInWithPopup(auth, provider);
    currentUser = result.user;
    await loadDaysFromFirebase(); // بارگذاری داده‌ها بعد از ورود
  } catch(e) { console.log(e); }
});

// ---------- مدیریت وضعیت ورود ----------
onAuthStateChanged(auth, async (user) => {
  if(user){
    currentUser = user;
    console.log("کاربر لاگین شد:", user.displayName);
    loginBtn.style.display = "none";
    logoutBtn.style.display = "inline-block";
    await loadDaysFromFirebase();
  } else {
    currentUser = null;
    console.log("کاربر خارج است");
    loginBtn.style.display = "inline-block";
    logoutBtn.style.display = "none";
    checkedDays = [];
    history = [];
    notes = {};
    renderDays();
    updateStats();
  }
});

// ---------- خروج از حساب ----------
logoutBtn.addEventListener("click", async () => {
  await signOut(auth);
  currentUser = null;
  checkedDays = [];
  history = [];
  notes = {};
  renderDays();
  updateStats();
});

// ---------- ذخیره در Firestore ----------
async function saveDaysToFirebase() {
  if(!currentUser) return;
  const docRef = doc(db, "trackingDays", currentUser.uid);
  await setDoc(docRef, { checkedDays, history, notes }, { merge:true });
  console.log("روزها در Firebase ذخیره شد");
}

// ---------- بارگذاری داده‌ها از Firestore ----------
async function loadDaysFromFirebase() {
  if(!currentUser) return;
  const docRef = doc(db, "trackingDays", currentUser.uid);
  const snapshot = await getDoc(docRef);
  if(snapshot.exists()){
    const data = snapshot.data();
    checkedDays = data.checkedDays || [];
    history = data.history || [];
    notes = data.notes || {};
    renderDays();
    updateStats();
    console.log("روزها از Firebase بارگذاری شد");
  } else {
    checkedDays = [];
    history = [];
    notes = {};
    renderDays();
    updateStats();
  }
}
// ---------- ایجاد نمودار ----------
function initChart() {
  const ctx = document.getElementById("progressChart").getContext("2d");
  progressChart = new Chart(ctx, {
    type: "pie",
    data: {
      labels: ["فعال", "تعطیل", "آینده"],
      datasets: [
        {
          data: [0, 0, 0],
          backgroundColor: ["#4caf50", "#f44336", "#ddd"],
        },
      ],
    },
    options: {
      responsive: true,
      plugins: {
        legend: {
          position: "bottom",
          labels: {
            font: {
              size: 13,
              family: "Vazirmatn",
            },
          },
        },
      },
    },
  });
}

// ---------- آپدیت عنوان ----------
function updateTitle() {
  titleEl.textContent = `چالش ${totalDays} روزه`;
}

// ---------- رندر کردن روزها ----------
function renderDays() {
  daysContainer.innerHTML = "";

  const sortedChecked = [...checkedDays].sort((a, b) => a - b);

  for (let i = 1; i <= totalDays; i++) {
    const day = document.createElement("div");
    day.classList.add("day");

    // تعیین رنگ روز
    if (checkedDays.includes(i)) {
      day.classList.add("checked");
    } else {
      let isRed = false;
      for (let j = 0; j < sortedChecked.length - 1; j++) {
        if (i > sortedChecked[j] && i < sortedChecked[j + 1]) isRed = true;
      }
      if (!isRed && sortedChecked.length > 0 && i < sortedChecked[0]) isRed = true;

      if (isRed) day.classList.add("red");
      else day.classList.add("future");
    }

    // شماره روز
    day.textContent = i;

    // یادداشت
    if (notes[i]) {
      day.classList.add("has-note");
      day.title = notes[i];
    } else day.title = "";

    // کلیک چپ: تیک زدن/برداشتن
    day.addEventListener("click", () => {
      if (day.classList.contains("checked")) {
        day.classList.remove("checked");
        checkedDays = checkedDays.filter((d) => d !== i);
        history.push({ action: "uncheck", day: i });
      } else {
        day.classList.add("checked");
        checkedDays.push(i);
        history.push({ action: "check", day: i });
      }
      saveData();
      updateStats();
      renderDays();
    });

    // کلیک راست: اضافه/ویرایش یادداشت
    day.addEventListener("contextmenu", (e) => {
      e.preventDefault();
      const note = prompt("یادداشت روز " + i, notes[i] || "");
      if (note !== null) {
        notes[i] = note;
        saveData();
        renderDays();
      }
    });

    daysContainer.appendChild(day);
  }

  // دکمه افزودن روز (+)
  const addDay = document.createElement("div");
  addDay.classList.add("day", "future");
  addDay.textContent = "+";
  addDay.style.fontWeight = "bold";
  addDay.addEventListener("click", () => {
    totalDays++;
    renderDays();
    updateStats();
    updateTitle();
  });
  daysContainer.appendChild(addDay);

  // دکمه حذف روز (-)
  const removeDay = document.createElement("div");
  removeDay.classList.add("day", "future");
  removeDay.textContent = "-";
  removeDay.style.fontWeight = "bold";
  removeDay.addEventListener("click", () => {
    if (totalDays > 1) {
      checkedDays = checkedDays.filter((d) => d <= totalDays - 1);
      totalDays--;
      renderDays();
      updateStats();
      updateTitle();
    }
  });
  daysContainer.appendChild(removeDay);
}

// ---------- به‌روزرسانی آمار ----------
function updateStats() {
  const sortedChecked = [...checkedDays].sort((a, b) => a - b);

  let green = checkedDays.length;
  let red = 0;
  let future = 0;

  for (let i = 1; i <= totalDays; i++) {
    if (checkedDays.includes(i)) continue;
    let isRed = false;
    for (let j = 0; j < sortedChecked.length - 1; j++)
      if (i > sortedChecked[j] && i < sortedChecked[j + 1]) isRed = true;
    if (!isRed && sortedChecked.length > 0 && i < sortedChecked[0]) isRed = true;
    if (isRed) red++;
    else future++;
  }

  remainingEl.textContent = totalDays - green - red;
  progressFill.style.width = ((green + red) / totalDays) * 100 + "%";

  if (progressChart) {
    progressChart.data.datasets[0].data = [green, red, future];
    progressChart.update();
  }

  document.getElementById("green-count").textContent = green;
  document.getElementById("red-count").textContent = red;
  document.getElementById("future-count").textContent = future;
}

// ---------- ذخیره در localStorage و Firebase ----------
function saveData() {
  localStorage.setItem("checkedDays", JSON.stringify(checkedDays));
  localStorage.setItem("history", JSON.stringify(history));
  localStorage.setItem("notes", JSON.stringify(notes));
  saveDaysToFirebase();
}

// ---------- دکمه بازگردانی ----------
undoBtn.addEventListener("click", () => {
  const lastAction = history.pop();
  if (!lastAction) return;
  if (lastAction.action === "check") checkedDays = checkedDays.filter((d) => d !== lastAction.day);
  else if (lastAction.action === "uncheck") checkedDays.push(lastAction.day);
  saveData();
  renderDays();
  updateStats();
  updateTitle();
});

// ---------- Notification ساده ----------
if ("Notification" in window) {
  Notification.requestPermission().then((permission) => {
    if (permission === "granted") {
      new Notification("یادت نره امروز روزتو تیک بزنی!");
    }
  });
}

// ---------- اجرای اولیه ----------
initChart();
renderDays();
updateStats();
updateTitle();
