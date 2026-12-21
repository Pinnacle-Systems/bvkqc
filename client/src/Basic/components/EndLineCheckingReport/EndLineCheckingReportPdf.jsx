import React from "react";
import { Document, Page, StyleSheet, Text, View } from "@react-pdf/renderer";
import {
  DEFAULT_HOURS,
  DEFECTS,
  DEFECT_GROUPS,
  REPORT_TITLE,
  defectMapOf,
  defectPcsOf,
  defectPercentOf,
  formatDate,
  hasSubs,
  hourLabel,
  showPercent,
  totalsOf,
} from "./options";

// A4 landscape copy of the paper sheet: the same defect columns under the same headings, a row per
// hour, the TOTAL row, then Top 3 Defects / Root Cause / Corrective Action Taken and the code legend.
const LINE = "#000";
const HEAD_BG = "#f2f2f2";

// Column widths in points (usable width of A4 landscape with 18pt margins is about 806pt).
const COL = { hour: 36, defect: 19.5, prodOutput: 38, goodPcs: 34, defectPcs: 36 };
// Defect % takes the rest of the line.
// Row height leaves room for up to 12 hours on one page.
const H = { group: 12, sub: 11, item: 70, row: 23 };

const s = StyleSheet.create({
  page: { padding: 18, paddingBottom: 26, fontSize: 7, fontFamily: "Helvetica", color: "#000" },
  titleBar: { flexDirection: "row", alignItems: "center", borderWidth: 1, borderColor: LINE, borderBottomWidth: 0 },
  company: { flex: 1, fontSize: 11, fontFamily: "Helvetica-Bold", paddingHorizontal: 6, paddingVertical: 5 },
  report: { fontSize: 10, fontFamily: "Helvetica-Bold", paddingHorizontal: 8, paddingVertical: 5, borderLeftWidth: 1, borderColor: LINE },
  meta: { flexDirection: "row", borderWidth: 1, borderColor: LINE, borderBottomWidth: 0 },
  metaCell: { flex: 1, paddingHorizontal: 6, paddingVertical: 4, borderColor: LINE },
  bold: { fontFamily: "Helvetica-Bold" },
  table: { borderLeftWidth: 1, borderTopWidth: 1, borderColor: LINE },
  row: { flexDirection: "row" },
  cell: {
    borderRightWidth: 1, borderBottomWidth: 1, borderColor: LINE,
    paddingHorizontal: 1, justifyContent: "center", alignItems: "center", textAlign: "center",
  },
  head: { backgroundColor: HEAD_BG, fontFamily: "Helvetica-Bold", fontSize: 6 },
  vertical: { width: H.item - 4, transform: "rotate(-90deg)", textAlign: "center", fontSize: 5.8, fontFamily: "Helvetica-Bold" },
  small: { fontSize: 6 },
  total: { fontFamily: "Helvetica-Bold", backgroundColor: HEAD_BG },
  left: { textAlign: "left", alignItems: "flex-start", paddingHorizontal: 4 },
  bottom: { flexDirection: "row", marginTop: 6, borderLeftWidth: 1, borderTopWidth: 1, borderColor: LINE },
  legend: { marginTop: 5, fontSize: 6, color: "#333", lineHeight: 1.3 },
  footer: { position: "absolute", bottom: 8, left: 18, right: 18, flexDirection: "row", justifyContent: "space-between", fontSize: 7, color: "#555" },
});

const Cell = ({ width, height, flex, style, children }) => (
  <View
    style={[
      s.cell,
      width ? { width } : null,
      height ? { height } : null,
      flex ? { flex: 1 } : null,
      ...(Array.isArray(style) ? style : [style]),
    ]}
  >
    <Text>{children ?? ""}</Text>
  </View>
);

const columnsOf = (group) => group.subs.reduce((n, sub) => n + sub.items.length, 0);
const groupWidth = (group) => columnsOf(group) * COL.defect;
// One-column groups (M'MENT, LABEL) need a smaller heading to fit their narrow column.
const groupFont = (group) => (columnsOf(group) === 1 ? 4.2 : group.group.length > 10 ? 5.2 : 6);
const HEAD_H = H.group + H.sub + H.item;

// Three-level column headings (group, sub heading, defect) with the defect names written upwards.
const Heading = () => (
  <View style={s.row} fixed>
    <Cell width={COL.hour} height={HEAD_H} style={s.head}>HOUR</Cell>
    {DEFECT_GROUPS.map((group) => (
      <View key={group.group} style={{ width: groupWidth(group) }}>
        <Cell height={hasSubs(group) ? H.group : H.group + H.sub} style={[s.head, { fontSize: groupFont(group) }]}>
          {group.group}
        </Cell>
        {hasSubs(group) ? (
          <View style={s.row}>
            {group.subs.map((sub) => (
              <View key={sub.name} style={{ width: sub.items.length * COL.defect }}>
                <Cell height={H.sub} style={[s.head, { fontSize: 5.2 }]}>{sub.name}</Cell>
                <ItemHeads items={sub.items} />
              </View>
            ))}
          </View>
        ) : (
          <ItemHeads items={group.subs[0].items} />
        )}
      </View>
    ))}
    <Cell width={COL.prodOutput} height={HEAD_H} style={s.head}>PROD OUTPUT</Cell>
    <Cell width={COL.goodPcs} height={HEAD_H} style={s.head}>GOOD PCS</Cell>
    <Cell width={COL.defectPcs} height={HEAD_H} style={s.head}>DEFECT PCS</Cell>
    <Cell flex height={HEAD_H} style={s.head}>DEFECT %</Cell>
  </View>
);

