import { PrismaClient } from '@prisma/client'
import { NoRecordFound } from '../configs/Responses.js';

const prisma = new PrismaClient()

// Same response shape as the other masters: { statusCode: 0, data } / { statusCode: 1, message }
const fail = (message) => ({ statusCode: 1, message });

// Largest number a quantity may hold (a MySQL INT).
const MAX_QTY = 2147483647;

const toInt = (value) => {
    const n = parseInt(value);
    return Number.isNaN(n) ? undefined : n;
}
const text = (value) => {
    const t = String(value ?? "").trim();
    return t === "" ? null : t;
}
const isDate = (value) => /^\d{4}-\d{2}-\d{2}$/.test(String(value ?? ""));
const isTime = (value) => /^([01]\d|2[0-3]):[0-5]\d$/.test(String(value ?? ""));
const isQty = (value) => /^\d+$/.test(String(value ?? "")) && Number(value) <= MAX_QTY;
const dayString = (date) => (date ? date.toISOString().slice(0, 10) : null);

// Header fields of a report as they come in a request; returns { error } or { header }.
function readHeader(body) {
    const { reportDate, machineId, employeeId, operationId, styleNo, colour } = body;
    if (!isDate(reportDate)) return { error: fail("Date is required") };
    const machine = toInt(machineId);
    if (machine === undefined) return { error: fail("Team No is required") };
    const employee = toInt(employeeId);
    if (employee === undefined) return { error: fail("Name is required") };
    const operation = toInt(operationId);
    if (operation === undefined) return { error: fail("Operation is required") };
    const cleanStyle = text(styleNo);
    if (!cleanStyle) return { error: fail("Style No is required") };
    const cleanColour = text(colour);
    if (!cleanColour) return { error: fail("Color is required") };
    return {
        header: {
            reportDate: new Date(`${reportDate}T00:00:00.000Z`),
            machineId: machine,
            employeeId: employee,
            operationId: operation,
            styleNo: cleanStyle,
            colour: cleanColour,
        },
    };
}

// Detail rows of a request, as nested-create data.
function readRows(rows) {
    if (!Array.isArray(rows) || rows.length === 0) return { error: fail("Add at least one check point row") };
    const data = [];
    const seenHours = new Set();
    for (let i = 0; i < rows.length; i += 1) {
        const row = rows[i] || {};
        const at = `Row ${i + 1}`;
        if (!isTime(row.hourFrom) || !isTime(row.hourTo)) return { error: fail(`${at}: Hour (from and to) is required`) };
        if (row.hourTo <= row.hourFrom) return { error: fail(`${at}: Hour end time must be after the start time`) };
        const hourKey = `${row.hourFrom}-${row.hourTo}`;
        if (seenHours.has(hourKey)) return { error: fail(`${at}: Hour ${hourKey} is entered more than once`) };
        seenHours.add(hourKey);
        if (!isQty(row.chkQty)) return { error: fail(`${at}: CHK Qty must be a whole number`) };
        const operationId = toInt(row.operationId);
        if (operationId === undefined) return { error: fail(`${at}: Operation is required`) };
        const defectId = toInt(row.defectId);
        if (defectId === undefined) return { error: fail(`${at}: Defects is required`) };
        if (!isQty(row.okPcs)) return { error: fail(`${at}: Ok PES must be a whole number`) };
        if (!isQty(row.totalDefect)) return { error: fail(`${at}: Total Defect must be a whole number`) };
        data.push({
            rowNo: i + 1,
            hourFrom: row.hourFrom,
            hourTo: row.hourTo,
            chkQty: Number(row.chkQty),
            operationId,
            defectId,
            okPcs: Number(row.okPcs),
            totalDefect: Number(row.totalDefect),
            rectified: text(row.rectified),
            supSign: text(row.supSign),
            supSignUserId: toInt(row.supSignUserId) ?? null,
        });
    }
    return { rows: data };
}

const present = (report) => ({
    id: report.id,
    companyId: report.companyId,
    reportDate: dayString(report.reportDate),
    machineId: report.machineId,
    teamNo: report.Machine ? (report.Machine.code && report.Machine.name ? `${report.Machine.code} - ${report.Machine.name}` : report.Machine.code || report.Machine.name) : "",
    employeeId: report.employeeId,
    employeeName: report.Employee?.name ?? "",
    operationId: report.operationId,
    operationName: report.Operation?.name ?? "",
    styleNo: report.styleNo,
    colour: report.colour,
});

const withMasters = {
    Machine: { select: { id: true, code: true, name: true } },
    Employee: { select: { id: true, name: true } },
    Operation: { select: { id: true, name: true } },
};

async function get(req) {
    const { companyId } = req.query
    const data = await prisma.criticalCheckPointReport.findMany({
        where: { companyId: toInt(companyId) },
        include: { ...withMasters, _count: { select: { Rows: true } } },
        orderBy: [{ reportDate: "desc" }, { id: "desc" }],
    });
    return { statusCode: 0, data: data.map((report) => ({ ...present(report), rowCount: report._count.Rows })) };
}

async function getOne(id) {
    const report = await prisma.criticalCheckPointReport.findUnique({
        where: { id: parseInt(id) },
        include: {
            ...withMasters,
            Rows: {
                orderBy: { rowNo: "asc" },
                include: { SupSignUser: { select: { id: true, username: true } } },
            },
        },
    })
    if (!report) return NoRecordFound("Critical Check Point Report");
    const rows = report.Rows.map((row) => ({
        id: row.id,
        hourFrom: row.hourFrom,
        hourTo: row.hourTo,
        chkQty: row.chkQty,
        operationId: row.operationId,
        defectId: row.defectId,
        okPcs: row.okPcs,
        totalDefect: row.totalDefect,
        rectified: row.rectified ?? "",
        supSign: row.supSign || row.SupSignUser?.username || "",
        supSignUserId: row.supSignUserId ?? null,
    }));
    return { statusCode: 0, data: { ...present(report), rows } };
}

async function create(body) {
    const company = toInt(body.companyId);
    if (company === undefined) return fail("Company is required");
    const header = readHeader(body);
    if (header.error) return header.error;
    const rows = readRows(body.rows);
    if (rows.error) return rows.error;

    const data = await prisma.criticalCheckPointReport.create({
        data: { ...header.header, companyId: company, Rows: { create: rows.rows } },
    })
    return { statusCode: 0, data: { id: data.id } };
}

async function update(id, body) {
    const found = await prisma.criticalCheckPointReport.findUnique({ where: { id: parseInt(id) } })
    if (!found) return NoRecordFound("Critical Check Point Report");
    const header = readHeader(body);
    if (header.error) return header.error;
    const rows = readRows(body.rows);
    if (rows.error) return rows.error;

    // One write: header, old rows and new rows change together or not at all, so no row is lost or doubled.
    const data = await prisma.criticalCheckPointReport.update({
        where: { id: found.id },
        data: { ...header.header, Rows: { deleteMany: {}, create: rows.rows } },
    })
    return { statusCode: 0, data: { id: data.id } };
}

async function remove(id) {
    // Rows are deleted with the report (ON DELETE CASCADE).
    const data = await prisma.criticalCheckPointReport.delete({ where: { id: parseInt(id) } })
    return { statusCode: 0, data: { id: data.id } };
}

export {
    get,
    getOne,
    create,
    update,
    remove
}
