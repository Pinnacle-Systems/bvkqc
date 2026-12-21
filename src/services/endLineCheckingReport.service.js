import { PrismaClient } from '@prisma/client'
import { NoRecordFound } from '../configs/Responses.js';

const prisma = new PrismaClient()

// 100% End Line Checking Report: a header (unit, line, style, colour, date, top 3 defects) and a row per
// working hour with its production output, good pieces and the count of each defect column of the sheet.
// Same response shape as the other reports: { statusCode: 0, data } / { statusCode: 1, message }

const fail = (message) => ({ statusCode: 1, message });

// The defect columns of the paper sheet, in its order. Keep in step with DEFECT_GROUPS in the client's
// EndLineCheckingReport/options.js (the client has the headings; the server only checks the keys).
export const END_LINE_DEFECTS = [
    "FABRIC_PRINT_EMB", "FABRIC_SHADE", "FABRIC_FUSING", "FABRIC_LINE", "FABRIC_HOLES", "FABRIC_STAIN",
    "FL_OIL_SLEEVE_HEM", "FL_OIL_BTM_HEM", "FL_OIL_V_TOP",
    "FL_RW_ARMHOLE_ATTACH", "FL_RW_SLEEVE", "FL_RW_BOTTOM_HEM",
    "OL_OIL_SHOULDER", "OL_OIL_SLEEVE", "OL_OIL_SIDE",
    "OL_RW_NECK_RIB", "OL_RW_SLEEVE", "OL_RW_SIDE",
    "SN_OIL_COLLAR", "SN_OIL_NECK_TAPE", "SN_OIL_PLACKET", "SN_OIL_SLIT",
    "SN_RW_TABLE_LABEL", "SN_RW_ZIPPER", "SN_RW_LABEL",
    "SN_SEW_PEEK", "SN_SEW_OIL",
    "MM_SIZE_JUMP",
    "LABEL_HANDLING_STAIN",
    "CHK_TRIMMER_CUT", "CHK_MACHINE_CUT",
];
const DEFECT_KEYS = new Set(END_LINE_DEFECTS);

export const MAX_HOURS = 12;
const TEXT_MAX = 191; // VARCHAR(191)
const CODE_MAX = 20;
const COUNT_MAX = 99999;

const toInt = (value) => {
    const n = parseInt(value);
    return Number.isNaN(n) ? undefined : n;
}
const text = (value) => {
    const t = String(value ?? "").trim();
    return t === "" ? null : t;
}
const isDate = (value) => /^\d{4}-\d{2}-\d{2}$/.test(String(value ?? ""));
const isBlank = (value) => value === undefined || value === null || String(value).trim() === "";
// a whole number of pieces, 0 .. 99999
const isCount = (value) => /^\d{1,5}$/.test(String(value ?? "").trim());
const dayString = (date) => (date ? date.toISOString().slice(0, 10) : null);

const TOP_FIELDS = [1, 2, 3].flatMap((n) => [`topDefect${n}`, `rootCause${n}`, `correctiveAction${n}`]);

// Header of a report as it comes in a request; returns { error } or { header }.
export function readHeader(body) {
    const { reportDate, lineId } = body || {};
    if (!isDate(reportDate)) return { error: fail("Date is required") };
    const line = toInt(lineId);
    if (line === undefined) return { error: fail("Line is required") };
    const styleNo = text(body.styleNo);
    if (!styleNo) return { error: fail("Style is required") };
    const colour = text(body.colour);
    if (!colour) return { error: fail("Colour is required") };

    const top = {};
    for (const field of TOP_FIELDS) {
        const value = text(body[field]);
        if ((value || "").length > TEXT_MAX) return { error: fail(`Top 3 Defects: each entry can be up to ${TEXT_MAX} characters`) };
        top[field] = value;
    }
    for (const n of [1, 2, 3]) {
        if (!top[`topDefect${n}`] && (top[`rootCause${n}`] || top[`correctiveAction${n}`])) {
            return { error: fail(`Top Defect ${n}: enter the defect for its root cause / corrective action`) };
        }
    }
    return {
        header: { reportDate: new Date(`${reportDate}T00:00:00.000Z`), lineId: line, styleNo, colour, ...top },
    };
}

