import React from "react";

/**
 * Builds the PDF of one saved report and opens it in a new tab (where it can be printed or saved).
 * The PDF library is loaded only when Print is pressed, so the report screens stay light.
 * The tab is opened before the PDF is built: a tab opened after an await is often blocked as a pop-up.
 */
export default async function printReport(report) {
  const tab = window.open("", "_blank");
  try {
    const [{ pdf }, { default: FusingMachineQualityCheckPdf }] = await Promise.all([
      import("@react-pdf/renderer"),
      import("./FusingMachineQualityCheckPdf"),
    ]);
    const blob = await pdf(<FusingMachineQualityCheckPdf report={report} />).toBlob();
    const url = URL.createObjectURL(blob);
    if (tab) {
      tab.location.href = url;
    } else {
      // Pop-ups blocked: download the file instead.
      const link = document.createElement("a");
      link.href = url;
      link.download = `Fusing-Machine-Quality-Check-${report.id}.pdf`;
      document.body.appendChild(link);
      link.click();
      link.remove();
    }
    // The tab has loaded the file by then; free the memory.
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  } catch (error) {
    tab?.close();
    throw error;
  }
}
