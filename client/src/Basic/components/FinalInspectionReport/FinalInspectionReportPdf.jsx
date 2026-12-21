import React from "react";
import { Document, Page, StyleSheet, Text, View } from "@react-pdf/renderer";
import { AUDIT_ROUNDS, PARTICULAR_COLUMNS, REPORT_TITLE, RESULTS, SHIPMENT_MODES, formatDate, parseCartonNumbers, totalsOf } from "./options";

// A4 portrait copy of the BVK paper sheet: order details, particulars, defects (critical / major / minor)
// with the observed and allowed totals, the AQL sampling, comments, cartons drawn per shipment mode,
// the inspection result and the signature boxes.
const LINE = "#1f2937";
const BAR = "#1d6fb8";
const HEAD_BG = "#e8f1fa";
const MIN_DEFECT_ROWS = 16;

const s = StyleSheet.create({
  page: { padding: 22, paddingBottom: 30, fontSize: 8, fontFamily: "Helvetica", color: "#000" },
  top: { flexDirection: "row", alignItems: "center", borderWidth: 1, borderColor: LINE, borderBottomWidth: 0 },
  titleBox: { flex: 1, alignItems: "center", paddingVertical: 5 },
  company: { fontSize: 13, fontFamily: "Helvetica-Bold" },
  title: { fontSize: 10, fontFamily: "Helvetica-Bold", marginTop: 2 },
  modes: { width: 70, paddingHorizontal: 6, paddingVertical: 3, gap: 3 },
  row: { flexDirection: "row" },
  box: { borderWidth: 1, borderColor: LINE },
  cell: {
    borderRightWidth: 1, borderBottomWidth: 1, borderColor: LINE,
    paddingHorizontal: 3, justifyContent: "center", minHeight: 17,
  },
  label: { backgroundColor: HEAD_BG, fontFamily: "Helvetica-Bold", fontSize: 7 },
  center: { alignItems: "center", textAlign: "center" },
  bar: { backgroundColor: BAR, color: "#fff", fontFamily: "Helvetica-Bold", textAlign: "center", paddingVertical: 3, fontSize: 8.5 },
  head: { backgroundColor: HEAD_BG, fontFamily: "Helvetica-Bold", fontSize: 7.5 },
  bold: { fontFamily: "Helvetica-Bold" },
  tick: { flexDirection: "row", alignItems: "center", gap: 3, marginVertical: 1.5 },
  square: { width: 8, height: 8, borderWidth: 0.8, borderColor: LINE, alignItems: "center", justifyContent: "center" },
  squareFill: { width: 5, height: 5, backgroundColor: "#000" },
  result: { width: 64, height: 18, borderWidth: 1, borderColor: LINE, alignItems: "center", justifyContent: "center", marginBottom: 3 },
  chosen: { borderWidth: 2, backgroundColor: "#dbeafe" },
  sign: { flex: 1, borderRightWidth: 1, borderColor: LINE, height: 46, justifyContent: "flex-end" },
  signName: { textAlign: "center", fontSize: 7.5, marginBottom: 3 },
  signBar: { backgroundColor: BAR, color: "#fff", fontFamily: "Helvetica-Bold", textAlign: "center", paddingVertical: 2.5, fontSize: 8 },
  footer: { position: "absolute", bottom: 10, left: 22, right: 22, flexDirection: "row", justifyContent: "space-between", fontSize: 7, color: "#555" },
});

const Cell = ({ width, flex, style, children, height }) => (
  <View style={[s.cell, width ? { width } : null, flex ? { flex } : null, height ? { minHeight: height } : null, ...(Array.isArray(style) ? style : [style])]}>
    <Text>{children ?? ""}</Text>
  </View>
);

const Tick = ({ on, children }) => (
  <View style={s.tick}>
    <View style={s.square}>{on ? <View style={s.squareFill} /> : null}</View>
    <Text style={{ fontSize: 7 }}>{children}</Text>
  </View>
);

// Label / value pairs of the header grid: [label, value] (value may be a node).
const Pair = ({ label, value, labelWidth = 62, flex = 1 }) => (
  <View style={[s.row, { flex }]}>
    <Cell width={labelWidth} style={s.label}>{label}</Cell>
    <View style={[s.cell, { flex: 1 }]}>{typeof value === "string" || typeof value === "number" ? <Text>{value}</Text> : value}</View>
  </View>
);