const ItemHeads = ({ items }) => (
  <View style={s.row}>
    {items.map(([key, label]) => (
      <View key={key} style={[s.cell, s.head, { width: COL.defect, height: H.item, paddingHorizontal: 0 }]}>
        <Text style={s.vertical}>{label}</Text>
      </View>
    ))}
  </View>
);

const defectText = (cell) => {
  if (!cell || cell.qty === "" || cell.qty === undefined) return "";
  return cell.code ? `${cell.qty} ${cell.code}` : String(cell.qty);
};

/**
 * The saved report (getEndLineCheckingReportById data) as an A4 landscape PDF.
 * report.defectCodes ([[code, name]] from Defect Master) is printed as the code legend.
 */
export default function EndLineCheckingReportPdf({ report }) {
  const company = [report.companyName, report.branchName].filter(Boolean).join(" - ");
  const saved = report.hours || [];
  const count = Math.max(DEFAULT_HOURS, ...saved.map((h) => h.hourNo));
  // Like the printed form, every hour has its ruled row, filled or not.
  const hours = Array.from({ length: count }, (_, i) => {
    const h = saved.find((x) => x.hourNo === i + 1);
    return h
      ? { hourNo: h.hourNo, prodOutput: h.prodOutput, goodPcs: h.goodPcs, defects: defectMapOf(h.defects) }
      : { hourNo: i + 1, prodOutput: "", goodPcs: "", defects: {} };
  });
  const totals = totalsOf(hours);

  return (
    <Document title={`${REPORT_TITLE} ${formatDate(report.reportDate)}`}>
      <Page size="A4" orientation="landscape" style={s.page}>
        <View style={s.titleBar}>
          <Text style={s.company}>{company}</Text>
          <Text style={s.report}>{REPORT_TITLE.toUpperCase()}</Text>
        </View>
        <View style={s.meta}>
          <Text style={[s.metaCell, { borderRightWidth: 1 }]}><Text style={s.bold}>STYLE: </Text>{report.styleNo || ""}</Text>
          <Text style={[s.metaCell, { borderRightWidth: 1 }]}><Text style={s.bold}>COLOUR: </Text>{report.colour || ""}</Text>
          <Text style={[s.metaCell, { borderRightWidth: 1 }]}><Text style={s.bold}>LINE: </Text>{report.lineNo || ""}</Text>
          <Text style={s.metaCell}><Text style={s.bold}>DATE: </Text>{formatDate(report.reportDate)}</Text>
        </View>

        <View style={s.table}>
          <Heading />
          {hours.map((hour) => {
            const defectPcs = defectPcsOf(hour.prodOutput, hour.goodPcs);
            return (
              <View key={hour.hourNo} style={s.row} wrap={false}>
                <Cell width={COL.hour} height={H.row} style={s.bold}>{hourLabel(hour.hourNo)}</Cell>
                {DEFECTS.map((d) => (
                  <Cell key={d.key} width={COL.defect} height={H.row} style={s.small}>{defectText(hour.defects[d.key])}</Cell>
                ))}
                <Cell width={COL.prodOutput} height={H.row}>{hour.prodOutput}</Cell>
                <Cell width={COL.goodPcs} height={H.row}>{hour.goodPcs}</Cell>
                <Cell width={COL.defectPcs} height={H.row}>{defectPcs ?? ""}</Cell>
                <Cell flex height={H.row}>{showPercent(defectPercentOf(defectPcs, hour.prodOutput))}</Cell>
              </View>
            );
          })}
          <View style={s.row} wrap={false}>
            <Cell width={COL.hour} height={H.row} style={s.total}>TOTAL</Cell>
            {DEFECTS.map((d) => (
              <Cell key={d.key} width={COL.defect} height={H.row} style={[s.total, s.small]}>{totals.defects[d.key] || ""}</Cell>
            ))}
            <Cell width={COL.prodOutput} height={H.row} style={s.total}>{totals.prodOutput ?? ""}</Cell>
            <Cell width={COL.goodPcs} height={H.row} style={s.total}>{totals.goodPcs ?? ""}</Cell>
            <Cell width={COL.defectPcs} height={H.row} style={s.total}>{totals.defectPcs ?? ""}</Cell>
            <Cell flex height={H.row} style={s.total}>{showPercent(totals.defectPercent)}</Cell>
          </View>
        </View>

        <View wrap={false}>
          <View style={s.bottom}>
            <Cell width={210} height={14} style={s.head}>TOP 3 DEFECTS</Cell>
            <Cell width={270} height={14} style={s.head}>ROOT CAUSE</Cell>
            <Cell flex height={14} style={s.head}>CORRECTIVE ACTION TAKEN</Cell>
          </View>
          {[1, 2, 3].map((n) => (
            <View key={n} style={[s.row, { borderLeftWidth: 1, borderColor: LINE }]}>
              <Cell width={210} height={20} style={s.left}>{report[`topDefect${n}`]}</Cell>
              <Cell width={270} height={20} style={s.left}>{report[`rootCause${n}`]}</Cell>
              <Cell flex height={20} style={s.left}>{report[`correctiveAction${n}`]}</Cell>
            </View>
          ))}
          <Text style={s.legend}>{(report.defectCodes || []).map(([code, name]) => `${code}-${name}`).join(",  ")}</Text>
        </View>

        <View style={s.footer} fixed>
          <Text>{REPORT_TITLE} - {formatDate(report.reportDate)} - Line {report.lineNo || ""} - {report.styleNo || ""}</Text>
          <Text render={({ pageNumber, totalPages }) => `Page ${pageNumber} of ${totalPages}`} />
        </View>
      </Page>
    </Document>
  );
}
