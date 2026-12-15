import { Router } from 'express';
import fs from 'fs';
const router = Router();
import multerUpload from '../utils/multerUpload.js';

// multer's disk storage does not create its target folder; attachments would fail with ENOENT on a fresh checkout.
fs.mkdirSync('./uploads', { recursive: true });

import { get, getOne, getSearch, create, update, remove, upload, uploadAttachment } from '../controllers/partyMaster.controller.js';

router.patch('/upload/:id', multerUpload.single('image'), upload);

// One attachment file per request; the form then saves the returned file name with the party.
router.post('/attachment', multerUpload.single('file'), uploadAttachment);

router.post('/', create);

router.get('/', get);

router.get('/:id', getOne);

router.get('/search/:searchKey', getSearch);

router.put('/:id', update);

router.delete('/:id', remove);

export default router;