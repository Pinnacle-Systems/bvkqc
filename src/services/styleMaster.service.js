import { PrismaClient } from '@prisma/client'
import { NoRecordFound } from '../configs/Responses.js';

const prisma = new PrismaClient()

// Style Master service (client: STYLE_API = "style", Basic/components/StyleMaster).
// The QC reports store the chosen styleNo as text, so a style can be renamed or deleted
// without touching saved reports.

const toActive = (active) =>
    active === undefined || active === "" ? undefined : (active === true || active === "true");

const toCompanyId = (companyId) => (companyId ? parseInt(companyId) : undefined);

const trimOrNull = (value) =>
    value === undefined || value === null || String(value).trim() === "" ? null : String(value).trim();

// Validates and cleans the editable fields. Returns { error } or { fields }.
async function cleanFields(body, { companyId, excludeId } = {}) {
    const styleNo = String(body?.styleNo ?? "").trim();
    if (!styleNo) return { error: "Style No is required" };

    // Same style no in the same company is a duplicate (MySQL default collation compares case-insensitively).
    const duplicate = await prisma.style.findFirst({
        where: {
            styleNo,
            companyId: companyId ?? null,
            id: excludeId ? { not: excludeId } : undefined,
        },
        select: { id: true },
    });
    if (duplicate) return { error: "Style No already exists" };

    return {
        fields: {
            styleNo,
            description: trimOrNull(body?.description),
            active: body?.active ?? true,
        },
    };
}

async function get(req) {
    const { companyId, active } = req.query
    const data = await prisma.style.findMany({
        where: { companyId: toCompanyId(companyId), active: toActive(active) },
        orderBy: { id: "asc" },
    });
    return { statusCode: 0, data };
}

async function getOne(id) {
    const data = await prisma.style.findUnique({ where: { id: parseInt(id) } })
    if (!data) return NoRecordFound("style");
    return { statusCode: 0, data: { ...data, childRecord: 0 } };
}

async function getSearch(req) {
    const { searchKey } = req.params
    const { companyId, active } = req.query
    const data = await prisma.style.findMany({
        where: {
            companyId: toCompanyId(companyId),
            active: toActive(active),
            OR: [
                { styleNo: { contains: searchKey } },
                { description: { contains: searchKey } },
            ],
        },
        orderBy: { id: "asc" },
    })
    return { statusCode: 0, data };
}

async function create(body) {
    const companyId = toCompanyId(body?.companyId);
    const { error, fields } = await cleanFields(body, { companyId });
    if (error) return { statusCode: 1, message: error };
    const data = await prisma.style.create({ data: { ...fields, companyId } })
    return { statusCode: 0, data };
}

async function update(id, body) {
    const dataFound = await prisma.style.findUnique({ where: { id: parseInt(id) } })
    if (!dataFound) return NoRecordFound("style");
    const { error, fields } = await cleanFields(body, { companyId: dataFound.companyId, excludeId: dataFound.id });
    if (error) return { statusCode: 1, message: error };
    const data = await prisma.style.update({
        where: { id: parseInt(id) },
        data: fields,
    })
    return { statusCode: 0, data };
}

async function remove(id) {
    const data = await prisma.style.delete({ where: { id: parseInt(id) } })
    return { statusCode: 0, data };
}

export {
    get,
    getOne,
    getSearch,
    create,
    update,
    remove,
}
