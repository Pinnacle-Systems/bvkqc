import { PrismaClient } from '@prisma/client'

const prisma = new PrismaClient()

// Status codes QC can pick. Keep in step with STATUS_OPTIONS in the client page.
const STATUSES = ["NO_LEAK", "LEAK", "UNDER_REPAIR", "NOT_RUNNING"];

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

export {
    getDaily,
    saveDaily,
    getMonthly,
    saveMonthly,
}
