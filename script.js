// Supabase Configuration
const SUPABASE_URL = "https://fpfbofmnlwvfbdydikdb.supabase.co";
const SUPABASE_KEY = "sb_publishable_xw8qELYE4vv4ztVjnG8YMg_qCtEY_8f";
const supabaseClient = window.supabase.createClient(
  SUPABASE_URL,
  SUPABASE_KEY,
  {
    auth: {
      detectSessionInUrl: true,
      flowType: "implicit"
    }
  }
);

// ================================
// SEARCH COURSES
// ================================
function bindCourseSearch() {
  const searchInput = document.getElementById("searchInput");
  const lessonCards = document.querySelectorAll(".courses article");

  if (!searchInput) return;

  searchInput.addEventListener("input", function () {
    const keyword = this.value.toLowerCase().trim();

    lessonCards.forEach(function (card) {
      const content = card.textContent.toLowerCase();
      card.style.display = content.includes(keyword) ? "" : "none";
    });
  });
}

bindCourseSearch();

// ================================
// LOAD COURSES & LESSONS FROM SUPABASE
// ================================
async function hasActivePremium() {
  try {
    const { data: sessionData, error: sessionError } =
      await supabaseClient.auth.getSession();
    if (sessionError || !sessionData?.session?.user) {
      return false;
    }

    const { data: userData, error: userError } =
      await supabaseClient.auth.getUser();
    const user = userData?.user;
    if (userError || !user || !user.id) {
      return false;
    }

    const { data, error: reqError } = await supabaseClient
      .from("premium_payment_requests")
      .select("status, expires_at")
      .eq("user_id", user.id)
      .eq("status", "approved")
      .order("created_at", { ascending: false });

    if (reqError || !Array.isArray(data) || data.length === 0) {
      return false;
    }

    const now = new Date();
    return data.some(
      (item) => item.expires_at && new Date(item.expires_at) > now
    );
  } catch (err) {
    console.error("hasActivePremium failed:", err);
    return false;
  }
}
async function loadCoursesFromDB() {
  const coursesContainer = document.querySelector("#courses .courses");
  if (!coursesContainer) return;

  const { data: courses, error } = await supabaseClient
    .from("learning_courses")
    .select("id, title, description, sort_order")
    .eq("is_published", true)
    .order("sort_order", { ascending: true });

  if (error) {
    console.error("Error loading courses:", error.message);
    return;
  }

  if (!courses || courses.length === 0) return;

  coursesContainer.replaceChildren();

  courses.forEach((course) => {
    const article = document.createElement("article");

    const h3 = document.createElement("h3");
    h3.textContent = course.title;

    const p = document.createElement("p");
    p.textContent = course.description || "";

    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "lesson-btn";
    btn.textContent = "ເບິ່ງບົດຮຽນ →";
    btn.addEventListener("click", function () {
      openCourseLessonsFromDB(course.id, course.title);
    });

    article.append(h3, p, btn);
    coursesContainer.appendChild(article);
  });

  bindCourseSearch();
}
// Map ຊື່ເກົ່າຈາກປຸ່ມໃນ index.html ໄປຫາ slug ຫຼື ຄຳຄົ້ນໃນ learning_courses
const LEGACY_COURSE_MAP = {
  computer: { slug: "computer-basic", keyword: "computer" },
  network: { slug: "network-basic", keyword: "network" },
  router: { slug: "router-wifi", keyword: "router" },
  support: { slug: "it-support", keyword: "support" },
  python: { slug: "python-basic", keyword: "python" },
  web: { slug: "web-development", keyword: "web" }
};

