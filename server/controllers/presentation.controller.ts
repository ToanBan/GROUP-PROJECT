import { z } from "zod";
import type { RequestHandler } from "express";
import { PresentationService } from "../services/presentation.service";
import { AppError } from "../utils/errors";

const exportQuerySchema = z.object({
  template: z.string().max(64).optional(),
}).strict();

export function createPresentationController(presentationService: PresentationService) {
  return {
    listTemplates: (async (_request, response) => {
      response.status(200).json({ templates: presentationService.listTemplates() });
    }) satisfies RequestHandler,

    exportProject: (async (request, response) => {
      const user = request.authUser;
      if (!user) {
        throw new AppError(401, "unauthorized", "A valid access token is required");
      }

      const projectId = request.params.projectId;
      if (typeof projectId !== "string") {
        throw new AppError(400, "invalid_request", "A valid project ID is required");
      }

      const query = exportQuerySchema.safeParse(request.query);
      if (!query.success) {
        throw new AppError(400, "invalid_request", "A valid presentation template is required");
      }

      const presentation = await presentationService.exportProject({
        projectId,
        userId: user.id,
        templateId: query.data.template,
      });

      response
        .status(200)
        .type("application/vnd.openxmlformats-officedocument.presentationml.presentation")
        .set("Content-Disposition", `attachment; filename="${presentation.filename}"`)
        .send(presentation.buffer);
    }) satisfies RequestHandler,
  };
}
