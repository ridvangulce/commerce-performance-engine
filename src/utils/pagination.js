const { HttpError, isId } = require('./http');

/**
 * A cursor holds the sort it was created for, plus the sort value and id of the
 * last row on the page. The id breaks ties between rows with the same value.
 */
function encodeCursor(sort, value, id) {
    return Buffer.from(JSON.stringify([sort, value, id])).toString('base64url');
}

function decodeCursor(cursor, sort) {
    if (cursor === undefined) return null;

    let decoded;
    try {
        decoded = JSON.parse(Buffer.from(cursor, 'base64url').toString());
    } catch {
        decoded = null;
    }

    if (!Array.isArray(decoded) || typeof decoded[1] !== 'string' || !isId(decoded[2])) {
        throw new HttpError(400, 'Invalid cursor.');
    }
    if (decoded[0] !== sort) {
        throw new HttpError(400, 'This cursor belongs to a different sort order.');
    }
    return { value: decoded[1], id: decoded[2] };
}

/**
 * Expects limit + 1 rows, each with a cursor_value column. The extra row only
 * tells us whether there is a next page.
 */
function buildPage(rows, limit, sort) {
    const hasMore = rows.length > limit;
    const page = rows.slice(0, limit);
    const last = page[page.length - 1];

    return {
        data: page.map(({ cursor_value, ...row }) => row),
        pagination: {
            limit,
            nextCursor: hasMore ? encodeCursor(sort, last.cursor_value, last.id) : null,
            hasMore,
        },
    };
}

module.exports = { decodeCursor, buildPage };
