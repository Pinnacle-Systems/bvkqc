import { PrismaClient } from '@prisma/client'
import { NoRecordFound } from '../configs/Responses.js';

const prisma = new PrismaClient()

// Same response shape as the other masters: { statusCode: 0, data } / { statusCode: 1, message }
const fail = (message) => ({ statusCode: 1, message });

// The sheet has one number column for each of these hourly windows (slot 1..8, see the paper report).
const SLOT_COUNT = 8;
// Largest number an hourly slot may hold. Keep in step with MAX_SLOT_VALUE in the client form.
const MAX_SLOT_COUNT = 7;

const toInt = (value) => {
    const n = parseInt(value);
    return Number.isNaN(n) ? undefined : n;
}
const text = (value) => {
    const t = String(value ?? "").trim();
    return t === "" ? null : t;
}
// Defect Group the "Defect Reasons" popup draws its defects from.
const DEFECT_REASON_GROUP = "INLINE QUALITY";
const isDate = (value) => /^\d{4}-\d{2}-\d{2}$/.test(String(value ?? ""));
const dayString = (date) => (date ? date.toISOString().slice(0, 10) : null);

// Header fields of a report as they come in a request; returns { error } or { header }.
function readHeader(body) {
    const { reportDate, lineId, style, ioNo, colour, product, buyerName, capDefectId } = body;
    if (!isDate(reportDate)) return { error: fail("Date is required") };
    const line = toInt(lineId);
    if (line === undefined) return { error: fail("Line No is required") };
    const cleanStyle = text(style);
    if (!cleanStyle) return { error: fail("Style is required") };
    const cleanProduct = text(product);
    if (!cleanProduct) return { error: fail("Product is required") };
    const cleanBuyer = text(buyerName);
    if (!cleanBuyer) return { error: fail("Buyer Name is required") };
    return {
        header: {
            reportDate: new Date(`${reportDate}T00:00:00.000Z`),
            lineId: line,
            style: cleanStyle,
            ioNo: text(ioNo),
            colour: text(colour),
            product: cleanProduct,
            buyerName: cleanBuyer,
            capDefectId: toInt(capDefectId) ?? null,
        },
    };
}

// Detail rows of a request, as nested-create data. A row needs a machine, an operator and an operation.
// Also returns `defectIds`, every defect used as a reason, so the caller can check their group in one query.
function readRows(rows) {
    if (!Array.isArray(rows) || rows.length === 0) return { error: fail("Add at least one machine row") };
    const data = [];
    const defectIds = new Set();
    for (let i = 0; i < rows.length; i += 1) {
        const row = rows[i] || {};
        const machineId = toInt(row.machineId);
        const operatorId = toInt(row.operatorId);
        const operationId = toInt(row.operationId);
        if (machineId === undefined || operatorId === undefined || operationId === undefined) {
            return { error: fail(`Row ${i + 1}: Machine No, Operator Name and Operation Name are required`) };
        }
        // slots: { "1": 3, "2": 0, ... } the whole number entered in each hourly column (empty = nothing entered)
        const slots = [];
        for (const [slot, value] of Object.entries(row.slots || {})) {
            if (value === "" || value === null || value === undefined) continue; // an empty slot
            const slotNo = toInt(slot);
            if (slotNo === undefined || slotNo < 1 || slotNo > SLOT_COUNT) {
                return { error: fail(`Row ${i + 1}: invalid time slot ${slot}`) };
            }
            if (!/^\d+$/.test(String(value)) || Number(value) > MAX_SLOT_COUNT) {
                return { error: fail(`Row ${i + 1}: time slot ${slotNo} must be a whole number from 0 to ${MAX_SLOT_COUNT}`) };
            }
            slots.push({ slot: slotNo, count: Number(value), Defects: { create: [] } });
        }
        // slotDefects: { "1": [{ defectId, count }, ...] } the defect reasons behind a slot's number; their
        // counts must add up to that number exactly.
        for (const [slot, reasons] of Object.entries(row.slotDefects || {})) {
            if (!Array.isArray(reasons) || reasons.length === 0) continue;
            const slotNo = toInt(slot);
            const target = slots.find((s) => s.slot === slotNo);
            if (!target) return { error: fail(`Row ${i + 1}: defect reasons need a quantity in time slot ${slot}`) };
            let total = 0;
            const seen = new Set();
            for (const reason of reasons) {
                const defectId = toInt(reason?.defectId);
                if (defectId === undefined) return { error: fail(`Row ${i + 1}, slot ${slotNo}: select a defect reason`) };
                if (seen.has(defectId)) return { error: fail(`Row ${i + 1}, slot ${slotNo}: a defect reason is repeated`) };
                seen.add(defectId);
                if (!/^\d+$/.test(String(reason?.count)) || Number(reason.count) < 1 || Number(reason.count) > MAX_SLOT_COUNT) {
                    return { error: fail(`Row ${i + 1}, slot ${slotNo}: each defect reason needs a whole number from 1 to ${MAX_SLOT_COUNT}`) };
                }
                total += Number(reason.count);
                defectIds.add(defectId);
                target.Defects.create.push({ defectId, count: Number(reason.count) });
            }
            if (total !== target.count) {
                return { error: fail(`Row ${i + 1}, slot ${slotNo}: defect reasons total ${total} but the quantity is ${target.count}`) };
            }
        }
        data.push({
            rowNo: i + 1,
            machineId,
            operatorId,
            operationId,
            spi: text(row.spi),
            needleType: text(row.needleType),
            needleSize: text(row.needleSize),
            needleChangeTime: text(row.needleChangeTime),
            fault: text(row.fault),
            capDefectId: toInt(row.capDefectId) ?? null,
            Slots: { create: slots },
        });
    }
    return { rows: data, defectIds: [...defectIds] };
}

