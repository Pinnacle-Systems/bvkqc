import {
    get as _get,
    getOne as _getOne,
    create as _create,
    update as _update,
    remove as _remove,
} from '../services/branchType.service.js';

// Answers with HTTP 200 and { statusCode, data | message }, like the other modules.
const handler = (fn) => async (req, res) => {
    try {
        res.json(await fn(req));
    } catch (err) {
        console.error(`Error`, err.message);
        res.json({ statusCode: 1, message: err.message });
    }
};

const get = handler((req) => _get(req));
const getOne = handler((req) => _getOne(req.params.id));
const create = handler((req) => _create(req.body));
const update = handler((req) => _update(req.params.id, req.body));
const remove = handler((req) => _remove(req.params.id));

export { get, getOne, create, update, remove };
