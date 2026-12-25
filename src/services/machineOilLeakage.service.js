import { PrismaClient } from '@prisma/client'

const prisma = new PrismaClient()

// Status codes QC can pick. Keep in step with STATUS_OPTIONS in the client page.
const STATUSES = ["NO_LEAK", "LEAK", "UNDER_REPAIR", "NOT_RUNNING"];

// Today and this many days before it can be entered or changed; older days are view only.
// Keep in step with EDITABLE_PAST_DAYS in the client page.
const EDITABLE_PAST_DAYS = 2;

const fail = (message) => ({ statusCode: 1, message });

const toInt = (value) => {
    const n = parseInt(value);
    return Number.isNaN(n) ? undefined : n;
}

// "YYYY-MM-DD" -> UTC midnight, so a @db.Date column never shifts a day with the server's timezone.
const toReportDate = (value) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(value ?? ""))) return undefined;
    const date = new Date(`${value}T00:00:00.000Z`);
    return Number.isNaN(date.getTime()) ? undefined : date;
}

// Today as UTC midnight, matching toReportDate. Uses the server's own calendar day, so run
// the server in the plant's timezone (e.g. TZ=Asia/Kolkata) if it is not already.
const todayReportDate = () => {
    const now = new Date();
    return new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));
}

// "YYYY-MM" -> { year, month (1-12), start, end, daysInMonth }, all in UTC.
const toMonthRange = (value) => {
    const match = /^(\d{4})-(\d{2})$/.exec(String(value ?? ""));
    if (!match) return undefined;
    const year = Number(match[1]);
    const month = Number(match[2]);
    if (month < 1 || month > 12) return undefined;
    const start = new Date(Date.UTC(year, month - 1, 1));
    const end = new Date(Date.UTC(year, month, 1));
    const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
    return { year, month, start, end, daysInMonth };
}

// Every active machine, plus inactive ones that already have an entry in the period.
// line: only that line's machines (undefined = every line).
function machinesFor(company, entries, line) {
    return prisma.machineMaster.findMany({
        where: {
            companyId: company,
            lineId: line,
            OR: [
                { active: true },
                { id: { in: [...new Set(entries.map((e) => e.machineId))] } },
            ],
        },
        orderBy: [{ name: "asc" }, { code: "asc" }],
    });
}

// Writes entries in one transaction: a status creates or updates that machine's entry for
// the date, an empty status removes it (the machine goes back to "not checked").
// entries: [{ machineId, reportDate: Date, status }]
async function writeEntries(company, user, entries) {
    for (const { status } of entries) {
        if (status && !STATUSES.includes(status)) return fail(`Invalid status "${status}"`);
    }

    // Days after today cannot be checked yet.
    const today = todayReportDate();
    if (entries.some(({ reportDate }) => reportDate > today)) {
        return fail("Future dates cannot be entered");
    }
    const firstEditable = new Date(today);
    firstEditable.setUTCDate(firstEditable.getUTCDate() - EDITABLE_PAST_DAYS);
    if (entries.some(({ reportDate }) => reportDate < firstEditable)) {
        return fail(`Only today and the past ${EDITABLE_PAST_DAYS} days can be edited`);
    }

    // Only this company's machines may be written.
    const machineIds = [...new Set(entries.map((e) => e.machineId))];
    const known = await prisma.machineMaster.count({
        where: { companyId: company, id: { in: machineIds } },
    });
    if (known !== machineIds.length) return fail("Machine Record Not Found");

    await prisma.$transaction(
        entries.map(({ machineId, reportDate, status }) => {
            if (!status) {
                return prisma.machineOilLeakage.deleteMany({
                    where: { companyId: company, machineId, reportDate },
                });
            }
            return prisma.machineOilLeakage.upsert({
                where: { companyId_machineId_reportDate: { companyId: company, machineId, reportDate } },
                create: { companyId: company, machineId, reportDate, status, userId: user },
                update: { status, userId: user },
            });
        })
    );
    return undefined;
}

// One day's sheet: each machine with its saved status ("" when not yet checked).
async function getDaily(req) {
    const { companyId, date } = req.query
    const company = toInt(companyId);
    const reportDate = toReportDate(date);
    if (company === undefined) return fail("Company is required");
    if (!reportDate) return fail("Valid date is required");

    const entries = await prisma.machineOilLeakage.findMany({
        where: { companyId: company, reportDate },
        include: { User: { select: { username: true } } },
    });
    const entryByMachine = new Map(entries.map((e) => [e.machineId, e]));
    const machines = await machinesFor(company, entries);

    const rows = machines.map((m) => {
        const entry = entryByMachine.get(m.id);
        return {
            machineId: m.id,
            name: m.name,
            code: m.code,
            machineActive: m.active,
            entryId: entry?.id ?? null,
            status: entry?.status ?? "",
            updatedAt: entry?.updatedAt ?? null,
            updatedBy: entry?.User?.username ?? null,
        };
    });

    return { statusCode: 0, data: { date, rows } };
}

async function saveDaily(body) {
    const { companyId, date, userId, items } = body
    const company = toInt(companyId);
    const reportDate = toReportDate(date);
    if (company === undefined) return fail("Company is required");
    if (!reportDate) return fail("Valid date is required");
    if (!Array.isArray(items) || items.length === 0) return fail("No machines to save");

    const entries = [];
    for (const item of items) {
        const machineId = toInt(item?.machineId);
        if (machineId === undefined) return fail("Machine is required");
        entries.push({ machineId, reportDate, status: String(item?.status ?? "").trim() });
    }

    const error = await writeEntries(company, toInt(userId), entries);
    if (error) return error;
    return getDaily({ query: { companyId: company, date } });
}

