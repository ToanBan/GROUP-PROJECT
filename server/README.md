# Authentication API

## Local setup

Use a Node.js release allowed by the `engines` field in `server/package.json`.

1. Copy the required values into `server/.env`. Keep this file local and untracked:
   - `GOOGLE_CLIENT_ID` must match the Google client ID in `client/.env`.
   - Set `DB_HOST=127.0.0.1`, `DB_PORT=5433`, `DB_USERNAME`, `DB_PASSWORD`, `DB_NAME`, and `DB_SCHEMA=public`.
   - Set `JWT_SECRET` to a random value of at least 32 characters.
   - `DATABASE_URL` can be left empty for local development; it is composed from the `DB_*` variables.
   - To enable invitations, set `RABBITMQ_URL`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_FROM`, and `INVITATION_TOKEN_ENCRYPTION_KEY`. Set `SMTP_USER` and `SMTP_PASSWORD` together when the mail server requires authentication.
2. Ensure `client/.env` has `GOOGLE_CLIENT_ID` and set `VITE_API_URL=http://localhost:3001` if overriding the default.
3. Add `http://localhost:5173` as an authorized JavaScript origin for the Google OAuth client.
4. From `server`, run:

   ```powershell
   docker compose up -d
   npm run db:deploy
   npm run dev:all
   ```

The `dev:all` script starts the API and invitation email worker together; `dev` remains available to start only the API. The API listens on port `3001`; PostgreSQL, Redis, and RabbitMQ are available at ports `5433`, `6380`, and `5673`. RabbitMQ management UI is available at port `15673`. In production, provide `DATABASE_URL`, set `COOKIE_SECURE=true`, and configure `CLIENT_ORIGIN`, `COOKIE_SAME_SITE`, RabbitMQ, and SMTP for the actual deployment.

The invitation-token encryption key must be a base64-encoded 32-byte value. Generate one with:

```powershell
node -e "console.log(require('node:crypto').randomBytes(32).toString('base64'))"
```

The email worker retries temporary broker and SMTP failures. Messages that exhaust delivery attempts are routed to the durable `project.invitation.email.dead` queue.

## Authentication endpoints

| Method | Path | Purpose |
| --- | --- | --- |
| `POST` | `/api/auth/google` | Verify a Google ID token and create a session |
| `POST` | `/api/auth/refresh` | Rotate the refresh token cookie |
| `POST` | `/api/auth/logout` | Revoke the current session |
| `POST` | `/api/auth/logout-all` | Revoke all sessions and invalidate access tokens |
| `GET` | `/api/auth/me` | Return the authenticated user |

The access token is returned in JSON. The refresh token is only set in an HttpOnly cookie.

## Project endpoints

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/api/projects` | List projects for the authenticated user |
| `POST` | `/api/projects` | Create a project |
| `GET` | `/api/projects/:projectId/invitations` | List project invitations (leader only) |
| `POST` | `/api/projects/:projectId/invitations` | Invite one or more email addresses (leader only) |
| `POST` | `/api/projects/:projectId/invitations/:invitationId/resend` | Resend an invitation (leader only) |
| `POST` | `/api/projects/:projectId/invitations/:invitationId/revoke` | Revoke a pending invitation (leader only) |
| `POST` | `/api/project-invitations/accept` | Accept an invitation using its token and authenticated account |
| `POST` | `/api/projects/:projectId/tasks` | Create a task in a project |
| `PATCH` | `/api/projects/:projectId/tasks/:taskId/status` | Update a task status |
| `GET` | `/api/projects/:projectId/tasks/:taskId/comments` | List a task's persisted comments |
| `POST` | `/api/projects/:projectId/tasks/:taskId/comments` | Add a comment to a task |
| `GET` | `/api/projects/presentation-templates` | List PowerPoint templates |
| `GET` | `/api/projects/:projectId/presentation?template=modern-tech` | Export a project presentation as PPTX |

## Admin overview

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/api/admin/overview?range=30d` | Return dashboard totals, project creation series, alerts, and recent activity |
| `GET` | `/api/admin/users?page=1&status=all` | Search and page through registered users |
| `GET` | `/api/admin/projects?page=1&status=all&sort=deadline` | Search, filter, sort, and page through projects |
| `GET` | `/api/admin/audit-logs?page=1&action=all` | Search and page through recorded domain events |

