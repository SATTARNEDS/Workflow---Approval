import type { Request, Response } from "express";
import multer from "multer";
import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { prisma } from "../../lib/prisma.js";

const uploadDir = path.resolve(process.cwd(), "instance/uploads");
const allowedMimeTypes = new Set(["application/pdf", "image/png", "image/jpeg", "image/webp"]);
const maxFileSizeBytes = Number(process.env.MAX_UPLOAD_BYTES ?? 8 * 1024 * 1024);

const storage = multer.diskStorage({
  destination(_req, _file, callback) {
    fs.mkdirSync(uploadDir, { recursive: true });
    callback(null, uploadDir);
  },
  filename(_req, file, callback) {
    const extension = path.extname(file.originalname).toLowerCase();
    callback(null, `${randomUUID()}${extension}`);
  }
});

export const uploadAttachmentMiddleware = multer({
  storage,
  limits: {
    files: 1,
    fileSize: maxFileSizeBytes
  },
  fileFilter(_req, file, callback) {
    if (!allowedMimeTypes.has(file.mimetype)) {
      callback(new Error("File type is not allowed."));
      return;
    }

    callback(null, true);
  }
}).single("file");

export async function uploadDocumentAttachment(req: Request, res: Response): Promise<void> {
  if (!req.user) {
    res.status(401).json({ message: "Unauthorized." });
    return;
  }

  const documentId = req.params.documentId;
  if (!documentId) {
    res.status(400).json({ message: "Missing document id." });
    return;
  }

  if (!req.file) {
    res.status(400).json({ message: "Missing attachment file." });
    return;
  }

  const document = await prisma.document.findUnique({ where: { id: documentId } });
  if (!document) {
    res.status(404).json({ message: "Document not found." });
    return;
  }

  if (document.requesterId !== req.user.id && req.user.role !== "ADMIN") {
    res.status(403).json({ message: "Only the requester or admin can upload attachments." });
    return;
  }

  if (document.status !== "DRAFT") {
    res.status(409).json({ message: "Attachments can be changed only while the document is draft." });
    return;
  }

  const attachment = await prisma.$transaction(async (tx) => {
    const createdAttachment = await tx.documentAttachment.create({
      data: {
        documentId,
        fileName: req.file?.originalname ?? "attachment",
        storagePath: req.file?.path ?? "",
        mimeType: req.file?.mimetype ?? "application/octet-stream",
        sizeBytes: req.file?.size ?? 0,
        uploadedBy: req.user?.id ?? "",
        updatedBy: req.user?.id
      }
    });

    await tx.auditLog.create({
      data: {
        documentId,
        actorId: req.user?.id ?? "",
        action: "ATTACHMENT_UPLOADED",
        fromStatus: document.status,
        toStatus: document.status,
        updatedBy: req.user?.id,
        metadata: {
          attachmentId: createdAttachment.id,
          fileName: createdAttachment.fileName,
          mimeType: createdAttachment.mimeType,
          sizeBytes: createdAttachment.sizeBytes
        }
      }
    });

    return createdAttachment;
  });

  res.status(201).json({ data: attachment });
}
