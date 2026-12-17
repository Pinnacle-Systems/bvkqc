import { PrismaClient } from '@prisma/client'
import { NoRecordFound } from '../configs/Responses.js';
import { withChildRecordFlag } from './childRecords.js';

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
    return { statusCode: 0, data: await withChildRecordFlag(data, prisma.defect, ["DefectCorrection", "SSampleMeasurement", "InlineQualityReport", "InlineQualityReportRow", "InlineQualityRowSlotDefect"]) };
}


// A defect is referenced by Defect Corrections and Sample Measurements. Returns the "cannot delete"
// message when it is in use (naming up to 5 defect corrections), otherwise null.
async function deleteBlockMessage(id) {
    const defectId = parseInt(id);
    const [correctionCount, measurementCount, reportCount] = await Promise.all([
        prisma.defectCorrection.count({ where: { defectId } }),
        prisma.sSampleMeasurement.count({ where: { defectId } }),
        // Inline Quality 7 Point Report: as a row's CAP or a report's corrective action.
        Promise.all([
            prisma.inlineQualityReportRow.count({ where: { capDefectId: defectId } }),
            prisma.inlineQualityReport.count({ where: { capDefectId: defectId } }),
        ]).then((counts) => counts.reduce((sum, n) => sum + n, 0)),
    ]);
    if (!correctionCount && !measurementCount && !reportCount) return null;
    const used = [];
    if (correctionCount) {
        const rows = await prisma.defectCorrection.findMany({ where: { defectId }, select: { name: true }, take: 5 });
        const more = correctionCount > rows.length ? ` and ${correctionCount - rows.length} more` : "";
        used.push(`Defect Correction: ${rows.map((r) => r.name).join(", ")}${more}`);
    }
    if (measurementCount) used.push(`Sample Measurement (${measurementCount} record${measurementCount > 1 ? "s" : ""})`);
    if (reportCount) used.push("Inline Quality 7 Point Report");
    return `Cannot delete this Defect Master because it is currently associated with ${used.join("; ")}.`;
}

async function getOne(id) {
    const data = await prisma.defect.findUnique({
        where: {
            id: parseInt(id)
        },
        include: includeGroup,
    })
    if (!data) return NoRecordFound("Defect");
    return { statusCode: 0, data: { ...data, deleteBlockMessage: await deleteBlockMessage(id) } };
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
    return { statusCode: 0, data: await withChildRecordFlag(data, prisma.defect, ["DefectCorrection", "SSampleMeasurement", "InlineQualityReport", "InlineQualityReportRow", "InlineQualityRowSlotDefect"]) };
}

// Shared checks for create / update. Returns an error message, or null when valid.
// A defect name must also be unique.
async function validate({ cleanName, cleanCode, groupId, exceptId, checkName = true }) {
    if (!cleanName || !cleanCode) return "Name and Code are required";
    if (groupId === undefined) return "Defect Group is required";
    const group = await prisma.defectGroup.findUnique({ where: { id: groupId } });
    if (!group) return "Defect Group Record Not Found";
    if (checkName) {
        const duplicate = await prisma.defect.findFirst({
            where: { name: cleanName, ...(exceptId ? { id: { not: parseInt(exceptId) } } : {}) },
        });
        if (duplicate) return "Defect name already exists";
    }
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

    // the duplicate-name check only applies when the name is being changed
    const error = await validate({ cleanName, cleanCode, groupId, exceptId: id, checkName: cleanName !== dataFound.name });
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
    const blocked = await deleteBlockMessage(id);
    if (blocked) return fail(blocked);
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
