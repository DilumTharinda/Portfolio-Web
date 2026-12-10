import { mergeRouters } from "../middleware/auth";
import { auditRouter } from "./admin/audit";
import { backupRouter } from "./admin/backup";
import { blogRouter } from "./admin/blog";
import { certificatesRouter } from "./admin/certificates";
import { experiencesRouter } from "./admin/experiences";
import { mediaRouter } from "./admin/media";
import { messagesRouter } from "./admin/messages";
import { notificationsRouter } from "./admin/notifications";
import { profileRouter } from "./admin/profile";
import { projectsRouter } from "./admin/projects";
import { skillsRouter } from "./admin/skills";
import { trafficRouter } from "./admin/traffic";

// Domain routers are merged into one router so procedure names (portfolio.*) stay unchanged.
// mergeRouters throws on duplicate procedure names.
export const adminRouter = mergeRouters(
  auditRouter, backupRouter, blogRouter, certificatesRouter, experiencesRouter, mediaRouter,
  messagesRouter, notificationsRouter, profileRouter, projectsRouter, skillsRouter, trafficRouter,
);
