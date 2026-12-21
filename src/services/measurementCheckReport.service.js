import { PrismaClient } from '@prisma/client'
import { NoRecordFound } from '../configs/Responses.js';

const prisma = new PrismaClient()

// Measurement Check Report: a header (style, colour, order details, stage), its size columns and its
// measurement points; per point and size the spec and each sample piece's deviation from it.
// Same response shape as the other reports: { statusCode: 0, data } / { statusCode: 1, message }

const fail = (message) => ({ statusCode: 1, message });

export const MAX_SIZES = 8;
export const MAX_PIECES = 5;
export const MAX_POINTS = 40;
const TEXT_MAX = 191; // VARCHAR(191)
const COMMENTS_MAX = 1000;
const SPEC_MAX = 9999; // DECIMAL(8, 4)
const DEV_MAX = 99; // DECIMAL(7, 4), + / -
const DEV_FIELDS = ["dev1", "dev2", "dev3", "dev4", "dev5"];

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
const isQty = (value) => /^\d{1,7}$/.test(String(value ?? "").trim());
const dayString = (date) => (date ? date.toISOString().slice(0, 10) : null);
const num = (value) => (value === null || value === undefined ? null : Number(value));
// A number as sent by the client (number or numeric string), rounded to the 4 decimals stored.
const measure = (value) => {
    if (isBlank(value)) return null;
    const n = Number(value);
    return Number.isFinite(n) ? Math.round(n * 10000) / 10000 : undefined;
}

// Header of a report as it comes in a request; returns { error } or { header }.
export function readHeader(body) {
    const b = body || {};
    if (!isDate(b.reportDate)) return { error: fail("Date is required") };
    const styleNo = text(b.styleNo);
    if (!styleNo) return { error: fail("Style is required") };
    const colour = text(b.colour);
    if (!colour) return { error: fail("Colour is required") };
    const pieceCount = toInt(b.pieceCount);
    if (pieceCount === undefined || pieceCount < 1 || pieceCount > MAX_PIECES) {
        return { error: fail(`Pieces per size must be 1 to ${MAX_PIECES}`) };
    }

    const texts = {};
    for (const [field, label] of [["stage", "Stage"], ["orderNo", "Order No"], ["fabric", "Fabric"], ["gsm", "GSM"],
        ["destination", "Destination"], ["toNo", "TO No"], ["poNo", "PO No"]]) {
        const value = text(b[field]);
        if ((value || "").length > TEXT_MAX) return { error: fail(`${label} can be up to ${TEXT_MAX} characters`) };
        texts[field] = value;
    }
    const comments = text(b.comments);
    if ((comments || "").length > COMMENTS_MAX) return { error: fail(`Comments can be up to ${COMMENTS_MAX} characters`) };

    const qtys = {};
    for (const [field, label] of [["orderQty", "Order Qty"], ["inspectionQty", "Inspection Qty"]]) {
        if (isBlank(b[field])) qtys[field] = null;
        else if (!isQty(b[field])) return { error: fail(`${label} must be a whole number`) };
        else qtys[field] = Number(b[field]);
    }

    return {
        header: {
            reportDate: new Date(`${b.reportDate}T00:00:00.000Z`),
            styleNo,
            colour,
            pieceCount,
            ...texts,
            ...qtys,
            comments,
        },
    };
}

/**
 * Sizes and points of a request, as nested-create data. Pure (no database), so it can be tested on its own.
 * sizes: ["S", "M", ...] (column order); points: [{ description, tolerance, values: [{ sizeNo, spec, readings: [..] }] }]
 */
