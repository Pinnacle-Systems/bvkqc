import React from "react";
import { Document, Page, Path, StyleSheet, Svg, Text, View } from "@react-pdf/renderer";
import { REPORT_TITLE, formatDate, formatDeviation, formatNumber, isOutOfTolerance } from "./options";

// A4 landscape copy of the paper sheet: order details on top, then a row per measurement point with,
// under each size, its spec and each piece's deviation; readings beyond tolerance are circled in red.
const LINE = "#000";
const HEAD_BG = "#f2f2f2";
const RED = "#c81e1e";
const MIN_ROWS = 10; // like the printed form, a short sheet still has ruled rows to write on
const USABLE = 806; // width of A4 landscape inside 18pt margins
const COL = { description: 128, tolerance: 44 };
const ROW_H = 22;

const s = StyleSheet.create({
  page: { padding: 18, paddingBottom: 26, fontSize: 7.5, fontFamily: "Helvetica", color: "#000" },
  box: { borderWidth: 1, borderColor: LINE, borderBottomWidth: 0 },
  line: { flexDirection: "row", borderBottomWidth: 1, borderColor: LINE },
  company: { flex: 1, fontSize: 12, fontFamily: "Helvetica-Bold", paddingHorizontal: 6, paddingVertical: 5 },
  stage: { fontSize: 8, fontFamily: "Helvetica-Bold", paddingHorizontal: 6, paddingVertical: 6, borderRightWidth: 1, borderColor: LINE },
  meta: { paddingHorizontal: 6, paddingVertical: 4, borderColor: LINE },
  bold: { fontFamily: "Helvetica-Bold" },
  table: { borderLeftWidth: 1, borderColor: LINE },
  row: { flexDirection: "row" },
  cell: {
    borderRightWidth: 1, borderBottomWidth: 1, borderColor: LINE,
    paddingHorizontal: 1, justifyContent: "center", alignItems: "center", textAlign: "center",
  },
  head: { backgroundColor: HEAD_BG, fontFamily: "Helvetica-Bold", fontSize: 6.5 },
  left: { alignItems: "flex-start", textAlign: "left", paddingHorizontal: 4 },
  circle: { borderWidth: 1, borderColor: RED, borderRadius: 8, paddingHorizontal: 3, paddingVertical: 1.5, color: RED, fontFamily: "Helvetica-Bold" },
  comments: { marginTop: 8, borderWidth: 1, borderColor: LINE, minHeight: 46, padding: 5 },
  summary: { marginTop: 4, fontSize: 7, color: "#333" },
  footer: { position: "absolute", bottom: 8, left: 18, right: 18, flexDirection: "row", justifyContent: "space-between", fontSize: 7, color: "#555" },
});

const Cell = ({ width, flex, height = ROW_H, style, children }) => (
  <View style={[s.cell, width ? { width } : null, flex ? { flex: 1 } : null, { height }, ...(Array.isArray(style) ? style : [style])]}>
    {typeof children === "string" || typeof children === "number" || children == null ? <Text>{children ?? ""}</Text> : children}
  </View>
);

// The built-in PDF fonts have no tick character, so an on-spec reading gets a drawn one.
const Tick = () => (
  <Svg width={8} height={7} viewBox="0 0 8 7">
    <Path d="M0.8 3.8 L3 6 L7.2 0.8" stroke="#15803d" strokeWidth={1.2} fill="none" />
  </Svg>
);

const Meta = ({ label, value, flex = 1, last }) => (
  <Text style={[s.meta, { flex }, last ? null : { borderRightWidth: 1 }]}>
    <Text style={s.bold}>{label}: </Text>
    {value ?? ""}
  </Text>
);

