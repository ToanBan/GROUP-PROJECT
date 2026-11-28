/**
 * Dev seed: a marketing project with completed tasks, for testing the PowerPoint export.
 *   npx tsx scripts/seed-marketing-project.ts <user-email>
 * Writes the same rows the app writes (members, tasks, "created" + "status_changed" activities,
 * audit logs) so the export reads it exactly like real data.
 */
import "dotenv/config";
import { prisma } from "../config/prisma";
import { writeAuditLog } from "../services/audit-log.service";

const email = process.argv[2];
if (!email) throw new Error("Usage: tsx scripts/seed-marketing-project.ts <user-email>");

const day = (iso: string, hour = 10) => new Date(`${iso}T${String(hour).padStart(2, "0")}:00:00+07:00`);

const PROJECT = {
  name: "Chiến dịch Marketing ra mắt trà sữa \"Mây Xanh\"",
  course: "Marketing căn bản",
  description: "Lập kế hoạch và triển khai chiến dịch marketing tích hợp cho thương hiệu trà sữa Mây Xanh nhắm tới sinh viên khu vực Thủ Đức: nghiên cứu thị trường, xây dựng thông điệp, chạy quảng cáo mạng xã hội, tổ chức sự kiện dùng thử và đo lường hiệu quả.",
  startDate: day("2026-09-07"),
  endDate: day("2026-12-05"),
};

const MANUAL_MEMBERS = ["Trần Minh Anh", "Phạm Gia Huy", "Nguyễn Thảo Vy", "Võ Quốc Bảo"];

// assignee: index into [leader, ...MANUAL_MEMBERS]
const TASKS: { title: string; description: string; assignee: number; priority: string; due: string; status: string; doneAt?: string }[] = [
  { title: "Khảo sát thị hiếu đồ uống của sinh viên", assignee: 1, priority: "high", due: "2026-09-20", status: "done", doneAt: "2026-09-18",
    description: "Thiết kế bảng hỏi 20 câu trên Google Forms, thu được 312 phản hồi hợp lệ từ sinh viên 5 trường tại Thủ Đức. Kết quả: 68% uống trà sữa ít nhất 2 lần/tuần, mức giá chấp nhận 25.000–35.000đ, yếu tố quan trọng nhất là vị ngọt vừa phải và topping tự nhiên." },
  { title: "Phân tích đối thủ cạnh tranh", assignee: 2, priority: "medium", due: "2026-09-25", status: "done", doneAt: "2026-09-24",
    description: "So sánh 5 thương hiệu đang hoạt động quanh khu vực (giá, menu, kênh bán, hoạt động mạng xã hội). Lập ma trận SWOT và bản đồ định vị theo hai trục giá – mức độ healthy; xác định khoảng trống: trà sữa ít đường, giá sinh viên." },
  { title: "Xây dựng chân dung khách hàng mục tiêu", assignee: 0, priority: "high", due: "2026-10-01", status: "done", doneAt: "2026-09-30",
    description: "Từ dữ liệu khảo sát, xây dựng 2 persona: \"Sinh viên năm nhất tiết kiệm\" và \"Sinh viên năng động thích check-in\". Mô tả nhu cầu, hành vi sử dụng mạng xã hội, thời điểm mua và rào cản để định hướng thông điệp truyền thông." },
  { title: "Định vị thương hiệu và thông điệp chính", assignee: 0, priority: "high", due: "2026-10-08", status: "done", doneAt: "2026-10-07",
    description: "Chốt định vị \"Trà sữa nhẹ ngọt cho ngày học dài\" với thông điệp chính \"Nhẹ như mây – Tỉnh cả ngày\". Hoàn thiện bộ nhận diện chiến dịch: bảng màu xanh pastel, slogan, hashtag #MayXanhNheNgot." },
  { title: "Lập kế hoạch nội dung TikTok và Facebook", assignee: 3, priority: "medium", due: "2026-10-15", status: "done", doneAt: "2026-10-16",
    description: "Lên lịch đăng 6 tuần với 24 bài Facebook và 18 video TikTok, chia 3 nhóm nội dung: giải trí (trend, meme học đường), giáo dục (ít đường tốt cho sức khỏe) và khuyến mãi. Mỗi bài có mục tiêu, định dạng, người phụ trách và KPI tương tác." },
  { title: "Thiết kế ấn phẩm quảng cáo", assignee: 3, priority: "medium", due: "2026-10-20", status: "done", doneAt: "2026-10-19",
    description: "Thiết kế bộ 12 ấn phẩm trên Canva: banner fanpage, 6 poster bài đăng, 3 story, standee và voucher in cho sự kiện dùng thử. Tất cả tuân theo bộ nhận diện chiến dịch, đã được nhóm và giảng viên góp ý duyệt." },
  { title: "Chạy quảng cáo Facebook Ads thử nghiệm", assignee: 4, priority: "high", due: "2026-11-05", status: "done", doneAt: "2026-11-06",
    description: "Chạy 2 nhóm quảng cáo A/B với ngân sách 1.500.000đ trong 10 ngày, nhắm sinh viên 18–23 tuổi bán kính 5 km. Mẫu B (video ngắn) đạt CTR 3,4% so với 1,9% của mẫu A (ảnh tĩnh); chi phí mỗi lượt nhận voucher 4.200đ." },
  { title: "Tổ chức sự kiện dùng thử tại trường", assignee: 2, priority: "high", due: "2026-11-15", status: "done", doneAt: "2026-11-14",
    description: "Tổ chức booth dùng thử miễn phí tại sân trường trong 2 ngày, phát 600 ly mẫu và 450 voucher giảm 20%. Thu 180 phản hồi tại chỗ: 87% đánh giá vị ngon, 74% sẵn sàng mua lại; ghi nhận 320 lượt theo dõi fanpage mới." },
  { title: "Đo lường hiệu quả chiến dịch", assignee: 1, priority: "medium", due: "2026-11-25", status: "in_progress",
    description: "Tổng hợp số liệu reach, tương tác, tỷ lệ dùng voucher và doanh thu tuần đầu để tính ROI chiến dịch." },
  { title: "Viết báo cáo tổng kết và slide thuyết trình", assignee: 0, priority: "high", due: "2026-12-03", status: "todo",
    description: "Hoàn thiện báo cáo cuối kỳ và slide bảo vệ đồ án." },
];

