import { Prisma } from '@prisma/client'

import {
    getDaily as _getDaily,
    saveDaily as _saveDaily,
    getMonthly as _getMonthly,
    saveMonthly as _saveMonthly,
    getReport as _getReport,
} from '../services/machineOilLeakage.service.js';

// Every handler answers with HTTP 200 and { statusCode, data | message }, like the other screens.
function handleError(res, error) {
    console.error(`Error`, error.message);
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
        if (error.code === 'P2002') {
            return res.json({ statusCode: 1, message: `Entry Already exists for this machine and date` });
        }
        if (error.code === 'P2003') {
            return res.json({ statusCode: 1, message: `Machine Record Not Found` });
        }
    }
    return res.json({ statusCode: 1, message: error.message });
}

const handle = (fn, from) => async (req, res) => {
    try {
        res.json(await fn(from(req)));
    } catch (err) {
        handleError(res, err);
    }
};

const getDaily = handle(_getDaily, (req) => req);
const saveDaily = handle(_saveDaily, (req) => req.body);
const getMonthly = handle(_getMonthly, (req) => req);
const saveMonthly = handle(_saveMonthly, (req) => req.body);
const getReport = handle(_getReport, (req) => req);

export { getDaily, saveDaily, getMonthly, saveMonthly, getReport }