All admin endpoints require a valid access token for a user whose global role is `admin`. Requests without a valid token receive `401`; authenticated non-admin users receive `403`. List endpoints are rate-limited to 60 requests per minute per client IP. Responses use `Cache-Control: no-store`.

The overview `range` query accepts `7d`, `30d`, or `90d` and defaults to `30d`. It returns aggregate user/project counts, tasks completed during the selected period, overdue active projects, project creation buckets, and at most 20 task activities from that period.

The users endpoint accepts `page` (defaults to `1`), `search` (name or email), and `status` (`all`, `active`, or `inactive`). It always returns at most 20 users and includes each user's email and active project count.

The projects endpoint accepts `page` (defaults to `1`), `search` (project name, course, or leader), `status` (`all`, `active`, or `overdue`), and `sort` (`deadline` or `progress`). It always returns at most 20 projects. Progress is the percentage of tasks marked `done`; projects without tasks have 0% progress. A project is overdue when its stored status is `active` and its end date is before the current UTC date. The project status field has no global role/category model, so the dashboard only exposes supported filters and does not invent “submitted” or “inactive” states.

The audit-log endpoint accepts `page` (defaults to `1`), `search` (action, actor, entity, or project name), and `action` (`all`, `user.registered`, `project.created`, `task.created`, `task.status_changed`, `task.comment.created`, `invitation.created`, `invitation.accepted`, `invitation.resent`, or `invitation.revoked`). It always returns at most 20 records, newest first. Audit records include actor names and domain-action history; comment text, invitation email addresses, and invitation tokens are not recorded.

The audit log and admin directory endpoints include actor names, task/project names, and user emails, and are therefore restricted to admin accounts. The global user role defaults to `user`; the admin-role migration promotes the existing `letoanban260104@gmail.com` account.

Only the active project leader can manage invitations. Send a list of email addresses:

```json
{
  "emails": ["member@example.com"]
}
```

Invitations expire after seven days. Sending an invitation email does not require the recipient to have an account. When recipients follow the link, they sign in with Google using the matching verified email and explicitly accept; only then does the application create a registered membership. The API stores only a token hash; the raw token is encrypted in the transactional email outbox until delivery. Project creation initially adds only its leader; invite additional members from the Members tab.

Existing manual memberships are retained as legacy rows with a nullable `user_id` so their task/comment/activity history remains available. The invitation migration does not convert or delete these rows; every membership created through the new application flow is a registered member.

Task creation requires an active project membership. The server records the authenticated member as the creator and writes a task activity in the same transaction. An assignee, when provided, must be an active member of the same project.

```json
{
  "title": "Prepare the report",
  "description": "Summarize the research findings and cite sources.",
  "priority": "high",
  "assignee_member_id": "member-uuid",
  "due_at": "2026-12-10"
}
```

`description` may be `null` or omitted and is limited to 5,000 characters; the task response includes it, using `null` when omitted. `priority` accepts `low`, `medium`, or `high` and defaults to `medium`. `assignee_member_id` and `due_at` may be `null` or omitted. New tasks default to `todo`.

Updating task status accepts `todo`, `in_progress`, `review`, or `done`. Only active project members can update it, and status changes are recorded in the task activity history.

Task comments are stored in `task_comments` and can only be read or created by active project members. Comment content must contain 1–5,000 characters after trimming. The task detail page loads comment history through the API and receives new comments in real time over Socket.IO. Socket connections authenticate with the access token in the handshake auth payload; clients join a task room only after the server verifies active project membership. The server broadcasts a comment only after the database transaction succeeds. After reconnecting, clients fetch the API history again to recover missed events.

Presentation export is available to active project members. The generated editable PowerPoint contains a cover, project summary, and a detail page for every completed task; each page includes the task title, description, assignee, and completion date when recorded in task activity history. Choose `modern-tech`, `minimal-academic`, or `vibrant-creative`. PDF export is not currently supported.