// Hour rows of a request, as nested-create data. Pure (no database), so it can be tested on its own.
// hours: [{ hourNo, prodOutput, goodPcs, defects: [{ defect, qty, code }] }]
export function readHours(hours) {
    if (!Array.isArray(hours) || hours.length === 0) return { error: fail("Fill at least one hour") };
    if (hours.length > MAX_HOURS) return { error: fail(`Up to ${MAX_HOURS} hours can be entered`) };
    const data = [];
    const seen = new Set();
    for (const hour of hours) {
        const hourNo = toInt(hour?.hourNo);
        if (hourNo === undefined || hourNo < 1 || hourNo > MAX_HOURS) return { error: fail("Hour is not valid") };
        if (seen.has(hourNo)) return { error: fail(`Hour ${hourNo} is entered twice`) };
        seen.add(hourNo);
        const at = `Hour ${hourNo}`;

        if (isBlank(hour.prodOutput)) return { error: fail(`${at}: Prod Output is required`) };
        if (!isCount(hour.prodOutput)) return { error: fail(`${at}: Prod Output must be a whole number up to ${COUNT_MAX}`) };
        if (isBlank(hour.goodPcs)) return { error: fail(`${at}: Good Pcs is required`) };
        if (!isCount(hour.goodPcs)) return { error: fail(`${at}: Good Pcs must be a whole number up to ${COUNT_MAX}`) };
        const prodOutput = Number(hour.prodOutput);
        const goodPcs = Number(hour.goodPcs);
        if (goodPcs > prodOutput) return { error: fail(`${at}: Good Pcs cannot be more than Prod Output`) };

        const defects = [];
        const seenDefects = new Set();
        for (const entry of Array.isArray(hour.defects) ? hour.defects : []) {
            const defect = String(entry?.defect ?? "");
            if (!DEFECT_KEYS.has(defect)) return { error: fail(`${at}: unknown defect column`) };
            if (seenDefects.has(defect)) return { error: fail(`${at}: a defect column is entered twice`) };
            seenDefects.add(defect);
            const code = text(entry.code);
            if (code && code.length > CODE_MAX) return { error: fail(`${at}: a defect code can be up to ${CODE_MAX} characters`) };
            if (isBlank(entry.qty)) {
                if (code) return { error: fail(`${at}: enter the count for defect code ${code}`) };
                continue;
            }
            if (!isCount(entry.qty)) return { error: fail(`${at}: defect counts must be whole numbers up to ${COUNT_MAX}`) };
            const qty = Number(entry.qty);
            if (qty === 0 && !code) continue;
            defects.push({ defect, qty, code: code ? code.toUpperCase() : null });
        }

        data.push({ hourNo, prodOutput, goodPcs, Defects: { create: defects } });
    }
    data.sort((a, b) => a.hourNo - b.hourNo);
    return { hours: data };
}

const lineLabel = (l) => (l ? l.lineNo || l.lineName || `Line ${l.id}` : "");
const percent = (defectPcs, output) => (output ? Math.round((defectPcs / output) * 10000) / 100 : 0);

const presentHeader = (report) => ({
    id: report.id,
    companyId: report.companyId,
    branchId: report.branchId,
    branchName: report.Branch?.branchName ?? "",
    reportDate: dayString(report.reportDate),
    lineId: report.lineId,
    lineNo: lineLabel(report.Line),
    styleNo: report.styleNo,
    colour: report.colour,
});

const withHeader = {
    Branch: { select: { id: true, branchName: true } },
    Line: { select: { id: true, lineNo: true, lineName: true } },
};

async function get(req) {
    const { companyId, branchId } = req.query
    const data = await prisma.endLineCheckingReport.findMany({
        where: { companyId: toInt(companyId), branchId: toInt(branchId) },
        include: { ...withHeader, Hours: { select: { prodOutput: true, goodPcs: true } } },
        orderBy: [{ reportDate: "desc" }, { id: "desc" }],
    });
    return {
        statusCode: 0,
        data: data.map((report) => {
            const prodOutput = report.Hours.reduce((sum, h) => sum + h.prodOutput, 0);
            const goodPcs = report.Hours.reduce((sum, h) => sum + h.goodPcs, 0);
            return {
                ...presentHeader(report),
                hourCount: report.Hours.length,
                prodOutput,
                goodPcs,
                defectPcs: prodOutput - goodPcs,
                defectPercent: percent(prodOutput - goodPcs, prodOutput),
            };
        }),
    };
}

async function getOne(id) {
    const report = await prisma.endLineCheckingReport.findUnique({
        where: { id: parseInt(id) },
        include: { ...withHeader, Hours: { orderBy: { hourNo: "asc" }, include: { Defects: true } } },
    })
    if (!report) return NoRecordFound("100% End Line Checking Report");
    // The company name heads the printed sheet.
    const company = await prisma.company.findUnique({ where: { id: report.companyId }, select: { name: true } });
    return {
        statusCode: 0,
        data: {
            ...presentHeader(report),
            ...Object.fromEntries(TOP_FIELDS.map((field) => [field, report[field] ?? ""])),
            companyName: company?.name ?? "",
            hours: report.Hours.map((hour) => ({
                hourNo: hour.hourNo,
                prodOutput: hour.prodOutput,
                goodPcs: hour.goodPcs,
                defects: hour.Defects.map((d) => ({ defect: d.defect, qty: d.qty, code: d.code ?? "" })),
            })),
        },
    };
}

async function create(body) {
    const company = toInt(body?.companyId);
    if (company === undefined) return fail("Company is required");
    const header = readHeader(body);
    if (header.error) return header.error;
    const hours = readHours(body.hours);
    if (hours.error) return hours.error;

    const data = await prisma.endLineCheckingReport.create({
        data: {
            ...header.header,
            companyId: company,
            branchId: toInt(body.branchId) ?? null,
            Hours: { create: hours.hours },
        },
    })
    return { statusCode: 0, data: { id: data.id } };
}

async function update(id, body) {
    const found = await prisma.endLineCheckingReport.findUnique({ where: { id: parseInt(id) } })
    if (!found) return NoRecordFound("100% End Line Checking Report");
    const header = readHeader(body);
    if (header.error) return header.error;
    const hours = readHours(body.hours);
    if (hours.error) return hours.error;

    // One write: header, old hours (with their defects, ON DELETE CASCADE) and new hours change together.
    const data = await prisma.endLineCheckingReport.update({
        where: { id: found.id },
        data: { ...header.header, Hours: { deleteMany: {}, create: hours.hours } },
    })
    return { statusCode: 0, data: { id: data.id } };
}

async function remove(id) {
    // Hours and their defects are deleted with the report (ON DELETE CASCADE).
    const data = await prisma.endLineCheckingReport.delete({ where: { id: parseInt(id) } })
    return { statusCode: 0, data: { id: data.id } };
}

export {
    get,
    getOne,
    create,
    update,
    remove
}
