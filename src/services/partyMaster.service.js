import { PrismaClient } from '@prisma/client'
import { NoRecordFound } from '../configs/Responses.js';
import { exclude, getRemovedItems } from '../utils/helper.js';
import { withChildRecordFlag } from './childRecords.js';


const prisma = new PrismaClient()


async function get(req) {
    const { companyId, active } = req.query


    const data = await prisma.party.findMany({
        where: {
            active: active ? Boolean(active) : undefined,
        },
        include: {

            City: {
                select: {
                    name: true,
                    state: true
                }
            },
            BranchType: { select: { name: true } },
        }

    });
    return { statusCode: 0, data: await withChildRecordFlag(data, prisma.party, ["Branches", "BillEntry", "Manufacture", "Vendor", "Product", "Allocation"]) };
}


async function getOne(id) {
    const childRecord = 0;
    const data = await prisma.party.findUnique({
        where: {
            id: parseInt(id)
        },
        include: {
            City: {
                select: {
                    name: true,
                    state: true
                }
            },
            PartyAttachment: { orderBy: { id: "asc" } },
            PartyItemType: { orderBy: { id: "asc" } },
        }
    })
    if (!data) return NoRecordFound("party");
    return { statusCode: 0, data: { ...data, ...{ childRecord } } };
}

async function getSearch(req) {
    const { searchKey } = req.params
    const { companyId, active } = req.query
    const data = await prisma.party.findMany({
        where: {
            companyId: companyId ? parseInt(companyId) : undefined,
            active: active ? Boolean(active) : undefined,
            OR: [
                {
                    name: {
                        contains: searchKey,
                    },
                },
                {
                    code: {
                        contains: searchKey,
                    },
                },
            ],
        }
    })
    return { statusCode: 0, data: await withChildRecordFlag(data, prisma.party, ["Branches", "BillEntry", "Manufacture", "Vendor", "Product", "Allocation"]) };
}



export async function upload(req) {
    const { id } = req.params

    const { isDelete } = req.body
    const data = await prisma.party.update({
        where: {
            id: parseInt(id)
        },
        data: {
            logo: (isDelete && JSON.parse(isDelete)) ? "" : req.file.filename,
        }
    }
    )
    return { statusCode: 0, data };
}

// Stores one attachment file (multer already wrote it to ./uploads) and returns the saved file name.
// The party form uploads each picked file here, then sends the { name, filePath } rows with the party save.
export async function uploadAttachment(req) {
    if (!req.file) return { statusCode: 1, message: "No file received" };
    return { statusCode: 0, data: { filePath: req.file.filename, fileName: req.file.originalname } };
}

// Fields added for the full Add Party form. All optional, so existing records stay valid.
function extraFields(body) {
    const {
        contactPersonName, landMark, designation, department, contactNumber,
        aadharNo, msmeNo, bankname, bankBranchName, accountNumber, ifscCode, isBranch,
    } = body;
    return {
        contactPersonName: contactPersonName || null,
        landMark: landMark || null,
        designation: designation || null,
        department: department || null,
        contactNumber: contactNumber || null,
        aadharNo: aadharNo || null,
        msmeNo: msmeNo || null,
        bankname: bankname || null,
        bankBranchName: bankBranchName || null,
        accountNumber: accountNumber || null,
        ifscCode: ifscCode || null,
        isBranch: isBranch ?? false,
    };
}

// attachments: [{ name, filePath }]  ->  rows (blank rows without a file are dropped)
function attachmentRows(list) {
    return (Array.isArray(list) ? list : [])
        .filter((item) => item?.filePath)
        .map((item) => ({ name: item.name || null, filePath: item.filePath }));
}

// itemTypes: [{ label, value }] (multi-select shape)  ->  rows
function itemTypeRows(list) {
    return (Array.isArray(list) ? list : [])
        .filter((item) => item?.value)
        .map((item) => ({ name: item.label ?? item.name ?? item.value, value: item.value }));
}

