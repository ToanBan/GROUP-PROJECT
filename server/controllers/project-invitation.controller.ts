import type { RequestHandler } from "express";
import { AppError } from "../utils/errors";
import { ProjectInvitationService, type InvitationSummary } from "../services/project-invitation.service";

function serializeInvitation(invitation: InvitationSummary) {
  return {
    id: invitation.id,
    email: invitation.email,
    status: invitation.status,
    email_status: invitation.emailStatus,
    expires_at: invitation.expiresAt.toISOString(),
    accepted_at: invitation.acceptedAt?.toISOString() ?? null,
    created_at: invitation.createdAt.toISOString(),
  };
}

export function createProjectInvitationController(service: ProjectInvitationService) {
  return {
    create: (async (request, response) => {
      const user = request.authUser;
      if (!user) {
        throw new AppError(401, "unauthorized", "A valid access token is required");
      }

      const projectId = request.params.projectId;
      if (typeof projectId !== "string") {
        throw new AppError(400, "invalid_request", "A valid project ID is required");
      }

      const invitations = await service.createInvitations(
        projectId,
        user.id,
        request.body.emails,
      );
      response.status(202).json({ invitations: invitations.map(serializeInvitation) });
    }) satisfies RequestHandler,

    list: (async (request, response) => {
      const user = request.authUser;
      if (!user) {
        throw new AppError(401, "unauthorized", "A valid access token is required");
      }

      const projectId = request.params.projectId;
      if (typeof projectId !== "string") {
        throw new AppError(400, "invalid_request", "A valid project ID is required");
      }

      const invitations = await service.listInvitations(projectId, user.id);
      response.status(200).json({ invitations: invitations.map(serializeInvitation) });
    }) satisfies RequestHandler,

    revoke: (async (request, response) => {
      const user = request.authUser;
      if (!user) {
        throw new AppError(401, "unauthorized", "A valid access token is required");
      }

      const { projectId, invitationId } = request.params;
      if (typeof projectId !== "string" || typeof invitationId !== "string") {
        throw new AppError(400, "invalid_request", "Valid project and invitation IDs are required");
      }

      const invitation = await service.revokeInvitation(projectId, invitationId, user.id);
      response.status(200).json({ invitation: serializeInvitation(invitation) });
    }) satisfies RequestHandler,

    resend: (async (request, response) => {
      const user = request.authUser;
      if (!user) {
        throw new AppError(401, "unauthorized", "A valid access token is required");
      }

      const { projectId, invitationId } = request.params;
      if (typeof projectId !== "string" || typeof invitationId !== "string") {
        throw new AppError(400, "invalid_request", "Valid project and invitation IDs are required");
      }

      const invitation = await service.resendInvitation(projectId, invitationId, user.id);
      response.status(202).json({ invitation: serializeInvitation(invitation) });
    }) satisfies RequestHandler,

    accept: (async (request, response) => {
      const user = request.authUser;
      if (!user) {
        throw new AppError(401, "unauthorized", "A valid access token is required");
      }

      const result = await service.acceptInvitation(user.id, request.body.token);
      if (result.expired) {
        throw new AppError(410, "invitation_expired", "This invitation has expired");
      }

      response.status(200).json({
        project_id: result.projectId,
        member_id: result.memberId,
      });
    }) satisfies RequestHandler,
  };
}
