import { PrismaClient } from '@prisma/client'

const prisma = new PrismaClient()

const PAGE_TYPES = ["Masters", "Transactions", "Reports", "AdminAccess"];

// Sidebar menu for one PageType: active PageGroups of that type, each with only its active Pages,
// ordered by id. Groups without any active page are dropped (Page: { some }).
// Permission: default admin sees every active page; any other user only gets the pages their
// role can read (RoleOnPage.read), same rule the sidebar used before.
async function getMenu(req) {
    const { type } = req.params;
    if (!PAGE_TYPES.includes(type)) return { statusCode: 1, message: "Invalid menu type" };

    const { roleId, isAdmin } = req.query;
    const admin = isAdmin === "true" || isAdmin === "1";
    const roleIdInt = parseInt(roleId);
    if (!admin && Number.isNaN(roleIdInt)) return { statusCode: 0, data: [] };

    const pageWhere = {
        active: true,
        ...(admin ? {} : { RoleOnPage: { some: { roleId: roleIdInt, read: true } } }),
    };
    const groups = await prisma.pageGroup.findMany({
        where: { type, active: true, Page: { some: pageWhere } },
        orderBy: { id: "asc" },
        select: {
            id: true,
            name: true,
            Page: {
                where: pageWhere,
                orderBy: { id: "asc" },
                select: { id: true, name: true, link: true, type: true, pageGroupId: true },
            },
        },
    });
    const data = groups.map(({ Page, ...group }) => ({ ...group, pages: Page }));
    return { statusCode: 0, data };
}

export { getMenu };