export function readGrid(sizes, points, pieceCount) {
    if (!Array.isArray(sizes) || sizes.length === 0) return { error: fail("Add at least one size") };
    if (sizes.length > MAX_SIZES) return { error: fail(`Up to ${MAX_SIZES} sizes can be entered`) };
    const sizeData = [];
    const seenSizes = new Set();
    for (let i = 0; i < sizes.length; i += 1) {
        const size = text(sizes[i]);
        if (!size) return { error: fail(`Size ${i + 1}: name is required`) };
        if (size.length > TEXT_MAX) return { error: fail(`Size ${i + 1}: name is too long`) };
        const key = size.toUpperCase();
        if (seenSizes.has(key)) return { error: fail(`Size ${size} is entered twice`) };
        seenSizes.add(key);
        sizeData.push({ sizeNo: i + 1, size });
    }

    if (!Array.isArray(points) || points.length === 0) return { error: fail("Add at least one measurement") };
    if (points.length > MAX_POINTS) return { error: fail(`Up to ${MAX_POINTS} measurement points can be entered`) };
    const pointData = [];
    for (let i = 0; i < points.length; i += 1) {
        const point = points[i] || {};
        const at = `Row ${i + 1}`;
        const description = text(point.description);
        if (!description) return { error: fail(`${at}: Description is required`) };
        if (description.length > TEXT_MAX) return { error: fail(`${at}: Description is too long`) };
        const tolerance = measure(point.tolerance);
        if (tolerance === null) return { error: fail(`${at}: Tolerance is required`) };
        if (tolerance === undefined || tolerance < 0 || tolerance > DEV_MAX) return { error: fail(`${at}: Tolerance must be a number from 0 to ${DEV_MAX}`) };

        const values = [];
        const seenSizeNos = new Set();
        for (const value of Array.isArray(point.values) ? point.values : []) {
            const sizeNo = toInt(value?.sizeNo);
            if (sizeNo === undefined || sizeNo < 1 || sizeNo > sizeData.length) return { error: fail(`${at}: unknown size column`) };
            if (seenSizeNos.has(sizeNo)) return { error: fail(`${at}: a size is entered twice`) };
            seenSizeNos.add(sizeNo);
            const sizeName = sizeData[sizeNo - 1].size;

            const spec = measure(value.spec);
            if (spec === undefined || (spec !== null && (spec <= 0 || spec > SPEC_MAX))) {
                return { error: fail(`${at}, ${sizeName}: Spec must be a number above 0`) };
            }
            const readings = Array.isArray(value.readings) ? value.readings : [];
            const devs = {};
            for (let p = 0; p < MAX_PIECES; p += 1) {
                const dev = measure(readings[p]);
                if (dev === undefined || (dev !== null && Math.abs(dev) > DEV_MAX)) {
                    return { error: fail(`${at}, ${sizeName}: piece ${p + 1} must be a number from -${DEV_MAX} to ${DEV_MAX}`) };
                }
                if (dev !== null && p >= pieceCount) return { error: fail(`${at}, ${sizeName}: only ${pieceCount} pieces are measured per size`) };
                devs[DEV_FIELDS[p]] = dev;
            }
            const anyReading = Object.values(devs).some((d) => d !== null);
            if (anyReading && spec === null) return { error: fail(`${at}, ${sizeName}: Spec is required for its readings`) };
            if (spec === null && !anyReading) continue;
            values.push({ sizeNo, spec, ...devs });
        }
        pointData.push({ rowNo: i + 1, description, tolerance, Values: { create: values } });
    }
    return { sizes: sizeData, points: pointData };
}

const outOfTolerance = (point) =>
    point.Values.reduce(
        (n, value) => n + DEV_FIELDS.filter((f) => value[f] !== null && Math.abs(Number(value[f])) > Number(point.tolerance) + 1e-9).length,
        0
    );

const presentHeader = (report) => ({
    id: report.id,
    companyId: report.companyId,
    branchId: report.branchId,
    branchName: report.Branch?.branchName ?? "",
    reportDate: dayString(report.reportDate),
    stage: report.stage ?? "",
    orderNo: report.orderNo ?? "",
    styleNo: report.styleNo,
    colour: report.colour,
    fabric: report.fabric ?? "",
    gsm: report.gsm ?? "",
    destination: report.destination ?? "",
    toNo: report.toNo ?? "",
    poNo: report.poNo ?? "",
    orderQty: report.orderQty,
    inspectionQty: report.inspectionQty,
    pieceCount: report.pieceCount,
    comments: report.comments ?? "",
});

const presentGrid = (report) => ({
    sizes: report.Sizes.map((s) => s.size),
    points: report.Points.map((point) => ({
        description: point.description,
        tolerance: num(point.tolerance),
        values: point.Values.map((v) => ({
            sizeNo: v.sizeNo,
            spec: num(v.spec),
            readings: DEV_FIELDS.slice(0, report.pieceCount).map((f) => num(v[f])),
        })),
    })),
});

