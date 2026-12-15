import { PrismaClient } from '@prisma/client'
import { NoRecordFound } from '../configs/Responses.js';
import { withChildRecordFlag } from './childRecords.js';

const prisma = new PrismaClient()

// Currency master service. The controller and the client API (GET /currency) already existed;
// this service and its route were missing, so the Currency dropdowns had nothing to load.

const toActive = (active) =>
    active === undefined || active === "" ? undefined : (active === true || active === "true");

async function get(req) {
    const { companyId, active } = req.query
    const data = await prisma.currency.findMany({
        where: {
            companyId: companyId ? parseInt(companyId) : undefined,
            active: toActive(active),
        },
        orderBy: { id: "asc" },
    });
    return { statusCode: 0, data: await withChildRecordFlag(data, prisma.currency, ["Party"]) };
}

async function getOne(id) {
    const childRecord = 0;
    const data = await prisma.currency.findUnique({
        where: { id: parseInt(id) }
    })
    if (!data) return NoRecordFound("currency");
    return { statusCode: 0, data: { ...data, ...{ childRecord } } };
}

async function getSearch(req) {
    const { searchKey } = req.params
    const { companyId, active } = req.query
    const data = await prisma.currency.findMany({
        where: {
            companyId: companyId ? parseInt(companyId) : undefined,
            active: toActive(active),
            OR: [
                { name: { contains: searchKey } },
                { code: { contains: searchKey } },
            ],
        }
    })
    return { statusCode: 0, data: await withChildRecordFlag(data, prisma.currency, ["Party"]) };
}

async function create(body) {
    const { name, code, companyId, active } = await body
    const data = await prisma.currency.create({
        data: { name, code, companyId: companyId ? parseInt(companyId) : undefined, active: active ?? true }
    })
    return { statusCode: 0, data };
}

async function update(id, body) {
    const { name, code, active } = await body
    const dataFound = await prisma.currency.findUnique({ where: { id: parseInt(id) } })
    if (!dataFound) return NoRecordFound("currency");
    const data = await prisma.currency.update({
        where: { id: parseInt(id) },
        data: { name, code, active },
    })
    return { statusCode: 0, data };
}

async function remove(id) {
    const data = await prisma.currency.delete({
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
