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

// A process is referenced by the rows of Inline Quality 7 Point Reports (as the operation).
// When another table starts pointing at Process, add its relation name to the lists below
// and to the delete guard in remove(), as Machine Master does.
const CHILD_RELATIONS = ["InlineQualityReportRow"];

async function get(req) {
    const { companyId, active } = req.query
    const data = await prisma.process.findMany({
        where: {
            companyId: toCompanyId(companyId),
            active: active ? active === "true" : undefined,
        },
        orderBy: { id: "asc" },
    });
    return { statusCode: 0, data: await withChildRecordFlag(data, prisma.process, CHILD_RELATIONS) };
}

async function getOne(id) {
    const data = await prisma.process.findUnique({
        where: { id: parseInt(id) },
    })
    if (!data) return NoRecordFound("Process");
    // Editing stays allowed for a process in use; deleting is blocked by the list flag and remove().
    return { statusCode: 0, data: { ...data, childRecord: 0 } };
}

async function getSearch(req) {
    const { searchKey } = req.params
    const { companyId, active } = req.query
    const data = await prisma.process.findMany({
        where: {
            companyId: toCompanyId(companyId),
            active: active ? active === "true" : undefined,
            OR: [
                { name: { contains: searchKey } },
                { code: { contains: searchKey } },
            ],
        },
        orderBy: { id: "asc" },
    })
    return { statusCode: 0, data: await withChildRecordFlag(data, prisma.process, CHILD_RELATIONS) };
}

async function create(body) {
    const { name, code, active, companyId } = body
    const cleanName = String(name ?? "").trim();
    const cleanCode = String(code ?? "").trim();
    const company = toCompanyId(companyId);

    if (!cleanName || !cleanCode) return fail("Name and Code are required");
    if (company === undefined) return fail("Company is required");

    const duplicate = await prisma.process.findFirst({
        where: { companyId: company, code: cleanCode },
    })
    if (duplicate) return fail("CODE Already exists");

    const data = await prisma.process.create({
        data: {
            name: cleanName,
            code: cleanCode,
            active: active === undefined ? true : Boolean(active),
            companyId: company,
        }
    })
    return { statusCode: 0, data };
}

async function update(id, body) {
    const { name, code, active } = body
    const dataFound = await prisma.process.findUnique({
        where: { id: parseInt(id) }
    })
    if (!dataFound) return NoRecordFound("Process");

    const cleanName = String(name ?? "").trim();
    const cleanCode = String(code ?? "").trim();
    if (!cleanName || !cleanCode) return fail("Name and Code are required");

    // Duplicate check ignores the record being edited.
    const duplicate = await prisma.process.findFirst({
        where: {
            companyId: dataFound.companyId,
            code: cleanCode,
            NOT: { id: dataFound.id },
        },
    })
    if (duplicate) return fail("CODE Already exists");

    const data = await prisma.process.update({
        where: { id: parseInt(id) },
        data: {
            name: cleanName,
            code: cleanCode,
            active: active === undefined ? dataFound.active : Boolean(active),
        },
    })
    return { statusCode: 0, data };
}

async function remove(id) {
    const reports = await prisma.inlineQualityReportRow.count({ where: { operationId: parseInt(id) } });
    if (reports > 0) return fail("Cannot delete: this process is used in an Inline Quality 7 Point Report");
    const data = await prisma.process.delete({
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