window.openLesson = async function (courseKey) {
  const section = document.getElementById("lessonContent");
  const titleEl = document.getElementById("lessonTitle");
  const bodyEl = document.getElementById("lessonBody");
  if (!section || !titleEl || !bodyEl) return;

  titleEl.textContent = "ກຳລັງໂຫຼດບົດຮຽນ...";
  bodyEl.textContent = "ກຳລັງເຊື່ອມຕໍ່ຖານຂໍ້ມູນ...";
  section.style.display = "block";
  section.scrollIntoView({ behavior: "smooth" });

  const { data: courses, error } = await supabaseClient
    .from("learning_courses")
    .select("id, title, slug")
    .eq("is_published", true);

  if (error || !courses || courses.length === 0) {
    titleEl.textContent = "ບໍ່ພົບຂໍ້ມູນບົດຮຽນ";
    bodyEl.textContent = error
      ? "ໂຫຼດຂໍ້ມູນບໍ່ສຳເລັດ: " + error.message
      : "ຍັງບໍ່ມີ Course ທີ່ເຜີຍແຜ່ໃນຖານຂໍ້ມູນ";
    return;
  }

  const mapped = LEGACY_COURSE_MAP[courseKey];
  const matched =
    courses.find((c) => mapped && c.slug === mapped.slug) ||
    courses.find((c) =>
      (c.title || "").toLowerCase().includes((mapped?.keyword || courseKey || "").toLowerCase())
    ) ||
    courses[0];

  await openCourseLessonsFromDB(matched.id, matched.title);
};
async function openCourseLessonsFromDB(courseId, courseTitle) {
  const section = document.getElementById("lessonContent");
  const titleEl = document.getElementById("lessonTitle");
  const bodyEl = document.getElementById("lessonBody");
  if (!section || !titleEl || !bodyEl) return;

  titleEl.textContent = courseTitle;
  bodyEl.textContent = "ກຳລັງໂຫຼດບົດຮຽນ...";
  section.style.display = "block";
  section.scrollIntoView({ behavior: "smooth" });

  const { data: lessons, error } = await supabaseClient
    .from("learning_lessons")
    .select("id, title, content, access_level, sort_order")
    .eq("course_id", courseId)
    .eq("is_published", true)
    .order("sort_order", { ascending: true });

  if (error) {
    bodyEl.textContent = "ໂຫຼດບົດຮຽນບໍ່ສຳເລັດ: " + error.message;
    console.error("Error loading lessons:", error.message);
    return;
  }

  bodyEl.replaceChildren();

  if (!lessons || lessons.length === 0) {
    bodyEl.textContent = "ຍັງບໍ່ມີບົດຮຽນໃນຄອສນີ້";
    return;
  }

  const isPremiumUser = await hasActivePremium();
  console.log("isPremiumUser:", isPremiumUser);
  const heading = document.createElement("h3");
  heading.textContent = "📚 ເລືອກບົດຮຽນ (" + lessons.length + " ບົດ)";
  bodyEl.appendChild(heading);

  const buttonsWrap = document.createElement("div");
  const viewer = document.createElement("div");
  viewer.className = "lesson-topic";
  viewer.style.display = "block";

  lessons.forEach((lesson) => {
    const isPremiumLesson = lesson.access_level === "premium";
    const isLocked = isPremiumLesson && !isPremiumUser;

    const btn = document.createElement("button");
    btn.type = "button";
    btn.textContent =
      lesson.sort_order +
      ". " +
      lesson.title +
      (isPremiumLesson
        ? isLocked
          ? " 🔒 (Premium)"
          : " ⭐ (Premium)"
        : "");

    if (isLocked) {
      btn.disabled = true;
      btn.title = "ສະເພາະສະມາຊິກ Premium — ກະລຸນາ Login ແລະ ສະໝັກ Premium";
    }

    btn.addEventListener("click", function () {
      viewer.replaceChildren();

      const h3 = document.createElement("h3");
      h3.textContent = lesson.title;
      viewer.appendChild(h3);

      if (isLocked) {
        const lockMsg = document.createElement("p");
        lockMsg.textContent =
          "🔒 ບົດຮຽນນີ້ສະເພາະສະມາຊິກ Premium — ກະລຸນາ Login ແລະ ສະໝັກ Premium ກ່ອນເຂົ້າເບິ່ງເນື້ອຫາ.";

        const premLink = document.createElement("a");
        premLink.href = "premium.html";
        premLink.textContent = "⭐ ໄປໜ້າສະໝັກ Premium";

        viewer.append(lockMsg, premLink);
        return;
      }

      const p = document.createElement("p");
      p.style.whiteSpace = "pre-line";
      p.textContent = lesson.content || "";
      viewer.appendChild(p);
    });

    buttonsWrap.appendChild(btn);
  });

  bodyEl.append(buttonsWrap, document.createElement("hr"), viewer);

  const firstBtn = buttonsWrap.querySelector("button");
  if (firstBtn) firstBtn.click();
}

