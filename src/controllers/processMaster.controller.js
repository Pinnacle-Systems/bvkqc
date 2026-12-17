import { Prisma } from '@prisma/client'

import { get as _get, getOne as _getOne, getSearch as _getSearch,
    create as _create, update as _update, remove as _remove } from '../services/processMaster.service.js';

// Every handler answers with HTTP 200 and { statusCode, data | message }, like the other masters.
function handleError(res, error) {
    console.error(`Error`, error.message);
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
        if (error.code === 'P2002') {
            return res.json({ statusCode: 1, message: `CODE Already exists` });
        }
        if (error.code === 'P2025') {
            return res.json({ statusCode: 1, message: `Record Not Found` });
        }
        if (error.code === 'P2003') {
            return res.json({ statusCode: 1, message: `Cannot delete - child records exist for this process. Make it Inactive instead.` });
        }
    }
    return res.json({ statusCode: 1, message: error.message });
}

async function get(req, res) {
    try {
        res.json(await _get(req));
    } catch (err) {
        handleError(res, err);
    }
}

async function getOne(req, res) {
    try {
        res.json(await _getOne(req.params.id));
    } catch (err) {
        handleError(res, err);
    }
}

async function getSearch(req, res) {
    try {
        res.json(await _getSearch(req));
    } catch (err) {
        handleError(res, err);
    }
}

async function create(req, res) {
    try {
        res.json(await _create(req.body));
    } catch (err) {
        handleError(res, err);
    }
}

async function update(req, res) {
    try {
        res.json(await _update(req.params.id, req.body));
    } catch (err) {
        handleError(res, err);
    }
}

async function remove(req, res) {
    try {
        res.json(await _remove(req.params.id));
    } catch (err) {
        handleError(res, err);
    }
}

export { get, getOne, getSearch, create, update, remove }
