import { Router } from 'express';
const router = Router();
import { getMenu } from '../controllers/menu.controller.js';

// GET /menu/Masters  |  /menu/Transactions   (?roleId=&isAdmin=)
router.get('/:type', getMenu);

export default router;
