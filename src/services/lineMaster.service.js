import { PrismaClient } from "@prisma/client";
import { NoRecordFound } from "../configs/Responses.js";
import { withChildRecordFlag } from './childRecords.js';

const prisma = new PrismaClient();

async function get(req) {
  const { companyId } = req.query;
  const data = await prisma.lineMaster.findMany({

    include: {
      Company: true,
    },
  });
  return { statusCode: 0, data: await withChildRecordFlag(data, prisma.lineMaster, ["Allocation", "InchargeLineListMaster", "AqlInspection", "SAqlInspection", "InlineQualityReport"]) };
}

// A line is referenced by allocations, incharge/line lists and AQL inspections. Returns the
// "cannot delete" message when it is in use, otherwise null.
async function deleteBlockMessage(id) {
  const lineMasterId = parseInt(id);
  const where = { where: { lineMasterId } };
  const [allocation, incharge, aql, sAql] = await Promise.all([
    prisma.allocation.count(where),
    prisma.inchargeLineListMaster.count(where),
    prisma.aqlInspection.count(where),
    prisma.sAqlInspection.count(where),
  ]);
  const used = [];
  if (allocation) used.push(`Allocation (${allocation})`);
  if (incharge) used.push(`Incharge Line List (${incharge})`);
  if (aql) used.push(`AQL Inspection (${aql})`);
  if (sAql) used.push(`Sample AQL Inspection (${sAql})`);
  if (!used.length) return null;
  return `Cannot delete this Line Master because it is currently associated with ${used.join(", ")}.`;
}

async function getOne(id) {
  const data = await prisma.lineMaster.findUnique({
    where: {
      id: parseInt(id),
    },
    include: {
      Company: true,
      _count: { select: { MachineMaster: true } },
    },
  });
  if (!data) return NoRecordFound("Line Master");
  const { _count, ...line } = data;
  return { statusCode: 0, data: { ...line, machineCount: _count.MachineMaster } };
}

async function getSearch(req) {
  const { companyId } = req.query;
  const { searchKey } = req.params;

  const data = await prisma.lineMaster.findMany({
    where: {
      companyId: companyId ? parseInt(companyId) : undefined,
      OR: [
        {
          lineNo: {
            contains: searchKey,
            mode: "insensitive",
          },
        },
        {
          lineName: {
            contains: searchKey,
            mode: "insensitive",
          },
        },
        {
          code: {
            contains: searchKey,
            mode: "insensitive",
          },
        },
      ],
    },
    select: {
      id: true,
      lineNo: true,
      lineName: true,
      code: true,
      sewingMachineQty: true,
      helperQty: true,
      OperationQty: true,
      Company: {
        select: {
          name: true,
        },
      },
    },
  });

  return { statusCode: 0, data: await withChildRecordFlag(data, prisma.lineMaster, ["Allocation", "InchargeLineListMaster", "AqlInspection", "SAqlInspection", "InlineQualityReport"]) };
}
// Same response shape as the other masters: { statusCode: 1, message } on a validation failure.
const fail = (message) => ({ statusCode: 1, message });

async function create(body) {
  const {
    lineNo,
    lineName,
    code,
    sewingMachineQty,
    empId,
    branchId,
    helperQty,
    operatorQty,
    companyId,
    active
  } = body;

  const cleanCode = String(code ?? "").trim();
  if (!cleanCode) return fail("Code is required");

  const data = await prisma.lineMaster.create({
    data: {
      lineNo,
      lineName,
      code: cleanCode,
      sewingMachineQty,
      helperQty,
      OperationQty: operatorQty,
      active,
      Branch: branchId ? { connect: { id: parseInt(branchId) } } : undefined,
      Company: companyId
        ? { connect: { id: parseInt(companyId) } }
        : undefined,
      Employee: empId
        ? { connect: { id: parseInt(empId) } }
        : undefined
    }
  });

  return { statusCode: 0, data };
}


// "" (cleared on the form) removes the saved link; a missing value leaves it as it is.
const optionalLink = (value, savedId) => {
  if (value) return { connect: { id: parseInt(value) } };
  return value === "" && savedId ? { disconnect: true } : undefined;
};

async function update(id, body) {
  const {
    lineNo,
    lineName,
    code,
    sewingMachineQty,
    branchId,
    helperQty,
    operatorQty,
    companyId,
    empId,
    active,
  } = body;

  const dataFound = await prisma.lineMaster.findUnique({
    where: { id: parseInt(id) },
  });

  if (!dataFound) return NoRecordFound("Line Master");

  const cleanCode = String(code ?? "").trim();
  if (!cleanCode) return fail("Code is required");

  const data = await prisma.lineMaster.update({
    where: { id: parseInt(id) },
    data: {
      lineNo,
      lineName,
      code: cleanCode,
      sewingMachineQty,
      helperQty,
      OperationQty: operatorQty,
      active,
      Branch: optionalLink(branchId, dataFound.branchId),
      Company: companyId ? { connect: { id: parseInt(companyId) } } : undefined,
      Employee: optionalLink(empId, dataFound.empId),
    },
  });

  return { statusCode: 0, data };
}

async function remove(id) {
  const machines = await prisma.machineMaster.count({ where: { lineId: parseInt(id) } });
  if (machines > 0) {
    return fail(`Cannot delete: ${machines} machine${machines > 1 ? "s are" : " is"} on this line`);
  }
  const reports = await prisma.inlineQualityReport.count({ where: { lineId: parseInt(id) } });
  if (reports > 0) {
    return fail(`Cannot delete: this line is used in ${reports} Inline Quality 7 Point Report${reports > 1 ? "s" : ""}`);
  }
  const data = await prisma.lineMaster.delete({
    where: {
      id: parseInt(id),
    },
  });

  return { statusCode: 0, data };
}

export { get, getOne, getSearch, create, update, remove };
