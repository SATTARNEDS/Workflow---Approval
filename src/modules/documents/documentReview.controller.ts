import type { Request, Response } from "express";
import { prisma } from "../../lib/prisma.js";
import { DocumentReviewService } from "./documentReview.service.js";

const reviewService = new DocumentReviewService(prisma);

export async function reviewDocument(req: Request, res: Response): Promise<void> {
  if (!req.user) {
    res.status(401).json({ message: "Unauthorized." });
    return;
  }

  const documentId = req.params.documentId;
  if (!documentId) {
    res.status(400).json({ message: "Missing document id." });
    return;
  }

  const document = await reviewService.review({
    documentId,
    action: req.body.action,
    comment: req.body.comment,
    actor: req.user,
    requestMeta: {
      ipAddress: req.ip,
      userAgent: req.header("user-agent")
    }
  });

  res.status(200).json({ data: document });
}