/** The saved report (getMeasurementCheckReportById data) as an A4 landscape PDF. */
export default function MeasurementCheckReportPdf({ report }) {
  const company = [report.companyName, report.branchName].filter(Boolean).join(" - ");
  const sizes = report.sizes || [];
  const pieces = report.pieceCount || 2;
  const sizeWidth = (USABLE - COL.description - COL.tolerance) / Math.max(1, sizes.length);
  const specWidth = Math.min(44, sizeWidth * 0.4);
  const pieceWidth = (sizeWidth - specWidth) / pieces;
  const fontSize = pieceWidth < 18 ? 5.5 : 7;

  const rows = [...(report.points || [])];
  while (rows.length < MIN_ROWS) rows.push(null);
  // Readings taken and those beyond tolerance, for the line under the grid.
  let readings = 0;
  let out = 0;
  (report.points || []).forEach((point) =>
    (point.values || []).forEach((value) =>
      (value.readings || []).slice(0, pieces).forEach((dev) => {
        if (dev === null || dev === undefined) return;
        readings += 1;
        if (isOutOfTolerance(dev, point.tolerance)) out += 1;
      })
    )
  );

  return (
    <Document title={`${REPORT_TITLE} ${report.styleNo || ""} ${formatDate(report.reportDate)}`}>
      <Page size="A4" orientation="landscape" style={s.page}>
        <View style={s.box}>
          <View style={s.line}>
            {report.stage ? <Text style={s.stage}>{report.stage}</Text> : null}
            <Text style={s.company}>{company}</Text>
            <Text style={[s.meta, { borderLeftWidth: 1, paddingVertical: 6 }]}>
              <Text style={s.bold}>DATE: </Text>{formatDate(report.reportDate)}
            </Text>
          </View>
          <View style={s.line}>
            <Meta label="FABRIC" value={report.fabric} flex={1.4} />
            <Meta label="GSM" value={report.gsm} flex={0.7} />
            <Meta label="DES" value={report.destination} flex={1.8} />
            <Meta label="TO" value={report.toNo} flex={0.8} />
            <Meta label="PO" value={report.poNo} flex={0.8} last />
          </View>
          <View style={s.line}>
            <Meta label="ORDER NO" value={report.orderNo} />
            <Meta label="STYLE NO" value={report.styleNo} flex={1.2} />
            <Meta label="COLOUR" value={report.colour} />
            <Meta label="ORDER QTY" value={report.orderQty} flex={0.8} />
            <Meta label="INSPECTION QTY" value={report.inspectionQty} flex={0.9} last />
          </View>
        </View>

        <View style={s.table}>
          {/* Headings: SIZE SPEC and the size name over its pieces, repeated on every page */}
          <View style={s.row} fixed>
            <Cell width={COL.description} height={26} style={s.head}>DESCRIPTION</Cell>
            {sizes.map((size) => (
              <View key={size} style={[s.row, { width: sizeWidth }]}>
                <Cell width={specWidth} height={26} style={[s.head, { fontSize: 5.8 }]}>
                  <Text>SIZE</Text>
                  <Text>SPEC</Text>
                </Cell>
                <Cell width={sizeWidth - specWidth} height={26} style={[s.head, { fontSize: 9 }]}>{size}</Cell>
              </View>
            ))}
            <Cell width={COL.tolerance} height={26} style={s.head}>TOLER</Cell>
          </View>

          {rows.map((point, r) => {
            const byNo = new Map((point?.values || []).map((v) => [v.sizeNo, v]));
            return (
              <View key={r} style={s.row} wrap={false}>
                <Cell width={COL.description} style={[s.left, { fontSize: 7 }]}>{point?.description}</Cell>
                {sizes.map((size, i) => {
                  const value = byNo.get(i + 1);
                  return (
                    <View key={size} style={[s.row, { width: sizeWidth }]}>
                      <Cell width={specWidth} style={[s.bold, { fontSize }]}>{formatNumber(value?.spec)}</Cell>
                      {Array.from({ length: pieces }, (_, p) => {
                        const dev = value?.readings?.[p];
                        const has = dev !== null && dev !== undefined;
                        const beyond = has && isOutOfTolerance(dev, point.tolerance);
                        return (
                          <Cell key={p} width={pieceWidth}>
                            {has && dev === 0 ? (
                              <Tick />
                            ) : (
                              <Text style={[{ fontSize }, beyond ? s.circle : null]}>{has ? formatDeviation(dev) : ""}</Text>
                            )}
                          </Cell>
                        );
                      })}
                    </View>
                  );
                })}
                <Cell width={COL.tolerance}>{point ? formatNumber(point.tolerance) : ""}</Cell>
              </View>
            );
          })}
        </View>

        <Text style={s.summary}>
          Readings: {readings}   Out of tolerance (circled): {out}   Pieces measured per size: {pieces}
        </Text>

        <View style={s.comments} wrap={false}>
          <Text style={s.bold}>COMMENTS</Text>
          <Text style={{ marginTop: 3 }}>{report.comments || ""}</Text>
        </View>

        <View style={s.footer} fixed>
          <Text>{REPORT_TITLE} - {formatDate(report.reportDate)} - {report.styleNo || ""} - {report.colour || ""}</Text>
          <Text render={({ pageNumber, totalPages }) => `Page ${pageNumber} of ${totalPages}`} />
        </View>
      </Page>
    </Document>
  );
}