// One month's sheet, like the paper Oil Maintenance Report: each machine with its saved
// status per day of the month. days: { [day]: { status, updatedAt, updatedBy } }
// lineId (optional): only the machines on that line.
async function getMonthly(req) {
    const { companyId, month, lineId } = req.query
    const company = toInt(companyId);
    const range = toMonthRange(month);
    const line = toInt(lineId);
    if (company === undefined) return fail("Company is required");
    if (!range) return fail("Valid month is required");

    const entries = await prisma.machineOilLeakage.findMany({
        where: {
            companyId: company,
            reportDate: { gte: range.start, lt: range.end },
            Machine: line === undefined ? undefined : { lineId: line },
        },
        include: { User: { select: { username: true } } },
    });
    const machines = await machinesFor(company, entries, line);

    const daysByMachine = new Map();
    for (const e of entries) {
        if (!daysByMachine.has(e.machineId)) daysByMachine.set(e.machineId, {});
        daysByMachine.get(e.machineId)[e.reportDate.getUTCDate()] = {
            status: e.status,
            updatedAt: e.updatedAt,
            updatedBy: e.User?.username ?? null,
        };
    }

    const rows = machines.map((m) => ({
        machineId: m.id,
        name: m.name,
        code: m.code,
        machineActive: m.active,
        days: daysByMachine.get(m.id) ?? {},
    }));

    return { statusCode: 0, data: { month, lineId: line ?? null, daysInMonth: range.daysInMonth, rows } };
}

// body: { companyId, userId, month: "YYYY-MM", items: [{ machineId, day, status }] }
async function saveMonthly(body) {
    const { companyId, month, userId, items } = body
    const company = toInt(companyId);
    const range = toMonthRange(month);
    if (company === undefined) return fail("Company is required");
    if (!range) return fail("Valid month is required");
    if (!Array.isArray(items) || items.length === 0) return fail("No entries to save");

    const entries = [];
    for (const item of items) {
        const machineId = toInt(item?.machineId);
        const day = toInt(item?.day);
        if (machineId === undefined) return fail("Machine is required");
        if (day === undefined || day < 1 || day > range.daysInMonth) return fail(`Invalid day "${item?.day}"`);
        entries.push({
            machineId,
            reportDate: new Date(Date.UTC(range.year, range.month - 1, day)),
            status: String(item?.status ?? "").trim(),
        });
    }

    const error = await writeEntries(company, toInt(userId), entries);
    if (error) return error;
    return getMonthly({ query: { companyId: company, month, lineId: body.lineId } });
}

const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_REPORT_DAYS = 366;

// Summary report: one row per machine with its branch, line and the number of days it had each
// status between two dates (inclusive). entries holds the marks behind the counts, oldest first.
// Days after today are left out, so they are never counted as pending.
async function getReport(req) {
    const { companyId, fromDate, toDate } = req.query
    const company = toInt(companyId);
    const from = toReportDate(fromDate);
    const requestedTo = toReportDate(toDate);
    if (company === undefined) return fail("Company is required");
    if (!from || !requestedTo) return fail("Valid from and to dates are required");
    if (from > requestedTo) return fail("From date cannot be after To date");

    const today = todayReportDate();
    const to = requestedTo > today ? today : requestedTo;
    const days = Math.max(0, Math.round((to - from) / DAY_MS) + 1);
    if (days > MAX_REPORT_DAYS) return fail(`Select a period of ${MAX_REPORT_DAYS} days or less`);

    const entries = await prisma.machineOilLeakage.findMany({
        where: { companyId: company, reportDate: { gte: from, lte: to } },
        select: { machineId: true, reportDate: true, status: true, User: { select: { username: true } } },
        orderBy: { reportDate: "asc" },
    });
    const entriesByMachine = new Map();
    for (const e of entries) {
        if (!entriesByMachine.has(e.machineId)) entriesByMachine.set(e.machineId, []);
        entriesByMachine.get(e.machineId).push({
            date: e.reportDate.toISOString().slice(0, 10),
            status: e.status,
            by: e.User?.username ?? "",
        });
    }

    const machines = await prisma.machineMaster.findMany({
        where: {
            companyId: company,
            OR: [{ active: true }, { id: { in: [...entriesByMachine.keys()] } }],
        },
        select: {
            id: true,
            name: true,
            code: true,
            active: true,
            Line: {
                select: {
                    id: true,
                    lineName: true,
                    lineNo: true,
                    Branch: { select: { id: true, branchName: true } },
                },
            },
        },
        orderBy: [{ name: "asc" }, { code: "asc" }],
    });

    const rows = machines.map((m) => {
        const marks = entriesByMachine.get(m.id) ?? [];
        const count = (status) => marks.filter((e) => e.status === status).length;
        const last = marks[marks.length - 1];
        return {
            machineId: m.id,
            name: m.name,
            code: m.code,
            machineActive: m.active,
            lineId: m.Line?.id ?? null,
            lineName: m.Line?.lineName || m.Line?.lineNo || "",
            branchId: m.Line?.Branch?.id ?? null,
            branchName: m.Line?.Branch?.branchName ?? "",
            checked: marks.length,
            noLeak: count("NO_LEAK"),
            leak: count("LEAK"),
            underRepair: count("UNDER_REPAIR"),
            notRunning: count("NOT_RUNNING"),
            pending: Math.max(0, days - marks.length),
            lastStatus: last?.status ?? "",
            lastCheckedDate: last?.date ?? "",
            lastCheckedBy: last?.by ?? "",
            lastLeakDate: marks.filter((e) => e.status === "LEAK").pop()?.date ?? "",
            entries: marks,
        };
    });

    return { statusCode: 0, data: { fromDate, toDate: to.toISOString().slice(0, 10), days, rows } };
}

export {
    getDaily,
    saveDaily,
    getMonthly,
    saveMonthly,
    getReport,
}
