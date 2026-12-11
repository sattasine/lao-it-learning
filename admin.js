const adminLogoutBtn = document.getElementById("adminLogoutBtn");
const adminMessage = document.getElementById("adminMessage");
const adminPanel = document.getElementById("adminPanel");
const requestList = document.getElementById("requestList");
const refreshRequests = document.getElementById("refreshRequests");
const studentSearchInput = document.getElementById("studentSearch");

const lessonCourse = document.getElementById("lessonCourse");
const lessonMessage = document.getElementById("lessonMessage");
const lessonList = document.getElementById("lessonList");
const lessonForm = document.getElementById("lessonForm");
const cancelLessonEditBtn = document.getElementById("cancelLessonEdit");

let currentStatusFilter = "all";
let currentSearchKeyword = "";
let cachedAdmin = null;

async function checkAdmin(force = false) {
  if (!force && cachedAdmin) {
    return true;
  }

  const { data: { user }, error } = await supabaseClient.auth.getUser();

  if (error || !user) {
    cachedAdmin = null;
    adminPanel.hidden = true;
    if (adminLogoutBtn) adminLogoutBtn.hidden = true;
    adminMessage.textContent = "ກະລຸນາ Login ຜ່ານໜ້ານັກຮຽນກ່ອນ";
    return false;
  }

  const { data, error: roleError } = await supabaseClient
    .from("admin_users")
    .select("user_id")
    .eq("user_id", user.id)
    .maybeSingle();

  if (roleError || !data) {
    cachedAdmin = null;
    adminPanel.hidden = true;
    if (adminLogoutBtn) adminLogoutBtn.hidden = true;
    adminMessage.textContent = "ບັນຊີນີ້ບໍ່ມີສິດ Admin";
    return false;
  }

  cachedAdmin = user;
  if (adminLogoutBtn) adminLogoutBtn.hidden = false;
  adminPanel.hidden = false;
  adminMessage.textContent = "Login Admin ສຳເລັດ (" + (user.email || user.id) + ")";
  return true;
}

function applyRequestFilters() {
  const cards = document.querySelectorAll("#requestList .admin-request-card");

  cards.forEach((card) => {
    const cardStatus = (card.dataset.status || "").trim().toLowerCase();
    const studentName = (card.dataset.studentName || "").trim().toLowerCase();

    const matchesStatus =
      currentStatusFilter === "all" || cardStatus === currentStatusFilter;
    const matchesSearch =
      !currentSearchKeyword || studentName.includes(currentSearchKeyword);

    card.style.display = matchesStatus && matchesSearch ? "" : "none";
  });
}

window.filterRequests = function (status) {
  currentStatusFilter = (status || "all").trim().toLowerCase();
  applyRequestFilters();
};

if (studentSearchInput) {
  studentSearchInput.addEventListener("input", function () {
    currentSearchKeyword = this.value.trim().toLowerCase();
    applyRequestFilters();
  });
}

