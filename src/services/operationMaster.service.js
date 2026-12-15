import { PrismaClient } from "@prisma/client";
import { NoRecordFound } from "../configs/Responses.js";
import { withChildRecordFlag } from './childRecords.js';

const prisma = new PrismaClient();

// Same response shape as the other masters: { statusCode: 0, data } / { statusCode: 1, message }
const fail = (message) => ({ statusCode: 1, message });

async function get(req) {
  try {
    const { active } = req.query;
    const data = await prisma.operation.findMany({
      where: { active: active ? active === "true" : undefined },
      orderBy: { id: "asc" },
    });
    return { statusCode: 0, data: await withChildRecordFlag(data, prisma.operation, ["SSampleMeasurement"]) };
  } catch (error) {
    console.error("Error fetching operations:", error);
    return { statusCode: 1, message: "Failed to fetch operations" };
  }
}

// An operation is referenced by Sample Measurements. Returns the "cannot delete" message when it is in
// use, otherwise null.
async function deleteBlockMessage(id) {
  const count = await prisma.sSampleMeasurement.count({
    where: { operationId: parseInt(id) },
  });
  if (!count) return null;
  return `Cannot delete this Operation Master because it is currently associated with Sample Measurement (${count} record${count > 1 ? "s" : ""}).`;
}

async function getOne(id) {
  const data = await prisma.operation.findUnique({
    where: { id: parseInt(id) },
  });
  if (!data) return NoRecordFound("Operation");
  return { statusCode: 0, data: { ...data, deleteBlockMessage: await deleteBlockMessage(id) } };
}

async function getSearch(req) {
  const { searchKey } = req.params;
  const { active } = req.query;
  const data = await prisma.operation.findMany({
    where: {
      active: active ? active === "true" : undefined,
      OR: [
        { name: { contains: searchKey } },
        { code: { contains: searchKey } },
      ],
    },
    orderBy: { id: "asc" },
  });
  return { statusCode: 0, data: await withChildRecordFlag(data, prisma.operation, ["SSampleMeasurement"]) };
}

async function create(body) {
  // Single record from the Operation Master form: { name, code, active }
  if (!Array.isArray(body?.operations)) {
    const name = String(body?.name ?? "").trim();
    const code = String(body?.code ?? "").trim();
    if (!name || !code) return fail("Name and Code are required");
    const data = await prisma.operation.create({
      data: {
        name,
        code,
        active: body.active === undefined ? true : Boolean(body.active),
      },
    });
    return { statusCode: 0, data };
  }

  // Bulk import from Excel (existing behaviour)
  try {
    console.log(body, "body");

    const operationsArray = Array.isArray(body.operations)
      ? body.operations
      : [];

    const operations = operationsArray.map((item) => ({
      name: item.data[0],
      reference: item.reference,
      active: true,
    }));

    const data = await prisma.operation.createMany({
      data: operations,
      skipDuplicates: true,
    });

    return { statusCode: 0, data };
  } catch (error) {
    console.error(error);
    return { statusCode: 1, message: "Error creating operations" };
  }
}

async function update(id, body) {
  const dataFound = await prisma.operation.findUnique({
    where: { id: parseInt(id) },
  });
  if (!dataFound) return NoRecordFound("Operation");

  const name = String(body?.name ?? "").trim();
  const code = String(body?.code ?? "").trim();
  if (!name || !code) return fail("Name and Code are required");

  const data = await prisma.operation.update({
    where: { id: parseInt(id) },
    data: {
      name,
      code,
      active:
        body.active === undefined ? dataFound.active : Boolean(body.active),
    },
  });
  return { statusCode: 0, data };
}

// Deletes one operation. With byReference=true it deletes every operation that
// shares the record's reference (used by the Excel import report).
async function remove(operationId, byReference = false) {
  try {
    const operation = await prisma.operation.findUnique({
      where: { id: parseInt(operationId) },
    });
    if (!operation) return NoRecordFound("Operation");

    if (byReference && operation.reference) {
      const deleted = await prisma.operation.deleteMany({
        where: { reference: operation.reference },
      });
      return { statusCode: 0, deleted };
    }

    const blocked = await deleteBlockMessage(operation.id);
    if (blocked) return fail(blocked);

    const data = await prisma.operation.delete({
      where: { id: operation.id },
    });
    return { statusCode: 0, data };
  } catch (error) {
    console.error(error);
    if (error.code === "P2003") return fail("Child record Exists");
    return { statusCode: 2, message: "Error deleting operations", error };
  }
}

export { get, getOne, getSearch, create, update, remove };
