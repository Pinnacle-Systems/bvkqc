import { PrismaClient } from '@prisma/client'
import { NoRecordFound } from '../configs/Responses.js';

const prisma = new PrismaClient()


async function get(req) {
    const { companyId, active } = req.query

    const data = await prisma.defect.findMany({
        where: {
                active: active ? Boolean(active) : undefined,
        }
    });
    return { statusCode: 0, data };
}


async function getOne(id) {
    // const childRecord = await prisma.state.count({ where: { defectId: parseInt(id) } });
    const data = await prisma.defect.findUnique({
        where: {
            id: parseInt(id)
        }
    })
    if (!data) return NoRecordFound("Defect");
    return { statusCode: 0, data };
}

async function getSearch(req) {
    const { searchKey } = req.params
    const { companyId, active } = req.query
    const data = await prisma.country.findMany({
        where: {
            companyId: companyId ? parseInt(companyId) : undefined,
            active: active ? Boolean(active) : undefined,
            OR: [
                {
                    name: {
                        contains: searchKey,
                    },
                },
                {
                    code: {
                        contains: searchKey,
                    },
                },
            ],
        }
    })
    return { statusCode: 0, data: data };
}

// Same response shape as the other masters: { statusCode: 1, message } on a validation failure.
const fail = (message) => ({ statusCode: 1, message });

async function create(body) {
    console.log(body,"body")
    const { name, code, active } = await body
    const cleanName = String(name ?? "").trim();
    const cleanCode = String(code ?? "").trim();
    if (!cleanName || !cleanCode) return fail("Name and Code are required");
    const data = await prisma.defect.create(
        {
            data: {
                name: cleanName, code: cleanCode, active
            }
        }
    )
    return { statusCode: 0, data };
}

async function update(id, body) {
    const { name, code, active } = await body
    const cleanName = String(name ?? "").trim();
    const cleanCode = String(code ?? "").trim();
    if (!cleanName || !cleanCode) return fail("Name and Code are required");
    const dataFound = await prisma.defect.findUnique({
        where: {
            id: parseInt(id)
        }
    })
    if (!dataFound) return NoRecordFound("Defect");
    const data = await prisma.defect.update({
        where: {
            id: parseInt(id),
        },
        data:
        {
            name: cleanName, code: cleanCode, active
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
