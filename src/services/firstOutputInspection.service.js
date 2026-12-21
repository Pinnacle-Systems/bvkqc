import { PrismaClient } from '@prisma/client'
import { NoRecordFound } from '../configs/Responses.js';

const prisma = new PrismaClient()

// Same response shape as the other masters: { statusCode: 0, data } / { statusCode: 1, message }
const fail = (message) => ({ statusCode: 1, message });

// Largest number a quantity may hold (a MySQL INT).
const MAX_QTY = 2147483647;

// Choices printed on the paper sheet (the values stored; the screen and the PDF show the labels).
const INSPECTION_TYPES = ["FIRST_OUTPUT", "MID"];
const PRODUCTION_STATUSES = ["CUT", "PRINT", "EMB", "STITCH", "PACK"];
const FIRST_OF_BULK = ["FABRIC", "PRINT", "EMB", "STITCH", "WASH", "PACK"];
const RESULTS = ["OK", "NOT_OK", "HOLD"];

const toInt = (value) => {
    const n = parseInt(value);
    return Number.isNaN(n) ? undefined : n;
}
const text = (value) => {
    const t = String(value ?? "").trim();
    return t === "" ? null : t;
}
const isDate = (value) => /^\d{4}-\d{2}-\d{2}$/.test(String(value ?? ""));
const isQty = (value) => /^\d+$/.test(String(value ?? "")) && Number(value) <= MAX_QTY;
const isBlank = (value) => value === undefined || value === null || String(value).trim() === "";
const dayString = (date) => (date ? date.toISOString().slice(0, 10) : null);

// Defective pieces as a percentage of the pieces checked, to 2 decimals (0 when nothing was checked).
const defectPercentOf = (checked, defective) =>
    checked > 0 ? Math.round((defective / checked) * 10000) / 100 : 0;

// An optional employee id: blank -> null, a number -> that id, anything else -> undefined (an error).
const optionalId = (value) => (isBlank(value) ? null : toInt(value));

// The fields of a report as they come in a request; returns { error } or { data }.
function readReport(body) {
    const { inspectionType, reportDate, productionStatus, result, resubmission } = body;

    if (!INSPECTION_TYPES.includes(inspectionType)) return { error: fail("Select First Output or Mid Inspection") };
    if (!isDate(reportDate)) return { error: fail("Date is required") };
    const styleNo = text(body.styleNo);
    if (!styleNo) return { error: fail("Style is required") };
    const colour = text(body.colour);
    if (!colour) return { error: fail("Colour is required") };

    let orderQty = null;
    if (!isBlank(body.orderQty)) {
        if (!isQty(body.orderQty)) return { error: fail("Order Qty must be a whole number") };
        orderQty = Number(body.orderQty);
    }

    if (!PRODUCTION_STATUSES.includes(productionStatus)) return { error: fail("Production Status is required") };
    if (!isQty(body.pcsChecked) || Number(body.pcsChecked) === 0) return { error: fail("Pcs Checked must be a whole number above 0") };
    if (!isQty(body.defectivePcs)) return { error: fail("Defective Pcs must be a whole number") };
    const pcsChecked = Number(body.pcsChecked);
    const defectivePcs = Number(body.defectivePcs);
    if (defectivePcs > pcsChecked) return { error: fail("Defective Pcs cannot be more than Pcs Checked") };

    const bulk = Array.isArray(body.firstOfBulk) ? body.firstOfBulk : [];
    if (bulk.some((stage) => !FIRST_OF_BULK.includes(stage))) return { error: fail("Unknown 1st of Bulk stage") };
    // Stored in the sheet's order, without repeats.
    const firstOfBulk = FIRST_OF_BULK.filter((stage) => bulk.includes(stage)).join(",") || null;

    if (!RESULTS.includes(result)) return { error: fail("Result is required") };
    if (typeof resubmission !== "boolean") return { error: fail("Resubmission Required is required") };

    const people = {};
    for (const [field, label] of [["nqaId", "NQA"], ["qaId", "QA"], ["headOfProductionId", "Head of Production"], ["qcId", "QC"]]) {
        const value = optionalId(body[field]);
        if (value === undefined) return { error: fail(`${label} is not a valid employee`) };
        people[field] = value;
    }

    return {
        data: {
            inspectionType,
            reportDate: new Date(`${reportDate}T00:00:00.000Z`),
            styleNo,
            colour,
            poNo: text(body.poNo),
            orderQty,
            productionStatus,
            pcsChecked,
            defectivePcs,
            defectPercent: defectPercentOf(pcsChecked, defectivePcs),
            firstOfBulk,
            observations: text(body.observations),
            measurement: text(body.measurement),
            correctiveAction: text(body.correctiveAction),
            qaComments: text(body.qaComments),
            result,
            resubmission,
            ...people,
        },
    };
}

