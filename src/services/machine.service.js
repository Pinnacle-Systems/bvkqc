import { PrismaClient } from '@prisma/client'
import { NoRecordFound } from '../configs/Responses.js';
import { withChildRecordFlag } from './childRecords.js';

const prisma = new PrismaClient()

const toCompanyId = (value) => {
    const n = parseInt(value);
    return Number.isNaN(n) ? undefined : n;
}

// Same response shape as the other masters: { statusCode: 0, data } / { statusCode: 1, message }
const fail = (message) => ({ statusCode: 1, message });

// Line shown next to each machine in lists and pickers.
const withLine = { Line: { select: { id: true, lineNo: true, lineName: true } } };

// The line must exist; returns its id, or a fail() response.
async function checkLine(lineId) {
    const id = toCompanyId(lineId);
    if (id === undefined) return { error: fail("Line is required") };
    const line = await prisma.lineMaster.findUnique({ where: { id }, select: { id: true } });
    if (!line) return { error: fail("Line Record Not Found") };
    return { id };
}

async function get(req) {
    const { companyId, active, lineId } = req.query
    const data = await prisma.machineMaster.findMany({
        where: {
            companyId: toCompanyId(companyId),
            active: active ? active === "true" : undefined,
            lineId: toCompanyId(lineId),
        },
        include: withLine,
        orderBy: { id: "asc" },
    });
    return { statusCode: 0, data: await withChildRecordFlag(data, prisma.machineMaster, ["MachineOilLeakage", "InlineQualityReportRow"]) };
}

async function getOne(id) {
    const data = await prisma.machineMaster.findUnique({
        where: { id: parseInt(id) },
        include: withLine,
    })
    if (!data) return NoRecordFound("Machine");
    return { statusCode: 0, data };
}

async function getSearch(req) {
    const { searchKey } = req.params
    const { companyId, active, lineId } = req.query
    const data = await prisma.machineMaster.findMany({
        where: {
            companyId: toCompanyId(companyId),
            active: active ? active === "true" : undefined,
            lineId: toCompanyId(lineId),
            OR: [
                { name: { contains: searchKey } },
                { code: { contains: searchKey } },
            ],
        },
        include: withLine,
        orderBy: { id: "asc" },
    })
    return { statusCode: 0, data: await withChildRecordFlag(data, prisma.machineMaster, ["MachineOilLeakage", "InlineQualityReportRow"]) };
}

async function create(body) {
    const { name, code, active, companyId, lineId } = body
    const cleanName = String(name ?? "").trim();
    const cleanCode = String(code ?? "").trim();
    const company = toCompanyId(companyId);

    if (!cleanName || !cleanCode) return fail("Name and Code are required");
    if (company === undefined) return fail("Company is required");
    const line = await checkLine(lineId);
    if (line.error) return line.error;

    const duplicate = await prisma.machineMaster.findFirst({
        where: { companyId: company, code: cleanCode },
    })
    if (duplicate) return fail("CODE Already exists");

    const data = await prisma.machineMaster.create({
        data: {
            name: cleanName,
            code: cleanCode,
            active: active === undefined ? true : Boolean(active),
            companyId: company,
            lineId: line.id,
        }
    })
    return { statusCode: 0, data };
}

async function update(id, body) {
    const { name, code, active, lineId } = body
    const dataFound = await prisma.machineMaster.findUnique({
        where: { id: parseInt(id) }
    })
    if (!dataFound) return NoRecordFound("Machine");

    const cleanName = String(name ?? "").trim();
    const cleanCode = String(code ?? "").trim();
    if (!cleanName || !cleanCode) return fail("Name and Code are required");
    const line = await checkLine(lineId);
    if (line.error) return line.error;

    // Duplicate check ignores the record being edited.
    const duplicate = await prisma.machineMaster.findFirst({
        where: {
            companyId: dataFound.companyId,
            code: cleanCode,
            NOT: { id: dataFound.id },
        },
    })
    if (duplicate) return fail("CODE Already exists");

    const data = await prisma.machineMaster.update({
        where: { id: parseInt(id) },
        data: {
            name: cleanName,
            code: cleanCode,
            active: active === undefined ? dataFound.active : Boolean(active),
            lineId: line.id,
        },
    })
    return { statusCode: 0, data };
}

async function remove(id) {
    // Entries keep their machine; editing a machine stays allowed, deleting it does not.
    const entries = await prisma.machineOilLeakage.count({ where: { machineId: parseInt(id) } });
    if (entries > 0) return fail("Cannot delete: this machine has oil leakage entries");
    const reports = await prisma.inlineQualityReportRow.count({ where: { machineId: parseInt(id) } });
    if (reports > 0) return fail("Cannot delete: this machine is used in an Inline Quality 7 Point Report");
    const data = await prisma.machineMaster.delete({
        where: { id: parseInt(id) },
    })
    return { statusCode: 0, data };
}

export {
    get,
    getOne,
    getSearch,
    create,
    update,
    remove
}
