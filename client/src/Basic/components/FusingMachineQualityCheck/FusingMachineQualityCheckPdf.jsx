import React from "react";
import { Document, Page, StyleSheet, Text, View } from "@react-pdf/renderer";
import { READING_FIELDS, READING_GROUPS, REPORT_TITLE, formatDate, groupRows, resultLabel, shortTime, showReading } from "./options";

// A4 landscape copy of the paper sheet: same columns in the same order, Machine No and Operator Name
// written once over the consecutive rows of the same machine and operator, as on paper.
const LINE = "#000";
const HEAD_BG = "#f2f2f2";
const MIN_ROWS = 8; // like the printed form, a short sheet still has ruled rows to write on

// Column widths in points (usable width of A4 landscape with 18pt margins is about 806pt).
const COL = { machine: 70, operator: 70, time: 58, style: 60, colour: 50, reading: 30, remarks: 104, result: 34 };
// Corrective Action takes the rest of the line.

const s = StyleSheet.create({
  page: { padding: 18, fontSize: 7.5, fontFamily: "Helvetica", color: "#000" },
  titleBar: { flexDirection: "row", alignItems: "center", borderWidth: 1, borderColor: LINE, borderBottomWidth: 0 },
  company: { flex: 1, fontSize: 11, fontFamily: "Helvetica-Bold", paddingHorizontal: 6, paddingVertical: 5 },
  report: { fontSize: 11, fontFamily: "Helvetica-Bold", paddingHorizontal: 8, paddingVertical: 5, borderLeftWidth: 1, borderColor: LINE },
  meta: { flexDirection: "row", borderLeftWidth: 1, borderColor: LINE },
  metaCell: { paddingHorizontal: 6, paddingVertical: 5, borderColor: LINE },
  bold: { fontFamily: "Helvetica-Bold" },
  table: { borderLeftWidth: 1, borderTopWidth: 1, borderColor: LINE },
  row: { flexDirection: "row" },
  cell: {
    borderRightWidth: 1, borderBottomWidth: 1, borderColor: LINE,
    paddingHorizontal: 2, paddingVertical: 3, justifyContent: "center", textAlign: "center", minHeight: 16,
  },
  head: { backgroundColor: HEAD_BG, fontFamily: "Helvetica-Bold", fontSize: 7 },
  left: { textAlign: "left" },
  notOk: { color: "#b91c1c", fontFamily: "Helvetica-Bold" },
  footer: { position: "absolute", bottom: 8, left: 18, right: 18, flexDirection: "row", justifyContent: "space-between", fontSize: 7, color: "#555" },
});

const Cell = ({ width, flex, style, children }) => (
  <View style={[s.cell, width ? { width } : null, flex ? { flex: 1 } : null, ...(Array.isArray(style) ? style : [style])]}>
    <Text>{children ?? ""}</Text>
  </View>
);

const readingWidth = (fields) => fields.length * COL.reading;

// Two-level column headings, repeated at the top of every page.
const Heading = () => (
  <View style={s.row} fixed>
    <Cell width={COL.machine} style={s.head}>Machine No</Cell>
    <Cell width={COL.operator} style={s.head}>Operator Name</Cell>
    <Cell width={COL.time} style={s.head}>Time</Cell>
    <Cell width={COL.style} style={s.head}>Style No</Cell>
    <Cell width={COL.colour} style={s.head}>Colour</Cell>
    {READING_GROUPS.map(([group, fields]) => (
      <View key={group} style={{ width: readingWidth(fields) }}>
        <Cell style={s.head}>{group}</Cell>
        <View style={s.row}>
          {fields.map(([field, label]) => (
            <Cell key={field} width={COL.reading} style={s.head}>{label}</Cell>
          ))}
        </View>
      </View>
    ))}
    <Cell width={COL.remarks} style={s.head}>Remarks</Cell>
    <Cell width={COL.result} style={s.head}>Result</Cell>
    <Cell flex style={s.head}>If Fail - Corrective Action</Cell>
  </View>
);

// The cells right of Operator Name for one check.
const CheckCells = ({ row }) => {
  const notOk = row.result === "NOT_OK";
  return (
    <View style={s.row}>
      <Cell width={COL.time}>{row.hourFrom ? `${shortTime(row.hourFrom)} - ${shortTime(row.hourTo)}` : ""}</Cell>
      <Cell width={COL.style}>{row.styleNo}</Cell>
      <Cell width={COL.colour}>{row.colour}</Cell>
      {READING_FIELDS.map(({ field }) => (
        <Cell key={field} width={COL.reading}>{showReading(row[field])}</Cell>
      ))}
      <Cell width={COL.remarks} style={s.left}>{row.remarks}</Cell>
      <Cell width={COL.result} style={notOk ? s.notOk : null}>{resultLabel(row.result)}</Cell>
      <Cell flex style={s.left}>{row.correctiveAction}</Cell>
    </View>
  );
};

/** The saved report (getFusingMachineQualityCheckById data) as an A4 landscape PDF. */
export default function FusingMachineQualityCheckPdf({ report }) {
  const company = [report.companyName, report.branchName].filter(Boolean).join(" - ");
  const rows = [...(report.rows || [])];
  while (rows.length < MIN_ROWS) rows.push({});
  const groups = groupRows(rows);

  return (
    <Document title={`${REPORT_TITLE} ${formatDate(report.reportDate)}`}>
      <Page size="A4" orientation="landscape" style={s.page}>
        <View style={s.titleBar}>
          <Text style={s.company}>{company}</Text>
          <Text style={s.report}>{REPORT_TITLE.toUpperCase()}</Text>
          <View style={s.meta}>
            <Text style={[s.metaCell, { borderRightWidth: 1 }]}>
              <Text style={s.bold}>TEAM NO: </Text>{report.teamNo || ""}
            </Text>
            <Text style={s.metaCell}>
              <Text style={s.bold}>DATE: </Text>{formatDate(report.reportDate)}
            </Text>
          </View>
        </View>

        <View style={s.table}>
          <Heading />
          {groups.map((group, g) => (
            <View key={g} style={s.row} wrap={false}>
              <Cell width={COL.machine}>{group.rows[0].row.machineNo}</Cell>
              <Cell width={COL.operator}>{group.rows[0].row.operatorName}</Cell>
              <View style={{ flex: 1 }}>
                {group.rows.map(({ row, sno }) => (
                  <CheckCells key={sno} row={row} />
                ))}
              </View>
            </View>
          ))}
        </View>

        <View style={s.footer} fixed>
          <Text>{REPORT_TITLE} - {formatDate(report.reportDate)} - Team {report.teamNo || ""}</Text>
          <Text render={({ pageNumber, totalPages }) => `Page ${pageNumber} of ${totalPages}`} />
        </View>
      </Page>
    </Document>
  );
}