const withPeople = {
    Nqa: { select: { id: true, name: true } },
    Qa: { select: { id: true, name: true } },
    HeadOfProduction: { select: { id: true, name: true } },
    Qc: { select: { id: true, name: true } },
    Branch: { select: { id: true, branchName: true } },
};

const present = (report) => ({
    id: report.id,
    companyId: report.companyId,
    branchId: report.branchId,
    branchName: report.Branch?.branchName ?? "",
    inspectionType: report.inspectionType,
    reportDate: dayString(report.reportDate),
    styleNo: report.styleNo,
    colour: report.colour,
    poNo: report.poNo ?? "",
    orderQty: report.orderQty,
    nqaId: report.nqaId,
    nqaName: report.Nqa?.name ?? "",
    qaId: report.qaId,
    qaName: report.Qa?.name ?? "",
    productionStatus: report.productionStatus,
    pcsChecked: report.pcsChecked,
    defectivePcs: report.defectivePcs,
    defectPercent: Number(report.defectPercent),
    firstOfBulk: report.firstOfBulk ? report.firstOfBulk.split(",") : [],
    result: report.result,
    resubmission: report.resubmission,
    headOfProductionId: report.headOfProductionId,
    headOfProductionName: report.HeadOfProduction?.name ?? "",
    qcId: report.qcId,
    qcName: report.Qc?.name ?? "",
});

async function get(req) {
    const { companyId } = req.query
    const data = await prisma.firstOutputInspection.findMany({
        where: { companyId: toInt(companyId) },
        include: withPeople,
        orderBy: [{ reportDate: "desc" }, { id: "desc" }],
    });
    return { statusCode: 0, data: data.map(present) };
}

async function getOne(id) {
    const report = await prisma.firstOutputInspection.findUnique({
        where: { id: parseInt(id) },
        include: withPeople,
    })
    if (!report) return NoRecordFound("First Output / Mid Inspection Report");
    // The company name heads the printed sheet.
    const company = await prisma.company.findUnique({ where: { id: report.companyId }, select: { name: true } });
    return {
        statusCode: 0,
        data: {
            ...present(report),
            companyName: company?.name ?? "",
            observations: report.observations ?? "",
            measurement: report.measurement ?? "",
            correctiveAction: report.correctiveAction ?? "",
            qaComments: report.qaComments ?? "",
        },
    };
}

async function create(body) {
    const company = toInt(body.companyId);
    if (company === undefined) return fail("Company is required");
    const branch = optionalId(body.branchId);
    if (branch === undefined) return fail("Branch is not valid");
    const report = readReport(body);
    if (report.error) return report.error;

    const data = await prisma.firstOutputInspection.create({
        data: { ...report.data, companyId: company, branchId: branch },
    })
    return { statusCode: 0, data: { id: data.id } };
}

async function update(id, body) {
    const found = await prisma.firstOutputInspection.findUnique({ where: { id: parseInt(id) } })
    if (!found) return NoRecordFound("First Output / Mid Inspection Report");
    const report = readReport(body);
    if (report.error) return report.error;

    // The company and the unit (branch) the sheet was written in do not change on edit.
    const data = await prisma.firstOutputInspection.update({
        where: { id: found.id },
        data: report.data,
    })
    return { statusCode: 0, data: { id: data.id } };
}

async function remove(id) {
    const data = await prisma.firstOutputInspection.delete({ where: { id: parseInt(id) } })
    return { statusCode: 0, data: { id: data.id } };
}

export {
    get,
    getOne,
    create,
    update,
    remove,
    defectPercentOf,
}
