/**
 * Subject profiles — make one template work for every course.
 *
 * A profile changes the wording of slides and supplies sensible starting content for the parts
 * a task-assignment system cannot know (objectives, methods/tools). Students then edit the
 * "[...]" placeholders in PowerPoint.
 *
 * Detection: project.subjectType if given, otherwise keywords in the course/faculty name.
 */
const PH = (s) => `[${s}]`; // placeholder marker — easy to spot and replace

const profiles = {
  // ---------------------------------------------------------------- IT / software projects
  it: {
    id: "it",
    match: /công nghệ thông tin|phần mềm|lập trình|hệ thống thông tin|khoa học máy tính|mạng máy tính|web|mobile|cơ sở dữ liệu|software|computer|\bIT\b/i,
    labels: {
      scope: { features: "Chức năng chính" },
      technology: { title: "Công nghệ sử dụng" },
      results: { completed: "Chức năng đã hoàn thành" },
    },
    objectives: [
      { icon: "FaBullseye", title: "Mục tiêu chức năng" },
      { icon: "FaBolt", title: "Hiệu năng" },
      { icon: "FaUsers", title: "Trải nghiệm người dùng" },
      { icon: "FaShieldAlt", title: "Bảo mật" },
    ],
    approach: {
      frontend: { icon: "FaDesktop", label: "Frontend", caption: "Giao diện người dùng" },
      backend: { icon: "FaServer", label: "Backend", caption: "Xử lý nghiệp vụ" },
      database: { icon: "FaDatabase", label: "Database", caption: "Lưu trữ dữ liệu" },
      tools: { icon: "FaTools", label: "Công cụ", caption: "Triển khai và cộng tác" },
    },
    featureIcons: ["FaCubes", "FaUserCog", "FaCode", "FaPlug", "FaBell", "FaChartBar"],
  },

  // ---------------------------------------------------------------- economics / business
  business: {
    id: "business",
    match: /kinh tế|quản trị|marketing|tài chính|kế toán|ngân hàng|thương mại|kinh doanh|logistics|business|finance/i,
    labels: {
      scope: { features: "Nội dung nghiên cứu chính", boundary: "Phạm vi nghiên cứu" },
      technology: { kicker: "04 · Phương pháp", title: "Phương pháp & công cụ" },
      results: { completed: "Nội dung đã hoàn thành" },
    },
    objectives: [
      { icon: "FaSearchDollar", title: "Phân tích thực trạng" },
      { icon: "FaChartLine", title: "Đánh giá số liệu" },
      { icon: "FaLightbulb", title: "Đề xuất giải pháp" },
      { icon: "FaHandshake", title: "Ứng dụng thực tiễn" },
    ],
    approach: {
      data: { icon: "FaClipboardList", label: "Thu thập dữ liệu", caption: "Nguồn sơ cấp & thứ cấp" },
      analysis: { icon: "FaChartPie", label: "Phân tích", caption: "Phương pháp phân tích" },
      tools: { icon: "FaCalculator", label: "Công cụ", caption: "Phần mềm hỗ trợ" },
      references: { icon: "FaBook", label: "Tài liệu", caption: "Cơ sở lý thuyết" },
    },
    featureIcons: ["FaBuilding", "FaChartLine", "FaUsers", "FaCoins", "FaBalanceScale", "FaFlag"],
  },

  // ---------------------------------------------------------------- natural sciences / engineering
  science: {
    id: "science",
    match: /vật lý|hóa|sinh học|môi trường|cơ khí|điện|xây dựng|kỹ thuật|toán|thống kê|thí nghiệm|engineering|physics|chemistry|biology/i,
    labels: {
      scope: { features: "Nội dung thực hiện", boundary: "Giới hạn đề tài" },
      technology: { kicker: "04 · Phương pháp", title: "Phương pháp & thiết bị" },
      results: { completed: "Hạng mục đã hoàn thành" },
    },
    objectives: [
      { icon: "FaFlask", title: "Cơ sở lý thuyết" },
      { icon: "FaMicroscope", title: "Thực nghiệm" },
      { icon: "FaChartArea", title: "Phân tích kết quả" },
      { icon: "FaCogs", title: "Ứng dụng" },
    ],
    approach: {
      theory: { icon: "FaBook", label: "Lý thuyết", caption: "Mô hình & công thức" },
      experiment: { icon: "FaFlask", label: "Thực nghiệm", caption: "Quy trình thí nghiệm" },
      equipment: { icon: "FaTools", label: "Thiết bị", caption: "Dụng cụ & vật liệu" },
      software: { icon: "FaLaptopCode", label: "Phần mềm", caption: "Mô phỏng & xử lý số liệu" },
    },
    featureIcons: ["FaAtom", "FaFlask", "FaRulerCombined", "FaChartArea", "FaCogs", "FaLeaf"],
  },

  // ---------------------------------------------------------------- social sciences / languages / arts
  social: {
    id: "social",
    match: /xã hội|ngôn ngữ|văn học|lịch sử|tâm lý|giáo dục|luật|báo chí|truyền thông|du lịch|tiếng anh|english|triết|chính trị|thiết kế|mỹ thuật/i,
    labels: {
      scope: { features: "Nội dung chính", boundary: "Phạm vi đề tài" },
      technology: { kicker: "04 · Phương pháp", title: "Phương pháp thực hiện" },
      results: { completed: "Nội dung đã hoàn thành" },
    },
    objectives: [
      { icon: "FaBookOpen", title: "Tìm hiểu lý thuyết" },
      { icon: "FaComments", title: "Khảo sát thực tế" },
      { icon: "FaBalanceScale", title: "Phân tích, đánh giá" },
      { icon: "FaLightbulb", title: "Đề xuất, kiến nghị" },
    ],
    approach: {
      research: { icon: "FaBookOpen", label: "Nghiên cứu tài liệu", caption: "Nguồn tham khảo" },
      survey: { icon: "FaPoll", label: "Khảo sát", caption: "Phỏng vấn, bảng hỏi" },
      analysis: { icon: "FaBalanceScale", label: "Phân tích", caption: "So sánh, tổng hợp" },
      presentation: { icon: "FaPalette", label: "Trình bày", caption: "Công cụ thực hiện" },
    },
    featureIcons: ["FaBookOpen", "FaUsers", "FaGlobeAsia", "FaComments", "FaPenNib", "FaFlag"],
  },
};