function closeLesson() {
  const section = document.getElementById("lessonContent");
  if (section) section.style.display = "none";

  const courses = document.getElementById("courses");
  if (courses) courses.scrollIntoView({ behavior: "smooth" });
}

// ================================
// QUIZ SCORES & STUDENT ACCOUNT
// ================================
function saveQuizScore(courseName, score, total) {
  const scores = JSON.parse(localStorage.getItem("laoITQuizScores") || "{}");
  scores[courseName] = {
    score: score,
    total: total,
    date: new Date().toLocaleString()
  };
  localStorage.setItem("laoITQuizScores", JSON.stringify(scores));
}

async function saveQuizScoreOnline(courseName, score, total) {
  const { data: { user }, error: userError } = await supabaseClient.auth.getUser();
  if (userError || !user) return;

  const { error } = await supabaseClient
    .from("quiz_scores")
    .upsert(
      {
        student_id: user.id,
        course_name: courseName,
        score: score,
        total: total
      },
      {
        onConflict: "student_id,course_name"
      }
    );

  if (error) {
    console.log("Save online score error:", error.message);
  }
}

async function showScorePage() {
  const scoreSection = document.getElementById("dashboardMyScores");
  const list = document.getElementById("dashboardScoreList");
  const total = document.getElementById("dashboardScoreTotal");
  if (!scoreSection || !list || !total) return;

  if (scoreSection.style.display === "block") {
    scoreSection.style.display = "none";
    return;
  }

  scoreSection.style.display = "block";
  list.innerHTML = "ກຳລັງໂຫຼດຄະແນນ...";
  total.textContent = "";

  const { data: { user }, error: userError } = await supabaseClient.auth.getUser();
  if (userError || !user) {
    list.textContent = "ກະລຸນາ Login ກ່ອນເບິ່ງຄະແນນ";
    return;
  }

  const { data: scores, error } = await supabaseClient
    .from("quiz_scores")
    .select("course_name, score, total")
    .eq("student_id", user.id);

  if (error) {
    list.textContent = "ໂຫຼດຄະແນນບໍ່ສຳເລັດ: " + error.message;
    return;
  }

  let totalScore = 0;
  let totalQuestions = 0;
  const courses = [
    "Computer Basic",
    "Network Basic",
    "Router & Wi-Fi",
    "IT Support",
    "Python Basic",
    "Web Development"
  ];

  let html = "";
  courses.forEach(function (course) {
    const result = (scores || []).find(function (item) {
      return item.course_name === course;
    });

    if (result) {
      totalScore += result.score;
      totalQuestions += result.total;
      html += `
        <p>📘 ${course}</p>
        <p>ຄະແນນ: ${result.score} / ${result.total}</p>
        <hr>
      `;
    } else {
      html += `
        <p>📘 ${course}</p>
        <p>ຍັງບໍ່ໄດ້ທົດສອບ</p>
        <hr>
      `;
    }
  });

  list.innerHTML = html;
  total.textContent = "🏆 ຄະແນນລວມ: " + totalScore + " / " + totalQuestions;
}

function closeScorePage() {
  const page = document.getElementById("scorePage");
  if (page) page.style.display = "none";

  const courses = document.getElementById("courses");
  if (courses) courses.scrollIntoView({ behavior: "smooth", block: "start" });
}

async function registerStudent() {
  const fullName = document.getElementById("fullName").value.trim();
  const email = document.getElementById("studentEmail").value.trim();
  const password = document.getElementById("studentPassword").value;
  const message = document.getElementById("authMessage");

  if (!fullName || !email || !password) {
    message.textContent = "ກະລຸນາປ້ອນຂໍ້ມູນໃຫ້ຄົບ";
    return;
  }

  if (password.length < 8) {
    message.textContent = "Password ຕ້ອງມີຢ່າງໜ້ອຍ 8 ຕົວ";
    return;
  }

  const { error } = await supabaseClient.auth.signUp({
    email: email,
    password: password,
    options: {
      data: {
        full_name: fullName
      }
    }
  });

  if (error) {
    message.textContent = "ສະໝັກບໍ່ສຳເລັດ: " + error.message;
    return;
  }

  message.textContent = "ສະໝັກສຳເລັດ! ກະລຸນາກວດ Email ເພື່ອຢືນຢັນ.";
}