const withGrid = {
    Branch: { select: { id: true, branchName: true } },
    Sizes: { orderBy: { sizeNo: "asc" } },
    Points: { orderBy: { rowNo: "asc" }, include: { Values: { orderBy: { sizeNo: "asc" } } } },
};

async function get(req) {
    const { companyId, branchId } = req.query
    const data = await prisma.measurementCheckReport.findMany({
        where: { companyId: toInt(companyId), branchId: toInt(branchId) },
        include: withGrid,
        orderBy: [{ reportDate: "desc" }, { id: "desc" }],
    });
    return {
        statusCode: 0,
        data: data.map((report) => ({
            ...presentHeader(report),
            sizes: report.Sizes.map((s) => s.size).join(", "),
            pointCount: report.Points.length,
            outOfTolerance: report.Points.reduce((n, point) => n + outOfTolerance(point), 0),
        })),
    };
}

async function getOne(id) {
    const report = await prisma.measurementCheckReport.findUnique({ where: { id: parseInt(id) }, include: withGrid })
    if (!report) return NoRecordFound("Measurement Check Report");
    // The company name heads the printed sheet.
    const company = await prisma.company.findUnique({ where: { id: report.companyId }, select: { name: true } });
    return {
        statusCode: 0,
        data: { ...presentHeader(report), companyName: company?.name ?? "", ...presentGrid(report) },
    };
}

// The sizes, points, tolerances and specs of the latest report of a style (readings left out), to start a
// new sheet of the same style from. query: { companyId, styleNo, excludeId } -> data null when there is none.
async function template(req) {
    const { companyId, styleNo, excludeId } = req.query
    const style = text(styleNo);
    if (!style) return fail("Style is required");
    const report = await prisma.measurementCheckReport.findFirst({
        where: { companyId: toInt(companyId), styleNo: style, NOT: excludeId ? { id: toInt(excludeId) } : undefined },
        include: withGrid,
        orderBy: [{ reportDate: "desc" }, { id: "desc" }],
    });
    if (!report) return { statusCode: 0, data: null };
    const grid = presentGrid(report);
    return {
        statusCode: 0,
        data: {
            id: report.id,
            reportDate: dayString(report.reportDate),
            pieceCount: report.pieceCount,
            sizes: grid.sizes,
            points: grid.points.map((p) => ({
                description: p.description,
                tolerance: p.tolerance,
                values: p.values.filter((v) => v.spec !== null).map((v) => ({ sizeNo: v.sizeNo, spec: v.spec })),
            })),
        },
    };
}

function readAll(body) {
    const header = readHeader(body);
    if (header.error) return header;
    const grid = readGrid(body.sizes, body.points, header.header.pieceCount);
    if (grid.error) return grid;
    return { data: { ...header.header, Sizes: { create: grid.sizes }, Points: { create: grid.points } } };
}

async function create(body) {
    const company = toInt(body?.companyId);
    if (company === undefined) return fail("Company is required");
    const read = readAll(body);
    if (read.error) return read.error;
    const data = await prisma.measurementCheckReport.create({
        data: { ...read.data, companyId: company, branchId: toInt(body.branchId) ?? null },
    })
    return { statusCode: 0, data: { id: data.id } };
}

async function update(id, body) {
    const found = await prisma.measurementCheckReport.findUnique({ where: { id: parseInt(id) } })
    if (!found) return NoRecordFound("Measurement Check Report");
    const read = readAll(body);
    if (read.error) return read.error;
    const { Sizes, Points, ...header } = read.data;
    // One write: header, old sizes / points (their values go with them) and the new ones change together.
    const data = await prisma.measurementCheckReport.update({
        where: { id: found.id },
        data: {
            ...header,
            Sizes: { deleteMany: {}, create: Sizes.create },
            Points: { deleteMany: {}, create: Points.create },
        },
    })
    return { statusCode: 0, data: { id: data.id } };
}

async function remove(id) {
    // Sizes, points and values are deleted with the report (ON DELETE CASCADE).
    const data = await prisma.measurementCheckReport.delete({ where: { id: parseInt(id) } })
    return { statusCode: 0, data: { id: data.id } };
}

export {
    get,
    getOne,
    template,
    create,
    update,
    remove
}
