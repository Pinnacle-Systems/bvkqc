import React from "react";
import { Document, Page, Path, StyleSheet, Svg, Text, View } from "@react-pdf/renderer";
import {
  DEVIATION_NOTE,
  FIRST_OF_BULK,
  INSPECTION_TYPES,
  PRODUCTION_STATUSES,
  RESULTS,
  formatDate,
} from "./options";

// A4 copy of the paper sheet: same sections, in the same order, ruled the same way.
const LINE = "#000";
const s = StyleSheet.create({
  page: { padding: 24, fontSize: 9, fontFamily: "Helvetica", color: "#000" },
  sheet: { borderWidth: 1, borderColor: LINE },
  title: { fontSize: 13, fontFamily: "Helvetica-Bold", textAlign: "center", paddingTop: 6, paddingBottom: 2 },
  typeRow: { flexDirection: "row", justifyContent: "center", gap: 18, paddingBottom: 6, borderBottomWidth: 1, borderColor: LINE },
  row: { flexDirection: "row", borderBottomWidth: 1, borderColor: LINE, minHeight: 18, alignItems: "center" },
  half: { width: "50%", flexDirection: "row", paddingHorizontal: 4, paddingVertical: 3 },
  halfLeft: { borderRightWidth: 1, borderColor: LINE },
  label: { fontFamily: "Helvetica-Bold" },
  inline: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", paddingHorizontal: 4, paddingVertical: 3, gap: 10 },
  option: { flexDirection: "row", alignItems: "center", gap: 3 },
  box: { width: 10, height: 10, borderWidth: 1, borderColor: LINE, alignItems: "center", justifyContent: "center" },
  sectionHead: { fontFamily: "Helvetica-Bold", paddingHorizontal: 4, paddingVertical: 3, borderBottomWidth: 1, borderColor: LINE, backgroundColor: "#f2f2f2" },
  sectionBody: { paddingHorizontal: 6, paddingVertical: 5, borderBottomWidth: 1, borderColor: LINE, lineHeight: 1.4 },
  note: { fontSize: 7.5, fontFamily: "Helvetica-Bold", paddingHorizontal: 4, paddingVertical: 4, borderBottomWidth: 1, borderColor: LINE },
  signs: { flexDirection: "row", paddingTop: 34, paddingBottom: 6 },
  sign: { width: "25%", alignItems: "center", paddingHorizontal: 6 },
  signName: { fontSize: 8.5, marginBottom: 2, minHeight: 11 },
  signLine: { borderTopWidth: 1, borderColor: LINE, width: "100%", paddingTop: 2, textAlign: "center", fontFamily: "Helvetica-Bold", fontSize: 8 },
  footer: { marginTop: 6, fontSize: 7, color: "#555", textAlign: "right" },
});

const Tick = () => (
  <Svg width={8} height={8} viewBox="0 0 10 10">
    <Path d="M1.5 5.2 L4 7.8 L8.6 2" stroke="#000" strokeWidth={1.6} fill="none" />
  </Svg>
);

const Box = ({ checked }) => <View style={s.box}>{checked ? <Tick /> : null}</View>;

const Option = ({ label, checked }) => (
  <View style={s.option}>
    <Text>{label}</Text>
    <Box checked={checked} />
  </View>
);

const Field = ({ label, value, left }) => (
  <View style={[s.half, left ? s.halfLeft : null]}>
    {label ? <Text style={s.label}>{label} :- </Text> : null}
    <Text>{value ?? ""}</Text>
  </View>
);

// A text section keeps some ruled height when empty, so it can still be written on by hand.
const Section = ({ title, text, minHeight = 60 }) => (
  <View wrap={false}>
    <Text style={s.sectionHead}>{title} :-</Text>
    <View style={[s.sectionBody, { minHeight }]}>
      <Text>{text || ""}</Text>
    </View>
  </View>
);

const Sign = ({ label, name }) => (
  <View style={s.sign}>
    <Text style={s.signName}>{name || ""}</Text>
    <Text style={s.signLine}>{label}</Text>
  </View>
);

