import bcrypt from "bcryptjs";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();
const demoPassword = "Demo@12345";

const departments = [
  {
    id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
    name: "Operations",
    code: "OPS"
  },
  {
    id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
    name: "Human Resources",
    code: "HR"
  },
  {
    id: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
    name: "Finance",
    code: "FIN"
  }
];

const seedUsers = [
  {
    id: "11111111-1111-4111-8111-111111111111",
    email: "requester@example.com",
    fullName: "Demo Requester",
    role: "REQUESTER" as const,
    departmentId: departments[0].id
  },
  {
    id: "22222222-2222-4222-8222-222222222222",
    email: "approver.level1@example.com",
    fullName: "Demo Approver Level 1",
    role: "APPROVER" as const,
    departmentId: departments[0].id
  },
  {
    id: "33333333-3333-4333-8333-333333333333",
    email: "approver.level2@example.com",
    fullName: "Demo Approver Level 2",
    role: "APPROVER" as const,
    departmentId: departments[2].id
  },
  {
    id: "44444444-4444-4444-8444-444444444444",
    email: "admin@example.com",
    fullName: "Demo Admin",
    role: "ADMIN" as const,
    departmentId: departments[2].id
  }
];

const workflowTemplates = [
  {
    id: "55555555-5555-4555-8555-555555555555",
    name: "Purchase request up to 10,000",
    documentType: "PURCHASE_REQUEST" as const,
    departmentId: departments[0].id,
    minAmount: 0,
    maxAmount: 10000,
    approverIds: ["22222222-2222-4222-8222-222222222222"]
  },
  {
    id: "66666666-6666-4666-8666-666666666666",
    name: "Purchase request above 10,000",
    documentType: "PURCHASE_REQUEST" as const,
    departmentId: departments[0].id,
    minAmount: 10000.01,
    maxAmount: null,
    approverIds: [
      "22222222-2222-4222-8222-222222222222",
      "33333333-3333-4333-8333-333333333333"
    ]
  },
  {
    id: "77777777-7777-4777-8777-777777777777",
    name: "HR request approval",
    documentType: "HR_REQUEST" as const,
    departmentId: departments[1].id,
    minAmount: null,
    maxAmount: null,
    approverIds: ["44444444-4444-4444-8444-444444444444"]
  }
];

async function main() {
  const passwordHash = await bcrypt.hash(demoPassword, 12);

  for (const department of departments) {
    await prisma.department.upsert({
      where: { id: department.id },
      update: {
        name: department.name,
        code: department.code,
        updatedBy: seedUsers[3].id
      },
      create: {
        ...department,
        updatedBy: seedUsers[3].id
      }
    });
  }

  for (const user of seedUsers) {
    await prisma.user.upsert({
      where: { id: user.id },
      update: {
        email: user.email,
        passwordHash,
        fullName: user.fullName,
        role: user.role,
        departmentId: user.departmentId,
        isActive: true,
        updatedBy: seedUsers[3].id
      },
      create: {
        ...user,
        passwordHash,
        updatedBy: seedUsers[3].id
      }
    });
  }

  for (const template of workflowTemplates) {
    await prisma.workflowTemplate.upsert({
      where: { id: template.id },
      update: {
        name: template.name,
        documentType: template.documentType,
        departmentId: template.departmentId,
        minAmount: template.minAmount,
        maxAmount: template.maxAmount,
        isActive: true,
        updatedBy: seedUsers[3].id,
        steps: {
          deleteMany: {},
          create: template.approverIds.map((approverId, index) => ({
            approverId,
            stepOrder: index + 1,
            updatedBy: seedUsers[3].id
          }))
        }
      },
      create: {
        id: template.id,
        name: template.name,
        documentType: template.documentType,
        departmentId: template.departmentId,
        minAmount: template.minAmount,
        maxAmount: template.maxAmount,
        updatedBy: seedUsers[3].id,
        steps: {
          create: template.approverIds.map((approverId, index) => ({
            approverId,
            stepOrder: index + 1,
            updatedBy: seedUsers[3].id
          }))
        }
      }
    });
  }

  console.log(`Seed complete. Demo password: ${demoPassword}`);
}

main()
  .then(async () => {
    await prisma.$disconnect();
  })
  .catch(async (error) => {
    console.error(error);
    await prisma.$disconnect();
    process.exit(1);
  });