/** The saved report (getFinalInspectionReportById data) as an A4 portrait PDF. */
export default function FinalInspectionReportPdf({ report }) {
  const defects = report.defects || [];
  const totals = totalsOf(defects);
  const padded = [...defects, ...Array.from({ length: Math.max(0, MIN_DEFECT_ROWS - defects.length) }, () => null)];
  const particulars = new Set(report.particulars || []);
  const totalCartons = report.totalCartons || "";
  const show = (n) => (n ? String(n) : "");

  return (
    <Document title={`${REPORT_TITLE} ${report.poNumber || ""} ${formatDate(report.auditDate)}`}>
      <Page size="A4" style={s.page}>
        {/* Title with the shipment mode boxes */}
        <View style={s.top}>
          <View style={s.titleBox}>
            <Text style={s.company}>{report.companyName || ""}</Text>
            <Text style={s.title}>{REPORT_TITLE.toUpperCase()}</Text>
          </View>
          <View style={s.modes}>
            <Tick on={report.bySea}>SEA</Tick>
            <Tick on={report.byAir}>AIR</Tick>
          </View>
        </View>

        {/* Order details */}
        <View style={{ borderLeftWidth: 1, borderTopWidth: 1, borderColor: LINE }}>
          <View style={s.row}>
            <Pair label="Supplier Name" value={report.supplierName} />
            <Pair label="Style No" value={report.styleNo} labelWidth={46} />
            <Pair label="PO Number" value={report.poNumber} labelWidth={50} />
            <Pair label="Audit Date" value={formatDate(report.auditDate)} labelWidth={50} />
          </View>
          <View style={s.row}>
            <Pair label="Buyer Name" value={report.buyerName} />
            <Pair label="Category" value={report.category} labelWidth={46} />
            <Pair label="Inspector" value={report.inspectorName} labelWidth={50} flex={2} />
          </View>
          <View style={s.row}>
            <Pair
              label="Audit Round"
              value={
                <View>
                  {AUDIT_ROUNDS.map(([value, label]) => (
                    <Tick key={value} on={Number(report.auditRound) === value}>{label.toUpperCase()}</Tick>
                  ))}
                </View>
              }
            />
            <Pair label="Style Name" value={report.styleName} labelWidth={46} />
            <Pair label="Order Qty" value={show(report.orderQty)} labelWidth={50} />
            <Pair label="Packed Qty" value={show(report.packedQty)} labelWidth={50} />
          </View>
          <View style={s.row}>
            <Pair label="Colours" value={report.colours} />
          </View>
        </View>

        {/* Particulars */}
        <View style={[s.box, { borderTopWidth: 0 }]}>
          <Text style={s.bar}>Particulars</Text>
          <View style={[s.row, { paddingHorizontal: 6, paddingVertical: 3 }]}>
            {PARTICULAR_COLUMNS.map((column, c) => (
              <View key={c} style={{ flex: 1 }}>
                {column.map(([key, label]) => (
                  <Tick key={key} on={particulars.has(key)}>{label}</Tick>
                ))}
              </View>
            ))}
          </View>
        </View>

        {/* Defects */}
        <View style={{ borderLeftWidth: 1, borderColor: LINE }}>
          <View style={s.row}>
            <Cell width={34} height={26} style={[s.head, s.center]}>S.NO</Cell>
            <Cell flex={1} height={26} style={[s.head, s.center]}>DEFECTS TYPE</Cell>
            <View style={{ width: 186 }}>
              <Cell style={[s.head, s.center]} height={13}>NUMBER OF DEFECTS</Cell>
              <View style={s.row}>
                {["CRITICAL", "MAJOR", "MINOR"].map((h) => (
                  <Cell key={h} width={62} height={13} style={[s.head, s.center]}>{h}</Cell>
                ))}
              </View>
            </View>
          </View>
          {padded.map((d, i) => (
            <View key={i} style={s.row} wrap={false}>
              <Cell width={34} style={s.center}>{d ? String(i + 1) : ""}</Cell>
              <Cell flex={1}>{d ? d.defectName : ""}</Cell>
              {["critical", "major", "minor"].map((kind) => (
                <Cell key={kind} width={62} style={s.center}>{d ? show(d[kind]) : ""}</Cell>
              ))}
            </View>
          ))}
          {[
            ["TOTAL DEFECTS OBSERVED", [totals.critical, totals.major, totals.minor]],
            ["TOTAL DEFECTS ALLOWED", [report.allowedCritical, report.allowedMajor, report.allowedMinor]],
          ].map(([label, values]) => (
            <View key={label} style={s.row} wrap={false}>
              <Cell flex={1} style={[s.bold, { alignItems: "flex-end" }]}>{label}</Cell>
              {values.map((v, k) => (
                <Cell key={k} width={62} style={[s.center, s.bold]}>{String(v ?? 0)}</Cell>
              ))}
            </View>
          ))}
        </View>

        {/* AQL sampling */}
        <View style={{ borderLeftWidth: 1, borderColor: LINE }} wrap={false}>
          <View style={s.row}>
            {["AQL", "ALLOWED DEFECT", "TOTAL PIECES CHECKED"].map((h) => (
              <Cell key={h} flex={1} style={[s.bar, s.cell, { paddingVertical: 2 }]}>{h}</Cell>
            ))}
          </View>
          <View style={s.row}>
            <Cell flex={1} style={s.center} height={20}>{`${report.aqlMajor} / ${report.aqlMinor}`}</Cell>
            <Cell flex={1} style={s.center} height={20}>{`${report.allowedCritical} / ${report.allowedMajor} / ${report.allowedMinor}`}</Cell>
            <Cell flex={1} style={s.center} height={20}>{show(report.sampleSize)}</Cell>
          </View>
        </View>

        {/* Comments and cartons */}
        <View style={{ borderLeftWidth: 1, borderColor: LINE }} wrap={false}>
          <View style={[s.cell, { minHeight: 48, justifyContent: "flex-start", paddingVertical: 3 }]}>
            <Text style={[s.bold, { fontSize: 7, marginBottom: 2 }]}>GENERAL COMMENTS :</Text>
            <Text>{report.generalComments || ""}</Text>
          </View>
          <View style={s.row}>
            <Cell flex={1} style={s.bold}>TOTAL NUMBER OF CARTONS</Cell>
            <Cell width={62} style={[s.center, s.bold]}>{show(totalCartons)}</Cell>
          </View>
          <Text style={[s.bar, { borderRightWidth: 1, borderBottomWidth: 1, borderColor: LINE }]}>SELECTED CARTON NUMBERS</Text>
          {SHIPMENT_MODES.map(([mode, label, flag]) => {
            const on = report[flag];
            const numbers = on ? report[`${mode}CartonNumbers`] || "" : "";
            const drawn = on ? parseCartonNumbers(numbers).count : 0;
            return (
              <View key={mode} style={s.row}>
                <Cell width={34} style={[s.label, s.center]}>{label}</Cell>
                <Cell width={40} style={s.center}>{on ? show(report[`${mode}CartonCount`]) : ""}</Cell>
                <Cell flex={1}>{numbers}</Cell>
                <Cell width={62} style={s.center}>{show(drawn)}</Cell>
              </View>
            );
          })}
        </View>

        {/* Result and signatures */}
        <View style={[s.box, { borderTopWidth: 0, flexDirection: "row", alignItems: "center", paddingHorizontal: 6, paddingTop: 6, paddingBottom: 3 }]} wrap={false}>
          <Text style={[s.bold, { width: 110 }]}>INSPECTION RESULT :</Text>
          <View style={s.row}>
            {RESULTS.map((r) => (
              <View key={r} style={[s.result, { marginRight: 8 }, report.result === r ? s.chosen : null]}>
                <Text style={report.result === r ? s.bold : null}>{r}</Text>
              </View>
            ))}
          </View>
        </View>
        <View style={[s.row, { borderLeftWidth: 1, borderBottomWidth: 1, borderColor: LINE }]} wrap={false}>
          {[
            ["INSPECTOR", report.inspectorName],
            ["MERCHANDISER", ""],
            ["QAM", ""],
            ["VP/GM", ""],
          ].map(([role, name]) => (
            <View key={role} style={s.sign}>
              <Text style={s.signName}>{name || ""}</Text>
              <Text style={s.signBar}>{role}</Text>
            </View>
          ))}
        </View>

        <View style={s.footer} fixed>
          <Text>
            {REPORT_TITLE} - {formatDate(report.auditDate)} - PO {report.poNumber || ""} - {report.styleNo || ""}
          </Text>
          <Text render={({ pageNumber, totalPages }) => `Page ${pageNumber} of ${totalPages}`} />
        </View>
      </Page>
    </Document>
  );
}
