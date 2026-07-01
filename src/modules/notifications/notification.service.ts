import type { Prisma, PrismaClient } from "@prisma/client";
import nodemailer from "nodemailer";

type QueueEmailInput = {
  documentId: string;
  recipientId: string;
  subject: string;
  body: string;
  actorId: string;
};

export class NotificationService {
  constructor(private readonly db: PrismaClient | Prisma.TransactionClient) {}

  async queueEmail(input: QueueEmailInput): Promise<void> {
    const notification = await this.db.notification.create({
      data: {
        documentId: input.documentId,
        recipientId: input.recipientId,
        channel: "EMAIL",
        subject: input.subject,
        body: input.body,
        updatedBy: input.actorId
      }
    });

    if (!process.env.SMTP_HOST || !process.env.EMAIL_FROM) {
      return;
    }

    try {
      const recipient = await this.db.user.findUnique({
        where: { id: input.recipientId },
        select: { email: true }
      });

      if (!recipient) {
        throw new Error("Notification recipient not found.");
      }

      const transporter = nodemailer.createTransport({
        host: process.env.SMTP_HOST,
        port: Number(process.env.SMTP_PORT ?? 587),
        secure: process.env.SMTP_SECURE === "true",
        auth: process.env.SMTP_USER && process.env.SMTP_PASSWORD
          ? {
              user: process.env.SMTP_USER,
              pass: process.env.SMTP_PASSWORD
            }
          : undefined
      });

      await transporter.sendMail({
        from: process.env.EMAIL_FROM,
        to: recipient.email,
        subject: input.subject,
        text: input.body
      });

      await this.db.notification.update({
        where: { id: notification.id },
        data: {
          status: "SENT",
          sentAt: new Date(),
          updatedBy: input.actorId
        }
      });
    } catch (error) {
      await this.db.notification.update({
        where: { id: notification.id },
        data: {
          status: "FAILED",
          error: error instanceof Error ? error.message : "Unknown email error",
          updatedBy: input.actorId
        }
      });
    }
  }
}
