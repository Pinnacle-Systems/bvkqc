import { FUSING_MACHINE_QUALITY_CHECK_API } from "../../Api";
import machineOilLeakageApi from "./MachineOilLeakageService";

const jsonHeaders = { "Content-type": "application/json; charset=UTF-8" };

// Fusing Machine Quality Check: a header (unit, team, date) plus its hourly machine check rows.
//
// Injected into the Machine Oil Leakage API, like the other QC reports: every createApi slice
// adds a reducer and a middleware to the store (already ~48), and one more can overflow the call stack.
const fusingMachineQualityCheckApi = machineOilLeakageApi
  .enhanceEndpoints({ addTagTypes: ["FusingMachineQualityCheck"] })
  .injectEndpoints({
    endpoints: (builder) => ({
      // params: { companyId, branchId } -> list rows { id, reportDate, teamNo, machines, styles, rowCount, notOkCount }
      getFusingMachineQualityChecks: builder.query({
        query: ({ params } = {}) => ({
          url: FUSING_MACHINE_QUALITY_CHECK_API,
          method: "GET",
          headers: jsonHeaders,
          params,
        }),
        providesTags: ["FusingMachineQualityCheck"],
      }),
      // one report with its rows: { ...header, companyName, rows: [{ machineId, operatorId, hourFrom, ..., result }] }
      getFusingMachineQualityCheckById: builder.query({
        query: (id) => ({
          url: `${FUSING_MACHINE_QUALITY_CHECK_API}/${id}`,
          method: "GET",
          headers: jsonHeaders,
        }),
        providesTags: ["FusingMachineQualityCheck"],
      }),
      addFusingMachineQualityCheck: builder.mutation({
        query: (payload) => ({
          url: FUSING_MACHINE_QUALITY_CHECK_API,
          method: "POST",
          body: payload,
          headers: jsonHeaders,
        }),
        invalidatesTags: ["FusingMachineQualityCheck"],
      }),
      updateFusingMachineQualityCheck: builder.mutation({
        query: (payload) => {
          const { id, ...body } = payload;
          return {
            url: `${FUSING_MACHINE_QUALITY_CHECK_API}/${id}`,
            method: "PUT",
            body,
            headers: jsonHeaders,
          };
        },
        invalidatesTags: ["FusingMachineQualityCheck"],
      }),
      deleteFusingMachineQualityCheck: builder.mutation({
        query: (id) => ({
          url: `${FUSING_MACHINE_QUALITY_CHECK_API}/${id}`,
          method: "DELETE",
        }),
        invalidatesTags: ["FusingMachineQualityCheck"],
      }),
    }),
  });

export const {
  useGetFusingMachineQualityChecksQuery,
  useGetFusingMachineQualityCheckByIdQuery,
  useAddFusingMachineQualityCheckMutation,
  useUpdateFusingMachineQualityCheckMutation,
  useDeleteFusingMachineQualityCheckMutation,
} = fusingMachineQualityCheckApi;

export default fusingMachineQualityCheckApi;
