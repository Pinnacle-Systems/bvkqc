import { PrismaClient } from '@prisma/client'
import { NoRecordFound } from '../configs/Responses.js';
import { withChildRecordFlag } from './childRecords.js';

const prisma = new PrismaClient()


async function get(req) {
    const { companyId, active } = req.query
    const data = await prisma.defectCorrection.findMany({
        where: {
                       active: active ? Boolean(active) : undefined,
        },
        include: {
            Defect: true
        }
    });
    return { statusCode: 0, data: await withChildRecordFlag(data, prisma.defectCorrection, ["SSampleMeasurement"]) };
}


// A defect correction is referenced by Sample Measurements. Returns the "cannot delete" message when it
// is in use, otherwise null.
async function deleteBlockMessage(id) {
    const count = await prisma.sSampleMeasurement.count({ where: { defectCorrectionId: parseInt(id) } });
    if (!count) return null;
    return `Cannot delete this Defect Correction Master because it is currently associated with Sample Measurement (${count} record${count > 1 ? "s" : ""}).`;
}

async function getOne(id) {
    // const childRecord = await prisma.city.count({ where: { defectCorrectionId: parseInt(id) } });
    const data = await prisma.defectCorrection.findUnique({
        where: {
            id: parseInt(id)
        }
    })
    if (!data) return NoRecordFound("defectCorrection");
    return { statusCode: 0, data: { ...data, deleteBlockMessage: await deleteBlockMessage(id) } };
}

async function getSearch(req) {
    const { companyId, active } = req.query
    const { searchKey } = req.params
    const data = await prisma.defectCorrection.findMany({
        where: {
            country: {
                companyId: companyId ? parseInt(companyId) : undefined,
            },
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
                {
                    country: {
                        name: {
                            contains: searchKey
                        },
                    }
                }
            ],
        },
        select: {
            name: true, code: true, gstNo: true, active: true, id: true,
            country: {
                select: {
                    name: true
                }
            }
        }
    })
    return { statusCode: 0, data: data };
}

async function create(body) {
    const { name, code, defectId } = await body;

    const data = await prisma.defectCorrection.create({
        data: {
            name,
            Defect: {
                connect: { id: parseInt(defectId) }  
            }
        },
    });

    return { statusCode: 0, data };
}

async function update(id, body) {
    const { name, active,defectId } = await body
    const dataFound = await prisma.defectCorrection.findUnique({
        where: {
            id: parseInt(id)
        }
    })
    if (!dataFound) return NoRecordFound("defectCorrection");
    const data = await prisma.defectCorrection.update({
        where: {
            id: parseInt(id),
        },
        data:
        {
            name, active,
            Defect: {
                connect: { id: parseInt(defectId) }  
            }
        },
    })
    return { statusCode: 0, data };
};

async function remove(id) {
    const blocked = await deleteBlockMessage(id);
    if (blocked) return { statusCode: 1, message: blocked };
    const data = await prisma.defectCorrection.delete({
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
