import { Router } from 'express';
const router = Router();
import { getDaily, saveDaily, getMonthly, saveMonthly } from '../controllers/machineOilLeakage.controller.js';

router.get('/daily', getDaily);

router.post('/daily', saveDaily);

router.get('/monthly', getMonthly);

router.post('/monthly', saveMonthly);

export default router;