async function loginStudent() {
  const email = document.getElementById("studentEmail").value.trim();
  const password = document.getElementById("studentPassword").value;
  const message = document.getElementById("authMessage");

  if (!email || !password) {
    message.textContent = "ກະລຸນາປ້ອນ Email ແລະ Password";
    return;
  }

  const { data, error } = await supabaseClient.auth.signInWithPassword({
    email: email,
    password: password
  });

  if (error) {
    message.textContent = "Login ບໍ່ສຳເລັດ: " + error.message;
    return;
  }

  const user = data.user;

  const { data: adminData, error: adminError } = await supabaseClient
    .from("admin_users")
    .select("user_id")
    .eq("user_id", user.id)
    .maybeSingle();

  if (adminError) {
    message.textContent = "ກວດສອບສິດ Admin ບໍ່ສຳເລັດ";
    return;
  }

  if (adminData) {
    window.location.href = "admin.html";
    return;
  }

  const { error: profileError } = await supabaseClient
    .from("students")
    .upsert({
      id: user.id,
      full_name: user.user_metadata?.full_name || ""
    });

  if (profileError) {
    message.textContent =
      "Login ສຳເລັດ ແຕ່ບັນທຶກ Profile ບໍ່ສຳເລັດ: " + profileError.message;
    return;
  }

  message.textContent = "ຍິນດີຕ້ອນຮັບ! Login ສຳເລັດ.";
  showStudentDashboard(user);
  document.getElementById("authSection").style.display = "none";
  await loadStudentPremiumStatus();
}

async function logoutStudent() {
  const { error } = await supabaseClient.auth.signOut();
  const message = document.getElementById("authMessage");

  if (error) {
    message.textContent = "Logout ບໍ່ສຳເລັດ: " + error.message;
    return;
  }

  message.textContent = "ອອກຈາກລະບົບສຳເລັດ.";
  document.getElementById("studentDashboard").style.display = "none";
  document.getElementById("authSection").style.display = "none";
  document.getElementById("navGuest").style.display = "inline-flex";
  document.getElementById("navStudent").style.display = "none";
}

function showStudentDashboard(user) {
  const dashboard = document.getElementById("studentDashboard");
  const name = document.getElementById("dashboardName");
  const email = document.getElementById("dashboardEmail");

  if (dashboard && name && email) {
    name.textContent = user.user_metadata?.full_name || "Student";
    email.textContent = user.email || "";
    dashboard.style.display = "block";

    const navGuest = document.getElementById("navGuest");
    const navStudent = document.getElementById("navStudent");
    const navStudentName = document.getElementById("navStudentName");

    if (navGuest && navStudent && navStudentName) {
      navGuest.style.display = "none";
      navStudent.style.display = "inline-flex";
      navStudentName.textContent = user.user_metadata?.full_name || "Student";
    }

    loadDashboardScores();
  }
}