async function loadPremiumRequests() {
  if (!(await checkAdmin())) return;

  requestList.textContent = "ກຳລັງໂຫຼດ...";

  const { data, error } = await supabaseClient
    .from("premium_payment_requests")
    .select("*")
    .order("created_at", { ascending: false });

  if (error) {
    requestList.textContent = "ໂຫຼດບໍ່ສຳເລັດ";
    console.error(error);
    return;
  }

  const requests = data || [];
  const userIds = [...new Set(requests.map((item) => item.user_id).filter(Boolean))];

  let studentNames = new Map();

  if (userIds.length > 0) {
    const { data: studentsData, error: studentsError } = await supabaseClient
      .from("students")
      .select("id, full_name")
      .in("id", userIds);

    if (studentsError) {
      console.error("Student lookup error:", studentsError);
    } else if (studentsData) {
      studentNames = new Map(
        studentsData.map((student) => [student.id, student.full_name])
      );
    }
  }

  document.getElementById("totalRequests").textContent = requests.length;
  document.getElementById("pendingRequests").textContent =
    requests.filter((item) => item.status === "pending").length;
  document.getElementById("approvedRequests").textContent =
    requests.filter((item) => item.status === "approved").length;
  document.getElementById("rejectedRequests").textContent =
    requests.filter((item) => item.status === "rejected").length;

  requestList.replaceChildren();

  if (requests.length === 0) {
    requestList.textContent = "ບໍ່ມີລາຍການ";
    return;
  }

  for (const item of requests) {
    const card = document.createElement("div");
    card.className = "admin-request-card";
    card.dataset.status = item.status || "";

    const studentName = studentNames.get(item.user_id) || "ບໍ່ພົບຊື່ນັກຮຽນ";
    card.dataset.studentName = studentName.toLowerCase();

    const info = document.createElement("p");
    info.textContent =
      "ນັກຮຽນ: " +
      studentName +
      " | ຈຳນວນ: " +
      item.amount_lak +
      " ກີບ | ສະຖານະ: " +
      item.status;

    const date = document.createElement("p");
    date.textContent =
      "ວັນທີສົ່ງ: " + new Date(item.created_at).toLocaleString();

    card.append(info, date);

    if (item.proof_path) {
      const { data: imageData, error: imageError } = await supabaseClient.storage
        .from("premium-payment-proofs")
        .createSignedUrl(item.proof_path, 300);

      if (!imageError && imageData?.signedUrl) {
        const link = document.createElement("a");
        link.href = imageData.signedUrl;
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        link.textContent = "ເບິ່ງຫຼັກຖານການຊຳລະ";
        card.appendChild(link);
      }
    }

    if (item.status === "pending") {
      const approveBtn = document.createElement("button");
      approveBtn.textContent = "ອະນຸມັດ";
      approveBtn.className = "btn-approve";

      approveBtn.addEventListener("click", async () => {
        if (!confirm("ຢືນຢັນວ່າກວດການຊຳລະແລ້ວບໍ?")) return;

        const { error: rpcError } = await supabaseClient.rpc(
          "approve_premium_request",
          { request_id: item.id }
        );

        if (rpcError) {
          alert("ອະນຸມັດບໍ່ສຳເລັດ");
          console.error(rpcError);
        } else {
          alert("ອະນຸມັດສຳເລັດ");
          await loadPremiumRequests();
        }
      });

      const rejectBtn = document.createElement("button");
      rejectBtn.textContent = "ປະຕິເສດ";
      rejectBtn.className = "btn-reject";

      rejectBtn.addEventListener("click", async () => {
        if (!confirm("ຢືນຢັນການປະຕິເສດບໍ?")) return;

        const { error: rpcError } = await supabaseClient.rpc(
          "reject_premium_request",
          { request_id: item.id }
        );

        if (rpcError) {
          alert("ປະຕິເສດບໍ່ສຳເລັດ");
          console.error(rpcError);
        } else {
          alert("ປະຕິເສດສຳເລັດ");
          await loadPremiumRequests();
        }
      });

      card.append(approveBtn, rejectBtn);
    }

    requestList.appendChild(card);
  }

  applyRequestFilters();
}

// ================================
// LESSON MANAGEMENT
// ================================

function resetLessonForm() {
  lessonForm.reset();
  document.getElementById("lessonId").value = "";
  document.getElementById("lessonOrder").value = 1;
}

if (cancelLessonEditBtn) {
  cancelLessonEditBtn.addEventListener("click", function () {
    resetLessonForm();
    lessonMessage.textContent = "ຍົກເລີກການແກ້ໄຂແລ້ວ";
  });
}

async function loadLessonCourses() {
  if (!(await checkAdmin())) return;

  const { data, error } = await supabaseClient
    .from("learning_courses")
    .select("id, title")
    .eq("is_published", true)
    .order("sort_order");

  if (error) {
    lessonMessage.textContent = "ໂຫຼດ Course ບໍ່ສຳເລັດ";
    console.error(error);
    return;
  }

  const previousValue = lessonCourse.value;
  lessonCourse.replaceChildren();

  const firstOption = document.createElement("option");
  firstOption.value = "";
  firstOption.textContent = "ເລືອກ Course";
  lessonCourse.appendChild(firstOption);

  (data || []).forEach((course) => {
    const option = document.createElement("option");
    option.value = course.id;
    option.textContent = course.title;
    lessonCourse.appendChild(option);
  });

  if (previousValue) {
    lessonCourse.value = previousValue;
  }
}

