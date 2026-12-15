import { PrismaClient } from '@prisma/client'
import { withChildRecordFlag } from './childRecords.js';

const prisma = new PrismaClient()

// Branch Type master. Used by the Buyer Master "Add Branch" dropdown and by the Branch Type screen.
//   GET /branchType[?active=true]   GET /branchType/:id   POST /branchType   PUT /branchType/:id   DELETE /branchType/:id

const NOT_FOUND = { statusCode: 1, message: "Branch Type not found" };

const cleanName = (value) => String(value ?? "").trim();
const toActive = (value, fallback) => {
    if (value === undefined || value === null || value === "") return fallback;
    return value === true || value === "true";
};

async function get(req) {
    const { active } = req.query;
    const data = await prisma.branchType.findMany({
        where: { active: active === undefined ? undefined : active === "true" },
        orderBy: { name: "asc" },
    });
    return { statusCode: 0, data: await withChildRecordFlag(data, prisma.branchType, ["Party"]) };
}

async function getOne(id) {
    const data = await prisma.branchType.findUnique({ where: { id: parseInt(id) } });
    if (!data) return NOT_FOUND;
    // childRecord > 0 locks the record in the UI (same convention as the other masters)
    const childRecord = await prisma.party.count({ where: { branchTypeId: data.id } });
    return { statusCode: 0, data: { ...data, childRecord } };
}

async function create(body) {
    const name = cleanName(body?.name);
    if (!name) return { statusCode: 1, message: "Branch Type name is required" };

    const exists = await prisma.branchType.findFirst({ where: { name } });
    if (exists) return { statusCode: 1, message: "Branch Type already exists" };

    const data = await prisma.branchType.create({
        data: { name, active: toActive(body?.active, true) },
    });
    return { statusCode: 0, data };
}

async function update(id, body) {
    const typeId = parseInt(id);
    const found = await prisma.branchType.findUnique({ where: { id: typeId } });
    if (!found) return NOT_FOUND;

    const name = cleanName(body?.name);
    if (!name) return { statusCode: 1, message: "Branch Type name is required" };

    const duplicate = await prisma.branchType.findFirst({
        where: { name, NOT: { id: typeId } },
    });
    if (duplicate) return { statusCode: 1, message: "Branch Type already exists" };

    const data = await prisma.branchType.update({
        where: { id: typeId },
        data: { name, active: toActive(body?.active, found.active) },
    });
    return { statusCode: 0, data };
}

async function remove(id) {
    const typeId = parseInt(id);
    const found = await prisma.branchType.findUnique({ where: { id: typeId } });
    if (!found) return NOT_FOUND;

    const used = await prisma.party.count({ where: { branchTypeId: typeId } });
    if (used > 0) {
        return { statusCode: 1, message: "Cannot delete - this Branch Type is used by a party" };
    }
    const data = await prisma.branchType.delete({ where: { id: typeId } });
    return { statusCode: 0, data };
}

export { get, getOne, create, update, remove };
