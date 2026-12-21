import { FINAL_INSPECTION_REPORT_API } from "../../Api";
import machineOilLeakageApi from "./MachineOilLeakageService";

const jsonHeaders = { "Content-type": "application/json; charset=UTF-8" };

// Final Inspection Report: the final AQL audit of a shipment lot (header, particulars, defects, sampling,
// cartons drawn, result).
//
// Injected into the Machine Oil Leakage API, like the other QC reports: every createApi slice
// adds a reducer and a middleware to the store (already ~48), and one more can overflow the call stack.
const finalInspectionReportApi = machineOilLeakageApi
  .enhanceEndpoints({ addTagTypes: ["FinalInspectionReport"] })
  .injectEndpoints({
    endpoints: (builder) => ({
      // params: { companyId, branchId } -> list rows { id, auditDate, poNumber, styleNo, buyerName, auditRound, packedQty, sampleSize, totalCartons, result, totalCritical, totalMajor, totalMinor }
      getFinalInspectionReports: builder.query({
        query: ({ params } = {}) => ({
          url: FINAL_INSPECTION_REPORT_API,
          method: "GET",
          headers: jsonHeaders,
          params,
        }),
        providesTags: ["FinalInspectionReport"],
      }),
      // one report: { ...header, companyName, particulars: [keys], ..., defects: [{ sno, defectName, critical, major, minor }] }
      getFinalInspectionReportById: builder.query({
        query: (id) => ({
          url: `${FINAL_INSPECTION_REPORT_API}/${id}`,
          method: "GET",
          headers: jsonHeaders,
        }),
        providesTags: ["FinalInspectionReport"],
      }),
      addFinalInspectionReport: builder.mutation({
        query: (payload) => ({
          url: FINAL_INSPECTION_REPORT_API,
          method: "POST",
          body: payload,
          headers: jsonHeaders,
        }),
        invalidatesTags: ["FinalInspectionReport"],
      }),
      updateFinalInspectionReport: builder.mutation({
        query: (payload) => {
          const { id, ...body } = payload;
          return {
            url: `${FINAL_INSPECTION_REPORT_API}/${id}`,
            method: "PUT",
            body,
            headers: jsonHeaders,
          };
        },
        invalidatesTags: ["FinalInspectionReport"],
      }),
      deleteFinalInspectionReport: builder.mutation({
        query: (id) => ({
          url: `${FINAL_INSPECTION_REPORT_API}/${id}`,
          method: "DELETE",
        }),
        invalidatesTags: ["FinalInspectionReport"],
      }),
    }),
  });

export const {
  useGetFinalInspectionReportsQuery,
  useGetFinalInspectionReportByIdQuery,
  useAddFinalInspectionReportMutation,
  useUpdateFinalInspectionReportMutation,
  useDeleteFinalInspectionReportMutation,
} = finalInspectionReportApi;

export default finalInspectionReportApi;
