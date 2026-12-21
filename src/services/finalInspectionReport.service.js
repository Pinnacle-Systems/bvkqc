import { PrismaClient } from '@prisma/client'
import { NoRecordFound } from '../configs/Responses.js';

const prisma = new PrismaClient()

// Final Inspection Report (BVK Exports): the final AQL audit of a shipment lot. A header (supplier, buyer,
// style, PO, audit round, quantities, colours, packing particulars), the defects found with their critical /
// major / minor counts, the sampling (pieces checked and defects allowed), the cartons drawn per shipment
// mode, the result (PASS / FAIL / HOLD) and the inspector.
// Same response shape as the other reports: { statusCode: 0, data } / { statusCode: 1, message }

const fail = (message) => ({ statusCode: 1, message });

// Keep in step with PARTICULARS / AQL_LEVELS / RESULTS in the client's FinalInspectionReport/options.js.
export const PARTICULAR_KEYS = [
    "MAIN_MARK", "SIDE_MARK", "CARTON_STICKER", "SIZE_COLOUR_CODE", "PRINT", "HTL", "PATCH_LABEL",
    "UPC_POLYBAG", "UPC_HANGTAG", "EMBROIDERY", "SOLID_PACK", "ASSORTMENT_PACK", "WRAP_LABEL",
];
const PARTICULAR_SET = new Set(PARTICULAR_KEYS);
export const AQL_LEVELS = ["0.65", "1.0", "1.5", "2.5", "4.0", "6.5"];
export const RESULTS = ["PASS", "FAIL", "HOLD"];
export const AUDIT_ROUNDS = [1, 2, 3];

export const MAX_DEFECT_ROWS = 50;
const TEXT_MAX = 191;
const COLOURS_MAX = 500;
const CARTON_TEXT_MAX = 1000;
const COMMENT_MAX = 5000;
const QTY_MAX = 9999999;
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
const isWhole = (value, max) => /^\d{1,7}$/.test(String(value ?? "").trim()) && Number(value) <= max;
const dayString = (date) => (date ? date.toISOString().slice(0, 10) : null);

/**
 * Carton numbers as written on the sheet: groups split by "/", numbers by commas or spaces
 * ("1,4,6,10,11 / 1,4,11,14,15"). Returns { error } or { groups: [[1,4,6,10,11], [1,4,11,14,15]], count }.
 * Every number must be 1 .. cartonCount and may appear once in its group.
 */
export function parseCartonNumbers(value, cartonCount) {
    const raw = String(value ?? "").trim();
    if (raw === "") return { groups: [], count: 0 };
    const groups = [];
    for (const part of raw.split("/")) {
        const tokens = part.split(/[\s,]+/).filter(Boolean);
        if (tokens.length === 0) continue;
        const group = [];
        for (const token of tokens) {
            if (!/^\d{1,5}$/.test(token)) return { error: `"${token}" is not a carton number` };
            const n = Number(token);
            if (n < 1) return { error: "Carton numbers start at 1" };
            if (cartonCount !== undefined && cartonCount !== null && n > cartonCount) {
                return { error: `Carton ${n} is more than the ${cartonCount} cartons` };
            }
            if (group.includes(n)) return { error: `Carton ${n} is entered twice` };
            group.push(n);
        }
        groups.push(group);
    }
    return { groups, count: groups.reduce((sum, g) => sum + g.length, 0) };
}

// Totals of the defect rows and the result the counts point to: FAIL when any kind is over its allowance.
export function suggestedResultOf(totals, allowed) {
    return totals.critical > allowed.critical || totals.major > allowed.major || totals.minor > allowed.minor
        ? "FAIL"
        : "PASS";
}
export const totalsOf = (rows) =>
    rows.reduce(
        (sum, r) => ({ critical: sum.critical + r.critical, major: sum.major + r.major, minor: sum.minor + r.minor }),
        { critical: 0, major: 0, minor: 0 }
    );