// Every defect reason must be a defect of the INLINE QUALITY group. Returns an error response or null.
async function checkDefectReasons(defectIds) {
    if (!defectIds.length) return null;
    const found = await prisma.defect.findMany({
        where: { id: { in: defectIds } },
        select: { id: true, DefectGroup: { select: { name: true } } },
    });
    const valid = new Set(
        found.filter((d) => String(d.DefectGroup?.name ?? "").trim().toUpperCase() === DEFECT_REASON_GROUP).map((d) => d.id)
    );
    return defectIds.every((id) => valid.has(id)) ? null : fail(`Defect reasons must be ${DEFECT_REASON_GROUP} defects`);
}

const present = (report) => ({
    id: report.id,
    companyId: report.companyId,
    reportDate: dayString(report.reportDate),
    lineId: report.lineId,
    lineNo: report.Line?.lineNo ?? "",
    lineName: report.Line?.lineName ?? "",
    style: report.style,
    ioNo: report.ioNo ?? "",
    colour: report.colour ?? "",
    product: report.product,
    buyerName: report.buyerName,
    capDefectId: report.capDefectId,
});

const withLine = { Line: { select: { id: true, lineNo: true, lineName: true } } };

async function get(req) {
    const { companyId } = req.query
    const data = await prisma.inlineQualityReport.findMany({
        where: { companyId: toInt(companyId) },
        include: { ...withLine, _count: { select: { Rows: true } } },
        orderBy: [{ reportDate: "desc" }, { id: "desc" }],
    });
    return { statusCode: 0, data: data.map((report) => ({ ...present(report), rowCount: report._count.Rows })) };
}

async function getOne(id) {
    const report = await prisma.inlineQualityReport.findUnique({
        where: { id: parseInt(id) },
        include: {
            ...withLine,
            Rows: { orderBy: { rowNo: "asc" }, include: { Slots: { include: { Defects: true } } } },
        },
    })
    if (!report) return NoRecordFound("Inline Quality 7 Point Report");
    const rows = report.Rows.map((row) => ({
        id: row.id,
        machineId: row.machineId,
        operatorId: row.operatorId,
        operationId: row.operationId,
        spi: row.spi ?? "",
        needleType: row.needleType ?? "",
        needleSize: row.needleSize ?? "",
        needleChangeTime: row.needleChangeTime ?? "",
        fault: row.fault ?? "",
        capDefectId: row.capDefectId,
        // { "1": 3, ... } for the slots that have a number
        slots: Object.fromEntries(row.Slots.map((s) => [s.slot, s.count])),
        // { "1": [{ defectId, count }, ...] } for the slots that have defect reasons
        slotDefects: Object.fromEntries(
            row.Slots.filter((s) => s.Defects.length).map((s) => [s.slot, s.Defects.map((d) => ({ defectId: d.defectId, count: d.count }))])
        ),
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
    const badReason = await checkDefectReasons(rows.defectIds);
    if (badReason) return badReason;

    const data = await prisma.inlineQualityReport.create({
        data: { ...header.header, companyId: company, Rows: { create: rows.rows } },
    })
    return { statusCode: 0, data: { id: data.id } };
}

async function update(id, body) {
    const found = await prisma.inlineQualityReport.findUnique({ where: { id: parseInt(id) } })
    if (!found) return NoRecordFound("Inline Quality 7 Point Report");
    const header = readHeader(body);
    if (header.error) return header.error;
    const rows = readRows(body.rows);
    if (rows.error) return rows.error;
    const badReason = await checkDefectReasons(rows.defectIds);
    if (badReason) return badReason;

    // One write: header, old rows (their slots go with them) and new rows change together or not at all.
    const data = await prisma.inlineQualityReport.update({
        where: { id: found.id },
        data: { ...header.header, Rows: { deleteMany: {}, create: rows.rows } },
    })
    return { statusCode: 0, data: { id: data.id } };
}

async function remove(id) {
    // Rows and slots are deleted with the report (ON DELETE CASCADE).
    const data = await prisma.inlineQualityReport.delete({ where: { id: parseInt(id) } })
    return { statusCode: 0, data: { id: data.id } };
}

export {
    get,
    getOne,
    create,
    update,
    remove
}
