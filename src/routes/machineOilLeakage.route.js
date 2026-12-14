import { Router } from 'express';
const router = Router();
import { getDaily, saveDaily, getMonthly, saveMonthly } from '../controllers/machineOilLeakage.controller.js';

// GET  /machineOilLeakage/daily?companyId=1&date=2026-12-12  -> all machines with that day's status
router.get('/daily', getDaily);

// POST /machineOilLeakage/daily  { companyId, date, userId, items: [{ machineId, status }] }
router.post('/daily', saveDaily);

// GET  /machineOilLeakage/monthly?companyId=1&month=2026-12  -> all machines with a status per day
router.get('/monthly', getMonthly);

// POST /machineOilLeakage/monthly  { companyId, month, userId, items: [{ machineId, day, status }] }
router.post('/monthly', saveMonthly);

export default router;
