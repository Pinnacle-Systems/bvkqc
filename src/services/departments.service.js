import { PrismaClient } from '@prisma/client'
import { NoRecordFound } from '../configs/Responses.js';
import { withChildRecordFlag } from './childRecords.js';

const prisma = new PrismaClient()

async function get(req) {
    const { companyId, active } = req.query
    const data = await prisma.department.findMany({
        where: {
            active: active ? Boolean(active) : undefined,
        }
    });
    return { statusCode: 0, data: await withChildRecordFlag(data, prisma.department, ["doctor"]) };
}


// Names of the employees (first few) that use this department, for the "cannot delete" message.
async function employeeNames(id) {
    const employees = await prisma.employee.findMany({
        where: { departmentId: parseInt(id) },
        select: { name: true },
        take: 5,
    });
    return employees.map((e) => e.name).filter(Boolean);
}

function inUseMessage(names, count) {
    const list = names.join(", ");
    const more = count > names.length ? ` and ${count - names.length} more` : "";
    return `Cannot delete this Department Master because it is currently associated with Employee: ${list}${more}.`;
}

async function getOne(id) {
    const childRecord = await prisma.employee.count({ where: { departmentId: parseInt(id) } });
    const data = await prisma.department.findUnique({
        where: {
            id: parseInt(id)
        }
    })
    if (!data) return NoRecordFound("Department");
    const childMessage = childRecord > 0 ? inUseMessage(await employeeNames(id), childRecord) : undefined;
    return { statusCode: 0, data: {...data, ...{childRecord, childMessage}} };
}

async function getSearch(req) {
    const { companyId, active } = req.query
    const {searchKey} = req.params
    const data = await prisma.department.findMany({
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
    return { statusCode: 0, data: await withChildRecordFlag(data, prisma.department, ["doctor"]) };
}

// Name and code must each be unique (case-insensitive under MySQL's default collation).
async function findDuplicate(name, code, exceptId) {
    const notSelf = exceptId ? { id: { not: parseInt(exceptId) } } : {};
    if (name?.trim()) {
        const found = await prisma.department.findFirst({ where: { name: name.trim(), ...notSelf } });
        if (found) return "Department name already exists";
    }
    if (code?.trim()) {
        const found = await prisma.department.findFirst({ where: { code: code.trim(), ...notSelf } });
        if (found) return "Department code already exists";
    }
    return null;
}

async function create(body) {
    const { name, code, companyId,active } = await body
    if (!name?.trim()) return { statusCode: 1, message: "Department name is required" };
    const duplicate = await findDuplicate(name, code);
    if (duplicate) return { statusCode: 1, message: duplicate };
    const data = await prisma.department.create(
        {
            data: {
                name, code, companyId: parseInt(companyId),active
            }
        }
    )
    return { statusCode: 0, data };
}

async function update(id, body) {
    const { name, code, active,companyId } = await body
        console.log(id,"id")

    const dataFound = await prisma.department.findUnique({
        where: {
            id: parseInt(id)
        }
    })
    if (!dataFound) return NoRecordFound("Department");
    const duplicate = await findDuplicate(name, code, id);
    if (duplicate) return { statusCode: 1, message: duplicate };
    const data = await prisma.department.update({
        where: {
            id: parseInt(id),
        },
        data:
        {
            name, code, active,companyId: parseInt(companyId)
        },
    })
    return { statusCode: 0, data };
};

async function remove(id) {
    const inUse = await prisma.employee.count({ where: { departmentId: parseInt(id) } });
    if (inUse > 0) return { statusCode: 1, message: inUseMessage(await employeeNames(id), inUse) };
    const data = await prisma.department.delete({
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
