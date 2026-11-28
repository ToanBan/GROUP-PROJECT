/**
 * Sample presentation data — demonstrates the shape the template expects.
 * Replace with real data (from your DB/API) and pass it to buildPresentation().
 *
 * Icons: any react-icons "Fa*" name (https://react-icons.github.io/react-icons/icons/fa/).
 * Statuses: "done" | "in-progress" | "todo".
 */
module.exports = {
  project: {
    type: "Đồ án tốt nghiệp",
    name: "Hệ thống Quản lý Sinh viên",
    tagline: "Nền tảng số hóa quy trình học vụ cho sinh viên, giảng viên và phòng đào tạo",
    university: "Trường Đại học ABC",
    faculty: "Khoa Công nghệ Thông tin",
    teamName: "Team Alpha",
    supervisor: "TS. Nguyễn Văn An",
    presentationDate: "2026-11-24",
  },

  overview: {
    introduction:
      "Ứng dụng web quản lý toàn bộ vòng đời học vụ: hồ sơ sinh viên, đăng ký học phần, điểm số và thông báo — thay thế bảng tính và giấy tờ rời rạc.",
    highlights: [
      { value: "3", label: "nhóm người dùng" },
      { value: "12", label: "module chức năng" },
      { value: "2.000+", label: "sinh viên mục tiêu" },
    ],
    problems: [
      "Dữ liệu phân tán trên nhiều bảng tính",
      "Đăng ký học phần thủ công, dễ sai sót",
      "Sinh viên khó tra cứu điểm và lịch học",
    ],
    importance: [
      "Giảm 70% thời gian xử lý hồ sơ",
      "Minh bạch thông tin học tập",
      "Nền tảng cho chuyển đổi số của khoa",
    ],
  },

  objectives: [
    { icon: "FaDatabase", title: "Tập trung dữ liệu", description: "Một cơ sở dữ liệu thống nhất cho hồ sơ, điểm và học phần." },
    { icon: "FaBolt", title: "Tự động hóa", description: "Tự động đăng ký học phần, tính điểm và gửi thông báo." },
    { icon: "FaChartPie", title: "Báo cáo trực quan", description: "Dashboard thống kê giúp khoa ra quyết định nhanh hơn." },
    { icon: "FaShieldAlt", title: "Bảo mật", description: "Phân quyền theo vai trò, mã hóa dữ liệu nhạy cảm." },
  ],
  expectedOutcomes: [
    "Hệ thống chạy ổn định với 500 người dùng đồng thời",
    "Sinh viên tra cứu điểm, lịch học trong dưới 3 giây",
    "Giảng viên nhập điểm trực tuyến, xuất báo cáo PDF",
  ],

  features: [
    { icon: "FaUserGraduate", title: "Quản lý hồ sơ", description: "Thông tin cá nhân, lớp, khóa học" },
    { icon: "FaBook", title: "Đăng ký học phần", description: "Chọn lớp, kiểm tra trùng lịch" },
    { icon: "FaClipboardCheck", title: "Quản lý điểm", description: "Nhập điểm, tính GPA tự động" },
    { icon: "FaCalendarAlt", title: "Thời khóa biểu", description: "Lịch học, lịch thi cá nhân" },
    { icon: "FaBell", title: "Thông báo", description: "Email và thông báo trong ứng dụng" },
    { icon: "FaChartBar", title: "Báo cáo thống kê", description: "Dashboard cho phòng đào tạo" },
  ],
  scope: {
    inScope: ["Ứng dụng web cho 3 vai trò", "Quản lý học vụ trong 1 khoa", "API REST cho tích hợp"],
    outOfScope: ["Thanh toán học phí trực tuyến", "Ứng dụng di động gốc", "Tích hợp hệ thống cấp trường"],
  },

  technologies: {
    frontend: { icon: "FaDesktop", label: "Frontend", caption: "Giao diện người dùng", items: [
      { name: "React 18", note: "Thư viện UI" },
      { name: "TypeScript", note: "Kiểu dữ liệu tĩnh" },
      { name: "Tailwind CSS", note: "Thiết kế giao diện" },
    ] },
    backend: { icon: "FaServer", label: "Backend", caption: "Xử lý nghiệp vụ", items: [
      { name: "Node.js", note: "Môi trường chạy" },
      { name: "NestJS", note: "Framework API" },
      { name: "JWT", note: "Xác thực người dùng" },
    ] },
    database: { icon: "FaDatabase", label: "Database", caption: "Lưu trữ dữ liệu", items: [
      { name: "PostgreSQL", note: "CSDL quan hệ" },
      { name: "Prisma", note: "ORM" },
      { name: "Redis", note: "Bộ nhớ đệm" },
    ] },
    infrastructure: { icon: "FaCloud", label: "Hạ tầng & công cụ", caption: "Triển khai và cộng tác", items: [
      { name: "Docker", note: "Đóng gói ứng dụng" },
      { name: "GitHub Actions", note: "CI/CD" },
      { name: "Jira · Figma", note: "Quản lý & thiết kế" },
    ] },
  },

  members: [
    { name: "Nguyễn Minh Anh", studentId: "MSSV 21520101", role: "Trưởng nhóm", responsibilities: ["Quản lý tiến độ", "Thiết kế kiến trúc", "Làm việc với GVHD"] },
    { name: "Trần Quốc Bảo", studentId: "MSSV 21520102", role: "Backend", responsibilities: ["Xây dựng API", "Thiết kế CSDL", "Viết unit test"] },
    { name: "Lê Thu Hà", studentId: "MSSV 21520103", role: "Frontend", responsibilities: ["Giao diện web", "Tích hợp API", "Tối ưu hiệu năng"] },
    { name: "Phạm Đức Huy", studentId: "MSSV 21520104", role: "DevOps", responsibilities: ["CI/CD", "Triển khai server", "Giám sát hệ thống"] },
    { name: "Võ Ngọc Linh", studentId: "MSSV 21520105", role: "UI/UX & QA", responsibilities: ["Thiết kế Figma", "Kiểm thử", "Viết tài liệu"] },
  ],

  milestones: [
    { date: "09/2026", title: "Khởi động", caption: "Phân tích yêu cầu", status: "done" },
    { date: "10/2026", title: "Thiết kế", caption: "Kiến trúc & UI/UX", status: "done" },
    { date: "11/2026", title: "Phát triển", caption: "Xây dựng chức năng", status: "in-progress" },
    { date: "12/2026", title: "Kiểm thử", caption: "Test & sửa lỗi", status: "todo" },
    { date: "01/2027", title: "Bảo vệ", caption: "Hoàn thiện & báo cáo", status: "todo" },
  ],
  tasks: [
    { name: "Thiết kế cơ sở dữ liệu", assignee: "Trần Quốc Bảo", deadline: "15/10/2026", status: "done" },
    { name: "Giao diện đăng ký học phần", assignee: "Lê Thu Hà", deadline: "20/11/2026", status: "done" },
    { name: "API quản lý điểm", assignee: "Trần Quốc Bảo", deadline: "30/11/2026", status: "in-progress" },
    { name: "Pipeline CI/CD", assignee: "Phạm Đức Huy", deadline: "05/12/2026", status: "in-progress" },
    { name: "Kiểm thử tích hợp", assignee: "Võ Ngọc Linh", deadline: "20/12/2026", status: "todo" },
  ],

  statistics: {
    total: 48,
    completed: 36,
    inProgress: 8,
    todo: 4,
    // completionRate is optional — computed from completed/total when omitted.
    byMember: [
      { name: "Minh Anh", completed: 8, inProgress: 1, todo: 1 },
      { name: "Quốc Bảo", completed: 9, inProgress: 2, todo: 1 },
      { name: "Thu Hà", completed: 8, inProgress: 2, todo: 1 },
      { name: "Đức Huy", completed: 5, inProgress: 2, todo: 0 },
      { name: "Ngọc Linh", completed: 6, inProgress: 1, todo: 1 },
    ],
  },

  results: {
    completedFeatures: [
      "Đăng nhập & phân quyền theo vai trò",
      "Quản lý hồ sơ sinh viên",
      "Đăng ký học phần trực tuyến",
      "Nhập điểm và tính GPA tự động",
      "Dashboard thống kê cho khoa",
    ],
    achievements: [
      { value: "92%", label: "độ bao phủ kiểm thử" },
      { value: "1,8s", label: "thời gian tải trang" },
      { value: "4,6/5", label: "điểm hài lòng UAT" },
    ],
    screenshot: { caption: "Màn hình Dashboard quản trị", image: null },
  },

  conclusion: {
    summary: ["Hoàn thành 75% khối lượng công việc", "Các chức năng cốt lõi đã vận hành", "Kiến trúc sẵn sàng mở rộng"],
    limitations: ["Chưa có ứng dụng di động", "Báo cáo còn ở mức cơ bản", "Chưa kiểm thử tải quy mô lớn"],
  },
  futureImprovements: ["Ứng dụng di động React Native", "Gợi ý học phần bằng AI", "Tích hợp thanh toán học phí"],
};