/** The saved report (getFirstOutputInspectionById data) as a one-page A4 PDF. */
export default function FirstOutputInspectionPdf({ report }) {
  const heading = [report.companyName, report.branchName].filter(Boolean).join(" - ") || "QUALITY INSPECTION REPORT";
  const bulk = report.firstOfBulk || [];
  const percent = report.defectPercent === "" || report.defectPercent === null || report.defectPercent === undefined
    ? ""
    : `${Number(report.defectPercent)} %`;

  return (
    <Document title={`First Output - Mid Inspection ${report.styleNo || ""} ${formatDate(report.reportDate)}`}>
      <Page size="A4" style={s.page}>
        <View style={s.sheet}>
          <Text style={s.title}>{heading.toUpperCase()}</Text>
          <View style={s.typeRow}>
            {INSPECTION_TYPES.map((type) => (
              <Option key={type.value} label={type.label.toUpperCase()} checked={report.inspectionType === type.value} />
            ))}
          </View>

          <View style={s.row}>
            <Field left label="DATE" value={formatDate(report.reportDate)} />
            <Field label="PO" value={report.poNo} />
          </View>
          <View style={s.row}>
            <Field left label="STYLE" value={report.styleNo} />
            <Field label="ORDER QTY" value={report.orderQty ?? ""} />
          </View>
          <View style={s.row}>
            <Field left label="COLOUR" value={report.colour} />
            <Field label="QA" value={report.qaName} />
          </View>
          <View style={s.row}>
            <Field left label="NQA" value={report.nqaName} />
            <Field label="" value="" />
          </View>

          <View style={s.row}>
            <View style={s.inline}>
              <Text style={s.label}>PRODUCTION STATUS :-</Text>
              {PRODUCTION_STATUSES.map((stage) => (
                <Option key={stage.value} label={stage.label.toUpperCase()} checked={report.productionStatus === stage.value} />
              ))}
            </View>
          </View>
          <View style={s.row}>
            <View style={[s.inline, { gap: 28 }]}>
              <Text><Text style={s.label}>PCS CHECKED :- </Text>{report.pcsChecked ?? ""}</Text>
              <Text><Text style={s.label}>DEFECTIVE PCS :- </Text>{report.defectivePcs ?? ""}</Text>
              <Text><Text style={s.label}>DEFECT % :- </Text>{percent}</Text>
            </View>
          </View>
          <View style={s.row}>
            <View style={s.inline}>
              <Text style={s.label}>1ST OF BULK :-</Text>
              {FIRST_OF_BULK.map((stage) => (
                <Option key={stage.value} label={stage.label.toUpperCase()} checked={bulk.includes(stage.value)} />
              ))}
            </View>
          </View>

          <Section title="OBSERVATIONS" text={report.observations} minHeight={150} />
          <Section title="MEASUREMENT" text={report.measurement} minHeight={95} />
          <Section title="CORRECTIVE ACTION" text={report.correctiveAction} minHeight={95} />
          <Section title="QA CMNTS" text={report.qaComments} minHeight={70} />

          <View style={s.row}>
            <View style={[s.inline, { gap: 24 }]}>
              <Text style={s.label}>RESULT :-</Text>
              {RESULTS.map((result) => (
                <Option key={result.value} label={result.label.toUpperCase()} checked={report.result === result.value} />
              ))}
            </View>
          </View>
          <View style={s.row}>
            <View style={[s.inline, { gap: 24 }]}>
              <Text style={s.label}>RESUBMISSION REQUIRED :-</Text>
              <Option label="YES" checked={report.resubmission === true} />
              <Option label="NO" checked={report.resubmission === false} />
            </View>
          </View>
          <Text style={s.note}>{DEVIATION_NOTE}</Text>

          <View style={s.signs} wrap={false}>
            <Sign label="NQA" name={report.nqaName} />
            <Sign label="HEAD OF PRODUCTION" name={report.headOfProductionName} />
            <Sign label="QC" name={report.qcName} />
            <Sign label="QA" name={report.qaName} />
          </View>
        </View>
        <Text style={s.footer}>Report No: {report.id}</Text>
      </Page>
    </Document>
  );
}