// Header of a report as it comes in a request; returns { error } or { header }.
export function readHeader(body) {
    const b = body || {};
    if (!isDate(b.auditDate)) return { error: fail("Audit Date is required") };
    const bySea = Boolean(b.bySea);
    const byAir = Boolean(b.byAir);
    if (!bySea && !byAir) return { error: fail("Tick SEA or AIR") };

    const required = [["supplierName", "Supplier Name"], ["buyerName", "Buyer Name"], ["styleNo", "Style No"], ["poNumber", "PO Number"], ["inspectorName", "Inspector"]];
    const header = {};
    for (const [field, label] of required) {
        const value = text(b[field]);
        if (!value) return { error: fail(`${label} is required`) };
        if (value.length > TEXT_MAX) return { error: fail(`${label} can be up to ${TEXT_MAX} characters`) };
        header[field] = value;
    }
    for (const [field, label] of [["styleName", "Style Name"], ["category", "Category"]]) {
        const value = text(b[field]);
        if ((value || "").length > TEXT_MAX) return { error: fail(`${label} can be up to ${TEXT_MAX} characters`) };
        header[field] = value;
    }
    const colours = text(b.colours);
    if (!colours) return { error: fail("Colours is required") };
    if (colours.length > COLOURS_MAX) return { error: fail(`Colours can be up to ${COLOURS_MAX} characters`) };

    const auditRound = toInt(b.auditRound);
    if (!AUDIT_ROUNDS.includes(auditRound)) return { error: fail("Audit Round is required") };

    for (const [field, label] of [["orderQty", "Order Qty"], ["packedQty", "Packed Qty"]]) {
        if (isBlank(b[field])) return { error: fail(`${label} is required`) };
        if (!isWhole(b[field], QTY_MAX)) return { error: fail(`${label} must be a whole number`) };
        header[field] = Number(b[field]);
    }
    if (header.packedQty < 1) return { error: fail("Packed Qty must be at least 1") };

    const particulars = Array.isArray(b.particulars) ? b.particulars : [];
    for (const key of particulars) {
        if (!PARTICULAR_SET.has(key)) return { error: fail("Particulars: unknown box") };
    }
    // Stored in the sheet's order, each key once.
    const ticked = PARTICULAR_KEYS.filter((key) => particulars.includes(key));

    const aqlMajor = String(b.aqlMajor ?? "");
    const aqlMinor = String(b.aqlMinor ?? "");
    if (!AQL_LEVELS.includes(aqlMajor)) return { error: fail("AQL (Major) is not valid") };
    if (!AQL_LEVELS.includes(aqlMinor)) return { error: fail("AQL (Minor) is not valid") };

    if (isBlank(b.sampleSize) || !isWhole(b.sampleSize, QTY_MAX) || Number(b.sampleSize) < 1) {
        return { error: fail("Total Pieces Checked is required") };
    }
    const sampleSize = Number(b.sampleSize);
    if (sampleSize > header.packedQty) return { error: fail("Total Pieces Checked cannot be more than the Packed Qty") };
    const allowed = {};
    for (const [field, label] of [["allowedCritical", "Critical"], ["allowedMajor", "Major"], ["allowedMinor", "Minor"]]) {
        if (isBlank(b[field]) || !isWhole(b[field], COUNT_MAX)) return { error: fail(`Allowed Defect (${label}) must be a whole number`) };
        allowed[field] = Number(b[field]);
    }

    // Cartons drawn, for each shipment mode ticked; a mode not ticked keeps nothing.
    const cartons = {};
    for (const [mode, on, label] of [["sea", bySea, "SEA"], ["air", byAir, "AIR"]]) {
        const countField = `${mode}CartonCount`;
        const numbersField = `${mode}CartonNumbers`;
        if (!on) {
            cartons[countField] = null;
            cartons[numbersField] = null;
            continue;
        }
        if (isBlank(b[countField]) || !isWhole(b[countField], COUNT_MAX) || Number(b[countField]) < 1) {
            return { error: fail(`${label}: number of cartons is required`) };
        }
        const count = Number(b[countField]);
        const numbers = text(b[numbersField]);
        if ((numbers || "").length > CARTON_TEXT_MAX) return { error: fail(`${label}: carton numbers can be up to ${CARTON_TEXT_MAX} characters`) };
        const parsed = parseCartonNumbers(numbers, count);
        if (parsed.error) return { error: fail(`${label}: ${parsed.error}`) };
        cartons[countField] = count;
        cartons[numbersField] = numbers;
    }

    const generalComments = text(b.generalComments);
    if ((generalComments || "").length > COMMENT_MAX) return { error: fail(`General Comments can be up to ${COMMENT_MAX} characters`) };

    const result = String(b.result ?? "").toUpperCase();
    if (!RESULTS.includes(result)) return { error: fail("Inspection Result is required") };

    return {
        header: {
            auditDate: new Date(`${b.auditDate}T00:00:00.000Z`),
            bySea,
            byAir,
            ...header,
            auditRound,
            colours,
            particulars: ticked.length ? ticked.join(",") : null,
            aqlMajor,
            aqlMinor,
            sampleSize,
            ...allowed,
            ...cartons,
            generalComments,
            result,
            inspectorUserId: toInt(b.inspectorUserId) ?? null,
        },
    };
}

