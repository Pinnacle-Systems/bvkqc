import { PrismaClient } from '@prisma/client'
import { NoRecordFound } from '../configs/Responses.js';

const prisma = new PrismaClient()

// Color Master service (client: COLOR_API = "color", Basic/components/ColorMaster).

const HEX_PATTERN = /^#[0-9A-F]{6}$/;

const toActive = (active) =>
    active === undefined || active === "" ? undefined : (active === true || active === "true");

const toCompanyId = (companyId) => (companyId ? parseInt(companyId) : undefined);

// Empty -> null; otherwise upper-case "#RRGGBB". Returns undefined when the value is not a valid hex.
const normaliseHex = (hex) => {
    if (hex === undefined || hex === null || String(hex).trim() === "") return null;
    const value = String(hex).trim().toUpperCase();
    return HEX_PATTERN.test(value) ? value : undefined;
};

const trimOrNull = (value) => (value === undefined || value === null || String(value).trim() === "" ? null : String(value).trim());

// Validates and cleans the editable fields. Returns { error } or { fields }.
async function cleanFields(body, { companyId, excludeId } = {}) {
    const name = String(body?.name ?? "").trim();
    if (!name) return { error: "Color name is required" };

    const hex = normaliseHex(body?.hex);
    if (hex === undefined) return { error: "Hex code must be in #RRGGBB format" };

    // Same name in the same company is a duplicate (MySQL default collation compares case-insensitively).
    const duplicate = await prisma.color.findFirst({
        where: {
            name,
            companyId: companyId ?? null,
            id: excludeId ? { not: excludeId } : undefined,
        },
        select: { id: true },
    });
    if (duplicate) return { error: "Color name already exists" };

    return {
        fields: {
            name,
            pantone: trimOrNull(body?.pantone),
            hex,
            isGrey: Boolean(body?.isGrey),
            active: body?.active ?? true,
        },
    };
}

async function get(req) {
    const { companyId, active } = req.query
    const data = await prisma.color.findMany({
        where: { companyId: toCompanyId(companyId), active: toActive(active) },
        orderBy: { id: "asc" },
    });
    return { statusCode: 0, data };
}

async function getOne(id) {
    const data = await prisma.color.findUnique({ where: { id: parseInt(id) } })
    if (!data) return NoRecordFound("color");
    return { statusCode: 0, data: { ...data, childRecord: 0 } };
}

async function getSearch(req) {
    const { searchKey } = req.params
    const { companyId, active } = req.query
    const data = await prisma.color.findMany({
        where: {
            companyId: toCompanyId(companyId),
            active: toActive(active),
            OR: [
                { name: { contains: searchKey } },
                { pantone: { contains: searchKey } },
                { hex: { contains: searchKey } },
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
    const data = await prisma.color.create({ data: { ...fields, companyId } })
    return { statusCode: 0, data };
}

async function update(id, body) {
    const dataFound = await prisma.color.findUnique({ where: { id: parseInt(id) } })
    if (!dataFound) return NoRecordFound("color");
    const { error, fields } = await cleanFields(body, { companyId: dataFound.companyId, excludeId: dataFound.id });
    if (error) return { statusCode: 1, message: error };
    const data = await prisma.color.update({
        where: { id: parseInt(id) },
        data: fields,
    })
    return { statusCode: 0, data };
}

async function remove(id) {
    const data = await prisma.color.delete({ where: { id: parseInt(id) } })
    return { statusCode: 0, data };
}

export {
    get,
    getOne,
    getSearch,
    create,
    update,
    remove,
    normaliseHex,
}
