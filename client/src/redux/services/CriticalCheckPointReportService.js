import { CRITICAL_CHECK_POINT_REPORT_API } from "../../Api";
import machineOilLeakageApi from "./MachineOilLeakageService";

const jsonHeaders = { "Content-type": "application/json; charset=UTF-8" };

// Critical Check Point Report: a header plus its hourly check rows.
//
// Injected into the Machine Oil Leakage API, like the Inline Quality 7 Point Report: every createApi slice
// adds a reducer and a middleware to the store (already ~48), and one more can overflow the call stack.
const criticalCheckPointReportApi = machineOilLeakageApi
  .enhanceEndpoints({ addTagTypes: ["CriticalCheckPointReport"] })
  .injectEndpoints({
    endpoints: (builder) => ({
      // params: { companyId } -> list rows { id, reportDate, teamNo, employeeName, operationName, styleNo, colour, ... }
      getCriticalCheckPointReports: builder.query({
        query: ({ params } = {}) => ({
          url: CRITICAL_CHECK_POINT_REPORT_API,
          method: "GET",
          headers: jsonHeaders,
          params,
        }),
        providesTags: ["CriticalCheckPointReport"],
      }),
      // one report with its rows: { ...header, rows: [{ hourFrom, hourTo, chkQty, operationId, defectId, ... }] }
      getCriticalCheckPointReportById: builder.query({
        query: (id) => ({
          url: `${CRITICAL_CHECK_POINT_REPORT_API}/${id}`,
          method: "GET",
          headers: jsonHeaders,
        }),
        providesTags: ["CriticalCheckPointReport"],
      }),
      addCriticalCheckPointReport: builder.mutation({
        query: (payload) => ({
          url: CRITICAL_CHECK_POINT_REPORT_API,
          method: "POST",
          body: payload,
          headers: jsonHeaders,
        }),
        invalidatesTags: ["CriticalCheckPointReport"],
      }),
      updateCriticalCheckPointReport: builder.mutation({
        query: (payload) => {
          const { id, ...body } = payload;
          return {
            url: `${CRITICAL_CHECK_POINT_REPORT_API}/${id}`,
            method: "PUT",
            body,
            headers: jsonHeaders,
          };
        },
        invalidatesTags: ["CriticalCheckPointReport"],
      }),
      deleteCriticalCheckPointReport: builder.mutation({
        query: (id) => ({
          url: `${CRITICAL_CHECK_POINT_REPORT_API}/${id}`,
          method: "DELETE",
        }),
        invalidatesTags: ["CriticalCheckPointReport"],
      }),
    }),
  });

export const {
  useGetCriticalCheckPointReportsQuery,
  useGetCriticalCheckPointReportByIdQuery,
  useAddCriticalCheckPointReportMutation,
  useUpdateCriticalCheckPointReportMutation,
  useDeleteCriticalCheckPointReportMutation,
} = criticalCheckPointReportApi;

export default criticalCheckPointReportApi;