// Defect rows of a request, as nested-create data. Pure (no database), so it can be tested on its own.
// defects: [{ defectName, critical, major, minor }]; a row without a name and counts is skipped.
export function readDefects(defects) {
    const list = Array.isArray(defects) ? defects : [];
    const rows = [];
    for (const entry of list) {
        const name = text(entry?.defectName);
        const counts = {};
        let anyCount = false;
        for (const kind of ["critical", "major", "minor"]) {
            const value = entry?.[kind];
            if (isBlank(value)) {
                counts[kind] = 0;
                continue;
            }
            if (!isWhole(value, COUNT_MAX)) return { error: fail(`Defects: counts must be whole numbers up to ${COUNT_MAX}`) };
            counts[kind] = Number(value);
            if (counts[kind] > 0) anyCount = true;
        }
        if (!name && !anyCount) continue;
        const at = `Defect ${rows.length + 1}`;
        if (!name) return { error: fail(`${at}: enter the defect type`) };
        if (name.length > TEXT_MAX) return { error: fail(`${at}: the defect type can be up to ${TEXT_MAX} characters`) };
        if (!anyCount) return { error: fail(`${at} (${name}): enter the critical, major or minor count`) };
        rows.push({ sno: rows.length + 1, defectName: name, ...counts });
    }
    if (rows.length > MAX_DEFECT_ROWS) return { error: fail(`Up to ${MAX_DEFECT_ROWS} defect rows can be entered`) };
    return { defects: rows };
}

// Header + defects of a request; a PASS against counts over the allowance must say why.
function readReport(body) {
    const header = readHeader(body);
    if (header.error) return header;
    const defects = readDefects(body?.defects);
    if (defects.error) return defects;
    const h = header.header;
    const suggested = suggestedResultOf(totalsOf(defects.defects), {
        critical: h.allowedCritical, major: h.allowedMajor, minor: h.allowedMinor,
    });
    if (h.result === "PASS" && suggested === "FAIL" && !h.generalComments) {
        return { error: fail("Defects are over the allowed count: write in General Comments why the lot is passed") };
    }
    return { header: h, defects: defects.defects };
}

const cartonCountOf = (report) => (report.bySea ? report.seaCartonCount || 0 : 0) + (report.byAir ? report.airCartonCount || 0 : 0);

