# Presentation templates (PptxGenJS)

3 template, cùng một bộ dữ liệu — mỗi template có **bố cục riêng**, không chỉ khác màu:

| | Modern Tech (`modern-tech`) | Minimal Academic (`minimal-academic`) | Vibrant Creative (`vibrant-creative`) |
|---|---|---|---|
| Tiêu đề slide | Nhãn + tiêu đề ngang trên cùng | Cột lề trái: số chương lớn, tiêu đề chữ có chân | Huy hiệu tròn đánh số + tiêu đề |
| Bố cục chung | Lưới thẻ bo tròn | 2 cột kiểu tạp chí, kẻ đường mảnh, không dùng lưới thẻ | Khối màu, thẻ nghiêng kiểu giấy note, bong bóng |
| Tổng quan | Thẻ navy + 2 thẻ | Đoạn dẫn chữ có chân + 2 cột đánh số | Khối cam + số liệu dạng bong bóng + 2 note nghiêng |
| Mục tiêu | 4 thẻ ngang + dải kết quả | 4 hàng đánh số 01–04 | Lưới 2×2 ô màu + cột checklist |
| Công nghệ | 4 cột thẻ | Bảng kẻ dòng | Mỗi nhóm một hàng, công nghệ dạng chip |
| Thành viên | Thẻ dọc | Danh sách kẻ dòng | Bong bóng so le nối nét đứt |
| Tiến độ | Timeline + bảng | Timeline dọc ở lề + bảng + ghi chú | Thanh mốc + bảng Kanban 3 cột |
| Thống kê | 4 KPI + 2 biểu đồ | Số lớn + thanh tiến độ + biểu đồ ngang | Donut có % ở giữa + thanh tiến độ từng người |
| Kết luận | Nền tối, 3 thẻ | Nền sáng, 3 cột + lời cảm ơn chữ nghiêng | Nền tối, 3 ô màu nghiêng |

Ảnh xem trước cho giao diện chọn template: `previews/<id>.png`.

```js
const templates = require("./presentation/templates");
templates.list();   // [{ id, name, description, colors: ["#..."], preview }]
await templates.buildFromProject("minimal-academic", { project, members, tasks }, { outputPath: "out.pptx" });
```

### Cách template tạo ra bố cục riêng
- `templates/core/slides/` là bố cục mặc định (Modern Tech dùng nguyên bộ này).
- Mỗi template có thể **thay bất kỳ slide nào** bằng file trong `templates/<id>/slides/` (khai báo trong `slides/index.js`).
  Slide nào không thay thì dùng bản core. Mọi slide nhận cùng một `data`, nên tất cả template dùng chung dữ liệu và bộ ánh xạ.
- `style.header` chọn kiểu đầu slide: `top`, `sidebar`, `badge`.

### Thêm template mới
1. Tạo `templates/<id>/theme.js` bằng `defineTheme({...})`: bảng màu (đủ các vai trò navy, blue, cyan, text, muted, surface, border, white, success, warning, idle), font, độ bo góc, `style`
   (`header`, `cards`, `iconShape`, `cover`, `coverDark`, `closingDark`, `rotateAccents`) và `slides` (các bố cục riêng, có thể để trống).
2. Copy `templates/modern-tech/index.js` sang thư mục mới, rồi thêm vào `REGISTRY` trong `templates/index.js`.
3. Chạy `node utils/generate-presentation.js --template=<id>` và xem kết quả.

---

Template 10 slide cho đồ án / bài tập lớn, sinh file `.pptx` chỉnh sửa được 100% trong PowerPoint
(chữ, hình, biểu đồ đều là đối tượng gốc của PowerPoint; chỉ icon là ảnh PNG).

## Cấu trúc

```
presentation/
├── templates/
│   ├── index.js          # registry: list(), buildPresentation(id, ...), buildFromProject(id, ...)
│   ├── core/             # dùng chung cho mọi template
│   │   ├── build.js          # thứ tự slide, sections, bỏ slide thiếu dữ liệu
│   │   ├── define-theme.js   # mặc định lưới, cỡ chữ; ánh xạ màu vào theme PowerPoint
│   │   ├── components.js     # addHeader, addTitle, addFooter, addTextCard, addStatCard, addChart, ...
│   │   ├── labels.js         # mọi chuỗi cố định — có thể ghi đè/dịch
│   │   ├── profiles.js       # hồ sơ theo môn học
│   │   └── slides/           # cover, overview, objectives, scope, technology, team, timeline, progress, results, conclusion
│   ├── modern-tech/theme.js            # dùng bố cục core
│   ├── minimal-academic/{theme.js, slides/}   # bố cục 2 cột kiểu tạp chí
│   └── vibrant-creative/{theme.js, slides/}   # bố cục khối màu, kanban, bong bóng
├── previews/             # ảnh bìa của từng template cho UI chọn template
├── data/sample-data.js   # dữ liệu mẫu (tách biệt hoàn toàn khỏi logic render)
├── utils/
│   ├── generate-presentation.js   # CLI
│   └── apply-theme.js             # ghi bảng màu vào theme PowerPoint sau khi xuất file
└── output/               # file .pptx được sinh ra ở đây
```

## Chạy

Các template được tích hợp vào ứng dụng server; cài dependency tại thư mục `server` và chạy `npm run build` để sao chép mã render vào `dist/presentation`.

## Tự sinh slide từ website phân công công việc (mọi môn học)

Website chỉ cần gửi 3 thứ nó đã có sẵn: thông tin dự án, thành viên, danh sách công việc.

