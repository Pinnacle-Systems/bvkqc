import { PrismaClient } from '@prisma/client'
import { NoRecordFound } from '../configs/Responses.js';

const prisma = new PrismaClient()


async function get(req) {
    const { branchId, active} = req.query
    const data = await prisma.employeeCategory.findMany({
        where: {
            active: active ? Boolean(active) : undefined,
            branchId: branchId ? parseInt(branchId) : undefined,
        }
    });
    return { statusCode: 0, data };
}


async function getOne(id) {
    const childRecord = await prisma.employee.count({ where: { employeeCategoryId: parseInt(id) } });
    const data = await prisma.employeeCategory.findUnique({
        where: {
            id: parseInt(id)
        }
    })
    if (!data) return NoRecordFound("Employee Category");
    return { statusCode: 0, data: {...data, ...{childRecord}} };
}

async function getSearch(req) {
    const { branchId, active } = req.query
    const { searchKey } = req.params
    const data = await prisma.employeeCategory.findMany({
        where: {
            branchId: branchId ? parseInt(branchId) : undefined,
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

// A category name (and a non-empty code) may exist only once.
async function findDuplicate(name, code, exceptId) {
    const notSelf = exceptId ? { NOT: { id: parseInt(exceptId) } } : {};
    const trimmedName = String(name ?? "").trim();
    const trimmedCode = String(code ?? "").trim();
    if (trimmedName && await prisma.employeeCategory.findFirst({ where: { name: trimmedName, ...notSelf } })) {
        return "Employee Category name already exists";
    }
    if (trimmedCode && await prisma.employeeCategory.findFirst({ where: { code: trimmedCode, ...notSelf } })) {
        return "Employee Category code already exists";
    }
    return null;
}

async function create(body) {
    const { name, code,companyId } = await body
    const duplicate = await findDuplicate(name, code);
    if (duplicate) return { statusCode: 1, message: duplicate };
    const data = await prisma.employeeCategory.create({
        data: {
            name, code,
            branchId: companyId ? parseInt(companyId) : undefined,
        },
    });
    return { statusCode: 0, data };
}

async function update(id, body) {
    const { name, code, active } = await body
    const dataFound = await prisma.employeeCategory.findUnique({
        where: {
            id: parseInt(id)
        }
    })
    if (!dataFound) return NoRecordFound("Employee Category");
    const duplicate = await findDuplicate(name, code, id);
    if (duplicate) return { statusCode: 1, message: duplicate };
    const data = await prisma.employeeCategory.update({
        where: {
            id: parseInt(id),
        },
        data: {
            name, code,
            active
        },
    })
    return { statusCode: 0, data };
};

async function remove(id) {
    const data = await prisma.employeeCategory.delete({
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