const presentHeader = (report) => ({
    id: report.id,
    companyId: report.companyId,
    branchId: report.branchId,
    branchName: report.Branch?.branchName ?? "",
    auditDate: dayString(report.auditDate),
    bySea: report.bySea,
    byAir: report.byAir,
    supplierName: report.supplierName,
    buyerName: report.buyerName,
    styleNo: report.styleNo,
    styleName: report.styleName ?? "",
    poNumber: report.poNumber,
    category: report.category ?? "",
    auditRound: report.auditRound,
    orderQty: report.orderQty,
    packedQty: report.packedQty,
    colours: report.colours,
    sampleSize: report.sampleSize,
    totalCartons: cartonCountOf(report),
    result: report.result,
    inspectorName: report.inspectorName,
});

const withBranch = { Branch: { select: { id: true, branchName: true } } };

async function get(req) {
    const { companyId, branchId } = req.query
    const data = await prisma.finalInspectionReport.findMany({
        where: { companyId: toInt(companyId), branchId: toInt(branchId) },
        include: { ...withBranch, Defects: { select: { critical: true, major: true, minor: true } } },
        orderBy: [{ auditDate: "desc" }, { id: "desc" }],
    });
    return {
        statusCode: 0,
        data: data.map((report) => {
            const totals = totalsOf(report.Defects);
            return { ...presentHeader(report), totalCritical: totals.critical, totalMajor: totals.major, totalMinor: totals.minor };
        }),
    };
}

async function getOne(id) {
    const report = await prisma.finalInspectionReport.findUnique({
        where: { id: parseInt(id) },
        include: { ...withBranch, Defects: { orderBy: { sno: "asc" } } },
    })
    if (!report) return NoRecordFound("Final Inspection Report");
    // The company name heads the printed sheet.
    const company = await prisma.company.findUnique({ where: { id: report.companyId }, select: { name: true } });
    return {
        statusCode: 0,
        data: {
            ...presentHeader(report),
            companyName: company?.name ?? "",
            particulars: report.particulars ? report.particulars.split(",").filter(Boolean) : [],
            aqlMajor: report.aqlMajor,
            aqlMinor: report.aqlMinor,
            allowedCritical: report.allowedCritical,
            allowedMajor: report.allowedMajor,
            allowedMinor: report.allowedMinor,
            seaCartonCount: report.seaCartonCount,
            seaCartonNumbers: report.seaCartonNumbers ?? "",
            airCartonCount: report.airCartonCount,
            airCartonNumbers: report.airCartonNumbers ?? "",
            generalComments: report.generalComments ?? "",
            inspectorUserId: report.inspectorUserId,
            defects: report.Defects.map((d) => ({
                sno: d.sno, defectName: d.defectName, critical: d.critical, major: d.major, minor: d.minor,
            })),
        },
    };
}

async function create(body) {
    const company = toInt(body?.companyId);
    if (company === undefined) return fail("Company is required");
    const report = readReport(body);
    if (report.error) return report.error;

    const data = await prisma.finalInspectionReport.create({
        data: {
            ...report.header,
            companyId: company,
            branchId: toInt(body.branchId) ?? null,
            Defects: { create: report.defects },
        },
    })
    return { statusCode: 0, data: { id: data.id } };
}

async function update(id, body) {
    const found = await prisma.finalInspectionReport.findUnique({ where: { id: parseInt(id) } })
    if (!found) return NoRecordFound("Final Inspection Report");
    const report = readReport(body);
    if (report.error) return report.error;

    // One write: header, old defect rows (deleted) and new rows change together.
    const data = await prisma.finalInspectionReport.update({
        where: { id: found.id },
        data: { ...report.header, Defects: { deleteMany: {}, create: report.defects } },
    })
    return { statusCode: 0, data: { id: data.id } };
}

async function remove(id) {
    // Defect rows are deleted with the report (ON DELETE CASCADE).
    const data = await prisma.finalInspectionReport.delete({ where: { id: parseInt(id) } })
    return { statusCode: 0, data: { id: data.id } };
}

export {
    get,
    getOne,
    create,
    update,
    remove
}