async function loadDashboardScores() {
  const totalElement = document.getElementById("dashboardTotalScore");
  const coursesElement = document.getElementById("dashboardCompletedCourses");
  const progressBar = document.getElementById("dashboardProgressBar");
  const progressText = document.getElementById("dashboardProgressText");

  if (!totalElement || !coursesElement) return;

  totalElement.textContent = "ກຳລັງໂຫຼດ...";

  const { data: { user }, error: userError } = await supabaseClient.auth.getUser();
  if (userError || !user) {
    totalElement.textContent = "ກະລຸນາ Login";
    coursesElement.textContent = "";
    return;
  }

  const { data: scores, error } = await supabaseClient
    .from("quiz_scores")
    .select("course_name, score, total")
    .eq("student_id", user.id);

  if (error) {
    totalElement.textContent = "ໂຫຼດຄະແນນບໍ່ສຳເລັດ";
    coursesElement.textContent = "";
    return;
  }

  const courseNames = [
    "Computer Basic",
    "Network Basic",
    "Router & Wi-Fi",
    "IT Support",
    "Python Basic",
    "Web Development"
  ];

  let scoreSum = 0;
  let questionSum = 0;

  courseNames.forEach(function (course) {
    const result = (scores || []).find(function (item) {
      return item.course_name === course;
    });

    if (result) {
      scoreSum += result.score;
      questionSum += result.total;
    }
  });

  const completedCourses = courseNames.filter(function (course) {
    return (scores || []).some(function (item) {
      return item.course_name === course;
    });
  }).length;

  const progressPercent = Math.round((completedCourses / courseNames.length) * 100);

  totalElement.textContent = "🏆 ຄະແນນລວມ: " + scoreSum + " / " + questionSum;
  coursesElement.textContent = "📚 ວິຊາທີ່ທົດສອບ: " + completedCourses + " / 6";

  if (progressBar) progressBar.style.width = progressPercent + "%";
  if (progressText) progressText.textContent = progressPercent + "%";
}

function showAuthForm(mode) {
  const authSection = document.getElementById("authSection");
  const fullName = document.getElementById("fullName");
  const registerButton = document.getElementById("registerButton");
  const loginButton = document.getElementById("loginButton");
  const cancelButton = document.getElementById("cancelButton");
  const forgotButton = document.getElementById("forgotPasswordButton");

  if (!authSection) return;
  authSection.style.display = "block";

  if (mode === "login") {
    fullName.style.display = "none";
    registerButton.style.display = "none";
    loginButton.style.display = "inline-block";
    cancelButton.style.display = "inline-block";
    forgotButton.style.display = "inline-block";
  } else {
    fullName.style.display = "block";
    registerButton.style.display = "inline-block";
    loginButton.style.display = "none";
    cancelButton.style.display = "inline-block";
    forgotButton.style.display = "none";
  }

  authSection.scrollIntoView({ behavior: "smooth" });
}

function cancelAuthForm() {
  const authSection = document.getElementById("authSection");
  if (authSection) authSection.style.display = "none";
}

function showProfileForm() {
  const form = document.getElementById("profileForm");
  const nameInput = document.getElementById("profileFullName");
  const dashboardName = document.getElementById("dashboardName");

  if (!form || !nameInput || !dashboardName) return;
  nameInput.value = dashboardName.textContent.trim();
  form.style.display = "block";
  form.scrollIntoView({ behavior: "smooth" });
}

function hideProfileForm() {
  const form = document.getElementById("profileForm");
  if (form) form.style.display = "none";
}

async function updateStudentProfile() {
  const nameInput = document.getElementById("profileFullName");
  const message = document.getElementById("profileMessage");
  const newName = nameInput.value.trim();

  if (!newName) {
    message.textContent = "ກະລຸນາປ້ອນຊື່";
    return;
  }

  message.textContent = "ກຳລັງບັນທຶກ...";

  const { data: { user }, error: userError } = await supabaseClient.auth.getUser();
  if (userError || !user) {
    message.textContent = "ກະລຸນາ Login ກ່ອນ";
    return;
  }

  const { error: updateError } = await supabaseClient
    .from("students")
    .update({ full_name: newName })
    .eq("id", user.id);

  if (updateError) {
    message.textContent = "ບັນທຶກບໍ່ສຳເລັດ: " + updateError.message;
    return;
  }

  const { error } = await supabaseClient.auth.updateUser({
    data: { full_name: newName }
  });

  if (error) {
    message.textContent = "ອັບເດດຊື່ບັນຊີບໍ່ສຳເລັດ: " + error.message;
    return;
  }

  document.getElementById("dashboardName").textContent = newName;
  const navName = document.getElementById("navStudentName");
  if (navName) navName.textContent = newName;

  message.textContent = "ບັນທຶກຊື່ສຳເລັດ!";
  setTimeout(function () {
    hideProfileForm();
  }, 1500);
}