async function main() {
  const user = await prisma.user.findUnique({ where: { email }, select: { id: true, fullName: true, email: true } });
  if (!user) throw new Error(`No user with email ${email}`);

  const result = await prisma.$transaction(async (tx) => {
    const project = await tx.project.create({
      data: { ...PROJECT, createdByUserId: user.id, status: "active", createdAt: day("2026-09-07", 9) },
      select: { id: true, name: true },
    });
    const leader = await tx.projectMember.create({
      data: { projectId: project.id, userId: user.id, memberType: "registered", displayName: user.fullName, email: user.email, role: "leader", status: "active", joinedAt: day("2026-09-07", 9) },
    });
    const members = [leader];
    for (const name of MANUAL_MEMBERS) {
      members.push(await tx.projectMember.create({
        data: { projectId: project.id, memberType: "manual", displayName: name, role: "member", status: "active", joinedAt: day("2026-09-07", 9) },
      }));
    }
    await writeAuditLog(tx, {
      actorUserId: user.id, actorName: leader.displayName, action: "project.created",
      entityType: "project", entityId: project.id, entityName: project.name, projectId: project.id, projectName: project.name,
    });

    for (const [i, t] of TASKS.entries()) {
      const createdAt = day("2026-09-08", 9 + i);
      const assignee = members[t.assignee];
      const dueAt = day(t.due, 23);
      const task = await tx.task.create({
        data: {
          projectId: project.id, assigneeMemberId: assignee.id, createdByMemberId: leader.id,
          title: t.title, description: t.description, priority: t.priority, status: t.status, dueAt, createdAt,
        },
      });
      await tx.taskActivity.create({
        data: {
          projectId: project.id, taskId: task.id, actorMemberId: leader.id, subjectMemberId: assignee.id, action: "created", createdAt,
          newValue: { title: t.title, description: t.description, priority: t.priority, assignee_member_id: assignee.id, due_at: dueAt.toISOString() },
        },
      });
      await writeAuditLog(tx, {
        actorUserId: user.id, actorName: leader.displayName, action: "task.created",
        entityType: "task", entityId: task.id, entityName: task.title, projectId: project.id, projectName: project.name,
      });
      // Walk the status history the way the board would: todo -> in_progress (-> done).
      const steps: [string, string, Date][] = [];
      if (t.status !== "todo") steps.push(["todo", "in_progress", day(t.doneAt ?? t.due, 8)]);
      if (t.status === "done") steps.push(["in_progress", "done", day(t.doneAt!, 16)]);
      if (steps.length) steps[0][2] = new Date(steps[0][2].getTime() - 3 * 86400000);
      for (const [from, to, at] of steps) {
        await tx.taskActivity.create({
          data: { projectId: project.id, taskId: task.id, actorMemberId: leader.id, subjectMemberId: assignee.id, action: "status_changed", oldValue: { status: from }, newValue: { status: to }, createdAt: at },
        });
        await writeAuditLog(tx, {
          actorUserId: user.id, actorName: leader.displayName, action: "task.status_changed",
          entityType: "task", entityId: task.id, entityName: task.title, projectId: project.id, projectName: project.name,
          metadata: { fromStatus: from, toStatus: to },
        });
      }
    }
    return project;
  });

  console.log(`Created project ${result.id} "${result.name}" for ${email}: ${TASKS.length} tasks (${TASKS.filter((t) => t.status === "done").length} done)`);
}

main().finally(() => prisma.$disconnect());
