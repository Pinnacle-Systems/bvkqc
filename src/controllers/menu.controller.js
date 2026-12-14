import { getMenu as _getMenu } from '../services/menu.service.js';

// Answers with HTTP 200 and { statusCode, data | message }, like the other modules.
async function getMenu(req, res) {
    try {
        res.json(await _getMenu(req));
    } catch (err) {
        console.error(`Error`, err.message);
        res.json({ statusCode: 1, message: err.message });
    }
}

export { getMenu };