async function updateStudentPassword() {
  const newPassword = document.getElementById("newPassword").value;
  const confirmPassword = document.getElementById("confirmPassword").value;
  const message = document.getElementById("resetPasswordMessage");

  if (!newPassword || !confirmPassword) {
    message.textContent = "ກະລຸນາປ້ອນ Password ໃຫ້ຄົບ";
    return;
  }

  if (newPassword.length < 8) {
    message.textContent = "Password ຕ້ອງມີຢ່າງໜ້ອຍ 8 ຕົວ";
    return;
  }

  if (newPassword !== confirmPassword) {
    message.textContent = "Password ທັງສອງບໍ່ກົງກັນ";
    return;
  }

  message.textContent = "ກຳລັງບັນທຶກ...";

  const { error } = await supabaseClient.auth.updateUser({
    password: newPassword
  });

  if (error) {
    message.textContent = "ປ່ຽນ Password ບໍ່ສຳເລັດ: " + error.message;
    return;
  }

  message.textContent = "ປ່ຽນ Password ສຳເລັດແລ້ວ!";
  document.getElementById("newPassword").value = "";
  document.getElementById("confirmPassword").value = "";
}

supabaseClient.auth.onAuthStateChange(function (event, session) {
  if (event === "PASSWORD_RECOVERY") {
    const authSection = document.getElementById("authSection");
    const resetForm = document.getElementById("resetPasswordForm");
    if (authSection && resetForm) {
      authSection.style.display = "block";
      resetForm.style.display = "block";
      resetForm.scrollIntoView({ behavior: "smooth" });
    }
  }
});

window.showForgotPassword = async function () {
  const email = document.getElementById("studentEmail").value.trim();
  const message = document.getElementById("authMessage");

  if (!email) {
    message.textContent = "ກະລຸນາປ້ອນ Email ກ່ອນ";
    return;
  }

  message.textContent = "ກຳລັງສົ່ງລິ້ງ...";

  const { error } = await supabaseClient.auth.resetPasswordForEmail(email, {
    redirectTo: "https://sattasine.github.io/lao-it-learning/"
  });

  if (error) {
    message.textContent = "ສົ່ງບໍ່ສຳເລັດ: " + error.message;
    return;
  }

  message.textContent = "ສົ່ງລິ້ງໄປ Email ແລ້ວ. ກະລຸນາກວດກ່ອງຈົດໝາຍ.";
};

async function loadStudentPremiumStatus() {
  const statusElement = document.getElementById("studentPremiumStatus");
  const expiryElement = document.getElementById("studentPremiumExpiry");
  if (!statusElement || !expiryElement) return;

  const { data: { user }, error: userError } = await supabaseClient.auth.getUser();
  if (userError || !user) {
    statusElement.textContent = "ກະລຸນາ Login ກ່ອນ";
    return;
  }

  const { data, error } = await supabaseClient
    .from("premium_payment_requests")
    .select("status, expires_at, created_at")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false });

  if (error) {
    console.error("Premium status error:", error);
    statusElement.textContent = "ກວດສອບສະຖານະບໍ່ສຳເລັດ";
    return;
  }

  const now = new Date();
  const list = data || [];
  const active = list.find(
    (item) => item.status === "approved" && item.expires_at && new Date(item.expires_at) > now
  );
  const pending = list.find((item) => item.status === "pending");
  const expired = list.find((item) => item.status === "approved");

  if (active) {
    statusElement.textContent = "✅ Premium Active";
    expiryElement.textContent =
      "ໝົດອາຍຸ: " + new Date(active.expires_at).toLocaleDateString("lo-LA");
  } else if (pending) {
    statusElement.textContent = "⏳ ກຳລັງລໍຖ້າ Admin ກວດສອບ";
    expiryElement.textContent = "";
  } else if (expired) {
    statusElement.textContent = "⚠️ Premium ໝົດອາຍຸແລ້ວ";
    expiryElement.textContent = "";
  } else {
    statusElement.textContent = "Free — ຍັງບໍ່ໄດ້ສະໝັກ Premium";
    expiryElement.textContent = "";
  }
}

if (!document.body.classList.contains("admin-page")) {
  loadCoursesFromDB();
}
