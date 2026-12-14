import { PrismaClient } from '@prisma/client'
import { NoRecordFound } from '../configs/Responses.js';

const prisma = new PrismaClient()

// Same response shape as the other masters: { statusCode: 1, message } on a validation failure.
const fail = (message) => ({ statusCode: 1, message });

const toActive = (value) => (value === undefined || value === "" ? undefined : value === "true" || value === true);

const toGroupId = (value) => {
    const n = parseInt(value);
    return Number.isNaN(n) ? undefined : n;
}

// Every defect list carries its group, so forms can show defects grouped.
const includeGroup = { DefectGroup: { select: { id: true, name: true, code: true, active: true } } };

async function get(req) {
    const { active, defectGroupId } = req.query

    const data = await prisma.defect.findMany({
        where: {
            active: toActive(active),
            defectGroupId: toGroupId(defectGroupId),
        },
        include: includeGroup,
        orderBy: { id: "asc" },
    });
    return { statusCode: 0, data };
}


async function getOne(id) {
    const data = await prisma.defect.findUnique({
        where: {
            id: parseInt(id)
        },
        include: includeGroup,
    })
    if (!data) return NoRecordFound("Defect");
    return { statusCode: 0, data };
}

async function getSearch(req) {
    const { searchKey } = req.params
    const { active, defectGroupId } = req.query
    const data = await prisma.defect.findMany({
        where: {
            active: toActive(active),
            defectGroupId: toGroupId(defectGroupId),
            OR: [
                { name: { contains: searchKey } },
                { code: { contains: searchKey } },
            ],
        },
        include: includeGroup,
        orderBy: { id: "asc" },
    })
    return { statusCode: 0, data: data };
}

// Shared checks for create / update. Returns an error message, or null when valid.
async function validate({ cleanName, cleanCode, groupId }) {
    if (!cleanName || !cleanCode) return "Name and Code are required";
    if (groupId === undefined) return "Defect Group is required";
    const group = await prisma.defectGroup.findUnique({ where: { id: groupId } });
    if (!group) return "Defect Group Record Not Found";
    return null;
}

async function create(body) {
    const { name, code, active, defectGroupId } = body
    const cleanName = String(name ?? "").trim();
    const cleanCode = String(code ?? "").trim();
    const groupId = toGroupId(defectGroupId);

    const error = await validate({ cleanName, cleanCode, groupId });
    if (error) return fail(error);

    const data = await prisma.defect.create(
        {
            data: {
                name: cleanName,
                code: cleanCode,
                active: active === undefined ? true : Boolean(active),
                defectGroupId: groupId,
            }
        }
    )
    return { statusCode: 0, data };
}

async function update(id, body) {
    const { name, code, active, defectGroupId } = body
    const cleanName = String(name ?? "").trim();
    const cleanCode = String(code ?? "").trim();
    const groupId = toGroupId(defectGroupId);

    const dataFound = await prisma.defect.findUnique({
        where: {
            id: parseInt(id)
        }
    })
    if (!dataFound) return NoRecordFound("Defect");

    const error = await validate({ cleanName, cleanCode, groupId });
    if (error) return fail(error);

    const data = await prisma.defect.update({
        where: {
            id: parseInt(id),
        },
        data:
        {
            name: cleanName,
            code: cleanCode,
            active: active === undefined ? dataFound.active : Boolean(active),
            defectGroupId: groupId,
        },
    })
    return { statusCode: 0, data };
};

async function remove(id) {
    const data = await prisma.defect.delete({
        where: {
            id: parseInt(id)
        },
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
