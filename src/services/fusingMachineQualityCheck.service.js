import { PrismaClient } from '@prisma/client'
import { NoRecordFound } from '../configs/Responses.js';

const prisma = new PrismaClient()

// Fusing Machine Quality Check: a header (unit, team = Line Master, date) and its hourly machine check rows.
// Same response shape as the other reports: { statusCode: 0, data } / { statusCode: 1, message }

const fail = (message) => ({ statusCode: 1, message });

export const RESULTS = ["OK", "NOT_OK"];
const TEXT_MAX = 191; // VARCHAR(191)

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
// DECIMAL(6, 2): up to 9999.99, never negative
const isReading = (value) => /^\d{1,4}(\.\d{1,2})?$/.test(String(value ?? "").trim());
const isBlank = (value) => value === undefined || value === null || String(value).trim() === "";
const dayString = (date) => (date ? date.toISOString().slice(0, 10) : null);
const num = (value) => (value === null || value === undefined ? null : Number(value));

// Header of a report as it comes in a request; returns { error } or { header }.
export function readHeader(body) {
    const { reportDate, lineId } = body || {};
    if (!isDate(reportDate)) return { error: fail("Date is required") };
    const line = toInt(lineId);
    if (line === undefined) return { error: fail("Team No is required") };
    return { header: { reportDate: new Date(`${reportDate}T00:00:00.000Z`), lineId: line } };
}

// [field, label, required]
const READINGS = [
    ["tempReq", "Temp Req", true],
    ["tempAct", "Temp Act", true],
    ["tempSample", "Temp Sample", false],
    ["pressureReq", "Pressure Req", true],
    ["pressureAct", "Pressure Act", true],
    ["pressureSample", "Pressure Sample", false],
    ["timeReq", "Time Req", true],
    ["timeAct", "Time Act", true],
];

// Detail rows of a request, as nested-create data. Pure (no database), so it can be tested on its own.
export function readRows(rows) {
    if (!Array.isArray(rows) || rows.length === 0) return { error: fail("Add at least one machine check row") };
    const data = [];
    const seen = new Set();
    for (let i = 0; i < rows.length; i += 1) {
        const row = rows[i] || {};
        const at = `Row ${i + 1}`;
        const machineId = toInt(row.machineId);
        if (machineId === undefined) return { error: fail(`${at}: Machine No is required`) };
        const operatorId = toInt(row.operatorId);
        if (operatorId === undefined) return { error: fail(`${at}: Operator Name is required`) };
        if (!isTime(row.hourFrom) || !isTime(row.hourTo)) return { error: fail(`${at}: Time (from and to) is required`) };
        if (row.hourTo <= row.hourFrom) return { error: fail(`${at}: Time end must be after the start`) };
        // One check per machine per hour; two machines may be checked in the same hour.
        const key = `${machineId}|${row.hourFrom}-${row.hourTo}`;
        if (seen.has(key)) return { error: fail(`${at}: this machine is already checked at ${row.hourFrom} - ${row.hourTo}`) };
        seen.add(key);
        const styleNo = text(row.styleNo);
        if (!styleNo) return { error: fail(`${at}: Style No is required`) };
        const colour = text(row.colour);
        if (!colour) return { error: fail(`${at}: Colour is required`) };

        const readings = {};
        for (const [field, label, required] of READINGS) {
            if (isBlank(row[field])) {
                if (required) return { error: fail(`${at}: ${label} is required`) };
                readings[field] = null;
            } else if (!isReading(row[field])) {
                return { error: fail(`${at}: ${label} must be a number up to 9999.99`) };
            } else {
                readings[field] = String(row[field]).trim();
            }
        }

        const result = String(row.result ?? "").trim().toUpperCase();
        if (!RESULTS.includes(result)) return { error: fail(`${at}: Result is required`) };
        const correctiveAction = text(row.correctiveAction);
        if (result === "NOT_OK" && !correctiveAction) return { error: fail(`${at}: Corrective Action is required when the result is Not OK`) };
        const remarks = text(row.remarks);
        if ((remarks || "").length > TEXT_MAX || (correctiveAction || "").length > TEXT_MAX) {
            return { error: fail(`${at}: Remarks and Corrective Action can be up to ${TEXT_MAX} characters`) };
        }

        data.push({
            rowNo: i + 1,
            machineId,
            operatorId,
            hourFrom: row.hourFrom,
            hourTo: row.hourTo,
            styleNo,
            colour,
            ...readings,
            remarks,
            result,
            correctiveAction,
        });
    }
    return { rows: data };
}

const machineLabel = (m) => (m ? (m.code && m.name ? `${m.code} - ${m.name}` : m.code || m.name) : "");
const lineLabel = (l) => (l ? l.lineNo || l.lineName || `Line ${l.id}` : "");

