import { PrismaClient } from '@prisma/client'
import { NoRecordFound } from '../configs/Responses.js';
import { withChildRecordFlag } from './childRecords.js';

const prisma = new PrismaClient()

// Defect groups are shared across companies, like Defect itself.
// Same response shape as the other masters: { statusCode: 0, data } / { statusCode: 1, message }
const fail = (message) => ({ statusCode: 1, message });

const toActive = (value) => (value === undefined || value === "" ? undefined : value === "true" || value === true);

async function get(req) {
    const { active } = req.query
    const data = await prisma.defectGroup.findMany({
        where: { active: toActive(active) },
        orderBy: { id: "asc" },
    });
    return { statusCode: 0, data: await withChildRecordFlag(data, prisma.defectGroup, ["Defect"]) };
}

async function getOne(id) {
    const data = await prisma.defectGroup.findUnique({
        where: { id: parseInt(id) }
    })
    if (!data) return NoRecordFound("Defect Group");
    // Defects linked to this group; the UI blocks delete when this is > 0.
    const childRecord = await prisma.defect.count({ where: { defectGroupId: data.id } });
    return { statusCode: 0, data: { ...data, childRecord } };
}

async function getSearch(req) {
    const { searchKey } = req.params
    const { active } = req.query
    const data = await prisma.defectGroup.findMany({
        where: {
            active: toActive(active),
            OR: [
                { name: { contains: searchKey } },
                { code: { contains: searchKey } },
            ],
        },
        orderBy: { id: "asc" },
    })
    return { statusCode: 0, data: await withChildRecordFlag(data, prisma.defectGroup, ["Defect"]) };
}

// Name and code must each be unique; `excludeId` skips the record being edited.
async function findDuplicate(name, code, excludeId) {
    const notSelf = excludeId ? { NOT: { id: excludeId } } : {};
    if (await prisma.defectGroup.findFirst({ where: { name, ...notSelf } })) {
        return "Group Name Already exists";
    }
    if (await prisma.defectGroup.findFirst({ where: { code, ...notSelf } })) {
        return "CODE Already exists";
    }
    return null;
}

async function create(body) {
    const { name, code, active } = body
    const cleanName = String(name ?? "").trim();
    const cleanCode = String(code ?? "").trim();
    if (!cleanName || !cleanCode) return fail("Name and Code are required");

    const duplicate = await findDuplicate(cleanName, cleanCode);
    if (duplicate) return fail(duplicate);

    const data = await prisma.defectGroup.create({
        data: {
            name: cleanName,
            code: cleanCode,
            active: active === undefined ? true : Boolean(active),
        }
    })
    return { statusCode: 0, data };
}

async function update(id, body) {
    const { name, code, active } = body
    const dataFound = await prisma.defectGroup.findUnique({
        where: { id: parseInt(id) }
    })
    if (!dataFound) return NoRecordFound("Defect Group");

    const cleanName = String(name ?? "").trim();
    const cleanCode = String(code ?? "").trim();
    if (!cleanName || !cleanCode) return fail("Name and Code are required");

    const duplicate = await findDuplicate(cleanName, cleanCode, dataFound.id);
    if (duplicate) return fail(duplicate);

    const data = await prisma.defectGroup.update({
        where: { id: dataFound.id },
        data: {
            name: cleanName,
            code: cleanCode,
            active: active === undefined ? dataFound.active : Boolean(active),
        },
    })
    return { statusCode: 0, data };
}

async function remove(id) {
    const childRecord = await prisma.defect.count({ where: { defectGroupId: parseInt(id) } });
    if (childRecord > 0) return fail("Cannot delete - defects exist under this group");

    const data = await prisma.defectGroup.delete({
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
