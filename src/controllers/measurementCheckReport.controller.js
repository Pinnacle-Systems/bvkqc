import { Prisma } from '@prisma/client'

import { get as _get, getOne as _getOne, template as _template,
    create as _create, update as _update, remove as _remove } from '../services/measurementCheckReport.service.js';

// Every handler answers with HTTP 200 and { statusCode, data | message }, like the other masters.
function handleError(res, error) {
    console.error(`Error`, error.message);
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025') {
        return res.json({ statusCode: 1, message: `Record Not Found` });
    }
    return res.json({ statusCode: 1, message: error.message });
}

const handle = (work) => async (req, res) => {
    try {
        res.json(await work(req));
    } catch (err) {
        handleError(res, err);
    }
}

const get = handle((req) => _get(req));
const template = handle((req) => _template(req));
const getOne = handle((req) => _getOne(req.params.id));
const create = handle((req) => _create(req.body));
const update = handle((req) => _update(req.params.id, req.body));
const remove = handle((req) => _remove(req.params.id));

export { get, getOne, template, create, update, remove }