Trong ứng dụng hiện tại, server xuất đủ 10 slide giống hệt các file mẫu trong `server/templates/*.pptx`. Thống kê, biểu đồ, timeline, bảng phân công, thành viên và kết quả lấy từ dữ liệu thật; nội dung app không lưu (vấn đề, mục tiêu, phạm vi, hạn chế...) để ô `[...]` cho sinh viên điền. Các slide `projectSummary` / `completedTasks` (chi tiết từng công việc) vẫn có sẵn nếu muốn thêm qua `options.slideFlow`.

```js
const templates = require("./presentation/templates");
await templates.buildFromProject(templateId, { project, members, tasks }, { outputPath: "out.pptx" });
```

`utils/map-project-data.js` sẽ tự suy ra:

| Lấy tự động từ dữ liệu công việc | Để sẵn ô `[...]` cho sinh viên điền |
|---|---|
| Thống kê, biểu đồ theo thành viên, tỷ lệ hoàn thành & đúng hạn | Vấn đề đặt ra, ý nghĩa |
| Mốc tiến độ (gom theo tháng của hạn chót) | Mô tả mục tiêu, kết quả mong đợi |
| Bảng phân công (đang làm → sắp tới → đã xong) | Phạm vi trong/ngoài |
| Nhiệm vụ từng thành viên = công việc họ được giao | Hạn chế, hướng phát triển |
| Nội dung chính = nhóm theo `category` của công việc | Ảnh chụp kết quả |
| Hạng mục đã hoàn thành = công việc trạng thái done | |

**Theo môn học** (`templates/core/profiles.js`): hồ sơ `it`, `business`, `science`, `social`, `general`
đổi tiêu đề slide (ví dụ "Công nghệ sử dụng" → "Phương pháp & công cụ"), gợi ý mục tiêu và các nhóm phương pháp
phù hợp. Hồ sơ được chọn theo `project.subjectType`, hoặc tự đoán từ tên môn/khoa. Thêm môn mới = thêm một hồ sơ.

- Trạng thái công việc được tự quy đổi (`done/completed/finished` → hoàn thành, `doing/in_progress/review` → đang làm, còn lại → chưa bắt đầu). Sửa `normalizeStatus` nếu web dùng giá trị khác.
- Slide thiếu dữ liệu sẽ tự bị bỏ qua và số thứ tự "01 · ..." tự đánh lại.
- Ví dụ endpoint Express: `examples/express-route.js`. Dữ liệu thô mẫu: `data/sample-raw-project.json`
  (`node utils/generate-presentation.js data/sample-raw-project.json output/demo.pptx --raw`).

## Truyền dữ liệu thật (dạng đã map sẵn)

Gọi từ code backend (ví dụ sau khi truy vấn DB):

```js
const templates = require("./presentation/templates");

const data = mapProjectToPresentationData(projectFromDb); // object cùng dạng data/sample-data.js
await templates.buildPresentation("modern-tech", data, { outputPath: "/tmp/project-123.pptx" });
```

Các trường chính (xem `data/sample-data.js` để có ví dụ đầy đủ):

| Trường | Dùng cho slide | Ghi chú |
|---|---|---|
| `project` | Bìa, footer | `name, type, tagline, university, faculty, teamName, supervisor, presentationDate` (ISO) |
| `overview` | Tổng quan | `introduction`, `highlights[{value,label}]` (≤3), `problems[]`, `importance[]` |
| `objectives[]` | Mục tiêu | `{icon, title, description}` (≤4) + `expectedOutcomes[]` (≤3) |
| `features[]`, `scope` | Phạm vi | features ≤6; `scope.inScope[]`, `scope.outOfScope[]` (≤3 mỗi loại) |
| `technologies` | Công nghệ | object 4 nhóm `{icon, label, caption, items[{name, note}]}` (≤4 items) |
| `members[]` | Thành viên | 3–6 người `{name, studentId, role, responsibilities[], photo?}` |
| `milestones[]`, `tasks[]` | Tiến độ | `status`: `"done" | "in-progress" | "todo"`; tasks ≤5 |
| `statistics` | Thống kê | `total, completed, inProgress, todo, completionRate?, byMember[]` — tỷ lệ tự tính nếu bỏ trống |
| `results` | Kết quả | `completedFeatures[]` (≤5), `achievements[{value,label}]` (≤3), `screenshot{caption, image?}` |
| `conclusion`, `futureImprovements[]` | Kết luận | `summary[]`, `limitations[]` (≤3 mỗi loại) |
| `labels` (tùy chọn) | Tất cả | ghi đè một phần `labels.js`, ví dụ `{ overview: { title: "Project Overview" } }` |

- **Icon**: tên bất kỳ trong bộ `react-icons/fa` (ví dụ `FaRocket`); tên sai sẽ tự thay bằng hình tròn.
- **Ảnh**: `results.screenshot.image` và `members[].photo` nhận đường dẫn file ảnh; bỏ trống sẽ hiện placeholder.
- Giới hạn số phần tử (≤3, ≤4, ...) giúp slide không bị tràn chữ; phần dư sẽ bị cắt. Giữ mỗi gạch đầu dòng ngắn (~45 ký tự).

## Tuỳ biến giao diện

- Đổi màu/font/khoảng cách: chỉ sửa `theme.js` của template đó. Màu được ghi vào theme của PowerPoint nên
  người dùng cũng có thể đổi bảng màu trong PowerPoint (Design ▸ Variants ▸ Colors).
- Đổi thứ tự / thêm slide: sửa `FLOW` trong `templates/core/build.js`; slide mới chỉ cần
  export `async ({ pres, c, data, labels, sectionTitle }) => {...}` và dùng các component có sẵn.
- Footer và số trang nằm trên layout (View ▸ Slide Master trong PowerPoint).