lessonForm.addEventListener("submit", async function (event) {
  event.preventDefault();

  if (!(await checkAdmin())) return;

  if (!lessonCourse.value) {
    lessonMessage.textContent = "ກະລຸນາເລືອກ Course ກ່ອນ";
    return;
  }

  const lessonId = document.getElementById("lessonId").value;

  const lessonData = {
    course_id: Number(lessonCourse.value),
    title: document.getElementById("lessonTitle").value.trim(),
    content: document.getElementById("lessonContent").value.trim(),
    access_level: document.getElementById("lessonAccess").value,
    sort_order: Number(document.getElementById("lessonOrder").value) || 1,
    is_published: true
  };

  let result;

  if (lessonId) {
    result = await supabaseClient
      .from("learning_lessons")
      .update(lessonData)
      .eq("id", lessonId);
  } else {
    result = await supabaseClient
      .from("learning_lessons")
      .insert(lessonData);
  }

  if (result.error) {
    lessonMessage.textContent = "ບັນທຶກບໍ່ສຳເລັດ";
    console.error(result.error);
    return;
  }

  lessonMessage.textContent = lessonId
    ? "ແກ້ໄຂບົດຮຽນສຳເລັດ"
    : "ເພີ່ມບົດຮຽນສຳເລັດ";

  resetLessonForm();
  await loadLessons();
});

async function loadLessons() {
  if (!(await checkAdmin())) return;

  lessonList.textContent = "ກຳລັງໂຫຼດບົດຮຽນ...";

  const { data, error } = await supabaseClient
    .from("learning_lessons")
    .select(`
      id,
      course_id,
      title,
      content,
      access_level,
      sort_order,
      learning_courses(title)
    `)
    .order("sort_order");

  if (error) {
    lessonList.textContent = "ໂຫຼດບົດຮຽນບໍ່ສຳເລັດ";
    console.error(error);
    return;
  }

  const lessons = data || [];
  lessonList.replaceChildren();

  if (lessons.length === 0) {
    lessonList.textContent = "ຍັງບໍ່ມີບົດຮຽນ";
    return;
  }

  lessons.forEach((lesson) => {
    const item = document.createElement("div");
    item.className = "admin-request-card";

    const courseTitle = lesson.learning_courses?.title
      ? " [" + lesson.learning_courses.title + "]"
      : "";

    const info = document.createElement("p");
    info.textContent =
      lesson.sort_order +
      ". " +
      lesson.title +
      courseTitle +
      " | " +
      (lesson.access_level || "").toUpperCase();

    const editBtn = document.createElement("button");
    editBtn.type = "button";
    editBtn.textContent = "✏️ Edit";

    const deleteBtn = document.createElement("button");
    deleteBtn.type = "button";
    deleteBtn.className = "btn-reject";
    deleteBtn.textContent = "🗑️ Delete";

    deleteBtn.addEventListener("click", async function () {
      const confirmed = confirm("ທ່ານຕ້ອງການລຶບບົດຮຽນນີ້ບໍ?");
      if (!confirmed) return;

      if (!(await checkAdmin())) return;

      const { error: deleteError } = await supabaseClient
        .from("learning_lessons")
        .delete()
        .eq("id", lesson.id);

      if (deleteError) {
        lessonMessage.textContent = "ລຶບບໍ່ສຳເລັດ";
        console.error(deleteError);
        return;
      }

      lessonMessage.textContent = "ລຶບບົດຮຽນສຳເລັດ";
      await loadLessons();
    });

    editBtn.addEventListener("click", function () {
      document.getElementById("lessonId").value = lesson.id;
      document.getElementById("lessonTitle").value = lesson.title;
      document.getElementById("lessonContent").value = lesson.content;
      document.getElementById("lessonAccess").value = lesson.access_level;
      document.getElementById("lessonOrder").value = lesson.sort_order;
      lessonCourse.value = String(lesson.course_id);
      lessonMessage.textContent = "ກຳລັງແກ້ໄຂ: " + lesson.title;
      document.getElementById("lessonContent").focus();
    });

    item.append(info, editBtn, deleteBtn);
    lessonList.appendChild(item);
  });
}

if (adminLogoutBtn) {
  adminLogoutBtn.addEventListener("click", async () => {
    cachedAdmin = null;
    const { error } = await supabaseClient.auth.signOut();

    if (error) {
      adminMessage.textContent = "Logout ບໍ່ສຳເລັດ";
      return;
    }

    window.location.href = "index.html";
  });
}

if (refreshRequests) {
  refreshRequests.addEventListener("click", loadPremiumRequests);
}

// ເລີ່ມຕົ້ນໂຫຼດຂໍ້ມູນເມື່ອເປີດໜ້າ Admin
checkAdmin(true).then(async (isAdmin) => {
  if (isAdmin) {
    await Promise.all([
      loadPremiumRequests(),
      loadLessonCourses(),
      loadLessons()
    ]);
  }
});
