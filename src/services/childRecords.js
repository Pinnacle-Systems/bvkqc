// Shared "does this master row have child records?" flag for the Master list APIs.
//
// The master list screens disable the Delete icon from `hasChildRecords`, so the list response carries it
// and no per-row check is needed when the icon is clicked.
//
//   const rows = await prisma.state.findMany({ ... });          // must include `id`
//   return { statusCode: 0, data: await withChildRecordFlag(rows, prisma.state, ["city"]) };
//
// `relations` are the to-many relation field names on the parent model (see schema.prisma); a row has
// child records when ANY of them has at least one row. This is ONE extra query for the whole list:
// Prisma turns `{ rel: { some: {} } }` into an EXISTS sub-select and only the matching parent ids come
// back (never the child rows), so there is no N+1 and no child table is loaded.
async function withChildRecordFlag(rows, delegate, relations) {
    if (!rows?.length) return rows;
    const withChildren = await delegate.findMany({
        where: {
            id: { in: rows.map((row) => row.id) },
            OR: relations.map((relation) => ({ [relation]: { some: {} } })),
        },
        select: { id: true },
    });
    const ids = new Set(withChildren.map((row) => row.id));
    return rows.map((row) => ({ ...row, hasChildRecords: ids.has(row.id) }));
}

export { withChildRecordFlag };