// Every machine must exist and stand on the chosen team's line (machines with no line yet are allowed).
async function checkMachines(lineId, rows) {
    const ids = [...new Set(rows.map((r) => r.machineId))];
    const machines = await prisma.machineMaster.findMany({
        where: { id: { in: ids } },
        select: { id: true, code: true, name: true, lineId: true },
    });
    const byId = new Map(machines.map((m) => [m.id, m]));
    for (const row of rows) {
        const machine = byId.get(row.machineId);
        if (!machine) return fail(`Row ${row.rowNo}: Machine No no longer exists`);
        if (machine.lineId && machine.lineId !== lineId) {
            return fail(`Row ${row.rowNo}: Machine ${machineLabel(machine)} is not on the selected Team No`);
        }
    }
    return null;
}

const presentRow = (row) => ({
    id: row.id,
    machineId: row.machineId,
    machineNo: machineLabel(row.Machine),
    operatorId: row.operatorId,
    operatorName: row.Operator?.name ?? "",
    hourFrom: row.hourFrom,
    hourTo: row.hourTo,
    styleNo: row.styleNo,
    colour: row.colour,
    tempReq: num(row.tempReq),
    tempAct: num(row.tempAct),
    tempSample: num(row.tempSample),
    pressureReq: num(row.pressureReq),
    pressureAct: num(row.pressureAct),
    pressureSample: num(row.pressureSample),
    timeReq: num(row.timeReq),
    timeAct: num(row.timeAct),
    remarks: row.remarks ?? "",
    result: row.result,
    correctiveAction: row.correctiveAction ?? "",
});

const uniqueJoin = (values) => [...new Set(values.filter(Boolean))].join(", ");

const presentHeader = (report) => ({
    id: report.id,
    companyId: report.companyId,
    branchId: report.branchId,
    branchName: report.Branch?.branchName ?? "",
    reportDate: dayString(report.reportDate),
    lineId: report.lineId,
    teamNo: lineLabel(report.Line),
});

const withHeader = {
    Branch: { select: { id: true, branchName: true } },
    Line: { select: { id: true, lineNo: true, lineName: true } },
};
const withRowMasters = {
    Machine: { select: { id: true, code: true, name: true } },
    Operator: { select: { id: true, name: true } },
};

async function get(req) {
    const { companyId, branchId } = req.query
    const data = await prisma.fusingMachineQualityCheck.findMany({
        where: { companyId: toInt(companyId), branchId: toInt(branchId) },
        include: {
            ...withHeader,
            Rows: {
                orderBy: { rowNo: "asc" },
                select: { styleNo: true, result: true, Machine: { select: { code: true, name: true } } },
            },
        },
        orderBy: [{ reportDate: "desc" }, { id: "desc" }],
    });
    return {
        statusCode: 0,
        data: data.map((report) => ({
            ...presentHeader(report),
            machines: uniqueJoin(report.Rows.map((r) => r.Machine?.code || r.Machine?.name)),
            styles: uniqueJoin(report.Rows.map((r) => r.styleNo)),
            rowCount: report.Rows.length,
            notOkCount: report.Rows.filter((r) => r.result === "NOT_OK").length,
        })),
    };
}

async function getOne(id) {
    const report = await prisma.fusingMachineQualityCheck.findUnique({
        where: { id: parseInt(id) },
        include: { ...withHeader, Rows: { orderBy: { rowNo: "asc" }, include: withRowMasters } },
    })
    if (!report) return NoRecordFound("Fusing Machine Quality Check");
    // The company name heads the printed sheet.
    const company = await prisma.company.findUnique({ where: { id: report.companyId }, select: { name: true } });
    return {
        statusCode: 0,
        data: { ...presentHeader(report), companyName: company?.name ?? "", rows: report.Rows.map(presentRow) },
    };
}

async function create(body) {
    const company = toInt(body?.companyId);
    if (company === undefined) return fail("Company is required");
    const header = readHeader(body);
    if (header.error) return header.error;
    const rows = readRows(body.rows);
    if (rows.error) return rows.error;
    const machineError = await checkMachines(header.header.lineId, rows.rows);
    if (machineError) return machineError;

    const data = await prisma.fusingMachineQualityCheck.create({
        data: {
            ...header.header,
            companyId: company,
            branchId: toInt(body.branchId) ?? null,
            Rows: { create: rows.rows },
        },
    })
    return { statusCode: 0, data: { id: data.id } };
}

async function update(id, body) {
    const found = await prisma.fusingMachineQualityCheck.findUnique({ where: { id: parseInt(id) } })
    if (!found) return NoRecordFound("Fusing Machine Quality Check");
    const header = readHeader(body);
    if (header.error) return header.error;
    const rows = readRows(body.rows);
    if (rows.error) return rows.error;
    const machineError = await checkMachines(header.header.lineId, rows.rows);
    if (machineError) return machineError;

    // One write: header, old rows and new rows change together or not at all.
    const data = await prisma.fusingMachineQualityCheck.update({
        where: { id: found.id },
        data: { ...header.header, Rows: { deleteMany: {}, create: rows.rows } },
    })
    return { statusCode: 0, data: { id: data.id } };
}

async function remove(id) {
    // Rows are deleted with the report (ON DELETE CASCADE).
    const data = await prisma.fusingMachineQualityCheck.delete({ where: { id: parseInt(id) } })
    return { statusCode: 0, data: { id: data.id } };
}

export {
    get,
    getOne,
    create,
    update,
    remove
}