async function create(body) {
  const {
    name, code, aliasName, displayName, address, email,
    isSupplier, isBuyer, isClient, isIgst,
    processDetails, mailId, cityId, pincode,
    panNo, tinNo, cstNo, cstDate, yarn, fabric,
    cinNo, faxNo, website, partyType, gstNo,
    currencyId, costCode,
    accessoryGroup,
    companyId, active, userId,
    parentId, branchTypeId, attachments, itemTypes,
  } = await body;

  const isBranch = body.isBranch ?? false;
  const attachmentData = attachmentRows(attachments);
  const itemTypeData = itemTypeRows(itemTypes);

  const data = await prisma.party.create({
    data: {
      name,
      code: code || null,
      aliasName: aliasName || null,
      displayName: displayName || null,
      address: address || null,
      email: email || null,
      isSupplier: isSupplier ?? false,
  isClient: isClient ?? false,
      isIgst: isIgst ?? false,
      mailId: mailId || null,
City: cityId ? { connect: { id: parseInt(cityId) } } : undefined,
      pincode: pincode ? parseInt(pincode) : undefined,
      panNo: panNo || null,
      tinNo: tinNo || null,
      cstNo: cstNo || null,
      cstDate: cstDate ? new Date(cstDate) : null,
      cinNo: cinNo || null,
      faxNo: faxNo || null,
      website: website || null,
      gstNo: gstNo || null,
      costCode: costCode || null,
      active: active ?? true,
      yarn: yarn ?? false,
      fabric: fabric ?? false,
      accessoryGroup: accessoryGroup ?? false,
      partyType: partyType || null,
      ...extraFields(body),
      Company: companyId ? { connect: { id: parseInt(companyId) } } : undefined,
      createdBy: userId ? { connect: { id: parseInt(userId) } } : undefined,
      Currency: currencyId ? { connect: { id: parseInt(currencyId) } } : undefined,
      Parent: isBranch && parentId ? { connect: { id: parseInt(parentId) } } : undefined,
      BranchType: isBranch && branchTypeId ? { connect: { id: parseInt(branchTypeId) } } : undefined,
      PartyAttachment: attachmentData.length ? { create: attachmentData } : undefined,
      PartyItemType: itemTypeData.length ? { create: itemTypeData } : undefined,
    },
  });

  return { statusCode: 0, data };
}

async function update(id, body) {
  const {
    name, code, aliasName, displayName, address,
    isSupplier, isBuyer, isClient, isIgst,
    processDetails, mailId, cityId, pincode,
    panNo, tinNo, cstNo, cstDate, yarn, fabric,
    accessoryGroup, accessoryItemList, cinNo, faxNo,
    email, website, shippingAddress, contactDetails,
    isContactOnly = false, partyType, gstNo,
    isLeadForm = false, companyId, active, userId,
    currencyId, parentId, branchTypeId, attachments, itemTypes,
  } = await body;

  const dataFound = await prisma.party.findUnique({
    where: { id: parseInt(id) },
    include: {
      City: { select: { name: true, state: true } },
    },
  });

  if (!dataFound) return NoRecordFound("party");

  const isBranch = body.isBranch ?? false;
  if (isBranch && parentId && parseInt(parentId) === parseInt(id)) {
    return { statusCode: 1, message: "A party cannot be its own parent" };
  }

  const baseData = {
    name,
    code: code || null,
    aliasName: aliasName || null,
    displayName: displayName || null,
    address: address || null,
    isSupplier: isSupplier ?? false,
    isClient: isClient ?? false,
    isIgst: isIgst ?? false,
    mailId: mailId || null,
City: cityId ? { connect: { id: parseInt(cityId) } } : undefined,
    pincode: pincode ? parseInt(pincode) : undefined,
    panNo: panNo || null,
    tinNo: tinNo || null,
    cstNo: cstNo || null,
    cstDate: cstDate ? new Date(cstDate) : null,
    cinNo: cinNo || null,
    faxNo: faxNo || null,
    email: email || null,
    website: website || null,
    gstNo: gstNo || null,
    yarn: yarn ?? false,
    fabric: fabric ?? false,
    accessoryGroup: accessoryGroup ?? false,
    partyType: partyType || null,
    active: active ?? true,
    ...extraFields(body),
    Currency: currencyId ? { connect: { id: parseInt(currencyId) } } : undefined,
    Parent: isBranch && parentId ? { connect: { id: parseInt(parentId) } } : { disconnect: true },
    BranchType: isBranch && branchTypeId ? { connect: { id: parseInt(branchTypeId) } } : { disconnect: true },
      ...(userId && {
      createdBy: { connect: { id: parseInt(userId) } },
    }),
  };

  const data = await prisma.$transaction(async (tx) => {
    // Attachments / item types are replaced as a set, only when the client sent them.
    if (Array.isArray(attachments)) {
      await tx.partyAttachment.deleteMany({ where: { partyId: parseInt(id) } });
      const rows = attachmentRows(attachments);
      if (rows.length) baseData.PartyAttachment = { create: rows };
    }
    if (Array.isArray(itemTypes)) {
      await tx.partyItemType.deleteMany({ where: { partyId: parseInt(id) } });
      const rows = itemTypeRows(itemTypes);
      if (rows.length) baseData.PartyItemType = { create: rows };
    }
    return await tx.party.update({
      where: { id: parseInt(id) },
      data: baseData,
    });
  });

  return { statusCode: 0, data };
}


async function remove(id) {
    const data = await prisma.party.delete({
        where: {
            id: parseInt(id)
        },
    })
    return { statusCode: 0, data };
}

export {
    get,
    getOne,
    getSearch,
    create,
    update,
    remove
}
