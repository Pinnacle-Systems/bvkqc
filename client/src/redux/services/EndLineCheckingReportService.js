import { END_LINE_CHECKING_REPORT_API } from "../../Api";
import machineOilLeakageApi from "./MachineOilLeakageService";

const jsonHeaders = { "Content-type": "application/json; charset=UTF-8" };

// 100% End Line Checking Report: a header (unit, line, style, colour, date, top 3 defects) plus its hours.
//
// Injected into the Machine Oil Leakage API, like the other QC reports: every createApi slice
// adds a reducer and a middleware to the store (already ~48), and one more can overflow the call stack.
const endLineCheckingReportApi = machineOilLeakageApi
  .enhanceEndpoints({ addTagTypes: ["EndLineCheckingReport"] })
  .injectEndpoints({
    endpoints: (builder) => ({
      // params: { companyId, branchId } -> list rows { id, reportDate, lineNo, styleNo, colour, prodOutput, goodPcs, defectPcs, defectPercent }
      getEndLineCheckingReports: builder.query({
        query: ({ params } = {}) => ({
          url: END_LINE_CHECKING_REPORT_API,
          method: "GET",
          headers: jsonHeaders,
          params,
        }),
        providesTags: ["EndLineCheckingReport"],
      }),
      // one report with its hours: { ...header, companyName, hours: [{ hourNo, prodOutput, goodPcs, defects: [{ defect, qty, code }] }] }
      getEndLineCheckingReportById: builder.query({
        query: (id) => ({
          url: `${END_LINE_CHECKING_REPORT_API}/${id}`,
          method: "GET",
          headers: jsonHeaders,
        }),
        providesTags: ["EndLineCheckingReport"],
      }),
      addEndLineCheckingReport: builder.mutation({
        query: (payload) => ({
          url: END_LINE_CHECKING_REPORT_API,
          method: "POST",
          body: payload,
          headers: jsonHeaders,
        }),
        invalidatesTags: ["EndLineCheckingReport"],
      }),
      updateEndLineCheckingReport: builder.mutation({
        query: (payload) => {
          const { id, ...body } = payload;
          return {
            url: `${END_LINE_CHECKING_REPORT_API}/${id}`,
            method: "PUT",
            body,
            headers: jsonHeaders,
          };
        },
        invalidatesTags: ["EndLineCheckingReport"],
      }),
      deleteEndLineCheckingReport: builder.mutation({
        query: (id) => ({
          url: `${END_LINE_CHECKING_REPORT_API}/${id}`,
          method: "DELETE",
        }),
        invalidatesTags: ["EndLineCheckingReport"],
      }),
    }),
  });

export const {
  useGetEndLineCheckingReportsQuery,
  useGetEndLineCheckingReportByIdQuery,
  useAddEndLineCheckingReportMutation,
  useUpdateEndLineCheckingReportMutation,
  useDeleteEndLineCheckingReportMutation,
} = endLineCheckingReportApi;

export default endLineCheckingReportApi;