// Fallback for any course that matches nothing above.
profiles.general = {
  id: "general",
  labels: {
    scope: { features: "Nội dung chính", boundary: "Phạm vi" },
    technology: { kicker: "04 · Phương pháp", title: "Phương pháp & công cụ" },
    results: { completed: "Hạng mục đã hoàn thành" },
  },
  objectives: profiles.social.objectives,
  approach: {
    method: { icon: "FaRoute", label: "Phương pháp", caption: "Cách tiếp cận" },
    data: { icon: "FaClipboardList", label: "Dữ liệu", caption: "Nguồn thông tin" },
    tools: { icon: "FaTools", label: "Công cụ", caption: "Phần mềm hỗ trợ" },
    references: { icon: "FaBook", label: "Tài liệu", caption: "Tham khảo" },
  },
  featureIcons: ["FaCube", "FaLayerGroup", "FaPuzzlePiece", "FaFlag", "FaStar", "FaCheckDouble"],
};

/** Pick a profile from an explicit type or from course/faculty keywords. */
function detectProfile(project = {}) {
  if (project.subjectType && profiles[project.subjectType]) return profiles[project.subjectType];
  const text = [project.courseName, project.faculty, project.name].filter(Boolean).join(" ");
  for (const key of ["it", "business", "science", "social"]) {
    if (profiles[key].match.test(text)) return profiles[key];
  }
  return profiles.general;
}

module.exports = { profiles, detectProfile, PH };
